// school-dashboard/src/smsAuthService.js
// Handles phone number normalization, verification, and OTP dispatch via SMSEthiopia gateway.

const EDGE_FUNCTION_URL = 'https://fxdwnkljtwaotvuuhytb.supabase.co/functions/v1/sms-otp';

/**
 * Clean & normalize Ethiopian phone number
 * Handles 09..., 07..., +251..., 251... -> 2519... or 2517...
 */
export const normalizeEthiopianPhone = (rawPhone) => {
  if (!rawPhone) return '';
  let clean = rawPhone.toString().trim().replace(/[\s\-\(\)\+]/g, '');
  if (clean.startsWith('0')) {
    clean = '251' + clean.substring(1);
  } else if ((clean.startsWith('9') || clean.startsWith('7')) && clean.length === 9) {
    clean = '251' + clean;
  }
  return clean;
};

/**
 * Format phone to standard 09xxxxxxxx or 07xxxxxxxx display format
 */
export const formatDisplayPhone = (rawPhone) => {
  const normalized = normalizeEthiopianPhone(rawPhone);
  if (normalized.startsWith('251') && normalized.length === 12) {
    return '0' + normalized.substring(3);
  }
  return rawPhone || '';
};

/**
 * Mask phone number for security display: e.g. 09•••5678
 */
export const maskPhoneNumber = (rawPhone) => {
  const display = formatDisplayPhone(rawPhone);
  if (display.length >= 10) {
    return display.slice(0, 2) + '•••' + display.slice(-4);
  }
  return display;
};

/**
 * Validates if the phone number is a valid Ethio Telecom (09...) or Safaricom (07...) number
 */
export const isValidEthiopianPhone = (rawPhone) => {
  const normalized = normalizeEthiopianPhone(rawPhone);
  return /^251[97]\d{8}$/.test(normalized);
};

/**
 * Request a 6-digit OTP code sent via SMSEthiopia gateway
 * @param {string} phone
 * @returns {Promise<{ success: boolean, message: string, cooldownSeconds?: number, devOtp?: string, warning?: string }>}
 */
export const sendSmsOtp = async (phone) => {
  try {
    const normalized = normalizeEthiopianPhone(phone);
    if (!isValidEthiopianPhone(normalized)) {
      return {
        success: false,
        message: 'እባክዎ ትክክለኛ የኢትዮጵያ ስልክ ቁጥር ያስገቡ (ለምሳሌ 0912345678 ወይም 0712345678)',
      };
    }

    const response = await fetch(EDGE_FUNCTION_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        action: 'send',
        phone: normalized,
      }),
    });

    const data = await response.json();

    if (!response.ok && !data.success) {
      return {
        success: false,
        message: data.message || 'ማረጋገጫ ኮድ መላክ አልተቻለም። እባክዎ እንደገና ይሞክሩ።',
        cooldownSeconds: data.cooldownSeconds || 60,
        error: data.error,
      };
    }

    return {
      success: true,
      message: data.message || 'የማረጋገጫ ኮድ በ SMS ተልኳል!',
      phone: normalized,
      localPhone: formatDisplayPhone(normalized),
      maskedPhone: maskPhoneNumber(normalized),
    };
  } catch (err) {
    console.error('sendSmsOtp network error:', err);
    return {
      success: false,
      message: 'የኔትወርክ ግንኙነት ችግር አጋጥሟል። እባክዎ ኢንተርኔትዎን ያረጋግጡ።',
    };
  }
};

/**
 * Verify submitted 6-digit OTP code against server session
 * @param {string} phone
 * @param {string} otp
 * @returns {Promise<{ success: boolean, message: string }>}
 */
export const verifySmsOtp = async (phone, otp) => {
  try {
    const normalized = normalizeEthiopianPhone(phone);
    const cleanOtp = (otp || '').toString().trim();

    if (!cleanOtp || cleanOtp.length !== 6) {
      return {
        success: false,
        message: 'እባክዎ ባለ 6 ድጂት ማረጋገጫ ኮድ ያስገቡ።',
      };
    }

    const response = await fetch(EDGE_FUNCTION_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        action: 'verify',
        phone: normalized,
        otp: cleanOtp,
      }),
    });

    const data = await response.json();

    if (!response.ok || !data.success) {
      return {
        success: false,
        message: data.message || 'የተሳሳተ የማረጋገጫ ኮድ ነው ወይም ጊዜው አልፏል። እባክዎ እንደገና ይሞክሩ።',
        attemptsRemaining: data.attemptsRemaining,
      };
    }

    return {
      success: true,
      message: data.message || 'ስልክ ቁጥርዎ በተሳካ ሁኔታ ተረጋግጧል!',
      phone: normalized,
    };
  } catch (err) {
    console.error('verifySmsOtp network error:', err);
    return {
      success: false,
      message: 'የኔትወርክ ችግር አጋጥሟል። እባክዎ እንደገና ይሞክሩ።',
    };
  }
};
