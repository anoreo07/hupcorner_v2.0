'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { useSession } from 'next-auth/react';
import Link from 'next/link';
import type { DocumentWithMajor, TopUploader } from '@/types/database';
import { DocumentCard } from '@/components/editorial/document-card';
import { FilterBar } from '@/components/navigation/filter-bar';
import { Pagination } from '@/components/ui/pagination';
import { EmptyState } from '@/components/ui/empty-state';
import { useUploadModal } from '@/hooks/use-upload-modal';
import { resolveAvatarSrc } from '@/components/ui/avatar-preview-modal';
import {
  clearRecentlyViewedDocuments,
  getRecentlyViewedDocuments,
  pruneRecentlyViewedDocuments,
  normalizeDocumentSort,
  normalizeFileTypeFilter,
  type DocumentFileTypeFilter,
  type DocumentSortKey,
  type RecentlyViewedDoc,
} from '@/lib/document-format';
import {
  FileText,
  BookOpen,
  FlaskConical,
  Stethoscope,
  Dna,
  MoreHorizontal,
  Search,
  X,
  ChevronRight,
  Clock,
  Trophy,
  Award,
  RefreshCw,
  AlertCircle,
  Upload,
  SlidersHorizontal,
} from 'lucide-react';

const majorFilters = [
  { name: 'Tất cả', code: 'ALL', icon: <BookOpen size={16} strokeWidth={1.5} /> },
  { name: 'Dược học', code: 'DUOC_HOC', icon: <Stethoscope size={16} strokeWidth={1.5} /> },
  { name: 'Hóa dược', code: 'HOA_DUOC', icon: <FlaskConical size={16} strokeWidth={1.5} /> },
  { name: 'CNSH', code: 'CONG_NGHE_SINH_HOC', icon: <Dna size={16} strokeWidth={1.5} /> },
  { name: 'Hóa học', code: 'HOA_HOC', icon: <FlaskConical size={16} strokeWidth={1.5} /> },
  { name: 'Khác', code: 'OTHER', icon: <MoreHorizontal size={16} strokeWidth={1.5} /> },
];

const SORT_LABELS: Record<DocumentSortKey, string> = {
  newest: 'Mới nhất',
  views: 'Xem nhiều nhất',
  downloads: 'Tải nhiều nhất',
  title_asc: 'Tên A–Z',
};

const FILE_TYPE_LABELS: Record<DocumentFileTypeFilter, string> = {
  all: 'Tất cả định dạng',
  pdf: 'PDF',
  word: 'Word (.doc/.docx)',
  slide: 'Slide (.ppt/.pptx)',
  sheet: 'Excel (.xls/.xlsx)',
  image: 'Hình ảnh',
  other: 'Định dạng khác',
};

interface CatalogMeta {
  topUploaders: TopUploader[];
  showSubjectFeatures: boolean;
  topSubjects: Array<{ name: string; count: number }>;
  allSubjects: Array<{ name: string; count: number }>;
}

export default function AllMajorsContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { status: authStatus } = useSession();
  const { openModal } = useUploadModal();

  const initialMajor = searchParams.get('major') || 'ALL';
  const initialQuery = searchParams.get('q') ?? searchParams.get('search') ?? '';
  const initialSubject = searchParams.get('subject') || '';
  const initialFileType = normalizeFileTypeFilter(searchParams.get('fileType'));
  const initialSort = normalizeDocumentSort(searchParams.get('sort'));
  const initialPage = Math.max(1, parseInt(searchParams.get('page') || '1', 10) || 1);

  const [activeMajor, setActiveMajor] = useState(initialMajor);
  const [searchInput, setSearchInput] = useState(initialQuery);
  const [debouncedQuery, setDebouncedQuery] = useState(initialQuery);
  const [selectedSubject, setSelectedSubject] = useState(initialSubject);
  const [fileType, setFileType] = useState<DocumentFileTypeFilter>(initialFileType);
  const [sortBy, setSortBy] = useState<DocumentSortKey>(initialSort);
  const [page, setPage] = useState(initialPage);

  const [documents, setDocuments] = useState<DocumentWithMajor[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);

  const [recentlyViewed, setRecentlyViewed] = useState<RecentlyViewedDoc[]>([]);
  const [catalogMeta, setCatalogMeta] = useState<CatalogMeta>({
    topUploaders: [],
    showSubjectFeatures: false,
    topSubjects: [],
    allSubjects: [],
  });

  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const gridTopRef = useRef<HTMLDivElement | null>(null);
  const perPage = 9;

  // Debounce search input -> query & reset to page 1
  useEffect(() => {
    const timer = setTimeout(() => {
      const trimmed = searchInput.trim();
      setDebouncedQuery((prev) => {
        if (prev !== trimmed) {
          setPage(1);
        }
        return trimmed;
      });
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  // Keyboard shortcut: press `/` outside text inputs to jump to search input
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || target?.isContentEditable) {
        return;
      }
      e.preventDefault();
      searchInputRef.current?.focus();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Load recently viewed docs from localStorage (validated against live DB so deleted docs never show)
  // and fetch catalog metadata (top uploaders + subjects >= 30%)
  useEffect(() => {
    let active = true;
    const localRecent = getRecentlyViewedDocuments();
    if (localRecent.length > 0) {
      const idsParam = encodeURIComponent(localRecent.map((d) => d.id).join(','));
      fetch(`/api/documents/validate-ids?ids=${idsParam}`, { cache: 'no-store' })
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (!active) return;
          if (data && Array.isArray(data.existingIds)) {
            const validDocs = pruneRecentlyViewedDocuments(data.existingIds);
            setRecentlyViewed(validDocs);
          } else {
            setRecentlyViewed(localRecent);
          }
        })
        .catch(() => {
          if (active) setRecentlyViewed(localRecent);
        });
    } else {
      setRecentlyViewed([]);
    }

    fetch('/api/documents/catalog-meta')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data) return;
        setCatalogMeta({
          topUploaders: Array.isArray(data.topUploaders) ? data.topUploaders : [],
          showSubjectFeatures: Boolean(data.showSubjectFeatures),
          topSubjects: Array.isArray(data.topSubjects) ? data.topSubjects : [],
          allSubjects: Array.isArray(data.allSubjects) ? data.allSubjects : [],
        });
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, []);

  // Keep URL synchronized so filtered/sorted/paginated views are shareable
  useEffect(() => {
    const params = new URLSearchParams();
    if (activeMajor && activeMajor !== 'ALL') params.set('major', activeMajor);
    if (debouncedQuery) params.set('q', debouncedQuery);
    if (selectedSubject) params.set('subject', selectedSubject);
    if (fileType !== 'all') params.set('fileType', fileType);
    if (sortBy !== 'newest') params.set('sort', sortBy);
    if (page > 1) params.set('page', String(page));

    const nextQuery = params.toString();
    const nextUrl = nextQuery ? `/all-majors?${nextQuery}` : '/all-majors';
    router.replace(nextUrl, { scroll: false });
  }, [activeMajor, debouncedQuery, selectedSubject, fileType, sortBy, page, router]);

  // Fetch documents from server across ALL approved documents
  const fetchDocuments = useCallback(async () => {
    setLoading(true);
    setFetchError(null);
    try {
      const params = new URLSearchParams();
      params.set('page', String(page));
      params.set('perPage', String(perPage));
      if (activeMajor === 'OTHER') {
        params.set('other', 'true');
      } else if (activeMajor !== 'ALL') {
        params.set('majorCode', activeMajor);
      }
      if (debouncedQuery) params.set('q', debouncedQuery);
      if (selectedSubject) params.set('subject', selectedSubject);
      if (fileType !== 'all') params.set('fileType', fileType);
      if (sortBy !== 'newest') params.set('sort', sortBy);

      const res = await fetch(`/api/documents/approved?${params.toString()}`, {
        cache: 'no-store',
      });
      if (!res.ok) {
        throw new Error('Không thể tải danh sách tài liệu. Vui lòng thử lại.');
      }
      const result = await res.json();
      setDocuments(Array.isArray(result.data) ? result.data : []);
      setTotalCount(typeof result.count === 'number' ? result.count : 0);
      setTotalPages(typeof result.totalPages === 'number' ? Math.max(1, result.totalPages) : 1);
    } catch (err: any) {
      setFetchError(err?.message || 'Đã xảy ra lỗi khi tải tài liệu.');
    } finally {
      setLoading(false);
    }
  }, [activeMajor, debouncedQuery, selectedSubject, fileType, sortBy, page]);

  useEffect(() => {
    fetchDocuments();
  }, [fetchDocuments]);

  const handleMajorChange = (code: string) => {
    setActiveMajor(code);
    setPage(1);
  };

  const handlePageChange = (nextPage: number) => {
    setPage(nextPage);
    requestAnimationFrame(() => {
      gridTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  };

  const handleResetFilters = () => {
    setActiveMajor('ALL');
    setSearchInput('');
    setDebouncedQuery('');
    setSelectedSubject('');
    setFileType('all');
    setSortBy('newest');
    setPage(1);
  };

  const handleOpenUpload = () => {
    if (authStatus !== 'authenticated') {
      router.push('/login');
      return;
    }
    openModal('document');
  };

  const activeMajorLabel =
    majorFilters.find((m) => m.code === activeMajor)?.name || 'Tất cả';

  const hasActiveFilters =
    activeMajor !== 'ALL' ||
    Boolean(debouncedQuery) ||
    Boolean(selectedSubject) ||
    fileType !== 'all' ||
    sortBy !== 'newest';

  const rangeStart = totalCount === 0 ? 0 : (page - 1) * perPage + 1;
  const rangeEnd = Math.min(page * perPage, totalCount);

  const hasSidebarContent =
    catalogMeta.topUploaders.length > 0 ||
    (catalogMeta.showSubjectFeatures && catalogMeta.topSubjects.length > 0);

  return (
    <div className="mx-auto w-full max-w-[1460px] px-6 md:px-12 lg:px-16 py-6 md:py-10">
      {/* Breadcrumb */}
      <nav
        aria-label="Breadcrumb"
        className="flex flex-wrap items-center gap-2 font-mono text-meta uppercase tracking-[0.15em] text-ink-lighter mb-6"
      >
        <Link href="/home" className="hover:text-ink transition-colors">
          Trang chủ
        </Link>
        <ChevronRight size={12} strokeWidth={1.5} />
        <button
          type="button"
          onClick={handleResetFilters}
          className="hover:text-ink transition-colors uppercase"
        >
          Tài liệu
        </button>
        {activeMajor !== 'ALL' && (
          <>
            <ChevronRight size={12} strokeWidth={1.5} />
            <span className="text-ink">{activeMajorLabel}</span>
          </>
        )}
      </nav>

      {/* Header + Search */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-8">
        <div>
          <p className="label-red mb-3">TRA CỨU TÀI LIỆU</p>
          <h1 className="page-heading">{activeMajorLabel}</h1>
        </div>
        <div className="relative max-w-md w-full md:w-80 shrink-0">
          <Search
            className="absolute left-4 top-1/2 -translate-y-1/2 text-ink-lighter pointer-events-none"
            size={16}
            strokeWidth={1.5}
          />
          <input
            ref={searchInputRef}
            type="text"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Tìm kiếm tài liệu, môn học..."
            aria-label="Tìm kiếm tài liệu"
            className="input-field pl-11 pr-14"
          />
          {searchInput ? (
            <button
              type="button"
              onClick={() => {
                setSearchInput('');
                setDebouncedQuery('');
                setPage(1);
                searchInputRef.current?.focus();
              }}
              aria-label="Xóa từ khóa tìm kiếm"
              className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-ink-lighter hover:text-ink"
            >
              <X size={15} />
            </button>
          ) : (
            <kbd
              aria-hidden="true"
              className="hidden sm:inline-block absolute right-3 top-1/2 -translate-y-1/2 px-1.5 py-0.5 border border-ink/25 bg-paper-light font-mono text-[10px] text-ink-lighter"
            >
              /
            </kbd>
          )}
        </div>
      </div>

      {/* Major Tabs (keeping "Khác" tab unchanged) */}
      <FilterBar
        filters={majorFilters}
        activeFilter={activeMajor}
        onFilterChange={handleMajorChange}
      />

      {/* Secondary Filter & Sort Bar */}
      <div className="mt-5 flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-y border-ink/15 py-3.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.15em] text-ink-lighter mr-1">
            <SlidersHorizontal size={12} /> Lọc & Sắp xếp:
          </span>

          {/* Sort select */}
          <select
            value={sortBy}
            onChange={(e) => {
              setSortBy(normalizeDocumentSort(e.target.value));
              setPage(1);
            }}
            aria-label="Sắp xếp tài liệu"
            className="border border-ink/30 bg-paper-light px-3 py-1.5 font-mono text-[11px] uppercase tracking-wider text-ink focus:border-ink focus:outline-none"
          >
            {Object.entries(SORT_LABELS).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </select>

          {/* File type select */}
          <select
            value={fileType}
            onChange={(e) => {
              setFileType(normalizeFileTypeFilter(e.target.value));
              setPage(1);
            }}
            aria-label="Lọc theo định dạng file"
            className="border border-ink/30 bg-paper-light px-3 py-1.5 font-mono text-[11px] uppercase tracking-wider text-ink focus:border-ink focus:outline-none"
          >
            {Object.entries(FILE_TYPE_LABELS).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </select>

          {/* Subject select: ONLY rendered when >= 30% of approved documents have subject_name */}
          {catalogMeta.showSubjectFeatures && catalogMeta.allSubjects.length > 0 && (
            <select
              value={selectedSubject}
              onChange={(e) => {
                setSelectedSubject(e.target.value);
                setPage(1);
              }}
              aria-label="Lọc theo môn học"
              className="border border-ink/30 bg-paper-light px-3 py-1.5 font-sans text-xs text-ink max-w-[220px] focus:border-ink focus:outline-none"
            >
              <option value="">Tất cả môn học</option>
              {catalogMeta.allSubjects.map((s) => (
                <option key={s.name} value={s.name}>
                  {s.name} ({s.count})
                </option>
              ))}
            </select>
          )}
        </div>

        {/* Result range line (NO stat cards) */}
        <p className="font-mono text-meta uppercase tracking-[0.14em] text-ink-lighter shrink-0">
          {loading
            ? 'Đang tải danh sách...'
            : totalCount > 0
            ? `Hiển thị ${rangeStart}–${rangeEnd} trong ${totalCount.toLocaleString('vi-VN')} tài liệu`
            : 'Không có tài liệu phù hợp'}
        </p>
      </div>

      {/* Active Filter Chips */}
      {hasActiveFilters && (
        <div className="mt-3.5 flex flex-wrap items-center gap-2">
          {activeMajor !== 'ALL' && (
            <span className="inline-flex items-center gap-1.5 border border-ink bg-paper-light px-2.5 py-1 font-mono text-[11px] uppercase tracking-wider text-ink">
              Ngành: {activeMajorLabel}
              <button
                type="button"
                onClick={() => handleMajorChange('ALL')}
                aria-label="Bỏ lọc ngành"
                className="text-ink-lighter hover:text-red"
              >
                <X size={12} />
              </button>
            </span>
          )}

          {debouncedQuery && (
            <span className="inline-flex items-center gap-1.5 border border-ink bg-paper-light px-2.5 py-1 font-mono text-[11px] text-ink">
              Từ khóa: &ldquo;{debouncedQuery}&rdquo;
              <button
                type="button"
                onClick={() => {
                  setSearchInput('');
                  setDebouncedQuery('');
                  setPage(1);
                }}
                aria-label="Bỏ từ khóa"
                className="text-ink-lighter hover:text-red"
              >
                <X size={12} />
              </button>
            </span>
          )}

          {selectedSubject && (
            <span className="inline-flex items-center gap-1.5 border border-ink bg-paper-light px-2.5 py-1 font-mono text-[11px] text-ink">
              Môn: {selectedSubject}
              <button
                type="button"
                onClick={() => {
                  setSelectedSubject('');
                  setPage(1);
                }}
                aria-label="Bỏ lọc môn học"
                className="text-ink-lighter hover:text-red"
              >
                <X size={12} />
              </button>
            </span>
          )}

          {fileType !== 'all' && (
            <span className="inline-flex items-center gap-1.5 border border-ink bg-paper-light px-2.5 py-1 font-mono text-[11px] uppercase tracking-wider text-ink">
              Định dạng: {FILE_TYPE_LABELS[fileType]}
              <button
                type="button"
                onClick={() => {
                  setFileType('all');
                  setPage(1);
                }}
                aria-label="Bỏ lọc định dạng"
                className="text-ink-lighter hover:text-red"
              >
                <X size={12} />
              </button>
            </span>
          )}

          {sortBy !== 'newest' && (
            <span className="inline-flex items-center gap-1.5 border border-ink bg-paper-light px-2.5 py-1 font-mono text-[11px] uppercase tracking-wider text-ink">
              Sắp xếp: {SORT_LABELS[sortBy]}
              <button
                type="button"
                onClick={() => {
                  setSortBy('newest');
                  setPage(1);
                }}
                aria-label="Đặt lại sắp xếp"
                className="text-ink-lighter hover:text-red"
              >
                <X size={12} />
              </button>
            </span>
          )}

          <button
            type="button"
            onClick={handleResetFilters}
            className="font-mono text-[11px] uppercase tracking-wider text-red hover:underline px-2 py-1"
          >
            Xóa lọc
          </button>
        </div>
      )}

      {/* Recently Viewed (from browser localStorage, ONLY shown when user has history) */}
      {recentlyViewed.length > 0 && (
        <section className="mt-6 border border-ink/20 bg-paper-light p-4">
          <div className="flex items-center justify-between gap-2 mb-3">
            <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-ink-lighter flex items-center gap-1.5">
              <Clock size={12} className="text-red" /> Xem gần đây
            </p>
            <button
              type="button"
              onClick={() => {
                clearRecentlyViewedDocuments();
                setRecentlyViewed([]);
              }}
              className="font-mono text-[10px] uppercase tracking-wider text-ink-lighter hover:text-red transition-colors"
            >
              Xóa lịch sử
            </button>
          </div>
          <div className="flex gap-3 overflow-x-auto no-scrollbar pb-1">
            {recentlyViewed.map((item) => (
              <Link
                key={item.id}
                href={`/documents/${item.id}`}
                className="shrink-0 w-56 border border-ink/25 bg-paper px-3.5 py-2.5 hover:border-red transition-colors group"
              >
                <p className="font-serif font-bold text-sm text-ink group-hover:text-red transition-colors line-clamp-1">
                  {item.title}
                </p>
                <p className="font-mono text-[10px] uppercase tracking-wider text-ink-lighter mt-1 truncate">
                  {item.majorName} • {item.formatLabel} • {item.sizeLabel}
                </p>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Main Content + Optional Sidebar (side-by-side ONLY at >= 1440px, stacked below otherwise) */}
      <div
        ref={gridTopRef}
        className={`mt-8 scroll-mt-24 ${hasSidebarContent ? 'catalog-with-sidebar' : ''}`}
      >
        {/* Left: Preserved 3-column Document Grid + Pagination */}
        <section className="min-w-0 min-h-[400px]">
          {loading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {Array.from({ length: perPage }, (_, i) => (
                <div
                  key={i}
                  className="border-2 border-ink/15 bg-paper-light p-6 h-64 flex flex-col justify-between animate-pulse"
                >
                  <div className="space-y-3">
                    <div className="h-3 w-20 bg-ink/10" />
                    <div className="h-5 w-full bg-ink/10" />
                    <div className="h-5 w-3/4 bg-ink/10" />
                    <div className="h-3 w-28 bg-ink/10" />
                  </div>
                  <div className="pt-4 border-t border-ink/10 flex justify-between">
                    <div className="h-3 w-24 bg-ink/10" />
                    <div className="h-3 w-12 bg-ink/10" />
                  </div>
                </div>
              ))}
            </div>
          ) : fetchError ? (
            <div className="border-2 border-red bg-red/5 p-10 text-center space-y-4">
              <AlertCircle size={36} className="mx-auto text-red" />
              <div>
                <h3 className="font-serif text-xl font-bold text-ink">Không thể tải tài liệu</h3>
                <p className="text-body-sm text-ink-lighter mt-1">{fetchError}</p>
              </div>
              <button
                type="button"
                onClick={fetchDocuments}
                className="btn-primary inline-flex items-center gap-2 text-sm py-2.5 px-5"
              >
                <RefreshCw size={14} /> Thử lại
              </button>
            </div>
          ) : documents.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {documents.map((doc, i) => (
                <DocumentCard key={doc.id} doc={doc} index={(page - 1) * perPage + i} />
              ))}
              <button
                type="button"
                onClick={handleOpenUpload}
                className="border-2 border-dashed border-ink/20 p-8 flex flex-col items-center justify-center text-center gap-4 transition-colors duration-200 hover:border-ink group"
              >
                <FileText
                  size={32}
                  strokeWidth={1.5}
                  className="text-ink-lighter/40 transition-colors duration-200 group-hover:text-ink-lighter"
                />
                <div>
                  <h3 className="font-serif text-heading-4 font-bold text-ink">
                    Có tài liệu muốn chia sẻ?
                  </h3>
                  <p className="text-body-sm text-ink-lighter mt-1">
                    Đóng góp vào kho tàng tri thức.
                  </p>
                </div>
                <span className="btn-meta">Tải lên</span>
              </button>
            </div>
          ) : (
            <EmptyState
              icon={<FileText size={48} strokeWidth={1.5} />}
              title="Không tìm thấy tài liệu"
              description="Không có tài liệu nào khớp với bộ lọc hiện tại. Bạn có thể xóa bộ lọc hoặc đóng góp tài liệu mới."
              action={
                <div className="flex flex-wrap items-center justify-center gap-3">
                  {hasActiveFilters && (
                    <button
                      type="button"
                      onClick={handleResetFilters}
                      className="btn-outline"
                    >
                      Xóa lọc
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleOpenUpload}
                    className="btn-primary inline-flex items-center gap-2"
                  >
                    <Upload size={15} /> Tải tài liệu lên
                  </button>
                </div>
              }
            />
          )}

          {totalPages > 1 && !fetchError && (
            <div className="mt-14">
              <Pagination
                currentPage={page}
                totalPages={totalPages}
                onPageChange={handlePageChange}
              />
            </div>
          )}
        </section>

        {/* Right (at >= 1440px) / Bottom (below 1440px): Top Contributors + Popular Subjects */}
        {hasSidebarContent && (
          <aside className="space-y-6">
            {/* Top Contributors (reused from home data source) */}
            {catalogMeta.topUploaders.length > 0 && (
              <div className="border-2 border-ink bg-paper-light p-5 shadow-[4px_4px_0px_0px_#111]">
                <div className="flex items-center gap-2 mb-1">
                  <Trophy size={13} className="text-red" />
                  <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-red">
                    Đóng góp nhiều nhất
                  </p>
                </div>
                <h2 className="font-serif text-lg font-bold text-ink mb-4">
                  Bảng xếp hạng
                </h2>

                <div className="space-y-3">
                  {catalogMeta.topUploaders.map((u, idx) => {
                    const avatar = resolveAvatarSrc(u.avatar_url);
                    const initial = (u.name || 'U').charAt(0).toUpperCase();
                    const content = (
                      <div className="flex items-center justify-between gap-2.5 group">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className={`w-6 h-6 flex items-center justify-center font-mono text-[11px] font-bold shrink-0 border ${
                              idx === 0
                                ? 'bg-red text-paper border-red'
                                : 'bg-paper text-ink border-ink/30'
                            }`}
                          >
                            {idx + 1}
                          </span>
                          {avatar ? (
                            <img
                              src={avatar}
                              alt={u.name}
                              className="w-7 h-7 object-cover border border-ink shrink-0"
                            />
                          ) : (
                            <span className="w-7 h-7 bg-ink text-paper flex items-center justify-center font-mono text-xs font-bold shrink-0">
                              {initial}
                            </span>
                          )}
                          <div className="min-w-0">
                            <p className="font-sans text-xs font-semibold text-ink group-hover:text-red transition-colors truncate">
                              {u.name}
                            </p>
                            {u.username && (
                              <p className="font-mono text-[10px] text-ink-lighter truncate">
                                @{u.username}
                              </p>
                            )}
                          </div>
                        </div>
                        <span className="font-mono text-[11px] font-bold text-ink shrink-0">
                          {u.upload_count}
                        </span>
                      </div>
                    );

                    return u.user_id ? (
                      <Link key={`${u.user_id}-${idx}`} href={`/users/${u.user_id}`} className="block">
                        {content}
                      </Link>
                    ) : (
                      <div key={`${u.name}-${idx}`}>{content}</div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Popular Subjects (auto-hidden when < 30% approved docs have subject_name) */}
            {catalogMeta.showSubjectFeatures && catalogMeta.topSubjects.length > 0 && (
              <div className="border-2 border-ink bg-paper-light p-5">
                <div className="flex items-center gap-2 mb-1">
                  <Award size={13} className="text-red" />
                  <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-red">
                    Theo môn học
                  </p>
                </div>
                <h2 className="font-serif text-lg font-bold text-ink mb-4">
                  Môn có nhiều tài liệu
                </h2>

                <div className="space-y-1.5">
                  {catalogMeta.topSubjects.map((subj) => {
                    const active = selectedSubject.toLowerCase() === subj.name.toLowerCase();
                    return (
                      <button
                        key={subj.name}
                        type="button"
                        onClick={() => {
                          setSelectedSubject(active ? '' : subj.name);
                          setPage(1);
                        }}
                        className={`w-full flex items-center justify-between gap-2 px-3 py-2 text-left border transition-colors ${
                          active
                            ? 'bg-ink text-paper border-ink'
                            : 'bg-paper text-ink border-ink/15 hover:border-ink'
                        }`}
                      >
                        <span className="font-sans text-xs truncate">{subj.name}</span>
                        <span
                          className={`font-mono text-[10px] shrink-0 ${
                            active ? 'text-paper/80' : 'text-ink-lighter'
                          }`}
                        >
                          {subj.count}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </aside>
        )}
      </div>
    </div>
  );
}
