import React, { useContext, useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { AppContext } from '../context/AppContext';
import indiaGeo from '../data/indiaGeo.json';
import { exportVisitorsToExcel } from '../utils/excelExport';
import ConferenceStandeeModal from '../components/ConferenceStandeeModal';
import DoctorMailerModal from '../components/DoctorMailerModal';

// Modern Visual Rich Text Editor (WYSIWYG) Component
function WYSIWYGEditor({ value, onChange, idx, onImageUpload }) {
  const [showHtml, setShowHtml] = useState(false);
  const editorRef = useRef(null);

  // Sync value from parent prop to contentEditable innerHTML without losing cursor position
  useEffect(() => {
    if (editorRef.current && !showHtml) {
      if (editorRef.current.innerHTML !== (value || '')) {
        editorRef.current.innerHTML = value || '';
      }
    }
  }, [value, showHtml]);

  const handleInput = () => {
    if (editorRef.current) {
      const html = editorRef.current.innerHTML;
      if (html !== value) {
        onChange(html);
      }
    }
  };

  const toggleHtmlMode = () => {
    if (!showHtml && editorRef.current) {
      onChange(editorRef.current.innerHTML);
    }
    setShowHtml(!showHtml);
  };

  const handleInsertImageTag = (imgUrl) => {
    const imgHtml = `<p style="text-align: center;"><img src="${imgUrl}" style="max-width: 85%; border-radius: 12px; margin: 15px auto; display: block; box-shadow: 0 4px 12px rgba(0,0,0,0.1);" /></p>`;
    if (showHtml) {
      onChange((value || '') + '\n' + imgHtml);
    } else {
      if (editorRef.current) {
        editorRef.current.focus();
        const inserted = document.execCommand('insertHTML', false, imgHtml);
        if (!inserted) {
          editorRef.current.innerHTML += imgHtml;
        }
        handleInput();
      } else {
        onChange((value || '') + imgHtml);
      }
    }
  };

  const execCmd = (command, arg = '') => {
    document.execCommand(command, false, arg);
    handleInput();
  };

  const handleLink = () => {
    const url = prompt("Enter Link URL:", "https://");
    if (url) {
      execCmd("createLink", url);
    }
  };

  const handleImage = () => {
    const url = prompt("Enter Image URL:", "https://");
    if (url) {
      handleInsertImageTag(url);
    }
  };

  const handleImageAlign = (alignment) => {
    const selection = window.getSelection();
    let imgNode = null;
    if (selection && selection.anchorNode) {
      if (selection.anchorNode.nodeName === 'IMG') {
        imgNode = selection.anchorNode;
      } else if (selection.anchorNode.parentElement && selection.anchorNode.parentElement.nodeName === 'IMG') {
        imgNode = selection.anchorNode.parentElement;
      }
    }
    if (!imgNode && editorRef.current) {
      const imgs = editorRef.current.querySelectorAll('img');
      if (imgs.length > 0) imgNode = imgs[imgs.length - 1];
    }

    if (imgNode) {
      if (alignment === 'left') {
        imgNode.style.cssText = 'float: left; margin: 0 18px 18px 0; max-width: 48%; border-radius: 12px; box-shadow: 0 4px 12px rgba(0,0,0,0.1);';
      } else if (alignment === 'right') {
        imgNode.style.cssText = 'float: right; margin: 0 0 18px 18px; max-width: 48%; border-radius: 12px; box-shadow: 0 4px 12px rgba(0,0,0,0.1);';
      } else if (alignment === 'center') {
        imgNode.style.cssText = 'display: block; margin: 20px auto; max-width: 90%; border-radius: 12px; box-shadow: 0 6px 16px rgba(0,0,0,0.1); float: none; clear: both;';
      }
      handleInput();
    } else {
      alert('Please select or insert an image first to format its alignment.');
    }
  };

  return (
    <div className="wysiwyg-editor-container" style={{ border: '1px solid var(--glass-border)', borderRadius: '12px', overflow: 'hidden', background: '#f8fafc', marginTop: '0.8rem' }}>
      {/* Editor Toolbar */}
      <div className="wysiwyg-editor-toolbar" style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', padding: '8px 12px', background: '#f1f5f9', borderBottom: '1px solid var(--glass-border)', alignItems: 'center' }}>
        <button type="button" className="toolbar-btn" onClick={() => execCmd('bold')} title="Bold" style={{ fontWeight: 'bold' }}>B</button>
        <button type="button" className="toolbar-btn" onClick={() => execCmd('italic')} title="Italic" style={{ fontStyle: 'italic' }}>I</button>
        <button type="button" className="toolbar-btn" onClick={() => execCmd('underline')} title="Underline" style={{ textDecoration: 'underline' }}>U</button>
        <button type="button" className="toolbar-btn" onClick={() => execCmd('strikeThrough')} title="Strikethrough" style={{ textDecoration: 'line-through' }}>S</button>
        
        <span style={{ width: '1px', height: '20px', background: '#cbd5e1', margin: '0 4px' }} />
        
        <button type="button" className="toolbar-btn" onClick={() => execCmd('formatBlock', '<p>')} title="Paragraph">Para</button>
        <button type="button" className="toolbar-btn" onClick={() => execCmd('formatBlock', '<h1>')} title="Heading 1" style={{ fontWeight: 'bold' }}>H1</button>
        <button type="button" className="toolbar-btn" onClick={() => execCmd('formatBlock', '<h2>')} title="Heading 2" style={{ fontWeight: 'bold' }}>H2</button>
        <button type="button" className="toolbar-btn" onClick={() => execCmd('formatBlock', '<h3>')} title="Heading 3" style={{ fontWeight: 'bold' }}>H3</button>
        
        <span style={{ width: '1px', height: '20px', background: '#cbd5e1', margin: '0 4px' }} />
        
        <button type="button" className="toolbar-btn" onClick={() => execCmd('justifyLeft')} title="Align Left">Align L</button>
        <button type="button" className="toolbar-btn" onClick={() => execCmd('justifyCenter')} title="Align Center">Align C</button>
        <button type="button" className="toolbar-btn" onClick={() => execCmd('justifyRight')} title="Align Right">Align R</button>
        <button type="button" className="toolbar-btn" onClick={() => execCmd('justifyFull')} title="Justify">Justify</button>
        
        <span style={{ width: '1px', height: '20px', background: '#cbd5e1', margin: '0 4px' }} />
        
        <button type="button" className="toolbar-btn" onClick={() => handleImageAlign('left')} title="Float Image Left">🖼️ Pic Left</button>
        <button type="button" className="toolbar-btn" onClick={() => handleImageAlign('center')} title="Center Image">🖼️ Pic Center</button>
        <button type="button" className="toolbar-btn" onClick={() => handleImageAlign('right')} title="Float Image Right">🖼️ Pic Right</button>
        
        <span style={{ width: '1px', height: '20px', background: '#cbd5e1', margin: '0 4px' }} />
        
        <button type="button" className="toolbar-btn" onClick={() => execCmd('insertUnorderedList')} title="Bullet List">• List</button>
        <button type="button" className="toolbar-btn" onClick={() => execCmd('insertOrderedList')} title="Numbered List">1. List</button>
        
        <span style={{ width: '1px', height: '20px', background: '#cbd5e1', margin: '0 4px' }} />
        
        <button type="button" className="toolbar-btn" onClick={handleLink} title="Insert Link">🔗 Link</button>
        <button type="button" className="toolbar-btn" onClick={handleImage} title="Insert Image Link">🖼️ Image Link</button>
        
        {onImageUpload && (
          <button type="button" className="toolbar-btn upload" onClick={() => onImageUpload(idx, handleInsertImageTag)} title="Upload Image & Insert">📤 Upload Photo</button>
        )}
        
        <button type="button" className="toolbar-btn" onClick={() => execCmd('removeFormat')} title="Clear Formatting">🧹 Clear</button>
        
        <button 
          type="button" 
          className="toolbar-btn mode-toggle" 
          style={{ marginLeft: 'auto', background: showHtml ? '#e2e8f0' : 'transparent', fontWeight: 'bold' }}
          onClick={toggleHtmlMode}
          title="Toggle HTML Source"
        >
          {showHtml ? '👁️ Rich Text' : '💻 HTML Code'}
        </button>
      </div>

      {/* Editor Content Area */}
      {showHtml ? (
        <textarea
          value={value || ''}
          onChange={(e) => onChange(e.target.value)}
          rows="10"
          style={{ 
            width: '100%', 
            padding: '15px', 
            border: 'none', 
            background: '#0f172a', 
            color: '#38bdf8', 
            fontFamily: 'monospace', 
            fontSize: '0.9rem', 
            resize: 'vertical', 
            display: 'block', 
            outline: 'none',
            margin: 0
          }}
        />
      ) : (
        <div
          ref={editorRef}
          contentEditable
          onInput={handleInput}
          onBlur={handleInput}
          style={{ 
            minHeight: '220px', 
            padding: '15px', 
            background: 'white', 
            color: '#1e293b', 
            outline: 'none', 
            overflowY: 'auto' 
          }}
          placeholder="Type slide page details content here..."
        />
      )}
    </div>
  );
}

// Image compression utility to bypass Vercel limits & speed up loading
const compressImage = (file, maxWidth = 1200, maxHeight = 1200, quality = 0.8) => {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = (event) => {
      const img = new Image();
      img.src = event.target.result;
      img.onload = () => {
        let width = img.width;
        let height = img.height;
        if (width > height) {
          if (width > maxWidth) {
            height = Math.round((height * maxWidth) / width);
            width = maxWidth;
          }
        } else {
          if (height > maxHeight) {
            width = Math.round((width * maxHeight) / height);
            height = maxHeight;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);
        canvas.toBlob((blob) => {
          const newFile = new File([blob], file.name.replace(/\.[^/.]+$/, ".webp"), {
            type: 'image/webp',
            lastModified: Date.now(),
          });
          resolve(newFile);
        }, 'image/webp', quality);
      };
    };
  });
};

// Format any date string (ISO, YYYY-MM-DD, etc.) into DD-MM-YYYY format
const formatDateToDisplay = (dateVal) => {
  if (!dateVal) return '';
  if (/^\d{2}-\d{2}-\d{4}$/.test(dateVal)) return dateVal;
  const ymdMatch = String(dateVal).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (ymdMatch) {
    const [, y, m, d] = ymdMatch;
    return `${d}-${m}-${y}`;
  }
  const dt = new Date(dateVal);
  if (isNaN(dt.getTime())) return String(dateVal);
  const day = String(dt.getDate()).padStart(2, '0');
  const month = String(dt.getMonth() + 1).padStart(2, '0');
  const year = dt.getFullYear();
  return `${day}-${month}-${year}`;
};

function Admin() {
  const { siteData, updateSiteData, saveConfigToServer, refreshConfig } = useContext(AppContext);
  const [activeTab, setActiveTab] = useState('Analytics');
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [adminCreds, setAdminCreds] = useState({ adminId: '', password: '' });
  const [loginError, setLoginError] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  
  // Data lists from DB
  const [inquiries, setInquiries] = useState([]);
  const [careers, setCareers] = useState([]);
  const [submissions, setSubmissions] = useState([]);
  const [conferenceVisitors, setConferenceVisitors] = useState([]);
  const [analyticsData, setAnalyticsData] = useState(null);
  const [analyticsDays, setAnalyticsDays] = useState(30);
  const [analyticsIncludeBots, setAnalyticsIncludeBots] = useState(false);
  const [analyticsLoading, setAnalyticsLoading] = useState(false);
  const [selectedVisits, setSelectedVisits] = useState([]);
  const [selectedVisitors, setSelectedVisitors] = useState([]);
  const [editingVisitorId, setEditingVisitorId] = useState(null);
  const [editVisitorData, setEditVisitorData] = useState({});
  const [filterConference, setFilterConference] = useState('');
  const [filterDateFrom, setFilterDateFrom] = useState('');
  const [filterDateTo, setFilterDateTo] = useState('');
  const [activeConferenceInput, setActiveConferenceInput] = useState(siteData.activeConferenceName || '');
  const [activeStateInput, setActiveStateInput] = useState(siteData.activeState || '');
  const [activeCityInput, setActiveCityInput] = useState(siteData.activeCity || '');
  const [activeStartDateInput, setActiveStartDateInput] = useState(siteData.activeStartDate || '');
  const [activeEndDateInput, setActiveEndDateInput] = useState(siteData.activeEndDate || '');
  const [standeeEvent, setStandeeEvent] = useState(null);
  const [showMailerModal, setShowMailerModal] = useState(false);
  const [showDownloadDropdown, setShowDownloadDropdown] = useState(false);
  const downloadDropdownRef = useRef(null);

  useEffect(() => {
    function handleClickOutside(event) {
      if (downloadDropdownRef.current && !downloadDropdownRef.current.contains(event.target)) {
        setShowDownloadDropdown(false);
      }
    }
    if (showDownloadDropdown) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [showDownloadDropdown]);

  const [showAddEventModal, setShowAddEventModal] = useState(false);
  const [editingEvent, setEditingEvent] = useState(null);
  const [newEventTitle, setNewEventTitle] = useState('');
  const [newEventState, setNewEventState] = useState('');
  const [newEventCity, setNewEventCity] = useState('');
  const [newEventStartDate, setNewEventStartDate] = useState('');
  const [newEventEndDate, setNewEventEndDate] = useState('');
  const [selectedInquiries, setSelectedInquiries] = useState([]);
  const [selectedCareers, setSelectedCareers] = useState([]);
  const [selectedSubmissions, setSelectedSubmissions] = useState([]);
  const [loadingList, setLoadingList] = useState(false);

  // File uploading states
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [uploadingSlideIdx, setUploadingSlideIdx] = useState(null);
  const [uploadingOfferingIdx, setUploadingOfferingIdx] = useState(null);

  // Social links save state
  const [savingSocials, setSavingSocials] = useState(false);
  const [socialSaved, setSocialSaved] = useState(false);

  // --- NEW SAVE FUNCTIONS ---
  const [savingProfile, setSavingProfile] = useState(false);
  const saveProfile = async () => {
    setSavingProfile(true);
    try {
      await saveConfigToServer(siteData);
      alert("✅ Profile settings saved successfully!");
    } catch (err) { alert("❌ Failed to save profile settings."); }
    setSavingProfile(false);
  };

  const [savingBranding, setSavingBranding] = useState(false);
  const saveBranding = async () => {
    setSavingBranding(true);
    try {
      await saveConfigToServer(siteData);
      alert("✅ Branding colors saved successfully!");
    } catch (err) { alert("❌ Failed to save branding colors."); }
    setSavingBranding(false);
  };

  const [savingDiscover, setSavingDiscover] = useState(false);
  const saveDiscover = async () => {
    setSavingDiscover(true);
    try {
      await saveConfigToServer(siteData);
      alert("✅ Discover page content saved successfully!");
    } catch (err) { alert("❌ Failed to save discover page content."); }
    setSavingDiscover(false);
  };

  const [savingOfferings, setSavingOfferings] = useState(false);
  const saveOfferings = async () => {
    setSavingOfferings(true);
    try {
      await saveConfigToServer(siteData);
      alert("✅ Offerings saved successfully!");
    } catch (err) { alert("❌ Failed to save offerings."); }
    setSavingOfferings(false);
  };

  const [savingServices, setSavingServices] = useState(false);
  const saveServices = async () => {
    setSavingServices(true);
    try {
      await saveConfigToServer(siteData);
      alert("✅ Services saved successfully!");
    } catch (err) { alert("❌ Failed to save services."); }
    setSavingServices(false);
  };

  const [savingTestimonials, setSavingTestimonials] = useState(false);
  const saveTestimonials = async () => {
    setSavingTestimonials(true);
    try {
      await saveConfigToServer(siteData);
      alert("✅ Testimonials saved successfully!");
    } catch (err) { alert("❌ Failed to save testimonials."); }
    setSavingTestimonials(false);
  };

  const [savingPartners, setSavingPartners] = useState(false);
  const savePartners = async () => {
    setSavingPartners(true);
    try {
      await saveConfigToServer(siteData);
      alert("✅ Logistic partners saved successfully!");
    } catch (err) { alert("❌ Failed to save partners."); }
    setSavingPartners(false);
  };

  const saveSocials = async () => {
    setSavingSocials(true);
    setSocialSaved(false);
    try {
      updateSiteData({ socialLinks: siteData.socialLinks });
      await saveConfigToServer({ ...siteData, socialLinks: siteData.socialLinks });
      setSocialSaved(true);
      setTimeout(() => setSocialSaved(false), 3000);
    } catch (err) {
      console.error(err);
      alert('❌ Failed to save social links.');
    } finally {
      setSavingSocials(false);
    }
  };

  // Slide editing local buffering states
  const [editedSlides, setEditedSlides] = useState([]);
  const [savingSlides, setSavingSlides] = useState(false);

  useEffect(() => {
    if (siteData.slides) {
      setEditedSlides(siteData.slides);
    }
  }, [siteData.slides]);

  // Advisors editing local buffering states
  const [editedAdvisors, setEditedAdvisors] = useState([]);
  const [savingAdvisors, setSavingAdvisors] = useState(false);
  const [uploadingAdvisorIdx, setUploadingAdvisorIdx] = useState(null);

  useEffect(() => {
    if (siteData.advisors) {
      setEditedAdvisors(siteData.advisors);
    }
  }, [siteData.advisors]);

  // Doctors editing local buffering states
  const [editedDoctors, setEditedDoctors] = useState([]);
  const [savingDoctors, setSavingDoctors] = useState(false);
  const [uploadingDoctorIdx, setUploadingDoctorIdx] = useState(null);

  useEffect(() => {
    if (siteData.doctors) {
      setEditedDoctors(siteData.doctors);
    }
  }, [siteData.doctors]);

  // Business Enhancers editing local buffering states
  const [editedEnhancers, setEditedEnhancers] = useState([]);
  const [savingEnhancers, setSavingEnhancers] = useState(false);
  const [uploadingEnhancerIdx, setUploadingEnhancerIdx] = useState(null);

  useEffect(() => {
    if (siteData.enhancers) {
      setEditedEnhancers(siteData.enhancers);
    }
  }, [siteData.enhancers]);

  // Markets local buffering states
  const [editedMarkets, setEditedMarkets] = useState([]);
  const [savingMarkets, setSavingMarkets] = useState(false);
  const [showMarketsList, setShowMarketsList] = useState(false);

  useEffect(() => {
    if (siteData.markets) {
      setEditedMarkets(siteData.markets);
    }
  }, [siteData.markets]);

  // Blogs local buffering states
  const [editedBlogs, setEditedBlogs] = useState([]);
  const [savingBlogs, setSavingBlogs] = useState(false);
  const [uploadingBlogIdx, setUploadingBlogIdx] = useState(null);
  const [uploadingBlogPicIdx, setUploadingBlogPicIdx] = useState(null);
  const [editingBlogIdx, setEditingBlogIdx] = useState(null);

  useEffect(() => {
    if (siteData.blogs) {
      setEditedBlogs(siteData.blogs);
    }
  }, [siteData.blogs]);


  // Check login on mount
  useEffect(() => {
    if (sessionStorage.getItem('emyrisAdminLoggedIn') === 'true') {
      setIsLoggedIn(true);
    }
  }, []);

  useEffect(() => {
    setActiveConferenceInput(siteData.activeConferenceName || '');
    setActiveStateInput(siteData.activeState || '');
    setActiveCityInput(siteData.activeCity || '');
    setActiveStartDateInput(siteData.activeStartDate || '');
    setActiveEndDateInput(siteData.activeEndDate || '');
  }, [siteData.activeConferenceName, siteData.activeState, siteData.activeCity, siteData.activeStartDate, siteData.activeEndDate]);

  
  // Get cities list for selected state in add event modal
  const selectedStateObj = indiaGeo.states.find(s => s.name.toLowerCase() === (newEventState || '').toLowerCase());
  const stateCitiesList = selectedStateObj ? selectedStateObj.cities : [];

  // Get cities list for main active state input
  const mainActiveStateObj = indiaGeo.states.find(s => s.name.toLowerCase() === (activeStateInput || '').toLowerCase());
  const mainActiveCitiesList = mainActiveStateObj ? mainActiveStateObj.cities : [];

  // Helper: fetch with admin token header automatically attached
  const adminFetch = (url, options = {}) => {
    const token = sessionStorage.getItem('emyrisAdminToken') || '';
    return fetch(url, {
      ...options,
      headers: {
        ...(options.headers || {}),
        'x-admin-token': token
      }
    });
  };

  // Fetch tables when logged in
  useEffect(() => {
    if (isLoggedIn) {
      fetchAdminData();
    }
  }, [isLoggedIn]);

  const fetchAdminData = async () => {
    setLoadingList(true);
    try {
      // Inquiries
      const inqRes = await adminFetch('/api/admin/inquiries');
      const inqData = await inqRes.json();
      if (inqData.success) {
        setInquiries(inqData.inquiries);
      } else {
        // Localstorage fallback
        setInquiries(JSON.parse(localStorage.getItem('emyrisInquiries') || '[]'));
      }

      // Careers
      const carRes = await adminFetch('/api/admin/careers');
      const carData = await carRes.json();
      if (carData.success) {
        setCareers(carData.applications);
      } else {
        // Localstorage fallback
        setCareers(JSON.parse(localStorage.getItem('emyrisCareers') || '[]'));
      }

      // Submissions
      const subRes = await adminFetch('/api/admin/submissions');
      const subData = await subRes.json();
      if (subData.success) {
        setSubmissions(subData.submissions);
      } else {
        setSubmissions(JSON.parse(localStorage.getItem('emyrisSubmissions') || '[]'));
      }

      // Conference Visitors
      const visRes = await adminFetch('/api/admin/conference-visitors');
      const visData = await visRes.json();
      if (visData.success) {
        setConferenceVisitors(visData.visitors);
      }

      // Visitor Analytics
      await fetchAnalytics(analyticsDays, analyticsIncludeBots);
    } catch (err) {
      console.warn("Could not load data from backend server, falling back to LocalStorage:", err);
      setInquiries(JSON.parse(localStorage.getItem('emyrisInquiries') || '[]'));
      setCareers(JSON.parse(localStorage.getItem('emyrisCareers') || '[]'));
    } finally {
      setLoadingList(false);
    }
  };

  const fetchAnalytics = async (days = analyticsDays, includeBots = analyticsIncludeBots) => {
    setAnalyticsLoading(true);
    try {
      const res = await adminFetch(`/api/admin/analytics?days=${days}&includeBots=${includeBots}`);
      const data = await res.json();
      if (data.success) {
        setAnalyticsData(data);
      }
    } catch (err) {
      console.warn('Could not load analytics:', err);
    } finally {
      setAnalyticsLoading(false);
    }
  };

  const exportAnalyticsCsv = () => {
    if (!analyticsData?.recentVisits?.length) return;
    const headers = ['DateTime', 'Page', 'Country', 'City', 'Organization/ISP', 'Device', 'Browser', 'OS', 'Referrer', 'UTM Source', 'UTM Campaign', 'Visitor ID', 'Visits', 'Traffic Type', 'Classification Reason'];
    const rows = analyticsData.recentVisits.map(v => [
      new Date(v.createdAt).toLocaleString(),
      v.path || '/',
      v.country || '',
      v.city || '',
      v.org || '',
      v.deviceType || '',
      v.browser || '',
      v.os || '',
      v.referrer || 'Direct',
      v.utmSource || '',
      v.utmCampaign || '',
      v.visitorId || '',
      v.visitorTotalVisits || 1,
      v.visitorClassification || 'Genuine',
      v.classificationReason || ''
    ].map(cell => `"${String(cell).replace(/"/g, '""')}"`).join(','));
    const csv = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `emyris-visitor-analytics-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const deleteVisit = async (id) => {
    if (!window.confirm('Delete this visitor record?')) return;
    try {
      const res = await adminFetch(`/api/admin/analytics/${id}`, { method: 'DELETE' });
      const data = await res.json();
      if (data.success) {
        setSelectedVisits(prev => prev.filter(vId => vId !== id));
        fetchAnalytics(analyticsDays, analyticsIncludeBots);
      }
    } catch (err) {
      console.error('Failed to delete visit:', err);
    }
  };

  const bulkDeleteVisits = async () => {
    if (!selectedVisits.length) return;
    if (!window.confirm(`Delete ${selectedVisits.length} selected visitor record(s)?`)) return;
    try {
      const res = await adminFetch('/api/admin/analytics/bulk-delete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ids: selectedVisits })
      });
      const data = await res.json();
      if (data.success) {
        setSelectedVisits([]);
        fetchAnalytics(analyticsDays, analyticsIncludeBots);
      }
    } catch (err) {
      console.error('Failed to bulk delete visits:', err);
    }
  };

  const clearAllAnalytics = async () => {
    if (!window.confirm('Are you sure you want to clear ALL saved visitor analytics records? This cannot be undone.')) return;
    try {
      const res = await adminFetch('/api/admin/analytics', { method: 'DELETE' });
      const data = await res.json();
      if (data.success) {
        setSelectedVisits([]);
        fetchAnalytics(analyticsDays, analyticsIncludeBots);
      }
    } catch (err) {
      console.error('Failed to clear analytics:', err);
    }
  };

  const sendDigestNow = async () => {
    try {
      const res = await adminFetch('/api/admin/analytics/send-digest', { method: 'POST' });
      const data = await res.json();
      if (data.success) {
        alert(`Traffic digest email sent to ${data.sentTo} (${data.todayViews} views today, ${data.totalDbRecords} total DB records).`);
      } else {
        alert(`Failed to send digest: ${data.error || 'Unknown error'}`);
      }
    } catch (err) {
      alert('Failed to send digest email.');
    }
  };

  const handleLoginSubmit = async (e) => {
    e.preventDefault();
    setLoginError('');
    try {
      const res = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(adminCreds)
      });
      const data = await res.json();
      if (data.success) {
        // Store the admin secret token for all subsequent admin API calls
        const adminToken = import.meta.env.VITE_ADMIN_SECRET_TOKEN || '';
        sessionStorage.setItem('emyrisAdminLoggedIn', 'true');
        sessionStorage.setItem('emyrisAdminToken', adminToken);
        setIsLoggedIn(true);
      } else {
        setLoginError(data.message || 'Invalid Credentials');
      }
    } catch (err) {
      setLoginError('Incorrect credentials or connection failed.');
    }
  };

  const handleLogout = () => {
    setIsLoggedIn(false);
    sessionStorage.removeItem('emyrisAdminLoggedIn');
  };

  // State Change handlers
  const handleProfileChange = (e) => {
    updateSiteData({ [e.target.name]: e.target.value });
  };

  const handleSocialChange = (e) => {
    const updatedSocials = {
      ...siteData.socialLinks,
      [e.target.name]: e.target.value
    };
    updateSiteData({ socialLinks: updatedSocials });
  };

  const handleColorChange = (e) => {
    updateSiteData({ [e.target.name]: e.target.value });
  };

  const handleDiscoverText = (index, val) => {
    const newParagraphs = [...siteData.discover.paragraphs];
    newParagraphs[index] = val;
    updateSiteData({ discover: { ...siteData.discover, paragraphs: newParagraphs } });
  };

  const handleOfferingChange = (index, field, val) => {
    const newOfferings = [...siteData.offerings];
    newOfferings[index] = { ...newOfferings[index], [field]: val };
    updateSiteData({ offerings: newOfferings });
  };

  const addOffering = () => {
    const newOfferings = [
      ...(siteData.offerings || []),
      { 
        title: 'New Offering', slug: `new-offering-${Date.now()}`, image: '', icon: '🌟', accentColor: '#3b82f6', 
        tagline: '', highlights: [], desc: [''], products: [] 
      }
    ];
    updateSiteData({ offerings: newOfferings });
  };

  const deleteOffering = (index) => {
    if (window.confirm("Are you sure you want to delete this entire offering?")) {
      const newOfferings = (siteData.offerings || []).filter((_, idx) => idx !== index);
      updateSiteData({ offerings: newOfferings });
    }
  };

  const handleProductChange = (oIdx, pIdx, field, val) => {
    const newOfferings = [...siteData.offerings];
    const newProducts = [...(newOfferings[oIdx].products || [])];
    newProducts[pIdx] = { ...newProducts[pIdx], [field]: val };
    newOfferings[oIdx] = { ...newOfferings[oIdx], products: newProducts };
    updateSiteData({ offerings: newOfferings });
  };

  const addProductToOffering = (oIdx) => {
    const newOfferings = [...siteData.offerings];
    newOfferings[oIdx].products = [...(newOfferings[oIdx].products || []), { therapy: '', genericName: '', moleculeName: '' }];
    updateSiteData({ offerings: newOfferings });
  };

  const deleteProductFromOffering = (oIdx, pIdx) => {
    const newOfferings = [...siteData.offerings];
    newOfferings[oIdx].products = (newOfferings[oIdx].products || []).filter((_, idx) => idx !== pIdx);
    updateSiteData({ offerings: newOfferings });
  };

  const handleServiceChange = (index, field, val) => {
    const newServices = [...siteData.services];
    newServices[index] = { ...newServices[index], [field]: val };
    updateSiteData({ services: newServices });
  };

  const handleTestimonialChange = (index, field, val) => {
    const newTestimonials = [...(siteData.testimonials || [])];
    newTestimonials[index] = { ...newTestimonials[index], [field]: val };
    updateSiteData({ testimonials: newTestimonials });
  };

  const addTestimonial = () => {
    const newTestimonials = [
      ...(siteData.testimonials || []),
      { id: Date.now(), name: '', role: '', company: '', quote: '' }
    ];
    updateSiteData({ testimonials: newTestimonials });
  };

  const deleteTestimonial = (index) => {
    if (window.confirm("Are you sure you want to delete this testimonial?")) {
      const newTestimonials = (siteData.testimonials || []).filter((_, idx) => idx !== index);
      updateSiteData({ testimonials: newTestimonials });
    }
  };

  const handlePartnerChange = (index, field, val) => {
    const newPartners = [...(siteData.logisticPartners || [])];
    newPartners[index] = { ...newPartners[index], [field]: val };
    updateSiteData({ logisticPartners: newPartners });
  };

  const addPartner = () => {
    const newPartners = [
      ...(siteData.logisticPartners || []),
      { id: Date.now(), name: '', scope: '', icon: '📦' }
    ];
    updateSiteData({ logisticPartners: newPartners });
  };

  const deletePartner = (index) => {
    if (window.confirm("Are you sure you want to delete this logistics partner?")) {
      const newPartners = (siteData.logisticPartners || []).filter((_, idx) => idx !== index);
      updateSiteData({ logisticPartners: newPartners });
    }
  };

  const handleSlideChange = (index, field, val) => {
    setEditedSlides(prev => {
      const next = [...prev];
      next[index] = { ...next[index], [field]: val };
      return next;
    });
  };

  const saveSlides = async () => {
    setSavingSlides(true);
    try {
      updateSiteData({ slides: editedSlides });
      await saveConfigToServer({ ...siteData, slides: editedSlides });
      alert("✅ Slide configuration saved successfully!");
    } catch (err) {
      console.error(err);
      alert("❌ Failed to save slide configuration.");
    } finally {
      setSavingSlides(false);
    }
  };

  const handleAdvisorChange = (index, field, val) => {
    let finalVal = val;
    if (field === 'dob' && finalVal) {
      let cleaned = finalVal.replace(/[^\d-]/g, '');
      if (cleaned.length === 2 && !cleaned.includes('-')) cleaned += '-';
      else if (cleaned.length > 2 && !cleaned.includes('-')) cleaned = cleaned.substring(0, 2) + '-' + cleaned.substring(2);
      finalVal = cleaned.substring(0, 5);
    }
    setEditedAdvisors(prev => {
      const next = [...prev];
      next[index] = { ...next[index], [field]: finalVal };
      return next;
    });
  };

  const saveAdvisors = async () => {
    setSavingAdvisors(true);
    try {
      updateSiteData({ advisors: editedAdvisors });
      await saveConfigToServer({ ...siteData, advisors: editedAdvisors });
      alert("✅ Advisors team saved successfully!");
    } catch (err) {
      console.error(err);
      alert("❌ Failed to save advisors team.");
    } finally {
      setSavingAdvisors(false);
    }
  };

  const handleAdvisorImageUpload = async (e, index) => {
    const file = e.target.files[0];
    if (!file) return;

    setUploadingAdvisorIdx(index);
    try {
      const compressedFile = await compressImage(file);
      const formData = new FormData();
      formData.append('file', compressedFile);

      const res = await adminFetch('/api/admin/upload', {
        method: 'POST',
        body: formData
      });
      const data = await res.json();
      if (data.success) {
        handleAdvisorChange(index, 'image', data.url);
      } else {
        alert(data.error || 'Upload failed');
      }
    } catch (err) {
      alert('Error uploading advisor photo.');
    } finally {
      setUploadingAdvisorIdx(null);
    }
  };

  const addAdvisor = () => {
    setEditedAdvisors(prev => [
      ...(prev || []),
      { id: Date.now(), name: '', role: '', image: '', bio: '' }
    ]);
  };

  const deleteAdvisor = (index) => {
    if (window.confirm("Are you sure you want to remove this advisor?")) {
      setEditedAdvisors(prev => prev.filter((_, idx) => idx !== index));
    }
  };

  const handleDoctorChange = (index, field, val) => {
    let finalVal = val;
    if (field === 'dob' && finalVal) {
      let cleaned = finalVal.replace(/[^\d-]/g, '');
      if (cleaned.length === 2 && !cleaned.includes('-')) cleaned += '-';
      else if (cleaned.length > 2 && !cleaned.includes('-')) cleaned = cleaned.substring(0, 2) + '-' + cleaned.substring(2);
      finalVal = cleaned.substring(0, 5);
    }
    setEditedDoctors(prev => {
      const next = [...prev];
      next[index] = { ...next[index], [field]: finalVal };
      return next;
    });
  };

  const saveDoctors = async () => {
    setSavingDoctors(true);
    try {
      updateSiteData({ doctors: editedDoctors });
      await saveConfigToServer({ ...siteData, doctors: editedDoctors });
      alert("✅ Doctors team saved successfully!");
    } catch (err) {
      console.error(err);
      alert("❌ Failed to save doctors team.");
    } finally {
      setSavingDoctors(false);
    }
  };

  const handleDoctorImageUpload = async (e, index) => {
    const file = e.target.files[0];
    if (!file) return;

    setUploadingDoctorIdx(index);
    try {
      const compressedFile = await compressImage(file);
      const formData = new FormData();
      formData.append('file', compressedFile);

      const res = await adminFetch('/api/admin/upload', {
        method: 'POST',
        body: formData
      });
      const data = await res.json();
      if (data.success) {
        handleDoctorChange(index, 'image', data.url);
      } else {
        alert(data.error || 'Upload failed');
      }
    } catch (err) {
      alert('Error uploading doctor photo.');
    } finally {
      setUploadingDoctorIdx(null);
    }
  };

  const addDoctor = () => {
    setEditedDoctors(prev => [
      ...(prev || []),
      { id: Date.now(), name: '', role: '', image: '', bio: '' }
    ]);
  };

  const deleteDoctor = (index) => {
    if (window.confirm("Are you sure you want to remove this doctor?")) {
      setEditedDoctors(prev => prev.filter((_, idx) => idx !== index));
    }
  };

  const handleEnhancerChange = (index, field, val) => {
    let finalVal = val;
    if (field === 'dob' && finalVal) {
      let cleaned = finalVal.replace(/[^\d-]/g, '');
      if (cleaned.length === 2 && !cleaned.includes('-')) cleaned += '-';
      else if (cleaned.length > 2 && !cleaned.includes('-')) cleaned = cleaned.substring(0, 2) + '-' + cleaned.substring(2);
      finalVal = cleaned.substring(0, 5);
    }
    setEditedEnhancers(prev => {
      const next = [...prev];
      next[index] = { ...next[index], [field]: finalVal };
      return next;
    });
  };

  const saveEnhancers = async () => {
    setSavingEnhancers(true);
    try {
      updateSiteData({ enhancers: editedEnhancers });
      await saveConfigToServer({ ...siteData, enhancers: editedEnhancers });
      alert("✅ Business Enhancers saved successfully!");
    } catch (err) {
      console.error(err);
      alert("❌ Failed to save business enhancers.");
    } finally {
      setSavingEnhancers(false);
    }
  };

  const handleMarketChange = (index, field, val) => {
    setEditedMarkets(prev => {
      const next = [...prev];
      next[index] = { ...next[index], [field]: val };
      return next;
    });
  };

  const saveMarketsAdmin = async () => {
    setSavingMarkets(true);
    try {
      const cleanedMarkets = editedMarkets.map(m => {
        const { isNew, ...rest } = m;
        return rest;
      });
      updateSiteData({ markets: cleanedMarkets });
      await saveConfigToServer({ ...siteData, markets: cleanedMarkets });
      setEditedMarkets(cleanedMarkets);
      alert("✅ Markets saved successfully!");
    } catch (err) {
      alert("❌ Failed to save markets.");
    } finally {
      setSavingMarkets(false);
    }
  };

  const fetchCoordinatesForMarket = async (index) => {
    const market = editedMarkets[index];
    if (!market.name) return alert('Please enter a City / Market name first.');
    
    const isDuplicate = editedMarkets.some((m, i) => i !== index && m.name.toLowerCase().trim() === market.name.toLowerCase().trim());
    if (isDuplicate) {
      alert(`A market with the name "${market.name}" already exists!`);
      return;
    }

    try {
      const query = `${market.name}${market.state ? `, ${market.state}` : ''}, India`;
      const res = await fetch(`https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(query)}`);
      const data = await res.json();
      if (data && data.length > 0) {
        handleMarketChange(index, 'lat', data[0].lat);
        handleMarketChange(index, 'lng', data[0].lon);
      } else {
        alert('❌ Could not find coordinates for this location. Please enter manually.');
      }
    } catch (err) {
      alert('❌ Error fetching coordinates.');
    }
  };

  const addMarket = () => {
    setEditedMarkets(prev => [
      { id: Date.now(), name: '', state: '', lat: '', lng: '', status: 'Active', isNew: true },
      ...(prev || [])
    ]);
  };

  const deleteMarket = (index) => {
    if (window.confirm("Are you sure you want to remove this market location?")) {
      setEditedMarkets(prev => prev.filter((_, idx) => idx !== index));
    }
  };

  const handleEnhancerImageUpload = async (e, index) => {
    const file = e.target.files[0];
    if (!file) return;

    setUploadingEnhancerIdx(index);
    try {
      const compressedFile = await compressImage(file);
      const formData = new FormData();
      formData.append('file', compressedFile);

      const res = await adminFetch('/api/admin/upload', {
        method: 'POST',
        body: formData
      });
      const data = await res.json();
      if (data.success) {
        handleEnhancerChange(index, 'image', data.url);
      } else {
        alert(data.error || 'Upload failed');
      }
    } catch (err) {
      alert('Error uploading enhancer photo.');
    } finally {
      setUploadingEnhancerIdx(null);
    }
  };

  const addEnhancer = () => {
    setEditedEnhancers(prev => [
      ...(prev || []),
      { id: Date.now(), name: '', role: '', image: '', bio: '' }
    ]);
  };

  const deleteEnhancer = (index) => {
    if (window.confirm("Are you sure you want to remove this business enhancer?")) {
      setEditedEnhancers(prev => prev.filter((_, idx) => idx !== index));
    }
  };

  const handleBlogChange = (index, field, val) => {
    setEditedBlogs(prev => {
      const next = [...prev];
      next[index] = { ...next[index], [field]: val };
      return next;
    });
  };

  const handleBlogContentChange = (bIdx, pIdx, val) => {
    setEditedBlogs(prev => {
      const next = [...prev];
      const newContent = [...(next[bIdx].content || [])];
      newContent[pIdx] = val;
      next[bIdx] = { ...next[bIdx], content: newContent };
      return next;
    });
  };

  const addBlogContentParagraph = (bIdx) => {
    setEditedBlogs(prev => {
      const next = [...prev];
      const newContent = [...(next[bIdx].content || []), ''];
      next[bIdx] = { ...next[bIdx], content: newContent };
      return next;
    });
  };

  const deleteBlogContentParagraph = (bIdx, pIdx) => {
    setEditedBlogs(prev => {
      const next = [...prev];
      const newContent = (next[bIdx].content || []).filter((_, idx) => idx !== pIdx);
      next[bIdx] = { ...next[bIdx], content: newContent };
      return next;
    });
  };

  const addBlog = () => {
    setEditedBlogs(prev => [
      ...prev,
      {
        id: Date.now(),
        title: 'New Blog Post',
        slug: `new-blog-${Date.now()}`,
        date: new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }),
        author: 'Admin',
        category: 'General',
        image: '',
        content: [''],
        status: 'draft',
        publishDate: ''
      }
    ]);
  };

  const deleteBlog = (index) => {
    if (window.confirm("Are you sure you want to delete this blog post?")) {
      setEditedBlogs(prev => prev.filter((_, idx) => idx !== index));
    }
  };

  const saveBlogs = async () => {
    setSavingBlogs(true);
    try {
      await saveConfigToServer({ ...siteData, blogs: editedBlogs });
      alert("✅ Blog posts saved successfully!");
    } catch (err) {
      alert("❌ Failed to save blog posts.");
    }
    setSavingBlogs(false);
  };

  const handleBlogImageUpload = async (e, index) => {
    const rawFile = e.target.files[0];
    if (!rawFile) return;
    setUploadingBlogIdx(index);
    const file = await compressImage(rawFile, 1200, 1200, 0.82);
    const formData = new FormData();
    formData.append('file', file);
    try {
      const res = await adminFetch('/api/admin/upload', {
        method: 'POST',
        body: formData
      });
      const data = await res.json();
      if (data.success && data.url) {
        handleBlogChange(index, 'image', data.url);
      } else {
        alert("Upload failed");
      }
    } catch (err) {
      console.error(err);
      alert("Error uploading image");
    } finally {
      setUploadingBlogIdx(null);
    }
  };

  const handleBlogPicUpload = async (e, index) => {
    const rawFile = e.target.files[0];
    if (!rawFile) return;
    setUploadingBlogPicIdx(index);
    const file = await compressImage(rawFile, 1200, 1200, 0.82);
    const formData = new FormData();
    formData.append('file', file);
    try {
      const res = await adminFetch('/api/admin/upload', {
        method: 'POST',
        body: formData
      });
      const data = await res.json();
      if (data.success && (data.url || data.secure_url)) {
        handleBlogChange(index, 'blogpic', data.url || data.secure_url);
        alert("✅ Uploaded blogpic! You can click '⚡ Paste Link into Editor' or '📋 Copy Link' below.");
      } else {
        alert("Upload failed");
      }
    } catch (err) {
      console.error(err);
      alert("Error uploading image");
    } finally {
      setUploadingBlogPicIdx(null);
    }
  };


  const handleEditorImageUpload = async (index, insertCallbackOrRef) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.onchange = async (e) => {
      const file = e.target.files[0];
      if (!file) return;

      const formData = new FormData();
      formData.append('file', file);
      
      try {
        const res = await adminFetch('/api/admin/upload', {
          method: 'POST',
          body: formData
        });
        const data = await res.json();
        if (data.success && (data.url || data.secure_url)) {
          const imgUrl = data.url || data.secure_url;
          if (typeof insertCallbackOrRef === 'function') {
            insertCallbackOrRef(imgUrl);
          } else if (insertCallbackOrRef && insertCallbackOrRef.current) {
            insertCallbackOrRef.current.focus();
            const inserted = document.execCommand('insertImage', false, imgUrl);
            if (!inserted || !insertCallbackOrRef.current.innerHTML.includes(imgUrl)) {
              const imgHtml = `<p style="text-align: center;"><img src="${imgUrl}" style="max-width: 85%; border-radius: 12px; margin: 15px auto; display: block; box-shadow: 0 4px 12px rgba(0,0,0,0.1);" /></p>`;
              insertCallbackOrRef.current.innerHTML += imgHtml;
            }
            handleSlideChange(index, 'details', insertCallbackOrRef.current.innerHTML);
          }
        } else {
          alert(data.error || 'Upload failed');
        }
      } catch (err) {
        alert('Error uploading image to local disk.');
      }
    };
    input.click();
  };

  const handleBlogEditorImageUpload = async (index, insertCallbackOrRef) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.onchange = async (e) => {
      const rawFile = e.target.files[0];
      if (!rawFile) return;
      setUploadingBlogIdx(index);
      const file = await compressImage(rawFile, 1200, 1200, 0.82);
      const formData = new FormData();
      formData.append('file', file);
      try {
        const res = await adminFetch('/api/admin/upload', {
          method: 'POST',
          body: formData
        });
        const data = await res.json();
        if (data.success && (data.url || data.secure_url)) {
          const imgUrl = data.url || data.secure_url;
          if (typeof insertCallbackOrRef === 'function') {
            insertCallbackOrRef(imgUrl);
          } else if (insertCallbackOrRef && insertCallbackOrRef.current) {
            insertCallbackOrRef.current.focus();
            const inserted = document.execCommand('insertImage', false, imgUrl);
            if (!inserted || !insertCallbackOrRef.current.innerHTML.includes(imgUrl)) {
              const imgHtml = `<p style="text-align: center;"><img src="${imgUrl}" style="max-width: 85%; border-radius: 12px; margin: 15px auto; display: block; box-shadow: 0 4px 12px rgba(0,0,0,0.1);" /></p>`;
              insertCallbackOrRef.current.innerHTML += imgHtml;
            }
            handleBlogChange(index, 'content', insertCallbackOrRef.current.innerHTML);
          }
        } else {
          alert(data.error || 'Upload failed');
        }
      } catch (err) {
        console.error(err);
        alert('Error uploading image.');
      } finally {
        setUploadingBlogIdx(null);
      }
    };
    input.click();
  };

  const renderMarkdown = (text) => {
    if (!text) return null;
    return text.split('\n\n').map((para, pIdx) => {
      let html = para
        .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
        .replace(/\*(.*?)\*/g, '<em>$1</em>')
        .replace(/^\s*-\s*(.*?)$/gm, '<li>$1</li>');
      
      if (html.includes('<li>')) {
        return (
          <ul key={pIdx} style={{ paddingLeft: '1.5rem', marginBottom: '1rem', color: '#475569', textAlign: 'justify' }} dangerouslySetInnerHTML={{ __html: html }} />
        );
      }

      return (
        <p key={pIdx} style={{ fontSize: '0.95rem', lineHeight: '1.6', color: '#475569', textAlign: 'justify', marginBottom: '1rem' }} dangerouslySetInnerHTML={{ __html: html }} />
      );
    });
  };

  const renderPreview = (text) => {
    if (!text) return null;
    const isHtml = /<[a-z][\s\S]*>/i.test(text);
    if (isHtml) {
      return (
        <div 
          className="wysiwyg-content" 
          style={{ textAlign: 'justify', color: '#475569' }} 
          dangerouslySetInnerHTML={{ __html: text }} 
        />
      );
    }
    return renderMarkdown(text);
  };

  // Logo file upload using Cloudinary
  const handleLogoUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    setUploadingLogo(true);
    const formData = new FormData();
    formData.append('file', file);

    try {
      const res = await adminFetch('/api/admin/upload', {
        method: 'POST',
        body: formData
      });
      const data = await res.json();
      if (data.success) {
        updateSiteData({ logo: data.url });
      } else {
        alert(data.error || 'Upload failed');
      }
    } catch (err) {
      alert('Error uploading logo. Running offline? Check server logs.');
    } finally {
      setUploadingLogo(false);
    }
  };

  // Slide Image Upload
  const handleSlideImageUpload = async (e, index) => {
    const file = e.target.files[0];
    if (!file) return;

    setUploadingSlideIdx(index);
    const formData = new FormData();
    formData.append('file', file);

    try {
      const res = await adminFetch('/api/admin/upload', {
        method: 'POST',
        body: formData
      });
      const data = await res.json();
      if (data.success) {
        handleSlideChange(index, 'image', data.url);
      } else {
        alert(data.error || 'Upload failed');
      }
    } catch (err) {
      alert('Error uploading slide image.');
    } finally {
      setUploadingSlideIdx(null);
    }
  };

  // Offering Banner Image Upload
  const handleOfferingImageUpload = async (e, index) => {
    const file = e.target.files[0];
    if (!file) return;

    setUploadingOfferingIdx(index);
    const formData = new FormData();
    formData.append('file', file);

    try {
      const res = await adminFetch('/api/admin/upload', {
        method: 'POST',
        body: formData
      });
      const data = await res.json();
      if (data.success) {
        handleOfferingChange(index, 'image', data.url);
      } else {
        alert(data.error || 'Upload failed');
      }
    } catch (err) {
      alert('Error uploading banner image.');
    } finally {
      setUploadingOfferingIdx(null);
    }
  };

  // Actions for Inquiry/Careers
  const handleBulkDeleteInquiries = async () => {
    if (selectedInquiries.length === 0) return;
    if (!window.confirm(`Are you sure you want to delete ${selectedInquiries.length} inquiries?`)) return;
    setLoadingList(true);
    for (const id of selectedInquiries) {
      try { await adminFetch(`/api/admin/inquiries/${id}`, { method: 'DELETE' }); } catch (e) {}
    }
    setInquiries(inquiries.filter(i => !selectedInquiries.includes(i.id)));
    setSelectedInquiries([]);
    setLoadingList(false);
  };

  const handleBulkDeleteCareers = async () => {
    if (selectedCareers.length === 0) return;
    if (!window.confirm(`Are you sure you want to delete ${selectedCareers.length} applications?`)) return;
    setLoadingList(true);
    for (const id of selectedCareers) {
      try { await adminFetch(`/api/admin/careers/${id}`, { method: 'DELETE' }); } catch (e) {}
    }
    setCareers(careers.filter(c => !selectedCareers.includes(c.id)));
    setSelectedCareers([]);
    setLoadingList(false);
  };

  const handleBulkDeleteSubmissions = async () => {
    if (!window.confirm(`Are you sure you want to delete ${selectedSubmissions.length} submissions?`)) return;
    setLoadingList(true);
    for (const id of selectedSubmissions) {
      try { await adminFetch(`/api/admin/submissions/${id}`, { method: 'DELETE' }); } catch (e) {}
    }
    setSubmissions(submissions.filter(s => !selectedSubmissions.includes(s.id)));
    setSelectedSubmissions([]);
    setLoadingList(false);
  };

  
  const handleCreateNewEvent = async (e) => {
    e.preventDefault();
    if (!newEventTitle || !newEventState || !newEventCity || !newEventStartDate || !newEventEndDate) {
      alert('Please fill in all event details.');
      return;
    }
    const eventId = 'evt_' + newEventTitle.toLowerCase().replace(/[^a-z0-9]/g, '_') + '_' + Date.now().toString().slice(-4);
    const newEvent = {
      id: eventId,
      conferenceName: newEventTitle,
      state: newEventState,
      city: newEventCity,
      startDate: newEventStartDate,
      endDate: newEventEndDate,
      createdAt: new Date().toISOString()
    };

    const currentConferences = Array.isArray(siteData.conferences) ? siteData.conferences : [];
    const updatedConferences = [newEvent, ...currentConferences];

    const payload = {
      ...siteData,
      conferences: updatedConferences,
      // Also set as active primary if none set
      activeConferenceName: siteData.activeConferenceName || newEventTitle,
      activeState: siteData.activeState || newEventState,
      activeCity: siteData.activeCity || newEventCity,
      activeStartDate: siteData.activeStartDate || newEventStartDate,
      activeEndDate: siteData.activeEndDate || newEventEndDate
    };

    // 1. Instant local update so grid displays the new conference with zero delay!
    updateSiteData(payload);
    setShowAddEventModal(false);
    setNewEventTitle('');
    setNewEventState('');
    setNewEventCity('');
    setNewEventStartDate('');
    setNewEventEndDate('');
    // Open the standee preview modal immediately for easy printing/sharing
    setStandeeEvent(newEvent);

    // 2. Persist to server and trigger internal refresh to guarantee perfect sync
    try {
      await saveConfigToServer(payload);
      if (typeof refreshConfig === 'function') {
        await refreshConfig();
      }
    } catch (err) {
      console.error('Failed to sync conference event to server:', err);
    }
  };

  const handleDeleteConferenceEvent = async (eventId) => {
    if (!window.confirm('Are you sure you want to delete this conference event?')) return;
    const currentConferences = Array.isArray(siteData.conferences) ? siteData.conferences : [];
    const updated = currentConferences.filter(e => e.id !== eventId);
    const payload = {
      ...siteData,
      conferences: updated
    };
    updateSiteData(payload);
    try {
      await saveConfigToServer(payload);
      if (typeof refreshConfig === 'function') {
        await refreshConfig();
      }
      alert('✅ Conference event deleted.');
    } catch (err) {
      alert('Failed to delete event.');
    }
  };

  const handleUpdateConferenceEvent = async (e) => {
    e.preventDefault();
    if (!editingEvent) return;
    const currentConferences = Array.isArray(siteData.conferences) ? siteData.conferences : [];
    const updated = currentConferences.map(c => c.id === editingEvent.id ? editingEvent : c);
    const payload = {
      ...siteData,
      conferences: updated
    };
    updateSiteData(payload);
    setEditingEvent(null);
    try {
      await saveConfigToServer(payload);
      if (typeof refreshConfig === 'function') {
        await refreshConfig();
      }
      alert('✅ Conference event updated successfully.');
    } catch (err) {
      alert('Failed to update event.');
    }
  };

  const handleBulkAssignConference = async () => {
    if (selectedVisitors.length === 0) return;
    const confName = window.prompt(`Enter Conference Name for ${selectedVisitors.length} selected visitors:`, siteData.activeConferenceName || 'Gujarat Criticon');
    if (confName === null) return;
    const stateName = window.prompt(`Enter State for ${selectedVisitors.length} selected visitors:`, siteData.activeState || 'Gujarat');
    if (stateName === null) return;
    const cityName = window.prompt(`Enter City for ${selectedVisitors.length} selected visitors:`, siteData.activeCity || 'Rajkot');
    if (cityName === null) return;

    setLoadingList(true);
    try {
      const updatePayload = { ids: selectedVisitors };
      if (confName) updatePayload.conferenceName = confName;
      if (stateName) updatePayload.state = stateName;
      if (cityName) updatePayload.city = cityName;

      const res = await adminFetch('/api/admin/conference-visitors/bulk-update', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updatePayload)
      });
      const data = await res.json();
      if (data.success) {
        setConferenceVisitors(conferenceVisitors.map(v => selectedVisitors.includes(v.id) ? { ...v, ...updatePayload } : v));
        setSelectedVisitors([]);
        alert('✅ Assigned Conference, State & City successfully!');
      } else {
        alert(data.error || 'Failed to update visitors');
      }
    } catch (e) {
      alert('Error updating visitors');
    }
    setLoadingList(false);
  };

  const handleBulkDeleteVisitors = async () => {
    if (selectedVisitors.length === 0) return;
    if (!window.confirm(`Are you sure you want to delete ${selectedVisitors.length} visitors?`)) return;
    setLoadingList(true);
    try {
      const res = await adminFetch('/api/admin/conference-visitors/bulk-delete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ids: selectedVisitors })
      });
      const data = await res.json();
      if (data.success) {
        setConferenceVisitors(conferenceVisitors.filter(v => !selectedVisitors.includes(v.id)));
        setSelectedVisitors([]);
      } else {
        alert(data.error || 'Failed to delete visitors');
      }
    } catch (e) {
      alert('Error deleting visitors');
    }
    setLoadingList(false);
  };

  const deleteVisitor = async (id) => {
    if (!window.confirm("Are you sure you want to delete this visitor?")) return;
    try {
      const res = await adminFetch(`/api/admin/conference-visitors/${id}`, {
        method: 'DELETE'
      });
      const data = await res.json();
      if (data.success) {
        setConferenceVisitors(conferenceVisitors.filter(v => v.id !== id));
        setSelectedVisitors(selectedVisitors.filter(selId => selId !== id));
      } else {
        alert(data.error || 'Failed to delete visitor');
      }
    } catch (err) {
      alert('Error deleting visitor');
    }
  };

  const handleSaveVisitorEdit = async (id) => {
    try {
      const res = await adminFetch(`/api/admin/conference-visitors/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(editVisitorData)
      });
      const data = await res.json();
      if (data.success) {
        setConferenceVisitors(conferenceVisitors.map(v => v.id === id ? { ...v, ...editVisitorData } : v));
        setEditingVisitorId(null);
      } else {
        alert(data.error || 'Failed to update visitor');
      }
    } catch (err) {
      alert('Error updating visitor');
    }
  };

  const deleteSubmission = async (id) => {
    if (!window.confirm("Are you sure you want to delete this submission?")) return;
    try {
      const res = await adminFetch(`/api/admin/submissions/${id}`, { method: 'DELETE' });
      const data = await res.json();
      if (data.success) {
        setSubmissions(submissions.filter(s => s.id !== id));
        setSelectedSubmissions(selectedSubmissions.filter(selId => selId !== id));
      }
    } catch (err) {}
  };

  const updateSubmissionStatus = async (id, newStatus) => {
    try {
      const res = await adminFetch(`/api/admin/submissions/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: newStatus })
      });
      const data = await res.json();
      if (data.success) {
        setSubmissions(submissions.map(s => s.id === id ? { ...s, status: newStatus } : s));
      }
    } catch (err) {}
  };

  const deleteInquiry = async (id) => {
    if (!window.confirm("Are you sure you want to delete this inquiry?")) return;
    try {
      const res = await adminFetch(`/api/admin/inquiries/${id}`, { method: 'DELETE' });
      const data = await res.json();
      if (data.success) {
        setInquiries(inquiries.filter(i => i.id !== id));
        setSelectedInquiries(selectedInquiries.filter(selId => selId !== id));
      }
    } catch (err) {
      // Local fallback delete
      const local = JSON.parse(localStorage.getItem('emyrisInquiries') || '[]');
      const filtered = local.filter(i => i.id !== id);
      localStorage.setItem('emyrisInquiries', JSON.stringify(filtered));
      setInquiries(filtered);
    }
  };

  const updateInquiryStatus = async (id, newStatus) => {
    try {
      const res = await adminFetch(`/api/admin/inquiries/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: newStatus })
      });
      const data = await res.json();
      if (data.success) {
        setInquiries(inquiries.map(i => i.id === id ? { ...i, status: newStatus } : i));
      }
    } catch (err) {
      // Local fallback
      const local = JSON.parse(localStorage.getItem('emyrisInquiries') || '[]');
      const updated = local.map(i => i.id === id ? { ...i, status: newStatus } : i);
      localStorage.setItem('emyrisInquiries', JSON.stringify(updated));
      setInquiries(updated);
    }
  };

  const deleteCareer = async (id) => {
    if (!window.confirm("Are you sure you want to delete this job application?")) return;
    try {
      const res = await adminFetch(`/api/admin/careers/${id}`, { method: 'DELETE' });
      const data = await res.json();
      if (data.success) {
        setCareers(careers.filter(c => c.id !== id));
        setSelectedCareers(selectedCareers.filter(selId => selId !== id));
      }
    } catch (err) {
      // Local fallback delete
      const local = JSON.parse(localStorage.getItem('emyrisCareers') || '[]');
      const filtered = local.filter(c => c.id !== id);
      localStorage.setItem('emyrisCareers', JSON.stringify(filtered));
      setCareers(filtered);
    }
  };

  const updateCareerStatus = async (id, newStatus) => {
    try {
      const res = await adminFetch(`/api/admin/careers/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: newStatus })
      });
      const data = await res.json();
      if (data.success) {
        setCareers(careers.map(c => c.id === id ? { ...c, status: newStatus } : c));
      }
    } catch (err) {
      // Local fallback
      const local = JSON.parse(localStorage.getItem('emyrisCareers') || '[]');
      const updated = local.map(c => c.id === id ? { ...c, status: newStatus } : c);
      localStorage.setItem('emyrisCareers', JSON.stringify(updated));
      setCareers(updated);
    }
  };

  // --- LOGIN PAGE RENDER ---
  if (!isLoggedIn) {
    return (
      <div className="page-container fade-in" style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '70vh' }}>
        <div className="contact-form glass" style={{ width: '100%', maxWidth: '450px', padding: '3rem' }}>
          <h2 style={{ textAlign: 'center', marginBottom: '1.5rem', color: 'var(--primary)' }}>Admin Portal</h2>
          <p style={{ textAlign: 'center', color: 'var(--text-muted)', marginBottom: '2.5rem' }}>
            Please log in to manage your site configuration, branding settings, and view user queries/careers.
          </p>
          <form className="admin-form" onSubmit={handleLoginSubmit} style={{ padding: 0 }}>
            {loginError && (
              <div style={{ padding: '10px 15px', background: 'rgba(239, 68, 68, 0.1)', color: '#ef4444', borderRadius: '8px', border: '1px solid rgba(239,68,68,0.2)', marginBottom: '1.5rem' }}>
                {loginError}
              </div>
            )}
            <label>
              Admin ID
              <input 
                type="text" 
                value={adminCreds.adminId} 
                onChange={(e) => setAdminCreds({ ...adminCreds, adminId: e.target.value })} 
                placeholder="Enter Admin ID"
                required
                style={{ color: 'var(--text-light)', border: '1px solid var(--glass-border)' }}
              />
            </label>
            <label>
              Password
              <div style={{ position: 'relative' }}>
                <input 
                  type={showPassword ? "text" : "password"}
                  value={adminCreds.password} 
                  onChange={(e) => setAdminCreds({ ...adminCreds, password: e.target.value })} 
                  placeholder="Enter Password"
                  required
                  style={{ color: 'var(--text-light)', border: '1px solid var(--glass-border)', width: '100%', paddingRight: '2.5rem' }}
                />
                <button 
                  type="button" 
                  onClick={() => setShowPassword(!showPassword)}
                  style={{ 
                    position: 'absolute', 
                    right: '10px', 
                    top: '50%', 
                    transform: 'translateY(-50%)', 
                    background: 'transparent', 
                    border: 'none', 
                    cursor: 'pointer', 
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: 'var(--text-muted)'
                  }}
                  title={showPassword ? "Hide Password" : "Show Password"}
                >
                  {showPassword ? (
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path>
                      <circle cx="12" cy="12" r="3"></circle>
                    </svg>
                  ) : (
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"></path>
                      <line x1="1" y1="1" x2="23" y2="23"></line>
                    </svg>
                  )}
                </button>
              </div>
            </label>
            <button type="submit" className="btn" style={{ marginTop: '1.5rem', width: '100%' }}>
              Log In
            </button>
          </form>
        </div>
      </div>
    );
  }

  // Calculate unique conferences and filtered visitors
  const uniqueConferences = Array.from(new Set(conferenceVisitors.map(v => v.conferenceName).filter(Boolean)));
  
  const filteredVisitors = conferenceVisitors.filter(v => {
    let match = true;
    if (filterConference && v.conferenceName !== filterConference) match = false;
    if (filterDateFrom) {
      const vDate = new Date(v.createdAt).setHours(0,0,0,0);
      const fDate = new Date(filterDateFrom).setHours(0,0,0,0);
      if (vDate < fDate) match = false;
    }
    if (filterDateTo) {
      const vDate = new Date(v.createdAt).setHours(0,0,0,0);
      const fDate = new Date(filterDateTo).setHours(0,0,0,0);
      if (vDate > fDate) match = false;
    }
    return match;
  });

  // --- ADMIN PORTAL PANEL RENDER ---
  return (
    <div className="admin-layout fade-in">
      
      {/* Sidebar Navigation */}
      <div className="admin-sidebar glass">
        <h2>🛡️ Emyris Admin</h2>
        <ul>
          <div className="admin-nav-group">Analytics &amp; Leads</div>
          <li className={activeTab === 'Analytics' ? 'active' : ''} onClick={() => { setActiveTab('Analytics'); fetchAnalytics(analyticsDays, analyticsIncludeBots); }}>
            <span>📊 Visitor Analytics</span>
          </li>
          <li className={activeTab === 'Inquiries' ? 'active' : ''} onClick={() => setActiveTab('Inquiries')}>
            <span>📩 Inquiries Inbox</span>
            <span className="admin-badge">{inquiries.length}</span>
          </li>
          <li className={activeTab === 'Submissions' ? 'active' : ''} onClick={() => setActiveTab('Submissions')}>
            <span>📋 Service Submissions</span>
            <span className="admin-badge">{submissions.length}</span>
          </li>
          <li className={activeTab === 'Careers' ? 'active' : ''} onClick={() => setActiveTab('Careers')}>
            <span>💼 Applications</span>
            <span className="admin-badge">{careers.length}</span>
          </li>
          <li className={activeTab === 'ConferenceVisitors' ? 'active' : ''} onClick={() => setActiveTab('ConferenceVisitors')}>
            <span>🏥 Conference Visitors</span>
            <span className="admin-badge">{conferenceVisitors.length}</span>
          </li>

          <div className="admin-nav-group">Website Content</div>
          <li className={activeTab === 'Slides' ? 'active' : ''} onClick={() => setActiveTab('Slides')}><span>🖼️ Home Slider</span></li>
          <li className={activeTab === 'Discover' ? 'active' : ''} onClick={() => setActiveTab('Discover')}><span>🔍 Discover</span></li>
          <li className={activeTab === 'Offerings' ? 'active' : ''} onClick={() => setActiveTab('Offerings')}><span>💊 Offerings</span></li>
          <li className={activeTab === 'Services' ? 'active' : ''} onClick={() => setActiveTab('Services')}><span>🩺 Services</span></li>
          <li className={activeTab === 'Blogs' ? 'active' : ''} onClick={() => setActiveTab('Blogs')}><span>📝 Blog Posts</span></li>
          <li className={activeTab === 'Testimonials' ? 'active' : ''} onClick={() => setActiveTab('Testimonials')}><span>💬 Testimonials</span></li>

          <div className="admin-nav-group">Company &amp; Network</div>
          <li className={activeTab === 'Profile' ? 'active' : ''} onClick={() => setActiveTab('Profile')}><span>🏢 Company Profile</span></li>
          <li className={activeTab === 'Branding' ? 'active' : ''} onClick={() => setActiveTab('Branding')}><span>🎨 Header &amp; Footer</span></li>
          <li className={activeTab === 'Socials' ? 'active' : ''} onClick={() => setActiveTab('Socials')}><span>🌐 Social Sites</span></li>
          <li className={activeTab === 'Markets' ? 'active' : ''} onClick={() => setActiveTab('Markets')}><span>🗺️ Presence Markets</span></li>
          <li className={activeTab === 'Logistics' ? 'active' : ''} onClick={() => setActiveTab('Logistics')}><span>🚚 Logistic Partners</span></li>
          <li className={activeTab === 'Advisors' ? 'active' : ''} onClick={() => setActiveTab('Advisors')}><span>🎓 Our Advisors</span></li>
          <li className={activeTab === 'Doctors' ? 'active' : ''} onClick={() => setActiveTab('Doctors')}><span>👨‍⚕️ Our Doctors</span></li>
          <li className={activeTab === 'Enhancers' ? 'active' : ''} onClick={() => setActiveTab('Enhancers')}><span>🚀 Business Enhancers</span></li>
        </ul>
        <button className="btn-outline" style={{ marginTop: 'auto', alignSelf: 'stretch' }} onClick={handleLogout}>
          Log Out
        </button>
      </div>

      {/* Main Content Area */}
      <div className="admin-content glass">
        
        {/* TABS */}

        {/* Visitor Analytics */}
        {activeTab === 'Analytics' && (
          <div className="admin-section">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', marginBottom: '1.25rem' }}>
              <div>
                <h3 style={{ margin: 0 }}>📊 Website Visitor Analytics</h3>
                <span style={{ fontSize: '0.84rem', color: '#64748b' }}>
                  First-party traffic, locations, networks/organizations, sources, and live visitor activity.
                </span>
              </div>
              <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
                <select
                  value={analyticsDays}
                  onChange={(e) => {
                    const val = parseInt(e.target.value, 10);
                    setAnalyticsDays(val);
                    fetchAnalytics(val, analyticsIncludeBots);
                  }}
                  style={{ padding: '7px 10px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.85rem' }}
                >
                  <option value={7}>Last 7 Days</option>
                  <option value={30}>Last 30 Days</option>
                  <option value={90}>Last 90 Days</option>
                  <option value={0}>All Time</option>
                </select>
                <label style={{ display: 'flex', alignItems: 'center', gap: '5px', fontSize: '0.84rem', color: '#475569', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={analyticsIncludeBots}
                    onChange={(e) => {
                      const checked = e.target.checked;
                      setAnalyticsIncludeBots(checked);
                      fetchAnalytics(analyticsDays, checked);
                    }}
                  />
                  Include Bots
                </label>
                <button
                  type="button"
                  className="btn-outline"
                  onClick={() => fetchAnalytics(analyticsDays, analyticsIncludeBots)}
                  style={{ padding: '7px 14px', fontSize: '0.84rem' }}
                >
                  {analyticsLoading ? 'Refreshing...' : '↻ Refresh'}
                </button>
                <button
                  type="button"
                  className="btn"
                  onClick={exportAnalyticsCsv}
                  disabled={!analyticsData?.recentVisits?.length}
                  style={{ padding: '7px 14px', fontSize: '0.84rem', background: '#0284c7' }}
                >
                  ⬇ Export CSV
                </button>
                <button
                  type="button"
                  className="btn"
                  onClick={sendDigestNow}
                  style={{ padding: '7px 14px', fontSize: '0.84rem', background: '#0f766e' }}
                >
                  📧 Email Digest Now
                </button>
                <button
                  type="button"
                  className="btn"
                  onClick={clearAllAnalytics}
                  disabled={!analyticsData?.recentVisits?.length}
                  style={{ padding: '7px 14px', fontSize: '0.84rem', background: '#dc2626' }}
                >
                  🗑 Clear All
                </button>
              </div>
            </div>

            {!analyticsData ? (
              <div style={{ padding: '2rem', textAlign: 'center', color: '#64748b' }}>
                {analyticsLoading ? 'Loading visitor analytics...' : 'No analytics data loaded yet. Click Refresh.'}
              </div>
            ) : (
              <>
                {/* KPI Cards */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '12px', marginBottom: '1.5rem' }}>
                  {[
                    { label: 'Total Page Views', value: analyticsData.summary.totalViews, sub: `Today: ${analyticsData.summary.todayViews}`, color: '#1e3a8a' },
                    { label: 'Unique Visitors', value: analyticsData.summary.uniqueVisitors, sub: `Today: ${analyticsData.summary.todayUnique}`, color: '#0284c7' },
                    { label: 'Returning Visitors', value: analyticsData.summary.returningVisitors, sub: '2+ page views', color: '#0d9488' },
                    { label: 'Captured Leads', value: analyticsData.summary.totalLeads, sub: `Inq: ${analyticsData.summary.leadBreakdown.inquiries} · Sub: ${analyticsData.summary.leadBreakdown.submissions} · Conf: ${analyticsData.summary.leadBreakdown.conferenceVisitors}`, color: '#7c3aed' }
                  ].map((kpi, i) => (
                    <div key={i} className="glass" style={{ padding: '1rem 1.1rem', borderRadius: '10px', borderLeft: `4px solid ${kpi.color}`, background: '#ffffff' }}>
                      <div style={{ fontSize: '0.78rem', color: '#64748b', fontWeight: '600', textTransform: 'uppercase' }}>{kpi.label}</div>
                      <div style={{ fontSize: '1.75rem', fontWeight: '800', color: kpi.color, margin: '4px 0' }}>{kpi.value}</div>
                      <div style={{ fontSize: '0.76rem', color: '#475569' }}>{kpi.sub}</div>
                    </div>
                  ))}
                </div>

                {/* Daily Traffic Trend */}
                <div className="glass" style={{ padding: '1.15rem', borderRadius: '10px', background: '#ffffff', marginBottom: '1.5rem' }}>
                  <h4 style={{ margin: '0 0 12px', fontSize: '0.98rem', color: '#0f172a' }}>Daily Traffic Trend</h4>
                  {analyticsData.dailyTrend.length === 0 ? (
                    <div style={{ color: '#94a3b8', fontSize: '0.86rem' }}>No visits recorded in this period yet.</div>
                  ) : (
                    <div style={{ display: 'flex', alignItems: 'flex-end', gap: '6px', height: '140px', overflowX: 'auto', paddingBottom: '6px' }}>
                      {(() => {
                        const maxViews = Math.max(...analyticsData.dailyTrend.map(d => d.views), 1);
                        return analyticsData.dailyTrend.map((d, idx) => {
                          const pct = Math.max(8, Math.round((d.views / maxViews) * 100));
                          return (
                            <div
                              key={idx}
                              title={`${d.date}: ${d.views} views (${d.uniqueVisitors} unique)`}
                              style={{ flex: '1 0 24px', maxWidth: '48px', display: 'flex', flexDirection: 'column', alignItems: 'center', height: '100%', justifyContent: 'flex-end' }}
                            >
                              <span style={{ fontSize: '0.68rem', color: '#475569', marginBottom: '2px' }}>{d.views}</span>
                              <div style={{ width: '100%', height: `${pct}%`, background: 'linear-gradient(180deg, #0284c7, #1e3a8a)', borderRadius: '4px 4px 0 0' }} />
                              <span style={{ fontSize: '0.65rem', color: '#64748b', marginTop: '4px', whiteSpace: 'nowrap' }}>{d.date.slice(5)}</span>
                            </div>
                          );
                        });
                      })()}
                    </div>
                  )}
                </div>

                {/* Breakdown Grids */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '14px', marginBottom: '1.5rem' }}>
                  {[
                    { title: 'Top Pages Visited', items: analyticsData.topPages, empty: 'No page views yet' },
                    { title: 'Traffic Sources & UTM', items: analyticsData.topReferrers, empty: 'No referrers yet' },
                    { title: 'Top Locations', items: analyticsData.topLocations, empty: 'No location data yet' },
                    { title: 'Networks / Organizations (ISP)', items: analyticsData.topOrganizations, empty: 'Public IP orgs appear on live domain' },
                    { title: 'Devices', items: analyticsData.devices, empty: 'No device data yet' },
                    { title: 'Browsers', items: analyticsData.browsers, empty: 'No browser data yet' }
                  ].map((panel, pIdx) => (
                    <div key={pIdx} className="glass" style={{ padding: '1rem 1.15rem', borderRadius: '10px', background: '#ffffff' }}>
                      <h4 style={{ margin: '0 0 10px', fontSize: '0.94rem', color: '#0f172a', borderBottom: '1px solid #e2e8f0', paddingBottom: '6px' }}>{panel.title}</h4>
                      {panel.items.length === 0 ? (
                        <div style={{ fontSize: '0.82rem', color: '#94a3b8' }}>{panel.empty}</div>
                      ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                          {panel.items.map((item, idx) => (
                            <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.84rem', gap: '8px' }}>
                              <span style={{ color: '#334155', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={item.name}>{item.name}</span>
                              <span style={{ fontWeight: '700', color: '#0284c7', background: '#e0f2fe', padding: '1px 8px', borderRadius: '999px', fontSize: '0.78rem' }}>{item.count}</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>

                {/* Recent Visitors Table */}
                <div className="glass" style={{ padding: '1.15rem', borderRadius: '10px', background: '#ffffff' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '10px' }}>
                    <h4 style={{ margin: 0, fontSize: '0.98rem', color: '#0f172a' }}>Recent Visitors (Latest 100)</h4>
                    {selectedVisits.length > 0 && (
                      <button
                        type="button"
                        className="btn"
                        onClick={bulkDeleteVisits}
                        style={{ padding: '6px 12px', fontSize: '0.82rem', background: '#dc2626' }}
                      >
                        🗑 Delete Selected ({selectedVisits.length})
                      </button>
                    )}
                  </div>
                  <div style={{ width: '100%', overflowX: 'auto', border: '1px solid #e2e8f0', borderRadius: '8px' }}>
                    <table style={{ width: '100%', minWidth: '920px', borderCollapse: 'collapse', fontSize: '0.83rem', textAlign: 'left' }}>
                      <thead style={{ background: '#1e3a8a', color: '#ffffff' }}>
                        <tr>
                          <th style={{ padding: '9px 10px', width: '36px', textAlign: 'center' }}>
                            <input
                              type="checkbox"
                              checked={analyticsData.recentVisits.length > 0 && selectedVisits.length === analyticsData.recentVisits.length}
                              onChange={(e) => setSelectedVisits(e.target.checked ? analyticsData.recentVisits.map(v => v.id) : [])}
                            />
                          </th>
                          <th style={{ padding: '9px 10px' }}>Time</th>
                          <th style={{ padding: '9px 10px' }}>Page</th>
                          <th style={{ padding: '9px 10px' }}>Location</th>
                          <th style={{ padding: '9px 10px' }}>Network / Organization</th>
                          <th style={{ padding: '9px 10px' }}>Device & Browser</th>
                          <th style={{ padding: '9px 10px' }}>Source / UTM</th>
                          <th style={{ padding: '9px 10px' }}>Visitor</th>
                          <th style={{ padding: '9px 10px' }}>Type</th>
                          <th style={{ padding: '9px 10px', textAlign: 'center' }}>Action</th>
                        </tr>
                      </thead>
                      <tbody>
                        {analyticsData.recentVisits.length === 0 ? (
                          <tr>
                            <td colSpan={10} style={{ padding: '18px', textAlign: 'center', color: '#94a3b8' }}>No recent visits recorded yet.</td>
                          </tr>
                        ) : (
                          analyticsData.recentVisits.map((v, idx) => {
                            const cls = v.visitorClassification || (v.isBot ? 'Bot' : 'Genuine');
                            const badgeStyle = cls === 'Bot'
                              ? { background: '#fee2e2', color: '#991b1b' }
                              : cls === 'VPN / Data Center'
                                ? { background: '#fef3c7', color: '#92400e' }
                                : { background: '#dcfce7', color: '#166534' };
                            return (
                            <tr key={v.id || idx} style={{ background: idx % 2 === 0 ? '#ffffff' : '#f8fafc', borderBottom: '1px solid #e2e8f0' }}>
                              <td style={{ padding: '8px 10px', textAlign: 'center' }}>
                                <input
                                  type="checkbox"
                                  checked={selectedVisits.includes(v.id)}
                                  onChange={(e) => {
                                    if (e.target.checked) setSelectedVisits(prev => [...prev, v.id]);
                                    else setSelectedVisits(prev => prev.filter(id => id !== v.id));
                                  }}
                                />
                              </td>
                              <td style={{ padding: '8px 10px', whiteSpace: 'nowrap', color: '#475569' }}>{new Date(v.createdAt).toLocaleString()}</td>
                              <td style={{ padding: '8px 10px', fontWeight: '600', color: '#0f172a' }}>{v.path}</td>
                              <td style={{ padding: '8px 10px', color: '#334155' }}>{[v.city, v.country].filter(Boolean).join(', ') || 'Unknown'}</td>
                              <td style={{ padding: '8px 10px', color: '#334155' }}>{v.org || '—'}</td>
                              <td style={{ padding: '8px 10px', color: '#475569' }}>{v.deviceType} · {v.browser} ({v.os})</td>
                              <td style={{ padding: '8px 10px', color: '#0284c7' }}>{v.utmSource ? `${v.utmSource}${v.utmCampaign ? ` / ${v.utmCampaign}` : ''}` : (v.referrer || 'Direct')}</td>
                              <td style={{ padding: '8px 10px', whiteSpace: 'nowrap' }}>
                                <span style={{ fontFamily: 'monospace', fontSize: '0.76rem', color: '#64748b' }}>{String(v.visitorId || '').slice(0, 10)}</span>
                                {v.visitorTotalVisits > 1 && (
                                  <span style={{ marginLeft: '6px', background: '#dcfce7', color: '#166534', padding: '1px 6px', borderRadius: '999px', fontSize: '0.72rem', fontWeight: '700' }}>
                                    {v.visitorTotalVisits}×
                                  </span>
                                )}
                              </td>
                              <td style={{ padding: '8px 10px', whiteSpace: 'nowrap' }}>
                                <span
                                  title={v.classificationReason || cls}
                                  style={{ ...badgeStyle, padding: '2px 8px', borderRadius: '999px', fontSize: '0.74rem', fontWeight: '700', display: 'inline-block' }}
                                >
                                  {cls}
                                </span>
                              </td>
                              <td style={{ padding: '8px 10px', textAlign: 'center' }}>
                                <button
                                  type="button"
                                  onClick={() => deleteVisit(v.id)}
                                  title="Delete this visit"
                                  style={{ background: 'transparent', border: 'none', color: '#dc2626', cursor: 'pointer', fontWeight: '700', fontSize: '0.85rem' }}
                                >
                                  ✕ Delete
                                </button>
                              </td>
                            </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </>
            )}
          </div>
        )}
        
        {/* Profile Control */}
        {activeTab === 'Profile' && (
          <div className="admin-section">
            <h3>Company Profile Settings</h3>
            <div className="admin-form" style={{ padding: 0 }}>
              <div style={{ display: 'flex', gap: '2rem', alignItems: 'center', marginBottom: '1.5rem' }}>
                <img 
                  src={siteData.logo || '/vite.svg'} 
                  alt="Current Logo" 
                  width="80" 
                  height="80" 
                  style={{ objectFit: 'contain', border: '1px dashed var(--glass-border)', padding: '10px', borderRadius: '8px' }} 
                />
                <label style={{ flex: 1, margin: 0 }}>
                  Upload Logo (Local Storage)
                  <input type="file" accept="image/*" onChange={handleLogoUpload} disabled={uploadingLogo} />
                  {uploadingLogo && <span style={{ color: 'var(--primary)', fontSize: '0.85rem' }}>Uploading new logo to local disk...</span>}
                </label>
              </div>
              <label>Logo Image URL
                <input name="logo" value={siteData.logo || ''} onChange={handleProfileChange} style={{ color: 'var(--text-light)', border: '1px solid var(--glass-border)' }} />
              </label>
              <label>Company Name
                <input name="companyName" value={siteData.companyName || ''} onChange={handleProfileChange} style={{ color: 'var(--text-light)', border: '1px solid var(--glass-border)' }} />
              </label>
              <label>Office Address
                <textarea rows="3" name="address" value={siteData.address || ''} onChange={handleProfileChange} style={{ color: 'var(--text-light)', border: '1px solid var(--glass-border)' }} />
              </label>
              <div style={{ display: 'flex', gap: '1rem' }}>
                <label style={{ flex: 1 }}>Contact Hotline
                  <input name="contactNumber" value={siteData.contactNumber || ''} onChange={handleProfileChange} style={{ color: 'var(--text-light)', border: '1px solid var(--glass-border)' }} />
                </label>
                <label style={{ flex: 1 }}>Toll-Free Number
                  <input name="tollFree" value={siteData.tollFree || ''} onChange={handleProfileChange} style={{ color: 'var(--text-light)', border: '1px solid var(--glass-border)' }} />
                </label>
              </div>
              <label>Email Address
                <input name="email" value={siteData.email || ''} onChange={handleProfileChange} style={{ color: 'var(--text-light)', border: '1px solid var(--glass-border)' }} />
              </label>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '2rem', borderTop: '1px solid var(--glass-border)', paddingTop: '1.5rem' }}>
              <button className="btn" onClick={saveProfile} disabled={savingProfile} style={{ minWidth: '180px' }}>
                {savingProfile ? 'Saving...' : '💾 Save Profile Settings'}
              </button>
            </div>
          </div>
        )}

        {/* Branding & Style Colors */}
        {activeTab === 'Branding' && (
          <div className="admin-section">
            <h3>Header & Footer Color Schemes</h3>
            <p style={{ color: 'var(--text-muted)', marginBottom: '2rem' }}>
              Choose a color pattern for your page header and footer. Updates reflect instantly across all pages in the app.
            </p>
            <div className="admin-form" style={{ padding: 0 }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '2rem' }}>
                
                <div className="glass" style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
                  <h4 style={{ color: 'var(--primary)', fontWeight: 'bold' }}>Header (Navigation)</h4>
                  <label>Background Color
                    <input 
                      type="color" 
                      name="headerColor" 
                      value={siteData.headerColor || '#ffffff'} 
                      onChange={handleColorChange} 
                      style={{ height: '50px', cursor: 'pointer', padding: 0 }} 
                    />
                  </label>
                  <label>Text / Links Color
                    <input 
                      type="color" 
                      name="headerTextColor" 
                      value={siteData.headerTextColor || '#0f172a'} 
                      onChange={handleColorChange} 
                      style={{ height: '50px', cursor: 'pointer', padding: 0 }} 
                    />
                  </label>
                </div>

                <div className="glass" style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
                  <h4 style={{ color: 'var(--primary)', fontWeight: 'bold' }}>Footer Accent</h4>
                  <label>Background Color
                    <input 
                      type="color" 
                      name="footerColor" 
                      value={siteData.footerColor || '#0f172a'} 
                      onChange={handleColorChange} 
                      style={{ height: '50px', cursor: 'pointer', padding: 0 }} 
                    />
                  </label>
                  <label>Text & Titles Color
                    <input 
                      type="color" 
                      name="footerTextColor" 
                      value={siteData.footerTextColor || '#ffffff'} 
                      onChange={handleColorChange} 
                      style={{ height: '50px', cursor: 'pointer', padding: 0 }} 
                    />
                  </label>
                </div>

              </div>

              {/* YouTube Corporate Video ID Settings */}
              <div className="glass" style={{ padding: '2rem', marginTop: '2rem', display: 'flex', flexDirection: 'column', gap: '1.2rem' }}>
                <h4 style={{ color: 'var(--primary)', fontWeight: 'bold', margin: 0 }}>YouTube Corporate Video</h4>
                <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem', margin: 0 }}>
                  Paste the full YouTube Video URL (e.g. `https://www.youtube.com/watch?v=ysz5S6PUM-U`) or just the 11-character Video ID (`ysz5S6PUM-U`). It will automatically embed properly on the landing page.
                </p>
                <label style={{ margin: 0 }}>
                  YouTube Video Link / ID
                  <input 
                    type="text" 
                    name="youtubeVideoId" 
                    value={siteData.youtubeVideoId || ''} 
                    onChange={handleProfileChange} 
                    placeholder="e.g. https://www.youtube.com/watch?v=..." 
                    style={{ color: 'var(--text-light)', border: '1px solid var(--glass-border)', marginTop: '0.5rem' }} 
                  />
                </label>
              </div>

            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '2rem', borderTop: '1px solid var(--glass-border)', paddingTop: '1.5rem' }}>
              <button className="btn" onClick={saveBranding} disabled={savingBranding} style={{ minWidth: '180px' }}>
                {savingBranding ? 'Saving...' : '💾 Save Branding Colors'}
              </button>
            </div>
          </div>
        )}

        {/* Social Links Setup */}
        {activeTab === 'Socials' && (
          <div className="admin-section">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem', borderBottom: '1px solid var(--glass-border)', paddingBottom: '1.2rem' }}>
              <h3 style={{ margin: 0, border: 'none', padding: 0 }}>Social Media Links</h3>
              <button
                className="btn"
                onClick={saveSocials}
                disabled={savingSocials}
                style={{ minWidth: '180px' }}
              >
                {savingSocials ? '⏳ Saving...' : socialSaved ? '✅ Saved!' : '💾 Save Social Links'}
              </button>
            </div>
            <p style={{ color: 'var(--text-muted)', marginBottom: '2rem' }}>
              These links populate the social media icons on your footer. Ensure you use complete URL syntax (including https://).
            </p>
            <div className="admin-form" style={{ padding: 0 }}>
              <label>🌐 Facebook URL
                <input name="facebook" value={siteData.socialLinks?.facebook || ''} onChange={handleSocialChange} placeholder="https://www.facebook.com/profile.php?id=61556130077286" style={{ color: 'var(--text-light)', border: '1px solid var(--glass-border)' }} />
              </label>
              <label>🐦 Twitter / X URL
                <input name="twitter" value={siteData.socialLinks?.twitter || ''} onChange={handleSocialChange} placeholder="https://x.com/emyrisbio" style={{ color: 'var(--text-light)', border: '1px solid var(--glass-border)' }} />
              </label>
              <label>📸 Instagram URL
                <input name="instagram" value={siteData.socialLinks?.instagram || ''} onChange={handleSocialChange} placeholder="https://instagram.com/emyrisbio" style={{ color: 'var(--text-light)', border: '1px solid var(--glass-border)' }} />
              </label>
              <label>💼 LinkedIn URL
                <input name="linkedin" value={siteData.socialLinks?.linkedin || ''} onChange={handleSocialChange} placeholder="https://linkedin.com/company/emyrisbio" style={{ color: 'var(--text-light)', border: '1px solid var(--glass-border)' }} />
              </label>
              <label>▶️ YouTube Channel URL
                <input name="youtube" value={siteData.socialLinks?.youtube || ''} onChange={handleSocialChange} placeholder="https://youtube.com/@emyrisbio" style={{ color: 'var(--text-light)', border: '1px solid var(--glass-border)' }} />
              </label>
              <label>💬 WhatsApp Number (with country code)
                <input name="whatsapp" value={siteData.socialLinks?.whatsapp || ''} onChange={handleSocialChange} placeholder="919993163300" style={{ color: 'var(--text-light)', border: '1px solid var(--glass-border)' }} />
              </label>
            </div>

            {/* Preview strip */}
            <div style={{ marginTop: '2rem', padding: '1.2rem 1.5rem', background: 'rgba(82, 203, 203,0.04)', borderRadius: '12px', border: '1px dashed var(--glass-border)' }}>
              <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginBottom: '0.8rem', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Link Preview</p>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem' }}>
                {siteData.socialLinks?.facebook && (
                  <a href={siteData.socialLinks.facebook} target="_blank" rel="noopener noreferrer" style={{ padding: '0.4rem 1rem', background: '#1877f2', color: '#fff', borderRadius: '50px', fontSize: '0.82rem', textDecoration: 'none', fontWeight: '700' }}>🌐 Facebook</a>
                )}
                {siteData.socialLinks?.twitter && (
                  <a href={siteData.socialLinks.twitter} target="_blank" rel="noopener noreferrer" style={{ padding: '0.4rem 1rem', background: '#000000', color: '#fff', borderRadius: '50px', fontSize: '0.82rem', textDecoration: 'none', fontWeight: '700' }}>🐦 X / Twitter</a>
                )}
                {siteData.socialLinks?.instagram && (
                  <a href={siteData.socialLinks.instagram} target="_blank" rel="noopener noreferrer" style={{ padding: '0.4rem 1rem', background: 'linear-gradient(135deg,#f09433,#e6683c,#dc2743,#cc2366,#bc1888)', color: '#fff', borderRadius: '50px', fontSize: '0.82rem', textDecoration: 'none', fontWeight: '700' }}>📸 Instagram</a>
                )}
                {siteData.socialLinks?.linkedin && (
                  <a href={siteData.socialLinks.linkedin} target="_blank" rel="noopener noreferrer" style={{ padding: '0.4rem 1rem', background: '#0077b5', color: '#fff', borderRadius: '50px', fontSize: '0.82rem', textDecoration: 'none', fontWeight: '700' }}>💼 LinkedIn</a>
                )}
                {siteData.socialLinks?.youtube && (
                  <a href={siteData.socialLinks.youtube} target="_blank" rel="noopener noreferrer" style={{ padding: '0.4rem 1rem', background: '#ff0000', color: '#fff', borderRadius: '50px', fontSize: '0.82rem', textDecoration: 'none', fontWeight: '700' }}>▶️ YouTube</a>
                )}
                {siteData.socialLinks?.whatsapp && (
                  <a href={`https://wa.me/${siteData.socialLinks.whatsapp}`} target="_blank" rel="noopener noreferrer" style={{ padding: '0.4rem 1rem', background: '#25d366', color: '#fff', borderRadius: '50px', fontSize: '0.82rem', textDecoration: 'none', fontWeight: '700' }}>💬 WhatsApp</a>
                )}
                {!Object.values(siteData.socialLinks || {}).some(Boolean) && (
                  <span style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>No links added yet — fill in the fields above.</span>
                )}
              </div>
            </div>

            {/* Bottom save button */}
            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '2rem', paddingTop: '1.5rem', borderTop: '1px solid var(--glass-border)' }}>
              <button
                className="btn"
                onClick={saveSocials}
                disabled={savingSocials}
                style={{ minWidth: '200px', padding: '14px 28px', fontSize: '1rem' }}
              >
                {savingSocials ? '⏳ Saving...' : socialSaved ? '✅ Social Links Saved!' : '💾 Save Social Links'}
              </button>
            </div>
          </div>
        )}

        {/* Home Slider Control */}
        {activeTab === 'Slides' && (
          <div className="admin-section">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2rem', borderBottom: '1px solid var(--glass-border)', paddingBottom: '1.2rem' }}>
              <h3 style={{ margin: 0, border: 'none', padding: 0 }}>Homepage Slider Management</h3>
              <button 
                className="btn" 
                onClick={saveSlides} 
                disabled={savingSlides}
                style={{ minWidth: '180px' }}
              >
                {savingSlides ? 'Saving Changes...' : '💾 Save Slide Configuration'}
              </button>
            </div>
            
            <div className="admin-form" style={{ padding: 0, gap: '2.5rem', display: 'flex', flexDirection: 'column' }}>
              {editedSlides?.map((slide, idx) => (
                <div key={idx} className="glass" style={{ padding: '2rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                  <h4 style={{ color: 'var(--primary)', fontWeight: 'bold', borderBottom: '1px solid var(--glass-border)', paddingBottom: '0.5rem', fontSize: '1.2rem' }}>
                    Slide #{idx + 1}: {slide.title || 'Untitled Slide'}
                  </h4>
                  
                  <div style={{ display: 'flex', gap: '2rem', alignItems: 'flex-start', flexWrap: 'wrap', marginBottom: '0.5rem' }}>
                    <img 
                      src={slide.image || 'https://via.placeholder.com/150'} 
                      alt={`Slide ${idx + 1}`} 
                      style={{ width: '150px', height: '100px', objectFit: 'cover', borderRadius: '8px', border: '1px solid var(--glass-border)' }} 
                    />
                    <label style={{ flex: 1, margin: 0 }}>
                      Change Slide Photo (Local Storage)
                      <input type="file" accept="image/*" onChange={(e) => handleSlideImageUpload(e, idx)} disabled={uploadingSlideIdx !== null} />
                      {uploadingSlideIdx === idx && <span style={{ color: 'var(--primary)', fontSize: '0.85rem' }}>Uploading image to local disk...</span>}
                    </label>
                  </div>
                  
                  <label>Image URL
                    <input value={slide.image || ''} onChange={(e) => handleSlideChange(idx, 'image', e.target.value)} style={{ color: 'var(--text-light)', border: '1px solid var(--glass-border)' }} />
                  </label>
                  <label>Title Text
                    <input value={slide.title || ''} onChange={(e) => handleSlideChange(idx, 'title', e.target.value)} style={{ color: 'var(--text-light)', border: '1px solid var(--glass-border)' }} />
                  </label>
                  <label>Subtitle / Tenet Text
                    <textarea rows="3" value={slide.subtitle || ''} onChange={(e) => handleSlideChange(idx, 'subtitle', e.target.value)} style={{ color: 'var(--text-light)', border: '1px solid var(--glass-border)' }} />
                  </label>

                  {/* Modern WYSIWYG Editor for details */}
                  <div style={{ marginTop: '1.2rem' }}>
                    <strong style={{ color: 'var(--primary)', fontSize: '0.95rem', display: 'block', marginBottom: '0.5rem' }}>
                      Details Page Content (Visual Rich Text Editor)
                    </strong>
                    <WYSIWYGEditor 
                      value={slide.details || ''} 
                      onChange={(val) => handleSlideChange(idx, 'details', val)}
                      idx={idx}
                      onImageUpload={handleEditorImageUpload}
                    />

                    {/* Live Preview Box */}
                    <div style={{ marginTop: '1.5rem', background: 'rgba(82, 203, 203, 0.02)', padding: '1.5rem', borderRadius: '8px', border: '1px dashed var(--glass-border)' }}>
                      <strong style={{ fontSize: '0.8rem', color: 'var(--text-muted)', display: 'block', marginBottom: '0.8rem' }}>LIVE PREVIEW (Styled & Justified)</strong>
                      <div className="glass" style={{ padding: '1.5rem', background: 'white', border: '1px solid rgba(82, 203, 203, 0.1)', minHeight: '80px', borderRadius: '8px' }}>
                        {renderPreview(slide.details)}
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '2rem', borderTop: '1px solid var(--glass-border)', paddingTop: '1.5rem' }}>
              <button 
                className="btn" 
                onClick={saveSlides} 
                disabled={savingSlides}
                style={{ minWidth: '180px' }}
              >
                {savingSlides ? 'Saving Changes...' : '💾 Save Slide Configuration'}
              </button>
            </div>
          </div>
        )}

        {/* Discover Page Content */}
        {activeTab === 'Discover' && (
          <div className="admin-section">
            <h3>Discover Page Control</h3>
            <div className="admin-form" style={{ padding: 0 }}>
              <label>Discover Section Header Title
                <input 
                  value={siteData.discover.title} 
                  onChange={(e) => updateSiteData({ discover: { ...siteData.discover, title: e.target.value } })} 
                  style={{ color: 'var(--text-light)', border: '1px solid var(--glass-border)' }}
                />
              </label>
              {siteData.discover.paragraphs.map((p, idx) => (
                <label key={idx}>About Us Paragraph {idx + 1}
                  <textarea rows="4" value={p} onChange={(e) => handleDiscoverText(idx, e.target.value)} style={{ color: 'var(--text-light)', border: '1px solid var(--glass-border)' }} />
                </label>
              ))}
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '2rem', borderTop: '1px solid var(--glass-border)', paddingTop: '1.5rem' }}>
              <button className="btn" onClick={saveDiscover} disabled={savingDiscover} style={{ minWidth: '180px' }}>
                {savingDiscover ? 'Saving...' : '💾 Save Discover Content'}
              </button>
            </div>
          </div>
        )}

        {/* Offerings Control */}
        {activeTab === 'Offerings' && (
          <div className="admin-section">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2rem', borderBottom: '1px solid var(--glass-border)', paddingBottom: '1.2rem' }}>
              <h3 style={{ margin: 0, border: 'none', padding: 0 }}>Offerings Page Control</h3>
              <div style={{ display: 'flex', gap: '1rem' }}>
                <button type="button" className="btn-outline" onClick={addOffering}>➕ Add Offering</button>
                <button type="button" className="btn" onClick={saveOfferings} disabled={savingOfferings}>
                  {savingOfferings ? 'Saving...' : '💾 Save Offerings'}
                </button>
              </div>
            </div>
            
            <div className="admin-form" style={{ padding: 0, display: 'flex', flexDirection: 'column', gap: '2rem' }}>
              {(siteData.offerings || []).map((off, idx) => (
                <div key={idx} className="glass" style={{ padding: '2rem', display: 'flex', flexDirection: 'column', gap: '1rem', position: 'relative' }}>
                  <button 
                    type="button" 
                    onClick={() => deleteOffering(idx)} 
                    style={{ position: 'absolute', right: '2rem', top: '2rem', background: 'rgba(239, 68, 68, 0.1)', color: '#ef4444', border: '1px solid rgba(239,68,68,0.2)', padding: '5px 12px', borderRadius: '8px', cursor: 'pointer', fontWeight: 'bold' }}
                  >
                    🗑️ Delete Offering
                  </button>
                  <h4 style={{ color: 'var(--primary)', fontWeight: 'bold', borderBottom: '1px solid var(--glass-border)', paddingBottom: '0.5rem', width: '70%', fontSize: '1.15rem' }}>
                    Offering #{idx + 1}: {off.title || 'New Offering'}
                  </h4>
                  
                  <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap', marginTop: '0.5rem' }}>
                    <label style={{ flex: 1, minWidth: '200px' }}>Title
                      <input value={off.title || ''} onChange={(e) => handleOfferingChange(idx, 'title', e.target.value)} style={{ color: 'var(--text-light)', border: '1px solid var(--glass-border)' }} />
                    </label>
                    <label style={{ flex: 1, minWidth: '200px' }}>Slug (URL path)
                      <input value={off.slug || ''} onChange={(e) => handleOfferingChange(idx, 'slug', e.target.value)} style={{ color: 'var(--text-light)', border: '1px solid var(--glass-border)' }} />
                    </label>
                    <label style={{ flex: 0.5, minWidth: '100px' }}>Icon (Emoji)
                      <input value={off.icon || '🌟'} onChange={(e) => handleOfferingChange(idx, 'icon', e.target.value)} style={{ color: 'var(--text-light)', border: '1px solid var(--glass-border)' }} />
                    </label>
                    <label style={{ flex: 0.5, minWidth: '100px' }}>Theme Color
                      <input type="color" value={off.accentColor || '#3b82f6'} onChange={(e) => handleOfferingChange(idx, 'accentColor', e.target.value)} style={{ height: '42px', padding: '0', width: '100%', cursor: 'pointer' }} />
                    </label>
                  </div>
                  
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                    <label>Banner Image URL (or upload below)
                      <input value={off.image || ''} onChange={(e) => handleOfferingChange(idx, 'image', e.target.value)} style={{ color: 'var(--text-light)', border: '1px solid var(--glass-border)' }} />
                    </label>
                    <label style={{ display: 'block', fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                      Upload Banner Image (Local Storage)
                      <input type="file" accept="image/*" onChange={(e) => handleOfferingImageUpload(e, idx)} disabled={uploadingOfferingIdx !== null} style={{ marginTop: '0.25rem' }} />
                    </label>
                    {uploadingOfferingIdx === idx && <span style={{ color: 'var(--primary)', fontSize: '0.85rem' }}>Uploading banner to local disk...</span>}
                  </div>
                  
                  <label>Tagline (Short Summary)
                    <input value={off.tagline || ''} onChange={(e) => handleOfferingChange(idx, 'tagline', e.target.value)} style={{ color: 'var(--text-light)', border: '1px solid var(--glass-border)' }} />
                  </label>

                  <label>Main Content Paragraphs (one paragraph per line)
                    <textarea rows="5" value={(off.desc || []).join('\n')} onChange={(e) => handleOfferingChange(idx, 'desc', e.target.value.split('\n'))} placeholder="Enter paragraphs, separated by newlines..." style={{ color: 'var(--text-light)', border: '1px solid var(--glass-border)' }} />
                  </label>

                  {/* PRODUCTS MANAGER SECTION */}
                  <div style={{ marginTop: '1.5rem', background: 'rgba(82, 203, 203, 0.03)', padding: '1.5rem', borderRadius: '12px', border: '1px dashed var(--glass-border)' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                      <h5 style={{ color: 'var(--primary)', margin: 0, fontSize: '1.05rem', fontWeight: '800' }}>Manage Products ({off.products ? off.products.length : 0})</h5>
                      <button type="button" className="btn-outline" onClick={() => addProductToOffering(idx)} style={{ padding: '6px 12px', fontSize: '0.85rem' }}>
                        ➕ Add Product
                      </button>
                    </div>
                    
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', maxHeight: '400px', overflowY: 'auto', paddingRight: '0.5rem' }}>
                      {(off.products || []).map((prod, pIdx) => (
                        <div key={pIdx} style={{ display: 'flex', gap: '0.75rem', alignItems: 'center', background: '#ffffff', padding: '10px', borderRadius: '8px', border: '1px solid var(--glass-border)' }}>
                          <input 
                            type="text" 
                            placeholder="Therapy / Category" 
                            value={prod.therapy || ''} 
                            onChange={(e) => handleProductChange(idx, pIdx, 'therapy', e.target.value)}
                            style={{ flex: 1, padding: '8px', borderRadius: '6px', border: '1px solid #e2e8f0', fontSize: '0.85rem' }}
                          />
                          <input 
                            type="text" 
                            placeholder="Generic Name" 
                            value={prod.genericName || ''} 
                            onChange={(e) => handleProductChange(idx, pIdx, 'genericName', e.target.value)}
                            style={{ flex: 1.5, padding: '8px', borderRadius: '6px', border: '1px solid #e2e8f0', fontSize: '0.85rem' }}
                          />
                          <input 
                            type="text" 
                            placeholder="Our Molecule Name" 
                            value={prod.moleculeName || ''} 
                            onChange={(e) => handleProductChange(idx, pIdx, 'moleculeName', e.target.value)}
                            style={{ flex: 1, padding: '8px', borderRadius: '6px', border: '1px solid #e2e8f0', fontSize: '0.85rem' }}
                          />
                          <button 
                            type="button"
                            onClick={() => deleteProductFromOffering(idx, pIdx)}
                            title="Remove Product"
                            style={{ background: 'transparent', color: '#ef4444', border: 'none', cursor: 'pointer', fontSize: '1.2rem', padding: '0 5px' }}
                          >
                            ×
                          </button>
                        </div>
                      ))}
                      {(!off.products || off.products.length === 0) && (
                        <span style={{ color: 'var(--text-muted)', fontSize: '0.9rem', fontStyle: 'italic' }}>No products added yet. Click "Add Product" to begin.</span>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '2rem', borderTop: '1px solid var(--glass-border)', paddingTop: '1.5rem' }}>
              <button className="btn" onClick={saveOfferings} disabled={savingOfferings} style={{ minWidth: '180px', padding: '14px 28px', fontSize: '1rem' }}>
                {savingOfferings ? 'Saving...' : '💾 Save Offerings'}
              </button>
            </div>
          </div>
        )}

        {/* Services Control */}
        {activeTab === 'Services' && (
          <div className="admin-section">
            <h3>Services Page Control</h3>
            <div className="admin-form" style={{ padding: 0 }}>
              {siteData.services.map((srv, idx) => (
                <div key={idx} className="glass" style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1rem', marginBottom: '1rem' }}>
                  <h4 style={{ color: 'var(--primary)' }}>Service Pillar #{idx + 1}</h4>
                  <label>Title <input value={srv.title} onChange={(e) => handleServiceChange(idx, 'title', e.target.value)} style={{ color: 'var(--text-light)', border: '1px solid var(--glass-border)' }} /></label>
                  <label>Description <textarea rows="3" value={srv.desc} onChange={(e) => handleServiceChange(idx, 'desc', e.target.value)} style={{ color: 'var(--text-light)', border: '1px solid var(--glass-border)' }} /></label>
                </div>
              ))}
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '2rem', borderTop: '1px solid var(--glass-border)', paddingTop: '1.5rem' }}>
              <button className="btn" onClick={saveServices} disabled={savingServices} style={{ minWidth: '180px' }}>
                {savingServices ? 'Saving...' : '💾 Save Services'}
              </button>
            </div>
          </div>
        )}
        {/* Testimonials Control */}
        {activeTab === 'Testimonials' && (
          <div className="admin-section">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2rem', borderBottom: '1px solid var(--glass-border)', paddingBottom: '1.2rem' }}>
              <h3 style={{ margin: 0, border: 'none', padding: 0 }}>Client & Partner Testimonials</h3>
              <button type="button" className="btn" onClick={addTestimonial}>➕ Add Testimonial</button>
            </div>
            <div className="admin-form" style={{ padding: 0, display: 'flex', flexDirection: 'column', gap: '2rem' }}>
              {(siteData.testimonials || []).map((t, idx) => (
                <div key={idx} className="glass" style={{ padding: '2rem', display: 'flex', flexDirection: 'column', gap: '1rem', position: 'relative' }}>
                  <button 
                    type="button" 
                    onClick={() => deleteTestimonial(idx)} 
                    style={{ position: 'absolute', right: '2rem', top: '2rem', background: 'rgba(239, 68, 68, 0.1)', color: '#ef4444', border: '1px solid rgba(239,68,68,0.2)', padding: '5px 12px', borderRadius: '8px', cursor: 'pointer', fontWeight: 'bold' }}
                  >
                    🗑️ Delete Testimonial
                  </button>
                  <h4 style={{ color: 'var(--primary)', fontWeight: 'bold', borderBottom: '1px solid var(--glass-border)', paddingBottom: '0.5rem', width: '70%', fontSize: '1.15rem' }}>
                    Testimonial #{idx + 1}: {t.name || 'New Testimonial'}
                  </h4>
                  <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap', marginTop: '1rem' }}>
                    <label style={{ flex: 1, minWidth: '250px' }}>Name
                      <input value={t.name || ''} onChange={(e) => handleTestimonialChange(idx, 'name', e.target.value)} placeholder="e.g. Rishita Dash" style={{ color: 'var(--text-light)', border: '1px solid var(--glass-border)' }} />
                    </label>
                    <label style={{ flex: 1, minWidth: '250px' }}>Role / Designation
                      <input value={t.role || ''} onChange={(e) => handleTestimonialChange(idx, 'role', e.target.value)} placeholder="e.g. Representative" style={{ color: 'var(--text-light)', border: '1px solid var(--glass-border)' }} />
                    </label>
                    <label style={{ flex: 1, minWidth: '250px' }}>Company / Organization
                      <input value={t.company || ''} onChange={(e) => handleTestimonialChange(idx, 'company', e.target.value)} placeholder="e.g. Business Partner Organization" style={{ color: 'var(--text-light)', border: '1px solid var(--glass-border)' }} />
                    </label>
                  </div>
                  <label style={{ margin: 0 }}>Quote
                    <textarea rows="4" value={t.quote || ''} onChange={(e) => handleTestimonialChange(idx, 'quote', e.target.value)} placeholder="Enter quote details..." style={{ color: 'var(--text-light)', border: '1px solid var(--glass-border)' }} />
                  </label>
                </div>
              ))}
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '2rem', borderTop: '1px solid var(--glass-border)', paddingTop: '1.5rem' }}>
              <button className="btn" onClick={saveTestimonials} disabled={savingTestimonials} style={{ minWidth: '180px' }}>
                {savingTestimonials ? 'Saving...' : '💾 Save Testimonials'}
              </button>
            </div>
          </div>
        )}

        {/* Logistics Partners Control */}
        {activeTab === 'Logistics' && (
          <div className="admin-section">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2rem', borderBottom: '1px solid var(--glass-border)', paddingBottom: '1.2rem' }}>
              <h3 style={{ margin: 0, border: 'none', padding: 0 }}>Logistic Partners Management</h3>
              <button type="button" className="btn" onClick={addPartner}>➕ Add Partner</button>
            </div>
            <div className="admin-form" style={{ padding: 0, display: 'flex', flexDirection: 'column', gap: '2rem' }}>
              {(siteData.logisticPartners || []).map((partner, idx) => (
                <div key={idx} className="glass" style={{ padding: '2rem', display: 'flex', flexDirection: 'column', gap: '1rem', position: 'relative' }}>
                  <button 
                    type="button" 
                    onClick={() => deletePartner(idx)} 
                    style={{ position: 'absolute', right: '2rem', top: '2rem', background: 'rgba(239, 68, 68, 0.1)', color: '#ef4444', border: '1px solid rgba(239,68,68,0.2)', padding: '5px 12px', borderRadius: '8px', cursor: 'pointer', fontWeight: 'bold' }}
                  >
                    🗑️ Delete Partner
                  </button>
                  <h4 style={{ color: 'var(--primary)', fontWeight: 'bold', borderBottom: '1px solid var(--glass-border)', paddingBottom: '0.5rem', width: '70%', fontSize: '1.15rem' }}>
                    Logistic Partner #{idx + 1}: {partner.name || 'New Partner'}
                  </h4>
                  <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap', marginTop: '1rem' }}>
                    <label style={{ flex: 1, minWidth: '250px' }}>Partner Name
                      <input value={partner.name || ''} onChange={(e) => handlePartnerChange(idx, 'name', e.target.value)} placeholder="e.g. DHL SmartSensor Logistics" style={{ color: 'var(--text-light)', border: '1px solid var(--glass-border)' }} />
                    </label>
                    <label style={{ flex: 1, minWidth: '250px' }}>Operational Scope
                      <input value={partner.scope || ''} onChange={(e) => handlePartnerChange(idx, 'scope', e.target.value)} placeholder="e.g. Cold Chain Critical Logistics" style={{ color: 'var(--text-light)', border: '1px solid var(--glass-border)' }} />
                    </label>
                    <label style={{ flex: 0.5, minWidth: '100px' }}>Icon (Emoji)
                      <input value={partner.icon || '📦'} onChange={(e) => handlePartnerChange(idx, 'icon', e.target.value)} placeholder="e.g. 📦" style={{ color: 'var(--text-light)', border: '1px solid var(--glass-border)' }} />
                    </label>
                  </div>
                </div>
              ))}
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '2rem', borderTop: '1px solid var(--glass-border)', paddingTop: '1.5rem' }}>
              <button className="btn" onClick={savePartners} disabled={savingPartners} style={{ minWidth: '180px' }}>
                {savingPartners ? 'Saving...' : '💾 Save Logistic Partners'}
              </button>
            </div>
          </div>
        )}

        {/* Presence Markets Control */}
        {activeTab === 'Markets' && (
          <div className="admin-section">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2rem', borderBottom: '1px solid var(--glass-border)', paddingBottom: '1.2rem' }}>
              <h3 style={{ margin: 0, border: 'none', padding: 0 }}>Presence Map Locations</h3>
              <div style={{ display: 'flex', gap: '1rem' }}>
                <button type="button" className="btn-outline" onClick={() => setShowMarketsList(!showMarketsList)}>
                  {showMarketsList ? '🙈 Hide Markets' : '👁️ Show All Markets'}
                </button>
                <button type="button" className="btn-outline" onClick={addMarket}>➕ Add Market</button>
                <button type="button" className="btn" onClick={saveMarketsAdmin} disabled={savingMarkets}>
                  {savingMarkets ? 'Saving Changes...' : '💾 Save Markets'}
                </button>
              </div>
            </div>
            <p style={{ color: 'var(--text-muted)', marginBottom: '2rem' }}>Add exact GPS coordinates for your markets. These will automatically render as custom 3D fluttering flags on the interactive Business Presence Map.</p>
            <div className="admin-form" style={{ padding: 0, display: 'flex', flexDirection: 'column', gap: '2rem' }}>
              {editedMarkets?.map((m, idx) => {
                if (!showMarketsList && !m.isNew) return null;
                return (
                <div key={idx} className="glass" style={{ padding: '2rem', display: 'flex', flexDirection: 'column', gap: '1rem', position: 'relative' }}>
                  <button 
                    type="button" 
                    onClick={() => deleteMarket(idx)} 
                    style={{ position: 'absolute', right: '2rem', top: '2rem', background: 'rgba(239, 68, 68, 0.1)', color: '#ef4444', border: '1px solid rgba(239,68,68,0.2)', padding: '5px 12px', borderRadius: '8px', cursor: 'pointer', fontWeight: 'bold' }}
                  >
                    🗑️ Delete Market
                  </button>
                  <h4 style={{ color: 'var(--primary)', fontWeight: 'bold', borderBottom: '1px solid var(--glass-border)', paddingBottom: '0.5rem', width: '70%', fontSize: '1.15rem' }}>
                    Market #{idx + 1}: {m.name || 'New Market'}
                  </h4>
                  <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap', marginTop: '1rem' }}>
                    <label style={{ flex: 1, minWidth: '200px' }}>City / Market Name
                      <input value={m.name || ''} onChange={(e) => handleMarketChange(idx, 'name', e.target.value)} placeholder="e.g. Mumbai" style={{ color: 'var(--text-light)', border: '1px solid var(--glass-border)', padding: '12px', width: '100%', borderRadius: '8px', marginTop: '0.5rem' }} />
                    </label>
                    <label style={{ flex: 1, minWidth: '200px' }}>State
                      <select value={m.state || ''} onChange={(e) => handleMarketChange(idx, 'state', e.target.value)} style={{ color: 'var(--text-light)', border: '1px solid var(--glass-border)', padding: '12px', width: '100%', borderRadius: '8px', marginTop: '0.5rem', backgroundColor: 'rgba(0,0,0,0.2)' }}>
                        <option value="" style={{ color: '#000' }}>Select State (Optional)</option>
                        <option value="Andhra Pradesh" style={{ color: '#000' }}>Andhra Pradesh</option>
                        <option value="Arunachal Pradesh" style={{ color: '#000' }}>Arunachal Pradesh</option>
                        <option value="Assam" style={{ color: '#000' }}>Assam</option>
                        <option value="Bihar" style={{ color: '#000' }}>Bihar</option>
                        <option value="Chhattisgarh" style={{ color: '#000' }}>Chhattisgarh</option>
                        <option value="Goa" style={{ color: '#000' }}>Goa</option>
                        <option value="Gujarat" style={{ color: '#000' }}>Gujarat</option>
                        <option value="Haryana" style={{ color: '#000' }}>Haryana</option>
                        <option value="Himachal Pradesh" style={{ color: '#000' }}>Himachal Pradesh</option>
                        <option value="Jharkhand" style={{ color: '#000' }}>Jharkhand</option>
                        <option value="Karnataka" style={{ color: '#000' }}>Karnataka</option>
                        <option value="Kerala" style={{ color: '#000' }}>Kerala</option>
                        <option value="Madhya Pradesh" style={{ color: '#000' }}>Madhya Pradesh</option>
                        <option value="Maharashtra" style={{ color: '#000' }}>Maharashtra</option>
                        <option value="Manipur" style={{ color: '#000' }}>Manipur</option>
                        <option value="Meghalaya" style={{ color: '#000' }}>Meghalaya</option>
                        <option value="Mizoram" style={{ color: '#000' }}>Mizoram</option>
                        <option value="Nagaland" style={{ color: '#000' }}>Nagaland</option>
                        <option value="Odisha" style={{ color: '#000' }}>Odisha</option>
                        <option value="Punjab" style={{ color: '#000' }}>Punjab</option>
                        <option value="Rajasthan" style={{ color: '#000' }}>Rajasthan</option>
                        <option value="Sikkim" style={{ color: '#000' }}>Sikkim</option>
                        <option value="Tamil Nadu" style={{ color: '#000' }}>Tamil Nadu</option>
                        <option value="Telangana" style={{ color: '#000' }}>Telangana</option>
                        <option value="Tripura" style={{ color: '#000' }}>Tripura</option>
                        <option value="Uttar Pradesh" style={{ color: '#000' }}>Uttar Pradesh</option>
                        <option value="Uttarakhand" style={{ color: '#000' }}>Uttarakhand</option>
                        <option value="West Bengal" style={{ color: '#000' }}>West Bengal</option>
                        <option value="Andaman and Nicobar Islands" style={{ color: '#000' }}>Andaman and Nicobar Islands</option>
                        <option value="Chandigarh" style={{ color: '#000' }}>Chandigarh</option>
                        <option value="Dadra and Nagar Haveli and Daman and Diu" style={{ color: '#000' }}>Dadra and Nagar Haveli</option>
                        <option value="Delhi" style={{ color: '#000' }}>Delhi</option>
                        <option value="Jammu and Kashmir" style={{ color: '#000' }}>Jammu and Kashmir</option>
                        <option value="Ladakh" style={{ color: '#000' }}>Ladakh</option>
                        <option value="Lakshadweep" style={{ color: '#000' }}>Lakshadweep</option>
                        <option value="Puducherry" style={{ color: '#000' }}>Puducherry</option>
                      </select>
                    </label>
                    <label style={{ flex: 1, minWidth: '200px' }}>Status
                      <select value={m.status || 'Active'} onChange={(e) => handleMarketChange(idx, 'status', e.target.value)} style={{ color: 'var(--text-light)', border: '1px solid var(--glass-border)', padding: '12px', width: '100%', borderRadius: '8px', marginTop: '0.5rem' }}>
                        <option value="Active">Active (Show Flag)</option>
                        <option value="Upcoming">Upcoming (Hide Flag)</option>
                      </select>
                    </label>
                  </div>
                  
                  <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap', marginTop: '0.5rem', alignItems: 'flex-end' }}>
                    <label style={{ flex: 1, minWidth: '200px' }}>Latitude (Y-axis)
                      <input value={m.lat || ''} onChange={(e) => handleMarketChange(idx, 'lat', e.target.value)} placeholder="e.g. 19.0760" style={{ color: 'var(--text-light)', border: '1px solid var(--glass-border)' }} />
                    </label>
                    <label style={{ flex: 1, minWidth: '200px' }}>Longitude (X-axis)
                      <input value={m.lng || ''} onChange={(e) => handleMarketChange(idx, 'lng', e.target.value)} placeholder="e.g. 72.8777" style={{ color: 'var(--text-light)', border: '1px solid var(--glass-border)' }} />
                    </label>
                    <button type="button" className="btn-outline" onClick={() => fetchCoordinatesForMarket(idx)} style={{ padding: '12px 20px', borderRadius: '8px', flexShrink: 0, height: '48px', marginTop: '0.5rem' }}>
                      📍 Auto-Fetch
                    </button>
                  </div>
                  <div style={{ marginTop: '0.5rem' }}>
                    <label style={{ width: '100%', display: 'block' }}>Operational Scope
                      <textarea value={m.scope || ''} onChange={(e) => handleMarketChange(idx, 'scope', e.target.value)} placeholder="e.g. Administrative, Global R&D, and Southern Distribution Hub" style={{ color: 'var(--text-light)', border: '1px solid var(--glass-border)', width: '100%', marginTop: '0.5rem', minHeight: '60px', padding: '12px', borderRadius: '8px' }} />
                    </label>
                  </div>
                  <div style={{ marginTop: '0.5rem' }}>
                    <label style={{ width: '100%', display: 'block' }}>Regional Address
                      <input value={m.address || ''} onChange={(e) => handleMarketChange(idx, 'address', e.target.value)} placeholder="e.g. Plot No. 12, Secunderabad, Telangana, India" style={{ color: 'var(--text-light)', border: '1px solid var(--glass-border)', width: '100%', marginTop: '0.5rem' }} />
                    </label>
                  </div>
                  <div style={{ marginTop: '0.5rem' }}>
                    <label style={{ width: '100%', display: 'block' }}>Contact Email
                      <input type="email" value={m.email || ''} onChange={(e) => handleMarketChange(idx, 'email', e.target.value)} placeholder="e.g. contact@emyrisbio.com" style={{ color: 'var(--text-light)', border: '1px solid var(--glass-border)', width: '100%', marginTop: '0.5rem' }} />
                    </label>
                  </div>
                </div>
                );
              })}
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '2rem', borderTop: '1px solid var(--glass-border)', paddingTop: '1.5rem' }}>
              <button type="button" className="btn" onClick={saveMarketsAdmin} disabled={savingMarkets} style={{ minWidth: '180px' }}>
                {savingMarkets ? 'Saving Changes...' : '💾 Save Markets'}
              </button>
            </div>
          </div>
        )}

        {/* Our Advisors Control */}
        {activeTab === 'Advisors' && (
          <div className="admin-section">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2rem', borderBottom: '1px solid var(--glass-border)', paddingBottom: '1.2rem' }}>
              <h3 style={{ margin: 0, border: 'none', padding: 0 }}>Our Advisors Team</h3>
              <div style={{ display: 'flex', gap: '1rem' }}>
                <button type="button" className="btn-outline" onClick={addAdvisor}>➕ Add Advisor</button>
                <button type="button" className="btn" onClick={saveAdvisors} disabled={savingAdvisors}>
                  {savingAdvisors ? 'Saving Changes...' : '💾 Save Advisors'}
                </button>
              </div>
            </div>
            <div className="admin-form" style={{ padding: 0, display: 'flex', flexDirection: 'column', gap: '2rem' }}>
              {editedAdvisors?.map((adv, idx) => (
                <div key={idx} className="glass" style={{ padding: '2rem', display: 'flex', flexDirection: 'column', gap: '1rem', position: 'relative' }}>
                  <button 
                    type="button" 
                    onClick={() => deleteAdvisor(idx)} 
                    style={{ position: 'absolute', right: '2rem', top: '2rem', background: 'rgba(239, 68, 68, 0.1)', color: '#ef4444', border: '1px solid rgba(239,68,68,0.2)', padding: '5px 12px', borderRadius: '8px', cursor: 'pointer', fontWeight: 'bold' }}
                  >
                    🗑️ Delete Profile
                  </button>
                  <h4 style={{ color: 'var(--primary)', fontWeight: 'bold', borderBottom: '1px solid var(--glass-border)', paddingBottom: '0.5rem', width: '70%', fontSize: '1.15rem' }}>
                    Advisor #{idx + 1}: {adv.name || 'New Advisor'}
                  </h4>
                  
                  <div style={{ display: 'flex', gap: '2rem', alignItems: 'flex-start', flexWrap: 'wrap', marginTop: '1rem' }}>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                      <img 
                        src={adv.image || 'https://via.placeholder.com/120x130?text=No+Photo'} 
                        alt={adv.name} 
                        style={{ width: '120px', height: '130px', objectFit: 'cover', borderRadius: '12px', border: '1px solid var(--glass-border)', background: '#cbd5e1' }} 
                      />
                    </div>
                    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                      <label style={{ margin: 0 }}>
                        Upload Advisor Photo (Local Storage)
                        <input type="file" accept="image/*" onChange={(e) => handleAdvisorImageUpload(e, idx)} disabled={uploadingAdvisorIdx !== null} />
                        {uploadingAdvisorIdx === idx && <span style={{ color: 'var(--primary)', fontSize: '0.85rem' }}>Uploading image to local disk...</span>}
                      </label>
                      <label style={{ margin: 0 }}>Photo URL
                        <input value={adv.image || ''} onChange={(e) => handleAdvisorChange(idx, 'image', e.target.value)} style={{ color: 'var(--text-light)', border: '1px solid var(--glass-border)' }} />
                      </label>
                    </div>
                  </div>

                  <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap' }}>
                    <label style={{ flex: 1, minWidth: '250px' }}>Advisor Name
                      <input value={adv.name || ''} onChange={(e) => handleAdvisorChange(idx, 'name', e.target.value)} placeholder="e.g. Shabbirhusen Akhai" style={{ color: 'var(--text-light)', border: '1px solid var(--glass-border)' }} />
                    </label>
                    <label style={{ flex: 1, minWidth: '250px' }}>Advisor Role / Title
                      <input value={adv.role || ''} onChange={(e) => handleAdvisorChange(idx, 'role', e.target.value)} placeholder="e.g. Legal Affairs Advisor" style={{ color: 'var(--text-light)', border: '1px solid var(--glass-border)' }} />
                    </label>
                    <label style={{ flex: 0.5, minWidth: '100px' }}>Display Order
                      <input type="number" value={adv.sequence || ''} onChange={(e) => handleAdvisorChange(idx, 'sequence', e.target.value)} placeholder="e.g. 1" style={{ color: 'var(--text-light)', border: '1px solid var(--glass-border)' }} />
                    </label>
                    <label style={{ flex: 0.5, minWidth: '120px' }}>DOB (DD-MM)
                      <input type="text" value={adv.dob || ''} onChange={(e) => handleAdvisorChange(idx, 'dob', e.target.value)} placeholder="e.g. 15-08" style={{ color: 'var(--text-light)', border: '1px solid var(--glass-border)' }} />
                    </label>
                  </div>
                  <label style={{ margin: 0 }}>Biography & Narration
                    <textarea rows="4" value={adv.bio || ''} onChange={(e) => handleAdvisorChange(idx, 'bio', e.target.value)} placeholder="Enter biography details..." style={{ color: 'var(--text-light)', border: '1px solid var(--glass-border)' }} />
                  </label>
                </div>
              ))}
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '2rem', borderTop: '1px solid var(--glass-border)', paddingTop: '1.5rem' }}>
              <button type="button" className="btn" onClick={saveAdvisors} disabled={savingAdvisors} style={{ minWidth: '180px' }}>
                {savingAdvisors ? 'Saving Changes...' : '💾 Save Advisors'}
              </button>
            </div>
          </div>
        )}

        {/* Our Doctors Control */}
        {activeTab === 'Doctors' && (
          <div className="admin-section">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2rem', borderBottom: '1px solid var(--glass-border)', paddingBottom: '1.2rem' }}>
              <h3 style={{ margin: 0, border: 'none', padding: 0 }}>Our Doctors Team</h3>
              <div style={{ display: 'flex', gap: '1rem' }}>
                <button type="button" className="btn-outline" onClick={addDoctor}>➕ Add Doctor</button>
                <button type="button" className="btn" onClick={saveDoctors} disabled={savingDoctors}>
                  {savingDoctors ? 'Saving Changes...' : '💾 Save Doctors'}
                </button>
              </div>
            </div>
            <div className="admin-form" style={{ padding: 0, display: 'flex', flexDirection: 'column', gap: '2rem' }}>
              {editedDoctors?.map((doc, idx) => (
                <div key={idx} className="glass" style={{ padding: '2rem', display: 'flex', flexDirection: 'column', gap: '1rem', position: 'relative' }}>
                  <button 
                    type="button" 
                    onClick={() => deleteDoctor(idx)} 
                    style={{ position: 'absolute', right: '2rem', top: '2rem', background: 'rgba(239, 68, 68, 0.1)', color: '#ef4444', border: '1px solid rgba(239,68,68,0.2)', padding: '5px 12px', borderRadius: '8px', cursor: 'pointer', fontWeight: 'bold' }}
                  >
                    🗑️ Delete Profile
                  </button>
                  <h4 style={{ color: 'var(--primary)', fontWeight: 'bold', borderBottom: '1px solid var(--glass-border)', paddingBottom: '0.5rem', width: '70%', fontSize: '1.15rem' }}>
                    Doctor #{idx + 1}: {doc.name || 'New Doctor'}
                  </h4>
                  
                  <div style={{ display: 'flex', gap: '2rem', alignItems: 'flex-start', flexWrap: 'wrap', marginTop: '1rem' }}>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                      <img 
                        src={doc.image || 'https://via.placeholder.com/120x130?text=No+Photo'} 
                        alt={doc.name} 
                        style={{ width: '120px', height: '130px', objectFit: 'cover', borderRadius: '12px', border: '1px solid var(--glass-border)', background: '#cbd5e1' }} 
                      />
                    </div>
                    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                      <label style={{ margin: 0 }}>
                        Upload Doctor Photo (Local Storage)
                        <input type="file" accept="image/*" onChange={(e) => handleDoctorImageUpload(e, idx)} disabled={uploadingDoctorIdx !== null} />
                        {uploadingDoctorIdx === idx && <span style={{ color: 'var(--primary)', fontSize: '0.85rem' }}>Uploading image to local disk...</span>}
                      </label>
                      <label style={{ margin: 0 }}>Photo URL
                        <input value={doc.image || ''} onChange={(e) => handleDoctorChange(idx, 'image', e.target.value)} style={{ color: 'var(--text-light)', border: '1px solid var(--glass-border)' }} />
                      </label>
                    </div>
                  </div>

                  <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap' }}>
                    <label style={{ flex: 1, minWidth: '250px' }}>Doctor Name
                      <input value={doc.name || ''} onChange={(e) => handleDoctorChange(idx, 'name', e.target.value)} placeholder="e.g. Dr. Rajesh Khanna" style={{ color: 'var(--text-light)', border: '1px solid var(--glass-border)' }} />
                    </label>
                    <label style={{ flex: 1, minWidth: '250px' }}>Doctor Role / Title
                      <input value={doc.role || ''} onChange={(e) => handleDoctorChange(idx, 'role', e.target.value)} placeholder="e.g. Consultant Oncologist" style={{ color: 'var(--text-light)', border: '1px solid var(--glass-border)' }} />
                    </label>
                    <label style={{ flex: 0.5, minWidth: '100px' }}>Display Order
                      <input type="number" value={doc.sequence || ''} onChange={(e) => handleDoctorChange(idx, 'sequence', e.target.value)} placeholder="e.g. 1" style={{ color: 'var(--text-light)', border: '1px solid var(--glass-border)' }} />
                    </label>
                    <label style={{ flex: 0.5, minWidth: '120px' }}>DOB (DD-MM)
                      <input type="text" value={doc.dob || ''} onChange={(e) => handleDoctorChange(idx, 'dob', e.target.value)} placeholder="e.g. 15-08" style={{ color: 'var(--text-light)', border: '1px solid var(--glass-border)' }} />
                    </label>
                  </div>
                  <label style={{ margin: 0 }}>Biography & Narration
                    <textarea rows="4" value={doc.bio || ''} onChange={(e) => handleDoctorChange(idx, 'bio', e.target.value)} placeholder="Enter biography details..." style={{ color: 'var(--text-light)', border: '1px solid var(--glass-border)' }} />
                  </label>
                </div>
              ))}
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '2rem', borderTop: '1px solid var(--glass-border)', paddingTop: '1.5rem' }}>
              <button type="button" className="btn" onClick={saveDoctors} disabled={savingDoctors} style={{ minWidth: '180px' }}>
                {savingDoctors ? 'Saving Changes...' : '💾 Save Doctors'}
              </button>
            </div>
          </div>
        )}

        {/* Business Enhancers Control */}
        {activeTab === 'Enhancers' && (
          <div className="admin-section">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2rem', borderBottom: '1px solid var(--glass-border)', paddingBottom: '1.2rem' }}>
              <h3 style={{ margin: 0, border: 'none', padding: 0 }}>Business Enhancers Team</h3>
              <div style={{ display: 'flex', gap: '1rem' }}>
                <button type="button" className="btn-outline" onClick={addEnhancer}>➕ Add Enhancer</button>
                <button type="button" className="btn" onClick={saveEnhancers} disabled={savingEnhancers}>
                  {savingEnhancers ? 'Saving Changes...' : '💾 Save Enhancers'}
                </button>
              </div>
            </div>
            <div className="admin-form" style={{ padding: 0, display: 'flex', flexDirection: 'column', gap: '2rem' }}>
              {editedEnhancers?.map((enh, idx) => (
                <div key={idx} className="glass" style={{ padding: '2rem', display: 'flex', flexDirection: 'column', gap: '1rem', position: 'relative' }}>
                  <button 
                    type="button" 
                    onClick={() => deleteEnhancer(idx)} 
                    style={{ position: 'absolute', right: '2rem', top: '2rem', background: 'rgba(239, 68, 68, 0.1)', color: '#ef4444', border: '1px solid rgba(239,68,68,0.2)', padding: '5px 12px', borderRadius: '8px', cursor: 'pointer', fontWeight: 'bold' }}
                  >
                    🗑️ Delete Profile
                  </button>
                  <h4 style={{ color: 'var(--primary)', fontWeight: 'bold', borderBottom: '1px solid var(--glass-border)', paddingBottom: '0.5rem', width: '70%', fontSize: '1.15rem' }}>
                    Enhancer #{idx + 1}: {enh.name || 'New Enhancer'}
                  </h4>
                  
                  <div style={{ display: 'flex', gap: '2rem', alignItems: 'flex-start', flexWrap: 'wrap', marginTop: '1rem' }}>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                      <img 
                        src={enh.image || 'https://via.placeholder.com/120x130?text=No+Photo'} 
                        alt={enh.name} 
                        style={{ width: '120px', height: '130px', objectFit: 'cover', borderRadius: '12px', border: '1px solid var(--glass-border)', background: '#cbd5e1' }} 
                      />
                    </div>
                    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                      <label style={{ margin: 0 }}>
                        Upload Photo (Local Storage)
                        <input type="file" accept="image/*" onChange={(e) => handleEnhancerImageUpload(e, idx)} disabled={uploadingEnhancerIdx !== null} />
                        {uploadingEnhancerIdx === idx && <span style={{ color: 'var(--primary)', fontSize: '0.85rem' }}>Uploading image to local disk...</span>}
                      </label>
                      <label style={{ margin: 0 }}>Photo URL
                        <input value={enh.image || ''} onChange={(e) => handleEnhancerChange(idx, 'image', e.target.value)} style={{ color: 'var(--text-light)', border: '1px solid var(--glass-border)' }} />
                      </label>
                    </div>
                  </div>

                  <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap' }}>
                    <label style={{ flex: 1, minWidth: '250px' }}>Enhancer Name
                      <input value={enh.name || ''} onChange={(e) => handleEnhancerChange(idx, 'name', e.target.value)} placeholder="e.g. Silla Padhi" style={{ color: 'var(--text-light)', border: '1px solid var(--glass-border)' }} />
                    </label>
                    <label style={{ flex: 1, minWidth: '250px' }}>Role / Title
                      <input value={enh.role || ''} onChange={(e) => handleEnhancerChange(idx, 'role', e.target.value)} placeholder="e.g. Executive Director" style={{ color: 'var(--text-light)', border: '1px solid var(--glass-border)' }} />
                    </label>
                    <label style={{ flex: 0.5, minWidth: '100px' }}>Display Order
                      <input type="number" value={enh.sequence || ''} onChange={(e) => handleEnhancerChange(idx, 'sequence', e.target.value)} placeholder="e.g. 1" style={{ color: 'var(--text-light)', border: '1px solid var(--glass-border)' }} />
                    </label>
                    <label style={{ flex: 0.5, minWidth: '120px' }}>DOB (DD-MM)
                      <input type="text" value={enh.dob || ''} onChange={(e) => handleEnhancerChange(idx, 'dob', e.target.value)} placeholder="e.g. 15-08" style={{ color: 'var(--text-light)', border: '1px solid var(--glass-border)' }} />
                    </label>
                  </div>
                  <label style={{ margin: 0 }}>Biography & Narration
                    <textarea rows="4" value={enh.bio || ''} onChange={(e) => handleEnhancerChange(idx, 'bio', e.target.value)} placeholder="Enter biography details..." style={{ color: 'var(--text-light)', border: '1px solid var(--glass-border)' }} />
                  </label>
                </div>
              ))}
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '2rem', borderTop: '1px solid var(--glass-border)', paddingTop: '1.5rem' }}>
              <button type="button" className="btn" onClick={saveEnhancers} disabled={savingEnhancers} style={{ minWidth: '180px' }}>
                {savingEnhancers ? 'Saving Changes...' : '💾 Save Enhancers'}
              </button>
            </div>
          </div>
        )}

        {/* Blogs Manager Pane */}
        {activeTab === 'Blogs' && (
          <div className="admin-section">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2rem', borderBottom: '1px solid var(--glass-border)', paddingBottom: '1.2rem' }}>
              <h3 style={{ margin: 0, border: 'none', padding: 0 }}>Blog Posts Manager</h3>
              {editingBlogIdx === null ? (
                <div style={{ display: 'flex', gap: '1rem' }}>
                  <button type="button" className="btn-outline" onClick={addBlog}>➕ Add New Blog Post</button>
                  <button type="button" className="btn" onClick={saveBlogs} disabled={savingBlogs}>
                    {savingBlogs ? 'Saving...' : '💾 Save Blogs'}
                  </button>
                </div>
              ) : (
                <button type="button" className="btn-outline" onClick={() => setEditingBlogIdx(null)}>
                  &larr; Back to List
                </button>
              )}
            </div>

            {editingBlogIdx === null ? (
              /* LIST VIEW */
              <div className="glass" style={{ padding: '1.5rem', borderRadius: '16px', overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                  <thead>
                    <tr style={{ borderBottom: '2px solid var(--glass-border)', textAlign: 'left' }}>
                      <th style={{ padding: '12px', width: '80px' }}>Image</th>
                      <th style={{ padding: '12px' }}>Title</th>
                      <th style={{ padding: '12px' }}>Category</th>
                      <th style={{ padding: '12px' }}>Author & Date</th>
                      <th style={{ padding: '12px' }}>Status</th>
                      <th style={{ padding: '12px', width: '200px' }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {editedBlogs.length === 0 ? (
                      <tr>
                        <td colSpan="6" style={{ padding: '24px', textAlign: 'center', color: 'var(--text-muted)' }}>
                          No blog posts found. Click "Add New Blog Post" to create one.
                        </td>
                      </tr>
                    ) : (
                      editedBlogs.map((blog, idx) => (
                        <tr key={blog.id || idx} style={{ borderBottom: '1px solid var(--glass-border)' }}>
                          <td style={{ padding: '12px' }}>
                            <img 
                              src={blog.image || 'https://via.placeholder.com/80x50?text=No+Image'} 
                              alt="" 
                              style={{ width: '60px', height: '40px', objectFit: 'cover', borderRadius: '6px' }}
                            />
                          </td>
                          <td style={{ padding: '12px', fontWeight: 'bold', color: 'var(--primary)' }}>
                            {blog.title}
                          </td>
                          <td style={{ padding: '12px' }}>
                            <span className="glass" style={{ padding: '4px 8px', fontSize: '0.8rem', borderRadius: '30px' }}>
                              {blog.category || 'General'}
                            </span>
                          </td>
                          <td style={{ padding: '12px', fontSize: '0.85rem' }}>
                            <div>✍️ {blog.author || 'Admin'}</div>
                            <div style={{ color: 'var(--text-muted)' }}>📅 {blog.date}</div>
                          </td>
                          <td style={{ padding: '12px' }}>
                            {blog.status === 'published' && (
                              <span style={{ background: '#d1fae5', color: '#065f46', padding: '4px 10px', borderRadius: '30px', fontSize: '0.75rem', fontWeight: 'bold' }}>
                                Published
                              </span>
                            )}
                            {blog.status === 'draft' && (
                              <span style={{ background: '#e2e8f0', color: '#475569', padding: '4px 10px', borderRadius: '30px', fontSize: '0.75rem', fontWeight: 'bold' }}>
                                Draft
                              </span>
                            )}
                            {blog.status === 'scheduled' && (
                              <span style={{ background: '#dbeafe', color: '#1e40af', padding: '4px 10px', borderRadius: '30px', fontSize: '0.75rem', fontWeight: 'bold' }}>
                                Scheduled {blog.publishDate ? `(${new Date(blog.publishDate).toLocaleDateString()})` : ''}
                              </span>
                            )}
                          </td>
                          <td style={{ padding: '12px', display: 'flex', gap: '8px' }}>
                            <button 
                              type="button" 
                              className="btn-outline" 
                              onClick={() => setEditingBlogIdx(idx)}
                              style={{ padding: '4px 10px', fontSize: '0.85rem' }}
                            >
                              ✏️ Edit
                            </button>
                            <button 
                              type="button" 
                              onClick={() => deleteBlog(idx)}
                              style={{ background: 'rgba(239, 68, 68, 0.1)', color: '#ef4444', border: '1px solid rgba(239, 68, 68, 0.2)', padding: '4px 10px', borderRadius: '8px', cursor: 'pointer', fontSize: '0.85rem', fontWeight: 'bold' }}
                            >
                              🗑️ Delete
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            ) : (
              /* DETAIL / EDIT FORM VIEW */
              (() => {
                const blog = editedBlogs[editingBlogIdx];
                return (
                  <div className="admin-form glass" style={{ padding: '2rem' }}>
                    <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap' }}>
                      <label style={{ flex: 2, minWidth: '250px' }}>Post Title
                        <input 
                          value={blog.title || ''} 
                          onChange={(e) => {
                            handleBlogChange(editingBlogIdx, 'title', e.target.value);
                            // Auto-generate slug from title
                            const slugified = e.target.value
                              .toLowerCase()
                              .replace(/[^a-z0-9]+/g, '-')
                              .replace(/(^-|-$)+/g, '');
                            handleBlogChange(editingBlogIdx, 'slug', slugified);
                          }} 
                          style={{ color: 'var(--text-light)', border: '1px solid var(--glass-border)' }} 
                        />
                      </label>
                      <label style={{ flex: 1, minWidth: '150px' }}>Category
                        <input 
                          list="blog-categories-datalist"
                          value={blog.category || ''} 
                          onChange={(e) => handleBlogChange(editingBlogIdx, 'category', e.target.value)} 
                          placeholder="Select or enter category"
                          style={{ color: 'var(--text-light)', border: '1px solid var(--glass-border)', width: '100%' }} 
                        />
                        <datalist id="blog-categories-datalist">
                          <option value="Latest News" />
                          <option value="Health Awareness" />
                          <option value="Educational" />
                          <option value="Healthier Living" />
                        </datalist>
                      </label>
                    </div>

                    <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap', marginTop: '1rem' }}>
                      <label style={{ flex: 1, minWidth: '200px' }}>Slug (URL path)
                        <input 
                          value={blog.slug || ''} 
                          onChange={(e) => handleBlogChange(editingBlogIdx, 'slug', e.target.value)} 
                          style={{ color: 'var(--text-light)', border: '1px solid var(--glass-border)' }} 
                        />
                      </label>
                      <label style={{ flex: 1, minWidth: '150px' }}>Author
                        <input 
                          value={blog.author || ''} 
                          onChange={(e) => handleBlogChange(editingBlogIdx, 'author', e.target.value)} 
                          style={{ color: 'var(--text-light)', border: '1px solid var(--glass-border)' }} 
                        />
                      </label>
                      <label style={{ flex: 1, minWidth: '150px' }}>Display Date
                        <input 
                          value={blog.date || ''} 
                          onChange={(e) => handleBlogChange(editingBlogIdx, 'date', e.target.value)} 
                          style={{ color: 'var(--text-light)', border: '1px solid var(--glass-border)' }} 
                        />
                      </label>
                    </div>

                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', marginTop: '1.5rem' }}>
                      <label>Featured Image URL (or upload below)
                        <input 
                          value={blog.image || ''} 
                          onChange={(e) => handleBlogChange(editingBlogIdx, 'image', e.target.value)} 
                          style={{ color: 'var(--text-light)', border: '1px solid var(--glass-border)' }} 
                        />
                      </label>
                      <label style={{ display: 'block', fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                        Upload Featured Image (Local Storage)
                        <input 
                          type="file" 
                          accept="image/*" 
                          onChange={(e) => handleBlogImageUpload(e, editingBlogIdx)} 
                          disabled={uploadingBlogIdx !== null} 
                          style={{ marginTop: '0.25rem' }} 
                        />
                      </label>
                      {uploadingBlogIdx === editingBlogIdx && (
                        <span style={{ color: 'var(--primary)', fontSize: '0.85rem' }}>Uploading image to local server disk...</span>
                      )}
                    </div>

                    {/* Dedicated blogpic Upload Section */}
                    <div className="glass" style={{ marginTop: '1.5rem', padding: '1.25rem', borderRadius: '12px', background: 'rgba(82, 203, 203, 0.04)', border: '1px solid rgba(82, 203, 203, 0.2)' }}>
                      <h4 style={{ margin: '0 0 0.5rem 0', color: 'var(--primary)', fontSize: '0.95rem', fontWeight: 'bold' }}>📸 Extra Article Picture (blogpic field)</h4>
                      <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', margin: '0 0 0.8rem 0' }}>Upload any image below. It will save directly onto your VPS disk and store its URL in the <code>blogpic</code> database field. You can then click paste to instantly insert it into your HTML article editor below!</p>
                      <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap', alignItems: 'center' }}>
                        <label style={{ flex: 1, minWidth: '220px', margin: 0 }}>blogpic URL
                          <input 
                            value={blog.blogpic || ''} 
                            onChange={(e) => handleBlogChange(editingBlogIdx, 'blogpic', e.target.value)} 
                            placeholder="/uploads/my-article-pic.webp"
                            style={{ color: 'var(--text-light)', border: '1px solid var(--glass-border)', width: '100%', padding: '8px', borderRadius: '6px', background: '#fff', marginTop: '4px' }} 
                          />
                        </label>
                        <div>
                          <label className="btn-outline" style={{ display: 'inline-block', cursor: 'pointer', padding: '8px 14px', fontSize: '0.85rem', margin: 0 }}>
                            {uploadingBlogPicIdx === editingBlogIdx ? '📤 Uploading...' : '📤 Upload blogpic'}
                            <input 
                              type="file" 
                              accept="image/*" 
                              onChange={(e) => handleBlogPicUpload(e, editingBlogIdx)} 
                              disabled={uploadingBlogPicIdx !== null} 
                              style={{ display: 'none' }} 
                            />
                          </label>
                        </div>
                        {blog.blogpic && (
                          <div style={{ display: 'flex', gap: '0.5rem' }}>
                            <button
                              type="button"
                              className="btn"
                              style={{ padding: '8px 14px', fontSize: '0.85rem' }}
                              onClick={() => {
                                const currentVal = Array.isArray(blog.content) ? blog.content.map(p => `<p>${p}</p>`).join('') : (blog.content || '');
                                const imgHtml = `<p style="text-align: center;"><img src="${blog.blogpic}" style="max-width: 85%; border-radius: 12px; margin: 15px auto; display: block; box-shadow: 0 4px 12px rgba(0,0,0,0.1);" /></p>`;
                                handleBlogChange(editingBlogIdx, 'content', currentVal + imgHtml);
                                alert("✅ Inserted blogpic directly into the HTML editor below!");
                              }}
                            >
                              ⚡ Paste Link into Editor
                            </button>
                            <button
                              type="button"
                              className="btn-outline"
                              style={{ padding: '8px 14px', fontSize: '0.85rem' }}
                              onClick={() => {
                                navigator.clipboard.writeText(blog.blogpic);
                                alert("📋 Copied blogpic link to clipboard!");
                              }}
                            >
                              📋 Copy Link
                            </button>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Scheduling Section */}
                    <div className="glass" style={{ marginTop: '2rem', padding: '1.5rem', borderRadius: '12px', background: 'rgba(82, 203, 203, 0.02)' }}>
                      <h4 style={{ margin: '0 0 1rem 0', color: 'var(--primary)', fontSize: '1rem', fontWeight: 'bold' }}>Publication & Scheduling</h4>
                      <div style={{ display: 'flex', gap: '1.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
                        <label style={{ flex: 1, minWidth: '200px', margin: 0 }}>Publish Status
                          <select
                            value={blog.status || 'draft'}
                            onChange={(e) => handleBlogChange(editingBlogIdx, 'status', e.target.value)}
                            style={{ 
                              width: '100%', 
                              padding: '10px', 
                              borderRadius: '8px', 
                              border: '1px solid var(--glass-border)',
                              background: '#ffffff',
                              color: 'var(--text-light)',
                              fontWeight: '600',
                              cursor: 'pointer'
                            }}
                          >
                            <option value="draft">Draft (Hidden)</option>
                            <option value="published">Published (Visible Immediately)</option>
                            <option value="scheduled">Scheduled (Release at Date/Time)</option>
                          </select>
                        </label>
                        
                        {blog.status === 'scheduled' && (
                          <label style={{ flex: 1.5, minWidth: '250px', margin: 0 }}>Release Date & Time
                            <input
                              type="datetime-local"
                              value={
                                blog.publishDate 
                                  ? new Date(new Date(blog.publishDate).getTime() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16)
                                  : ''
                              }
                              onChange={(e) => {
                                const localTime = e.target.value;
                                const isoTime = localTime ? new Date(localTime).toISOString() : '';
                                handleBlogChange(editingBlogIdx, 'publishDate', isoTime);
                              }}
                              style={{ 
                                color: 'var(--text-light)', 
                                border: '1px solid var(--glass-border)', 
                                padding: '8px 10px',
                                borderRadius: '8px'
                              }}
                            />
                          </label>
                        )}
                      </div>
                    </div>

                    {/* Visual HTML Rich Text Editor */}
                    <div style={{ marginTop: '2rem' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.8rem' }}>
                        <h4 style={{ margin: 0, color: 'var(--primary)', fontSize: '1rem', fontWeight: 'bold' }}>Article Content (Visual HTML Editor)</h4>
                        <span style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>💡 Images are converted to .webp & aligned with Pic Left / Center / Right</span>
                      </div>
                      <WYSIWYGEditor
                        value={Array.isArray(blog.content) ? blog.content.map(p => `<p>${p}</p>`).join('') : (blog.content || '')}
                        onChange={(val) => handleBlogChange(editingBlogIdx, 'content', val)}
                        idx={editingBlogIdx}
                        onImageUpload={handleBlogEditorImageUpload}
                      />
                    </div>

                    <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '2.5rem', borderTop: '1px solid var(--glass-border)', paddingTop: '1.5rem' }}>
                      <button type="button" className="btn-outline" onClick={() => setEditingBlogIdx(null)}>
                        Cancel & Return
                      </button>
                      <button type="button" className="btn" onClick={saveBlogs} disabled={savingBlogs} style={{ minWidth: '150px' }}>
                        {savingBlogs ? 'Saving...' : '💾 Save Blogs'}
                      </button>
                    </div>
                  </div>
                );
              })()
            )}
          </div>
        )}

        {/* Customer Inquiries Inbox */}
        {activeTab === 'Inquiries' && (
          <div className="admin-section">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2rem' }}>
              <h3>Customer Inquiries Inbox</h3>
              <div style={{ display: 'flex', gap: '1rem' }}>
                {selectedInquiries.length > 0 && (
                  <button className="btn" onClick={handleBulkDeleteInquiries} style={{ background: '#ef4444' }}>
                    ❌ Delete Selected ({selectedInquiries.length})
                  </button>
                )}
                <button className="btn" onClick={fetchAdminData} disabled={loadingList}>
                  {loadingList ? 'Refreshing...' : '🔄 Refresh'}
                </button>
              </div>
            </div>
            {inquiries.length === 0 ? (
              <p style={{ color: 'var(--text-muted)' }}>No customer inquiries found.</p>
            ) : (
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', color: 'var(--text-light)' }}>
                  <thead>
                    <tr style={{ borderBottom: '2px solid var(--glass-border)', textAlign: 'left' }}>
                      <th style={{ padding: '12px' }}>
                        <input 
                          type="checkbox" 
                          checked={inquiries.length > 0 && selectedInquiries.length === inquiries.length}
                          onChange={(e) => setSelectedInquiries(e.target.checked ? inquiries.map(i => i.id) : [])}
                        />
                      </th>
                      <th style={{ padding: '12px' }}>Date</th>
                      <th style={{ padding: '12px' }}>Name</th>
                      <th style={{ padding: '12px' }}>Contact</th>
                      <th style={{ padding: '12px' }}>Offering Choice</th>
                      <th style={{ padding: '12px' }}>Message</th>
                      <th style={{ padding: '12px' }}>Status</th>
                      <th style={{ padding: '12px' }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {inquiries.map((inq) => (
                      <tr key={inq.id} style={{ borderBottom: '1px solid var(--glass-border)' }}>
                        <td style={{ padding: '12px' }}>
                          <input 
                            type="checkbox" 
                            checked={selectedInquiries.includes(inq.id)}
                            onChange={(e) => {
                              if (e.target.checked) setSelectedInquiries([...selectedInquiries, inq.id]);
                              else setSelectedInquiries(selectedInquiries.filter(id => id !== inq.id));
                            }}
                          />
                        </td>
                        <td style={{ padding: '12px', fontSize: '0.85rem' }}>{new Date(inq.createdAt).toLocaleDateString()}</td>
                        <td style={{ padding: '12px', fontWeight: 'bold' }}>{inq.name}</td>
                        <td style={{ padding: '12px' }}>
                          <div>{inq.email}</div>
                          <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>{inq.phone}</div>
                          {(inq.ip || inq.city || inq.country || inq.org) && (
                            <div style={{ fontSize: '0.74rem', color: '#64748b', marginTop: '4px' }}>
                              📍 {[inq.city, inq.country].filter(Boolean).join(', ') || 'Unknown'}
                              {inq.org ? ` · ${inq.org}` : ''}
                              {inq.deviceType ? ` · ${inq.deviceType}/${inq.browser || ''}` : ''}
                              {inq.ip ? ` · ${inq.ip}` : ''}
                            </div>
                          )}
                        </td>
                        <td style={{ padding: '12px' }}><span className="glass" style={{ padding: '4px 8px', fontSize: '0.8rem', color: 'var(--primary)' }}>{inq.offering || 'General'}</span></td>
                        <td style={{ padding: '12px', fontSize: '0.9rem', maxWidth: '250px' }}>{inq.message}</td>
                        <td style={{ padding: '12px' }}>
                          <select 
                            value={inq.status} 
                            onChange={(e) => updateInquiryStatus(inq.id, e.target.value)}
                            style={{ 
                              padding: '4px 8px', 
                              borderRadius: '4px', 
                              background: inq.status === 'contacted' ? '#d1fae5' : '#fef3c7', 
                              color: inq.status === 'contacted' ? '#065f46' : '#92400e',
                              border: 'none',
                              fontWeight: 'bold',
                              cursor: 'pointer'
                            }}
                          >
                            <option value="pending">Pending</option>
                            <option value="contacted">Contacted</option>
                          </select>
                        </td>
                        <td style={{ padding: '12px' }}>
                          <button 
                            style={{ background: 'transparent', border: 'none', color: '#ef4444', cursor: 'pointer', fontWeight: 'bold' }} 
                            onClick={() => deleteInquiry(inq.id)}
                          >
                            ❌ Delete
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* Service Submissions Inbox */}
        {activeTab === 'Submissions' && (
          <div className="admin-section">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2rem' }}>
              <h3>Service Submissions Inbox</h3>
              <div style={{ display: 'flex', gap: '1rem' }}>
                {selectedSubmissions.length > 0 && (
                  <button className="btn" onClick={handleBulkDeleteSubmissions} style={{ background: '#ef4444' }}>
                    ❌ Delete Selected ({selectedSubmissions.length})
                  </button>
                )}
                <button className="btn" onClick={fetchAdminData} disabled={loadingList}>
                  {loadingList ? 'Refreshing...' : '🔄 Refresh'}
                </button>
              </div>
            </div>
            {submissions.length === 0 ? (
              <p style={{ color: 'var(--text-muted)' }}>No service submissions found.</p>
            ) : (
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', color: 'var(--text-light)' }}>
                  <thead>
                    <tr style={{ borderBottom: '2px solid var(--glass-border)', textAlign: 'left' }}>
                      <th style={{ padding: '12px' }}>
                        <input 
                          type="checkbox" 
                          checked={submissions.length > 0 && selectedSubmissions.length === submissions.length}
                          onChange={(e) => setSelectedSubmissions(e.target.checked ? submissions.map(i => i.id) : [])}
                        />
                      </th>
                      <th style={{ padding: '12px' }}>Date</th>
                      <th style={{ padding: '12px' }}>Name</th>
                      <th style={{ padding: '12px' }}>Contact</th>
                      <th style={{ padding: '12px' }}>Service Area</th>
                      <th style={{ padding: '12px' }}>Subject & Message</th>
                      <th style={{ padding: '12px' }}>Status</th>
                      <th style={{ padding: '12px' }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {submissions.map((sub) => (
                      <tr key={sub.id} style={{ borderBottom: '1px solid var(--glass-border)' }}>
                        <td style={{ padding: '12px' }}>
                          <input 
                            type="checkbox" 
                            checked={selectedSubmissions.includes(sub.id)}
                            onChange={(e) => {
                              if (e.target.checked) setSelectedSubmissions([...selectedSubmissions, sub.id]);
                              else setSelectedSubmissions(selectedSubmissions.filter(id => id !== sub.id));
                            }}
                          />
                        </td>
                        <td style={{ padding: '12px', fontSize: '0.85rem' }}>{new Date(sub.createdAt).toLocaleDateString()}</td>
                        <td style={{ padding: '12px', fontWeight: 'bold' }}>{sub.name}</td>
                        <td style={{ padding: '12px' }}>
                          <div>{sub.email}</div>
                          <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>{sub.phone}</div>
                          {(sub.ip || sub.city || sub.country || sub.org) && (
                            <div style={{ fontSize: '0.74rem', color: '#64748b', marginTop: '4px' }}>
                              📍 {[sub.city, sub.country].filter(Boolean).join(', ') || 'Unknown'}
                              {sub.org ? ` · ${sub.org}` : ''}
                              {sub.deviceType ? ` · ${sub.deviceType}/${sub.browser || ''}` : ''}
                              {sub.ip ? ` · ${sub.ip}` : ''}
                            </div>
                          )}
                        </td>
                        <td style={{ padding: '12px' }}><span className="glass" style={{ padding: '4px 8px', fontSize: '0.8rem', color: 'var(--primary)' }}>{sub.servicePage || 'N/A'}</span></td>
                        <td style={{ padding: '12px', fontSize: '0.9rem', maxWidth: '250px' }}>
                          <strong style={{ display: 'block', marginBottom: '4px' }}>{sub.subject}</strong>
                          {sub.message}
                        </td>
                        <td style={{ padding: '12px' }}>
                          <select 
                            value={sub.status} 
                            onChange={(e) => updateSubmissionStatus(sub.id, e.target.value)}
                            style={{ 
                              padding: '4px 8px', 
                              borderRadius: '4px', 
                              background: sub.status === 'contacted' ? '#d1fae5' : '#fef3c7', 
                              color: sub.status === 'contacted' ? '#065f46' : '#92400e',
                              border: 'none',
                              fontWeight: 'bold',
                              cursor: 'pointer'
                            }}
                          >
                            <option value="pending">Pending</option>
                            <option value="contacted">Contacted</option>
                          </select>
                        </td>
                        <td style={{ padding: '12px' }}>
                          <button 
                            style={{ background: 'transparent', border: 'none', color: '#ef4444', cursor: 'pointer', fontWeight: 'bold' }} 
                            onClick={() => deleteSubmission(sub.id)}
                          >
                            ❌ Delete
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* Job Applications Inbox */}
        {activeTab === 'Careers' && (
          <div className="admin-section">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2rem' }}>
              <h3>Job Applications Inbox</h3>
              <div style={{ display: 'flex', gap: '1rem' }}>
                {selectedCareers.length > 0 && (
                  <button className="btn" onClick={handleBulkDeleteCareers} style={{ background: '#ef4444' }}>
                    ❌ Delete Selected ({selectedCareers.length})
                  </button>
                )}
                <button className="btn" onClick={fetchAdminData} disabled={loadingList}>
                  {loadingList ? 'Refreshing...' : '🔄 Refresh'}
                </button>
              </div>
            </div>
            {careers.length === 0 ? (
              <p style={{ color: 'var(--text-muted)' }}>No job applications found.</p>
            ) : (
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', color: 'var(--text-light)' }}>
                  <thead>
                    <tr style={{ borderBottom: '2px solid var(--glass-border)', textAlign: 'left' }}>
                      <th style={{ padding: '12px' }}>
                        <input 
                          type="checkbox" 
                          checked={careers.length > 0 && selectedCareers.length === careers.length}
                          onChange={(e) => setSelectedCareers(e.target.checked ? careers.map(c => c.id) : [])}
                        />
                      </th>
                      <th style={{ padding: '12px' }}>Date</th>
                      <th style={{ padding: '12px' }}>Applicant</th>
                      <th style={{ padding: '12px' }}>Position & Exp</th>
                      <th style={{ padding: '12px' }}>Resume / CV</th>
                      <th style={{ padding: '12px' }}>Address</th>
                      <th style={{ padding: '12px' }}>Status</th>
                      <th style={{ padding: '12px' }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {careers.map((appRecord) => (
                      <tr key={appRecord.id} style={{ borderBottom: '1px solid var(--glass-border)' }}>
                        <td style={{ padding: '12px' }}>
                          <input 
                            type="checkbox" 
                            checked={selectedCareers.includes(appRecord.id)}
                            onChange={(e) => {
                              if (e.target.checked) setSelectedCareers([...selectedCareers, appRecord.id]);
                              else setSelectedCareers(selectedCareers.filter(id => id !== appRecord.id));
                            }}
                          />
                        </td>
                        <td style={{ padding: '12px', fontSize: '0.85rem' }}>{new Date(appRecord.createdAt).toLocaleDateString()}</td>
                        <td style={{ padding: '12px' }}>
                          <div style={{ fontWeight: 'bold' }}>{appRecord.name}</div>
                          <div style={{ fontSize: '0.85rem' }}>{appRecord.email}</div>
                          <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>{appRecord.phone}</div>
                        </td>
                        <td style={{ padding: '12px' }}>
                          <div style={{ color: 'var(--primary)', fontWeight: 'bold' }}>{appRecord.qualification || appRecord.position}</div>
                          <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>Exp: {appRecord.experience || 'N/A'}</div>
                        </td>
                        <td style={{ padding: '12px' }}>
                          {appRecord.resumeFileName ? (
                            <a href={`data:application/octet-stream;base64,${appRecord.resumeData}`} download={appRecord.resumeFileName} style={{ color: 'var(--secondary)', fontWeight: 'bold', textDecoration: 'underline' }}>
                              📥 Download {appRecord.resumeFileName}
                            </a>
                          ) : (
                            <span style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>No file uploaded</span>
                          )}
                        </td>
                        <td style={{ padding: '12px', fontSize: '0.9rem', maxWidth: '200px' }}>{appRecord.address || appRecord.message || '-'}</td>
                        <td style={{ padding: '12px' }}>
                          <select 
                            value={appRecord.status} 
                            onChange={(e) => updateCareerStatus(appRecord.id, e.target.value)}
                            style={{ 
                              padding: '4px 8px', 
                              borderRadius: '4px', 
                              background: appRecord.status === 'reviewed' ? '#d1fae5' : '#fef3c7', 
                              color: appRecord.status === 'reviewed' ? '#065f46' : '#92400e',
                              border: 'none',
                              fontWeight: 'bold',
                              cursor: 'pointer'
                            }}
                          >
                            <option value="pending">Pending</option>
                            <option value="reviewed">Reviewed</option>
                          </select>
                        </td>
                        <td style={{ padding: '12px' }}>
                          <button 
                            style={{ background: 'transparent', border: 'none', color: '#ef4444', cursor: 'pointer', fontWeight: 'bold' }} 
                            onClick={() => deleteCareer(appRecord.id)}
                          >
                            ❌ Delete
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* Conference Visitors */}
        {activeTab === 'ConferenceVisitors' && (
          <div className="admin-section">
            {/* UNIFIED CONFERENCES MANAGEMENT (EXCEL-STYLE GRID WITH HORIZONTAL SCROLL) */}
            <div className="admin-form glass" style={{ padding: '1.25rem 1.5rem', marginBottom: '1.5rem', borderRadius: '12px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', flexWrap: 'wrap', gap: '10px' }}>
                <div>
                  <h4 style={{ margin: 0, fontSize: '1.1rem', fontWeight: '700', color: 'var(--primary)', display: 'flex', alignItems: 'center', gap: '8px' }}>
                    ⚙️ Active Conferences Schedule & Stall Standees
                  </h4>
                  <span style={{ fontSize: '0.82rem', color: '#64748b' }}>
                    Scheduled events with automated date-based doctor check-in tagging. Expired events automatically clean up from this active grid.
                  </span>
                </div>
                <div>
                  <button 
                    type="button"
                    className="btn"
                    onClick={() => setShowAddEventModal(true)}
                    style={{ background: '#0284c7', padding: '8px 18px', fontSize: '0.88rem', borderRadius: '6px', display: 'flex', alignItems: 'center', gap: '6px', fontWeight: 'bold', boxShadow: '0 2px 4px rgba(2, 132, 199, 0.25)' }}
                  >
                    ➕ Add Conference Event
                  </button>
                </div>
              </div>

              {/* Excel-Style Grid with Right Horizontal Scrollbar */}
              {(() => {
                const today = new Date().toISOString().slice(0, 10);
                const rawConfs = Array.isArray(siteData.conferences) ? siteData.conferences : [];
                // Auto-clean expired events: only display active and upcoming events (today <= endDate)
                const activeConfs = rawConfs.filter(c => !c.endDate || today <= c.endDate);

                if (activeConfs.length === 0) {
                  return (
                    <div style={{ background: '#f8fafc', border: '1.5px dashed #cbd5e1', borderRadius: '8px', padding: '24px', textAlign: 'center', color: '#64748b' }}>
                      <p style={{ margin: '0 0 6px', fontWeight: '600', fontSize: '0.95rem' }}>No Active or Upcoming Conferences Scheduled</p>
                      <span style={{ fontSize: '0.82rem' }}>Click <strong>"+ Add Conference Event"</strong> above to schedule your next conference stall and generate a ready-to-print QR standee.</span>
                    </div>
                  );
                }

                return (
                  <div style={{
                    width: '100%',
                    overflowX: 'auto',
                    border: '1px solid #cbd5e1',
                    borderRadius: '8px',
                    boxShadow: '0 4px 6px -1px rgba(0,0,0,0.05)',
                    background: '#ffffff'
                  }}>
                    <table style={{
                      width: '100%',
                      minWidth: '920px',
                      borderCollapse: 'collapse',
                      fontSize: '0.86rem',
                      textAlign: 'left'
                    }}>
                      <thead style={{ background: '#1e3a8a', color: '#ffffff' }}>
                        <tr>
                          <th style={{ padding: '10px 12px', border: '1px solid #3b82f6', width: '45px', textAlign: 'center' }}>#</th>
                          <th style={{ padding: '10px 14px', border: '1px solid #3b82f6', fontWeight: 'bold' }}>Conference Name</th>
                          <th style={{ padding: '10px 12px', border: '1px solid #3b82f6' }}>State</th>
                          <th style={{ padding: '10px 12px', border: '1px solid #3b82f6' }}>City</th>
                          <th style={{ padding: '10px 12px', border: '1px solid #3b82f6', textAlign: 'center' }}>Date From (DD-MM-YYYY)</th>
                          <th style={{ padding: '10px 12px', border: '1px solid #3b82f6', textAlign: 'center' }}>Date To (DD-MM-YYYY)</th>
                          <th style={{ padding: '10px 12px', border: '1px solid #3b82f6', textAlign: 'center' }}>Status</th>
                          <th style={{ padding: '10px 14px', border: '1px solid #3b82f6', textAlign: 'center', minWidth: '220px' }}>Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {activeConfs.map((conf, idx) => {
                          const isActiveToday = (!conf.startDate || today >= conf.startDate) && (!conf.endDate || today <= conf.endDate);
                          const isUpcoming = conf.startDate && today < conf.startDate;
                          return (
                            <tr key={conf.id || idx} style={{ background: idx % 2 === 0 ? '#ffffff' : '#f8fafc', transition: 'background 0.2s' }}>
                              <td style={{ padding: '10px 12px', border: '1px solid #e2e8f0', textAlign: 'center', fontWeight: 'bold', color: '#64748b' }}>
                                {idx + 1}
                              </td>
                              <td style={{ padding: '10px 14px', border: '1px solid #e2e8f0', fontWeight: 'bold', color: '#0f172a' }}>
                                {conf.conferenceName}
                              </td>
                              <td style={{ padding: '10px 12px', border: '1px solid #e2e8f0', color: '#334155' }}>
                                {conf.state}
                              </td>
                              <td style={{ padding: '10px 12px', border: '1px solid #e2e8f0', color: '#334155' }}>
                                {conf.city}
                              </td>
                              <td style={{ padding: '10px 12px', border: '1px solid #e2e8f0', textAlign: 'center', fontWeight: '600', color: '#0284c7' }}>
                                {formatDateToDisplay(conf.startDate)}
                              </td>
                              <td style={{ padding: '10px 12px', border: '1px solid #e2e8f0', textAlign: 'center', fontWeight: '600', color: '#0284c7' }}>
                                {formatDateToDisplay(conf.endDate)}
                              </td>
                              <td style={{ padding: '10px 12px', border: '1px solid #e2e8f0', textAlign: 'center' }}>
                                {isActiveToday ? (
                                  <span style={{ background: '#dcfce7', color: '#166534', padding: '3px 10px', borderRadius: '12px', fontSize: '0.78rem', fontWeight: 'bold', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                                    🟢 Active
                                  </span>
                                ) : isUpcoming ? (
                                  <span style={{ background: '#fef3c7', color: '#92400e', padding: '3px 10px', borderRadius: '12px', fontSize: '0.78rem', fontWeight: 'bold', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                                    ⏳ Upcoming
                                  </span>
                                ) : (
                                  <span style={{ background: '#f1f5f9', color: '#64748b', padding: '3px 10px', borderRadius: '12px', fontSize: '0.78rem', fontWeight: 'bold' }}>
                                    Concluded
                                  </span>
                                )}
                              </td>
                              <td style={{ padding: '10px 14px', border: '1px solid #e2e8f0', textAlign: 'center' }}>
                                <div style={{ display: 'inline-flex', gap: '6px', alignItems: 'center' }}>
                                  <button 
                                    type="button" 
                                    onClick={() => setStandeeEvent(conf)}
                                    style={{ background: '#0284c7', color: '#ffffff', border: 'none', padding: '5px 10px', borderRadius: '5px', cursor: 'pointer', fontWeight: 'bold', fontSize: '0.78rem', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                                    title="View / Download QR Standee"
                                  >
                                    🖼 Standee & QR
                                  </button>
                                  <button 
                                    type="button" 
                                    onClick={() => setEditingEvent(conf)}
                                    style={{ background: '#f1f5f9', color: '#0f172a', border: '1px solid #cbd5e1', padding: '5px 9px', borderRadius: '5px', cursor: 'pointer', fontWeight: '600', fontSize: '0.78rem' }}
                                    title="Edit Conference Details"
                                  >
                                    ✏️ Edit
                                  </button>
                                  <button 
                                    type="button" 
                                    onClick={() => handleDeleteConferenceEvent(conf.id)}
                                    style={{ background: '#fee2e2', color: '#991b1b', border: '1px solid #fecaca', padding: '5px 8px', borderRadius: '5px', cursor: 'pointer', fontSize: '0.78rem' }}
                                    title="Delete Event"
                                  >
                                    🗑
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                );
              })()}
            </div>

            {/* ADD CONFERENCE EVENT MODAL (Rendered in Portal to center on full screen without hazy blur) */}
            {showAddEventModal && createPortal(
              <div style={{
                position: 'fixed',
                top: 0,
                left: 0,
                right: 0,
                bottom: 0,
                width: '100vw',
                height: '100vh',
                backgroundColor: 'rgba(15, 23, 42, 0.7)',
                backdropFilter: 'none',
                WebkitBackdropFilter: 'none',
                display: 'flex',
                justifyContent: 'center',
                alignItems: 'center',
                zIndex: 9999999,
                padding: '16px',
                boxSizing: 'border-box'
              }}>
                <div style={{
                  background: '#ffffff',
                  borderRadius: '14px',
                  maxWidth: '520px',
                  width: '100%',
                  maxHeight: 'min(82vh, 520px)',
                  display: 'flex',
                  flexDirection: 'column',
                  boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.5)',
                  border: '1px solid #cbd5e1',
                  overflow: 'hidden',
                  boxSizing: 'border-box',
                  margin: 'auto'
                }}>
                  {/* Modal Header */}
                  <div style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    padding: '14px 20px',
                    borderBottom: '1px solid #e2e8f0',
                    flexShrink: 0,
                    background: '#ffffff'
                  }}>
                    <h3 style={{ margin: 0, fontSize: '1.2rem', fontWeight: 'bold', color: '#0f172a' }}>➕ Add Conference Event</h3>
                    <button 
                      type="button"
                      onClick={() => setShowAddEventModal(false)}
                      style={{ background: 'transparent', border: 'none', fontSize: '1.4rem', cursor: 'pointer', color: '#94a3b8', lineHeight: 1 }}
                    >
                      ✕
                    </button>
                  </div>

                  {/* Modal Form */}
                  <form onSubmit={handleCreateNewEvent} style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0, overflow: 'hidden' }}>
                    {/* Scrollable Form Body */}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem', padding: '16px 20px', overflowY: 'auto', flex: 1, minHeight: 0 }}>
                      <label style={{ margin: 0 }}>
                        <span style={{ display: 'block', fontSize: '0.85rem', fontWeight: '600', color: '#475569', marginBottom: '4px' }}>
                          Conference Title *
                        </span>
                        <input 
                          type="text" 
                          placeholder="e.g. APICON 2026 or CardioCon 2026"
                          value={newEventTitle}
                          onChange={(e) => setNewEventTitle(e.target.value)}
                          required
                          style={{ width: '100%', padding: '9px 12px', border: '1px solid #cbd5e1', borderRadius: '6px', fontSize: '0.9rem' }}
                        />
                      </label>

                      {/* State Dropdown with Search */}
                      <label style={{ margin: 0 }}>
                        <span style={{ display: 'block', fontSize: '0.85rem', fontWeight: '600', color: '#475569', marginBottom: '4px' }}>
                          State * (Searchable Dropdown)
                        </span>
                        <input 
                          type="text" 
                          list="modal-states-datalist"
                          placeholder="Type or select state (e.g. Gujarat, Maharashtra)"
                          value={newEventState}
                          onChange={(e) => setNewEventState(e.target.value)}
                          required
                          style={{ width: '100%', padding: '9px 12px', border: '1px solid #cbd5e1', borderRadius: '6px', fontSize: '0.9rem' }}
                        />
                        <datalist id="modal-states-datalist">
                          {indiaGeo.states.map(s => (
                            <option key={s.name} value={s.name} />
                          ))}
                        </datalist>
                      </label>

                      {/* City Dropdown with Search + Custom Input */}
                      <label style={{ margin: 0 }}>
                        <span style={{ display: 'block', fontSize: '0.85rem', fontWeight: '600', color: '#475569', marginBottom: '4px' }}>
                          City * (Search major cities or type custom city)
                        </span>
                        <input 
                          type="text" 
                          list="modal-cities-datalist"
                          placeholder="Type or select city (e.g. Rajkot, Mumbai)"
                          value={newEventCity}
                          onChange={(e) => setNewEventCity(e.target.value)}
                          required
                          style={{ width: '100%', padding: '9px 12px', border: '1px solid #cbd5e1', borderRadius: '6px', fontSize: '0.9rem' }}
                        />
                        <datalist id="modal-cities-datalist">
                          {stateCitiesList.map(c => (
                            <option key={c} value={c} />
                          ))}
                        </datalist>
                        {stateCitiesList.length > 0 && (
                          <span style={{ fontSize: '0.75rem', color: '#64748b', marginTop: '2px', display: 'block' }}>
                            Major cities loaded for {newEventState}. You can also type any custom city not in the list.
                          </span>
                        )}
                      </label>

                      <div style={{ display: 'flex', gap: '1rem' }}>
                        <label style={{ flex: 1, margin: 0 }}>
                          <span style={{ display: 'block', fontSize: '0.85rem', fontWeight: '600', color: '#475569', marginBottom: '4px' }}>
                            Date From *
                          </span>
                          <input 
                            type="date" 
                            value={newEventStartDate}
                            onChange={(e) => setNewEventStartDate(e.target.value)}
                            required
                            style={{ width: '100%', padding: '8px 10px', border: '1px solid #cbd5e1', borderRadius: '6px', fontSize: '0.9rem' }}
                          />
                          {newEventStartDate && (
                            <span style={{ fontSize: '0.75rem', color: '#0284c7', marginTop: '2px', display: 'block' }}>
                              Display: {formatDateToDisplay(newEventStartDate)}
                            </span>
                          )}
                        </label>
                        <label style={{ flex: 1, margin: 0 }}>
                          <span style={{ display: 'block', fontSize: '0.85rem', fontWeight: '600', color: '#475569', marginBottom: '4px' }}>
                            Date To *
                          </span>
                          <input 
                            type="date" 
                            value={newEventEndDate}
                            onChange={(e) => setNewEventEndDate(e.target.value)}
                            required
                            style={{ width: '100%', padding: '8px 10px', border: '1px solid #cbd5e1', borderRadius: '6px', fontSize: '0.9rem' }}
                          />
                          {newEventEndDate && (
                            <span style={{ fontSize: '0.75rem', color: '#0284c7', marginTop: '2px', display: 'block' }}>
                              Display: {formatDateToDisplay(newEventEndDate)}
                            </span>
                          )}
                        </label>
                      </div>
                    </div>

                    {/* Always-Visible Pinned Footer */}
                    <div style={{
                      display: 'flex',
                      gap: '10px',
                      padding: '12px 20px',
                      borderTop: '1px solid #e2e8f0',
                      justifyContent: 'flex-end',
                      background: '#f8fafc',
                      flexShrink: 0
                    }}>
                      <button 
                        type="button" 
                        onClick={() => setShowAddEventModal(false)}
                        style={{ background: '#ffffff', border: '1px solid #cbd5e1', padding: '9px 18px', borderRadius: '6px', cursor: 'pointer', color: '#475569', fontWeight: '600', fontSize: '0.88rem' }}
                      >
                        Cancel
                      </button>
                      <button 
                        type="submit" 
                        className="btn"
                        style={{ background: '#0284c7', padding: '9px 22px', borderRadius: '6px', fontWeight: 'bold', fontSize: '0.88rem' }}
                      >
                        Save Event & Generate Standee
                      </button>
                    </div>
                  </form>
                </div>
              </div>,
              document.body
            )}

            
            {/* EDIT CONFERENCE EVENT MODAL (Rendered in Portal to center on full screen without hazy blur) */}
            {editingEvent && createPortal(
              <div style={{
                position: 'fixed',
                top: 0,
                left: 0,
                right: 0,
                bottom: 0,
                width: '100vw',
                height: '100vh',
                backgroundColor: 'rgba(15, 23, 42, 0.7)',
                backdropFilter: 'none',
                WebkitBackdropFilter: 'none',
                display: 'flex',
                justifyContent: 'center',
                alignItems: 'center',
                zIndex: 9999999,
                padding: '16px',
                boxSizing: 'border-box'
              }}>
                <div style={{
                  background: '#ffffff',
                  borderRadius: '14px',
                  maxWidth: '520px',
                  width: '100%',
                  maxHeight: 'min(82vh, 520px)',
                  display: 'flex',
                  flexDirection: 'column',
                  boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.5)',
                  border: '1px solid #cbd5e1',
                  overflow: 'hidden',
                  boxSizing: 'border-box',
                  margin: 'auto'
                }}>
                  {/* Modal Header */}
                  <div style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    padding: '14px 20px',
                    borderBottom: '1px solid #e2e8f0',
                    flexShrink: 0,
                    background: '#ffffff'
                  }}>
                    <h3 style={{ margin: 0, fontSize: '1.2rem', fontWeight: 'bold', color: '#0f172a' }}>✏️ Edit Conference Event</h3>
                    <button 
                      type="button"
                      onClick={() => setEditingEvent(null)}
                      style={{ background: 'transparent', border: 'none', fontSize: '1.4rem', cursor: 'pointer', color: '#94a3b8', lineHeight: 1 }}
                    >
                      ✕
                    </button>
                  </div>

                  {/* Modal Form */}
                  <form onSubmit={handleUpdateConferenceEvent} style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0, overflow: 'hidden' }}>
                    {/* Scrollable Form Body */}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem', padding: '16px 20px', overflowY: 'auto', flex: 1, minHeight: 0 }}>
                      <label style={{ margin: 0 }}>
                        <span style={{ display: 'block', fontSize: '0.85rem', fontWeight: '600', color: '#475569', marginBottom: '4px' }}>
                          Conference Title *
                        </span>
                        <input 
                          type="text" 
                          value={editingEvent.conferenceName || ''}
                          onChange={(e) => setEditingEvent({ ...editingEvent, conferenceName: e.target.value })}
                          required
                          style={{ width: '100%', padding: '9px 12px', border: '1px solid #cbd5e1', borderRadius: '6px', fontSize: '0.9rem' }}
                        />
                      </label>

                      {/* State Dropdown with Search */}
                      <label style={{ margin: 0 }}>
                        <span style={{ display: 'block', fontSize: '0.85rem', fontWeight: '600', color: '#475569', marginBottom: '4px' }}>
                          State * (Searchable Dropdown)
                        </span>
                        <input 
                          type="text" 
                          list="edit-modal-states-datalist"
                          placeholder="Type or select state"
                          value={editingEvent.state || ''}
                          onChange={(e) => setEditingEvent({ ...editingEvent, state: e.target.value })}
                          required
                          style={{ width: '100%', padding: '9px 12px', border: '1px solid #cbd5e1', borderRadius: '6px', fontSize: '0.9rem' }}
                        />
                        <datalist id="edit-modal-states-datalist">
                          {indiaGeo.states.map(s => (
                            <option key={s.name} value={s.name} />
                          ))}
                        </datalist>
                      </label>

                      {/* City Dropdown with Search + Custom Input */}
                      <label style={{ margin: 0 }}>
                        <span style={{ display: 'block', fontSize: '0.85rem', fontWeight: '600', color: '#475569', marginBottom: '4px' }}>
                          City * (Search major cities or type custom city)
                        </span>
                        <input 
                          type="text" 
                          list="edit-modal-cities-datalist"
                          placeholder="Type or select city"
                          value={editingEvent.city || ''}
                          onChange={(e) => setEditingEvent({ ...editingEvent, city: e.target.value })}
                          required
                          style={{ width: '100%', padding: '9px 12px', border: '1px solid #cbd5e1', borderRadius: '6px', fontSize: '0.9rem' }}
                        />
                        <datalist id="edit-modal-cities-datalist">
                          {(() => {
                            const found = indiaGeo.states.find(s => s.name?.toLowerCase() === (editingEvent.state || '').trim().toLowerCase());
                            const cities = found?.cities || [];
                            return cities.map(c => <option key={c} value={c} />);
                          })()}
                        </datalist>
                      </label>

                      <div style={{ display: 'flex', gap: '1rem' }}>
                        <label style={{ flex: 1, margin: 0 }}>
                          <span style={{ display: 'block', fontSize: '0.85rem', fontWeight: '600', color: '#475569', marginBottom: '4px' }}>
                            Date From *
                          </span>
                          <input 
                            type="date" 
                            value={editingEvent.startDate || ''}
                            onChange={(e) => setEditingEvent({ ...editingEvent, startDate: e.target.value })}
                            required
                            style={{ width: '100%', padding: '8px 10px', border: '1px solid #cbd5e1', borderRadius: '6px', fontSize: '0.9rem' }}
                          />
                          {editingEvent.startDate && (
                            <span style={{ fontSize: '0.75rem', color: '#0284c7', marginTop: '2px', display: 'block' }}>
                              Display: {formatDateToDisplay(editingEvent.startDate)}
                            </span>
                          )}
                        </label>
                        <label style={{ flex: 1, margin: 0 }}>
                          <span style={{ display: 'block', fontSize: '0.85rem', fontWeight: '600', color: '#475569', marginBottom: '4px' }}>
                            Date To *
                          </span>
                          <input 
                            type="date" 
                            value={editingEvent.endDate || ''}
                            onChange={(e) => setEditingEvent({ ...editingEvent, endDate: e.target.value })}
                            required
                            style={{ width: '100%', padding: '8px 10px', border: '1px solid #cbd5e1', borderRadius: '6px', fontSize: '0.9rem' }}
                          />
                          {editingEvent.endDate && (
                            <span style={{ fontSize: '0.75rem', color: '#0284c7', marginTop: '2px', display: 'block' }}>
                              Display: {formatDateToDisplay(editingEvent.endDate)}
                            </span>
                          )}
                        </label>
                      </div>
                    </div>

                    {/* Always-Visible Pinned Footer */}
                    <div style={{
                      display: 'flex',
                      gap: '10px',
                      padding: '12px 20px',
                      borderTop: '1px solid #e2e8f0',
                      justifyContent: 'flex-end',
                      background: '#f8fafc',
                      flexShrink: 0
                    }}>
                      <button 
                        type="button" 
                        onClick={() => setEditingEvent(null)}
                        style={{ background: '#ffffff', border: '1px solid #cbd5e1', padding: '9px 18px', borderRadius: '6px', cursor: 'pointer', color: '#475569', fontWeight: '600', fontSize: '0.88rem' }}
                      >
                        Cancel
                      </button>
                      <button 
                        type="submit" 
                        className="btn"
                        style={{ background: '#0284c7', padding: '9px 22px', borderRadius: '6px', fontWeight: 'bold', fontSize: '0.88rem' }}
                      >
                        Save Changes
                      </button>
                    </div>
                  </form>
                </div>
              </div>,
              document.body
            )}

            {/* STANDEE PREVIEW & TEAM SHARING MODAL */}
            {standeeEvent && (
              <ConferenceStandeeModal 
                event={standeeEvent} 
                onClose={() => setStandeeEvent(null)} 
                adminFetch={adminFetch}
                logoUrl={siteData.logo || '/images/assets/logo.png'}
              />
            )}

            {/* DOCTOR MAILER NOTIFICATION BOX MODAL */}
            {showMailerModal && (
              <DoctorMailerModal 
                visitors={filteredVisitors}
                selectedIds={selectedVisitors}
                onClose={() => setShowMailerModal(false)}
                adminFetch={adminFetch}
              />
            )}

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', flexWrap: 'wrap', gap: '0.5rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
                <h3 style={{ margin: 0, fontSize: "1.15rem", fontWeight: "700", borderBottom: "none", paddingBottom: 0, whiteSpace: "nowrap" }}>
                  Conference Visitors ({filteredVisitors.length})
                </h3>
                {selectedVisitors.length > 0 && (
                  <button 
                    className="btn" 
                    type="button"
                    onClick={handleBulkDeleteVisitors} 
                    style={{ background: "#ef4444", padding: "5px 10px", fontSize: "0.8rem", whiteSpace: "nowrap", borderRadius: "6px" }}
                    title="Delete selected doctors"
                  >
                    🗑 Delete ({selectedVisitors.length})
                  </button>
                )}
                {selectedVisitors.length > 0 && (
                  <button 
                    className="btn" 
                    type="button"
                    onClick={handleBulkAssignConference} 
                    style={{ background: "#3b82f6", padding: "5px 10px", fontSize: "0.8rem", whiteSpace: "nowrap", borderRadius: "6px" }}
                    title="Assign selected doctors to a conference"
                  >
                    🏷 Assign Conf. ({selectedVisitors.length})
                  </button>
                )}
                <button 
                  className="btn" 
                  type="button" 
                  onClick={() => setShowMailerModal(true)} 
                  style={{ background: "#0284c7", padding: "5px 11px", fontSize: "0.8rem", whiteSpace: "nowrap", borderRadius: "6px", display: "flex", alignItems: "center", gap: "5px", fontWeight: "600" }} 
                  title="Send personalized emails and study materials to doctors"
                >
                  ✉️ Doctor Mailer {selectedVisitors.length > 0 ? `(${selectedVisitors.length})` : `(All ${filteredVisitors.length})`}
                </button>
              </div>

              <div style={{ display: "flex", gap: "0.4rem", alignItems: "center", justifyContent: "flex-end", position: "relative" }} ref={downloadDropdownRef}>
                <div style={{ position: "relative" }}>
                  <button 
                    className="btn" 
                    type="button"
                    onClick={() => setShowDownloadDropdown(prev => !prev)} 
                    style={{ 
                      background: "#0f766e", 
                      padding: "5px 11px", 
                      fontSize: "0.8rem", 
                      whiteSpace: "nowrap", 
                      borderRadius: "6px", 
                      display: "flex", 
                      alignItems: "center", 
                      gap: "5px", 
                      fontWeight: "600",
                      cursor: "pointer"
                    }}
                    title="Download visitor details in Excel (.xlsx) or CSV format"
                  >
                    📥 Download ▾
                  </button>

                  {showDownloadDropdown && (
                    <div 
                      style={{
                        position: "absolute",
                        top: "calc(100% + 5px)",
                        right: 0,
                        background: "#ffffff",
                        borderRadius: "8px",
                        boxShadow: "0 10px 25px -5px rgba(0, 0, 0, 0.18), 0 8px 10px -6px rgba(0, 0, 0, 0.1)",
                        border: "1px solid #cbd5e1",
                        zIndex: 1000,
                        minWidth: "205px",
                        overflow: "hidden"
                      }}
                    >
                      <button 
                        type="button"
                        onClick={() => {
                          setShowDownloadDropdown(false);
                          exportVisitorsToExcel(filteredVisitors, filterConference);
                        }}
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: "10px",
                          width: "100%",
                          padding: "10px 14px",
                          background: "transparent",
                          border: "none",
                          borderBottom: "1px solid #f1f5f9",
                          textAlign: "left",
                          fontSize: "0.83rem",
                          color: "#0f172a",
                          fontWeight: "600",
                          cursor: "pointer"
                        }}
                        onMouseEnter={(e) => e.currentTarget.style.backgroundColor = '#f8fafc'}
                        onMouseLeave={(e) => e.currentTarget.style.backgroundColor = 'transparent'}
                      >
                        <span style={{ fontSize: "1.1rem" }}>📊</span>
                        <div>
                          <div>Excel Spreadsheet</div>
                          <div style={{ fontSize: "0.72rem", color: "#64748b", fontWeight: "normal" }}>Format: .xlsx / .xls</div>
                        </div>
                      </button>

                      <button 
                        type="button"
                        onClick={() => {
                          setShowDownloadDropdown(false);
                          const headers = ['Conference', 'State', 'City', 'Name', 'Email', 'Phone', 'Hospital Attached', 'Address', 'Date'];
                          const csvRows = [headers.join(',')];
                          filteredVisitors.forEach(v => {
                            csvRows.push([
                              `"${v.conferenceName || 'N/A'}"`, 
                              `"${v.state || 'N/A'}"`, 
                              `"${v.city || 'N/A'}"`, 
                              `"${v.name}"`, 
                              `"${v.email}"`, 
                              `"${v.phone}"`, 
                              `"${v.hospitalAttached}"`, 
                              `"${v.address}"`, 
                              `"${formatDateToDisplay(v.createdAt)}"`
                            ].join(','));
                          });
                          const blob = new Blob(['\uFEFF' + csvRows.join('\n')], { type: 'text/csv;charset=utf-8;' });
                          const url = window.URL.createObjectURL(blob);
                          const a = document.createElement('a');
                          a.href = url;
                          a.download = `Conference_Visitors${filterConference ? '_' + filterConference : ''}.csv`;
                          a.click();
                          window.URL.revokeObjectURL(url);
                        }}
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: "10px",
                          width: "100%",
                          padding: "10px 14px",
                          background: "transparent",
                          border: "none",
                          textAlign: "left",
                          fontSize: "0.83rem",
                          color: "#0f172a",
                          fontWeight: "600",
                          cursor: "pointer"
                        }}
                        onMouseEnter={(e) => e.currentTarget.style.backgroundColor = '#f8fafc'}
                        onMouseLeave={(e) => e.currentTarget.style.backgroundColor = 'transparent'}
                      >
                        <span style={{ fontSize: "1.1rem" }}>📄</span>
                        <div>
                          <div>CSV Spreadsheet</div>
                          <div style={{ fontSize: "0.72rem", color: "#64748b", fontWeight: "normal" }}>Format: .csv</div>
                        </div>
                      </button>
                    </div>
                  )}
                </div>

                <button className="btn" onClick={fetchAdminData} disabled={loadingList} style={{ padding: "6px 12px", fontSize: "0.82rem", whiteSpace: "nowrap", borderRadius: "6px" }}>
                  {loadingList ? 'Refreshing...' : '🔄 Refresh'}
                </button>
              </div>
            </div>

            <div style={{ background: '#ffffff', border: '1px solid #cbd5e1', borderRadius: '8px', display: 'flex', gap: '1rem', padding: '1rem', marginBottom: '1.25rem', alignItems: 'flex-end', flexWrap: 'wrap', boxShadow: '0 2px 4px rgba(0,0,0,0.04)' }}>
              <label style={{ margin: 0, flex: 1, minWidth: '200px' }}>
                <span style={{ fontSize: '0.85rem', fontWeight: '700', color: '#0f172a' }}>Filter by Conference:</span>
                <select value={filterConference} onChange={(e) => setFilterConference(e.target.value)} style={{ width: '100%', padding: '8px 10px', border: '1px solid #cbd5e1', borderRadius: '6px', color: '#0f172a', background: '#ffffff', fontWeight: '500' }}>
                  <option value="">All Conferences</option>
                  {uniqueConferences.map(c => <option key={c} value={c}>{c}</option>)}
                </select>
              </label>
              <label style={{ margin: 0, flex: 1, minWidth: '150px' }}>
                <span style={{ fontSize: '0.85rem', fontWeight: '700', color: '#0f172a' }}>Date From:</span>
                <input type="date" value={filterDateFrom} onChange={(e) => setFilterDateFrom(e.target.value)} style={{ width: '100%', padding: '8px 10px', border: '1px solid #cbd5e1', borderRadius: '6px', color: '#0f172a', background: '#ffffff' }} />
              </label>
              <label style={{ margin: 0, flex: 1, minWidth: '150px' }}>
                <span style={{ fontSize: '0.85rem', fontWeight: '700', color: '#0f172a' }}>Date To:</span>
                <input type="date" value={filterDateTo} onChange={(e) => setFilterDateTo(e.target.value)} style={{ width: '100%', padding: '8px 10px', border: '1px solid #cbd5e1', borderRadius: '6px', color: '#0f172a', background: '#ffffff' }} />
              </label>
              <button onClick={() => { setFilterConference(''); setFilterDateFrom(''); setFilterDateTo(''); }} style={{ padding: '8px 16px', background: '#f1f5f9', border: '1px solid #cbd5e1', borderRadius: '6px', cursor: 'pointer', color: '#0f172a', fontWeight: '700' }}>Clear Filters</button>
            </div>

            {filteredVisitors.length === 0 ? (
              <p style={{ color: '#475569', fontWeight: '500' }}>No visitors found matching your criteria.</p>
            ) : (
              <div style={{ overflowX: "auto", width: "100%", maxWidth: "100%", WebkitOverflowScrolling: "touch", border: "1px solid #cbd5e1", borderRadius: "8px", boxShadow: "0 4px 6px -1px rgba(0,0,0,0.05)" }}>
                <table style={{ width: "100%", borderCollapse: "collapse", textAlign: "left", background: "white", minWidth: "980px" }}>
                  <thead style={{ background: '#1e3a8a', color: '#ffffff' }}>
                    <tr>
                      <th style={{ padding: '12px 10px', border: '1px solid #3b82f6', color: '#ffffff', textAlign: 'center', width: '40px' }}>
                        <input 
                          type="checkbox" 
                          checked={selectedVisitors.length === filteredVisitors.length && filteredVisitors.length > 0}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setSelectedVisitors(filteredVisitors.map(v => v.id));
                            } else {
                              setSelectedVisitors([]);
                            }
                          }}
                        />
                      </th>
                      <th style={{ padding: '12px 14px', border: '1px solid #3b82f6', color: '#ffffff', fontWeight: 'bold', fontSize: '0.84rem', letterSpacing: '0.5px' }}>DATE</th>
                      <th style={{ padding: '12px 14px', border: '1px solid #3b82f6', color: '#ffffff', fontWeight: 'bold', fontSize: '0.84rem', letterSpacing: '0.5px' }}>CONFERENCE</th>
                      <th style={{ padding: '12px 14px', border: '1px solid #3b82f6', color: '#ffffff', fontWeight: 'bold', fontSize: '0.84rem', letterSpacing: '0.5px' }}>STATE</th>
                      <th style={{ padding: '12px 14px', border: '1px solid #3b82f6', color: '#ffffff', fontWeight: 'bold', fontSize: '0.84rem', letterSpacing: '0.5px' }}>CITY</th>
                      <th style={{ padding: '12px 14px', border: '1px solid #3b82f6', color: '#ffffff', fontWeight: 'bold', fontSize: '0.84rem', letterSpacing: '0.5px' }}>NAME</th>
                      <th style={{ padding: '12px 14px', border: '1px solid #3b82f6', color: '#ffffff', fontWeight: 'bold', fontSize: '0.84rem', letterSpacing: '0.5px' }}>EMAIL</th>
                      <th style={{ padding: '12px 14px', border: '1px solid #3b82f6', color: '#ffffff', fontWeight: 'bold', fontSize: '0.84rem', letterSpacing: '0.5px' }}>PHONE</th>
                      <th style={{ padding: '12px 14px', border: '1px solid #3b82f6', color: '#ffffff', fontWeight: 'bold', fontSize: '0.84rem', letterSpacing: '0.5px' }}>HOSPITAL</th>
                      <th style={{ padding: '12px 14px', border: '1px solid #3b82f6', color: '#ffffff', fontWeight: 'bold', fontSize: '0.84rem', letterSpacing: '0.5px' }}>ADDRESS</th>
                      <th style={{ padding: '12px 14px', border: '1px solid #3b82f6', color: '#ffffff', fontWeight: 'bold', fontSize: '0.84rem', letterSpacing: '0.5px', textAlign: 'center' }}>ACTIONS</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredVisitors.map((v, idx) => (
                      <tr key={v.id} style={{ background: selectedVisitors.includes(v.id) ? '#e0f2fe' : (idx % 2 === 0 ? '#ffffff' : '#f8fafc') }}>
                        <td style={{ padding: '12px 10px', border: '1px solid #cbd5e1', textAlign: 'center' }}>
                          <input 
                            type="checkbox" 
                            checked={selectedVisitors.includes(v.id)}
                            onChange={(e) => {
                              if (e.target.checked) setSelectedVisitors([...selectedVisitors, v.id]);
                              else setSelectedVisitors(selectedVisitors.filter(id => id !== v.id));
                            }}
                          />
                        </td>
                        <td style={{ padding: '12px 14px', border: '1px solid #cbd5e1', whiteSpace: 'nowrap', fontWeight: '600', color: '#0f172a' }}>{formatDateToDisplay(v.createdAt)}</td>
                        {editingVisitorId === v.id ? (
                          <>
                            <td style={{ padding: '8px', border: '1px solid #cbd5e1' }}><input value={editVisitorData.conferenceName || ''} onChange={e => setEditVisitorData({...editVisitorData, conferenceName: e.target.value})} style={{ width: '100%', padding: '6px', border: '1px solid #94a3b8', borderRadius: '4px' }} /></td>
                            <td style={{ padding: '8px', border: '1px solid #cbd5e1' }}><input value={editVisitorData.state || ''} onChange={e => setEditVisitorData({...editVisitorData, state: e.target.value})} style={{ width: '100%', padding: '6px', border: '1px solid #94a3b8', borderRadius: '4px' }} /></td>
                            <td style={{ padding: '8px', border: '1px solid #cbd5e1' }}><input value={editVisitorData.city || ''} onChange={e => setEditVisitorData({...editVisitorData, city: e.target.value})} style={{ width: '100%', padding: '6px', border: '1px solid #94a3b8', borderRadius: '4px' }} /></td>
                            <td style={{ padding: '8px', border: '1px solid #cbd5e1' }}><input value={editVisitorData.name || ''} onChange={e => setEditVisitorData({...editVisitorData, name: e.target.value})} style={{ width: '100%', padding: '6px', border: '1px solid #94a3b8', borderRadius: '4px' }} /></td>
                            <td style={{ padding: '8px', border: '1px solid #cbd5e1' }}><input value={editVisitorData.email || ''} onChange={e => setEditVisitorData({...editVisitorData, email: e.target.value})} style={{ width: '100%', padding: '6px', border: '1px solid #94a3b8', borderRadius: '4px' }} /></td>
                            <td style={{ padding: '8px', border: '1px solid #cbd5e1' }}><input value={editVisitorData.phone || ''} onChange={e => setEditVisitorData({...editVisitorData, phone: e.target.value})} style={{ width: '100%', padding: '6px', border: '1px solid #94a3b8', borderRadius: '4px' }} /></td>
                            <td style={{ padding: '8px', border: '1px solid #cbd5e1' }}><input value={editVisitorData.hospitalAttached || ''} onChange={e => setEditVisitorData({...editVisitorData, hospitalAttached: e.target.value})} style={{ width: '100%', padding: '6px', border: '1px solid #94a3b8', borderRadius: '4px' }} /></td>
                            <td style={{ padding: '8px', border: '1px solid #cbd5e1' }}><input value={editVisitorData.address || ''} onChange={e => setEditVisitorData({...editVisitorData, address: e.target.value})} style={{ width: '100%', padding: '6px', border: '1px solid #94a3b8', borderRadius: '4px' }} /></td>
                          </>
                        ) : (
                          <>
                            <td style={{ padding: '12px 14px', border: '1px solid #cbd5e1', color: '#0f172a', fontWeight: '500' }}>{v.conferenceName || 'N/A'}</td>
                            <td style={{ padding: '12px 14px', border: '1px solid #cbd5e1', color: '#0f172a', fontWeight: '500' }}>{v.state || 'N/A'}</td>
                            <td style={{ padding: '12px 14px', border: '1px solid #cbd5e1', color: '#0f172a', fontWeight: '500' }}>{v.city || 'N/A'}</td>
                            <td style={{ padding: '12px 14px', border: '1px solid #cbd5e1', fontWeight: '700', color: '#0f172a' }}>{v.name}</td>
                            <td style={{ padding: '12px 14px', border: '1px solid #cbd5e1', color: '#0f172a' }}>{v.email}</td>
                            <td style={{ padding: '12px 14px', border: '1px solid #cbd5e1', color: '#0f172a', fontWeight: '600' }}>{v.phone}</td>
                            <td style={{ padding: '12px 14px', border: '1px solid #cbd5e1', color: '#0f172a' }}>{v.hospitalAttached}</td>
                            <td style={{ padding: '12px 14px', border: '1px solid #cbd5e1', color: '#0f172a' }}>{v.address}</td>
                          </>
                        )}
                        <td style={{ padding: '12px 14px', border: '1px solid #cbd5e1', textAlign: 'center' }}>
                          <div style={{ display: 'flex', gap: '8px', justifyContent: 'center' }}>
                            {editingVisitorId === v.id ? (
                              <>
                                <button onClick={() => handleSaveVisitorEdit(v.id)} style={{ background: '#10b981', color: 'white', border: 'none', padding: '6px 10px', borderRadius: '4px', cursor: 'pointer', fontWeight: 'bold' }} title="Save">💾</button>
                                <button onClick={() => setEditingVisitorId(null)} style={{ background: '#64748b', color: 'white', border: 'none', padding: '6px 10px', borderRadius: '4px', cursor: 'pointer', fontWeight: 'bold' }} title="Cancel">❌</button>
                              </>
                            ) : (
                              <>
                                <button onClick={() => { setEditingVisitorId(v.id); setEditVisitorData(v); }} style={{ background: '#f1f5f9', border: '1px solid #cbd5e1', borderRadius: '4px', padding: '5px 8px', cursor: 'pointer', fontSize: '0.9rem' }} title="Edit">✏️</button>
                                <button onClick={() => deleteVisitor(v.id)} style={{ background: '#fee2e2', border: '1px solid #fca5a5', borderRadius: '4px', padding: '5px 8px', cursor: 'pointer', fontSize: '0.9rem' }} title="Delete">🗑</button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

      </div>
    </div>
  );
}

export default Admin;
