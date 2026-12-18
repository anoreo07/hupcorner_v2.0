'use client';

import { useState, useEffect, useMemo } from 'react';
import { useSession } from 'next-auth/react';
import Link from 'next/link';
import { getForumThreads } from '@/lib/user';
import { resolveAvatarSrc } from '@/components/ui/avatar-preview-modal';
import type { ForumThread, User } from '@/types/database';
import {
  Loader2,
  MessageCircle,
  Eye,
  Heart,
  Plus,
  Search,
  X,
  ArrowRight,
  Image as ImageIcon,
  Flame,
  Clock,
  TrendingUp,
} from 'lucide-react';
import dayjs from 'dayjs';
import relativeTime from 'dayjs/plugin/relativeTime';
import 'dayjs/locale/vi';

dayjs.extend(relativeTime);
dayjs.locale('vi');

type SortKey = 'newest' | 'likes' | 'comments' | 'views';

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

export default function ForumPage() {
  const { data: session } = useSession();
  const [threads, setThreads] = useState<(ForumThread & { users?: Partial<User> })[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<SortKey>('newest');
  const [showCharacter, setShowCharacter] = useState(true);
  const [fadingOut, setFadingOut] = useState(false);

  useEffect(() => {
    loadThreads();

    const hasSeen = sessionStorage.getItem('hup_corner_forum_character');
    if (hasSeen) {
      setShowCharacter(false);
      return;
    }

    let hideTimer: ReturnType<typeof setTimeout> | null = null;
    const timer = setTimeout(() => {
      setFadingOut(true);
      hideTimer = setTimeout(() => {
        setShowCharacter(false);
        sessionStorage.setItem('hup_corner_forum_character', 'true');
      }, 500);
    }, 8000);

    return () => {
      clearTimeout(timer);
      if (hideTimer) clearTimeout(hideTimer);
    };
  }, []);

  const loadThreads = async () => {
    try {
      const data = await getForumThreads();
      setThreads(data);
    } catch {
      // silent
    } finally {
      setLoading(false);
    }
  };

  const stats = useMemo(() => {
    return threads.reduce(
      (acc, t) => {
        acc.likes += t.like_count || 0;
        acc.comments += t.comment_count || 0;
        acc.views += t.view_count || 0;
        return acc;
      },
      { likes: 0, comments: 0, views: 0 }
    );
  }, [threads]);

  const filteredThreads = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = q
      ? threads.filter((t) => {
          const title = (t.title || '').toLowerCase();
          const content = (t.content || '').toLowerCase();
          const author = (t.users?.name || '').toLowerCase();
          const username = (t.users?.username || '').toLowerCase();
          return (
            title.includes(q) ||
            content.includes(q) ||
            author.includes(q) ||
            username.includes(q)
          );
        })
      : [...threads];

    list.sort((a, b) => {
      if (sortBy === 'likes') {
        return (b.like_count || 0) - (a.like_count || 0) || new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
      }
      if (sortBy === 'comments') {
        return (b.comment_count || 0) - (a.comment_count || 0) || new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
      }
      if (sortBy === 'views') {
        return (b.view_count || 0) - (a.view_count || 0) || new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
      }
      return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
    });

    return list;
  }, [threads, searchQuery, sortBy]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-paper">
        <Loader2 size={32} className="animate-spin text-ink-lighter" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-paper">
      <div className="arionear-container py-10 md:py-12">
        {/* Editorial Header */}
        <div className="border-b-2 border-ink pb-6">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-5">
            <div>
              <p className="font-mono text-meta uppercase tracking-[0.2em] text-red mb-2">
                Cộng đồng học thuật • HUP Corner
              </p>
              <h1 className="font-serif text-4xl md:text-heading-1 font-bold text-ink leading-[0.95] tracking-tight">
                Diễn đàn <span className="italic font-normal">thảo luận</span>
              </h1>
              <p className="font-sans text-body-sm text-ink-lighter mt-2 max-w-xl">
                Trao đổi kiến thức, hỏi đáp môn học và chia sẻ kinh nghiệm cùng sinh viên Trường Đại học Dược Hà Nội.
              </p>
            </div>

            {session?.user ? (
              <Link
                href="/forum/new"
                className="btn-primary text-sm py-3 px-6 inline-flex items-center justify-center gap-2 shrink-0"
              >
                <Plus size={16} /> Đăng bài mới
              </Link>
            ) : (
              <Link
                href="/login"
                className="btn-secondary text-sm py-3 px-6 inline-flex items-center justify-center gap-2 shrink-0"
              >
                Đăng nhập để đăng bài
              </Link>
            )}
          </div>

          {/* Real Aggregate Metrics */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-6">
            <div className="border border-ink/20 bg-paper-light px-4 py-3">
              <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-ink-lighter">
                Bài thảo luận
              </p>
              <p className="font-serif text-2xl font-bold text-ink mt-0.5">{threads.length}</p>
            </div>
            <div className="border border-ink/20 bg-paper-light px-4 py-3">
              <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-ink-lighter">
                Lượt thích
              </p>
              <p className="font-serif text-2xl font-bold text-red mt-0.5">{stats.likes}</p>
            </div>
            <div className="border border-ink/20 bg-paper-light px-4 py-3">
              <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-ink-lighter">
                Bình luận
              </p>
              <p className="font-serif text-2xl font-bold text-ink mt-0.5">{stats.comments}</p>
            </div>
            <div className="border border-ink/20 bg-paper-light px-4 py-3">
              <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-ink-lighter">
                Lượt xem
              </p>
              <p className="font-serif text-2xl font-bold text-ink mt-0.5">{stats.views}</p>
            </div>
          </div>
        </div>

        {/* Search & Sort Controls */}
        {threads.length > 0 && (
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 mt-6">
            <div className="relative flex-1 max-w-md">
              <Search
                size={15}
                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-lighter pointer-events-none"
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm theo tiêu đề, nội dung hoặc tác giả..."
                className="w-full border border-ink/30 bg-paper-light pl-10 pr-9 py-2.5 font-sans text-body-sm text-ink placeholder:text-ink-muted focus:border-ink focus:outline-none transition-colors"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-lighter hover:text-ink"
                  aria-label="Xoá tìm kiếm"
                >
                  <X size={14} />
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { key: 'newest', label: 'Mới nhất', icon: Clock },
                  { key: 'likes', label: 'Nhiều tim', icon: Heart },
                  { key: 'comments', label: 'Sôi nổi', icon: Flame },
                  { key: 'views', label: 'Xem nhiều', icon: TrendingUp },
                ] as const
              ).map(({ key, label, icon: Icon }) => {
                const active = sortBy === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setSortBy(key)}
                    className={`inline-flex items-center gap-1.5 px-3 py-2 font-mono text-[11px] uppercase tracking-wider border transition-colors ${
                      active
                        ? 'bg-ink text-paper border-ink'
                        : 'bg-paper-light text-ink-lighter border-ink/25 hover:border-ink hover:text-ink'
                    }`}
                  >
                    <Icon size={12} />
                    {label}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Thread List */}
        <div className="mt-6 space-y-4">
          {threads.length === 0 ? (
            <div className="text-center py-20 border-2 border-dashed border-ink/25 bg-paper-light">
              <MessageCircle size={44} className="mx-auto text-ink-lighter/40 mb-3" />
              <p className="font-serif text-xl font-bold text-ink">Chưa có bài thảo luận nào</p>
              <p className="font-sans text-body-sm text-ink-lighter mt-1">
                Hãy là người đầu tiên mở chủ đề trao đổi cùng cộng đồng HUP.
              </p>
              {session?.user && (
                <Link
                  href="/forum/new"
                  className="btn-primary inline-flex items-center gap-2 mt-5 text-sm py-2.5 px-5"
                >
                  <Plus size={16} /> Tạo bài viết đầu tiên
                </Link>
              )}
            </div>
          ) : filteredThreads.length === 0 ? (
            <div className="text-center py-16 border border-dashed border-ink/25 bg-paper-light">
              <Search size={32} className="mx-auto text-ink-lighter/40 mb-2" />
              <p className="font-sans text-body-sm text-ink-lighter">
                Không tìm thấy bài viết nào khớp với &ldquo;{searchQuery}&rdquo;.
              </p>
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="mt-3 font-mono text-meta uppercase tracking-wider text-red hover:underline"
              >
                Xoá bộ lọc tìm kiếm
              </button>
            </div>
          ) : (
            filteredThreads.map((thread) => {
              const avatarSrc = resolveAvatarSrc(thread.users?.avatar_url);
              const authorName = thread.users?.name || 'Ẩn danh';
              const authorInitial = authorName.charAt(0).toUpperCase();
              const hasImage = Boolean(thread.image_url);

              return (
                <Link
                  key={thread.id}
                  href={`/forum/${thread.id}`}
                  className="group block border-2 border-ink bg-paper-light hover:shadow-[5px_5px_0px_0px_#111] hover:-translate-x-0.5 hover:-translate-y-0.5 transition-all"
                >
                  <div className="p-5 md:p-6">
                    {/* Author & Date Row */}
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        {avatarSrc ? (
                          <img
                            src={avatarSrc}
                            alt={authorName}
                            className="w-7 h-7 object-cover border border-ink shrink-0"
                          />
                        ) : (
                          <span className="w-7 h-7 bg-ink text-paper flex items-center justify-center font-mono text-xs font-bold shrink-0">
                            {authorInitial}
                          </span>
                        )}
                        <div className="flex flex-wrap items-center gap-2 min-w-0">
                          <span className="font-sans text-sm font-semibold text-ink truncate">
                            {authorName}
                          </span>
                          {thread.users?.username && (
                            <span className="font-mono text-[11px] text-ink-lighter truncate">
                              @{thread.users.username}
                            </span>
                          )}
                          {getRoleBadge(thread.users?.role)}
                        </div>
                      </div>

                      <span
                        className="font-mono text-[11px] uppercase tracking-wider text-ink-lighter shrink-0"
                        title={dayjs(thread.created_at).format('DD/MM/YYYY HH:mm')}
                      >
                        {dayjs(thread.created_at).fromNow()}
                      </span>
                    </div>

                    {/* Title, Excerpt & Optional Real Attachment Thumbnail */}
                    <div className="flex flex-col sm:flex-row gap-4 sm:items-start">
                      <div className="flex-1 min-w-0">
                        <h2 className="font-serif font-bold text-xl md:text-2xl text-ink group-hover:text-red transition-colors leading-snug">
                          {thread.title}
                        </h2>
                        <p className="font-sans text-body-sm text-ink-light mt-2 line-clamp-3 leading-relaxed">
                          {thread.content}
                        </p>
                      </div>

                      {hasImage && thread.image_url && (
                        <div className="relative w-full sm:w-36 h-40 sm:h-28 border border-ink bg-paper-dark overflow-hidden shrink-0">
                          <img
                            src={`/api/telegram/preview?fileId=${encodeURIComponent(thread.image_url)}&mimeType=image/jpeg&botIndex=${thread.telegram_bot_index || 1}`}
                            alt={thread.title}
                            loading="lazy"
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                          />
                          <span className="absolute bottom-1.5 right-1.5 bg-ink/85 text-paper px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-wider inline-flex items-center gap-1">
                            <ImageIcon size={10} /> Ảnh
                          </span>
                        </div>
                      )}
                    </div>

                    {/* Metrics Footer */}
                    <div className="flex flex-wrap items-center justify-between gap-3 mt-4 pt-3.5 border-t border-ink/15">
                      <div className="flex items-center gap-4 font-mono text-meta uppercase tracking-wider text-ink-lighter">
                        <span
                          className={`inline-flex items-center gap-1.5 ${
                            (thread.like_count || 0) > 0 ? 'text-red font-medium' : ''
                          }`}
                        >
                          <Heart
                            size={13}
                            className={(thread.like_count || 0) > 0 ? 'fill-red/20 text-red' : ''}
                          />
                          {thread.like_count || 0}
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <MessageCircle size={13} />
                          {thread.comment_count || 0}
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <Eye size={13} />
                          {thread.view_count || 0}
                        </span>
                      </div>

                      <span className="inline-flex items-center gap-1 font-mono text-[11px] uppercase tracking-widest text-ink-lighter group-hover:text-red transition-colors">
                        Đọc thảo luận <ArrowRight size={12} className="group-hover:translate-x-0.5 transition-transform" />
                      </span>
                    </div>
                  </div>
                </Link>
              );
            })
          )}
        </div>
      </div>

      {/* Character chat bubble */}
      {showCharacter && (
        <div
          className={`fixed bottom-6 right-6 z-50 flex items-end gap-0 transition-all duration-500 ${
            fadingOut ? 'opacity-0 translate-y-4' : 'opacity-100 translate-y-0'
          }`}
        >
          <div className="relative bg-paper border-2 border-ink p-4 max-w-[260px] shadow-[4px_4px_0px_0px_#111]">
            <p className="font-sans text-body-sm text-ink leading-relaxed">
              Hãy sử dụng diễn đàn một cách văn minh nhé! {'\uD83D\uDE0A'}
            </p>
            <div className="absolute -right-[11px] bottom-3 w-0 h-0 border-t-[8px] border-t-transparent border-l-[12px] border-l-ink border-b-[8px] border-b-transparent" />
            <div className="absolute -right-[9px] bottom-3 w-0 h-0 border-t-[6px] border-t-transparent border-l-[10px] border-l-paper border-b-[6px] border-b-transparent" />
          </div>
          <img
            src="/character.png"
            alt="Character"
            className="w-28 h-28 object-contain -ml-[1px]"
          />
        </div>
      )}
    </div>
  );
}
