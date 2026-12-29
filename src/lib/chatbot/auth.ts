import type { NextRequest } from 'next/server';
import { getAuthToken } from '@/lib/auth-token';
import { isAdminRole, isValidUuid } from '@/lib/auth-helpers';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';

export type ChatbotUserTier = 'guest' | 'user' | 'pharmacy_student';

export interface ChatbotActor {
  tier: ChatbotUserTier;
  dailyLimit: number;
  userId: string | null;
  isAdmin: boolean;
  isVerifiedPharmacyStudent: boolean;
  verificationStatus: 'APPROVED' | 'PENDING' | 'REJECTED' | 'NONE';
}

export const CHATBOT_DAILY_LIMITS: Record<ChatbotUserTier, number> = {
  guest: 1,
  user: 5,
  pharmacy_student: 10,
};

export interface VerifiedPharmacyLookup {
  isActive: boolean;
  isAdmin: boolean;
  isVerifiedPharmacyStudent: boolean;
  verificationStatus: 'APPROVED' | 'PENDING' | 'REJECTED' | 'NONE';
}

export interface VerificationStore {
  getUserRoleAndStatus(userId: string): Promise<{
    role: string | null;
    status: string | null;
  } | null>;
  getLatestVerificationStatus(
    userId: string
  ): Promise<'APPROVED' | 'PENDING' | 'REJECTED' | null>;
}

const defaultVerificationStore: VerificationStore = {
  async getUserRoleAndStatus(userId: string) {
    const supabase = getSupabaseAdmin();
    const { data, error } = await (supabase.from('users') as any)
      .select('role, status')
      .eq('id', userId)
      .maybeSingle();
    if (error || !data) return null;
    return {
      role: typeof data.role === 'string' ? data.role : null,
      status: typeof data.status === 'string' ? data.status : null,
    };
  },

  async getLatestVerificationStatus(userId: string) {
    const supabase = getSupabaseAdmin();
    const { data, error } = await (supabase.from('student_verifications') as any)
      .select('status')
      .eq('user_id', userId)
      .order('reviewed_at', { ascending: false, nullsFirst: false })
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (error || !data) return null;
    if (
      data.status === 'APPROVED' ||
      data.status === 'PENDING' ||
      data.status === 'REJECTED'
    ) {
      return data.status;
    }
    return null;
  },
};

/**
 * Single authoritative server-side check answering:
 * "Is this user currently an admin-verified HUP Pharmacy student?"
 *
 * Always reads live DB state (never trusts client input or stale JWT claims).
 * - If user is LOCKED/DELETED -> false.
 * - If admin revoked role back to USER -> false.
 * - If latest student_verifications row is PENDING/REJECTED -> false.
 * - If user has role PHARMACY_STUDENT and (no verification row override or latest is APPROVED) -> true.
 */
export async function checkVerifiedPharmacyStudentStatus(
  userId: string,
  store: VerificationStore = defaultVerificationStore
): Promise<VerifiedPharmacyLookup> {
  if (!isValidUuid(userId)) {
    return {
      isActive: false,
      isAdmin: false,
      isVerifiedPharmacyStudent: false,
      verificationStatus: 'NONE',
    };
  }

  const [userRow, latestVerStatus] = await Promise.all([
    store.getUserRoleAndStatus(userId),
    store.getLatestVerificationStatus(userId),
  ]);

  if (!userRow || userRow.status !== 'ACTIVE') {
    return {
      isActive: false,
      isAdmin: false,
      isVerifiedPharmacyStudent: false,
      verificationStatus: latestVerStatus ?? 'NONE',
    };
  }

  const admin = isAdminRole(userRow.role);
  const roleIsPharmacy = userRow.role === 'PHARMACY_STUDENT';

  // Verified if role is PHARMACY_STUDENT AND latest verification (when present) is APPROVED.
  // If admin approved mid-day (PUT /api/admin/verifications/[id]), both users.role='PHARMACY_STUDENT'
  // and student_verifications.status='APPROVED' are set immediately.
  // If admin revoked either users.role or student_verifications.status, this returns false immediately.
  const verified =
    roleIsPharmacy && (latestVerStatus === null || latestVerStatus === 'APPROVED');

  return {
    isActive: true,
    isAdmin: admin,
    isVerifiedPharmacyStudent: verified,
    verificationStatus: latestVerStatus ?? (verified ? 'APPROVED' : 'NONE'),
  };
}

export async function isVerifiedPharmacyStudent(
  userId: string,
  store: VerificationStore = defaultVerificationStore
): Promise<boolean> {
  const result = await checkVerifiedPharmacyStudentStatus(userId, store);
  return result.isVerifiedPharmacyStudent;
}

/**
 * Resolves the caller's live tier on every request on the server.
 * Never trusts headers/body from the client and never relies solely on stale JWT role claims.
 */
export async function resolveChatbotActor(
  req: NextRequest,
  store: VerificationStore = defaultVerificationStore
): Promise<ChatbotActor> {
  const token = await getAuthToken(req);
  if (!token) {
    return {
      tier: 'guest',
      dailyLimit: CHATBOT_DAILY_LIMITS.guest,
      userId: null,
      isAdmin: false,
      isVerifiedPharmacyStudent: false,
      verificationStatus: 'NONE',
    };
  }

  const rawId = typeof (token as any).id === 'string' ? (token as any).id : '';
  const tokenRole = typeof (token as any).role === 'string' ? (token as any).role : null;

  // Env-configured admin account (id = '1', non-UUID)
  if (isAdminRole(tokenRole) && !isValidUuid(rawId)) {
    return {
      tier: 'pharmacy_student',
      dailyLimit: CHATBOT_DAILY_LIMITS.pharmacy_student,
      userId: 'admin:env',
      isAdmin: true,
      isVerifiedPharmacyStudent: true,
      verificationStatus: 'APPROVED',
    };
  }

  if (!isValidUuid(rawId)) {
    return {
      tier: 'guest',
      dailyLimit: CHATBOT_DAILY_LIMITS.guest,
      userId: null,
      isAdmin: false,
      isVerifiedPharmacyStudent: false,
      verificationStatus: 'NONE',
    };
  }

  const live = await checkVerifiedPharmacyStudentStatus(rawId, store);
  if (!live.isActive) {
    return {
      tier: 'guest',
      dailyLimit: CHATBOT_DAILY_LIMITS.guest,
      userId: null,
      isAdmin: false,
      isVerifiedPharmacyStudent: false,
      verificationStatus: live.verificationStatus,
    };
  }

  if (live.isAdmin || live.isVerifiedPharmacyStudent) {
    return {
      tier: 'pharmacy_student',
      dailyLimit: CHATBOT_DAILY_LIMITS.pharmacy_student,
      userId: rawId,
      isAdmin: live.isAdmin,
      isVerifiedPharmacyStudent: live.isVerifiedPharmacyStudent,
      verificationStatus: live.verificationStatus,
    };
  }

  return {
    tier: 'user',
    dailyLimit: CHATBOT_DAILY_LIMITS.user,
    userId: rawId,
    isAdmin: false,
    isVerifiedPharmacyStudent: false,
    verificationStatus: live.verificationStatus,
  };
}
