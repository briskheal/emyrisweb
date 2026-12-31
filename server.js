import express from 'express';
import cors from 'cors';
import rateLimit from 'express-rate-limit';
import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';
import os from 'os';
import { fileURLToPath } from 'url';
import multer from 'multer';
import { v2 as cloudinary } from 'cloudinary';
import { Sequelize, DataTypes } from 'sequelize';
import pg from 'pg'; // Force Vercel to bundle pg
import nodemailer from 'nodemailer';

dotenv.config();

const transporter = nodemailer.createTransport({
  host: process.env.ZOHO_SMTP_HOST || 'smtp.zoho.in',
  port: parseInt(process.env.ZOHO_SMTP_PORT || '465', 10),
  secure: true,
  auth: {
    user: process.env.EMAIL_USER || 'contact@emyrisbio.com',
    pass: process.env.EMAIL_PASS
  }
});

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.set('trust proxy', 1);

// Serve static frontend files first
app.use(express.static(path.join(__dirname, 'dist')));

// ─── CORS: Restrict to own domain only ────────────────────────────────────────
const isAllowedOrigin = (origin) => {
  if (!origin) return true;
  try {
    const url = new URL(origin);
    if (url.hostname === 'emyrisbio.com' || url.hostname.endsWith('.emyrisbio.com')) return true;
    if (url.hostname === 'localhost' || url.hostname === '127.0.0.1') return true;
  } catch (e) {}
  return false;
};

app.use(cors({
  origin: (origin, callback) => {
    if (isAllowedOrigin(origin)) {
      callback(null, true);
    } else {
      callback(null, false);
    }
  },
  credentials: true
}));

app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ limit: '50mb', extended: true }));

// Request Logger
app.use((req, res, next) => {
  console.log(`[${new Date().toISOString()}] ${req.method} ${req.url}`);
  next();
});

// ─── ADMIN AUTH MIDDLEWARE ─────────────────────────────────────────────────────
// All /api/admin/* routes require this header: x-admin-token: <ADMIN_SECRET_TOKEN>
const requireAdmin = (req, res, next) => {
  const token = req.headers['x-admin-token'];
  const secretToken = process.env.ADMIN_SECRET_TOKEN;
  if (!secretToken) {
    console.warn('⚠️ ADMIN_SECRET_TOKEN not set in env. Admin routes are unprotected!');
    return next(); // Fail open only if token not configured (dev fallback)
  }
  if (!token || token !== secretToken) {
    return res.status(401).json({ success: false, error: 'Unauthorized: Invalid or missing admin token.' });
  }
  next();
};

// ─── CAPTCHA VERIFICATION ──────────────────────────────────────────────────────
// Server-side validation of Google reCAPTCHA v3 token
const verifyCaptcha = async (token) => {
  const secret = process.env.RECAPTCHA_SECRET_KEY;
  if (!secret) {
    console.warn('⚠️ RECAPTCHA_SECRET_KEY not set. Skipping CAPTCHA check (dev mode).');
    return true; // Dev bypass — always pass if key not configured
  }
  if (!token) return false;
  try {
    const params = new URLSearchParams();
    params.append('secret', secret);
    params.append('response', token);
    const res = await fetch(`https://www.google.com/recaptcha/api/siteverify`, {
      method: 'POST',
      body: params
    });
    const data = await res.json();
    // v3 returns a score (0.0–1.0). >= 0.7 = likely human.
    // v2 returns success: true/false (score not present — treat as pass if success=true)
    if (data.success) {
      if (typeof data.score === 'number') {
        console.log(`CAPTCHA v3 Score: ${data.score} for action: ${data.action}`);
        return data.score >= 0.7; // Increased threshold to 0.7 for stricter spam filtering
      }
      return true; // v2 — success is enough
    }
    console.warn(`CAPTCHA verification failed. Google response:`, data);
    return false;
  } catch (err) {
    console.error('CAPTCHA verification error:', err.message);
    return false;
  }
};

// ─── DEEP BOT TEXT VALIDATION ──────────────────────────────────────────────────
// Prevents advanced bots that bypass ReCAPTCHA by checking for spam characteristics.
const deepBotCheck = (data) => {
  const { name, email, message } = data;
  
  // 1. Blacklist specific spam emails
  if (email && (email.toLowerCase() === 'bobbylarson1@yahoo.com' || email.toLowerCase().endsWith('.ru'))) {
    return { isSpam: true, reason: 'Blacklisted email address.' };
  }
  
  // 2. Gibberish Name Check: Regex checks for 5 or more consecutive consonants (case insensitive)
  // Ignoring 'y' since it often acts as a vowel.
  if (name && /[bcdfghjklmnpqrstvwxz]{5,}/i.test(name.replace(/\s/g, ''))) {
    return { isSpam: true, reason: 'Invalid name structure.' };
  }
  
  // 3. Gibberish Message Check: Too many consecutive consonants in a single word
  if (message && /[bcdfghjklmnpqrstvwxz]{7,}/i.test(message)) {
    return { isSpam: true, reason: 'Invalid message structure.' };
  }
  
  return { isSpam: false };
};

// ─── RATE LIMITERS ────────────────────────────────────────────────────────────
// Public contact/career forms: max 5 submissions per 15 minutes per IP
const formLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, error: 'Too many submissions. Please try again after 15 minutes.' }
});

// Admin login: max 10 attempts per 15 minutes per IP
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, error: 'Too many login attempts. Please try again later.' }
});

// ─── MULTER WITH FILE TYPE FILTER ─────────────────────────────────────────────
// Configure temp directory for multer temp files (Serverless compatible)
const uploadDir = os.tmpdir();

// Allowed MIME types for uploads
const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/svg+xml'];
const ALLOWED_DOC_TYPES   = ['application/pdf'];
const ALLOWED_ALL_TYPES   = [...ALLOWED_IMAGE_TYPES, ...ALLOWED_DOC_TYPES];

// Multer Storage Configuration
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadDir),
  filename: (req, file, cb) => cb(null, Date.now() + '-' + file.originalname)
});

// Image-only upload (admin branding/photos)
const uploadImage = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB max
  fileFilter: (req, file, cb) => {
    if (ALLOWED_IMAGE_TYPES.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error(`Invalid file type. Only images (JPG, PNG, WebP, GIF, SVG) are allowed.`));
    }
  }
});

// Document upload (CVs / attachments — PDF + images)
const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB max
  fileFilter: (req, file, cb) => {
    if (ALLOWED_ALL_TYPES.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error(`Invalid file type. Only PDF and images are allowed.`));
    }
  }
});

// Cloudinary Configuration
let cloudinaryConfigured = false;
if (process.env.CLOUDINARY_CLOUD_NAME && process.env.CLOUDINARY_API_KEY && process.env.CLOUDINARY_API_SECRET) {
  cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET
  });
  cloudinaryConfigured = true;
  console.log('✅ Cloudinary Configured Successfully');
} else {
  console.warn('⚠️ Cloudinary environment variables missing. File uploads will fallback to mock URLs.');
}

// Check for Database Placeholder
const isPlaceholderDb = !process.env.DATABASE_URL || 
                         process.env.DATABASE_URL.includes('YOUR_PASSWORD_HERE') || 
                         process.env.DATABASE_URL.includes('your-neon-hostname');

let sequelize;
let dbEnabled = false;
let dbError = null;

let Inquiry, Career, ConfigRecord, FormSubmission, ConferenceVisitor, PageVisit;

if (isPlaceholderDb) {
  console.warn('⚠️ DATABASE_URL is configured with placeholder values. Running in Fallback/InMemory Database Mode.');
  dbError = 'DATABASE_URL is missing or contains placeholder values';
} else {
  try {
    const isRemoteSslDb = process.env.DATABASE_URL && (
      process.env.DATABASE_URL.includes('sslmode=require') || 
      process.env.DATABASE_URL.includes('.neon.tech') || 
      process.env.DATABASE_URL.includes('.amazonaws.com') ||
      process.env.DATABASE_URL.includes('.supabase.co') ||
      process.env.DATABASE_URL.includes('.render.com')
    );

    sequelize = new Sequelize(process.env.DATABASE_URL, {
      dialect: 'postgres',
      dialectModule: pg,
      logging: false,
      dialectOptions: isRemoteSslDb ? {
        ssl: {
          require: true,
          rejectUnauthorized: false
        }
      } : {}
    });
    dbEnabled = true;
  } catch (err) {
    console.error('❌ Failed to initialize Sequelize database connection:', err.message);
    dbError = 'Instantiation error: ' + err.message;
    dbEnabled = false;
  }
}

// Define Models (Either SQL or In-Memory fallbacks)
let inMemoryInquiries = [];
let inMemoryCareers = [];
let inMemoryConfig = {};
let inMemorySubmissions = [];
let inMemoryConferenceVisitors = [];
let inMemoryPageVisits = [];

if (dbEnabled && sequelize) {
  // Define SQL Models
  Inquiry = sequelize.define('Inquiry', {
    name: { type: DataTypes.STRING, allowNull: false },
    email: { type: DataTypes.STRING, allowNull: false },
    phone: { type: DataTypes.STRING, allowNull: true },
    offering: { type: DataTypes.STRING, allowNull: true },
    ip: { type: DataTypes.STRING, allowNull: true },
    country: { type: DataTypes.STRING, allowNull: true },
    city: { type: DataTypes.STRING, allowNull: true },
    org: { type: DataTypes.STRING, allowNull: true },
    deviceType: { type: DataTypes.STRING, allowNull: true },
    browser: { type: DataTypes.STRING, allowNull: true },
    visitorId: { type: DataTypes.STRING, allowNull: true },
    message: { type: DataTypes.TEXT, allowNull: false },
    status: { type: DataTypes.STRING, defaultValue: 'pending' }
  });

  Career = sequelize.define('Career', {
    name: { type: DataTypes.STRING, allowNull: false },
    email: { type: DataTypes.STRING, allowNull: false },
    phone: { type: DataTypes.STRING, allowNull: true },
    position: { type: DataTypes.STRING, allowNull: false },
    experience: { type: DataTypes.STRING, allowNull: true },
    resumeData: { type: DataTypes.TEXT, allowNull: true }, // base64 string
    resumeFileName: { type: DataTypes.STRING, allowNull: true },
    resumeFileType: { type: DataTypes.STRING, allowNull: true },
    message: { type: DataTypes.TEXT, allowNull: true },
    status: { type: DataTypes.STRING, defaultValue: 'pending' }
  });

  ConfigRecord = sequelize.define('ConfigRecord', {
    key: { type: DataTypes.STRING, primaryKey: true },
    value: { type: DataTypes.TEXT, allowNull: false }
  });

  FormSubmission = sequelize.define('FormSubmission', {
    name: { type: DataTypes.STRING, allowNull: false },
    email: { type: DataTypes.STRING, allowNull: false },
    subject: { type: DataTypes.STRING, allowNull: true },
    phone: { type: DataTypes.STRING, allowNull: true },
    message: { type: DataTypes.TEXT, allowNull: false },
    servicePage: { type: DataTypes.STRING, allowNull: true },
    attachmentData: { type: DataTypes.TEXT, allowNull: true },
    attachmentFileName: { type: DataTypes.STRING, allowNull: true },
    attachmentFileType: { type: DataTypes.STRING, allowNull: true },
    ip: { type: DataTypes.STRING, allowNull: true },
    country: { type: DataTypes.STRING, allowNull: true },
    city: { type: DataTypes.STRING, allowNull: true },
    org: { type: DataTypes.STRING, allowNull: true },
    deviceType: { type: DataTypes.STRING, allowNull: true },
    browser: { type: DataTypes.STRING, allowNull: true },
    visitorId: { type: DataTypes.STRING, allowNull: true },
    status: { type: DataTypes.STRING, defaultValue: 'pending' }
  });

  ConferenceVisitor = sequelize.define('ConferenceVisitor', {
    name: { type: DataTypes.STRING, allowNull: false },
    address: { type: DataTypes.TEXT, allowNull: true },
    hospitalAttached: { type: DataTypes.STRING, allowNull: true },
    phone: { type: DataTypes.STRING, allowNull: true },
    email: { type: DataTypes.STRING, allowNull: true },
    conferenceName: { type: DataTypes.STRING, allowNull: true },
    state: { type: DataTypes.STRING, allowNull: true },
    city: { type: DataTypes.STRING, allowNull: true },
    status: { type: DataTypes.STRING, defaultValue: 'active' }
  });
}

// ─── VISITOR ANALYTICS & TRACKING ──────────────────────────────────────────────
if (dbEnabled && sequelize) {
  PageVisit = sequelize.define('PageVisit', {
    visitorId: { type: DataTypes.STRING, allowNull: false },
    sessionId: { type: DataTypes.STRING, allowNull: true },
    path: { type: DataTypes.STRING, allowNull: false },
    referrer: { type: DataTypes.STRING, allowNull: true },
    utmSource: { type: DataTypes.STRING, allowNull: true },
    utmMedium: { type: DataTypes.STRING, allowNull: true },
    utmCampaign: { type: DataTypes.STRING, allowNull: true },
    ip: { type: DataTypes.STRING, allowNull: true },
    country: { type: DataTypes.STRING, allowNull: true },
    region: { type: DataTypes.STRING, allowNull: true },
    city: { type: DataTypes.STRING, allowNull: true },
    org: { type: DataTypes.STRING, allowNull: true },
    deviceType: { type: DataTypes.STRING, allowNull: true },
    browser: { type: DataTypes.STRING, allowNull: true },
    os: { type: DataTypes.STRING, allowNull: true },
    screenSize: { type: DataTypes.STRING, allowNull: true },
    userAgent: { type: DataTypes.TEXT, allowNull: true },
    networkType: { type: DataTypes.STRING, allowNull: true },
    botReason: { type: DataTypes.STRING, allowNull: true },
    isBot: { type: DataTypes.BOOLEAN, defaultValue: false }
  });
}

// Default settings for seeding
const defaultBranding = {
  logo: '/images/assets/logo.png',
  companyName: 'EMYRIS BIOLIFESCIENCES',
  activeConferenceName: '',
  activeState: '',
  activeCity: '',
  activeStartDate: '',
  activeEndDate: '',
  conferences: [],
  youtubeVideoId: 'ysz5S6PUM-U',
  contactNumber: '+91 7993163300',
  email: 'contact@emyrisbio.com',
  address: 'Plot No. 12, Secunderabad, Telangana, India',
  tollFree: '1800-123-4567',
  headerColor: '#002345',
  footerColor: '#0f172a',
  headerTextColor: '#ffffff',
  footerTextColor: '#ffffff',
  socialLinks: {
    facebook: 'https://www.facebook.com/profile.php?id=61556130077286&mibextid=ZbWKwL',
    twitter: 'https://x.com/emyrisbio',
    instagram: 'https://www.instagram.com/emyrisbio?igsh=MWJwc2g0d2dncmlnbg==',
    linkedin: 'https://lnkd.in/dh_7SNMh'
  }
};

const defaultPages = {
  slides: [
    {
      title: 'Committed to Innovation',
      subtitle: 'At Emyris Biolifesciences, our dedication to innovation is woven into the fabric of our organization. We recognize that in the dynamic landscape of healthcare, innovation is not just a choice but a necessity.',
      image: '/images/assets/slide1.jpg',
      details: 'We invest heavily in state-of-the-art research facilities, partnering with leading scientific experts to develop next-generation formulations that offer superior efficacy and safety. Our primary R&D focuses are:\n- **Advanced Anti-Infective Formulations**: Combatting highly resistant pathogens.\n- **Targeted Oncology Therapies**: Cytotoxic and supportive oncology formulations.\n- **Enteral Clinical Nutrition**: Advanced dietary supplements for patient recovery.\n\nThrough continuous innovation, Emyris Biolifesciences aims to deliver affordable and accessible healthcare solutions to patients across the nation.'
    },
    {
      title: 'Committed to Society',
      subtitle: 'At Emyris Biolifesciences, our commitment to society extends far beyond the boundaries of our business. We believe that as a leading pharmaceutical company, we have a fundamental responsibility to positively impact the communities we serve and contribute to the betterment of society as a whole.',
      image: '/images/assets/slide2.jpg',
      details: 'We believe that as a leading pharmaceutical company, we have a fundamental responsibility to positively impact the communities we serve and contribute to the betterment of society. Our social responsibility programs focus on:\n- **Free Diagnostic Camps**: Regular screening camps in remote rural areas.\n- **Essential Drug Supply**: Supplying medicines to underserved clinics.\n- **Green Manufacturing Operations**: Adopting eco-friendly production methods to minimize waste.\n\nBy aligning our corporate values with societal well-being, we strive to build a sustainable future where every individual has access to high-quality healthcare.'
    },
    {
      title: 'Emyris Biolifesciences',
      subtitle: 'Emyris Biolifesciences is one of the fastest growing pharmaceutical companies in India. Over the past few years, we have been developing and manufacturing affordable medicines for patients across country',
      image: '/images/assets/slide3.jpg',
      details: 'Emyris Biolifesciences has established itself as one of the fastest growing pharmaceutical leaders in India, driven by our dedication to medical reliability and excellence. Key growth highlights include:\n- **Wide Distribution Reach**: Ensuring critical medicines reach rural and urban pharmacies alike.\n- **WHO-GMP Manufacturing Compliance**: Batch formulations made in sterile, certified facility blocks.\n- **Professional Sales Force**: Providing scientific details and visual aids to medical consultants.\n\nOur operations combine clinical science with logistical excellence, ensuring Emyris remains a trusted partner for healthcare professionals and patient families across the nation.'
    },
    {
      title: 'Committed to Healthcare',
      subtitle: 'At Emyris Biolifesciences, our dedication to healthcare is at the core of everything we do. Since our inception, we have remained steadfast in our commitment to improving the well-being of individuals and communities worldwide.',
      image: '/images/assets/slide4.jpg',
      details: 'Our dedication to healthcare is at the core of everything we do. Emyris provides round-the-clock assistance for critical medical requirements. Our patient care desk is structured around:\n- **Emergency Hotline Channels**: Immediate access for hospital connect and stock procurement.\n- **Doctor Collaboration Panel**: Consultations with specialists regarding critical care drug applications.\n- **Specialized Therapy Support**: Priority logistics for high-stakes treatments like anesthetics and enteral feeds.\n\nOur medical teams are available 24/7, working tirelessly to support hospitals, clinics, and pharmacies in delivering compassionate, safe, and effective patient care.'
    }
  ],
  discover: {
    title: 'Welcome to EMYRIS BIOLIFESCIENCES',
    paragraphs: [
      "Where healthcare excellence is our top priority.",
      "At EMYRIS BIOLIFESCIENCES, we're driven by our passion to make a positive impact on individuals and communities worldwide."
    ],
    values: ["Authenticity", "Customer Focus", "Responsibility", "Teamwork", "Integrity", "Limitless Living", "Healthcare", "Humanity"]
  },
  offerings: [
        {
            "title": "Anti-Infective",
            "slug": "anti-infective",
            "image": "/images/banners/anti-infective.jpg",
            "icon": "✨",
            "accentColor": "#1d4ed8",
            "tagline": "Explore our specialized Anti-Infective formulations.",
            "desc": [
                "EMYRIS BIOLIFESCIENCES Anti-Infective, where we specialize\nin providing a comprehensive range of high-quality\nanti-infective medications at affordable prices. Our\ncommitment to healthcare excellence drives us to\noffer effective solutions to combat infections while\nprioritizing accessibility for all.",
                "Our anti-infective product portfolio encompasses a\ndiverse range of qualitative medications tailored to\naddress various infectious conditions. From\nantibiotics to antivirals and antifungals, we strive\nto meet the therapeutic needs of healthcare\nprofessionals and patients alike.",
                "At EMYRIS BIOLIFESCIENCES, we prioritize patient safety and\nwellbeing. Therefore, we strictly adhere to the\npractice of selling our anti-infective medications\nexclusively through healthcare professionals (HCPs).\nPatients can connect with us through their\nhealthcare providers to inquire about our\nanti-infective products and pricing.",
                "Our team is dedicated to ensuring that our\nanti-infective medications meet stringent quality\nstandards, regulatory requirements, and\naffordability criteria. We are committed to\nsupporting healthcare providers in their efforts to\ncombat infections and improve patient outcomes.",
                "For more information about our anti-infective range\nof products and pricing, please reach out to us. We\nare here to support healthcare professionals and\npatients in their fight against infectious diseases,\nproviding safe, effective, and accessible solutions.",
                "ICU RANGE",
                "Anti infection",
                "Ceftazidime 2gm + Avibactam  0.5gm",
                "Clindamycin Inj 300 mg /600mg",
                "Meropenem 1gm",
                "Clarithromycin 500mg",
                "Colistimethate Sodium 1MIU/2MIU/3MIU",
                "Doxycycline 100 mg",
                "Polymyxin B Sulphate 500000 IU, 750000 IU",
                "Tiecoplanin 200 mg/400mg",
                "Tigecycline 50mg/100mg",
                "Vancomycin 500mg/1000mg",
                "Ampilicin 1gm Sulbactum .5gm",
                "Anti Fungals",
                "Liposomal Amphotericin B 50 mg Inj",
                "Caspofungin 50mg/70mg",
                "Voriconazole 200mg Inj, 200mg  Suspension, 200mg Tab",
                "Anti inflimatory",
                "Methyl Prednisole Sodium Succinate 40mg/125mg/500mg/1 GM",
                "Hydrocortisone Sodium 100mg",
                "Anti Oxidant",
                "Gluthathione 600 mg",
                "N Acetylcysteine 400mg/1000mg/600mg Tab",
                "GH Regulator",
                "Octreotide 50mcg/100mcg",
                "Pschostimulant",
                "Citicoline 500/1000mg"
            ],
            "products": [
                {
                    "therapy": "Anti infection",
                    "genericName": "Ceftazidime 2gm + Avibactam&nbsp; 0.5gm\nClindamycin Inj 300 mg /600mg\nMeropenem 1gm\nClarithromycin 500mg\nColistimethate Sodium 1MIU/2MIU/3MIU\nDoxycycline 100 mg\nPolymyxin B Sulphate 500000 IU, 750000 IU\nTiecoplanin 200 mg/400mg\nTigecycline 50mg/100mg\nVancomycin 500mg/1000mg\nAmpilicin 1gm Sulbactum .5gm",
                    "moleculeName": ""
                },
                {
                    "therapy": "Anti Fungals",
                    "genericName": "Liposomal Amphotericin B 50 mg Inj\nCaspofungin 50mg/70mg\nVoriconazole 200mg Inj, 200mg&nbsp; Suspension, 200mg Tab",
                    "moleculeName": ""
                },
                {
                    "therapy": "Anti inflimatory",
                    "genericName": "Methyl Prednisole Sodium Succinate 40mg/125mg/500mg/1 GM\nHydrocortisone Sodium 100mg",
                    "moleculeName": ""
                },
                {
                    "therapy": "Anti Oxidant",
                    "genericName": "Gluthathione 600 mg\nN Acetylcysteine 400mg/1000mg/600mg Tab",
                    "moleculeName": ""
                },
                {
                    "therapy": "GH Regulator",
                    "genericName": "Octreotide 50mcg/100mcg",
                    "moleculeName": ""
                },
                {
                    "therapy": "Pschostimulant",
                    "genericName": "Citicoline 500/1000mg",
                    "moleculeName": ""
                }
            ]
        },
        {
            "title": "Oncology",
            "slug": "oncology",
            "image": "/images/banners/oncology.jpg",
            "icon": "✨",
            "accentColor": "#1d4ed8",
            "tagline": "Explore our specialized Oncology formulations.",
            "desc": [
                "Where we specialize in offering a comprehensive range of supportive care products tailored to meet the unique needs of cancer patients. As a dedicated healthcare company, we are committed to providing high-quality medications and supportive therapies to improve the quality of life for individuals battling cancer.",
                "Our oncology portfolio encompasses a diverse array of supportive care products designed to manage the side effects of cancer treatment, alleviate symptoms, and enhance overall well-being. From antiemetics to pain management medications, growth factors, and nutritional supplements, we aim to address the multifaceted challenges faced by cancer patients during their treatment journey.",
                "At EMYRIS BIOLIFESCIENCES, we prioritize patient-centered care and strive to empower healthcare providers with effective solutions to enhance the comfort and quality of life of their patients undergoing cancer treatment. Our supportive care products are developed and manufactured adhering to rigorous quality standards and regulatory requirements, ensuring their safety, efficacy, and reliability.",
                "We understand the critical role of supportive care in improving treatment outcomes and minimizing treatment-related complications for cancer patients. Therefore, our team is dedicated to collaborating with healthcare professionals to provide comprehensive support and guidance in managing the complex needs of cancer patients.",
                "For more information about our range of supportive care products for oncology patients, please connect with us. We are committed to supporting healthcare providers and patients in their journey towards better health and improved quality of life amidst the challenges of cancer treatment.",
                "Immuno-modulator",
                "L-Glutamine Sachet",
                "Protein Supplements",
                "1.High Protein Powder (Whey)",
                "2.High Protein Powder(Albumen)",
                "3.Onco Care Protein (ALA, DHA, Glutamine)",
                "Antioxidant",
                "1.Lycopene, Multi-vitamin & Multimineral",
                "2.Co-enzyme, L-Carnitine & Curcumin Tab",
                "3.Beta-Carotene, Vit-B, Berry Ext. Omega-3 Capsules",
                "Antifungals",
                "Voriconazole Tab & Syp",
                "Caspofungin Acetate for Inj. 50mg /Inj. 70mg(Lyophilized)",
                "Amphotericin B Liposomal 50mg inj"
            ],
            "products": [
                {
                    "therapy": "Immuno-modulator",
                    "genericName": "L-Glutamine Sachet",
                    "moleculeName": ""
                },
                {
                    "therapy": "Protein Supplements",
                    "genericName": "1.High Protein Powder (Whey)\n2.High Protein Powder(Albumen)\n3.Onco Care Protein (ALA, DHA, Glutamine)",
                    "moleculeName": ""
                },
                {
                    "therapy": "Antioxidant",
                    "genericName": "1.Lycopene, Multi-vitamin &amp; Multimineral\n2.Co-enzyme, L-Carnitine &amp; Curcumin Tab\n3.Beta-Carotene, Vit-B, Berry Ext. Omega-3 Capsules",
                    "moleculeName": ""
                },
                {
                    "therapy": "Antifungals",
                    "genericName": "Voriconazole Tab &amp; Syp\nCaspofungin Acetate for Inj. 50mg /Inj. 70mg(Lyophilized)\nAmphotericin B Liposomal 50mg inj",
                    "moleculeName": ""
                }
            ]
        },
        {
            "title": "Enteral Nutrition",
            "slug": "enteral-nutrition",
            "image": "/images/banners/enteral-nutrition.jpg",
            "icon": "✨",
            "accentColor": "#1d4ed8",
            "tagline": "Explore our specialized Enteral Nutrition formulations.",
            "desc": [
                "EMYRIS BIOLIFESCIENCES Enteral Nutrition, where we take pride in manufacturing high-quality enteral nutrition products at our state-of-the-art facility located in Gujarat. As a trusted name in the healthcare industry, we are dedicated to providing superior enteral nutrition solutions to meet the diverse nutritional needs of patients.",
                "Our enteral nutrition products are meticulously formulated to provide essential nutrients, vitamins, and minerals required for optimal patient health and well-being. Whether it's tube feeding formulas, nutritional supplements, or specialized enteral nutrition solutions, we strive to offer a comprehensive range of products to support patients with varying nutritional requirements.",
                "At EMYRIS BIOLIFESCIENCES, quality is paramount in everything we do. Our manufacturing facility adheres to stringent quality control measures and complies with regulatory standards to ensure the safety, efficacy, and purity of our enteral nutrition products. We utilize advanced manufacturing processes and cutting-edge technology to produce formulations that meet the highest standards of excellence.",
                "We understand the importance of tailored nutrition in promoting patient recovery and overall health. Therefore, our enteral nutrition products are developed with a focus on patient-centered care, providing optimal nutrition to support healing, enhance immune function, and improve patient outcomes.",
                "Healthcare professionals can rely on EMYRIS BIOLIFESCIENCES for reliable, high-quality enteral nutrition solutions that prioritize patient safety and well-being. For more information about our enteral nutrition products and manufacturing capabilities, please connect with us. We are committed to providing superior enteral nutrition options to support the nutritional needs of patients across diverse healthcare settings.",
                "Enteral Nutriton Range",
                "Categorization",
                "Brand Name",
                "Gold Starndard",
                "Whey Isolate",
                "Protein Supplements",
                "High Protein Formulation",
                "ALOMOS HP",
                "Standard Protein Formulation",
                "ALOMOS ST",
                "Diabetic Care Formulation",
                "ALOMOS DM",
                "Oral Albumen Protein",
                "ALOMOS ORAL ALBUMEN",
                "Nephro Care Formulation",
                "ALOMOS NC",
                "Weight Reduction Formulation",
                "ALOMOS GOLD",
                "Oncho Care Formulation",
                "ALOMOS ON",
                "Gastro Care Formulation",
                "ALOMOS GC",
                "Pregnancy & Lactation Care",
                "ALOMOS MAMA",
                "Ortho Care Formulation",
                "ALOMOS OC",
                "Superfood Fiber",
                "Superfood Fiber Formulation",
                "ALOMOS SF",
                "High Fiber Berry",
                "ALOMOS OB",
                "BCAA & MCT LIQUID SHOT",
                "ALOMOS-LS"
            ],
            "products": [
                {
                    "therapy": "Standard Protein Formulation",
                    "genericName": "ALOMOS ST",
                    "moleculeName": ""
                },
                {
                    "therapy": "Diabetic Care Formulation",
                    "genericName": "ALOMOS DM",
                    "moleculeName": ""
                },
                {
                    "therapy": "Oral Albumen Protein",
                    "genericName": "ALOMOS ORAL ALBUMEN",
                    "moleculeName": ""
                },
                {
                    "therapy": "Nephro Care Formulation",
                    "genericName": "ALOMOS NC",
                    "moleculeName": ""
                },
                {
                    "therapy": "Weight Reduction Formulation",
                    "genericName": "ALOMOS GOLD",
                    "moleculeName": ""
                },
                {
                    "therapy": "Oncho Care Formulation",
                    "genericName": "ALOMOS ON",
                    "moleculeName": ""
                },
                {
                    "therapy": "Gastro Care Formulation",
                    "genericName": "ALOMOS GC",
                    "moleculeName": ""
                },
                {
                    "therapy": "Pregnancy & Lactation Care",
                    "genericName": "ALOMOS MAMA",
                    "moleculeName": ""
                },
                {
                    "therapy": "Ortho Care Formulation",
                    "genericName": "ALOMOS OC",
                    "moleculeName": ""
                },
                {
                    "therapy": "High Fiber Berry",
                    "genericName": "ALOMOS OB",
                    "moleculeName": ""
                },
                {
                    "therapy": "BCAA & MCT LIQUID SHOT",
                    "genericName": "ALOMOS-LS",
                    "moleculeName": ""
                }
            ]
        },
        {
            "title": "Nutraceuticals",
            "slug": "nutraceuticals",
            "image": "/images/banners/nutraceuticals.jpg",
            "icon": "✨",
            "accentColor": "#1d4ed8",
            "tagline": "Explore our specialized Nutraceuticals formulations.",
            "desc": [
                "Where we take pride in manufacturing high-quality enteral nutrition products at our state-of-the-art facility located in Gujarat. As a trusted name in the healthcare industry, we are dedicated to providing superior enteral nutrition solutions to meet the diverse nutritional needs of patients.",
                "Our enteral nutrition products are meticulously formulated to provide essential nutrients, vitamins, and minerals required for optimal patient health and well-being. Whether it's tube feeding formulas, nutritional supplements, or specialized enteral nutrition solutions, we strive to offer a comprehensive range of products to support patients with varying nutritional requirements.",
                "At EMYRIS BIOLIFESCIENCES, quality is paramount in everything we do. Our manufacturing facility adheres to stringent quality control measures and complies with regulatory standards to ensure the safety, efficacy, and purity of our enteral nutrition products. We utilize advanced manufacturing processes and cutting-edge technology to produce formulations that meet the highest standards of excellence.",
                "We understand the importance of tailored nutrition in promoting patient recovery and overall health. Therefore, our enteral nutrition products are developed with a focus on patient-centered care, providing optimal nutrition to support healing, enhance immune function, and improve patient outcomes.",
                "Healthcare professionals can rely on EMYRIS BIOLIFESCIENCES for reliable, high-quality enteral nutrition solutions that prioritize patient safety and well-being. For more information about our enteral nutrition products and manufacturing capabilities, please connect with us. We are committed to providing superior enteral nutrition options to support the nutritional needs of patients across diverse healthcare settings.",
                "Neutraceutical Range",
                "Anti Inflammatory Herbal Agent",
                "Nano Curcumin (Water Soluble) 150ml Syp + Tab",
                "Conventional Oncho Care",
                "Nano Curcumin + Piperine + Lycopene Syp + Tab",
                "Antioxidant",
                "1.N-Acetyl Cysteine, Vit C, Sillinium",
                "2.L-Carnitine, Co-Enzyme Q10,Vit-E, Ala, Omega",
                "Anti Arthritic Pain",
                "Pain relief Roll On (Herbal)",
                "Pain Relief Spray with Wintergreen and Nilgiri Oil",
                "1.Joint Care Capsules Herbal",
                "2.Joint Care Capsule with MSM and Glucosamine, Chondroitin Sulphate, Co-Enzyme Q10",
                "Neuro Care",
                "1.Omega, EPA, DHA, Vit-A, Vit-D3, L-Carnosine Syp (200ml)",
                "2.Omega, EPA, DHA, Vitamins & Minerals Cap",
                "3.Co-Enzyme Q10, Astaxanthin, Omega 3Cap",
                "D3 Deficiency",
                "1.Nano 60,000 IU for 5ml bottle for Pediatric use",
                "2.Soft gel 60,00 IU Cap for Adults",
                "Female care",
                "1.Intimate Wash",
                "2.Intimate Gel",
                "3.Uterine Tonic",
                "4.Protein Supplements",
                "5.Mothers Milk Enhancer formulation",
                "Sleep Disorder",
                "1.L-Theanine, Milatonin, 5-Hydroxytryptophan,Grifonia Simplicifolia Tan",
                "2.Milatonin Spray form for better sleep"
            ],
            "products": [
                {
                    "therapy": "Anti Inflammatory Herbal Agent",
                    "genericName": "Nano Curcumin (Water Soluble) 150ml Syp + Tab",
                    "moleculeName": ""
                },
                {
                    "therapy": "Conventional Oncho Care",
                    "genericName": "Nano Curcumin + Piperine + Lycopene Syp + Tab",
                    "moleculeName": ""
                },
                {
                    "therapy": "Antioxidant",
                    "genericName": "1.N-Acetyl Cysteine, Vit C, Sillinium\n2.L-Carnitine, Co-Enzyme Q10,Vit-E, Ala, Omega",
                    "moleculeName": ""
                },
                {
                    "therapy": "Anti Arthritic Pain",
                    "genericName": "Pain relief Roll On (Herbal)\nPain Relief Spray with Wintergreen and Nilgiri Oil\n1.Joint Care Capsules Herbal\n2.Joint Care Capsule with MSM and Glucosamine, Chondroitin Sulphate, Co-Enzyme Q10",
                    "moleculeName": ""
                },
                {
                    "therapy": "Neuro Care",
                    "genericName": "1.Omega, EPA, DHA, Vit-A, Vit-D3, L-Carnosine Syp (200ml)\n2.Omega, EPA, DHA, Vitamins &amp; Minerals Cap\n3.Co-Enzyme Q10, Astaxanthin, Omega 3Cap",
                    "moleculeName": ""
                },
                {
                    "therapy": "D3 Deficiency",
                    "genericName": "1.Nano 60,000 IU for 5ml bottle for Pediatric use\n2.Soft gel 60,00 IU Cap for Adults",
                    "moleculeName": ""
                },
                {
                    "therapy": "Female care",
                    "genericName": "1.Intimate Wash\n2.Intimate Gel\n3.Uterine Tonic\n4.Protein Supplements\n5.Mothers Milk Enhancer formulation",
                    "moleculeName": ""
                },
                {
                    "therapy": "Sleep Disorder",
                    "genericName": "1.L-Theanine, Milatonin, 5-Hydroxytryptophan,Grifonia Simplicifolia Tan\n2.Milatonin Spray form for better sleep",
                    "moleculeName": ""
                }
            ]
        },
        {
            "title": "Anasthetics",
            "slug": "anasthetics",
            "image": "/images/banners/anasthetics.jpg",
            "icon": "✨",
            "accentColor": "#1d4ed8",
            "tagline": "Explore our specialized Anasthetics formulations.",
            "desc": [
                "Where we offer a comprehensive range of high-quality\nanesthetic products exclusively available to\nhealthcare professionals (HCP). As a leading\npharmaceutical company dedicated to healthcare\nexcellence, we prioritize the safety and efficacy of\nour anesthetic solutions.",
                "Our anesthetics portfolio encompasses a diverse\nrange of products tailored to meet the varied needs\nof healthcare providers and patients across\ndifferent medical specialties. From local\nanesthetics for minor procedures to general\nanesthetics for major surgeries, we strive to\nprovide a complete suite of anesthesia options to\nsupport optimal patient care.",
                "At EMYRIS BIOLIFESCIENCES, we place a strong emphasis on\nquality assurance throughout the manufacturing\nprocess. Our anesthetic products are manufactured in\nstate-of-the-art facilities that adhere to strict\nquality control standards and regulatory guidelines.\nWe employ advanced manufacturing technologies and\nrigorous testing procedures to ensure the safety,\npurity, and potency of our products.",
                "We understand the critical role that anesthetics\nplay in ensuring patient comfort and safety during\nmedical procedures. Therefore, our anesthetic\nformulations are meticulously developed and\ncarefully formulated to deliver reliable and\nconsistent anesthesia outcomes while minimizing\nadverse effects.",
                "Healthcare professionals can trust EMYRIS BIOLIFESCIENCES\nfor access to a reliable and comprehensive range of\nanesthetic products that meet the highest standards\nof quality and safety. Our commitment to healthcare\nexcellence extends beyond product quality to\nencompass ongoing support, education, and training\nto empower HCPs in delivering optimal patient care.",
                "For more information about our anesthetic products\nand how they can benefit your clinical practice,\nplease contact us. We are dedicated to supporting\nhealthcare professionals with innovative and\nreliable anesthetic solutions that enhance patient\noutcomes and ensure procedural success.",
                "Anasthesia Range",
                "Premedicant",
                "Gylcopyrolate 0.2mg",
                "Local Anesthetic",
                "Lignocaine 2% W/V in 30ml",
                "Lignocaine 2% W/V + Adrenaline ( 1:200000) 30ml",
                "Bupivacaine 0.25%/0.5%",
                "Induction Agent",
                "Propofol emulsion 1% W/V in 100/200/500 mg vial",
                "Etomidate 20 mg",
                "Reversal Agent",
                "Neostigmine Methylsulphate 0.5mg/ 2.5 mg",
                "Neostigmine 2.5 mg + Glycopyrolate 0.5 mg",
                "Sedative Agent",
                "Dexmedetomidine Hcl 50mg/100mg",
                "Muscle Relaxants",
                "Rocuronium Bromide 50/100 mg",
                "Vecuronium Bromide 4mg/10mg",
                "Atracuriium Besylate 25/50mg"
            ],
            "products": [
                {
                    "therapy": "Premedicant",
                    "genericName": "Gylcopyrolate 0.2mg",
                    "moleculeName": ""
                },
                {
                    "therapy": "Local Anesthetic",
                    "genericName": "Lignocaine 2% W/V in 30ml\nLignocaine 2% W/V + Adrenaline ( 1:200000) 30ml\nBupivacaine 0.25%/0.5%",
                    "moleculeName": ""
                },
                {
                    "therapy": "Induction Agent",
                    "genericName": "Propofol emulsion 1% W/V in 100/200/500 mg vial\nEtomidate 20 mg",
                    "moleculeName": ""
                },
                {
                    "therapy": "Reversal Agent",
                    "genericName": "Neostigmine Methylsulphate 0.5mg/ 2.5 mg\nNeostigmine 2.5 mg + Glycopyrolate 0.5 mg",
                    "moleculeName": ""
                },
                {
                    "therapy": "Sedative Agent",
                    "genericName": "Dexmedetomidine Hcl 50mg/100mg",
                    "moleculeName": ""
                },
                {
                    "therapy": "Muscle Relaxants",
                    "genericName": "Rocuronium Bromide 50/100 mg\nVecuronium Bromide 4mg/10mg\nAtracuriium Besylate 25/50mg",
                    "moleculeName": ""
                }
            ]
        },
        {
            "title": "HIV",
            "slug": "hiv",
            "image": "/images/banners/hiv.jpg",
            "icon": "✨",
            "accentColor": "#1d4ed8",
            "tagline": "Explore our specialized HIV formulations.",
            "desc": [
                "We are dedicated to revolutionizing HIV treatment by introducing affordable and innovative pharmaceutical solutions. Our upcoming line of HIV drugs is meticulously designed to meet the pressing healthcare needs of patients living with HIV/AIDS, offering effective treatment options at accessible prices.",
                "EMYRIS BIOSCIENCES is committed to leveraging cutting-edge research and development to bring forth novel HIV medications that not only effectively manage the virus but also improve the quality of life for patients. Our team of experts is dedicated to formulating HIV drugs that prioritize efficacy, safety, and affordability without compromising on quality.",
                "We understand the challenges faced by HIV patients in accessing essential medications, which is why we are working tirelessly to ensure that our upcoming HIV drug range is affordable and accessible to all. By offering cost-effective solutions, we aim to empower individuals living with HIV/AIDS to adhere to their treatment regimens and achieve better health outcomes.",
                "Our commitment to affordability extends beyond just pricing. We also prioritize patient education, support, and advocacy to ensure that individuals affected by HIV have access to comprehensive care and resources. Through partnerships with healthcare providers, advocacy organizations, and community initiatives, we strive to create a supportive ecosystem for HIV patients.",
                "At EMYRIS BIOLIFESCIENCES, we recognize the urgency of addressing the global HIV epidemic and are dedicated to playing our part in combatting it. Stay tuned for updates on our forthcoming HIV drug offerings, as we continue to work towards providing accessible and effective treatment options for HIV patients worldwide."
            ],
            "products": []
        }
    ],
  services: [
    {
      title: "Research and Development (R&D)",
      desc: "At EMYRIS BIOLIFESCIENCES, we believe that research and development are the cornerstones of innovation. Our R&D team is dedicated to discovering and developing cutting-edge pharmaceutical solutions that address unmet medical needs. With a focus on scientific excellence and collaboration, we strive to bring new therapies and treatments to the market that improve patient outcomes and enhance quality of life.",
      icon: "🔬"
    },
    {
      title: "Manufacturing and Production",
      desc: "Our state-of-the-art manufacturing facilities adhere to the highest standards of quality, safety, and compliance. From formulation development to packaging and distribution, we maintain strict controls and protocols to ensure that every product we market meets rigorous regulatory requirements and exceeds customer expectations.",
      icon: "🏭"
    },
    {
      title: "Regulatory Affairs and Compliance",
      desc: "Navigating the complex landscape of regulatory affairs and compliance is essential to our success and the success of our partners. Our dedicated team of experts works tirelessly to ensure that our products meet all regulatory requirements and adhere to the highest standards of quality and safety. We stay abreast of evolving regulations and guidelines to ensure ongoing compliance and regulatory readiness.",
      icon: "📋"
    },
    {
      title: "Sales and Marketing",
      desc: "Our sales and marketing teams are committed to building strong relationships with healthcare professionals, institutions, and stakeholders throughout India. Through targeted marketing initiatives, educational programs, and strategic partnerships, we strive to raise awareness about our products and therapies and provide valuable support and resources to our customers.",
      icon: "📈"
    },
    {
      title: "Complete Distribution and Logistics",
      desc: "With a solid network of distribution partners and logistics experts, we ensure that our products reach patients and healthcare providers around the country safely and efficiently. Our robust distribution infrastructure and supply chain management capabilities enable us to meet the demands of a rapidly evolving marketplace while maintaining product integrity and reliability.",
      icon: "🚚"
    },
    {
      title: "Customer Support and Service",
      desc: "Exceptional customer support and service are paramount at EMYRIS BIOLIFESCIENCES. Our customer support team is available around the clock to address inquiries, resolve issues, and provide timely assistance to our customers and partners. We are committed to delivering superior products and ensuring that our customers' needs are met with professionalism, courtesy, and cost-effectiveness.",
      icon: "🛠️"
    }
  ],
  advisors: [
    {
      id: 1,
      name: 'Shabbirhusen Akhai',
      role: 'Legal Affairs Advisor',
      image: '/images/assets/advisor-shabbirhusen.jpg',
      bio: 'Mr. Shabir carrying a vast experience in company legal affairs and we are immensely proud to have him in our board of advisors. In Emyris we not only believe in doing things, but also believes in doing same correctly as advised by our esteemed advisors.'
    },
    {
      id: 2,
      name: 'Dr. Bachaspati Dash',
      role: 'Medical Advisor',
      image: '/images/assets/advisor-bachaspati.jpg',
      bio: 'Dr. Bachaspati Dash, esteemed advisor at Emyris Biolifesciences, enriches the company with profound medical insights and strategic guidance, advancing its mission to revolutionize healthcare solutions and improve patient outcomes.'
    },
    {
      id: 3,
      name: 'Mr. Shishir Ranjan Mishra',
      role: 'Strategic Advisor',
      image: '/images/assets/advisor-shishir.jpg',
      bio: 'Mr. Shishir Ranjan Mishra, an esteemed advisor at Emyris Biolifesciences, brings expertise and strategic insight, driving the company\'s mission to advance healthcare solutions and improve patient outcomes through innovation and excellence.'
    },
    {
      id: 4,
      name: 'Mr. Jayanta Kumar Bhutia',
      role: 'Operations & Logistics Advisor',
      image: '/images/assets/advisor-jayanta.jpg',
      bio: 'Mr. Jayanta Kumar Bhutia, an esteemed advisor at Emyris Biolifesciences, contributes invaluable guidance and leadership, steering the company towards achieving its goals in delivering innovative healthcare solutions and enhancing patient care.'
    }
  ],
  doctors: [
    {
      id: 1,
      name: 'Dr. Rajesh Khanna',
      role: 'Consultant Oncologist',
      image: 'https://via.placeholder.com/370x380?text=Dr.+Rajesh+Khanna',
      bio: 'Dr. Khanna is a prominent oncologist with 15+ years of practice in tertiary care hospitals. He advises Emyris on our specialized chemotherapy drugs, patient-centric oncology support structures, and nutritional requirements during critical cancer treatments.'
    },
    {
      id: 2,
      name: 'Dr. Sneha Reddy',
      role: 'Critical Care Specialist',
      image: 'https://via.placeholder.com/370x380?text=Dr.+Sneha+Reddy',
      bio: 'An expert in emergency medicine and clinical nutrition, Dr. Reddy helps Emyris design enteral nutrition solutions, ensuring intensive-care patients receive precise dietary support matching their metabolic profiles.'
    },
    {
      id: 3,
      name: 'Dr. Amit Patel',
      role: 'Pediatric Nutritionist',
      image: 'https://via.placeholder.com/370x380?text=Dr.+Amit+Patel',
      bio: 'Dr. Patel consults on our pediatric nutraceutical and wellness formulations. His research on childhood micro-nutrient deficiencies guides our developers in crafting safe, highly bio-available supplements.'
    }
  ],
  enhancers: [
    {
      id: 1,
      name: 'Silla Padhi',
      role: 'Executive Director',
      image: '/images/assets/enhancer-silla.jpg',
      bio: 'Silla Padhi is a marketing expert in Biotechnology, Healthcare, and FMCG with an MBA in Marketing and Biotechnology. She excels in strategic product marketing across Asian and European markets and is currently pursuing Impact Measurement & Management for the SDGs from Duke University. As Executive Director of EMYRIS BIOLIFESCIENCES, Silla drives the company\'s vision and business development, focusing on delivering high-quality, accessible medicines globally. Her leadership is key to advancing healthcare, expanding market reach, and fostering sustainable growth through innovative, research-driven solutions.'
    },
    {
      id: 2,
      name: 'J.Ranjan Dash',
      role: 'Business Operation Head, India',
      image: '/images/assets/enhancer-jranjan.jpg',
      bio: 'Mr. J. Ranjan Dash is a veteran in industry with MBA in Marketing, having 3 decades of Industry experiences, being associated with National and Multination companies, engaged as Business Operation Head, India. Mr. Dash focuses on Critical Care , Nutrition & Herbo-Nutraceuticals business by improving productivity, streamlining operational issues and eliminating bottlenecks and bringing newer marketing concept into Emyris Biolifesciences Business. His unwavering passion for creativity and relentless pursuit to find best and economical products for consumer benefits, continue to drive Emyris Biotech business to a newer height. His mantra of success is “Build a Team, invest in cultivating their strength to make them challenge-ready”.'
    }
  ],
  testimonials: [
    {
      id: 1,
      name: "Rishita Dash",
      role: "Representative",
      company: "Business Partner Organization",
      quote: "Our partnership with Emyris Biolifesciences has been incredibly fulfilling. Their dedication to quality, innovation, and patient care is visible in every batch of medicines they supply and in the integrity of their clinical operations."
    },
    {
      id: 2,
      name: "Dr. Rajesh Khanna",
      role: "Consultant Oncologist",
      company: "City Tertiary Care Hospital",
      quote: "Emyris's targeted therapies and prompt support channels have made a significant difference in oncologist patient care. Their oncology and critical care drug reliability is absolutely outstanding."
    },
    {
      id: 3,
      name: "Sarah Patel",
      role: "Nurse Practitioner",
      company: "Emergency Critical Care Unit",
      quote: "The enteral nutrition and clinical support feeds provided by Emyris are exceptionally formulated, speeding up post-operative patient recovery in our ICU wards. Their support desk is responsive and professional."
    }
  ],
  logisticPartners: [
    { id: 1, name: "DHL SmartSensor Logistics", scope: "Cold Chain Critical Logistics", icon: "📦" },
    { id: 2, name: "Blue Dart Apex Cold Chain", scope: "Domestic Express Distribution", icon: "✈️" },
    { id: 3, name: "FedEx Custom Critical Care", scope: "Emergency Distribution Channels", icon: "🚀" },
    { id: 4, name: "Emyris Cold-Chain Express", scope: "Regional Warehouse Logistics", icon: "🚚" }
  ],
  markets: [
    { id: 1, name: "Delhi", lat: 28.6139, lng: 77.2090, status: "Active" },
    { id: 2, name: "Lucknow", lat: 26.8467, lng: 80.9462, status: "Active" },
    { id: 3, name: "Bhubaneswar", lat: 20.2961, lng: 85.8245, status: "Active" },
    { id: 4, name: "Kolkata", lat: 22.5726, lng: 88.3639, status: "Active" },
    { id: 5, name: "Guwahati", lat: 26.1445, lng: 91.7362, status: "Active" },
    { id: 6, name: "Hyderabad", lat: 17.3850, lng: 78.4867, status: "Active" },
    { id: 7, name: "Chennai", lat: 13.0827, lng: 80.2707, status: "Active" },
    { id: 8, name: "Ahmedabad", lat: 23.0225, lng: 72.5714, status: "Active" },
    { id: 9, name: "Surat", lat: 21.1702, lng: 72.8311, status: "Active" },
    { id: 10, name: "Rajkot", lat: 22.3039, lng: 70.8022, status: "Active" },
    { id: 11, name: "Vadodara", lat: 22.3072, lng: 73.1812, status: "Active" },
    { id: 12, name: "Mumbai", lat: 19.0760, lng: 72.8777, status: "Active" },
    { id: 13, name: "Pune", lat: 18.5204, lng: 73.8567, status: "Active" },
    { id: 14, name: "Jaipur", lat: 26.9124, lng: 75.7873, status: "Active" }
  ]
};

// Database Initializer
async function initDb() {
  if (!dbEnabled || !sequelize) return;
  try {
    // Attempt to authenticate connection
    await sequelize.authenticate();
    console.log('✅ Connected to PostgreSQL Database.');

    // Run schema sync automatically on standalone servers (Coolify/VPS)
    if (!process.env.NETLIFY && !process.env.VERCEL) {
      await sequelize.sync({ alter: true });
      console.log('✅ Database tables synchronized on VPS/Coolify.');
    } else {
      console.log('ℹ️ Bypassing automated schema sync for Serverless environment.');
    }

    // Load local seed file if available (from Neon backup with local /uploads/ images)
    let seedBranding = defaultBranding;
    let seedPages = defaultPages;
    try {
      const seedPath = path.join(__dirname, 'src', 'data', 'neon_seed.json');
      if (fs.existsSync(seedPath)) {
        const seedData = JSON.parse(fs.readFileSync(seedPath, 'utf8'));
        if (seedData.branding) seedBranding = seedData.branding;
        if (seedData.pages) seedPages = seedData.pages;
      }
    } catch (err) {
      console.error('Could not load neon_seed.json:', err);
    }

    // Seed Config if empty
    const brandRecord = await ConfigRecord.findByPk('branding');
    const pagesRecord = await ConfigRecord.findByPk('pages');

    if (!brandRecord || !pagesRecord) {
      if (!brandRecord) await ConfigRecord.create({ key: 'branding', value: JSON.stringify(seedBranding) });
      if (!pagesRecord) await ConfigRecord.create({ key: 'pages', value: JSON.stringify(seedPages) });
      console.log('✅ Seeded default configurations into database from neon_seed.json.');
    } else {
      // Check if existing database only has placeholder enhancers (fewer than 3 or missing J.Ranjan Dash), upgrade it to full seed
      try {
        const currentPages = JSON.parse(pagesRecord.value);
        const hasRealEnhancers = currentPages.enhancers && currentPages.enhancers.some(e => e.name && e.name.includes('Ranjan'));
        if (!hasRealEnhancers && seedPages.enhancers && seedPages.enhancers.length > 2) {
          await pagesRecord.update({ value: JSON.stringify(seedPages) });
          await brandRecord.update({ value: JSON.stringify(seedBranding) });
          console.log('✅ Upgraded database configuration from placeholders to full seed data!');
        } else {
          // Safe merge: ensure existing branding config is updated with the new header patch color
          const currentBranding = JSON.parse(brandRecord.value);
          if (currentBranding.headerColor === '#ffffff' || currentBranding.headerColor === 'rgba(255, 255, 255, 0.8)' || currentBranding.headerColor === 'rgba(0, 35, 69, 0.85)') {
            currentBranding.headerColor = '#002345';
            currentBranding.headerTextColor = '#ffffff';
            await brandRecord.update({ value: JSON.stringify(currentBranding) });
            console.log('✅ Updated header patch color to #002345 in branding database.');
          }

          let modified = false;
          if (!currentPages.doctors) { currentPages.doctors = seedPages.doctors || defaultPages.doctors; modified = true; }
          if (!currentPages.enhancers) { currentPages.enhancers = seedPages.enhancers || defaultPages.enhancers; modified = true; }
          if (!currentPages.testimonials) { currentPages.testimonials = seedPages.testimonials || defaultPages.testimonials; modified = true; }
          if (!currentPages.logisticPartners) { currentPages.logisticPartners = seedPages.logisticPartners || defaultPages.logisticPartners; modified = true; }
          if (!currentPages.markets) { currentPages.markets = seedPages.markets || defaultPages.markets; modified = true; }
          if (!currentPages.offerings || currentPages.offerings.length <= 2) { currentPages.offerings = seedPages.offerings || defaultPages.offerings; modified = true; }
          if (!currentPages.services || currentPages.services.length < 6) { currentPages.services = seedPages.services || defaultPages.services; modified = true; }
          if (!currentPages.blogs || currentPages.blogs.length === 0) { 
            currentPages.blogs = seedPages.blogs || []; 
            modified = true; 
          } else {
            const catMap = {
              'Easy Ways To Detox Every Room In Home': 'Healthier Living',
              'Antibiotics & Its Role': 'Educational',
              'Enteral nutrition in ICU patients.': 'Educational',
              'Dengue Awareness': 'Health Awareness',
              'What is an ICU ?': 'Educational',
              'Importance of Blood Donation.': 'Health Awareness',
              'Global Wind Day': 'Health Awareness',
              'A good lifestyle': 'Healthier Living',
              'Ventilator "The Life Saviour"': 'Educational',
              'Understanding Organ Donation': 'Health Awareness',
              'Organ donation legalities in India': 'Educational',
              'Know you Kidney': 'Health Awareness',
              'MonkeyPox-Mpox': 'Health Awareness',
              'Maltrodextrin Vs Resistant Maltrodextrin': 'Educational'
            };
            currentPages.blogs.forEach(b => {
              if (b.title && b.title.includes('Global Wind Day') && b.category === 'Latest News') {
                b.category = 'Health Awareness';
                modified = true;
              } else if (b.category === b.title || !b.category || b.category === 'General') {
                b.category = catMap[b.title ? b.title.trim() : ''] || 'Educational';
                modified = true;
              }
            });
          }

          if (modified) {
            await pagesRecord.update({ value: JSON.stringify(currentPages) });
            console.log('✅ Merged missing dynamic tables into Config database.');
          }
        }
      } catch (e) {
        console.error('Failed to merge config tables:', e);
      }
    }
  } catch (err) {
    console.error('❌ Error establishing Postgres connection. Falling back to InMemory mode.', err.message);
    dbError = 'Connection error: ' + err.message;
    dbEnabled = false;
  }
}

// Initialize the Database

// ─── ACTIVE EVENT AUTO-EXPIRY & DATE RANGE HELPERS ─────────────────────────
// Helper to get today's date in Asia/Kolkata (YYYY-MM-DD)
const getTodayDateStr = () => {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
};

// Helper to check and auto-expire event settings if date has passed
const checkAndExpireEventConfig = async (branding, brandRecord = null) => {
  if (!branding) return branding;
  const today = getTodayDateStr();
  let modified = false;
  
  // 1. Expire legacy single event if date passed
  if (branding.activeEndDate && today > branding.activeEndDate) {
    branding.activeConferenceName = '';
    branding.activeState = '';
    branding.activeCity = '';
    branding.activeStartDate = '';
    branding.activeEndDate = '';
    modified = true;
  }

  // 2. Automatically clean expired events from multi-conferences grid
  if (Array.isArray(branding.conferences)) {
    const activeConferences = branding.conferences.filter(c => {
      // If no endDate specified or today is on/before endDate, keep it active
      if (!c.endDate) return true;
      return today <= c.endDate;
    });

    if (activeConferences.length !== branding.conferences.length) {
      branding.conferences = activeConferences;
      modified = true;
      console.log(`[Auto-Expire] Cleaned ${branding.conferences.length - activeConferences.length} expired conference(s) from active grid.`);
    }
  }

  if (modified) {
    if (dbEnabled && brandRecord) {
      try {
        await brandRecord.update({ value: JSON.stringify(branding) });
        console.log(`[Auto-Expire] Saved updated active conference config to database.`);
      } catch (err) {
        console.error('[Auto-Expire Error]:', err);
      }
    } else if (inMemoryConfig && inMemoryConfig.branding) {
      inMemoryConfig.branding = branding;
    }
  }
  return branding;
};

// Helper to determine if an event is currently active for tagging
const getActiveEventDetails = (branding, requestedEvent = null) => {
  if (!branding) return { conferenceName: '', state: '', city: '' };
  const today = getTodayDateStr();

  // If specific event was requested via QR link (?event=...)
  if (requestedEvent && Array.isArray(branding.conferences)) {
    const matched = branding.conferences.find(c => 
      c.id === requestedEvent || 
      c.code === requestedEvent || 
      c.conferenceName?.toLowerCase() === requestedEvent.toLowerCase()
    );
    if (matched) {
      return {
        conferenceName: matched.conferenceName || '',
        state: matched.state || '',
        city: matched.city || ''
      };
    }
  }

  // Fallback: check active conferences array for today's active event
  if (Array.isArray(branding.conferences) && branding.conferences.length > 0) {
    const todayActive = branding.conferences.find(c => {
      const started = !c.startDate || today >= c.startDate;
      const notEnded = !c.endDate || today <= c.endDate;
      return started && notEnded;
    });
    if (todayActive) {
      return {
        conferenceName: todayActive.conferenceName || '',
        state: todayActive.state || '',
        city: todayActive.city || ''
      };
    }
  }

  // Legacy single event fallback
  if (!branding.activeConferenceName) {
    return { conferenceName: '', state: '', city: '' };
  }
  if (branding.activeStartDate && today < branding.activeStartDate) {
    return { conferenceName: '', state: '', city: '' };
  }
  if (branding.activeEndDate && today > branding.activeEndDate) {
    return { conferenceName: '', state: '', city: '' };
  }

  return {
    conferenceName: branding.activeConferenceName || '',
    state: branding.activeState || '',
    city: branding.activeCity || ''
  };
};
// ─────────────────────────────────────────────────────────────────────────────

initDb();

// --- API ENDPOINTS ---

// Admin Login
app.post('/api/admin/login', loginLimiter, (req, res) => {
  const { adminId, password } = req.body;
  const correctId = process.env.ADMIN_ID;
  const correctPass = process.env.ADMIN_PASSWORD;

  if (correctId && correctPass && adminId === correctId && password === correctPass) {
    res.json({ success: true, message: 'Welcome Admin' });
  } else {
    res.status(401).json({ success: false, message: 'Invalid Admin Credentials' });
  }
});

// Get Config (Public)
app.get('/api/config', async (req, res) => {
  const start = Date.now();
  let log = [];
  log.push(`[API] /api/config started`);
  try {
    // Vercel Edge Caching to drastically reduce Fast Origin Transfer
    res.setHeader('Cache-Control', 's-maxage=60, stale-while-revalidate=3600');

    if (dbEnabled) {
      log.push(`[API] /api/config checking DB (dbEnabled=true) after ${Date.now()-start}ms`);
      const brandRecord = await ConfigRecord.findByPk('branding');
      log.push(`[API] /api/config brandRecord fetched after ${Date.now()-start}ms`);
      const pagesRecord = await ConfigRecord.findByPk('pages');
      log.push(`[API] /api/config pagesRecord fetched after ${Date.now()-start}ms`);

      let branding = brandRecord ? JSON.parse(brandRecord.value) : defaultBranding;
      branding = await checkAndExpireEventConfig(branding, brandRecord);
      const pages = pagesRecord ? JSON.parse(pagesRecord.value) : defaultPages;
      log.push(`[API] /api/config parsed JSON after ${Date.now()-start}ms`);

      res.json({ success: true, branding, pages, timing: log.join(' | ') });
    } else {
      log.push(`[API] /api/config fallback used after ${Date.now()-start}ms`);
      // Fallback
      res.json({ 
        success: true, 
        branding: { ...defaultBranding, ...inMemoryConfig.branding }, 
        pages: { ...defaultPages, ...inMemoryConfig.pages },
        timing: log.join(' | ')
      });
    }
  } catch (e) {
    log.push(`[API] /api/config error after ${Date.now()-start}ms: ${e.message}`);
    res.status(500).json({ success: false, error: e.message, timing: log.join(' | ') });
  }
});

// Update Config (Admin only)
app.post('/api/admin/config', requireAdmin, async (req, res) => {
  const { type, data } = req.body; // type can be 'branding' or 'pages'
  if (!['branding', 'pages'].includes(type)) {
    return res.status(400).json({ success: false, error: 'Invalid config type' });
  }

  try {
    if (dbEnabled) {
      const [record, created] = await ConfigRecord.findOrCreate({
        where: { key: type },
        defaults: { value: JSON.stringify(data) }
      });
      if (!created) {
        await record.update({ value: JSON.stringify(data) });
      }
      res.json({ success: true, message: `${type} updated successfully` });
    } else {
      inMemoryConfig[type] = data;
      res.json({ success: true, message: `${type} updated successfully (in memory)` });
    }
  } catch (e) {
    res.status(500).json({ success: false, error: e.message });
  }
});

// Submit Contact Inquiry
app.get('/api/test-email', requireAdmin, async (req, res) => {
  try {
    await transporter.verify();
    let info = await transporter.sendMail({
      from: 'contact@emyrisbio.com',
      to: 'contact@emyrisbio.com',
      subject: "SMTP Test",
      text: "If you see this, SMTP is working."
    });
    res.json({ success: true, message: "Email sent successfully", info });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message, stack: err.stack, code: err.code });
  }
});

app.post('/api/inquiries', formLimiter, async (req, res) => {
  const { name, email, phone, offering, message, captchaToken, fax, visitorId } = req.body;
  // Honeypot check: If the hidden 'fax' field is filled out, it's an automated bot.
  if (fax) {
    console.warn(`Spam bot caught by honeypot on /api/inquiries from ${req.ip}`);
    return res.json({ success: true, message: 'Inquiry submitted successfully.' }); // Fake success
  }

  if (!name || !email || !message) {
    return res.status(400).json({ success: false, error: 'Name, email, and message are required.' });
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email).trim())) {
    if (req.file) { try { fs.unlinkSync(req.file.path); } catch (e) {} }
    return res.status(400).json({ success: false, error: 'Please enter a valid email address.' });
  }
  if (phone && String(phone).replace(/\D/g, '').length < 10) {
    if (req.file) { try { fs.unlinkSync(req.file.path); } catch (e) {} }
    return res.status(400).json({ success: false, error: 'Please enter a valid phone number (at least 10 digits).' });
  }
  // Deep bot text validation
  const botCheck = deepBotCheck({ name, email, message });
  if (botCheck.isSpam) {
    console.warn(`Spam bot caught by deep text check on /api/inquiries from ${req.ip}. Reason: ${botCheck.reason}`);
    return res.json({ success: true, message: 'Inquiry submitted successfully.' }); // Fake success
  }

  const captchaOk = await verifyCaptcha(captchaToken);
  if (!captchaOk) {
    return res.status(400).json({ success: false, error: 'CAPTCHA verification failed. Please try again.' });
  }

  try {
    if (dbEnabled) {
      const ip = getClientIp(req);
      const uaInfo = parseUserAgent(req.headers['user-agent'] || '');
      const geo = await lookupIpGeo(ip, req.headers);
      const senderMeta = { ip: ip.slice(0, 64), country: geo.country || 'Unknown', city: geo.city || '', org: geo.org || '', deviceType: uaInfo.deviceType, browser: uaInfo.browser, visitorId: visitorId ? String(visitorId).slice(0, 80) : null };
      const newInquiry = await Inquiry.create({ name, email, phone, offering, message, ...senderMeta });
      res.json({ success: true, inquiry: newInquiry });
    } else {
      const ip = getClientIp(req);
      const uaInfo = parseUserAgent(req.headers['user-agent'] || '');
      const geo = await lookupIpGeo(ip, req.headers);
      const senderMeta = { ip: ip.slice(0, 64), country: geo.country || 'Unknown', city: geo.city || '', org: geo.org || '', deviceType: uaInfo.deviceType, browser: uaInfo.browser, visitorId: visitorId ? String(visitorId).slice(0, 80) : null };
      const newInquiry = { id: Date.now(), name, email, phone, offering, message, ...senderMeta, status: 'pending', createdAt: new Date() };
      inMemoryInquiries.push(newInquiry);
      res.json({ success: true, inquiry: newInquiry });
    }

    try {
      await transporter.sendMail({
        from: 'contact@emyrisbio.com',
        to: 'contact@emyrisbio.com',
        subject: `New Inquiry from ${name}`,
        text: `You have received a new inquiry.\n\nName: ${name}\nEmail: ${email}\nPhone: ${phone || 'N/A'}\nOffering: ${offering || 'N/A'}\n\nMessage:\n${message}`
      });

      // Send auto-responder to the user
      await transporter.sendMail({
        from: 'contact@emyrisbio.com',
        to: email,
        subject: `Thank you for contacting Emyris Biolifesciences`,
        text: `Dear ${name},\n\nThank you for reaching out to Emyris Biolifesciences. We have received your inquiry and our team will get back to you shortly.\n\nBest regards,\nEmyris Biolifesciences Team`
      });
    } catch (emailErr) {
      console.error("Email sending failed:", emailErr);
    }
  } catch (e) {
    res.status(500).json({ success: false, error: e.message });
  }
});

// ─── ADMIN ROUTES FOR SERVICE SUBMISSIONS ───────────────────────────────────────

// Get Submissions (Admin)
app.get('/api/admin/submissions', requireAdmin, async (req, res) => {
  try {
    if (dbEnabled) {
      const submissions = await FormSubmission.findAll({ order: [['createdAt', 'DESC']] });
      res.json({ success: true, submissions });
    } else {
      res.json({ success: true, submissions: [...inMemorySubmissions].reverse() });
    }
  } catch (e) {
    res.status(500).json({ success: false, error: e.message });
  }
});


// Share Branded QR Standee Card via Email (Admin)
app.post('/api/admin/share-standee', requireAdmin, async (req, res) => {
  const { email, conferenceName, city, state, eventUrl, cardImageData } = req.body;
  if (!email) {
    return res.status(400).json({ success: false, error: 'Recipient email is required' });
  }
  try {
    const attachments = [];
    if (cardImageData) {
      const base64Data = cardImageData.replace(/^data:image\/\w+;base64,/, '');
      attachments.push({
        filename: `${(conferenceName || 'Conference').replace(/[^a-zA-Z0-9_-]/g, '_')}_QR_Standee.png`,
        content: Buffer.from(base64Data, 'base64'),
        cid: 'standeeQr'
      });
    }

    await transporter.sendMail({
      from: `"Emyris Biolifesciences" <${process.env.EMAIL_USER || 'contact@emyrisbio.com'}>`,
      to: email,
      subject: `Printable Doctor Registration QR Standee: ${conferenceName || 'Medical Conference'} (${city || ''})`,
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 620px; margin: auto; padding: 25px; border: 1px solid #e2e8f0; border-radius: 10px; background-color: #ffffff;">
          <h2 style="color: #0284c7; margin-top: 0;">Emyris Biolifesciences</h2>
          <h3 style="color: #0f172a; margin-top: 5px;">Doctor Details Registration - Official Standee</h3>
          <p>Hello Team,</p>
          <p>Attached is the high-resolution, ready-to-print Doctor Registration QR Code Standee for <strong>${conferenceName || 'Medical Conference'}</strong> in <strong>${city || ''}${state ? ', ' + state : ''}</strong>.</p>
          <div style="background-color: #f0fdf4; border: 1px solid #bbf7d0; padding: 12px 16px; border-radius: 6px; margin: 15px 0;">
            <p style="margin: 0; color: #166534; font-weight: bold;">Direct Online Registration Link:</p>
            <p style="margin: 4px 0 0 0;"><a href="${eventUrl}" style="color: #0284c7; word-break: break-all;">${eventUrl}</a></p>
          </div>
          <p>Please print this graphic in color and display it prominently on the stall standee or acrylic table stand.</p>
          <br/>
          <hr style="border: none; border-top: 1px solid #e2e8f0;"/>
          <p style="color: #64748b; font-size: 0.85rem; margin-bottom: 0;">Enhancing Life, Excelling in Care — Emyris Biolifesciences</p>
        </div>
      `,
      attachments
    });

    res.json({ success: true, message: 'Standee card sent successfully!' });
  } catch (err) {
    console.error('Error sending standee email:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

// Bulk/Single Doctor Mailer with Zoho Rate-Limiting Protection (Admin)
app.post('/api/admin/send-doctor-mailer', requireAdmin, async (req, res) => {
  const { recipients, subject, bodyHtml, attachment } = req.body;
  if (!Array.isArray(recipients) || recipients.length === 0) {
    return res.status(400).json({ success: false, error: 'At least one recipient doctor is required.' });
  }
  if (!subject || !bodyHtml) {
    return res.status(400).json({ success: false, error: 'Subject and email body are required.' });
  }

  // Pre-filter valid emails
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  const validRecipients = recipients.filter(r => r && r.email && emailRegex.test(r.email.trim()));
  const skippedCount = recipients.length - validRecipients.length;

  if (validRecipients.length === 0) {
    return res.status(400).json({ 
      success: false, 
      error: 'None of the selected doctors have a valid email address.' 
    });
  }

  // Prepare optional attachment
  const mailAttachments = [];
  if (attachment && attachment.content && attachment.filename) {
    const base64Data = attachment.content.replace(/^data:.*?;base64,/, '');
    mailAttachments.push({
      filename: attachment.filename,
      content: Buffer.from(base64Data, 'base64')
    });
  }

  const results = {
    total: recipients.length,
    valid: validRecipients.length,
    sent: 0,
    failed: 0,
    skipped: skippedCount,
    errors: []
  };

  // Safe Sequential Send with 2.5-second throttling between emails
  const delay = (ms) => new Promise(resolve => setTimeout(resolve, ms));

  for (let i = 0; i < validRecipients.length; i++) {
    const dr = validRecipients[i];
    const drName = dr.name || 'Doctor';
    const confName = dr.conferenceName || 'the Medical Conference';
    
    // Replace personalization tokens
    const personalizedHtml = bodyHtml
      .replace(/{doctor_name}/gi, drName)
      .replace(/{name}/gi, drName)
      .replace(/{conference}/gi, confName);

    try {
      await transporter.sendMail({
        from: `"Emyris Biolifesciences" <${process.env.EMAIL_USER || 'contact@emyrisbio.com'}>`,
        to: dr.email.trim(),
        subject: subject.replace(/{doctor_name}/gi, drName),
        html: `
          <div style="font-family: Arial, sans-serif; max-width: 650px; margin: auto; padding: 25px; border: 1px solid #e2e8f0; border-radius: 12px; background-color: #ffffff;">
            <div style="border-bottom: 2px solid #0284c7; padding-bottom: 12px; margin-bottom: 18px; display: flex; align-items: center; justify-content: space-between;">
              <h2 style="color: #0284c7; margin: 0; font-size: 20px;">Emyris Biolifesciences</h2>
              <span style="font-size: 11px; color: #64748b; font-style: italic;">Enhancing Life, Excelling in Care</span>
            </div>
            
            <div style="color: #1e293b; font-size: 14px; line-height: 1.6;">
              ${personalizedHtml}
            </div>

            <div style="margin-top: 24px; padding-top: 14px; border-top: 1px solid #e2e8f0; font-size: 12px; color: #64748b; text-align: center;">
              <p style="margin: 0;">Emyris Biolifesciences • Innovating Healthcare Solutions</p>
              <p style="margin: 4px 0 0 0;"><a href="https://www.emyrisbio.com" style="color: #0284c7; text-decoration: none;">www.emyrisbio.com</a> | <a href="mailto:contact@emyrisbio.com" style="color: #0284c7; text-decoration: none;">contact@emyrisbio.com</a></p>
            </div>
          </div>
        `,
        attachments: mailAttachments
      });
      results.sent++;
    } catch (err) {
      console.error(`Failed sending mailer to ${dr.email}:`, err.message);
      results.failed++;
      results.errors.push({ email: dr.email, name: drName, error: err.message });
    }

    // Rate-limit throttle if not the last recipient
    if (i < validRecipients.length - 1) {
      await delay(2500); // 2.5 seconds gap per email for Zoho SMTP safety
    }
  }

  res.json({
    success: results.sent > 0,
    results,
    message: `Batch complete: ${results.sent} sent successfully, ${results.skipped} skipped, ${results.failed} failed.`
  });
});

app.get('/api/admin/conference-visitors', requireAdmin, async (req, res) => {
  try {
    if (dbEnabled && ConferenceVisitor) {
      const visitors = await ConferenceVisitor.findAll({ order: [['createdAt', 'DESC']] });
      res.json({ success: true, visitors });
    } else {
      res.json({ success: true, visitors: [...inMemoryConferenceVisitors].reverse() });
    }
  } catch (e) {
    res.status(500).json({ success: false, error: e.message });
  }
});

// Update Conference Visitor (Admin)
app.put('/api/admin/conference-visitors/:id', requireAdmin, async (req, res) => {
  const { name, email, phone, hospitalAttached, address, conferenceName, state, city } = req.body;
  try {
    if (dbEnabled && ConferenceVisitor) {
      const visitor = await ConferenceVisitor.findByPk(req.params.id);
      if (!visitor) return res.status(404).json({ success: false, error: 'Visitor not found' });
      await visitor.update({ name, email, phone, hospitalAttached, address, conferenceName, state, city });
      res.json({ success: true, message: 'Visitor updated successfully' });
    } else {
      const idx = inMemoryConferenceVisitors.findIndex(v => v.id.toString() === req.params.id);
      if (idx !== -1) {
        inMemoryConferenceVisitors[idx] = { ...inMemoryConferenceVisitors[idx], name, email, phone, hospitalAttached, address, conferenceName, state, city };
        res.json({ success: true, message: 'Visitor updated successfully' });
      } else {
        res.status(404).json({ success: false, error: 'Visitor not found' });
      }
    }
  } catch (e) {
    res.status(500).json({ success: false, error: e.message });
  }
});

// Bulk Delete Conference Visitors (Admin)
app.post('/api/admin/conference-visitors/bulk-delete', requireAdmin, async (req, res) => {
  const { ids } = req.body;
  if (!Array.isArray(ids) || ids.length === 0) {
    return res.status(400).json({ success: false, error: 'No IDs provided for deletion.' });
  }
  try {
    if (dbEnabled && ConferenceVisitor) {
      await ConferenceVisitor.destroy({ where: { id: ids } });
      res.json({ success: true, message: 'Visitors deleted successfully' });
    } else {
      inMemoryConferenceVisitors = inMemoryConferenceVisitors.filter(v => !ids.includes(v.id));
      res.json({ success: true, message: 'Visitors deleted successfully' });
    }
  } catch (e) {
    res.status(500).json({ success: false, error: e.message });
  }
});

// Bulk Update Conference Visitors (Admin)
app.post('/api/admin/conference-visitors/bulk-update', requireAdmin, async (req, res) => {
  const { ids, conferenceName, state, city } = req.body;
  if (!Array.isArray(ids) || ids.length === 0) {
    return res.status(400).json({ success: false, error: 'No IDs provided for update.' });
  }
  
  // Construct update object dynamically to only update provided fields
  const updateData = {};
  if (conferenceName !== undefined) updateData.conferenceName = conferenceName;
  if (state !== undefined) updateData.state = state;
  if (city !== undefined) updateData.city = city;
  
  try {
    if (dbEnabled && ConferenceVisitor) {
      await ConferenceVisitor.update(updateData, { where: { id: ids } });
      res.json({ success: true, message: 'Visitors updated successfully' });
    } else {
      inMemoryConferenceVisitors = inMemoryConferenceVisitors.map(v => ids.includes(v.id) ? { ...v, ...updateData } : v);
      res.json({ success: true, message: 'Visitors updated successfully' });
    }
  } catch (e) {
    res.status(500).json({ success: false, error: e.message });
  }
});

// Single Delete Conference Visitor (Admin)
app.delete('/api/admin/conference-visitors/:id', requireAdmin, async (req, res) => {
  try {
    if (dbEnabled && ConferenceVisitor) {
      const visitor = await ConferenceVisitor.findByPk(req.params.id);
      if (!visitor) return res.status(404).json({ success: false, error: 'Visitor not found' });
      await visitor.destroy();
      res.json({ success: true, message: 'Visitor deleted successfully' });
    } else {
      inMemoryConferenceVisitors = inMemoryConferenceVisitors.filter(v => v.id.toString() !== req.params.id);
      res.json({ success: true, message: 'Visitor deleted successfully' });
    }
  } catch (e) {
    res.status(500).json({ success: false, error: e.message });
  }
});

// Update Submission Status (Admin)
app.put('/api/admin/submissions/:id', requireAdmin, async (req, res) => {
  const { status } = req.body;
  try {
    if (dbEnabled) {
      const submission = await FormSubmission.findByPk(req.params.id);
      if (!submission) return res.status(404).json({ success: false, error: 'Submission not found' });
      await submission.update({ status });
      res.json({ success: true, submission });
    } else {
      const idx = inMemorySubmissions.findIndex(s => s.id == req.params.id);
      if (idx === -1) return res.status(404).json({ success: false, error: 'Submission not found' });
      inMemorySubmissions[idx].status = status;
      res.json({ success: true, submission: inMemorySubmissions[idx] });
    }
  } catch (e) {
    res.status(500).json({ success: false, error: e.message });
  }
});

// Delete Submission (Admin)
app.delete('/api/admin/submissions/:id', requireAdmin, async (req, res) => {
  try {
    if (dbEnabled) {
      const deleted = await FormSubmission.destroy({ where: { id: req.params.id } });
      res.json({ success: true, deleted: deleted > 0 });
    } else {
      inMemorySubmissions = inMemorySubmissions.filter(s => s.id != req.params.id);
      res.json({ success: true });
    }
  } catch (e) {
    res.status(500).json({ success: false, error: e.message });
  }
});

// Get Inquiries (Admin)
app.get('/api/admin/inquiries', requireAdmin, async (req, res) => {
  try {
    if (dbEnabled) {
      const inquiries = await Inquiry.findAll({ order: [['createdAt', 'DESC']] });
      res.json({ success: true, inquiries });
    } else {
      res.json({ success: true, inquiries: [...inMemoryInquiries].reverse() });
    }
  } catch (e) {
    res.status(500).json({ success: false, error: e.message });
  }
});

// Update Inquiry Status (Admin)
app.put('/api/admin/inquiries/:id', requireAdmin, async (req, res) => {
  const { status } = req.body;
  try {
    if (dbEnabled) {
      const inquiry = await Inquiry.findByPk(req.params.id);
      if (!inquiry) return res.status(404).json({ success: false, error: 'Inquiry not found' });
      await inquiry.update({ status });
      res.json({ success: true, inquiry });
    } else {
      const idx = inMemoryInquiries.findIndex(i => i.id == req.params.id);
      if (idx === -1) return res.status(404).json({ success: false, error: 'Inquiry not found' });
      inMemoryInquiries[idx].status = status;
      res.json({ success: true, inquiry: inMemoryInquiries[idx] });
    }
  } catch (e) {
    res.status(500).json({ success: false, error: e.message });
  }
});

// Delete Inquiry (Admin)
app.delete('/api/admin/inquiries/:id', requireAdmin, async (req, res) => {
  try {
    if (dbEnabled) {
      const deleted = await Inquiry.destroy({ where: { id: req.params.id } });
      res.json({ success: true, deleted: deleted > 0 });
    } else {
      inMemoryInquiries = inMemoryInquiries.filter(i => i.id != req.params.id);
      res.json({ success: true });
    }
  } catch (e) {
    res.status(500).json({ success: false, error: e.message });
  }
});

// Submit Career Application
app.post('/api/careers', formLimiter, upload.single('resume'), async (req, res) => {
  const { name, email, phone, position, experience, message, captchaToken, fax } = req.body;

  // Honeypot check
  if (fax) {
    if (req.file) { try { fs.unlinkSync(req.file.path); } catch (e) {} }
    console.warn(`Spam bot caught by honeypot on /api/careers from ${req.ip}`);
    return res.json({ success: true, message: 'Application submitted successfully.' }); // Fake success
  }

  if (!name || !email || !position) {
    if (req.file) {
      try { fs.unlinkSync(req.file.path); } catch (e) {}
    }
    return res.status(400).json({ success: false, error: 'Name, email, and position are required.' });
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email).trim())) {
    if (req.file) { try { fs.unlinkSync(req.file.path); } catch (e) {} }
    return res.status(400).json({ success: false, error: 'Please enter a valid email address.' });
  }
  if (phone && String(phone).replace(/\D/g, '').length < 10) {
    if (req.file) { try { fs.unlinkSync(req.file.path); } catch (e) {} }
    return res.status(400).json({ success: false, error: 'Please enter a valid phone number (at least 10 digits).' });
  }
  // Deep bot text validation
  const botCheck = deepBotCheck({ name, email, message: message || '' });
  if (botCheck.isSpam) {
    if (req.file) { try { fs.unlinkSync(req.file.path); } catch (e) {} }
    console.warn(`Spam bot caught by deep text check on /api/careers from ${req.ip}. Reason: ${botCheck.reason}`);
    return res.json({ success: true, message: 'Application submitted successfully.' }); // Fake success
  }

  const captchaOk = await verifyCaptcha(captchaToken);
  if (!captchaOk) {
    if (req.file) { try { fs.unlinkSync(req.file.path); } catch (e) {} }
    return res.status(400).json({ success: false, error: 'CAPTCHA verification failed. Please try again.' });
  }

  let resumeData = null;
  let resumeFileName = null;
  let resumeFileType = null;

  if (req.file) {
    try {
      const fileBuffer = fs.readFileSync(req.file.path);
      resumeData = fileBuffer.toString('base64');
      resumeFileName = req.file.originalname;
      resumeFileType = req.file.mimetype;
      fs.unlinkSync(req.file.path); // cleanup temp upload
    } catch (err) {
      console.error("Error reading uploaded CV file:", err);
    }
  }

  try {
    if (dbEnabled) {
      const newApp = await Career.create({ name, email, phone, position, experience, resumeData, resumeFileName, resumeFileType, message });
      res.json({ success: true, application: { id: newApp.id, name: newApp.name, email: newApp.email, position: newApp.position, resumeFileName } });
    } else {
      const newApp = { id: Date.now(), name, email, phone, position, experience, resumeData, resumeFileName, resumeFileType, message, status: 'pending', createdAt: new Date() };
      inMemoryCareers.push(newApp);
      res.json({ success: true, application: { id: newApp.id, name: newApp.name, email: newApp.email, position: newApp.position, resumeFileName } });
    }

    let mailOptions = {
      from: 'contact@emyrisbio.com',
      to: 'contact@emyrisbio.com',
      subject: `New Career Application from ${name}`,
      text: `You have received a new career application.\n\nName: ${name}\nEmail: ${email}\nPhone: ${phone || 'N/A'}\nPosition: ${position}\nExperience: ${experience || 'N/A'}\n\nMessage:\n${message || 'N/A'}`
    };
    if (resumeData) {
      mailOptions.attachments = [{
        filename: resumeFileName,
        content: Buffer.from(resumeData, 'base64'),
        contentType: resumeFileType
      }];
    }
    try {
      await transporter.sendMail(mailOptions);

      // Send auto-responder to the applicant
      await transporter.sendMail({
        from: 'contact@emyrisbio.com',
        to: email,
        subject: `Application Received - Emyris Biolifesciences`,
        text: `Dear ${name},\n\nThank you for applying for the ${position} position at Emyris Biolifesciences. We have successfully received your application and resume. Our HR team will review your profile and contact you if your qualifications match our requirements.\n\nBest regards,\nEmyris Biolifesciences HR Team`
      });
    } catch (emailErr) {
      console.error("Email sending failed:", emailErr);
    }
  } catch (e) {
    res.status(500).json({ success: false, error: e.message });
  }
});

// Submit Form (for Services Pages)
app.post('/api/submissions', formLimiter, upload.single('attachment'), async (req, res) => {
  const { name, email, subject, phone, message, servicePage, captchaToken, fax, visitorId } = req.body;

  // Honeypot check
  if (fax) {
    if (req.file) { try { fs.unlinkSync(req.file.path); } catch (e) {} }
    console.warn(`Spam bot caught by honeypot on /api/submissions from ${req.ip}`);
    return res.json({ success: true, message: 'Submission successful.' }); // Fake success
  }

  if (!name || !email || !message) {
    if (req.file) {
      try { fs.unlinkSync(req.file.path); } catch (e) {}
    }
    return res.status(400).json({ success: false, error: 'Name, email, and message are required.' });
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email).trim())) {
    if (req.file) { try { fs.unlinkSync(req.file.path); } catch (e) {} }
    return res.status(400).json({ success: false, error: 'Please enter a valid email address.' });
  }
  if (phone && String(phone).replace(/\D/g, '').length < 10) {
    if (req.file) { try { fs.unlinkSync(req.file.path); } catch (e) {} }
    return res.status(400).json({ success: false, error: 'Please enter a valid phone number (at least 10 digits).' });
  }
  // Deep bot text validation
  const botCheck = deepBotCheck({ name, email, message });
  if (botCheck.isSpam) {
    if (req.file) { try { fs.unlinkSync(req.file.path); } catch (e) {} }
    console.warn(`Spam bot caught by deep text check on /api/submissions from ${req.ip}. Reason: ${botCheck.reason}`);
    return res.json({ success: true, message: 'Submission successful.' }); // Fake success
  }

  const captchaOk = await verifyCaptcha(captchaToken);
  if (!captchaOk) {
    if (req.file) { try { fs.unlinkSync(req.file.path); } catch (e) {} }
    return res.status(400).json({ success: false, error: 'CAPTCHA verification failed. Please try again.' });
  }

  let attachmentData = null;
  let attachmentFileName = null;
  let attachmentFileType = null;

  if (req.file) {
    try {
      const fileBuffer = fs.readFileSync(req.file.path);
      attachmentData = fileBuffer.toString('base64');
      attachmentFileName = req.file.originalname;
      attachmentFileType = req.file.mimetype;
      fs.unlinkSync(req.file.path);
    } catch (err) {
      console.error("Error reading uploaded attachment:", err);
    }
  }

  try {
    if (dbEnabled) {
      const ip = getClientIp(req);
      const uaInfo = parseUserAgent(req.headers['user-agent'] || '');
      const geo = await lookupIpGeo(ip, req.headers);
      const senderMeta = { ip: ip.slice(0, 64), country: geo.country || 'Unknown', city: geo.city || '', org: geo.org || '', deviceType: uaInfo.deviceType, browser: uaInfo.browser, visitorId: visitorId ? String(visitorId).slice(0, 80) : null };
      const newSubmission = await FormSubmission.create({ name, email, subject, phone, message, servicePage, attachmentData, attachmentFileName, attachmentFileType, ...senderMeta });
      res.json({ success: true, submission: { id: newSubmission.id, name: newSubmission.name, email: newSubmission.email } });
    } else {
      const ip = getClientIp(req);
      const uaInfo = parseUserAgent(req.headers['user-agent'] || '');
      const geo = await lookupIpGeo(ip, req.headers);
      const senderMeta = { ip: ip.slice(0, 64), country: geo.country || 'Unknown', city: geo.city || '', org: geo.org || '', deviceType: uaInfo.deviceType, browser: uaInfo.browser, visitorId: visitorId ? String(visitorId).slice(0, 80) : null };
      const newSubmission = { id: Date.now(), name, email, subject, phone, message, servicePage, attachmentData, attachmentFileName, attachmentFileType, ...senderMeta, status: 'pending', createdAt: new Date() };
      inMemorySubmissions.push(newSubmission);
      res.json({ success: true, submission: { id: newSubmission.id, name: newSubmission.name, email: newSubmission.email } });
    }

    let mailOptions = {
      from: 'contact@emyrisbio.com',
      to: 'contact@emyrisbio.com',
      subject: `New Contact Submission from ${name}: ${subject || 'No Subject'}`,
      text: `You have received a new contact submission.\n\nName: ${name}\nEmail: ${email}\nPhone: ${phone || 'N/A'}\nService Area: ${servicePage || 'N/A'}\n\nMessage:\n${message}`
    };
    if (attachmentData) {
      mailOptions.attachments = [{
        filename: attachmentFileName,
        content: Buffer.from(attachmentData, 'base64'),
        contentType: attachmentFileType
      }];
    }
    try {
      await transporter.sendMail(mailOptions);

      // Send auto-responder to the user
      await transporter.sendMail({
        from: 'contact@emyrisbio.com',
        to: email,
        subject: `Thank you for contacting Emyris Biolifesciences`,
        text: `Dear ${name},\n\nThank you for your message regarding ${servicePage || 'our services'}. We have received your submission and one of our representatives will contact you shortly.\n\nBest regards,\nEmyris Biolifesciences Team`
      });
    } catch (emailErr) {
      console.error("Email sending failed:", emailErr);
    }
  } catch (e) {
    res.status(500).json({ success: false, error: e.message });
  }
});

// Get Career Applications (Admin)
app.get('/api/admin/careers', requireAdmin, async (req, res) => {
  try {
    if (dbEnabled) {
      const applications = await Career.findAll({ order: [['createdAt', 'DESC']] });
      res.json({ success: true, applications });
    } else {
      res.json({ success: true, applications: [...inMemoryCareers].reverse() });
    }
  } catch (e) {
    res.status(500).json({ success: false, error: e.message });
  }
});

// Update Career Application Status (Admin)
app.put('/api/admin/careers/:id', requireAdmin, async (req, res) => {
  const { status } = req.body;
  try {
    if (dbEnabled) {
      const appRecord = await Career.findByPk(req.params.id);
      if (!appRecord) return res.status(404).json({ success: false, error: 'Application not found' });
      await appRecord.update({ status });
      res.json({ success: true, application: appRecord });
    } else {
      const idx = inMemoryCareers.findIndex(c => c.id == req.params.id);
      if (idx === -1) return res.status(404).json({ success: false, error: 'Application not found' });
      inMemoryCareers[idx].status = status;
      res.json({ success: true, application: inMemoryCareers[idx] });
    }
  } catch (e) {
    res.status(500).json({ success: false, error: e.message });
  }
});

// Delete Career Application (Admin)
app.delete('/api/admin/careers/:id', requireAdmin, async (req, res) => {
  try {
    if (dbEnabled) {
      const deleted = await Career.destroy({ where: { id: req.params.id } });
      res.json({ success: true, deleted: deleted > 0 });
    } else {
      inMemoryCareers = inMemoryCareers.filter(c => c.id != req.params.id);
      res.json({ success: true });
    }
  } catch (e) {
    res.status(500).json({ success: false, error: e.message });
  }
});

// Download CV from DB
app.get('/api/admin/careers/:id/cv', requireAdmin, async (req, res) => {
  try {
    let cvRecord;
    if (dbEnabled) {
      cvRecord = await Career.findByPk(req.params.id);
    } else {
      cvRecord = inMemoryCareers.find(c => c.id == req.params.id);
    }

    if (!cvRecord || !cvRecord.resumeData) {
      return res.status(404).send('CV file not found.');
    }

    const buffer = Buffer.from(cvRecord.resumeData, 'base64');
    res.setHeader('Content-Type', cvRecord.resumeFileType || 'application/octet-stream');
    res.setHeader('Content-Disposition', `attachment; filename="${cvRecord.resumeFileName || 'resume.pdf'}"`);
    res.send(buffer);
  } catch (err) {
    res.status(500).send(err.message);
  }
});

// Conference Check-in Endpoint
app.post('/api/conference-checkin', async (req, res) => {
  try {
    const { name, address, hospitalAttached, phone, email, event } = req.body;
    const requestedEvent = event || req.query.event;
    
    if (!name || !phone) {
      return res.status(400).json({ success: false, error: 'Name and phone are required.' });
    }

    let branding = null;
    let brandRecord = null;
    if (dbEnabled) {
      brandRecord = await ConfigRecord.findByPk('branding');
      if (brandRecord) {
        branding = JSON.parse(brandRecord.value);
        branding = await checkAndExpireEventConfig(branding, brandRecord);
      }
    } else {
      branding = inMemoryConfig.branding || {};
      branding = await checkAndExpireEventConfig(branding, null);
    }

    const today = getTodayDateStr();

    // Check if specifically requested event is upcoming or concluded
    if (requestedEvent) {
      let matched = null;
      if (Array.isArray(branding.conferences)) {
        matched = branding.conferences.find(c => 
          c.id === requestedEvent || 
          c.code === requestedEvent || 
          c.conferenceName?.toLowerCase() === requestedEvent.toLowerCase()
        );
      }
      if (matched) {
        if (matched.startDate && today < matched.startDate) {
          return res.status(400).json({ 
            success: false, 
            status: 'UPCOMING',
            error: `Registration for ${matched.conferenceName} will open on ${matched.startDate}.` 
          });
        }
        if (matched.endDate && today > matched.endDate) {
          return res.status(400).json({ 
            success: false, 
            status: 'CONCLUDED',
            error: `Registration for ${matched.conferenceName} has officially concluded.` 
          });
        }
      } else {
        // Event code or 'primary' was given, but is not active or has concluded
        return res.status(400).json({
          success: false,
          status: 'CONCLUDED',
          error: `Registration for this conference has officially concluded.`
        });
      }
    }

    const { conferenceName, state, city } = getActiveEventDetails(branding, requestedEvent);
    let savedRecord = { name, address, hospitalAttached, phone, email, conferenceName, state, city, status: 'active', createdAt: new Date() };

    if (dbEnabled && ConferenceVisitor) {
      const newRecord = await ConferenceVisitor.create({ name, address, hospitalAttached, phone, email, conferenceName, state, city });
      savedRecord = newRecord.toJSON();
    } else {
      savedRecord.id = inMemoryConferenceVisitors.length + 1;
      inMemoryConferenceVisitors.push(savedRecord);
    }
    
    // Send email to customer
    if (email) {
      try {
        await transporter.sendMail({
          from: `"Emyris Biolifesciences" <${process.env.EMAIL_USER || 'contact@emyrisbio.com'}>`,
          to: email,
          subject: 'Thank You for Visiting Emyris Biolifesciences',
          html: `<p>Dear ${name},</p>
                 <p>Thank you for visiting the Emyris Biolifesciences stall. It was a pleasure having you.</p>
                 <p>We look forward to connecting with you again!</p>
                 <br/><p>Best Regards,</p><p>Emyris Biolifesciences Team</p>`
        });
      } catch (e) {
        console.error('Error sending customer thank you email:', e);
      }
    }

    // Send email to admin
    try {
      await transporter.sendMail({
        from: `"Conference Check-in" <${process.env.EMAIL_USER || 'contact@emyrisbio.com'}>`,
        to: 'contact@emyrisbio.com',
        subject: `New Conference Check-in: ${name}`,
        html: `<h3>New Conference Visitor Check-in</h3>
               <p><strong>Name:</strong> ${name}</p>
               <p><strong>Phone:</strong> ${phone}</p>
               <p><strong>Email:</strong> ${email || 'N/A'}</p>
               <p><strong>Hospital Attached:</strong> ${hospitalAttached || 'N/A'}</p>
               <p><strong>Address:</strong> ${address || 'N/A'}</p>`
      });
    } catch (e) {
      console.error('Error sending admin notification email:', e);
    }

    res.status(200).json({ success: true, message: 'Welcome to Emyris!', data: savedRecord });
  } catch (error) {
    console.error('Conference check-in error:', error);
    res.status(500).json({ success: false, error: 'Failed to process check-in.' });
  }
});

// Cloudinary & Local VPS File Upload Endpoint (Admin Only)
const vpsUploadsDir = path.join(__dirname, 'uploads');
if (!fs.existsSync(vpsUploadsDir)) {
  fs.mkdirSync(vpsUploadsDir, { recursive: true });
}
app.use('/uploads', express.static(vpsUploadsDir));

app.post('/api/admin/upload', requireAdmin, uploadImage.single('file'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, error: 'No file uploaded' });
    }

    if (cloudinaryConfigured) {
      const result = await cloudinary.uploader.upload(req.file.path, {
        folder: 'emyrisweb/branding',
        format: 'webp'
      });

      // Cleanup local file synchronously
      try {
        fs.unlinkSync(req.file.path);
      } catch (err) {
        console.error('Failed to delete temp file:', err);
      }

      res.json({ success: true, url: result.secure_url });
    } else {
      // Local HostyCare VPS Disk Storage Fallback
      let filename = path.basename(req.file.path);
      if (!filename.toLowerCase().endsWith('.webp')) {
        filename = `${filename.replace(/\.[^/.]+$/, '')}.webp`;
      }
      const targetPath = path.join(vpsUploadsDir, filename);
      fs.copyFileSync(req.file.path, targetPath);
      try {
        fs.unlinkSync(req.file.path);
      } catch (err) {}
      console.log(`✅ Stored image locally on VPS: /uploads/${filename}`);
      res.json({ success: true, url: `/uploads/${filename}` });
    }
  } catch (e) {
    console.error('Upload Error:', e);
    res.status(500).json({ success: false, error: e.message });
  }
});

// ─── VISITOR ANALYTICS & TRACKING ──────────────────────────────────────────────
const ipGeoCache = new Map();

const getClientIp = (req) => {
  const cfIp = req.headers['cf-connecting-ip'];
  const nfIp = req.headers['x-nf-client-connection-ip'];
  const xff = req.headers['x-forwarded-for'];
  let raw = cfIp || nfIp || (typeof xff === 'string' ? xff.split(',')[0].trim() : '') || req.ip || '';
  if (raw.startsWith('::ffff:')) raw = raw.slice(7);
  return raw;
};

const isPrivateOrLocalIp = (ip) => {
  if (!ip || ip === '::1' || ip === '127.0.0.1' || ip === 'localhost') return true;
  if (ip.startsWith('10.') || ip.startsWith('192.168.') || ip.startsWith('172.16.') || ip.startsWith('172.17.') || ip.startsWith('172.18.') || ip.startsWith('172.19.') || ip.startsWith('172.2') || ip.startsWith('172.30.') || ip.startsWith('172.31.')) return true;
  return false;
};

const isHostingOrTransitOrg = (org = '') => {
  return /traffictransitsolution|amazon|aws|google cloud|digitalocean|ovh|hetzner|linode|akamai|vultr|microsoft azure|cloudflare|datacenter|data center|hosting|colocation|colo|vps|server|transit|proxy|vpn/i.test(org);
};

const classifyVisit = (v) => {
  const org = v.org || '';
  const os = v.os || '';
  const ua = v.userAgent || '';
  const netType = v.networkType || (isHostingOrTransitOrg(org) ? 'hosting' : 'isp');

  if (v.isBot) {
    return {
      visitorClassification: 'Bot',
      classificationReason: v.botReason || 'Automated User-Agent / Bot'
    };
  }
  if (/bot|crawler|spider|slurp|headless|puppeteer|playwright|selenium|phantomjs|lighthouse|pingdom|uptime|curl|wget|python-requests|axios|scrapy|go-http-client/i.test(ua)) {
    return {
      visitorClassification: 'Bot',
      classificationReason: 'Automated User-Agent'
    };
  }
  if ((netType === 'hosting' || netType === 'proxy' || isHostingOrTransitOrg(org)) && os === 'Linux') {
    return {
      visitorClassification: 'Bot',
      classificationReason: `Data center / transit IP (${org || netType}) + Linux browser`
    };
  }
  if (netType === 'hosting' || netType === 'proxy' || isHostingOrTransitOrg(org)) {
    return {
      visitorClassification: 'VPN / Data Center',
      classificationReason: `Hosting or proxy network (${org || netType})`
    };
  }
  return {
    visitorClassification: 'Genuine',
    classificationReason: org ? `Consumer ISP / mobile network (${org})` : 'Standard browser session'
  };
};

const parseUserAgent = (ua = '') => {
  const lower = ua.toLowerCase();
  const isBot = /bot|crawler|spider|slurp|headless|puppeteer|playwright|selenium|phantomjs|lighthouse|pingdom|uptime|curl|wget|python-requests|axios|scrapy|go-http-client|facebookexternalhit|twitterbot|linkedinbot|whatsapp|telegrambot/i.test(ua);

  let deviceType = 'Desktop';
  if (/ipad|tablet|playbook|silk|(android(?!.*mobile))/i.test(ua)) deviceType = 'Tablet';
  else if (/mobile|iphone|ipod|android|blackberry|opera mini|iemobile/i.test(ua)) deviceType = 'Mobile';

  let browser = 'Other';
  if (lower.includes('edg/')) browser = 'Edge';
  else if (lower.includes('opr/') || lower.includes('opera')) browser = 'Opera';
  else if (lower.includes('chrome') && !lower.includes('edg/')) browser = 'Chrome';
  else if (lower.includes('safari') && !lower.includes('chrome')) browser = 'Safari';
  else if (lower.includes('firefox')) browser = 'Firefox';

  let osName = 'Other';
  if (lower.includes('windows')) osName = 'Windows';
  else if (lower.includes('iphone') || lower.includes('ipad') || lower.includes('ios')) osName = 'iOS';
  else if (lower.includes('android')) osName = 'Android';
  else if (lower.includes('mac os') || lower.includes('macintosh')) osName = 'macOS';
  else if (lower.includes('linux')) osName = 'Linux';

  return { isBot, deviceType, browser, os: osName };
};

const lookupIpGeo = async (ip, headers) => {
  const headerCountry = headers['cf-ipcountry'] || headers['x-vercel-ip-country'] || '';
  const headerCity = headers['x-vercel-ip-city'] || '';
  const headerRegion = headers['x-vercel-ip-country-region'] || '';

  if (isPrivateOrLocalIp(ip)) {
    return { country: 'Localhost', region: '', city: 'Local Dev', org: 'Local Network', networkType: 'local', isHosting: false, isProxy: false, isMobile: false };
  }

  if (ipGeoCache.has(ip)) {
    return ipGeoCache.get(ip);
  }

  let geo = {
    country: headerCountry || 'Unknown',
    region: headerRegion || '',
    city: headerCity ? decodeURIComponent(headerCity) : '',
    org: '',
    networkType: 'unknown',
    isHosting: false,
    isProxy: false,
    isMobile: false
  };

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2000);
    const resp = await fetch(`http://ip-api.com/json/${encodeURIComponent(ip)}?fields=status,country,regionName,city,isp,org,hosting,proxy,mobile`, {
      signal: controller.signal
    });
    clearTimeout(timer);
    if (resp.ok) {
      const data = await resp.json();
      if (data.status === 'success') {
        const orgName = data.org || data.isp || '';
        const isHosting = Boolean(data.hosting) || isHostingOrTransitOrg(orgName);
        const isProxy = Boolean(data.proxy);
        const isMobile = Boolean(data.mobile);
        let networkType = 'isp';
        if (isHosting) networkType = 'hosting';
        else if (isProxy) networkType = 'proxy';
        else if (isMobile) networkType = 'mobile';

        geo = {
          country: data.country || geo.country,
          region: data.regionName || geo.region,
          city: data.city || geo.city,
          org: orgName,
          networkType,
          isHosting,
          isProxy,
          isMobile
        };
      }
    }
  } catch (e) {
    // Non-blocking fallback to header values
  }

  if (ipGeoCache.size > 5000) ipGeoCache.clear();
  ipGeoCache.set(ip, geo);
  return geo;
};

app.post('/api/track', async (req, res) => {
  try {
    const { visitorId, sessionId, path: visitPath, referrer, utmSource, utmMedium, utmCampaign, screenSize, webdriver, languagesCount, pluginsCount } = req.body || {};
    if (!visitPath || typeof visitPath !== 'string' || visitPath.startsWith('/admin')) {
      return res.status(204).end();
    }

    const ua = req.headers['user-agent'] || '';
    const { isBot: uaIsBot, deviceType, browser, os: osName } = parseUserAgent(ua);
    const ip = getClientIp(req);

    // Respond immediately so tracking never slows down page navigation
    res.status(202).json({ success: true });

    const geo = await lookupIpGeo(ip, req.headers);
    let isBot = uaIsBot;
    let botReason = uaIsBot ? 'Automated User-Agent' : null;
    if (!isBot && webdriver) {
      isBot = true;
      botReason = 'Headless / WebDriver';
    } else if (!isBot && (geo.isHosting || geo.isProxy) && (osName === 'Linux' || languagesCount === 0 || (deviceType === 'Desktop' && pluginsCount === 0 && osName === 'Linux'))) {
      isBot = true;
      botReason = `Data Center IP (${geo.org || geo.networkType}) + Linux/Headless`;
    }

    let cleanReferrer = 'Direct';
    if (referrer && typeof referrer === 'string' && referrer.trim()) {
      try {
        const refUrl = new URL(referrer);
        if (refUrl.hostname && !refUrl.hostname.includes('emyrisbio.com') && refUrl.hostname !== 'localhost') {
          cleanReferrer = refUrl.hostname.replace(/^www\./, '');
        }
      } catch (e) {
        cleanReferrer = referrer.slice(0, 120);
      }
    }

    const record = {
      visitorId: String(visitorId || ip || 'anon').slice(0, 80),
      sessionId: sessionId ? String(sessionId).slice(0, 80) : null,
      path: visitPath.slice(0, 250),
      referrer: cleanReferrer.slice(0, 200),
      utmSource: utmSource ? String(utmSource).slice(0, 100) : null,
      utmMedium: utmMedium ? String(utmMedium).slice(0, 100) : null,
      utmCampaign: utmCampaign ? String(utmCampaign).slice(0, 120) : null,
      ip: ip.slice(0, 64),
      country: geo.country || 'Unknown',
      region: geo.region || '',
      city: geo.city || '',
      org: geo.org || '',
      deviceType,
      browser,
      os: osName,
      screenSize: screenSize ? String(screenSize).slice(0, 32) : null,
      userAgent: ua.slice(0, 400),
      networkType: geo.networkType || 'unknown',
      botReason: botReason ? botReason.slice(0, 120) : null,
      isBot
    };

    if (dbEnabled && PageVisit) {
      await PageVisit.create(record);
    } else {
      inMemoryPageVisits.unshift({ id: Date.now() + Math.random(), ...record, createdAt: new Date().toISOString() });
      if (inMemoryPageVisits.length > 5000) inMemoryPageVisits.length = 5000;
    }
  } catch (err) {
    console.error('Track error:', err.message);
  }
});

app.get('/api/admin/analytics', requireAdmin, async (req, res) => {
  try {
    const daysParam = parseInt(req.query.days || '30', 10);
    const includeBots = req.query.includeBots === 'true';
    const cutoff = daysParam > 0 ? new Date(Date.now() - daysParam * 24 * 60 * 60 * 1000) : null;

    let allVisits = [];
    let leadCounts = { inquiries: 0, submissions: 0, conferenceVisitors: 0 };

    if (dbEnabled && PageVisit) {
      const { Op } = Sequelize;
      const where = {};
      if (cutoff) where.createdAt = { [Op.gte]: cutoff };
      if (!includeBots) where.isBot = false;
      allVisits = await PageVisit.findAll({ where, order: [['createdAt', 'DESC']], raw: true });

      const leadWhere = cutoff ? { createdAt: { [Op.gte]: cutoff } } : {};
      leadCounts.inquiries = await Inquiry.count({ where: leadWhere });
      leadCounts.submissions = await FormSubmission.count({ where: leadWhere });
      leadCounts.conferenceVisitors = await ConferenceVisitor.count({ where: leadWhere });
    } else {
      allVisits = inMemoryPageVisits.filter(v => {
        if (!includeBots && v.isBot) return false;
        if (cutoff && new Date(v.createdAt) < cutoff) return false;
        return true;
      });
      leadCounts.inquiries = inMemoryInquiries.length;
      leadCounts.submissions = inMemorySubmissions.length;
      leadCounts.conferenceVisitors = inMemoryConferenceVisitors.length;
    }

    const todayStr = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
    const visitorVisitCounts = new Map();
    const uniqueSet = new Set();
    const todayUniqueSet = new Set();
    let todayViews = 0;

    const dailyMap = new Map();
    const pageMap = new Map();
    const refMap = new Map();
    const locMap = new Map();
    const orgMap = new Map();
    const deviceMap = new Map();
    const browserMap = new Map();

    allVisits.forEach(v => {
      const vid = v.visitorId || v.ip || 'anon';
      uniqueSet.add(vid);
      visitorVisitCounts.set(vid, (visitorVisitCounts.get(vid) || 0) + 1);

      const dateStr = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date(v.createdAt));
      if (dateStr === todayStr) {
        todayViews++;
        todayUniqueSet.add(vid);
      }

      if (!dailyMap.has(dateStr)) dailyMap.set(dateStr, { date: dateStr, views: 0, visitors: new Set() });
      const dEntry = dailyMap.get(dateStr);
      dEntry.views++;
      dEntry.visitors.add(vid);

      const p = v.path || '/';
      pageMap.set(p, (pageMap.get(p) || 0) + 1);

      const refLabel = v.utmSource ? `${v.utmSource} (${v.utmMedium || 'utm'})` : (v.referrer || 'Direct');
      refMap.set(refLabel, (refMap.get(refLabel) || 0) + 1);

      const locLabel = [v.city, v.country].filter(Boolean).join(', ') || 'Unknown';
      locMap.set(locLabel, (locMap.get(locLabel) || 0) + 1);

      if (v.org) {
        orgMap.set(v.org, (orgMap.get(v.org) || 0) + 1);
      }

      const dev = v.deviceType || 'Desktop';
      deviceMap.set(dev, (deviceMap.get(dev) || 0) + 1);

      const br = v.browser || 'Other';
      browserMap.set(br, (browserMap.get(br) || 0) + 1);
    });

    let returningVisitors = 0;
    visitorVisitCounts.forEach(count => {
      if (count > 1) returningVisitors++;
    });

    const toSortedArray = (map, limit = 10) =>
      Array.from(map.entries())
        .map(([name, count]) => ({ name, count }))
        .sort((a, b) => b.count - a.count)
        .slice(0, limit);

    const dailyTrend = Array.from(dailyMap.values())
      .map(d => ({ date: d.date, views: d.views, uniqueVisitors: d.visitors.size }))
      .sort((a, b) => a.date.localeCompare(b.date));

    const recentVisits = allVisits.slice(0, 100).map(v => {
      const classification = classifyVisit(v);
      return {
        ...v,
        ...classification,
        visitorTotalVisits: visitorVisitCounts.get(v.visitorId || v.ip || 'anon') || 1
      };
    });

    res.json({
      success: true,
      summary: {
        totalViews: allVisits.length,
        uniqueVisitors: uniqueSet.size,
        todayViews,
        todayUnique: todayUniqueSet.size,
        returningVisitors,
        totalLeads: leadCounts.inquiries + leadCounts.submissions + leadCounts.conferenceVisitors,
        leadBreakdown: leadCounts
      },
      dailyTrend,
      topPages: toSortedArray(pageMap, 12),
      topReferrers: toSortedArray(refMap, 10),
      topLocations: toSortedArray(locMap, 10),
      topOrganizations: toSortedArray(orgMap, 10),
      devices: toSortedArray(deviceMap, 5),
      browsers: toSortedArray(browserMap, 6),
      recentVisits
    });
  } catch (err) {
    console.error('Analytics fetch error:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

app.post('/api/admin/analytics/bulk-delete', requireAdmin, async (req, res) => {
  try {
    const { ids } = req.body || {};
    if (!Array.isArray(ids) || ids.length === 0) {
      return res.status(400).json({ success: false, error: 'No visit IDs provided.' });
    }
    if (dbEnabled && PageVisit) {
      await PageVisit.destroy({ where: { id: ids } });
    } else {
      const idSet = new Set(ids.map(String));
      inMemoryPageVisits = inMemoryPageVisits.filter(v => !idSet.has(String(v.id)));
    }
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.delete('/api/admin/analytics/:id', requireAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    if (dbEnabled && PageVisit) {
      await PageVisit.destroy({ where: { id } });
    } else {
      inMemoryPageVisits = inMemoryPageVisits.filter(v => String(v.id) !== String(id));
    }
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

let lastDigestSentDate = '';

const getAdminNotificationEmail = async () => {
  try {
    if (dbEnabled && ConfigRecord) {
      const rec = await ConfigRecord.findByPk('branding');
      if (rec) {
        const parsed = JSON.parse(rec.value);
        if (parsed && parsed.email) return parsed.email;
      }
    } else if (inMemoryConfig.branding && inMemoryConfig.branding.email) {
      return inMemoryConfig.branding.email;
    }
  } catch (e) {}
  return process.env.ADMIN_EMAIL || process.env.EMAIL_USER || 'contact@emyrisbio.com';
};

const sendDailyTrafficDigest = async (force = false) => {
  const now = new Date();
  const istParts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
  if (!force && lastDigestSentDate === istParts) {
    return { skipped: true, reason: 'Already sent today' };
  }

  if (!force && dbEnabled && ConfigRecord) {
    try {
      const stateRec = await ConfigRecord.findByPk('lastTrafficDigestDate');
      if (stateRec && stateRec.value === istParts) {
        lastDigestSentDate = istParts;
        return { skipped: true, reason: 'Already sent today (DB)' };
      }
    } catch (e) {}
  }

  let totalDbRecords = 0;
  let recent7DaysVisits = [];
  const cutoff7d = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

  if (dbEnabled && PageVisit) {
    const { Op } = Sequelize;
    totalDbRecords = await PageVisit.count();
    recent7DaysVisits = await PageVisit.findAll({
      where: { createdAt: { [Op.gte]: cutoff7d }, isBot: false },
      order: [['createdAt', 'DESC']],
      raw: true
    });
  } else {
    totalDbRecords = inMemoryPageVisits.length;
    recent7DaysVisits = inMemoryPageVisits.filter(v => !v.isBot && new Date(v.createdAt) >= cutoff7d);
  }

  const dailyMap = new Map();
  const pageMap = new Map();
  let todayViews = 0;
  const todayUnique = new Set();

  recent7DaysVisits.forEach(v => {
    const dStr = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date(v.createdAt));
    const vid = v.visitorId || v.ip || 'anon';
    if (!dailyMap.has(dStr)) dailyMap.set(dStr, { date: dStr, views: 0, visitors: new Set() });
    const entry = dailyMap.get(dStr);
    entry.views++;
    entry.visitors.add(vid);

    if (dStr === istParts) {
      todayViews++;
      todayUnique.add(vid);
    }
    const p = v.path || '/';
    pageMap.set(p, (pageMap.get(p) || 0) + 1);
  });

  const trendRows = Array.from(dailyMap.values())
    .sort((a, b) => b.date.localeCompare(a.date))
    .map(d => `<tr><td style="padding:8px 12px;border:1px solid #e2e8f0;">${d.date}</td><td style="padding:8px 12px;border:1px solid #e2e8f0;font-weight:bold;">${d.views}</td><td style="padding:8px 12px;border:1px solid #e2e8f0;">${d.visitors.size}</td></tr>`)
    .join('');

  const topPagesHtml = Array.from(pageMap.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([p, c]) => `<li><strong>${p}</strong>: ${c} views</li>`)
    .join('');

  const overflowWarning = totalDbRecords >= 5000
    ? `<div style="background:#fef2f2;border:1px solid #fecaca;color:#b91c1c;padding:12px 16px;border-radius:8px;margin:16px 0;font-weight:bold;">⚠️ Database Alert: You currently have ${totalDbRecords} visitor records stored. Please review and delete unnecessary records in Admin to prevent database overflow.</div>`
    : `<div style="background:#f0fdf4;border:1px solid #bbf7d0;color:#166534;padding:12px 16px;border-radius:8px;margin:16px 0;">✅ Database Status: <strong>${totalDbRecords}</strong> total visitor records currently stored in PageVisits.</div>`;

  const toEmail = await getAdminNotificationEmail();
  const html = `
    <div style="font-family:Arial,sans-serif;max-width:640px;margin:0 auto;color:#0f172a;">
      <div style="background:#002345;color:#ffffff;padding:18px 24px;border-radius:10px 10px 0 0;">
        <h2 style="margin:0;font-size:18px;">📊 EmyrisBio Daily Traffic Trend Report</h2>
        <p style="margin:4px 0 0;font-size:13px;color:#52cbcb;">Date (IST): ${istParts} · 10:00 AM Daily Digest</p>
      </div>
      <div style="padding:20px 24px;border:1px solid #e2e8f0;border-top:none;border-radius:0 0 10px 10px;background:#ffffff;">
        <p style="margin-top:0;">Today's Traffic: <strong>${todayViews} page views</strong> from <strong>${todayUnique.size} unique visitors</strong>.</p>
        ${overflowWarning}
        <h3 style="font-size:15px;margin-bottom:8px;color:#1e3a8a;">Last 7 Days Daily Traffic Trend</h3>
        <table style="width:100%;border-collapse:collapse;font-size:13px;margin-bottom:16px;">
          <thead>
            <tr style="background:#1e3a8a;color:#ffffff;">
              <th style="padding:8px 12px;text-align:left;">Date</th>
              <th style="padding:8px 12px;text-align:left;">Page Views</th>
              <th style="padding:8px 12px;text-align:left;">Unique Visitors</th>
            </tr>
          </thead>
          <tbody>
            ${trendRows || '<tr><td colspan="3" style="padding:12px;text-align:center;color:#64748b;">No human visits in the last 7 days.</td></tr>'}
          </tbody>
        </table>
        ${topPagesHtml ? `<h3 style="font-size:15px;margin-bottom:6px;color:#1e3a8a;">Top Pages (Last 7 Days)</h3><ul style="font-size:13px;padding-left:18px;">${topPagesHtml}</ul>` : ''}
        <p style="margin-top:20px;">
          <a href="https://emyrisbio.com/admin" style="display:inline-block;background:#0284c7;color:#ffffff;padding:10px 18px;border-radius:6px;text-decoration:none;font-weight:bold;font-size:13px;">Open Admin &amp; Manage Records</a>
        </p>
      </div>
    </div>
  `;

  await transporter.sendMail({
    from: `"Emyris Analytics" <${process.env.EMAIL_USER || 'contact@emyrisbio.com'}>`,
    to: toEmail,
    subject: `[EmyrisBio] Daily Traffic Report (${istParts}) — ${todayViews} views | ${totalDbRecords} DB records`,
    html
  });

  lastDigestSentDate = istParts;
  if (dbEnabled && ConfigRecord) {
    try {
      const [rec, created] = await ConfigRecord.findOrCreate({ where: { key: 'lastTrafficDigestDate' }, defaults: { value: istParts } });
      if (!created) await rec.update({ value: istParts });
    } catch (e) {}
  }

  return { success: true, sentTo: toEmail, todayViews, totalDbRecords };
};

app.post('/api/admin/analytics/send-digest', requireAdmin, async (req, res) => {
  try {
    const result = await sendDailyTrafficDigest(true);
    res.json({ success: true, ...result });
  } catch (err) {
    console.error('Digest send error:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

// Schedule daily 10:00 AM IST (10:00) traffic digest check
if (!process.env.VERCEL) {
  setInterval(async () => {
    try {
      const istHour = parseInt(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', hour12: false }).format(new Date()), 10);
      if (istHour >= 10) {
        await sendDailyTrafficDigest(false);
      }
    } catch (err) {
      console.error('Scheduled traffic digest error:', err.message);
    }
  }, 5 * 60 * 1000);
}

app.delete('/api/admin/analytics', requireAdmin, async (req, res) => {
  try {
    if (dbEnabled && PageVisit) {
      await PageVisit.destroy({ where: {}, truncate: true });
    } else {
      inMemoryPageVisits = [];
    }
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Health check endpoint
app.get('/api/health', (req, res) => {
  res.json({ 
    status: 'UP', 
    dbEnabled, 
    dbError,
    cloudinaryConfigured, 
    hasDbUrl: !!process.env.DATABASE_URL,
    dbUrlLength: process.env.DATABASE_URL ? process.env.DATABASE_URL.length : 0,
    timestamp: new Date() 
  });
});

// System Hardware & VPS Specs Inspection Endpoint
app.get('/api/sysinfo', requireAdmin, async (req, res) => {
  const { execSync } = await import('child_process');
  let freeOutput = '';
  let dfOutput = '';
  let cpuInfo = '';
  try { freeOutput = execSync('free -m').toString(); } catch(e) {}
  try { dfOutput = execSync('df -h').toString(); } catch(e) {}
  try { cpuInfo = execSync('cat /proc/cpuinfo | grep -m 1 "model name"').toString(); } catch(e) {}

  const totalMemMB = Math.round(os.totalmem() / 1024 / 1024);
  const freeMemMB = Math.round(os.freemem() / 1024 / 1024);
  const cpus = os.cpus();

  res.json({
    totalMemMB,
    freeMemMB,
    usedMemMB: totalMemMB - freeMemMB,
    cpuCores: cpus.length,
    cpuModel: cpus[0] ? cpus[0].model : (cpuInfo || 'Unknown Model'),
    uptimeHours: (os.uptime() / 3600).toFixed(1),
    loadAvg: os.loadavg(),
    freeOutput,
    dfOutput
  });
});

// Deep Disk Analysis Endpoint (admin only — temporary diagnostic tool)
app.get('/api/admin/diskcheck', requireAdmin, async (req, res) => {
  const { execSync } = await import('child_process');
  const run = (cmd) => { try { return execSync(cmd, { timeout: 15000 }).toString().trim(); } catch(e) { return `ERROR: ${e.message}`; } };

  res.json({
    // Top-level root directories by size
    rootDu:        run('du -sh /* 2>/dev/null | sort -rh | head -20'),
    // /app directory (where Coolify typically mounts apps)
    appDu:         run('du -sh /app/* 2>/dev/null | sort -rh | head -20'),
    // /data directory (databases, volumes)
    dataDu:        run('du -sh /data/* 2>/dev/null | sort -rh | head -20'),
    // Docker overlay layers & volumes (Coolify uses Docker)
    dockerDu:      run('du -sh /var/lib/docker/* 2>/dev/null | sort -rh | head -20'),
    // Uploads folder for this app
    uploadsDu:     run(`du -sh ${process.env.VPS_UPLOADS_DIR || '/var/uploads/emyrisweb'}/* 2>/dev/null | sort -rh | head -30`),
    // /var top level
    varDu:         run('du -sh /var/* 2>/dev/null | sort -rh | head -20'),
    // /tmp
    tmpDu:         run('du -sh /tmp/* 2>/dev/null | sort -rh | head -10'),
    // Logs
    logsDu:        run('du -sh /var/log/* 2>/dev/null | sort -rh | head -15'),
    // Find largest individual files across whole disk
    largestFiles:  run('find / -xdev -type f -size +100M 2>/dev/null | xargs du -sh 2>/dev/null | sort -rh | head -20'),
    // Current app uploads dir env
    uploadsDir:    process.env.VPS_UPLOADS_DIR || 'not set',
    // df summary
    dfAll:         run('df -h'),
    timestamp:     new Date().toISOString()
  });
});




// --- COOLIFY STANDALONE HOSTING CONFIGURATION ---
// Serve the built React frontend static files from the 'dist' directory
app.use(express.static(path.join(__dirname, 'dist')));

// Wildcard catch-all: If it's not an API route, send back the React index.html
app.use((req, res, next) => {
  if (req.method === 'GET' && !req.path.startsWith('/api/')) {
    res.sendFile(path.join(__dirname, 'dist', 'index.html'));
  } else {
    next();
  }
});
// ------------------------------------------------

const PORT = process.env.PORT || 5000;
// Vercel Serverless handles listening automatically. For all other environments (like Coolify), we must manually start the server.
if (!process.env.VERCEL) {
  app.listen(PORT, () => {
    console.log(`🚀 EmyrisWeb backend running on http://localhost:${PORT}`);
    console.log(`📡 Backend health endpoint: http://localhost:${PORT}/api/health`);
  });
}

export default app;
