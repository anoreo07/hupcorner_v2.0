'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import Link from 'next/link';
import { useSession } from 'next-auth/react';
import toast from 'react-hot-toast';
import dayjs from 'dayjs';
import relativeTime from 'dayjs/plugin/relativeTime';
import 'dayjs/locale/vi';
import {
  ArrowLeft,
  BookText,
  FileText,
  MessageSquareText,
  PenLine,
  EyeOff,
  UserCheck,
  ShieldAlert,
  Flag,
  Pencil,
  Trash2,
  Loader2,
  X,
  Sparkles,
  Calendar,
  AlertTriangle,
} from 'lucide-react';
import type {
  CourseReviewPublic,
  CourseReviewSemester,
  DocumentWithMajor,
  Subject,
} from '@/types/database';
import { DocumentCard } from '@/components/editorial/document-card';
import { InfoRow } from '@/components/editorial/info-row';
import { RichTextEditor } from '@/components/subjects/rich-text-editor';
import { resolveAvatarSrc } from '@/components/ui/avatar-preview-modal';
import {
  COURSE_REVIEW_REPORT_REASONS,
  COURSE_SEMESTERS,
  extractPlainTextFromHtml,
  getSemesterLabel,
  isValidCourseAcademicYear,
  type CourseReviewReportReason,
} from '@/lib/rich-text';

dayjs.extend(relativeTime);
dayjs.locale('vi');

interface SubjectDetailClientProps {
  subject: Subject;
  documents: DocumentWithMajor[];
}

const SUGGESTED_QUESTIONS = [
  'Phương pháp và kinh nghiệm học môn học.',
  'Nội dung và hình thức kiểm tra giữa kỳ.',
  'Nội dung và hình thức thi cuối kỳ.',
  'Thi giữa kỳ/cuối kỳ có được sử dụng tài liệu hay không?',
  'Những kinh nghiệm và lời khuyên dành cho sinh viên khóa sau.',
];

const TEMPLATE_HTML = [
  '<h3>1. Phương pháp & kinh nghiệm học</h3><p></p>',
  '<h3>2. Kiểm tra giữa kỳ</h3><p></p>',
  '<h3>3. Thi cuối kỳ & quy định tài liệu</h3><p></p>',
  '<h3>4. Lời khuyên cho khóa sau</h3><p></p>',
].join('');

function getDefaultAcademicYear(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth() + 1;
  // Vietnamese academic year starts around Aug/Sep
  return month >= 8 ? `${year}-${year + 1}` : `${year - 1}-${year}`;
}

function getRoleBadge(role?: string | null) {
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

export default function SubjectDetailClient({ subject, documents }: SubjectDetailClientProps) {
  const { data: session, status: authStatus } = useSession();
  const user = session?.user as any;
  const isLoggedIn = authStatus === 'authenticated' && Boolean(user);

  const [activeTab, setActiveTab] = useState<'documents' | 'reviews'>('documents');

  // Reviews data state
  const [reviews, setReviews] = useState<CourseReviewPublic[]>([]);
  const [loadingReviews, setLoadingReviews] = useState(true);
  const [dbReady, setDbReady] = useState(true);
  const [semesterFilter, setSemesterFilter] = useState<string>('ALL');
  const [yearFilter, setYearFilter] = useState<string>('ALL');

  // Create / Edit composer state
  const [showComposer, setShowComposer] = useState(false);
  const [editingReviewId, setEditingReviewId] = useState<string | null>(null);
  const [semester, setSemester] = useState<CourseReviewSemester>('HK1');
  const [academicYear, setAcademicYear] = useState<string>(getDefaultAcademicYear);
  const [contentHtml, setContentHtml] = useState('');
  const [editorSyncKey, setEditorSyncKey] = useState(0);
  const [isAnonymous, setIsAnonymous] = useState(true);
  const [guestName, setGuestName] = useState('');
  const [agreedGuidelines, setAgreedGuidelines] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Report modal state
  const [reportTargetId, setReportTargetId] = useState<string | null>(null);
  const [reportReason, setReportReason] = useState<CourseReviewReportReason>('INAPPROPRIATE_LANGUAGE');
  const [reportDetails, setReportDetails] = useState('');
  const [submittingReport, setSubmittingReport] = useState(false);

  const loadReviews = useCallback(async () => {
    setLoadingReviews(true);
    try {
      const res = await fetch(`/api/subjects/${encodeURIComponent(subject.id)}/reviews`, {
        cache: 'no-store',
      });
      if (!res.ok) throw new Error();
      const json = await res.json();
      setReviews(Array.isArray(json.reviews) ? json.reviews : []);
      setDbReady(json.dbReady !== false);
    } catch {
      // keep existing state cleanly
    } finally {
      setLoadingReviews(false);
    }
  }, [subject.id]);

  useEffect(() => {
    loadReviews();
  }, [loadReviews]);

  const availableYears = useMemo(() => {
    const set = new Set<string>();
    for (const r of reviews) {
      if (r.academic_year) set.add(r.academic_year);
    }
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [reviews]);

  const filteredReviews = useMemo(() => {
    return reviews.filter((r) => {
      if (semesterFilter !== 'ALL' && r.semester !== semesterFilter) return false;
      if (yearFilter !== 'ALL' && r.academic_year !== yearFilter) return false;
      return true;
    });
  }, [reviews, semesterFilter, yearFilter]);

  const resetComposer = () => {
    setEditingReviewId(null);
    setSemester('HK1');
    setAcademicYear(getDefaultAcademicYear());
    setContentHtml('');
    setEditorSyncKey((k) => k + 1);
    setIsAnonymous(true);
    setGuestName('');
    setAgreedGuidelines(false);
  };

  const openNewComposer = () => {
    resetComposer();
    setShowComposer(true);
    setActiveTab('reviews');
  };

  const openEditComposer = (review: CourseReviewPublic) => {
    setEditingReviewId(review.id);
    setSemester(review.semester);
    setAcademicYear(review.academic_year);
    setContentHtml(review.content_html);
    setEditorSyncKey((k) => k + 1);
    setIsAnonymous(review.is_anonymous);
    setAgreedGuidelines(true);
    setShowComposer(true);
  };

  const handleInsertTemplate = () => {
    const currentPlain = extractPlainTextFromHtml(contentHtml);
    const nextHtml = currentPlain
      ? `${contentHtml}<p></p>${TEMPLATE_HTML}`
      : TEMPLATE_HTML;
    setContentHtml(nextHtml);
    setEditorSyncKey((k) => k + 1);
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!isValidCourseAcademicYear(academicYear)) {
      toast.error('Năm học không hợp lệ. Vui lòng nhập theo định dạng VD: 2025-2026');
      return;
    }

    const plainLength = extractPlainTextFromHtml(contentHtml).length;
    if (plainLength < 15) {
      toast.error('Vui lòng viết đánh giá chi tiết hơn (tối thiểu 15 ký tự)');
      return;
    }

    if (!editingReviewId && !agreedGuidelines) {
      toast.error('Vui lòng xác nhận tuân thủ quy định nội dung trước khi đăng');
      return;
    }

    setSubmitting(true);
    try {
      if (editingReviewId) {
        const res = await fetch(
          `/api/subjects/${encodeURIComponent(subject.id)}/reviews/${encodeURIComponent(editingReviewId)}`,
          {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              semester,
              academic_year: academicYear.trim(),
              content_html: contentHtml,
              is_anonymous: isAnonymous,
            }),
          }
        );
        const json = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(json.error || 'Không thể cập nhật đánh giá');
        toast.success('Đã cập nhật đánh giá môn học');
      } else {
        const res = await fetch(`/api/subjects/${encodeURIComponent(subject.id)}/reviews`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            semester,
            academic_year: academicYear.trim(),
            content_html: contentHtml,
            is_anonymous: isAnonymous,
            guest_name: !isLoggedIn && !isAnonymous ? guestName.trim() : null,
            agreed_guidelines: true,
          }),
        });
        const json = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(json.error || 'Không thể đăng đánh giá');
        toast.success('Cảm ơn bạn đã chia sẻ đánh giá môn học!');
      }

      setShowComposer(false);
      resetComposer();
      await loadReviews();
    } catch (err: any) {
      toast.error(err?.message || 'Đã xảy ra lỗi, vui lòng thử lại');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteReview = async (reviewId: string) => {
    if (!confirm('Bạn có chắc muốn xóa đánh giá môn học này?')) return;
    try {
      const res = await fetch(
        `/api/subjects/${encodeURIComponent(subject.id)}/reviews/${encodeURIComponent(reviewId)}`,
        { method: 'DELETE' }
      );
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || 'Không thể xóa đánh giá');
      toast.success('Đã xóa đánh giá');
      await loadReviews();
    } catch (err: any) {
      toast.error(err?.message || 'Xóa đánh giá thất bại');
    }
  };

  const handleSubmitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportTargetId) return;
    setSubmittingReport(true);
    try {
      const res = await fetch(
        `/api/subjects/${encodeURIComponent(subject.id)}/reviews/${encodeURIComponent(reportTargetId)}/report`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            reason: reportReason,
            details: reportDetails.trim() || null,
          }),
        }
      );
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || 'Không thể gửi báo cáo');
      toast.success('Đã gửi báo cáo tới Ban Quản Trị. Cảm ơn bạn đã góp phần giữ cộng đồng văn minh!');
      setReportTargetId(null);
      setReportReason('INAPPROPRIATE_LANGUAGE');
      setReportDetails('');
    } catch (err: any) {
      toast.error(err?.message || 'Gửi báo cáo thất bại');
    } finally {
      setSubmittingReport(false);
    }
  };

  return (
    <div className="arionear-container py-6 md:py-10">
      <Link href="/subjects" className="btn-meta mb-10 inline-flex">
        <ArrowLeft size={14} strokeWidth={1.5} /> Quay lại môn học
      </Link>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16">
        {/* Left: Subject Info (preserved exactly) */}
        <section className="lg:col-span-4 space-y-8 lg:sticky lg:top-24 self-start">
          <div className="card p-8">
            <p className="label-mono mb-2">Thông tin môn học</p>
            <h1 className="document-title text-ink mb-8">{subject.name}</h1>

            <div className="space-y-5">
              <InfoRow label="Mã môn" value={subject.code} />
              <InfoRow label="Tín chỉ" value={`${subject.credits} tín chỉ`} />
              <InfoRow
                label="Tổng tiết"
                value={`${
                  subject.theory_hours +
                  subject.practice_hours +
                  subject.exercise_hours +
                  subject.seminar_hours
                } tiết`}
              />
            </div>

            <div className="mt-8 pt-6 border-t border-ink/20">
              <p className="font-mono text-meta uppercase tracking-[0.15em] text-ink-lighter mb-4">
                Phân bổ giờ học
              </p>
              <div className="grid grid-cols-2 gap-4">
                {[
                  { label: 'Lý thuyết', hours: subject.theory_hours },
                  { label: 'Thực hành', hours: subject.practice_hours },
                  { label: 'Bài tập', hours: subject.exercise_hours },
                  { label: 'Seminar', hours: subject.seminar_hours },
                ].map((item) => (
                  <div key={item.label} className="border border-ink/20 p-4">
                    <p className="font-mono text-meta uppercase tracking-[0.1em] text-ink-lighter mb-1">
                      {item.label}
                    </p>
                    <p className="font-serif text-heading-3 font-bold text-red">
                      {item.hours}
                      <span className="font-mono text-meta text-ink-lighter ml-1">tiết</span>
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* Right: Tabbed Documents & Course Reviews */}
        <section className="lg:col-span-8 min-w-0">
          {/* Editorial Tab Bar */}
          <div
            role="tablist"
            aria-label="Nội dung môn học"
            className="flex flex-wrap items-center justify-between gap-4 border-b-2 border-ink mb-8"
          >
            <div className="flex items-stretch">
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'documents'}
                onClick={() => setActiveTab('documents')}
                className={`inline-flex items-center gap-2 px-5 py-3.5 font-mono text-xs uppercase tracking-[0.14em] border-b-2 -mb-[2px] transition-colors ${
                  activeTab === 'documents'
                    ? 'border-red text-ink bg-paper-light font-semibold'
                    : 'border-transparent text-ink-lighter hover:text-ink'
                }`}
              >
                <FileText size={14} />
                <span>Tài liệu học tập</span>
                <span className="px-1.5 py-0.5 text-[10px] border border-ink/20 bg-paper">
                  {documents.length}
                </span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'reviews'}
                onClick={() => setActiveTab('reviews')}
                className={`inline-flex items-center gap-2 px-5 py-3.5 font-mono text-xs uppercase tracking-[0.14em] border-b-2 -mb-[2px] transition-colors ${
                  activeTab === 'reviews'
                    ? 'border-red text-ink bg-paper-light font-semibold'
                    : 'border-transparent text-ink-lighter hover:text-ink'
                }`}
              >
                <MessageSquareText size={14} />
                <span>Đánh giá môn học</span>
                <span className="px-1.5 py-0.5 text-[10px] border border-ink/20 bg-paper">
                  {reviews.length}
                </span>
              </button>
            </div>

            {activeTab === 'reviews' && !showComposer && (
              <button
                type="button"
                onClick={openNewComposer}
                className="mb-2 btn-primary text-xs py-2.5 px-4 inline-flex items-center gap-1.5"
              >
                <PenLine size={14} /> Viết đánh giá
              </button>
            )}
          </div>

          {/* TAB 1: TÀI LIỆU HỌC TẬP */}
          {activeTab === 'documents' && (
            <div>
              <div className="flex flex-wrap items-end justify-between gap-4 mb-8">
                <div>
                  <p className="label-red mb-2">TÀI LIỆU HỌC TẬP</p>
                  <h2 className="section-heading">Tài liệu</h2>
                  <p className="subheading mt-1">
                    {documents.length} tài liệu cho môn học này.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('reviews')}
                  className="btn-outline text-xs py-2.5 px-4 inline-flex items-center gap-2"
                >
                  <MessageSquareText size={14} /> Xem đánh giá ({reviews.length})
                </button>
              </div>

              {documents.length > 0 ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {documents.map((doc, i) => (
                    <DocumentCard key={doc.id} doc={doc} index={i} />
                  ))}
                </div>
              ) : (
                <div className="card p-12 text-center">
                  <BookText
                    size={36}
                    strokeWidth={1.5}
                    className="mx-auto text-ink-lighter/40 mb-3"
                  />
                  <p className="text-body-sm text-ink-lighter">
                    Chưa có tài liệu cho môn học này.
                  </p>
                </div>
              )}
            </div>
          )}

          {/* TAB 2: ĐÁNH GIÁ MÔN HỌC */}
          {activeTab === 'reviews' && (
            <div className="space-y-8">
              {/* Heading */}
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                  <p className="label-red mb-2">KINH NGHIỆM TỪ SINH VIÊN ĐÃ HỌC</p>
                  <h2 className="section-heading">Đánh giá môn học</h2>
                  <p className="subheading mt-1">
                    Chia sẻ kinh nghiệm học tập, hình thức kiểm tra giữa kỳ, cuối kỳ và lời khuyên cho khóa sau.
                  </p>
                </div>
              </div>

              {/* Migration warning (only if DB table doesn't exist yet) */}
              {!dbReady && (
                <div className="border-2 border-red bg-red/5 p-4 flex items-start gap-3">
                  <AlertTriangle size={18} className="text-red shrink-0 mt-0.5" />
                  <p className="font-sans text-body-sm text-ink">
                    Bảng <code className="font-mono text-xs">course_reviews</code> chưa được khởi tạo trên Supabase. Hãy chạy file migration{' '}
                    <code className="font-mono text-xs">supabase/migrations/20261226000001_course_reviews.sql</code> để lưu và hiển thị đánh giá.
                  </p>
                </div>
              )}

              {/* Review Composer Form */}
              {showComposer && (
                <form
                  onSubmit={handleSubmitReview}
                  className="border-2 border-ink bg-paper-light p-6 md:p-7 shadow-[5px_5px_0px_0px_#111] space-y-6"
                >
                  <div className="flex items-start justify-between gap-4 border-b border-ink/20 pb-4">
                    <div>
                      <p className="label-red mb-1">
                        {editingReviewId ? 'CHỈNH SỬA ĐÁNH GIÁ' : 'VIẾT ĐÁNH GIÁ MÔN HỌC'}
                      </p>
                      <h3 className="font-serif text-xl font-bold text-ink">{subject.name}</h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setShowComposer(false);
                        resetComposer();
                      }}
                      className="p-1.5 border border-ink/30 text-ink-lighter hover:border-ink hover:text-ink"
                      aria-label="Đóng khung viết đánh giá"
                    >
                      <X size={16} />
                    </button>
                  </div>

                  {/* Semester & Academic Year */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <label className="font-mono text-meta uppercase tracking-widest text-ink-lighter">
                        Học kỳ đã học *
                      </label>
                      <select
                        value={semester}
                        onChange={(e) => setSemester(e.target.value as CourseReviewSemester)}
                        className="select-field bg-paper"
                        required
                      >
                        {COURSE_SEMESTERS.map((s) => (
                          <option key={s.value} value={s.value}>
                            {s.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-1.5">
                      <label className="font-mono text-meta uppercase tracking-widest text-ink-lighter">
                        Năm học * (VD: 2025-2026)
                      </label>
                      <input
                        type="text"
                        value={academicYear}
                        onChange={(e) => setAcademicYear(e.target.value)}
                        placeholder="2025-2026"
                        className="input-field bg-paper font-mono"
                        required
                      />
                    </div>
                  </div>

                  {/* Suggested Prompts Box (optional) */}
                  <div className="border border-ink/25 bg-paper p-4 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-red font-semibold flex items-center gap-1.5">
                        <Sparkles size={13} /> Câu hỏi gợi ý (không bắt buộc trả lời hết)
                      </p>
                      <button
                        type="button"
                        onClick={handleInsertTemplate}
                        className="font-mono text-[10px] uppercase tracking-wider px-2.5 py-1 border border-ink/30 bg-paper-light text-ink hover:bg-ink hover:text-paper transition-colors"
                      >
                        Chèn khung gợi ý
                      </button>
                    </div>
                    <ul className="list-disc pl-5 space-y-1 font-sans text-xs text-ink-light">
                      {SUGGESTED_QUESTIONS.map((q) => (
                        <li key={q}>{q}</li>
                      ))}
                    </ul>
                  </div>

                  {/* Rich Text Editor */}
                  <div className="space-y-1.5">
                    <label className="font-mono text-meta uppercase tracking-widest text-ink-lighter">
                      Nội dung đánh giá *
                    </label>
                    <RichTextEditor
                      value={contentHtml}
                      onChange={setContentHtml}
                      syncKey={editorSyncKey}
                      disabled={submitting}
                    />
                  </div>

                  {/* Privacy & Identity */}
                  <div className="space-y-3 border border-ink/25 bg-paper p-4">
                    <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-ink font-semibold">
                      Quyền riêng tư & Danh tính
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <label
                        className={`flex items-start gap-3 p-3 border cursor-pointer transition-colors ${
                          isAnonymous
                            ? 'border-ink bg-paper-light'
                            : 'border-ink/20 hover:border-ink/50'
                        }`}
                      >
                        <input
                          type="radio"
                          name="review-privacy"
                          checked={isAnonymous}
                          onChange={() => setIsAnonymous(true)}
                          className="mt-1 accent-[#D43B2C]"
                        />
                        <div>
                          <span className="font-sans text-sm font-semibold text-ink flex items-center gap-1.5">
                            <EyeOff size={14} className="text-red" /> Ẩn danh (mặc định)
                          </span>
                          <span className="font-sans text-xs text-ink-lighter block mt-0.5">
                            Không hiển thị tên hay tài khoản của bạn ra công khai.
                          </span>
                        </div>
                      </label>

                      <label
                        className={`flex items-start gap-3 p-3 border cursor-pointer transition-colors ${
                          !isAnonymous
                            ? 'border-ink bg-paper-light'
                            : 'border-ink/20 hover:border-ink/50'
                        }`}
                      >
                        <input
                          type="radio"
                          name="review-privacy"
                          checked={!isAnonymous}
                          onChange={() => setIsAnonymous(false)}
                          className="mt-1 accent-[#D43B2C]"
                        />
                        <div>
                          <span className="font-sans text-sm font-semibold text-ink flex items-center gap-1.5">
                            <UserCheck size={14} className="text-ink" /> Công khai
                          </span>
                          <span className="font-sans text-xs text-ink-lighter block mt-0.5">
                            {isLoggedIn
                              ? `Hiển thị tên tài khoản: ${user?.name || user?.username || 'Sinh viên HUP'}`
                              : 'Hiển thị tên bạn nhập bên dưới (để trống sẽ tự ẩn danh).'}
                          </span>
                        </div>
                      </label>
                    </div>

                    {!isAnonymous && !isLoggedIn && !editingReviewId && (
                      <div className="pt-2">
                        <label className="font-mono text-[10px] uppercase tracking-widest text-ink-lighter block mb-1.5">
                          Tên hiển thị (không bắt buộc — để trống sẽ tự đăng ẩn danh)
                        </label>
                        <input
                          type="text"
                          value={guestName}
                          onChange={(e) => setGuestName(e.target.value)}
                          maxLength={80}
                          placeholder="VD: Minh Anh K77 (hoặc để trống)"
                          className="input-field bg-paper-light py-2.5"
                        />
                      </div>
                    )}
                  </div>

                  {/* Content Guidelines */}
                  {!editingReviewId && (
                    <div className="border border-red/40 bg-red/5 p-4 space-y-3">
                      <div className="flex items-start gap-2.5">
                        <ShieldAlert size={17} className="text-red shrink-0 mt-0.5" />
                        <div className="space-y-1">
                          <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-red font-semibold">
                            Quy định nội dung trước khi đăng
                          </p>
                          <ul className="list-disc pl-4 space-y-1 font-sans text-xs text-ink leading-relaxed">
                            <li>Sử dụng ngôn ngữ văn minh, lịch sự, tôn trọng cộng đồng học thuật.</li>
                            <li>Cung cấp thông tin trung thực dựa trên trải nghiệm học tập thực tế của bản thân.</li>
                            <li>Không xúc phạm, công kích cá nhân (sinh viên, giảng viên) hoặc đăng tải thông tin không phù hợp.</li>
                          </ul>
                        </div>
                      </div>

                      <label className="flex items-center gap-2.5 pt-2 border-t border-red/20 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={agreedGuidelines}
                          onChange={(e) => setAgreedGuidelines(e.target.checked)}
                          className="w-4 h-4 accent-[#D43B2C]"
                        />
                        <span className="font-sans text-xs font-medium text-ink">
                          Tôi đã đọc và cam kết tuân thủ quy định nội dung trên.
                        </span>
                      </label>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
                    <button
                      type="button"
                      onClick={() => {
                        setShowComposer(false);
                        resetComposer();
                      }}
                      disabled={submitting}
                      className="btn-outline text-xs py-2.5 px-5"
                    >
                      Hủy
                    </button>
                    <button
                      type="submit"
                      disabled={submitting || (!editingReviewId && !agreedGuidelines)}
                      className="btn-primary text-xs py-2.5 px-6 disabled:opacity-50"
                    >
                      {submitting ? (
                        <Loader2 size={14} className="animate-spin" />
                      ) : (
                        <PenLine size={14} />
                      )}
                      {editingReviewId ? 'Lưu chỉnh sửa' : 'Đăng đánh giá'}
                    </button>
                  </div>
                </form>
              )}

              {/* Filters (only shown if there are reviews) */}
              {reviews.length > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-3 border-y border-ink/15 py-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={semesterFilter}
                      onChange={(e) => setSemesterFilter(e.target.value)}
                      aria-label="Lọc theo học kỳ"
                      className="border border-ink/30 bg-paper-light px-3 py-1.5 font-mono text-[11px] uppercase tracking-wider text-ink focus:border-ink focus:outline-none"
                    >
                      <option value="ALL">Tất cả học kỳ</option>
                      {COURSE_SEMESTERS.map((s) => (
                        <option key={s.value} value={s.value}>
                          {s.label}
                        </option>
                      ))}
                    </select>

                    {availableYears.length > 0 && (
                      <select
                        value={yearFilter}
                        onChange={(e) => setYearFilter(e.target.value)}
                        aria-label="Lọc theo năm học"
                        className="border border-ink/30 bg-paper-light px-3 py-1.5 font-mono text-[11px] uppercase tracking-wider text-ink focus:border-ink focus:outline-none"
                      >
                        <option value="ALL">Tất cả năm học</option>
                        {availableYears.map((y) => (
                          <option key={y} value={y}>
                            Năm học {y}
                          </option>
                        ))}
                      </select>
                    )}

                    {(semesterFilter !== 'ALL' || yearFilter !== 'ALL') && (
                      <button
                        type="button"
                        onClick={() => {
                          setSemesterFilter('ALL');
                          setYearFilter('ALL');
                        }}
                        className="font-mono text-[11px] uppercase tracking-wider text-red hover:underline px-2"
                      >
                        Xóa lọc
                      </button>
                    )}
                  </div>

                  <p className="font-mono text-[11px] uppercase tracking-wider text-ink-lighter">
                    {filteredReviews.length} đánh giá • Mới nhất trước
                  </p>
                </div>
              )}

              {/* Reviews List */}
              {loadingReviews ? (
                <div className="py-16 flex flex-col items-center justify-center gap-3">
                  <Loader2 size={26} className="animate-spin text-ink-lighter" />
                  <p className="font-mono text-meta uppercase tracking-widest text-ink-lighter">
                    Đang tải đánh giá môn học...
                  </p>
                </div>
              ) : filteredReviews.length === 0 ? (
                <div className="border-2 border-dashed border-ink/25 bg-paper-light p-12 text-center space-y-4">
                  <MessageSquareText
                    size={40}
                    strokeWidth={1.4}
                    className="mx-auto text-ink-lighter/45"
                  />
                  <div>
                    <p className="font-serif text-xl font-bold text-ink">
                      {reviews.length === 0
                        ? 'Chưa có đánh giá nào cho môn học này'
                        : 'Không có đánh giá khớp bộ lọc'}
                    </p>
                    <p className="font-sans text-body-sm text-ink-lighter mt-1 max-w-md mx-auto">
                      {reviews.length === 0
                        ? 'Bạn đã từng học môn này? Hãy chia sẻ kinh nghiệm ôn thi và lời khuyên cho các bạn khóa sau (hỗ trợ ẩn danh).'
                        : 'Thử chọn học kỳ hoặc năm học khác.'}
                    </p>
                  </div>
                  {!showComposer && (
                    <button
                      type="button"
                      onClick={openNewComposer}
                      className="btn-primary inline-flex items-center gap-2 text-xs py-2.5 px-5"
                    >
                      <PenLine size={14} /> Viết đánh giá đầu tiên
                    </button>
                  )}
                </div>
              ) : (
                <div className="space-y-5">
                  {filteredReviews.map((review) => {
                    const avatarSrc = !review.is_anonymous
                      ? resolveAvatarSrc(review.author_avatar)
                      : null;
                    const initial = (review.display_name || 'S').charAt(0).toUpperCase();

                    return (
                      <article
                        key={review.id}
                        className="border-2 border-ink bg-paper-light shadow-[4px_4px_0px_0px_#111]"
                      >
                        {/* Review Card Header */}
                        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-b border-ink/15 bg-paper">
                          <div className="flex items-center gap-3 min-w-0">
                            {review.is_anonymous ? (
                              <span className="w-9 h-9 bg-ink/10 border border-ink/30 text-ink-lighter flex items-center justify-center shrink-0">
                                <EyeOff size={16} />
                              </span>
                            ) : avatarSrc ? (
                              <img
                                src={avatarSrc}
                                alt={review.display_name}
                                className="w-9 h-9 object-cover border border-ink shrink-0"
                              />
                            ) : (
                              <span className="w-9 h-9 bg-ink text-paper flex items-center justify-center font-mono text-xs font-bold shrink-0">
                                {initial}
                              </span>
                            )}

                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                {!review.is_anonymous && review.author_user_id ? (
                                  <Link
                                    href={`/users/${review.author_user_id}`}
                                    className="font-sans text-sm font-semibold text-ink hover:text-red transition-colors truncate"
                                  >
                                    {review.display_name}
                                  </Link>
                                ) : (
                                  <span className="font-sans text-sm font-semibold text-ink truncate">
                                    {review.display_name}
                                  </span>
                                )}

                                {review.is_anonymous ? (
                                  <span className="font-mono text-[10px] uppercase tracking-wider px-1.5 py-0.5 border border-ink/25 text-ink-lighter">
                                    ẨN DANH
                                  </span>
                                ) : (
                                  getRoleBadge(review.author_role)
                                )}
                              </div>

                              <p
                                className="font-mono text-[10px] uppercase tracking-wider text-ink-lighter mt-0.5"
                                title={dayjs(review.created_at).format('DD/MM/YYYY HH:mm')}
                              >
                                {dayjs(review.created_at).fromNow()}
                                {review.updated_at &&
                                  review.updated_at !== review.created_at &&
                                  ' • Đã chỉnh sửa'}
                              </p>
                            </div>
                          </div>

                          {/* Semester & Academic Year Badges */}
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-ink text-paper font-mono text-[10px] uppercase tracking-wider">
                              <Calendar size={10} />
                              {getSemesterLabel(review.semester)}
                            </span>
                            <span className="px-2.5 py-1 border border-red/40 bg-red/10 text-red font-mono text-[10px] uppercase tracking-wider font-semibold">
                              {review.academic_year}
                            </span>
                          </div>
                        </div>

                        {/* Sanitized Rich Text Body */}
                        <div
                          className="course-review-prose px-5 md:px-6 py-5 text-body-sm text-ink leading-relaxed break-words"
                          dangerouslySetInnerHTML={{ __html: review.content_html }}
                        />

                        {/* Review Actions Footer */}
                        <div className="px-5 py-2.5 border-t border-ink/15 flex items-center justify-between gap-2 bg-paper/60">
                          <div className="flex items-center gap-3">
                            {review.can_edit && (
                              <button
                                type="button"
                                onClick={() => openEditComposer(review)}
                                className="inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-wider text-ink-lighter hover:text-ink transition-colors"
                              >
                                <Pencil size={12} /> Chỉnh sửa
                              </button>
                            )}
                            {review.can_delete && (
                              <button
                                type="button"
                                onClick={() => handleDeleteReview(review.id)}
                                className="inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-wider text-ink-lighter hover:text-red transition-colors"
                              >
                                <Trash2 size={12} /> Xóa
                              </button>
                            )}
                          </div>

                          <button
                            type="button"
                            onClick={() => setReportTargetId(review.id)}
                            className="inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-wider text-ink-lighter hover:text-red transition-colors ml-auto"
                          >
                            <Flag size={11} /> Báo cáo
                          </button>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </section>
      </div>

      {/* Report Inappropriate Review Modal */}
      {reportTargetId && (
        <div
          className="fixed inset-0 z-50 bg-ink/55 flex items-center justify-center p-4"
          onClick={() => !submittingReport && setReportTargetId(null)}
          role="dialog"
          aria-modal="true"
          aria-label="Báo cáo đánh giá không phù hợp"
        >
          <form
            onSubmit={handleSubmitReport}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md border-2 border-ink bg-paper shadow-[8px_8px_0px_0px_#111] overflow-hidden"
          >
            <div className="px-6 py-4 border-b-2 border-ink bg-paper-light flex items-center justify-between">
              <div>
                <p className="label-red mb-0.5">KIỂM DUYỆT NỘI DUNG</p>
                <h3 className="font-serif text-xl font-bold text-ink">
                  Báo cáo đánh giá vi phạm
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setReportTargetId(null)}
                disabled={submittingReport}
                className="p-1 text-ink-lighter hover:text-ink"
                aria-label="Đóng"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-6 space-y-4">
              <div className="space-y-2">
                <label className="font-mono text-meta uppercase tracking-widest text-ink-lighter block">
                  Lý do báo cáo *
                </label>
                <div className="space-y-2">
                  {COURSE_REVIEW_REPORT_REASONS.map((r) => (
                    <label
                      key={r.value}
                      className={`flex items-center gap-2.5 p-2.5 border cursor-pointer text-xs font-sans ${
                        reportReason === r.value
                          ? 'border-ink bg-paper-light font-medium text-ink'
                          : 'border-ink/20 text-ink-light hover:border-ink/50'
                      }`}
                    >
                      <input
                        type="radio"
                        name="report-reason"
                        checked={reportReason === r.value}
                        onChange={() => setReportReason(r.value)}
                        className="accent-[#D43B2C]"
                      />
                      <span>{r.label}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="font-mono text-meta uppercase tracking-widest text-ink-lighter block">
                  Chi tiết thêm (không bắt buộc)
                </label>
                <textarea
                  rows={3}
                  maxLength={500}
                  value={reportDetails}
                  onChange={(e) => setReportDetails(e.target.value)}
                  placeholder="Mô tả ngắn gọn phần nội dung không phù hợp..."
                  className="input-field bg-paper-light text-xs"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-2 border-t border-ink/15">
                <button
                  type="button"
                  onClick={() => setReportTargetId(null)}
                  disabled={submittingReport}
                  className="btn-outline text-xs py-2 px-4"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={submittingReport}
                  className="bg-red text-paper border border-ink px-4 py-2 font-mono text-xs uppercase tracking-wider hover:bg-ink transition-colors disabled:opacity-50 inline-flex items-center gap-1.5"
                >
                  {submittingReport ? <Loader2 size={13} className="animate-spin" /> : <Flag size={13} />}
                  Gửi báo cáo
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
