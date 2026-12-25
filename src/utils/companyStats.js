import { useState, useEffect, useRef } from 'react';

export const FOUNDING_YEAR = 2021;
export const PATIENTS_BASELINE = 30000;
export const PATIENTS_ANCHOR = { year: 2026, month: 12, day: 25 };
export const BASE_DAILY_PATIENTS = 20;
export const MONTHLY_DAILY_RATE_INCREASE = 5;

const IST_OFFSET_MS = 330 * 60 * 1000; // UTC+05:30

/**
 * Returns { year, month (1-12), day (1-31) } in Asia/Kolkata (IST).
 */
export function getISTDateParts(date = new Date()) {
  const istDate = new Date(date.getTime() + IST_OFFSET_MS);
  return {
    year: istDate.getUTCFullYear(),
    month: istDate.getUTCMonth() + 1,
    day: istDate.getUTCDate(),
  };
}

/**
 * Returns milliseconds remaining until the next midnight in IST.
 */
export function getMsUntilNextISTMidnight(date = new Date()) {
  const istMs = date.getTime() + IST_OFFSET_MS;
  const msInDay = 24 * 60 * 60 * 1000;
  const msIntoDay = ((istMs % msInDay) + msInDay) % msInDay;
  return msInDay - msIntoDay;
}

/**
 * Returns years of experience since FOUNDING_YEAR, incrementing every Jan 1 (IST).
 */
export function getYearsOfExperience(date = new Date()) {
  const { year } = getISTDateParts(date);
  return Math.max(1, year - FOUNDING_YEAR);
}

/**
 * Returns the daily patient addition rate for the given date's month.
 * Dec 2026 = 20/day, Jan 2027 = 25/day, Feb 2027 = 30/day, etc.
 */
export function getDailyPatientRate(date = new Date()) {
  const { year, month } = getISTDateParts(date);
  const monthsSinceAnchor = Math.max(
    0,
    (year - PATIENTS_ANCHOR.year) * 12 + (month - PATIENTS_ANCHOR.month)
  );
  return BASE_DAILY_PATIENTS + monthsSinceAnchor * MONTHLY_DAILY_RATE_INCREASE;
}

function getDaysInMonth(year, month) {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/**
 * Computes total patients impacted as of `date` (IST), starting from
 * PATIENTS_BASELINE (30,000) on 2026-12-25 and adding daily increments that
 * increase by +5/day each calendar month.
 */
export function getPatientsImpacted(date = new Date()) {
  const today = getISTDateParts(date);
  const anchorIndex = PATIENTS_ANCHOR.year * 12 + PATIENTS_ANCHOR.month;
  const todayIndex = today.year * 12 + today.month;

  if (
    todayIndex < anchorIndex ||
    (todayIndex === anchorIndex && today.day <= PATIENTS_ANCHOR.day)
  ) {
    return PATIENTS_BASELINE;
  }

  if (todayIndex === anchorIndex) {
    const daysElapsed = today.day - PATIENTS_ANCHOR.day;
    return PATIENTS_BASELINE + daysElapsed * BASE_DAILY_PATIENTS;
  }

  let total = PATIENTS_BASELINE;

  // Remaining days in the anchor month (Dec 2026: days 26..31)
  const anchorMonthDays = getDaysInMonth(PATIENTS_ANCHOR.year, PATIENTS_ANCHOR.month);
  total += (anchorMonthDays - PATIENTS_ANCHOR.day) * BASE_DAILY_PATIENTS;

  // Full months strictly between anchor month and current month
  for (let idx = anchorIndex + 1; idx < todayIndex; idx += 1) {
    const year = Math.floor((idx - 1) / 12);
    const month = ((idx - 1) % 12) + 1;
    const monthsSinceAnchor = idx - anchorIndex;
    const rate = BASE_DAILY_PATIENTS + monthsSinceAnchor * MONTHLY_DAILY_RATE_INCREASE;
    total += getDaysInMonth(year, month) * rate;
  }

  // Days elapsed in the current month
  const currentMonthsSinceAnchor = todayIndex - anchorIndex;
  const currentRate =
    BASE_DAILY_PATIENTS + currentMonthsSinceAnchor * MONTHLY_DAILY_RATE_INCREASE;
  total += today.day * currentRate;

  return total;
}

export function formatPatientsImpacted(count) {
  return `${count.toLocaleString('en-IN')}+`;
}

/**
 * React hook returning live experience years and formatted patients impacted,
 * automatically refreshing at midnight IST.
 */
export function useCompanyStats() {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    let timerId;
    const scheduleNextMidnight = () => {
      const delay = getMsUntilNextISTMidnight(new Date()) + 1000;
      timerId = setTimeout(() => {
        setNow(new Date());
        scheduleNextMidnight();
      }, delay);
    };
    scheduleNextMidnight();
    return () => clearTimeout(timerId);
  }, []);

  const yearsOfExperience = getYearsOfExperience(now);
  const patientsCount = getPatientsImpacted(now);

  return {
    yearsOfExperience,
    yearsLabel: `${yearsOfExperience}+`,
    patientsCount,
    patientsLabel: formatPatientsImpacted(patientsCount),
    dailyPatientRate: getDailyPatientRate(now),
  };
}

/**
 * Animates a number from (target - offset) up to target on each page opening
 * once the attached ref enters the viewport (or immediately if no ref/IO).
 */
export function useSpinCounter(target, { offset = 800, durationMs = 1600 } = {}) {
  const startValue = Math.max(0, target - offset);
  const [displayValue, setDisplayValue] = useState(startValue);
  const [hasStarted, setHasStarted] = useState(false);
  const elementRef = useRef(null);

  useEffect(() => {
    const el = elementRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setHasStarted(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setHasStarted(true);
          observer.disconnect();
        }
      },
      // Wait until the number is well inside the viewport (not peeking below the banner)
      { rootMargin: '0px 0px -22% 0px', threshold: 1.0 }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!hasStarted) {
      setDisplayValue(Math.max(0, target - offset));
      return;
    }

    const from = Math.max(0, target - offset);
    const to = target;
    let rafId;
    let startTime = null;

    const step = (timestamp) => {
      if (startTime === null) startTime = timestamp;
      const elapsed = timestamp - startTime;
      const progress = Math.min(1, elapsed / durationMs);
      // Fast start, smooth deceleration into the final number
      const eased = 1 - Math.pow(1 - progress, 3);
      const current = Math.round(from + (to - from) * eased);
      setDisplayValue(current);

      if (progress < 1) {
        rafId = requestAnimationFrame(step);
      }
    };

    rafId = requestAnimationFrame(step);
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [hasStarted, target, offset, durationMs]);

  return { displayValue, elementRef };
}
