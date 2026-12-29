import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import type { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdmin } from '../supabaseAdmin';
import { getNextVietnamMidnightIso, getVietnamDateString } from './config';
import type { ChatbotActor } from './auth';

export const GUEST_COOKIE_NAME = 'hup_chat_guest';
export const MAX_REQUESTS_PER_MINUTE = 5;
export const MAX_REQUESTS_PER_DAY_TOTAL = 30;
export const RESERVATION_TTL_MS = 2 * 60 * 1000; // 2 minutes auto-refund

function getSigningSecret(): string {
  return (
    process.env.CHATBOT_SIGNING_SECRET ||
    process.env.NEXTAUTH_SECRET ||
    'hup-corner-dev-fallback-secret'
  );
}

function hmacHex(value: string, purpose: string): string {
  return createHmac('sha256', `${getSigningSecret()}:${purpose}`).update(value).digest('hex');
}

export function createSignedGuestCookieValue(): { rawId: string; cookieValue: string } {
  const rawId = randomBytes(24).toString('base64url');
  const sig = hmacHex(rawId, 'guest-cookie').slice(0, 32);
  return { rawId, cookieValue: `${rawId}.${sig}` };
}

export function verifySignedGuestCookieValue(cookieValue?: string | null): string | null {
  if (!cookieValue || typeof cookieValue !== 'string') return null;
  const parts = cookieValue.split('.');
  if (parts.length !== 2) return null;
  const [rawId, sig] = parts;
  if (!rawId || !sig || rawId.length < 16) return null;
  const expected = hmacHex(rawId, 'guest-cookie').slice(0, 32);
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length) return null;
  return timingSafeEqual(sigBuf, expBuf) ? rawId : null;
}

export function attachGuestCookie(res: NextResponse, cookieValue: string, req: NextRequest): void {
  const isHttps =
    req.headers.get('x-forwarded-proto') === 'https' ||
    req.nextUrl.protocol === 'https:' ||
    Boolean(process.env.VERCEL);
  res.cookies.set(GUEST_COOKIE_NAME, cookieValue, {
    httpOnly: true,
    secure: isHttps,
    sameSite: 'lax',
    path: '/',
    maxAge: 60 * 60 * 24 * 365,
  });
}

/**
 * Extracts client IP from trusted proxy headers only and returns an HMAC hash (never raw IP).
 */
export function extractHashedClientIp(req: NextRequest): string | null {
  const vercelIp = req.headers.get('x-vercel-forwarded-for')?.split(',')[0]?.trim();
  const realIp = req.headers.get('x-real-ip')?.trim();
  const forwarded = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim();
  const raw = vercelIp || realIp || forwarded || null;
  if (!raw) return null;
  return hmacHex(raw, 'guest-ip-hash');
}

export function hashRawIpForTest(rawIp: string): string {
  return hmacHex(rawIp.trim(), 'guest-ip-hash');
}

export function buildSubjectKey(actor: ChatbotActor, guestId: string | null): string {
  if (actor.userId) return `user:${actor.userId}`;
  return `guest:${hmacHex(guestId || 'anonymous', 'guest-subject').slice(0, 32)}`;
}

export interface ReserveQuotaInput {
  subjectKey: string;
  quotaDateVn: string;
  dailyLimit: number;
  isGuest: boolean;
  ipHash: string | null;
  ipDailyCap: number;
  idempotencyKey: string | null;
  now: Date;
}

export type ReserveQuotaResult =
  | {
      allowed: true;
      reservationId: string;
      used: number;
      reserved: number;
      limit: number;
    }
  | {
      allowed: false;
      reason:
        | 'DUPLICATE_REQUEST'
        | 'RATE_LIMIT_MINUTE'
        | 'RATE_LIMIT_DAILY_TOTAL'
        | 'DAILY_QUOTA_EXCEEDED'
        | 'GUEST_IP_CAP_EXCEEDED';
      used: number;
      limit: number;
      cachedResponse?: any;
    };

export interface QuotaStatusSnapshot {
  used: number;
  limit: number;
  remaining: number;
  reset_at_vn: string;
}

export interface AntiAbuseRateResult {
  allowed: boolean;
  reason?: 'RATE_LIMIT_MINUTE' | 'RATE_LIMIT_DAILY_TOTAL';
  used: number;
}

export interface QuotaStore {
  getDailyUsed(subjectKey: string, quotaDateVn: string, now: Date): Promise<number>;
  checkAndRecordAntiAbuseRate(
    subjectKey: string,
    quotaDateVn: string,
    now: Date
  ): Promise<AntiAbuseRateResult>;
  reserve(input: ReserveQuotaInput): Promise<ReserveQuotaResult>;
  commit(reservationId: string, cachedResponse?: any): Promise<{ used: number }>;
  refund(reservationId: string, cachedResponse?: any): Promise<{ used: number }>;
}

/**
 * Production PostgreSQL-backed atomic quota store (uses advisory-locked RPCs in Supabase).
 */
export function createSupabaseQuotaStore(): QuotaStore {
  return {
    async getDailyUsed(subjectKey: string, quotaDateVn: string): Promise<number> {
      try {
        const supabase = getSupabaseAdmin();
        const { data } = await (supabase.from('chatbot_daily_quotas') as any)
          .select('used_count')
          .eq('subject_key', subjectKey)
          .eq('quota_date_vn', quotaDateVn)
          .maybeSingle();
        return Number(data?.used_count) || 0;
      } catch {
        return 0;
      }
    },

    async checkAndRecordAntiAbuseRate(
      subjectKey: string,
      quotaDateVn: string,
      now: Date
    ): Promise<AntiAbuseRateResult> {
      const minuteBucket = Math.floor(now.getTime() / 60_000);
      try {
        const supabase = getSupabaseAdmin();
        const { data } = await (supabase.from('chatbot_daily_quotas') as any)
          .select('used_count, total_requests_today, minute_bucket, minute_requests')
          .eq('subject_key', subjectKey)
          .eq('quota_date_vn', quotaDateVn)
          .maybeSingle();

        const used = Number(data?.used_count) || 0;
        const totalToday = Number(data?.total_requests_today) || 0;
        const prevBucket = Number(data?.minute_bucket) || 0;
        const minuteReqs = prevBucket === minuteBucket ? Number(data?.minute_requests) || 0 : 0;

        if (minuteReqs >= MAX_REQUESTS_PER_MINUTE) {
          return { allowed: false, reason: 'RATE_LIMIT_MINUTE', used };
        }
        if (totalToday >= MAX_REQUESTS_PER_DAY_TOTAL) {
          return { allowed: false, reason: 'RATE_LIMIT_DAILY_TOTAL', used };
        }

        await (supabase.from('chatbot_daily_quotas') as any).upsert(
          {
            subject_key: subjectKey,
            quota_date_vn: quotaDateVn,
            used_count: used,
            total_requests_today: totalToday + 1,
            minute_bucket: minuteBucket,
            minute_requests: minuteReqs + 1,
            updated_at: now.toISOString(),
          },
          { onConflict: 'subject_key,quota_date_vn' }
        );
        return { allowed: true, used };
      } catch {
        return { allowed: true, used: 0 };
      }
    },

    async reserve(input: ReserveQuotaInput): Promise<ReserveQuotaResult> {
      const supabase = getSupabaseAdmin();
      const minuteBucket = Math.floor(input.now.getTime() / 60_000);

      const { data, error } = await (supabase.rpc as any)('chatbot_reserve_quota', {
        p_subject_key: input.subjectKey,
        p_quota_date_vn: input.quotaDateVn,
        p_daily_limit: input.dailyLimit,
        p_is_guest: input.isGuest,
        p_ip_hash: input.ipHash,
        p_ip_daily_cap: input.ipDailyCap,
        p_idempotency_key: input.idempotencyKey,
        p_minute_bucket: minuteBucket,
        p_max_per_minute: MAX_REQUESTS_PER_MINUTE,
        p_max_total_per_day: MAX_REQUESTS_PER_DAY_TOTAL,
      });

      if (error || !data) {
        throw new Error(`Quota reservation RPC failed: ${error?.message || 'unknown'}`);
      }

      if (data.allowed) {
        return {
          allowed: true,
          reservationId: String(data.reservation_id),
          used: Number(data.used) || 0,
          reserved: Number(data.reserved) || 1,
          limit: Number(data.limit) || input.dailyLimit,
        };
      }

      return {
        allowed: false,
        reason: data.reason,
        used: Number(data.used) || 0,
        limit: Number(data.limit) || input.dailyLimit,
        cachedResponse: data.cached_response ?? undefined,
      };
    },

    async commit(reservationId: string, cachedResponse?: any): Promise<{ used: number }> {
      const supabase = getSupabaseAdmin();
      const { data } = await (supabase.rpc as any)('chatbot_commit_quota', {
        p_reservation_id: reservationId,
        p_cached_response: cachedResponse ?? null,
      });
      return { used: Number(data?.used) || 0 };
    },

    async refund(reservationId: string, cachedResponse?: any): Promise<{ used: number }> {
      const supabase = getSupabaseAdmin();
      const { data } = await (supabase.rpc as any)('chatbot_refund_quota', {
        p_reservation_id: reservationId,
        p_cached_response: cachedResponse ?? null,
      });
      return { used: Number(data?.used) || 0 };
    },
  };
}

/**
 * Deterministic in-memory atomic quota store matching the exact PostgreSQL RPC semantics.
 * Used for unit tests (Section 12) and local fallback if DB migration hasn't been applied yet.
 */
export function createInMemoryQuotaStore(): QuotaStore {
  const daily = new Map<
    string,
    { used: number; totalToday: number; minuteBucket: number; minuteCount: number }
  >();
  const ipDaily = new Map<string, number>();
  const reservations = new Map<
    string,
    {
      id: string;
      idempotencyKey: string | null;
      subjectKey: string;
      ipHash: string | null;
      isGuest: boolean;
      quotaDateVn: string;
      status: 'RESERVED' | 'COMMITTED' | 'REFUNDED' | 'EXPIRED';
      expiresAtMs: number;
      cachedResponse?: any;
    }
  >();
  const byIdempotency = new Map<string, string>();

  const expireStale = (nowMs: number) => {
    for (const r of reservations.values()) {
      if (r.status === 'RESERVED' && r.expiresAtMs < nowMs) {
        r.status = 'EXPIRED';
      }
    }
  };

  return {
    async getDailyUsed(subjectKey: string, quotaDateVn: string, now: Date): Promise<number> {
      expireStale(now.getTime());
      return daily.get(`${subjectKey}::${quotaDateVn}`)?.used ?? 0;
    },

    async checkAndRecordAntiAbuseRate(
      subjectKey: string,
      quotaDateVn: string,
      now: Date
    ): Promise<AntiAbuseRateResult> {
      const nowMs = now.getTime();
      expireStale(nowMs);
      const dKey = `${subjectKey}::${quotaDateVn}`;
      const minuteBucket = Math.floor(nowMs / 60_000);
      let row = daily.get(dKey);
      if (!row) {
        row = { used: 0, totalToday: 0, minuteBucket, minuteCount: 0 };
        daily.set(dKey, row);
      }
      if (row.minuteBucket !== minuteBucket) {
        row.minuteBucket = minuteBucket;
        row.minuteCount = 0;
      }
      if (row.minuteCount >= MAX_REQUESTS_PER_MINUTE) {
        return { allowed: false, reason: 'RATE_LIMIT_MINUTE', used: row.used };
      }
      if (row.totalToday >= MAX_REQUESTS_PER_DAY_TOTAL) {
        return { allowed: false, reason: 'RATE_LIMIT_DAILY_TOTAL', used: row.used };
      }
      row.totalToday += 1;
      row.minuteCount += 1;
      return { allowed: true, used: row.used };
    },

    async reserve(input: ReserveQuotaInput): Promise<ReserveQuotaResult> {
      const nowMs = input.now.getTime();
      expireStale(nowMs);

      if (input.idempotencyKey) {
        const prevId = byIdempotency.get(input.idempotencyKey);
        if (prevId) {
          const prev = reservations.get(prevId)!;
          const used = daily.get(`${input.subjectKey}::${input.quotaDateVn}`)?.used ?? 0;
          return {
            allowed: false,
            reason: 'DUPLICATE_REQUEST',
            used,
            limit: input.dailyLimit,
            cachedResponse: prev.cachedResponse,
          };
        }
      }

      const dKey = `${input.subjectKey}::${input.quotaDateVn}`;
      const minuteBucket = Math.floor(nowMs / 60_000);
      let row = daily.get(dKey);
      if (!row) {
        row = { used: 0, totalToday: 0, minuteBucket, minuteCount: 0 };
        daily.set(dKey, row);
      }
      if (row.minuteBucket !== minuteBucket) {
        row.minuteBucket = minuteBucket;
        row.minuteCount = 0;
      }

      if (row.minuteCount >= MAX_REQUESTS_PER_MINUTE) {
        return {
          allowed: false,
          reason: 'RATE_LIMIT_MINUTE',
          used: row.used,
          limit: input.dailyLimit,
        };
      }
      if (row.totalToday >= MAX_REQUESTS_PER_DAY_TOTAL) {
        return {
          allowed: false,
          reason: 'RATE_LIMIT_DAILY_TOTAL',
          used: row.used,
          limit: input.dailyLimit,
        };
      }

      let activeReserved = 0;
      for (const r of reservations.values()) {
        if (
          r.subjectKey === input.subjectKey &&
          r.quotaDateVn === input.quotaDateVn &&
          r.status === 'RESERVED'
        ) {
          activeReserved += 1;
        }
      }

      if (row.used + activeReserved >= input.dailyLimit) {
        return {
          allowed: false,
          reason: 'DAILY_QUOTA_EXCEEDED',
          used: row.used + activeReserved,
          limit: input.dailyLimit,
        };
      }

      if (input.isGuest && input.ipHash) {
        const ipKey = `${input.ipHash}::${input.quotaDateVn}`;
        const ipUsed = ipDaily.get(ipKey) ?? 0;
        let ipReserved = 0;
        for (const r of reservations.values()) {
          if (
            r.isGuest &&
            r.ipHash === input.ipHash &&
            r.quotaDateVn === input.quotaDateVn &&
            r.status === 'RESERVED'
          ) {
            ipReserved += 1;
          }
        }
        if (ipUsed + ipReserved >= input.ipDailyCap) {
          return {
            allowed: false,
            reason: 'GUEST_IP_CAP_EXCEEDED',
            used: row.used,
            limit: input.dailyLimit,
          };
        }
      }

      row.totalToday += 1;
      row.minuteCount += 1;

      const id = `res_${randomBytes(8).toString('hex')}`;
      reservations.set(id, {
        id,
        idempotencyKey: input.idempotencyKey,
        subjectKey: input.subjectKey,
        ipHash: input.ipHash,
        isGuest: input.isGuest,
        quotaDateVn: input.quotaDateVn,
        status: 'RESERVED',
        expiresAtMs: nowMs + RESERVATION_TTL_MS,
      });
      if (input.idempotencyKey) {
        byIdempotency.set(input.idempotencyKey, id);
      }

      return {
        allowed: true,
        reservationId: id,
        used: row.used,
        reserved: activeReserved + 1,
        limit: input.dailyLimit,
      };
    },

    async commit(reservationId: string, cachedResponse?: any): Promise<{ used: number }> {
      const r = reservations.get(reservationId);
      if (!r) return { used: 0 };
      const dKey = `${r.subjectKey}::${r.quotaDateVn}`;
      const row = daily.get(dKey);
      if (r.status === 'RESERVED') {
        r.status = 'COMMITTED';
        r.cachedResponse = cachedResponse;
        if (row) row.used += 1;
        if (r.isGuest && r.ipHash) {
          const ipKey = `${r.ipHash}::${r.quotaDateVn}`;
          ipDaily.set(ipKey, (ipDaily.get(ipKey) ?? 0) + 1);
        }
      }
      return { used: row?.used ?? 0 };
    },

    async refund(reservationId: string, cachedResponse?: any): Promise<{ used: number }> {
      const r = reservations.get(reservationId);
      if (!r) return { used: 0 };
      if (r.status === 'RESERVED') {
        r.status = 'REFUNDED';
        r.cachedResponse = cachedResponse;
      }
      const dKey = `${r.subjectKey}::${r.quotaDateVn}`;
      return { used: daily.get(dKey)?.used ?? 0 };
    },
  };
}

export function buildQuotaPayload(
  tier: ChatbotActor['tier'],
  used: number,
  limit: number,
  now: Date = new Date()
) {
  return {
    tier,
    used: Math.min(used, limit),
    limit,
    remaining: Math.max(0, limit - used),
    reset_at_vn: getNextVietnamMidnightIso(now),
  };
}

export function getQuotaDateVn(now: Date = new Date()): string {
  return getVietnamDateString(now);
}
