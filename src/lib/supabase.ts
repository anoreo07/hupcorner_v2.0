import { supabase } from './supabaseClient';
import {
  deduplicateSubjectsByName,
  normalizeSubjectNameKey,
} from './subject-folder-matcher';
import type {
  Major,
  DocumentWithMajor,
  Document,
  DocumentInsert,
  Subject,
  Notification,
  SiteReviewWithReplies,
  DocumentReview,
  TopUploader,
} from '@/types/database';

export { supabase };

export async function getMajors(): Promise<Major[]> {
  const { data, error } = await supabase.from('majors').select('*').order('name');
  if (error) throw error;
  return (data || []) as Major[];
}

export async function getSubjects(): Promise<Subject[]> {
  const { data, error } = await supabase.from('subjects').select('*').order('name');
  if (error) throw error;
  return deduplicateSubjectsByName((data || []) as Subject[]);
}

export async function getSubjectById(id: string): Promise<Subject | null> {
  const { data, error } = await supabase.from('subjects').select('*').eq('id', id).single();
  if (error) return null;
  return data as Subject;
}

export async function getApprovedDocuments(majorCode?: string): Promise<DocumentWithMajor[]> {
  if (typeof window === 'undefined') {
    const { getSupabaseAdmin } = await import('./supabaseAdmin');
    const supabaseAdmin = getSupabaseAdmin();
    let query = supabaseAdmin
      .from('documents')
      .select('*, majors(*)')
      .eq('status', 'APPROVED')
      .neq('document_type', 'OUTLINE')
      .order('created_at', { ascending: false });

    if (majorCode) {
      const { data: major } = await supabaseAdmin.from('majors').select('id').eq('code', majorCode).maybeSingle();
      if (!major) return [];
      query = query.eq('major_id', (major as Major).id);
    }

    const { data, error } = await query;
    if (error) throw error;
    return (data || []) as DocumentWithMajor[];
  }

  const url = majorCode ? `/api/documents/approved?majorCode=${encodeURIComponent(majorCode)}` : '/api/documents/approved';
  const res = await fetch(url, { cache: 'no-store' });
  if (!res.ok) throw new Error('Failed to fetch approved documents');
  return (await res.json()) as DocumentWithMajor[];
}

export async function getApprovedDocumentsPaginated(
  majorCode?: string,
  page: number = 1,
  perPage: number = 12
): Promise<{ data: DocumentWithMajor[]; count: number; page: number; perPage: number; totalPages: number }> {
  const start = (page - 1) * perPage;
  const end = start + perPage - 1;

  if (typeof window === 'undefined') {
    const { getSupabaseAdmin } = await import('./supabaseAdmin');
    const supabaseAdmin = getSupabaseAdmin();
    let query = supabaseAdmin
      .from('documents')
      .select('*, majors(*)', { count: 'exact' })
      .eq('status', 'APPROVED')
      .neq('document_type', 'OUTLINE')
      .order('created_at', { ascending: false })
      .range(start, end);

    if (majorCode) {
      const { data: major } = await supabaseAdmin.from('majors').select('id').eq('code', majorCode).maybeSingle();
      if (!major) return { data: [], count: 0, page, perPage, totalPages: 1 };
      query = query.eq('major_id', (major as Major).id);
    }

    const { data, error, count } = await query;
    if (error) throw error;
    const total = count ?? 0;
    const totalPages = Math.max(1, Math.ceil(total / perPage));
    return { data: (data || []) as DocumentWithMajor[], count: total, page, perPage, totalPages };
  }

  const url = majorCode
    ? `/api/documents/approved?majorCode=${encodeURIComponent(majorCode)}&page=${page}&perPage=${perPage}`
    : `/api/documents/approved?page=${page}&perPage=${perPage}`;
  const res = await fetch(url, { cache: 'no-store' });
  if (!res.ok) throw new Error('Failed to fetch approved documents');
  return (await res.json()) as { data: DocumentWithMajor[]; count: number; page: number; perPage: number; totalPages: number };
}

export async function getTopUploaders(limit: number = 8): Promise<TopUploader[]> {
  if (typeof window !== 'undefined') return [];

  const { getSupabaseAdmin } = await import('./supabaseAdmin');
  const supabaseAdmin = getSupabaseAdmin() as any;

  const { data: docs, error } = await supabaseAdmin
    .from('documents')
    .select('user_id, uploader_name')
    .eq('status', 'APPROVED');

  if (error || !docs) return [];

  const userCounts = new Map<string, number>();
  const namedCounts = new Map<string, number>();

  for (const doc of docs as Array<{ user_id: string | null; uploader_name: string | null }>) {
    const name = doc.uploader_name?.trim() || '';
    const isAnonName = name.toLowerCase() === 'người dùng ẩn danh' || name.toLowerCase() === 'ẩn danh';

    if (doc.user_id && !isAnonName) {
      userCounts.set(doc.user_id, (userCounts.get(doc.user_id) || 0) + 1);
    } else if (!doc.user_id && name && !isAnonName) {
      namedCounts.set(name, (namedCounts.get(name) || 0) + 1);
    }
  }

  const userIds = Array.from(userCounts.keys());
  const usersMap = new Map<string, { id: string; name: string; username: string; avatar_url: string | null; role: string; status: string }>();

  if (userIds.length > 0) {
    const { data: users } = await supabaseAdmin
      .from('users')
      .select('id, name, username, avatar_url, role, status')
      .in('id', userIds)
      .eq('status', 'ACTIVE');

    if (Array.isArray(users)) {
      for (const u of users) {
        usersMap.set(u.id, u);
      }
    }
  }

  const leaderboard: TopUploader[] = [];

  for (const [uid, count] of userCounts.entries()) {
    const profile = usersMap.get(uid);
    if (!profile) continue;
    leaderboard.push({
      user_id: profile.id,
      name: profile.name,
      username: profile.username,
      avatar_url: profile.avatar_url,
      role: profile.role,
      upload_count: count,
    });
  }

  for (const [name, count] of namedCounts.entries()) {
    leaderboard.push({
      user_id: null,
      name,
      username: null,
      avatar_url: null,
      role: null,
      upload_count: count,
    });
  }

  leaderboard.sort((a, b) => b.upload_count - a.upload_count || a.name.localeCompare(b.name));
  return leaderboard.slice(0, limit);
}

export async function getPendingDocuments(): Promise<DocumentWithMajor[]> {
  if (typeof window === 'undefined') {
    const { getSupabaseAdmin } = await import('./supabaseAdmin');
    const supabaseAdmin = getSupabaseAdmin();
    const { data, error } = await supabaseAdmin
      .from('documents')
      .select('*, majors(*)')
      .eq('status', 'PENDING')
      .order('created_at', { ascending: false });
    if (error) throw error;
    return (data || []) as DocumentWithMajor[];
  }
  const res = await fetch('/api/documents/pending', { cache: 'no-store' });
  if (!res.ok) throw new Error('Failed to fetch pending documents');
  return (await res.json()) as DocumentWithMajor[];
}

export async function getAllDocumentsForAdmin(): Promise<DocumentWithMajor[]> {
  if (typeof window === 'undefined') {
    const { getSupabaseAdmin } = await import('./supabaseAdmin');
    const supabaseAdmin = getSupabaseAdmin();
    const { data, error } = await supabaseAdmin
      .from('documents')
      .select('*, majors(*)')
      .order('created_at', { ascending: false });
    if (error) throw error;
    return (data || []) as DocumentWithMajor[];
  }
  const res = await fetch('/api/admin/documents/all', { cache: 'no-store' });
  if (!res.ok) throw new Error('Failed to fetch admin documents');
  return (await res.json()) as DocumentWithMajor[];
}

export async function uploadDocument(doc: DocumentInsert & { is_anonymous?: boolean }): Promise<Document> {
  const response = await fetch('/api/documents/upload', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(doc),
  });
  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(err.error || 'Failed to upload document');
  }
  return response.json();
}

export async function getNotifications(): Promise<Notification[]> {
  if (typeof window === 'undefined') {
    const { getSupabaseAdmin } = await import('./supabaseAdmin');
    const supabaseAdmin = getSupabaseAdmin();
    const { data, error } = await supabaseAdmin
      .from('notifications')
      .select('*')
      .eq('published', true)
      .order('created_at', { ascending: false })
      .limit(5);
    if (error) throw error;
    return (data || []) as Notification[];
  }
  const res = await fetch('/api/notifications', { cache: 'no-store' });
  if (!res.ok) throw new Error('Failed to fetch notifications');
  return (await res.json()) as Notification[];
}

export async function approveDocument(id: string): Promise<Document> {
  const response = await fetch('/api/documents/approve', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ id }),
  });
  if (!response.ok) throw new Error('Failed to approve document');
  return response.json();
}

export async function rejectDocument(id: string): Promise<Document> {
  const response = await fetch('/api/documents/reject', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ id }),
  });
  if (!response.ok) throw new Error('Failed to reject document');
  return response.json();
}

export async function deleteDocument(id: string): Promise<boolean> {
  const response = await fetch('/api/documents/delete', {
    method: 'DELETE',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ id }),
  });
  if (!response.ok) throw new Error('Failed to delete document');
  return true;
}

export async function getOtherDocumentsPaginated(
  page: number = 1,
  perPage: number = 12
): Promise<{ data: DocumentWithMajor[]; count: number; page: number; perPage: number; totalPages: number }> {
  const start = (page - 1) * perPage;
  const end = start + perPage - 1;

  if (typeof window === 'undefined') {
    const { getSupabaseAdmin } = await import('./supabaseAdmin');
    const supabaseAdmin = getSupabaseAdmin();
    const { data, error, count } = await supabaseAdmin
      .from('documents')
      .select('*, majors(*)', { count: 'exact' })
      .eq('status', 'APPROVED')
      .neq('document_type', 'OUTLINE')
      .is('major_id', null)
      .order('created_at', { ascending: false })
      .range(start, end);
    if (error) throw error;
    const totalPages = Math.max(1, Math.ceil((count || 0) / perPage));
    return { data: (data as DocumentWithMajor[]) || [], count: count || 0, page, perPage, totalPages };
  }

  const res = await fetch(`/api/documents/approved?other=true&page=${page}&perPage=${perPage}`, { cache: 'no-store' });
  if (!res.ok) throw new Error('Failed to fetch other documents');
  return (await res.json()) as { data: DocumentWithMajor[]; count: number; page: number; perPage: number; totalPages: number };
}

export async function getSiteReviews(): Promise<SiteReviewWithReplies[]> {
  const res = await fetch('/api/feedback', { cache: 'no-store' });
  if (!res.ok) throw new Error('Không thể tải đánh giá');
  return (await res.json()) as SiteReviewWithReplies[];
}

export async function submitSiteReview(review: {
  rating: number;
  title: string;
  content: string;
  user_name?: string;
  is_anonymous: boolean;
}) {
  const res = await fetch('/api/feedback', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(review),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Gửi đánh giá thất bại');
  }
  return data;
}

export async function getDocumentReviews(documentId: string): Promise<DocumentReview[]> {
  const res = await fetch(`/api/documents/${encodeURIComponent(documentId)}/reviews`, {
    cache: 'no-store',
  });
  if (!res.ok) return [];
  return (await res.json()) as DocumentReview[];
}

export async function submitDocumentReview(
  documentId: string,
  review: {
    rating: number;
    content?: string;
    user_name?: string;
    is_anonymous?: boolean;
  }
): Promise<DocumentReview> {
  const res = await fetch(`/api/documents/${encodeURIComponent(documentId)}/reviews`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(review),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Gửi đánh giá tài liệu thất bại');
  }
  return data as DocumentReview;
}

export async function getDocumentById(id: string): Promise<DocumentWithMajor | null> {
  if (typeof window === 'undefined') {
    const { getSupabaseAdmin } = await import('./supabaseAdmin');
    const supabaseAdmin = getSupabaseAdmin();
    const { data, error } = await supabaseAdmin.from('documents').select('*, majors(*)').eq('id', id).maybeSingle();
    if (error) return null;
    return data as DocumentWithMajor | null;
  }
  const { data, error } = await supabase.from('documents').select('*, majors(*)').eq('id', id).maybeSingle();
  if (error) return null;
  return data as DocumentWithMajor | null;
}

export async function getRelatedDocuments(doc: DocumentWithMajor): Promise<DocumentWithMajor[]> {
  if (typeof window === 'undefined') {
    const { getSupabaseAdmin } = await import('./supabaseAdmin');
    const supabaseAdmin = getSupabaseAdmin();
    let query = supabaseAdmin
      .from('documents')
      .select('*, majors(*)')
      .eq('status', 'APPROVED')
      .neq('id', doc.id)
      .order('created_at', { ascending: false })
      .limit(6);

    if (doc.subject_name) {
      query = query.eq('subject_name', doc.subject_name);
    } else if (doc.major_id) {
      query = query.eq('major_id', doc.major_id);
    }

    const { data, error } = await query;
    if (error) return [];
    return (data || []) as DocumentWithMajor[];
  }

  let query = supabase
    .from('documents')
    .select('*, majors(*)')
    .eq('status', 'APPROVED')
    .neq('id', doc.id)
    .order('created_at', { ascending: false })
    .limit(6);

  if (doc.subject_name) {
    query = query.eq('subject_name', doc.subject_name);
  } else if (doc.major_id) {
    query = query.eq('major_id', doc.major_id);
  }

  const { data, error } = await query;
  if (error) return [];
  return (data || []) as DocumentWithMajor[];
}

export async function getDocumentsByUser(userId: string): Promise<DocumentWithMajor[]> {
  const { data, error } = await supabase
    .from('documents')
    .select('*, majors(*)')
    .eq('user_id', userId)
    .eq('status', 'APPROVED')
    .order('created_at', { ascending: false });
  if (error) return [];
  return (data || []) as DocumentWithMajor[];
}

export async function getDocumentsBySubject(subjectId: string): Promise<DocumentWithMajor[]> {
  const client =
    typeof window === 'undefined'
      ? (await import('./supabaseAdmin')).getSupabaseAdmin()
      : supabase;

  // Resolve all sibling subject rows sharing the same canonical subject name
  // so documents uploaded under any legacy course code of the same subject appear together.
  let siblingIds = [subjectId];
  const { data: currentSubject } = await client
    .from('subjects')
    .select('id, name')
    .eq('id', subjectId)
    .maybeSingle();

  if (currentSubject && (currentSubject as any).name) {
    const targetKey = normalizeSubjectNameKey((currentSubject as any).name);
    const { data: allSubjects } = await client.from('subjects').select('id, name');
    if (Array.isArray(allSubjects)) {
      const matchedIds = (allSubjects as Array<{ id: string; name: string }>)
        .filter((s) => normalizeSubjectNameKey(s.name) === targetKey)
        .map((s) => s.id);
      if (matchedIds.length > 0) siblingIds = matchedIds;
    }
  }

  const { data, error } = await client
    .from('documents')
    .select('*, majors(*)')
    .eq('status', 'APPROVED')
    .in('subject_id', siblingIds)
    .order('created_at', { ascending: false });
  if (error) throw error;
  return (data || []) as DocumentWithMajor[];
}
