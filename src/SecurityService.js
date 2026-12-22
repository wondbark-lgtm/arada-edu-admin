import CryptoJS from 'crypto-js';

const SESSION_SECRET = 'arada_edu_secure_hmac_secret_2026_x79k4m2';
const DEFAULT_SALT = 'arada_edu_pin_salt_v1';

export const SecurityService = {
  generateSecurePin: (length = 6) => {
    const min = Math.pow(10, length - 1);
    const max = Math.pow(10, length) - 1;
    return Math.floor(min + Math.random() * (max - min + 1)).toString();
  },

  hashPin: (pin, salt = '') => {
    if (!pin) return '';
    const cleanPin = String(pin).trim();
    const cleanSalt = String(salt || DEFAULT_SALT).trim();
    return CryptoJS.SHA256(`${cleanPin}:${cleanSalt}`).toString();
  },

  verifyPin: (inputPin, storedHash, storedLegacyPin = null, salt = '') => {
    if (!inputPin) return { valid: false, isLegacy: false };
    const cleanInput = String(inputPin).trim();

    if (storedHash) {
      const computedHash = SecurityService.hashPin(cleanInput, salt);
      if (computedHash === storedHash) {
        return { valid: true, isLegacy: false };
      }
      const defaultHash = SecurityService.hashPin(cleanInput, DEFAULT_SALT);
      if (defaultHash === storedHash) {
        return { valid: true, isLegacy: false };
      }
    }

    if (storedLegacyPin && String(storedLegacyPin).trim() === cleanInput) {
      return { valid: true, isLegacy: true };
    }

    return { valid: false, isLegacy: false };
  },

  isAccountLocked: (userData) => {
    if (!userData || !userData.accountLockedUntil) return { locked: false, remainingMinutes: 0 };
    const lockExpiresAt = typeof userData.accountLockedUntil === 'number'
      ? userData.accountLockedUntil
      : new Date(userData.accountLockedUntil).getTime();
    if (Date.now() < lockExpiresAt) {
      const remainingMinutes = Math.max(1, Math.ceil((lockExpiresAt - Date.now()) / 60000));
      return { locked: true, remainingMinutes };
    }
    return { locked: false, remainingMinutes: 0 };
  },

  signSession: (sessionData) => {
    if (!sessionData || typeof sessionData !== 'object') return null;
    const payload = `${sessionData.userId || ''}:${sessionData.role || ''}:${sessionData.schoolId || ''}:${sessionData.timestamp || ''}`;
    const signature = CryptoJS.HmacSHA256(payload, SESSION_SECRET).toString();
    return {
      ...sessionData,
      _sig: signature,
    };
  },

  verifySession: (sessionData) => {
    if (!sessionData || !sessionData._sig) return false;
    const payload = `${sessionData.userId || ''}:${sessionData.role || ''}:${sessionData.schoolId || ''}:${sessionData.timestamp || ''}`;
    const expected = CryptoJS.HmacSHA256(payload, SESSION_SECRET).toString();
    return sessionData._sig === expected;
  },
};

export default SecurityService;
