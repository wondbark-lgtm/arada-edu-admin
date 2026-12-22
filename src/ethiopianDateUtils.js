/**
 * Ethiopian Calendar Utilities (EC / ዓ.ም)
 * Shared utilities for tuition, invoices, penalties, and receipts.
 */

export const ETHIOPIAN_MONTHS = [
  '',
  'መስከረም', 'ጥቅምት', 'ኅዳር', 'ታኅሣሥ', 'ጥር', 'የካቲት',
  'መጋቢት', 'ሚያዝያ', 'ግንቦት', 'ሰኔ', 'ሐምሌ', 'ነሐሴ', 'ጳጉሜን'
];

export const ETHIOPIAN_ACADEMIC_MONTHS = [
  'መስከረም', 'ጥቅምት', 'ኅዳር', 'ታኅሣሥ', 'ጥር', 'የካቲት',
  'መጋቢት', 'ሚያዝያ', 'ግንቦት', 'ሰኔ'
];

/**
 * Converts any Date, timestamp, or date string to an Ethiopian Calendar date object.
 * @param {Date|number|string|object} date 
 * @returns {{ year: number, month: number, day: number, monthName: string, formatted: string, amharicFormatted: string }}
 */
export function getEthiopianDate(date = new Date()) {
  let d;
  if (!date) {
    d = new Date();
  } else if (date?.toDate && typeof date.toDate === 'function') {
    d = date.toDate();
  } else if (date?.seconds) {
    d = new Date(date.seconds * 1000);
  } else if (typeof date === 'string' || typeof date === 'number') {
    d = new Date(date);
  } else {
    d = date;
  }

  if (isNaN(d.getTime())) {
    d = new Date();
  }

  // 1. Primary engine: Modern Intl with ethiopic calendar
  try {
    const formatter = new Intl.DateTimeFormat('en-US-u-ca-ethiopic', {
      year: 'numeric',
      month: 'numeric',
      day: 'numeric'
    });
    const parts = formatter.formatToParts(d);
    let ethYear = 2018;
    let ethMonth = 1;
    let ethDay = 1;

    parts.forEach(p => {
      if (p.type === 'year') ethYear = parseInt(p.value, 10);
      if (p.type === 'month') ethMonth = parseInt(p.value, 10);
      if (p.type === 'day') ethDay = parseInt(p.value, 10);
    });

    const monthName = ETHIOPIAN_MONTHS[ethMonth] || 'መስከረም';

    return {
      year: ethYear,
      month: ethMonth,
      day: ethDay,
      monthName,
      formatted: `${ethDay}/${String(ethMonth).padStart(2, '0')}/${ethYear} ዓ.ም`,
      amharicFormatted: `${monthName} ${ethDay}፣ ${ethYear} ዓ.ም`
    };
  } catch {
    // 2. Mathematical JDN Fallback
    const gYear = d.getFullYear();
    const gMonth = d.getMonth() + 1;
    const gDay = d.getDate();

    const a = Math.floor((14 - gMonth) / 12);
    const y = gYear + 4800 - a;
    const m = gMonth + 12 * a - 3;
    const jdn = gDay + Math.floor((153 * m + 2) / 5) + 365 * y + Math.floor(y / 4) - Math.floor(y / 100) + Math.floor(y / 400) - 32045;

    const r = (jdn - 1723856) % 1461;
    const n = (r % 365) + 365 * Math.floor(r / 1460);
    const ethYear = 4 * Math.floor((jdn - 1723856) / 1461) + Math.floor(r / 365) - Math.floor(r / 1460);
    const ethMonth = Math.floor(n / 30) + 1;
    const ethDay = (n % 30) + 1;
    const monthName = ETHIOPIAN_MONTHS[ethMonth] || 'መስከረም';

    return {
      year: ethYear,
      month: ethMonth,
      day: ethDay,
      monthName,
      formatted: `${ethDay}/${String(ethMonth).padStart(2, '0')}/${ethYear} ዓ.ም`,
      amharicFormatted: `${monthName} ${ethDay}፣ ${ethYear} ዓ.ም`
    };
  }
}

/**
 * Returns current Ethiopian Day of the Month (1-30).
 */
export function getCurrentEthDay() {
  return getEthiopianDate().day;
}

/**
 * Returns current Ethiopian Month Name (e.g. 'መስከረም').
 */
export function getCurrentEthMonthName() {
  return getEthiopianDate().monthName;
}

/**
 * Returns formatted Ethiopian Date string.
 */
export function formatEthDate(date, full = false) {
  const eth = getEthiopianDate(date);
  return full ? eth.amharicFormatted : eth.formatted;
}
