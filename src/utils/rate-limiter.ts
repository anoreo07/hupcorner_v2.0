export const RATE_LIMITS = {
  UPLOAD: { windowMs: 15 * 60 * 1000, max: 50 },
  // Each 4MB chunk calls /api/telegram/upload-proxy once (500MB = 125 chunks)
  UPLOAD_CHUNK: { windowMs: 15 * 60 * 1000, max: 400 },
  DOWNLOAD: { windowMs: 15 * 60 * 1000, max: 600 },
  SEARCH: { windowMs: 1 * 60 * 1000, max: 60 },
} as const;

const rateMap = new Map<string, { count: number; reset: number }>();

export function getClientIp(headers: Record<string, string | string[] | undefined>): string {
  const forwarded = headers['x-forwarded-for'];
  if (forwarded) {
    const ip = Array.isArray(forwarded) ? forwarded[0] : forwarded.split(',')[0];
    return ip?.trim() || 'unknown';
  }
  const realIp = headers['x-real-ip'];
  if (realIp) {
    return (Array.isArray(realIp) ? realIp[0] : realIp).trim() || 'unknown';
  }
  return 'unknown';
}

export function checkRateLimit(
  key: string,
  limit: { windowMs: number; max: number }
): { success: boolean; message?: string; resetTime: number } {
  const now = Date.now();

  // Opportunistic cleanup to prevent unbounded memory growth
  if (rateMap.size > 2000) {
    for (const [k, v] of rateMap.entries()) {
      if (now > v.reset) rateMap.delete(k);
    }
  }

  const entry = rateMap.get(key);

  if (!entry || now > entry.reset) {
    rateMap.set(key, { count: 1, reset: now + limit.windowMs });
    return { success: true, resetTime: now + limit.windowMs };
  }

  entry.count += 1;

  if (entry.count > limit.max) {
    const retryAfter = Math.ceil((entry.reset - now) / 1000);
    return {
      success: false,
      message: `Rate limit exceeded. Try again in ${retryAfter} seconds.`,
      resetTime: entry.reset,
    };
  }

  return { success: true, resetTime: entry.reset };
}
