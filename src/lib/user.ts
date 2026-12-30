import { supabase } from './supabaseClient';
import type {
  User,
  Bookmark,
  DownloadRecord,
  ForumThread,
  ForumComment,
  VideoLecture,
} from '@/types/database';

/* ─── User API ─── */

export async function getCurrentUser(): Promise<User | null> {
  const res = await fetch('/api/auth/user', { cache: 'no-store' });
  if (!res.ok) return null;
  return res.json();
}

export async function updateProfile(data: { name?: string; description?: string }): Promise<User> {
  const res = await fetch('/api/auth/user', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Không thể cập nhật hồ sơ');
  }
  return res.json();
}

export async function deleteAccount(): Promise<void> {
  const res = await fetch('/api/auth/delete-account', { method: 'POST' });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Không thể xoá tài khoản');
  }
}

export async function unlockAccount(): Promise<void> {
  const res = await fetch('/api/auth/unlock', { method: 'POST' });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Không thể mở khoá tài khoản');
  }
}

/* ─── Bookmarks ─── */

export async function getBookmarks(): Promise<Bookmark[]> {
  const res = await fetch('/api/user/bookmarks', { cache: 'no-store' });
  if (!res.ok) return [];
  const data = await res.json();
  return Array.isArray(data) ? data : [];
}

export async function addBookmark(documentId: string): Promise<void> {
  const res = await fetch('/api/user/bookmarks/manage', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ documentId }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Không thể lưu tài liệu');
  }
}

export async function removeBookmark(documentId: string): Promise<void> {
  const res = await fetch(`/api/user/bookmarks/manage?documentId=${encodeURIComponent(documentId)}`, {
    method: 'DELETE',
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Không thể bỏ lưu tài liệu');
  }
}

/* ─── Download History ─── */

export async function getDownloadHistory(): Promise<DownloadRecord[]> {
  const res = await fetch('/api/user/downloads', { cache: 'no-store' });
  if (!res.ok) return [];
  const data = await res.json();
  return Array.isArray(data) ? data : [];
}

export async function recordDownload(documentId: string): Promise<void> {
  await fetch('/api/user/record-download', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ documentId }),
  });
}

/* ─── Forum (all routed via authenticated server APIs, zero direct anon writes) ─── */

export async function getForumThreads(): Promise<(ForumThread & { users?: Partial<User> })[]> {
  const res = await fetch('/api/forum/threads', { cache: 'no-store' });
  if (!res.ok) return [];
  const data = await res.json();
  return Array.isArray(data) ? data : [];
}

export async function getForumThread(id: string): Promise<(ForumThread & { users?: Partial<User> }) | null> {
  const res = await fetch(`/api/forum/threads/${encodeURIComponent(id)}`, { cache: 'no-store' });
  if (!res.ok) return null;
  return res.json();
}

export async function createForumThread(
  title: string,
  content: string,
  image_url?: string,
  telegram_bot_index?: number
): Promise<void> {
  const res = await fetch('/api/forum/threads', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ title, content, image_url, telegram_bot_index }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Không thể tạo bài viết');
  }
}

export async function updateForumThread(id: string, title: string, content: string): Promise<void> {
  const res = await fetch(`/api/forum/threads/${encodeURIComponent(id)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ title, content }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Không thể cập nhật bài viết');
  }
}

export async function deleteForumThread(id: string): Promise<void> {
  const res = await fetch(`/api/forum/threads/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Không thể xoá bài viết');
  }
}

export async function incrementThreadView(id: string): Promise<void> {
  try {
    await fetch(`/api/forum/threads/${encodeURIComponent(id)}/view`, { method: 'POST' });
  } catch {
    // non-blocking telemetry
  }
}

export async function getForumComments(threadId: string): Promise<(ForumComment & { users?: Partial<User> })[]> {
  const res = await fetch(`/api/forum/comments?threadId=${encodeURIComponent(threadId)}`, { cache: 'no-store' });
  if (!res.ok) return [];
  const data = await res.json();
  return Array.isArray(data) ? data : [];
}

export async function createForumComment(threadId: string, _userId: string, content: string): Promise<void> {
  const res = await fetch('/api/forum/comments', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ thread_id: threadId, content }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Không thể tạo bình luận');
  }
}

export async function deleteForumComment(commentId: string): Promise<void> {
  const res = await fetch(`/api/forum/comments?id=${encodeURIComponent(commentId)}`, { method: 'DELETE' });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Không thể xoá bình luận');
  }
}

export async function toggleThreadLike(threadId: string): Promise<{ liked: boolean; like_count: number }> {
  const res = await fetch(`/api/forum/threads/${encodeURIComponent(threadId)}/like`, { method: 'POST' });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Không thể cập nhật lượt thích');
  }
  return res.json();
}

export async function getThreadLikeStatus(threadId: string): Promise<boolean> {
  const res = await fetch(`/api/forum/threads/${encodeURIComponent(threadId)}/like`, { cache: 'no-store' });
  if (!res.ok) return false;
  const data = await res.json();
  return Boolean(data.liked);
}

/* ─── Video Lectures ─── */

export async function getVideoLectures(): Promise<VideoLecture[]> {
  try {
    const res = await fetch('/api/video-lectures', { cache: 'no-store' });
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data) ? (data as VideoLecture[]) : [];
  } catch {
    return [];
  }
}
