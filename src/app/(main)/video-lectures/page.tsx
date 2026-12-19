'use client';

import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { useSession } from 'next-auth/react';
import { useRouter } from 'next/navigation';
import { getVideoLectures } from '@/lib/user';
import { getMajors } from '@/lib/supabase';
import { useUploadModal } from '@/hooks/use-upload-modal';
import type { VideoLecture, Major } from '@/types/database';
import toast from 'react-hot-toast';
import {
  Loader2,
  Play,
  Search,
  X,
  Plus,
  GraduationCap,
  BookOpen,
  ExternalLink,
  Share2,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  SlidersHorizontal,
  Video,
  ListVideo,
  RotateCcw,
} from 'lucide-react';
import { isPharmacyOrAdmin } from '@/lib/auth-helpers';
import dayjs from 'dayjs';
import relativeTime from 'dayjs/plugin/relativeTime';
import 'dayjs/locale/vi';

dayjs.extend(relativeTime);
dayjs.locale('vi');

type SortKey = 'newest' | 'oldest' | 'title';
type WatchFilter = 'all' | 'unwatched' | 'watched';

const WATCHED_STORAGE_KEY = 'hup_corner_watched_videos';

function getYoutubeId(url: string): string | null {
  try {
    const parsed = new URL(url.trim());
    const host = parsed.hostname.toLowerCase();
    if (host === 'youtu.be') return parsed.pathname.slice(1).split('/')[0] || null;
    if (host === 'youtube.com' || host === 'www.youtube.com' || host === 'm.youtube.com') {
      if (parsed.pathname === '/watch') return parsed.searchParams.get('v');
      const m = parsed.pathname.match(/^\/(?:shorts|embed|live)\/([^/?#]+)/);
      if (m) return m[1];
    }
    return null;
  } catch {
    return null;
  }
}

export default function VideoLecturesPage() {
  const { data: session, status } = useSession();
  const router = useRouter();
  const { openModal } = useUploadModal();

  const [videos, setVideos] = useState<VideoLecture[]>([]);
  const [majors, setMajors] = useState<Major[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeVideo, setActiveVideo] = useState<VideoLecture | null>(null);

  // Filters & search
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSubject, setSelectedSubject] = useState<string>('ALL');
  const [selectedMajorId, setSelectedMajorId] = useState<string>('ALL');
  const [selectedLecturer, setSelectedLecturer] = useState<string>('ALL');
  const [sortBy, setSortBy] = useState<SortKey>('newest');
  const [watchFilter, setWatchFilter] = useState<WatchFilter>('all');

  // Watched history persisted locally for the student
  const [watchedIds, setWatchedIds] = useState<string[]>([]);

  const playerSectionRef = useRef<HTMLDivElement | null>(null);

  const user = session?.user as any;
  const canAccess = isPharmacyOrAdmin(user?.role);

  const loadData = useCallback(async () => {
    try {
      const [videoData, majorData] = await Promise.all([
        getVideoLectures(),
        getMajors().catch(() => [] as Major[]),
      ]);
      setVideos(videoData);
      setMajors(majorData);
    } catch {
      // silent
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(WATCHED_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) setWatchedIds(parsed);
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    if (status === 'unauthenticated') {
      toast.error('Bạn cần đăng nhập là sinh viên Dược để truy cập mục này.');
      router.push('/login');
      return;
    }
    if (status === 'authenticated' && !canAccess) {
      toast.error('Bạn cần là sinh viên Dược để truy cập mục này.');
      router.push('/home');
      return;
    }
    if (status === 'authenticated') {
      loadData();
    }
  }, [status, canAccess, router, loadData]);

  // Auto-refresh list if user uploads a new video lecture via the modal
  useEffect(() => {
    const onVideosRefresh = () => {
      loadData();
    };
    window.addEventListener('hup-videos-refresh', onVideosRefresh);
    return () => window.removeEventListener('hup-videos-refresh', onVideosRefresh);
  }, [loadData]);

  const majorMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const m of majors) {
      map.set(m.id, m.name);
    }
    return map;
  }, [majors]);

  const subjectOptions = useMemo(() => {
    const set = new Set<string>();
    for (const v of videos) {
      if (v.subject_name?.trim()) set.add(v.subject_name.trim());
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'vi'));
  }, [videos]);

  const lecturerOptions = useMemo(() => {
    const set = new Set<string>();
    for (const v of videos) {
      if (v.lecturer_name?.trim()) set.add(v.lecturer_name.trim());
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'vi'));
  }, [videos]);

  const availableMajors = useMemo(() => {
    const usedIds = new Set(videos.map((v) => v.major_id).filter(Boolean));
    return majors.filter((m) => usedIds.has(m.id));
  }, [videos, majors]);

  const watchedSet = useMemo(() => new Set(watchedIds), [watchedIds]);

  const watchedInCurrentLibraryCount = useMemo(() => {
    return videos.filter((v) => watchedSet.has(v.id)).length;
  }, [videos, watchedSet]);

  const filteredVideos = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    const list = videos.filter((v) => {
      if (selectedSubject !== 'ALL' && (v.subject_name?.trim() || '') !== selectedSubject) {
        return false;
      }
      if (selectedMajorId !== 'ALL' && (v.major_id || '') !== selectedMajorId) {
        return false;
      }
      if (selectedLecturer !== 'ALL' && (v.lecturer_name?.trim() || '') !== selectedLecturer) {
        return false;
      }
      if (watchFilter === 'watched' && !watchedSet.has(v.id)) {
        return false;
      }
      if (watchFilter === 'unwatched' && watchedSet.has(v.id)) {
        return false;
      }
      if (q) {
        const haystacks = [
          v.title,
          v.subject_name,
          v.subject_code,
          v.lecturer_name,
          v.description,
          v.major_id ? majorMap.get(v.major_id) : '',
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!haystacks.includes(q)) return false;
      }
      return true;
    });

    list.sort((a, b) => {
      if (sortBy === 'oldest') {
        return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
      }
      if (sortBy === 'title') {
        return a.title.localeCompare(b.title, 'vi');
      }
      return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
    });

    return list;
  }, [
    videos,
    searchQuery,
    selectedSubject,
    selectedMajorId,
    selectedLecturer,
    watchFilter,
    watchedSet,
    sortBy,
    majorMap,
  ]);

  const hasActiveFilters =
    Boolean(searchQuery.trim()) ||
    selectedSubject !== 'ALL' ||
    selectedMajorId !== 'ALL' ||
    selectedLecturer !== 'ALL' ||
    watchFilter !== 'all';

  const resetFilters = () => {
    setSearchQuery('');
    setSelectedSubject('ALL');
    setSelectedMajorId('ALL');
    setSelectedLecturer('ALL');
    setWatchFilter('all');
    setSortBy('newest');
  };

  const markAsWatched = (videoId: string) => {
    setWatchedIds((prev) => {
      if (prev.includes(videoId)) return prev;
      const next = [...prev, videoId];
      try {
        localStorage.setItem(WATCHED_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const toggleWatched = (videoId: string) => {
    setWatchedIds((prev) => {
      const next = prev.includes(videoId)
        ? prev.filter((id) => id !== videoId)
        : [...prev, videoId];
      try {
        localStorage.setItem(WATCHED_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const handleSelectVideo = (video: VideoLecture) => {
    setActiveVideo(video);
    markAsWatched(video.id);
    requestAnimationFrame(() => {
      playerSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  };

  const handleShareVideo = async (video: VideoLecture) => {
    try {
      await navigator.clipboard.writeText(video.youtube_url);
      toast.success('Đã sao chép liên kết bài giảng');
    } catch {
      toast.error('Không thể sao chép liên kết');
    }
  };

  const activeYoutubeId = activeVideo ? getYoutubeId(activeVideo.youtube_url) : null;

  // Playlist navigation inside filtered list
  const activeIndex = activeVideo
    ? filteredVideos.findIndex((v) => v.id === activeVideo.id)
    : -1;
  const prevVideo = activeIndex > 0 ? filteredVideos[activeIndex - 1] : null;
  const nextVideo =
    activeIndex >= 0 && activeIndex < filteredVideos.length - 1
      ? filteredVideos[activeIndex + 1]
      : null;

  const upNextVideos = useMemo(() => {
    if (!activeVideo) return [];
    const sameSubject = videos.filter(
      (v) =>
        v.id !== activeVideo.id &&
        activeVideo.subject_name &&
        v.subject_name?.trim().toLowerCase() === activeVideo.subject_name.trim().toLowerCase()
    );
    const others = filteredVideos.filter(
      (v) => v.id !== activeVideo.id && !sameSubject.some((s) => s.id === v.id)
    );
    return [...sameSubject, ...others].slice(0, 6);
  }, [activeVideo, videos, filteredVideos]);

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
        {/* Editorial Header Band */}
        <div className="border-b-2 border-ink pb-6">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-5">
            <div>
              <p className="font-mono text-meta uppercase tracking-[0.2em] text-red mb-2">
                Thư viện video học thuật • Sinh viên Dược HUP
              </p>
              <h1 className="font-serif text-4xl md:text-heading-1 font-bold text-ink leading-[0.95] tracking-tight">
                Bài giảng <span className="italic font-normal">trực tuyến</span>
              </h1>
              <p className="font-sans text-body-sm text-ink-lighter mt-2 max-w-2xl">
                Hệ thống video bài giảng theo môn học và giảng viên dành riêng cho sinh viên Trường Đại học Dược Hà Nội.
              </p>
            </div>

            <button
              type="button"
              onClick={() => openModal('video')}
              className="btn-primary text-sm py-3 px-6 inline-flex items-center justify-center gap-2 shrink-0"
            >
              <Plus size={16} /> Đăng bài giảng
            </button>
          </div>

          {/* Real Aggregate Metrics */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-6">
            <div className="border border-ink/20 bg-paper-light px-4 py-3">
              <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-ink-lighter">
                Tổng bài giảng
              </p>
              <p className="font-serif text-2xl font-bold text-ink mt-0.5">{videos.length}</p>
            </div>
            <div className="border border-ink/20 bg-paper-light px-4 py-3">
              <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-ink-lighter">
                Môn học
              </p>
              <p className="font-serif text-2xl font-bold text-red mt-0.5">
                {subjectOptions.length}
              </p>
            </div>
            <div className="border border-ink/20 bg-paper-light px-4 py-3">
              <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-ink-lighter">
                Giảng viên
              </p>
              <p className="font-serif text-2xl font-bold text-ink mt-0.5">
                {lecturerOptions.length}
              </p>
            </div>
            <div className="border border-ink/20 bg-paper-light px-4 py-3">
              <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-ink-lighter">
                Đã xem
              </p>
              <p className="font-serif text-2xl font-bold text-ink mt-0.5">
                {watchedInCurrentLibraryCount}
                <span className="font-mono text-xs font-normal text-ink-lighter">
                  /{videos.length}
                </span>
              </p>
            </div>
          </div>
        </div>

        {/* Active Cinema Player Stage */}
        {activeVideo && (
          <div ref={playerSectionRef} className="mt-8 scroll-mt-24">
            <div className="border-2 border-ink bg-paper-light shadow-[6px_6px_0px_0px_#111]">
              {/* Player Top Header */}
              <div className="flex flex-wrap items-center justify-between gap-3 px-4 md:px-6 py-3 border-b-2 border-ink bg-paper">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="inline-flex items-center gap-1.5 px-2 py-0.5 bg-red text-paper font-mono text-[10px] uppercase tracking-widest shrink-0">
                    <Play size={10} className="fill-paper" /> Đang phát
                  </span>
                  {activeVideo.subject_code && (
                    <span className="font-mono text-[11px] uppercase tracking-wider px-2 py-0.5 border border-ink/30 bg-paper-light text-ink shrink-0">
                      {activeVideo.subject_code}
                    </span>
                  )}
                  <span className="font-sans text-sm font-semibold text-ink truncate">
                    {activeVideo.title}
                  </span>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => prevVideo && handleSelectVideo(prevVideo)}
                    disabled={!prevVideo}
                    className="p-1.5 border border-ink/25 bg-paper-light text-ink hover:border-ink disabled:opacity-35 transition-colors"
                    title="Bài trước"
                    aria-label="Bài trước"
                  >
                    <ChevronLeft size={15} />
                  </button>
                  <button
                    type="button"
                    onClick={() => nextVideo && handleSelectVideo(nextVideo)}
                    disabled={!nextVideo}
                    className="p-1.5 border border-ink/25 bg-paper-light text-ink hover:border-ink disabled:opacity-35 transition-colors"
                    title="Bài tiếp theo"
                    aria-label="Bài tiếp theo"
                  >
                    <ChevronRight size={15} />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleShareVideo(activeVideo)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-ink/25 bg-paper-light font-mono text-[11px] uppercase tracking-wider text-ink-lighter hover:border-ink hover:text-ink transition-colors"
                    title="Sao chép link bài giảng"
                  >
                    <Share2 size={13} />
                    <span className="hidden sm:inline">Chia sẻ</span>
                  </button>
                  <a
                    href={activeVideo.youtube_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-ink/25 bg-paper-light font-mono text-[11px] uppercase tracking-wider text-ink-lighter hover:border-ink hover:text-ink transition-colors"
                    title="Mở trên YouTube"
                  >
                    <ExternalLink size={13} />
                    <span className="hidden sm:inline">YouTube</span>
                  </a>
                  <button
                    type="button"
                    onClick={() => setActiveVideo(null)}
                    className="p-1.5 border border-ink bg-ink text-paper hover:bg-red hover:border-red transition-colors ml-1"
                    title="Đóng trình phát"
                    aria-label="Đóng trình phát"
                  >
                    <X size={15} />
                  </button>
                </div>
              </div>

              {/* Player + Info/Up-Next Side Panel */}
              <div className="grid grid-cols-1 lg:grid-cols-12">
                {/* Video Embed */}
                <div className="lg:col-span-8 bg-black flex items-center justify-center">
                  {activeYoutubeId ? (
                    <div className="w-full aspect-video">
                      <iframe
                        key={activeYoutubeId}
                        src={`https://www.youtube.com/embed/${activeYoutubeId}?autoplay=1&rel=0`}
                        title={activeVideo.title}
                        className="w-full h-full"
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                        allowFullScreen
                      />
                    </div>
                  ) : (
                    <div className="w-full aspect-video flex flex-col items-center justify-center text-paper/80 p-6 text-center">
                      <Video size={42} className="mb-3 opacity-60" />
                      <p className="font-sans text-sm">Không thể nhúng video trực tiếp từ đường dẫn này.</p>
                      <a
                        href={activeVideo.youtube_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-4 inline-flex items-center gap-2 px-4 py-2 bg-red text-paper font-mono text-xs uppercase tracking-wider"
                      >
                        Mở trên YouTube <ExternalLink size={13} />
                      </a>
                    </div>
                  )}
                </div>

                {/* Lecture Details & Up Next */}
                <div className="lg:col-span-4 border-t-2 lg:border-t-0 lg:border-l-2 border-ink flex flex-col max-h-[520px]">
                  <div className="p-5 border-b border-ink/15 bg-paper">
                    <h2 className="font-serif text-xl font-bold text-ink leading-snug">
                      {activeVideo.title}
                    </h2>

                    <div className="flex flex-wrap items-center gap-2 mt-3">
                      {activeVideo.subject_name && (
                        <span className="inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-wider px-2 py-0.5 bg-red/10 border border-red/30 text-red">
                          <BookOpen size={10} /> {activeVideo.subject_name}
                        </span>
                      )}
                      {activeVideo.major_id && majorMap.get(activeVideo.major_id) && (
                        <span className="font-mono text-[10px] uppercase tracking-wider px-2 py-0.5 border border-ink/25 text-ink-lighter">
                          {majorMap.get(activeVideo.major_id)}
                        </span>
                      )}
                    </div>

                    <div className="mt-3 space-y-1 text-xs text-ink-lighter font-sans">
                      {activeVideo.lecturer_name && (
                        <p className="flex items-center gap-1.5 text-ink">
                          <GraduationCap size={14} className="text-red shrink-0" />
                          <span>Giảng viên: <strong>{activeVideo.lecturer_name}</strong></span>
                        </p>
                      )}
                      <p className="flex items-center gap-1.5 font-mono text-[11px]">
                        <Clock size={12} className="shrink-0" />
                        Đăng {dayjs(activeVideo.created_at).fromNow()} ({dayjs(activeVideo.created_at).format('DD/MM/YYYY')})
                      </p>
                    </div>

                    {activeVideo.description && (
                      <p className="font-sans text-xs text-ink-light mt-3 pt-3 border-t border-ink/10 whitespace-pre-line leading-relaxed max-h-28 overflow-y-auto">
                        {activeVideo.description}
                      </p>
                    )}

                    <div className="mt-3 pt-3 border-t border-ink/10 flex items-center justify-between">
                      <button
                        type="button"
                        onClick={() => toggleWatched(activeVideo.id)}
                        className={`inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-wider transition-colors ${
                          watchedSet.has(activeVideo.id)
                            ? 'text-green-700 font-semibold'
                            : 'text-ink-lighter hover:text-ink'
                        }`}
                      >
                        <CheckCircle2 size={14} />
                        {watchedSet.has(activeVideo.id) ? 'Đã đánh dấu đã xem' : 'Đánh dấu đã xem'}
                      </button>
                    </div>
                  </div>

                  {/* Up Next Queue */}
                  {upNextVideos.length > 0 && (
                    <div className="flex-1 overflow-y-auto p-4 bg-paper-light">
                      <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-ink-lighter mb-2.5 flex items-center gap-1.5">
                        <ListVideo size={12} /> Bài giảng tiếp theo
                      </p>
                      <div className="space-y-2">
                        {upNextVideos.map((v) => {
                          const ytId = getYoutubeId(v.youtube_url);
                          return (
                            <button
                              key={v.id}
                              type="button"
                              onClick={() => handleSelectVideo(v)}
                              className="w-full flex items-start gap-2.5 p-2 border border-ink/15 bg-paper hover:border-ink transition-colors text-left group"
                            >
                              <div className="relative w-20 aspect-video bg-black shrink-0 overflow-hidden border border-ink/20">
                                {ytId ? (
                                  <img
                                    src={`https://img.youtube.com/vi/${ytId}/mqdefault.jpg`}
                                    alt={v.title}
                                    loading="lazy"
                                    className="w-full h-full object-cover"
                                  />
                                ) : (
                                  <div className="w-full h-full flex items-center justify-center bg-ink">
                                    <Play size={14} className="text-paper" />
                                  </div>
                                )}
                              </div>
                              <div className="min-w-0 flex-1">
                                <p className="font-serif text-xs font-bold text-ink group-hover:text-red transition-colors line-clamp-2 leading-snug">
                                  {v.title}
                                </p>
                                <p className="font-mono text-[10px] text-ink-lighter truncate mt-1">
                                  {v.subject_name || v.lecturer_name || dayjs(v.created_at).fromNow()}
                                </p>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Search, Filter & Sort Controls */}
        {videos.length > 0 && (
          <div className="mt-8 space-y-4">
            <div className="border border-ink/25 bg-paper-light p-4 space-y-3">
              {/* Row 1: Search + Watch Status + Sort */}
              <div className="flex flex-col lg:flex-row lg:items-center gap-3">
                <div className="relative flex-1">
                  <Search
                    size={15}
                    className="absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-lighter pointer-events-none"
                  />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Tìm theo tên bài giảng, môn học, mã môn hoặc giảng viên..."
                    className="w-full border border-ink/30 bg-paper pl-10 pr-9 py-2.5 font-sans text-body-sm text-ink placeholder:text-ink-muted focus:border-ink focus:outline-none transition-colors"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-lighter hover:text-ink"
                      aria-label="Xoá từ khoá tìm kiếm"
                    >
                      <X size={14} />
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {/* Watch filter segmented buttons */}
                  <div className="inline-flex border border-ink/30 bg-paper">
                    {(
                      [
                        { key: 'all', label: 'Tất cả' },
                        { key: 'unwatched', label: 'Chưa xem' },
                        { key: 'watched', label: 'Đã xem' },
                      ] as const
                    ).map(({ key, label }) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setWatchFilter(key)}
                        className={`px-3 py-2 font-mono text-[11px] uppercase tracking-wider transition-colors ${
                          watchFilter === key
                            ? 'bg-ink text-paper'
                            : 'text-ink-lighter hover:text-ink'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>

                  {/* Sort selector */}
                  <select
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value as SortKey)}
                    aria-label="Sắp xếp bài giảng"
                    className="border border-ink/30 bg-paper px-3 py-2 font-mono text-[11px] uppercase tracking-wider text-ink focus:border-ink focus:outline-none"
                  >
                    <option value="newest">Mới nhất</option>
                    <option value="oldest">Cũ nhất</option>
                    <option value="title">Tên A → Z</option>
                  </select>
                </div>
              </div>

              {/* Row 2: Subject / Lecturer / Major filters (only shown if options exist) */}
              {(subjectOptions.length > 0 || lecturerOptions.length > 0 || availableMajors.length > 0) && (
                <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-ink/10">
                  <span className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-widest text-ink-lighter">
                    <SlidersHorizontal size={12} /> Lọc nhanh:
                  </span>

                  {subjectOptions.length > 0 && (
                    <select
                      value={selectedSubject}
                      onChange={(e) => setSelectedSubject(e.target.value)}
                      className="border border-ink/25 bg-paper px-3 py-1.5 font-sans text-xs text-ink focus:border-ink focus:outline-none"
                    >
                      <option value="ALL">Tất cả môn học ({subjectOptions.length})</option>
                      {subjectOptions.map((subj) => (
                        <option key={subj} value={subj}>
                          {subj}
                        </option>
                      ))}
                    </select>
                  )}

                  {lecturerOptions.length > 0 && (
                    <select
                      value={selectedLecturer}
                      onChange={(e) => setSelectedLecturer(e.target.value)}
                      className="border border-ink/25 bg-paper px-3 py-1.5 font-sans text-xs text-ink focus:border-ink focus:outline-none"
                    >
                      <option value="ALL">Tất cả giảng viên ({lecturerOptions.length})</option>
                      {lecturerOptions.map((lec) => (
                        <option key={lec} value={lec}>
                          GV: {lec}
                        </option>
                      ))}
                    </select>
                  )}

                  {availableMajors.length > 0 && (
                    <select
                      value={selectedMajorId}
                      onChange={(e) => setSelectedMajorId(e.target.value)}
                      className="border border-ink/25 bg-paper px-3 py-1.5 font-sans text-xs text-ink focus:border-ink focus:outline-none"
                    >
                      <option value="ALL">Tất cả khoa ({availableMajors.length})</option>
                      {availableMajors.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.name}
                        </option>
                      ))}
                    </select>
                  )}

                  {hasActiveFilters && (
                    <button
                      type="button"
                      onClick={resetFilters}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 font-mono text-[11px] uppercase tracking-wider text-red hover:underline ml-auto"
                    >
                      <RotateCcw size={12} /> Xoá bộ lọc
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Subject Quick Pills (when there are subjects to browse) */}
            {subjectOptions.length > 1 && (
              <div className="flex items-center gap-2 overflow-x-auto pb-1">
                <button
                  type="button"
                  onClick={() => setSelectedSubject('ALL')}
                  className={`px-3 py-1.5 font-mono text-[11px] uppercase tracking-wider border shrink-0 transition-colors ${
                    selectedSubject === 'ALL'
                      ? 'bg-ink text-paper border-ink'
                      : 'bg-paper-light text-ink-lighter border-ink/25 hover:border-ink hover:text-ink'
                  }`}
                >
                  Tất cả ({videos.length})
                </button>
                {subjectOptions.map((subj) => {
                  const count = videos.filter((v) => v.subject_name?.trim() === subj).length;
                  const active = selectedSubject === subj;
                  return (
                    <button
                      key={subj}
                      type="button"
                      onClick={() => setSelectedSubject(active ? 'ALL' : subj)}
                      className={`px-3 py-1.5 font-mono text-[11px] uppercase tracking-wider border shrink-0 transition-colors ${
                        active
                          ? 'bg-red text-paper border-red'
                          : 'bg-paper-light text-ink-lighter border-ink/25 hover:border-ink hover:text-ink'
                      }`}
                    >
                      {subj} ({count})
                    </button>
                  );
                })}
              </div>
            )}

            {/* Result Counter */}
            <div className="flex items-center justify-between">
              <p className="font-mono text-[11px] uppercase tracking-[0.15em] text-ink-lighter">
                Hiển thị <strong className="text-ink">{filteredVideos.length}</strong> / {videos.length} bài giảng
              </p>
            </div>
          </div>
        )}

        {/* Video Lectures Grid */}
        <div className="mt-5">
          {videos.length === 0 ? (
            <div className="text-center py-20 border-2 border-dashed border-ink/25 bg-paper-light">
              <Video size={48} className="mx-auto text-ink-lighter/40 mb-3" />
              <p className="font-serif text-xl font-bold text-ink">Chưa có bài giảng nào</p>
              <p className="font-sans text-body-sm text-ink-lighter mt-1 max-w-md mx-auto">
                Hãy là người đầu tiên chia sẻ video bài giảng bổ ích cho cộng đồng sinh viên Dược HUP.
              </p>
              <button
                type="button"
                onClick={() => openModal('video')}
                className="btn-primary inline-flex items-center gap-2 mt-5 text-sm py-2.5 px-5"
              >
                <Plus size={16} /> Đăng bài giảng đầu tiên
              </button>
            </div>
          ) : filteredVideos.length === 0 ? (
            <div className="text-center py-16 border border-dashed border-ink/25 bg-paper-light">
              <Search size={34} className="mx-auto text-ink-lighter/40 mb-2" />
              <p className="font-serif text-lg font-bold text-ink">Không tìm thấy bài giảng phù hợp</p>
              <p className="font-sans text-body-sm text-ink-lighter mt-1">
                Thử đổi từ khoá tìm kiếm hoặc đặt lại bộ lọc môn học / giảng viên.
              </p>
              <button
                type="button"
                onClick={resetFilters}
                className="mt-4 inline-flex items-center gap-1.5 font-mono text-xs uppercase tracking-wider text-red hover:underline"
              >
                <RotateCcw size={13} /> Đặt lại bộ lọc
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {filteredVideos.map((video) => {
                const youtubeId = getYoutubeId(video.youtube_url);
                const isPlaying = activeVideo?.id === video.id;
                const isWatched = watchedSet.has(video.id);
                const majorName = video.major_id ? majorMap.get(video.major_id) : null;

                return (
                  <article
                    key={video.id}
                    className={`group flex flex-col border-2 bg-paper-light overflow-hidden transition-all ${
                      isPlaying
                        ? 'border-red shadow-[5px_5px_0px_0px_#D43B2C]'
                        : 'border-ink hover:shadow-[5px_5px_0px_0px_#111] hover:-translate-x-0.5 hover:-translate-y-0.5'
                    }`}
                  >
                    {/* Video Thumbnail */}
                    <button
                      type="button"
                      onClick={() => handleSelectVideo(video)}
                      className="w-full aspect-video bg-ink relative overflow-hidden text-left"
                    >
                      {youtubeId ? (
                        <img
                          src={`https://img.youtube.com/vi/${youtubeId}/hqdefault.jpg`}
                          alt={video.title}
                          loading="lazy"
                          className="w-full h-full object-cover opacity-90 group-hover:scale-105 group-hover:opacity-100 transition-all duration-300"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center bg-ink">
                          <Play size={44} className="text-paper/70" />
                        </div>
                      )}

                      {/* Subtle dark gradient */}
                      <div className="absolute inset-0 bg-gradient-to-t from-black/65 via-black/15 to-transparent" />

                      {/* Top badges */}
                      <div className="absolute top-2.5 left-2.5 right-2.5 flex items-start justify-between gap-2">
                        {video.subject_code ? (
                          <span className="bg-ink/90 text-paper px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider border border-paper/20">
                            {video.subject_code}
                          </span>
                        ) : (
                          <span />
                        )}

                        {isPlaying ? (
                          <span className="bg-red text-paper px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider inline-flex items-center gap-1">
                            <Play size={9} className="fill-paper" /> Đang phát
                          </span>
                        ) : isWatched ? (
                          <span className="bg-paper/95 text-green-800 border border-ink px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider inline-flex items-center gap-1">
                            <CheckCircle2 size={10} /> Đã xem
                          </span>
                        ) : null}
                      </div>

                      {/* Editorial sharp-corner play button */}
                      <div className="absolute inset-0 flex items-center justify-center">
                        <div
                          className={`w-14 h-14 border-2 border-ink flex items-center justify-center shadow-[3px_3px_0px_0px_#111] transition-transform duration-200 group-hover:scale-105 ${
                            isPlaying ? 'bg-ink text-paper' : 'bg-red text-paper'
                          }`}
                        >
                          <Play size={24} className="fill-current ml-0.5" />
                        </div>
                      </div>
                    </button>

                    {/* Card Body */}
                    <div className="p-5 flex-1 flex flex-col justify-between">
                      <div>
                        {/* Subject / Major tags */}
                        {(video.subject_name || majorName) && (
                          <div className="flex flex-wrap items-center gap-1.5 mb-2">
                            {video.subject_name && (
                              <span className="font-mono text-[10px] uppercase tracking-wider text-red font-semibold">
                                {video.subject_name}
                              </span>
                            )}
                            {video.subject_name && majorName && (
                              <span className="text-ink-lighter text-[10px]">•</span>
                            )}
                            {majorName && (
                              <span className="font-mono text-[10px] uppercase tracking-wider text-ink-lighter">
                                {majorName}
                              </span>
                            )}
                          </div>
                        )}

                        <button
                          type="button"
                          onClick={() => handleSelectVideo(video)}
                          className="text-left w-full"
                        >
                          <h3 className="font-serif font-bold text-lg text-ink group-hover:text-red transition-colors leading-snug line-clamp-2">
                            {video.title}
                          </h3>
                        </button>

                        {video.lecturer_name && (
                          <p className="font-sans text-xs text-ink-light mt-2 flex items-center gap-1.5">
                            <GraduationCap size={14} className="text-ink-lighter shrink-0" />
                            <span className="truncate">GV: {video.lecturer_name}</span>
                          </p>
                        )}

                        {video.description && (
                          <p className="font-sans text-xs text-ink-lighter mt-2.5 line-clamp-2 leading-relaxed">
                            {video.description}
                          </p>
                        )}
                      </div>

                      {/* Card Footer */}
                      <div className="flex items-center justify-between gap-2 mt-4 pt-3 border-t border-ink/15">
                        <span
                          className="font-mono text-[10px] uppercase tracking-wider text-ink-lighter flex items-center gap-1"
                          title={dayjs(video.created_at).format('DD/MM/YYYY HH:mm')}
                        >
                          <Clock size={11} />
                          {dayjs(video.created_at).fromNow()}
                        </span>

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleShareVideo(video)}
                            className="p-1 text-ink-lighter hover:text-ink transition-colors"
                            title="Sao chép link bài giảng"
                            aria-label="Sao chép link bài giảng"
                          >
                            <Share2 size={13} />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSelectVideo(video)}
                            className="font-mono text-[11px] uppercase tracking-wider text-ink hover:text-red font-semibold inline-flex items-center gap-1 transition-colors"
                          >
                            {isPlaying ? 'Đang xem' : 'Xem ngay'} <ChevronRight size={13} />
                          </button>
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
