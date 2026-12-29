/**
 * PII Redaction (Section 8):
 * Runs BEFORE calling Google Gemini/Gemma APIs and BEFORE writing logs.
 * Redacts student IDs (MSV), emails, phone numbers, CCCD/CMND, and bank account numbers.
 */

export type PiiKind = 'email' | 'phone' | 'cccd' | 'student_id' | 'bank_account';

export interface RedactionResult {
  redactedText: string;
  hadPii: boolean;
  kinds: PiiKind[];
}

// Official HUP emergency/office phone numbers explicitly published in the handbook
const OFFICIAL_HUP_PHONES = new Set(['02439336467', '02438254539']);

export function redactPii(input: string): RedactionResult {
  let text = String(input || '').normalize('NFC');
  const kinds = new Set<PiiKind>();

  // 1. Emails
  text = text.replace(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g, () => {
    kinds.add('email');
    return '[ĐÃ_CHE_EMAIL]';
  });

  // 2. Bank account numbers (explicit context or known school account format)
  text = text.replace(/\b1600\.?2888\.?66\b/g, () => {
    kinds.add('bank_account');
    return '[ĐÃ_CHE_STK]';
  });
  text = text.replace(
    /((?:số\s+tài\s+khoản|so\s+tai\s+khoan|stk|tài\s+khoản|tai\s+khoan)\s*[:#-]?\s*)(\d[\d.\-\s]{6,18}\d)/gi,
    (_m, prefix) => {
      kinds.add('bank_account');
      return `${prefix}[ĐÃ_CHE_STK]`;
    }
  );

  // 3. CCCD / CMND (12 digits anywhere or 9-12 digits after CCCD/CMND keyword)
  text = text.replace(
    /((?:cccd|cmnd|căn\s+cước|can\s+cuoc|chứng\s+minh\s+nhân\s+dân)\s*[:#-]?\s*)(\d{9,12})\b/gi,
    (_m, prefix) => {
      kinds.add('cccd');
      return `${prefix}[ĐÃ_CHE_CCCD]`;
    }
  );
  text = text.replace(/\b\d{12}\b/g, () => {
    kinds.add('cccd');
    return '[ĐÃ_CHE_CCCD]';
  });

  // 4. Vietnamese phone numbers (+84 / 03 / 05 / 07 / 08 / 09 + 8 digits, or landline)
  text = text.replace(
    /(?:\+84|84|0)(?:[\s.-]?\d){8,10}\b/g,
    (match) => {
      const digits = match.replace(/\D/g, '');
      if (OFFICIAL_HUP_PHONES.has(digits)) return match;
      // Only redact valid VN mobile (10 digits starting 03/05/07/08/09 or 11 starting 84) or landline (10-11 digits starting 02)
      const isMobile = /^(0[35789]\d{8}|84[35789]\d{8})$/.test(digits);
      const isLandline = /^02\d{8,9}$/.test(digits);
      if (!isMobile && !isLandline) return match;
      kinds.add('phone');
      return '[ĐÃ_CHE_SDT]';
    }
  );

  // 5. Student IDs (MSV2301001, "mã sinh viên 2301001", or standalone 7-8 digit HUP student codes like 2301001)
  text = text.replace(
    /((?:msv|mã\s*sv|ma\s*sv|mã\s*sinh\s*viên|ma\s*sinh\s*vien)\s*[:#-]?\s*)([A-Za-z0-9]{5,12})\b/gi,
    (_m, prefix) => {
      kinds.add('student_id');
      return `${prefix}[ĐÃ_CHE_MSV]`;
    }
  );
  text = text.replace(/\bMSV\d{5,10}\b/gi, () => {
    kinds.add('student_id');
    return '[ĐÃ_CHE_MSV]';
  });
  // Standalone 7-digit HUP student code pattern (e.g., 1901001..2999999) — avoid matching tuition like 100.000
  text = text.replace(/(?<![.\d])\b(1[5-9]|2[0-9])\d{5}\b(?![.\d])/g, () => {
    kinds.add('student_id');
    return '[ĐÃ_CHE_MSV]';
  });

  return {
    redactedText: text,
    hadPii: kinds.size > 0,
    kinds: Array.from(kinds),
  };
}
