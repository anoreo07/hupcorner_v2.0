'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { useSession } from 'next-auth/react';
import { getSiteReviews, submitSiteReview } from '@/lib/supabase';
import { isAdminRole } from '@/lib/auth-helpers';
import type { SiteReviewWithReplies } from '@/types/database';
import { toast } from 'react-hot-toast';
import { StarRating } from '@/components/ui/star-rating';
import { MessageCircle, Send, Trash2, ShieldCheck, Loader2 } from 'lucide-react';
import dayjs from 'dayjs';

export default function FeedbackClient() {
  const { data: session, status } = useSession();
  const currentUser = session?.user as any;
  const isLoggedIn = status === 'authenticated' && !!currentUser;
  const currentIsAdmin = isAdminRole(currentUser?.role);

  const [reviews, setReviews] = useState<SiteReviewWithReplies[]>([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState({
    rating: 5,
    title: '',
    content: '',
    user_name: '',
    is_anonymous: false,
  });
  const [submitting, setSubmitting] = useState(false);

  // Reply state per review
  const [replyingToId, setReplyingToId] = useState<string | null>(null);
  const [replyText, setReplyText] = useState('');
  const [submittingReply, setSubmittingReply] = useState(false);
  const [deletingReplyId, setDeletingReplyId] = useState<string | null>(null);

  useEffect(() => {
    getSiteReviews()
      .then(setReviews)
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim() || !form.content.trim()) {
      toast.error('Vui lòng điền đầy đủ thông tin');
      return;
    }
    setSubmitting(true);
    try {
      const resolvedUserName = isLoggedIn
        ? (form.is_anonymous ? undefined : (currentUser?.name || currentUser?.username || undefined))
        : (form.is_anonymous ? undefined : (form.user_name.trim() || undefined));

      await submitSiteReview({
        rating: form.rating,
        title: form.title.trim(),
        content: form.content.trim(),
        user_name: resolvedUserName,
        is_anonymous: form.is_anonymous,
      });
      toast.success('Đã gửi đánh giá!');
      setForm({ rating: 5, title: '', content: '', user_name: '', is_anonymous: false });
      const updated = await getSiteReviews();
      setReviews(updated);
    } catch (err: any) {
      toast.error(err.message || 'Gửi thất bại');
    } finally {
      setSubmitting(false);
    }
  };

  const handleReplySubmit = async (e: React.FormEvent, reviewId: string) => {
    e.preventDefault();
    if (!replyText.trim()) {
      toast.error('Vui lòng nhập nội dung phản hồi');
      return;
    }
    setSubmittingReply(true);
    try {
      const res = await fetch('/api/feedback/replies', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ review_id: reviewId, content: replyText.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Gửi phản hồi thất bại');
      }

      setReviews((prev) =>
        prev.map((rev) =>
          rev.id === reviewId ? { ...rev, replies: [...(rev.replies || []), data] } : rev
        )
      );
      setReplyText('');
      setReplyingToId(null);
      toast.success('Đã gửi phản hồi!');
    } catch (err: any) {
      toast.error(err.message || 'Không thể gửi phản hồi');
    } finally {
      setSubmittingReply(false);
    }
  };

  const handleDeleteReply = async (reviewId: string, replyId: string) => {
    if (!confirm('Bạn có chắc muốn xoá phản hồi này?')) return;
    setDeletingReplyId(replyId);
    try {
      const res = await fetch(`/api/feedback/replies?id=${encodeURIComponent(replyId)}`, {
        method: 'DELETE',
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || 'Xoá thất bại');
      }
      setReviews((prev) =>
        prev.map((rev) =>
          rev.id === reviewId
            ? { ...rev, replies: (rev.replies || []).filter((r) => r.id !== replyId) }
            : rev
        )
      );
      toast.success('Đã xoá phản hồi');
    } catch (err: any) {
      toast.error(err.message || 'Không thể xoá phản hồi');
    } finally {
      setDeletingReplyId(null);
    }
  };

  return (
    <div className="arionear-container py-6 md:py-10">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16">
        {/* Form */}
        <section className="lg:col-span-5 space-y-8 lg:sticky lg:top-24 self-start">
          <div>
            <p className="label-red mb-3">GÓP Ý</p>
            <h1 className="page-heading">Đánh giá</h1>
            <p className="subheading mt-2">Giúp chúng tôi cải thiện nền tảng HUP Corner.</p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-6">
            <div className="space-y-1.5">
              <label className="font-mono text-meta uppercase tracking-[0.15em] text-ink-lighter">Đánh giá</label>
              <StarRating value={form.rating} onChange={(n) => setForm((f) => ({ ...f, rating: n }))} size={28} />
            </div>

            <div className="space-y-1.5">
              <label className="font-mono text-meta uppercase tracking-[0.15em] text-ink-lighter">Tiêu đề *</label>
              <input
                type="text"
                value={form.title}
                onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                className="input-field"
                placeholder="Tóm tắt ý kiến của bạn"
                required
              />
            </div>

            <div className="space-y-1.5">
              <label className="font-mono text-meta uppercase tracking-[0.15em] text-ink-lighter">Nội dung *</label>
              <textarea
                value={form.content}
                onChange={(e) => setForm((f) => ({ ...f, content: e.target.value }))}
                className="input-field min-h-[120px]"
                placeholder="Chia sẻ ý kiến của bạn..."
                required
              />
            </div>

            {isLoggedIn ? (
              <div className="space-y-2.5">
                <p className="font-mono text-meta uppercase tracking-[0.15em] text-ink-lighter">
                  Chế độ hiển thị
                </p>
                <div className="flex flex-col gap-2.5">
                  <label className="flex items-center gap-3 cursor-pointer">
                    <input
                      type="radio"
                      name="feedback-visibility"
                      checked={!form.is_anonymous}
                      onChange={() => setForm((f) => ({ ...f, is_anonymous: false }))}
                      className="w-4 h-4 accent-ink"
                    />
                    <span className="font-sans text-body-sm text-ink">
                      Hiển thị tên:{' '}
                      <strong className="font-medium">
                        {currentUser?.name || currentUser?.username || 'Sinh viên HUP'}
                      </strong>
                    </span>
                  </label>
                  <label className="flex items-center gap-3 cursor-pointer">
                    <input
                      type="radio"
                      name="feedback-visibility"
                      checked={form.is_anonymous}
                      onChange={() => setForm((f) => ({ ...f, is_anonymous: true }))}
                      className="w-4 h-4 accent-ink"
                    />
                    <span className="font-sans text-body-sm text-ink">
                      Gửi ẩn danh
                    </span>
                  </label>
                </div>
              </div>
            ) : (
              <>
                <div className="space-y-1.5">
                  <label className="font-mono text-meta uppercase tracking-[0.15em] text-ink-lighter">Tên (không bắt buộc)</label>
                  <input
                    type="text"
                    value={form.user_name}
                    onChange={(e) => setForm((f) => ({ ...f, user_name: e.target.value }))}
                    className="input-field"
                    placeholder="Tên của bạn"
                  />
                </div>

                <label className="flex items-center gap-3">
                  <input
                    type="checkbox"
                    checked={form.is_anonymous}
                    onChange={(e) => setForm((f) => ({ ...f, is_anonymous: e.target.checked }))}
                    className="w-4 h-4 border border-ink"
                  />
                  <span className="font-mono text-meta uppercase tracking-[0.15em] text-ink-lighter">Gửi ẩn danh</span>
                </label>
              </>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="btn-primary w-full disabled:opacity-50"
            >
              {submitting ? 'Đang gửi...' : 'Gửi đánh giá'}
            </button>
          </form>
        </section>

        {/* Reviews & Replies */}
        <section className="lg:col-span-7">
          <div className="flex items-center justify-between mb-8">
            <div>
              <p className="label-red mb-3">CỘNG ĐỒNG</p>
              <h2 className="section-heading">Đánh giá từ cộng đồng</h2>
              <p className="subheading mt-2">Ý kiến và trao đổi từ sinh viên HUP &amp; Ban quản trị.</p>
            </div>
          </div>

          {loading ? (
            <div className="flex items-center justify-center py-20">
              <div className="w-8 h-8 border-2 border-ink/10 border-t-ink rounded-full animate-spin" />
            </div>
          ) : reviews.length > 0 ? (
            <div className="space-y-6">
              {reviews.map((review) => {
                const replies = review.replies || [];
                const isReplying = replyingToId === review.id;

                return (
                  <div key={review.id} className="card p-6">
                    <div className="flex items-center gap-2 mb-3">
                      <StarRating value={review.rating} readonly size={16} />
                      <span className="ml-auto font-mono text-meta uppercase tracking-[0.1em] text-ink-lighter">
                        {dayjs(review.created_at).format('DD/MM/YYYY')}
                      </span>
                    </div>

                    <h3 className="font-serif text-heading-4 font-bold text-ink mb-2">{review.title}</h3>
                    <p className="text-body-sm text-ink-lighter whitespace-pre-wrap">{review.content}</p>

                    <div className="flex items-center justify-between gap-4 mt-4 pt-3 border-t border-ink/15">
                      <p className="font-mono text-meta uppercase tracking-[0.1em] text-ink-lighter">
                        {review.is_anonymous ? 'Ẩn danh' : review.user_name || 'Sinh viên HUP'}
                      </p>

                      <button
                        type="button"
                        onClick={() => {
                          if (isReplying) {
                            setReplyingToId(null);
                            setReplyText('');
                          } else {
                            setReplyingToId(review.id);
                            setReplyText('');
                          }
                        }}
                        className="inline-flex items-center gap-1.5 font-mono text-meta uppercase tracking-[0.12em] text-ink hover:text-red transition-colors"
                      >
                        <MessageCircle size={13} />
                        Trả lời{replies.length > 0 ? ` (${replies.length})` : ''}
                      </button>
                    </div>

                    {/* Replies thread */}
                    {replies.length > 0 && (
                      <div className="mt-4 space-y-3 pl-3 md:pl-4 border-l-2 border-ink/20">
                        {replies.map((reply) => {
                          const canDelete =
                            currentIsAdmin || (currentUser?.id && reply.user_id && currentUser.id === reply.user_id);

                          return (
                            <div
                              key={reply.id}
                              className={`p-3.5 border ${
                                reply.is_admin
                                  ? 'border-red/40 bg-red/[0.03]'
                                  : 'border-ink/15 bg-paper-light'
                              }`}
                            >
                              <div className="flex items-start justify-between gap-3">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="font-serif font-bold text-body-sm text-ink">
                                    {reply.author_name}
                                  </span>
                                  {reply.is_admin ? (
                                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 border border-red bg-red text-paper font-mono text-[10px] uppercase tracking-[0.12em]">
                                      <ShieldCheck size={10} /> ADMIN
                                    </span>
                                  ) : reply.author_role === 'PHARMACY_STUDENT' ? (
                                    <span className="px-1.5 py-0.5 border border-ink/30 bg-paper text-ink font-mono text-[10px] uppercase tracking-[0.12em]">
                                      SV DƯỢC
                                    </span>
                                  ) : null}
                                  <span className="font-mono text-[11px] text-ink-lighter">
                                    {dayjs(reply.created_at).format('DD/MM/YYYY HH:mm')}
                                  </span>
                                </div>

                                {canDelete && (
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteReply(review.id, reply.id)}
                                    disabled={deletingReplyId === reply.id}
                                    className="text-ink-lighter hover:text-red transition-colors shrink-0 disabled:opacity-50"
                                    aria-label="Xoá phản hồi"
                                  >
                                    {deletingReplyId === reply.id ? (
                                      <Loader2 size={13} className="animate-spin" />
                                    ) : (
                                      <Trash2 size={13} />
                                    )}
                                  </button>
                                )}
                              </div>
                              <p className="font-sans text-body-sm text-ink mt-1.5 whitespace-pre-wrap">
                                {reply.content}
                              </p>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {/* Inline reply composer */}
                    {isReplying && (
                      <div className="mt-4 pt-4 border-t border-ink/15">
                        {isLoggedIn ? (
                          <form onSubmit={(e) => handleReplySubmit(e, review.id)} className="space-y-3">
                            <div className="flex items-center justify-between">
                              <span className="font-mono text-meta uppercase tracking-[0.12em] text-ink-lighter">
                                Phản hồi với tư cách{' '}
                                <strong className={currentIsAdmin ? 'text-red' : 'text-ink'}>
                                  {currentIsAdmin ? 'Quản trị viên (Admin)' : currentUser?.name || currentUser?.username}
                                </strong>
                              </span>
                            </div>
                            <textarea
                              value={replyText}
                              onChange={(e) => setReplyText(e.target.value)}
                              placeholder="Viết phản hồi của bạn..."
                              rows={2}
                              maxLength={1000}
                              className="input-field min-h-[76px] resize-y"
                              required
                            />
                            <div className="flex items-center justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  setReplyingToId(null);
                                  setReplyText('');
                                }}
                                className="btn-outline px-4 py-2 text-xs"
                              >
                                Huỷ
                              </button>
                              <button
                                type="submit"
                                disabled={submittingReply || !replyText.trim()}
                                className="btn-primary px-4 py-2 text-xs disabled:opacity-50"
                              >
                                {submittingReply ? (
                                  <Loader2 size={13} className="animate-spin" />
                                ) : (
                                  <Send size={13} />
                                )}
                                Gửi phản hồi
                              </button>
                            </div>
                          </form>
                        ) : (
                          <div className="flex items-center justify-between gap-4 border border-ink/20 bg-paper-light px-4 py-3">
                            <p className="font-sans text-body-sm text-ink-lighter">
                              Vui lòng đăng nhập để trả lời đánh giá này.
                            </p>
                            <Link href="/login" className="btn-primary px-4 py-2 text-xs shrink-0">
                              Đăng nhập
                            </Link>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="card p-12 text-center">
              <p className="text-body-sm text-ink-lighter">Chưa có đánh giá nào. Hãy là người đầu tiên!</p>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
