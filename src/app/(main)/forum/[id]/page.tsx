'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { useSession } from 'next-auth/react';
import { useParams, useRouter } from 'next/navigation';
import {
  getForumThread,
  getForumComments,
  createForumComment,
  toggleThreadLike,
  getThreadLikeStatus,
  incrementThreadView,
  deleteForumThread,
  deleteForumComment,
} from '@/lib/user';
import { isAdminRole } from '@/lib/auth-helpers';
import { resolveAvatarSrc } from '@/components/ui/avatar-preview-modal';
import type { ForumThread, ForumComment, User } from '@/types/database';
import {
  ArrowLeft,
  Heart,
  MessageCircle,
  Eye,
  Trash2,
  Loader2,
  Send,
  Share2,
  ZoomIn,
  X,
} from 'lucide-react';
import Link from 'next/link';
import dayjs from 'dayjs';
import relativeTime from 'dayjs/plugin/relativeTime';
import 'dayjs/locale/vi';
import toast from 'react-hot-toast';

dayjs.extend(relativeTime);
dayjs.locale('vi');

function getRoleBadge(role?: string) {
  if (role === 'ADMIN' || role === 'SUPER_ADMIN') {
    return (
      <span className="font-mono text-[10px] uppercase tracking-wider px-1.5 py-0.5 bg-ink text-paper">
        ADMIN
      </span>
    );
  }
  if (role === 'PHARMACY_STUDENT') {
    return (
      <span className="font-mono text-[10px] uppercase tracking-wider px-1.5 py-0.5 border border-red/40 bg-red/10 text-red">
        SV DƯỢC
      </span>
    );
  }
  return null;
}

export default function ThreadDetailPage() {
  const { data: session } = useSession();
  const params = useParams();
  const router = useRouter();
  const id = params.id as string;

  const [thread, setThread] = useState<(ForumThread & { users?: Partial<User> }) | null>(null);
  const [comments, setComments] = useState<(ForumComment & { users?: Partial<User> })[]>([]);
  const [newComment, setNewComment] = useState('');
  const [liked, setLiked] = useState(false);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [lightboxOpen, setLightboxOpen] = useState(false);

  const likingRef = useRef(false);
  const commentInputRef = useRef<HTMLTextAreaElement | null>(null);

  const userId = (session?.user as any)?.id as string | undefined;
  const userIsAdmin = isAdminRole((session?.user as any)?.role);
  const currentUserAvatar = resolveAvatarSrc((session?.user as any)?.image);
  const currentUserInitial = (session?.user?.name || 'U').charAt(0).toUpperCase();

  const loadThread = useCallback(async () => {
    try {
      const [data, initialComments] = await Promise.all([
        getForumThread(id),
        getForumComments(id),
      ]);
      if (!data) {
        router.push('/forum');
        return;
      }
      setThread(data);
      setComments(initialComments);
      incrementThreadView(id);
    } catch {
      router.push('/forum');
    } finally {
      setLoading(false);
    }
  }, [id, router]);

  useEffect(() => {
    loadThread();
  }, [loadThread]);

  useEffect(() => {
    if (!userId) {
      setLiked(false);
      return;
    }
    getThreadLikeStatus(id)
      .then(setLiked)
      .catch(() => {});
  }, [id, userId]);

  useEffect(() => {
    if (!lightboxOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightboxOpen]);

  // Instant optimistic like toggle with rollback on failure
  const handleLike = async () => {
    if (!userId) {
      toast.error('Vui lòng đăng nhập để thích bài viết');
      return;
    }
    if (!thread || likingRef.current) return;

    const prevLiked = liked;
    const prevCount = thread.like_count || 0;
    const nextLiked = !prevLiked;
    const nextCount = Math.max(0, prevCount + (nextLiked ? 1 : -1));

    // Apply immediately for zero perceived latency
    likingRef.current = true;
    setLiked(nextLiked);
    setThread((prev) => (prev ? { ...prev, like_count: nextCount } : prev));

    try {
      const result = await toggleThreadLike(id);
      setLiked(result.liked);
      setThread((prev) => (prev ? { ...prev, like_count: result.like_count } : prev));
    } catch (err: any) {
      // Rollback on failure
      setLiked(prevLiked);
      setThread((prev) => (prev ? { ...prev, like_count: prevCount } : prev));
      toast.error(err?.message || 'Không thể cập nhật lượt thích');
    } finally {
      likingRef.current = false;
    }
  };

  const handleShare = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      toast.success('Đã sao chép liên kết bài viết');
    } catch {
      toast.error('Không thể sao chép liên kết');
    }
  };

  const submitComment = async () => {
    if (!userId || !newComment.trim() || sending) return;
    setSending(true);
    try {
      await createForumComment(id, userId, newComment.trim());
      setNewComment('');
      const c = await getForumComments(id);
      setComments(c);
      setThread((prev) => (prev ? { ...prev, comment_count: c.length } : prev));
    } catch (err: any) {
      toast.error(err?.message || 'Không thể gửi bình luận');
    } finally {
      setSending(false);
    }
  };

  const handleComment = async (e: React.FormEvent) => {
    e.preventDefault();
    await submitComment();
  };

  const handleDeleteThread = async () => {
    if (!userId || !thread) return;
    if (thread.user_id !== userId && !userIsAdmin) return;
    if (confirm('Bạn có chắc muốn xoá bài viết này?')) {
      try {
        await deleteForumThread(id);
        toast.success('Đã xoá bài viết');
        router.push('/forum');
      } catch (err: any) {
        toast.error(err?.message || 'Không thể xoá bài viết');
      }
    }
  };

  const handleDeleteComment = async (commentId: string, commentUserId: string) => {
    if (userId !== commentUserId && !userIsAdmin) return;
    try {
      await deleteForumComment(commentId);
      const c = await getForumComments(id);
      setComments(c);
      setThread((prev) => (prev ? { ...prev, comment_count: c.length } : prev));
      toast.success('Đã xoá bình luận');
    } catch (err: any) {
      toast.error(err?.message || 'Không thể xoá bình luận');
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-paper">
        <Loader2 size={32} className="animate-spin text-ink-lighter" />
      </div>
    );
  }

  if (!thread) return null;

  const authorAvatar = resolveAvatarSrc(thread.users?.avatar_url);
  const authorName = thread.users?.name || 'Ẩn danh';
  const authorInitial = authorName.charAt(0).toUpperCase();
  const attachmentUrl = thread.image_url
    ? `/api/telegram/preview?fileId=${encodeURIComponent(thread.image_url)}&mimeType=image/jpeg&botIndex=${thread.telegram_bot_index || 1}`
    : null;

  return (
    <div className="min-h-screen bg-paper">
      <div className="arionear-container max-w-4xl py-10 md:py-12">
        {/* Back Navigation */}
        <div className="flex items-center justify-between gap-4 mb-6">
          <Link
            href="/forum"
            className="inline-flex items-center gap-2 font-mono text-meta uppercase tracking-widest text-ink-lighter hover:text-ink transition-colors"
          >
            <ArrowLeft size={14} /> Quay lại diễn đàn
          </Link>
          <span className="font-mono text-[11px] uppercase tracking-wider text-ink-lighter">
            {dayjs(thread.created_at).format('DD/MM/YYYY • HH:mm')}
          </span>
        </div>

        {/* Thread Article Card */}
        <article className="border-2 border-ink bg-paper-light shadow-[5px_5px_0px_0px_#111]">
          {/* Author Header */}
          <div className="flex items-center justify-between gap-4 px-6 md:px-8 py-4 border-b border-ink/15 bg-paper">
            <Link
              href={`/users/${thread.user_id}`}
              className="flex items-center gap-3 min-w-0 group"
            >
              {authorAvatar ? (
                <img
                  src={authorAvatar}
                  alt={authorName}
                  className="w-10 h-10 object-cover border border-ink shrink-0"
                />
              ) : (
                <span className="w-10 h-10 bg-ink text-paper flex items-center justify-center font-mono text-sm font-bold shrink-0">
                  {authorInitial}
                </span>
              )}
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-sans text-sm font-semibold text-ink group-hover:text-red transition-colors truncate">
                    {authorName}
                  </span>
                  {getRoleBadge(thread.users?.role)}
                </div>
                <p className="font-mono text-[11px] text-ink-lighter truncate">
                  {thread.users?.username ? `@${thread.users.username} • ` : ''}
                  {dayjs(thread.created_at).fromNow()}
                </p>
              </div>
            </Link>

            {(userId === thread.user_id || userIsAdmin) && (
              <button
                type="button"
                onClick={handleDeleteThread}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 font-mono text-[11px] uppercase tracking-wider text-ink-lighter hover:text-red hover:border-red border border-transparent transition-colors shrink-0"
                aria-label="Xoá bài viết"
                title="Xoá bài viết"
              >
                <Trash2 size={15} />
                <span className="hidden sm:inline">Xoá</span>
              </button>
            )}
          </div>

          {/* Content Body */}
          <div className="p-6 md:p-8">
            <h1 className="font-serif text-2xl sm:text-3xl md:text-heading-2 font-bold text-ink leading-tight tracking-tight">
              {thread.title}
            </h1>

            <div className="whitespace-pre-wrap font-sans text-body text-ink leading-relaxed mt-5">
              {thread.content}
            </div>

            {attachmentUrl && (
              <div className="mt-6">
                <button
                  type="button"
                  onClick={() => setLightboxOpen(true)}
                  className="group relative block border-2 border-ink bg-paper-dark overflow-hidden max-w-2xl text-left"
                >
                  <img
                    src={attachmentUrl}
                    alt={thread.title}
                    className="w-full h-auto object-contain max-h-[460px]"
                  />
                  <span className="absolute bottom-2.5 right-2.5 bg-ink/85 text-paper px-2.5 py-1 font-mono text-[10px] uppercase tracking-wider inline-flex items-center gap-1.5 opacity-90 group-hover:bg-red transition-colors">
                    <ZoomIn size={12} /> Phóng to
                  </span>
                </button>
              </div>
            )}

            {/* Action Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 mt-8 pt-5 border-t border-ink/20">
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={handleLike}
                  className={`inline-flex items-center gap-2 px-4 py-2 border-2 font-mono text-xs uppercase tracking-wider transition-all active:scale-95 ${
                    liked
                      ? 'bg-red text-paper border-red shadow-[2px_2px_0px_0px_#111]'
                      : 'bg-paper text-ink border-ink hover:border-red hover:text-red'
                  }`}
                >
                  <Heart
                    size={15}
                    className={`transition-transform ${liked ? 'fill-paper text-paper scale-110' : ''}`}
                  />
                  <span>{liked ? 'Đã thích' : 'Thích'}</span>
                  <span className="font-bold">({thread.like_count || 0})</span>
                </button>

                <button
                  type="button"
                  onClick={() => commentInputRef.current?.focus()}
                  className="inline-flex items-center gap-2 px-3.5 py-2 border border-ink/30 bg-paper font-mono text-xs uppercase tracking-wider text-ink-lighter hover:border-ink hover:text-ink transition-colors"
                >
                  <MessageCircle size={14} />
                  <span>{comments.length} bình luận</span>
                </button>

                <span className="inline-flex items-center gap-1.5 px-2.5 py-2 font-mono text-xs uppercase tracking-wider text-ink-lighter">
                  <Eye size={14} />
                  {thread.view_count || 0}
                </span>
              </div>

              <button
                type="button"
                onClick={handleShare}
                className="inline-flex items-center gap-1.5 px-3 py-2 border border-ink/30 bg-paper font-mono text-xs uppercase tracking-wider text-ink-lighter hover:border-ink hover:text-ink transition-colors"
              >
                <Share2 size={13} /> Chia sẻ
              </button>
            </div>
          </div>
        </article>

        {/* Comments Section */}
        <section className="mt-10">
          <div className="flex items-center justify-between border-b border-ink/20 pb-3 mb-5">
            <h2 className="font-serif text-heading-3 font-bold text-ink">
              Bình luận <span className="text-ink-lighter font-normal">({comments.length})</span>
            </h2>
          </div>

          {/* Comment Composer */}
          {session?.user ? (
            <form
              onSubmit={handleComment}
              className="border-2 border-ink bg-paper-light p-4 mb-6"
            >
              <div className="flex items-start gap-3">
                {currentUserAvatar ? (
                  <img
                    src={currentUserAvatar}
                    alt={session.user.name || 'User'}
                    className="w-9 h-9 object-cover border border-ink shrink-0 hidden sm:block"
                  />
                ) : (
                  <span className="w-9 h-9 bg-ink text-paper hidden sm:flex items-center justify-center font-mono text-xs font-bold shrink-0">
                    {currentUserInitial}
                  </span>
                )}
                <div className="flex-1 min-w-0">
                  <textarea
                    ref={commentInputRef}
                    value={newComment}
                    onChange={(e) => setNewComment(e.target.value)}
                    onKeyDown={(e) => {
                      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                        e.preventDefault();
                        submitComment();
                      }
                    }}
                    placeholder="Chia sẻ ý kiến hoặc giải đáp của bạn..."
                    rows={3}
                    className="w-full border border-ink/30 bg-paper px-3.5 py-2.5 text-body-sm text-ink placeholder:text-ink-muted focus:border-ink focus:outline-none resize-y"
                  />
                  <div className="flex items-center justify-between gap-3 mt-2.5">
                    <span className="font-mono text-[10px] uppercase tracking-wider text-ink-lighter">
                      Ctrl + Enter để gửi nhanh
                    </span>
                    <button
                      type="submit"
                      disabled={sending || !newComment.trim()}
                      className="inline-flex items-center gap-2 bg-ink text-paper px-4 py-2 font-mono text-xs uppercase tracking-wider border-2 border-ink hover:bg-red hover:border-red transition-colors disabled:opacity-45"
                    >
                      {sending ? (
                        <Loader2 size={14} className="animate-spin" />
                      ) : (
                        <Send size={14} />
                      )}
                      Gửi bình luận
                    </button>
                  </div>
                </div>
              </div>
            </form>
          ) : (
            <div className="border border-ink/25 bg-paper-light p-4 mb-6 flex flex-wrap items-center justify-between gap-3">
              <p className="font-sans text-body-sm text-ink-lighter">
                Đăng nhập để thích bài viết và tham gia bình luận cùng cộng đồng.
              </p>
              <Link
                href="/login"
                className="font-mono text-xs uppercase tracking-wider px-4 py-2 bg-ink text-paper hover:bg-red transition-colors"
              >
                Đăng nhập
              </Link>
            </div>
          )}

          {/* Comment List */}
          <div className="space-y-3">
            {comments.length === 0 ? (
              <div className="text-center py-12 border-2 border-dashed border-ink/20 bg-paper-light">
                <MessageCircle size={32} className="mx-auto text-ink-lighter/40 mb-2" />
                <p className="font-sans text-body-sm text-ink-lighter">
                  Chưa có bình luận nào. Hãy mở đầu cuộc trò chuyện!
                </p>
              </div>
            ) : (
              comments.map((comment) => {
                const cAvatar = resolveAvatarSrc(comment.users?.avatar_url);
                const cName = comment.users?.name || 'Ẩn danh';
                const cInitial = cName.charAt(0).toUpperCase();
                const isThreadAuthor = comment.user_id === thread.user_id;

                return (
                  <div
                    key={comment.id}
                    className={`border bg-paper-light p-4 md:p-5 ${
                      isThreadAuthor ? 'border-ink/40 border-l-4 border-l-red' : 'border-ink/20'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-3 min-w-0 flex-1">
                        <Link href={`/users/${comment.user_id}`} className="shrink-0">
                          {cAvatar ? (
                            <img
                              src={cAvatar}
                              alt={cName}
                              className="w-8 h-8 object-cover border border-ink"
                            />
                          ) : (
                            <span className="w-8 h-8 bg-ink text-paper flex items-center justify-center font-mono text-xs font-bold">
                              {cInitial}
                            </span>
                          )}
                        </Link>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <Link
                              href={`/users/${comment.user_id}`}
                              className="font-sans text-sm font-semibold text-ink hover:text-red transition-colors"
                            >
                              {cName}
                            </Link>
                            {isThreadAuthor && (
                              <span className="font-mono text-[10px] uppercase tracking-wider px-1.5 py-0.5 bg-red text-paper">
                                TÁC GIẢ
                              </span>
                            )}
                            {getRoleBadge(comment.users?.role)}
                            <span
                              className="font-mono text-[11px] text-ink-lighter"
                              title={dayjs(comment.created_at).format('DD/MM/YYYY HH:mm')}
                            >
                              • {dayjs(comment.created_at).fromNow()}
                            </span>
                          </div>
                          <p className="font-sans text-body-sm text-ink mt-2 whitespace-pre-wrap leading-relaxed">
                            {comment.content}
                          </p>
                        </div>
                      </div>

                      {(userId === comment.user_id || userIsAdmin) && (
                        <button
                          type="button"
                          onClick={() => handleDeleteComment(comment.id, comment.user_id)}
                          className="text-ink-lighter hover:text-red shrink-0 p-1 transition-colors"
                          aria-label="Xoá bình luận"
                          title="Xoá bình luận"
                        >
                          <Trash2 size={14} />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>
      </div>

      {/* Attachment Lightbox */}
      {lightboxOpen && attachmentUrl && (
        <div
          className="fixed inset-0 z-50 bg-ink/85 flex items-center justify-center p-4"
          onClick={() => setLightboxOpen(false)}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="relative max-w-5xl max-h-[90vh] bg-paper border-2 border-ink p-2"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setLightboxOpen(false)}
              className="absolute -top-4 -right-4 w-9 h-9 bg-ink text-paper border-2 border-paper flex items-center justify-center hover:bg-red transition-colors"
              aria-label="Đóng ảnh"
            >
              <X size={18} />
            </button>
            <img
              src={attachmentUrl}
              alt={thread.title}
              className="max-w-full max-h-[84vh] object-contain"
            />
          </div>
        </div>
      )}
    </div>
  );
}
