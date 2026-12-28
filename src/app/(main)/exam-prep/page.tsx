'use client';

import { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import { motion, AnimatePresence } from 'framer-motion';
import { getSubjects, getDocumentsBySubject } from '@/lib/supabase';
import { Subject, DocumentWithMajor } from '@/types/database';
import { DocumentCard } from '@/components/editorial/document-card';
import { Pagination } from '@/components/ui/pagination';
import {
  BookOpen,
  HelpCircle,
  Sparkles,
  FileText,
  ArrowLeft,
  ArrowRight,
  ChevronRight,
  Search,
  X,
  Clock,
  Layers,
  GraduationCap,
} from 'lucide-react';

type TabType = 'outlines' | 'quiz' | 'flashcards';
type CreditFilter = 'all' | '1-2' | '3' | '4+';
type SortMode = 'name' | 'code';

const SUBJECTS_PER_PAGE = 18;
const OUTLINES_PER_PAGE = 12;

export default function ExamPrepPage() {
  const [activeTab, setActiveTab] = useState<TabType>('outlines');
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [creditFilter, setCreditFilter] = useState<CreditFilter>('all');
  const [sortMode, setSortMode] = useState<SortMode>('name');
  const [subjectPage, setSubjectPage] = useState(1);
  const [selectedSubject, setSelectedSubject] = useState<Subject | null>(null);
  const [outlines, setOutlines] = useState<DocumentWithMajor[]>([]);
  const [outlineSearch, setOutlineSearch] = useState('');
  const [outlinePage, setOutlinePage] = useState(1);
  const [loadingSubjects, setLoadingSubjects] = useState(true);
  const [loadingOutlines, setLoadingOutlines] = useState(false);

  useEffect(() => {
    getSubjects()
      .then(setSubjects)
      .catch(console.error)
      .finally(() => setLoadingSubjects(false));
  }, []);

  useEffect(() => {
    if (!selectedSubject) {
      setOutlines([]);
      setOutlineSearch('');
      return;
    }
    setLoadingOutlines(true);
    getDocumentsBySubject(selectedSubject.id)
      .then((docs) => setOutlines(docs.filter((doc) => doc.document_type === 'OUTLINE')))
      .catch(console.error)
      .finally(() => setLoadingOutlines(false));
  }, [selectedSubject]);

  const filteredSubjects = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return subjects
      .filter((s) => {
        if (q && !s.name.toLowerCase().includes(q) && !s.code.toLowerCase().includes(q)) {
          return false;
        }
        if (creditFilter === '1-2') return s.credits <= 2;
        if (creditFilter === '3') return s.credits === 3;
        if (creditFilter === '4+') return s.credits >= 4;
        return true;
      })
      .sort((a, b) =>
        sortMode === 'code'
          ? a.code.localeCompare(b.code, 'vi')
          : a.name.localeCompare(b.name, 'vi')
      );
  }, [subjects, searchQuery, creditFilter, sortMode]);

  useEffect(() => {
    setSubjectPage(1);
  }, [searchQuery, creditFilter, sortMode]);

  useEffect(() => {
    setOutlinePage(1);
  }, [selectedSubject, outlineSearch]);

  const filteredOutlines = useMemo(() => {
    const q = outlineSearch.trim().toLowerCase();
    if (!q) return outlines;
    return outlines.filter(
      (doc) =>
        doc.title.toLowerCase().includes(q) ||
        (doc.academic_year || '').toLowerCase().includes(q) ||
        (doc.description || '').toLowerCase().includes(q)
    );
  }, [outlines, outlineSearch]);

  const totalSubjectPages = Math.max(1, Math.ceil(filteredSubjects.length / SUBJECTS_PER_PAGE));
  const safeSubjectPage = Math.min(subjectPage, totalSubjectPages);
  const paginatedSubjects = useMemo(() => {
    const start = (safeSubjectPage - 1) * SUBJECTS_PER_PAGE;
    return filteredSubjects.slice(start, start + SUBJECTS_PER_PAGE);
  }, [filteredSubjects, safeSubjectPage]);

  const totalOutlinePages = Math.max(1, Math.ceil(filteredOutlines.length / OUTLINES_PER_PAGE));
  const safeOutlinePage = Math.min(outlinePage, totalOutlinePages);
  const paginatedOutlines = useMemo(() => {
    const start = (safeOutlinePage - 1) * OUTLINES_PER_PAGE;
    return filteredOutlines.slice(start, start + OUTLINES_PER_PAGE);
  }, [filteredOutlines, safeOutlinePage]);

  const handleSubjectPageChange = (page: number) => {
    setSubjectPage(page);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOutlinePageChange = (page: number) => {
    setOutlinePage(page);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="arionear-container py-6 md:py-10">
      {/* Editorial Masthead */}
      <section className="border-b-2 border-ink pb-8 mb-8">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="max-w-2xl">
            <p className="label-red mb-3">HỆ THỐNG ÔN THI &bull; HUP CORNER</p>
            <h1 className="page-heading mb-4">
              Ôn thi <span className="italic text-red">học thuật</span>
            </h1>
            <p className="subheading">
              Tổng hợp đề cương ôn tập theo từng môn học tại Trường Đại học Dược Hà Nội, giúp bạn hệ
              thống kiến thức gọn gàng trước mỗi kỳ thi.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <Link href="/subjects" className="btn-outline bg-paper text-xs py-2.5 px-4">
              <GraduationCap size={15} strokeWidth={1.6} /> Danh mục môn học
            </Link>
            <Link href="/all-majors" className="btn-primary text-xs py-2.5 px-4">
              Kho tài liệu <ArrowRight size={14} strokeWidth={1.6} />
            </Link>
          </div>
        </div>
      </section>

      {/* Tabs — Outlines first, mobile scrollable */}
      <div className="flex items-center border-b border-ink mb-8 overflow-x-auto no-scrollbar">
        {(
          [
            { id: 'outlines' as TabType, label: 'Đề cương môn học', icon: BookOpen, soon: false },
            { id: 'quiz' as TabType, label: 'Câu hỏi ôn tập', icon: HelpCircle, soon: true },
            { id: 'flashcards' as TabType, label: 'Thẻ ghi nhớ', icon: Sparkles, soon: true },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`px-5 sm:px-7 py-3.5 font-mono text-meta uppercase tracking-[0.14em] transition-colors duration-200 relative whitespace-nowrap shrink-0 ${
                isActive ? 'text-ink font-semibold' : 'text-ink-lighter hover:text-ink'
              }`}
            >
              {isActive && (
                <motion.div
                  layoutId="exam-prep-tab-indicator"
                  className="absolute bottom-0 left-0 right-0 h-[2.5px] bg-red"
                />
              )}
              <span className="flex items-center gap-2">
                <Icon size={14} strokeWidth={1.6} className={isActive ? 'text-red' : ''} />
                <span>{tab.label}</span>
                {tab.id === 'outlines' && !loadingSubjects && (
                  <span className="px-1.5 py-0.5 text-[10px] border border-ink/25 bg-paper-light text-ink-lighter">
                    {subjects.length}
                  </span>
                )}
                {tab.soon && (
                  <span className="px-1.5 py-0.5 text-[9px] border border-ink/20 bg-paper-light text-ink-lighter">
                    Sắp ra mắt
                  </span>
                )}
              </span>
            </button>
          );
        })}
      </div>

      <AnimatePresence mode="wait">
        <motion.div
          key={activeTab}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          transition={{ duration: 0.18 }}
        >
          {activeTab === 'outlines' && (
            <div className="space-y-6">
              {!selectedSubject ? (
                <>
                  {/* Filter & Search Bar */}
                  <div className="border border-ink bg-paper-light p-4 md:p-5 space-y-4">
                    <div className="flex flex-col md:flex-row md:items-center gap-3">
                      <div className="relative flex-1">
                        <Search
                          className="absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-lighter pointer-events-none"
                          size={16}
                          strokeWidth={1.6}
                        />
                        <input
                          type="text"
                          placeholder="Tìm môn học theo tên hoặc mã môn (VD: Dược lý, Hóa dược...)"
                          value={searchQuery}
                          onChange={(e) => setSearchQuery(e.target.value)}
                          className="input-field bg-paper pl-10 pr-10 py-2.5"
                        />
                        {searchQuery && (
                          <button
                            type="button"
                            onClick={() => setSearchQuery('')}
                            aria-label="Xóa từ khóa tìm kiếm"
                            className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-lighter hover:text-ink"
                          >
                            <X size={15} />
                          </button>
                        )}
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-lighter hidden sm:inline">
                          Sắp xếp:
                        </span>
                        <button
                          type="button"
                          onClick={() => setSortMode('name')}
                          className={`px-3 py-2 font-mono text-[11px] uppercase tracking-wider border transition-colors ${
                            sortMode === 'name'
                              ? 'bg-ink text-paper border-ink'
                              : 'bg-paper text-ink-lighter border-ink/25 hover:border-ink hover:text-ink'
                          }`}
                        >
                          Tên A–Z
                        </button>
                        <button
                          type="button"
                          onClick={() => setSortMode('code')}
                          className={`px-3 py-2 font-mono text-[11px] uppercase tracking-wider border transition-colors ${
                            sortMode === 'code'
                              ? 'bg-ink text-paper border-ink'
                              : 'bg-paper text-ink-lighter border-ink/25 hover:border-ink hover:text-ink'
                          }`}
                        >
                          Mã môn
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-ink/15">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-lighter mr-1">
                          Số tín chỉ:
                        </span>
                        {(
                          [
                            { id: 'all', label: 'Tất cả' },
                            { id: '1-2', label: '1–2 TC' },
                            { id: '3', label: '3 TC' },
                            { id: '4+', label: '4+ TC' },
                          ] as const
                        ).map((chip) => (
                          <button
                            key={chip.id}
                            type="button"
                            onClick={() => setCreditFilter(chip.id)}
                            className={`px-3 py-1 font-mono text-[11px] uppercase tracking-wider border transition-colors ${
                              creditFilter === chip.id
                                ? 'bg-red text-paper border-red'
                                : 'bg-paper text-ink-lighter border-ink/25 hover:border-ink hover:text-ink'
                            }`}
                          >
                            {chip.label}
                          </button>
                        ))}
                      </div>
                      <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-ink-lighter">
                        Hiển thị <strong className="text-ink">{filteredSubjects.length}</strong> / {subjects.length} môn học
                        {totalSubjectPages > 1 && (
                          <span> &bull; Trang {safeSubjectPage}/{totalSubjectPages}</span>
                        )}
                      </p>
                    </div>
                  </div>

                  {/* Subject Grid */}
                  {loadingSubjects ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                      {Array.from({ length: 6 }).map((_, i) => (
                        <div key={i} className="border border-ink/20 bg-paper-light p-6 animate-pulse space-y-3">
                          <div className="h-4 w-24 bg-ink/10" />
                          <div className="h-6 w-3/4 bg-ink/10" />
                          <div className="h-4 w-1/2 bg-ink/10" />
                        </div>
                      ))}
                    </div>
                  ) : filteredSubjects.length > 0 ? (
                    <>
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                        {paginatedSubjects.map((subject) => (
                          <button
                            key={subject.id}
                            type="button"
                            onClick={() => setSelectedSubject(subject)}
                            className="group border border-ink bg-paper p-5 text-left transition-all duration-150 hover:border-red hover:shadow-[5px_5px_0px_0px_#111] hover:-translate-x-[2px] hover:-translate-y-[2px] flex flex-col justify-between gap-4"
                          >
                            <div>
                              <div className="flex items-center justify-between gap-2 mb-3">
                                <span className="font-mono text-[11px] uppercase tracking-[0.12em] px-2 py-0.5 border border-ink/25 bg-paper-light text-ink font-medium">
                                  {subject.code}
                                </span>
                                <span className="font-mono text-[11px] uppercase tracking-[0.1em] text-ink-lighter">
                                  {subject.credits} tín chỉ
                                </span>
                              </div>
                              <h3 className="font-serif text-heading-4 font-bold text-ink leading-snug group-hover:text-red transition-colors">
                                {subject.name}
                              </h3>
                            </div>

                            <div className="pt-3 border-t border-ink/15 flex items-center justify-between gap-2 text-ink-lighter">
                              <span className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.1em]">
                                <Clock size={12} />
                                LT {subject.theory_hours}h &bull; TH {subject.practice_hours}h
                              </span>
                              <span className="inline-flex items-center gap-1 font-mono text-[11px] uppercase tracking-[0.1em] text-ink group-hover:text-red transition-colors">
                                Đề cương <ChevronRight size={14} />
                              </span>
                            </div>
                          </button>
                        ))}
                      </div>

                      {totalSubjectPages > 1 && (
                        <div className="pt-6">
                          <Pagination
                            currentPage={safeSubjectPage}
                            totalPages={totalSubjectPages}
                            onPageChange={handleSubjectPageChange}
                          />
                        </div>
                      )}
                    </>
                  ) : (
                    <div className="border-2 border-dashed border-ink/30 bg-paper-light p-12 text-center">
                      <BookOpen size={36} strokeWidth={1.5} className="mx-auto text-ink-lighter/50 mb-3" />
                      <p className="font-serif font-bold text-lg text-ink mb-1">
                        Không tìm thấy môn học phù hợp
                      </p>
                      <p className="text-body-sm text-ink-lighter mb-5">
                        Thử tìm bằng từ khóa ngắn hơn hoặc đặt lại bộ lọc tín chỉ.
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setSearchQuery('');
                          setCreditFilter('all');
                        }}
                        className="btn-outline bg-paper text-xs py-2 px-4"
                      >
                        Đặt lại bộ lọc
                      </button>
                    </div>
                  )}
                </>
              ) : (
                <div className="space-y-6">
                  {/* Selected Subject Header Card */}
                  <div className="border-2 border-ink bg-paper-light p-5 md:p-6 shadow-[5px_5px_0px_0px_#111]">
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                      <div className="flex items-start gap-4">
                        <button
                          type="button"
                          onClick={() => setSelectedSubject(null)}
                          aria-label="Quay lại danh sách môn học"
                          className="min-w-[40px] min-h-[40px] border border-ink bg-paper flex items-center justify-center text-ink hover:bg-ink hover:text-paper transition-colors shrink-0 mt-0.5"
                        >
                          <ArrowLeft size={16} strokeWidth={1.75} />
                        </button>
                        <div>
                          <div className="flex flex-wrap items-center gap-2 mb-1.5">
                            <span className="font-mono text-[11px] uppercase tracking-[0.12em] px-2 py-0.5 bg-ink text-paper">
                              {selectedSubject.code}
                            </span>
                            <span className="font-mono text-[11px] uppercase tracking-[0.12em] text-ink-lighter">
                              {selectedSubject.credits} tín chỉ &bull; LT {selectedSubject.theory_hours}h &bull; TH {selectedSubject.practice_hours}h
                            </span>
                          </div>
                          <h2 className="font-serif text-heading-3 font-bold text-ink">
                            Đề cương: {selectedSubject.name}
                          </h2>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-3 pl-14 md:pl-0">
                        <span className="font-mono text-meta uppercase tracking-[0.12em] text-ink border border-ink bg-paper px-3 py-1.5">
                          {outlines.length} đề cương
                        </span>
                        <Link
                          href={`/subjects/${selectedSubject.id}`}
                          className="btn-outline bg-paper text-xs py-2 px-3.5"
                        >
                          Xem môn học &amp; review <ArrowRight size={13} />
                        </Link>
                      </div>
                    </div>

                    {outlines.length > 0 && (
                      <div className="mt-5 pt-4 border-t border-ink/15">
                        <div className="relative max-w-md">
                          <Search
                            size={15}
                            className="absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-lighter pointer-events-none"
                          />
                          <input
                            type="text"
                            value={outlineSearch}
                            onChange={(e) => setOutlineSearch(e.target.value)}
                            placeholder="Lọc nhanh đề cương theo tiêu đề hoặc năm học..."
                            className="input-field bg-paper pl-10 py-2 text-xs"
                          />
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Outlines List */}
                  {loadingOutlines ? (
                    <div className="flex items-center justify-center py-16">
                      <div className="w-8 h-8 border-2 border-ink/10 border-t-ink rounded-full animate-spin" />
                    </div>
                  ) : filteredOutlines.length > 0 ? (
                    <>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        {paginatedOutlines.map((doc, i) => (
                          <DocumentCard key={doc.id} doc={doc} index={i} />
                        ))}
                      </div>

                      {totalOutlinePages > 1 && (
                        <div className="pt-6">
                          <Pagination
                            currentPage={safeOutlinePage}
                            totalPages={totalOutlinePages}
                            onPageChange={handleOutlinePageChange}
                          />
                        </div>
                      )}
                    </>
                  ) : (
                    <div className="border border-ink bg-paper p-12 text-center">
                      <FileText size={38} strokeWidth={1.4} className="mx-auto text-ink-lighter/40 mb-3" />
                      <h3 className="font-serif text-lg font-bold text-ink mb-1">
                        {outlines.length === 0
                          ? 'Chưa có đề cương cho môn học này'
                          : 'Không có đề cương khớp từ khóa'}
                      </h3>
                      <p className="text-body-sm text-ink-lighter max-w-md mx-auto mb-6">
                        {outlines.length === 0
                          ? 'Bạn có thể xem thêm slide, đề thi và đánh giá môn học ở trang chi tiết môn hoặc chọn môn khác.'
                          : 'Thử xóa từ khóa lọc để xem toàn bộ đề cương hiện có.'}
                      </p>
                      <div className="flex flex-wrap items-center justify-center gap-3">
                        <button
                          type="button"
                          onClick={() =>
                            outlines.length === 0 ? setSelectedSubject(null) : setOutlineSearch('')
                          }
                          className="btn-outline text-xs py-2.5 px-4"
                        >
                          {outlines.length === 0 ? 'Chọn môn khác' : 'Hiện tất cả đề cương'}
                        </button>
                        <Link
                          href={`/subjects/${selectedSubject.id}`}
                          className="btn-primary text-xs py-2.5 px-4"
                        >
                          Mở trang môn học <ArrowRight size={13} />
                        </Link>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {activeTab === 'quiz' && (
            <div className="border-2 border-ink bg-paper-light shadow-[6px_6px_0px_0px_#111] p-8 md:p-12 max-w-2xl mx-auto">
              <div className="flex items-start gap-4 mb-6">
                <div className="w-12 h-12 border-2 border-ink bg-paper flex items-center justify-center shrink-0">
                  <HelpCircle size={22} className="text-red" strokeWidth={1.6} />
                </div>
                <div>
                  <span className="inline-block font-mono text-[10px] uppercase tracking-[0.16em] border border-red text-red bg-red/5 px-2.5 py-0.5 mb-2">
                    ĐANG PHÁT TRIỂN
                  </span>
                  <h2 className="font-serif text-heading-3 font-bold text-ink">
                    Ngân hàng câu hỏi ôn tập theo môn
                  </h2>
                </div>
              </div>
              <p className="text-body-sm text-ink-light leading-relaxed mb-6">
                Khu vực luyện trắc nghiệm theo chương mục (chấm điểm ngay, xem giải thích câu sai và
                lưu câu hay nhầm) đang được hoàn thiện. Trong lúc chờ, bạn có thể ôn trực tiếp bằng
                kho đề cương môn học.
              </p>
              <button
                type="button"
                onClick={() => setActiveTab('outlines')}
                className="btn-primary text-xs py-2.5 px-5"
              >
                <BookOpen size={14} /> Xem đề cương hiện có
              </button>
            </div>
          )}

          {activeTab === 'flashcards' && (
            <div className="border-2 border-ink bg-paper-light shadow-[6px_6px_0px_0px_#111] p-8 md:p-12 max-w-2xl mx-auto">
              <div className="flex items-start gap-4 mb-6">
                <div className="w-12 h-12 border-2 border-ink bg-paper flex items-center justify-center shrink-0">
                  <Layers size={22} className="text-red" strokeWidth={1.6} />
                </div>
                <div>
                  <span className="inline-block font-mono text-[10px] uppercase tracking-[0.16em] border border-red text-red bg-red/5 px-2.5 py-0.5 mb-2">
                    ĐANG PHÁT TRIỂN
                  </span>
                  <h2 className="font-serif text-heading-3 font-bold text-ink">
                    Thẻ ghi nhớ (Flashcards) Dược khoa
                  </h2>
                </div>
              </div>
              <p className="text-body-sm text-ink-light leading-relaxed mb-6">
                Bộ thẻ lật nhanh cơ chế tác dụng thuốc, phân loại nhóm dược lý, công thức Hóa dược
                và tên khoa học Dược liệu đang được biên soạn.
              </p>
              <button
                type="button"
                onClick={() => setActiveTab('outlines')}
                className="btn-primary text-xs py-2.5 px-5"
              >
                <BookOpen size={14} /> Quay lại mục Đề cương
              </button>
            </div>
          )}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
