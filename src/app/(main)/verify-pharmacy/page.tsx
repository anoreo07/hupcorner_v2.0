'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import Link from 'next/link';
import { useSession } from 'next-auth/react';
import {
  GraduationCap,
  Upload,
  Image as ImageIcon,
  X,
  Loader2,
  CheckCircle2,
  Clock,
  AlertCircle,
  Bell,
  Video,
  ArrowLeft,
  ArrowRight,
  LogIn,
  UserPlus,
  ShieldCheck,
} from 'lucide-react';
import { isPharmacyOrAdmin } from '@/lib/auth-helpers';
import dayjs from 'dayjs';
import toast from 'react-hot-toast';

const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
const MAX_CARD_SIZE = 5 * 1024 * 1024; // 5MB

interface VerificationRecord {
  id: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  full_name: string;
  student_id: string;
  created_at: string;
  reviewed_at: string | null;
}

export default function VerifyPharmacyPage() {
  const { data: session, status: sessionStatus, update: updateSession } = useSession();

  const [fetching, setFetching] = useState(true);
  const [dbRole, setDbRole] = useState<string | null>(null);
  const [verification, setVerification] = useState<VerificationRecord | null>(null);
  const [justSubmitted, setJustSubmitted] = useState(false);

  // Form states
  const [studentFullName, setStudentFullName] = useState('');
  const [studentId, setStudentId] = useState('');
  const [studentCardFile, setStudentCardFile] = useState<File | null>(null);
  const [studentCardPreview, setStudentCardPreview] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  const cardInputRef = useRef<HTMLInputElement>(null);

  const sessionUser = session?.user as any;
  const effectiveRole = dbRole || sessionUser?.role;
  const isVerified = isPharmacyOrAdmin(effectiveRole);

  useEffect(() => {
    return () => {
      if (studentCardPreview) {
        URL.revokeObjectURL(studentCardPreview);
      }
    };
  }, [studentCardPreview]);

  const loadVerificationStatus = useCallback(async () => {
    setFetching(true);
    try {
      const res = await fetch('/api/auth/student-verification', { cache: 'no-store' });
      if (!res.ok) return;
      const data = await res.json();
      setDbRole(data.role || null);
      const record: VerificationRecord | null = data.verification || null;
      setVerification(record);

      // Sync session if DB role was already upgraded by Admin
      if (data.role && sessionUser?.role && data.role !== sessionUser.role) {
        updateSession().catch(() => {});
      }

      // Pre-fill form fields for convenience
      if (record && record.status === 'REJECTED') {
        setStudentFullName((prev) => prev || record.full_name || sessionUser?.name || '');
        setStudentId((prev) => prev || record.student_id || '');
      } else {
        setStudentFullName((prev) => prev || sessionUser?.name || '');
      }
    } catch {
      // silent
    } finally {
      setFetching(false);
    }
  }, [sessionUser?.name, sessionUser?.role, updateSession]);

  useEffect(() => {
    if (sessionStatus === 'loading') return;
    if (sessionStatus === 'unauthenticated') {
      setFetching(false);
      return;
    }
    loadVerificationStatus();
  }, [sessionStatus, loadVerificationStatus]);

  const handleCardFileSelect = (file: File | null) => {
    if (!file) return;
    if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
      setFormError('Ảnh thẻ sinh viên chỉ hỗ trợ định dạng JPG, PNG, WEBP hoặc GIF');
      return;
    }
    if (file.size > MAX_CARD_SIZE) {
      setFormError('Ảnh thẻ sinh viên không được vượt quá 5MB');
      return;
    }
    setFormError('');
    if (studentCardPreview) {
      URL.revokeObjectURL(studentCardPreview);
    }
    setStudentCardFile(file);
    setStudentCardPreview(URL.createObjectURL(file));
  };

  const removeCardFile = () => {
    if (studentCardPreview) {
      URL.revokeObjectURL(studentCardPreview);
    }
    setStudentCardFile(null);
    setStudentCardPreview(null);
    if (cardInputRef.current) {
      cardInputRef.current.value = '';
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    const trimmedName = studentFullName.trim();
    const trimmedId = studentId.trim();

    if (!trimmedName || !trimmedId) {
      setFormError('Vui lòng điền đầy đủ họ tên và mã sinh viên');
      return;
    }
    if (!studentCardFile) {
      setFormError('Vui lòng tải lên ảnh thẻ sinh viên');
      return;
    }

    setSubmitting(true);
    try {
      const formData = new FormData();
      formData.append('full_name', trimmedName);
      formData.append('student_id', trimmedId);
      formData.append('student_card_file', studentCardFile);

      const res = await fetch('/api/auth/student-verification', {
        method: 'POST',
        body: formData,
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFormError(data.error || 'Không thể gửi hồ sơ xác minh. Vui lòng thử lại.');
        return;
      }

      if (data.verification) {
        setVerification(data.verification);
      } else {
        setVerification({
          id: 'pending',
          status: 'PENDING',
          full_name: trimmedName,
          student_id: trimmedId,
          created_at: new Date().toISOString(),
          reviewed_at: null,
        });
      }

      setJustSubmitted(true);
      removeCardFile();
      toast.success('Đã gửi hồ sơ xác minh Sinh viên Dược! Vui lòng chờ Admin xét duyệt.');

      // Refresh top-bar notification bell immediately so VERIFICATION_PENDING appears
      window.dispatchEvent(new Event('hup-notifications-refresh'));
    } catch {
      setFormError('Đã có lỗi xảy ra khi gửi hồ sơ. Vui lòng thử lại.');
    } finally {
      setSubmitting(false);
    }
  };

  const isLoading = sessionStatus === 'loading' || fetching;

  return (
    <div className="min-h-screen bg-paper">
      <div className="arionear-container py-8 md:py-12">
        {/* Top breadcrumb / back link */}
        <div className="mb-6">
          <Link
            href="/home"
            className="inline-flex items-center gap-2 font-mono text-meta uppercase tracking-[0.14em] text-ink-lighter hover:text-red transition-colors"
          >
            <ArrowLeft size={14} /> Quay lại trang chủ
          </Link>
        </div>

        {/* Page header */}
        <div className="border-b-2 border-ink pb-5 mb-8">
          <p className="label-red flex items-center gap-2">
            <GraduationCap size={14} />
            Xác minh tài khoản sinh viên HUP
          </p>
          <h1 className="font-serif text-heading-2 md:text-heading-1 font-bold text-ink mt-1.5 tracking-tight">
            Xác minh Sinh viên Dược
          </h1>
          <p className="font-sans text-body-sm md:text-body text-ink-light mt-2 max-w-2xl">
            Hoàn thành biểu mẫu xác minh thẻ sinh viên để mở khóa khu vực Bài giảng và các quyền lợi dành riêng cho sinh viên Trường Đại học Dược Hà Nội.
          </p>
        </div>

        {isLoading ? (
          <div className="border-2 border-ink bg-paper-light p-12 flex flex-col items-center justify-center gap-3">
            <Loader2 size={28} className="animate-spin text-ink-lighter" />
            <p className="font-mono text-meta uppercase tracking-[0.12em] text-ink-lighter">
              Đang kiểm tra trạng thái tài khoản...
            </p>
          </div>
        ) : sessionStatus === 'unauthenticated' ? (
          /* Guest state */
          <div className="max-w-xl border-2 border-ink bg-paper shadow-[6px_6px_0px_0px_#111] p-6 sm:p-8 space-y-5">
            <div className="flex items-start gap-3">
              <div className="w-11 h-11 border-2 border-ink bg-paper-light flex items-center justify-center shrink-0">
                <LogIn size={20} className="text-red" />
              </div>
              <div>
                <h2 className="font-serif text-xl font-bold text-ink">
                  Đăng nhập để tiếp tục xác minh
                </h2>
                <p className="font-sans text-body-sm text-ink-light mt-1.5 leading-relaxed">
                  Bạn cần đăng nhập tài khoản HUP Corner để gửi hồ sơ xác minh Sinh viên Dược. Nếu chưa có tài khoản, bạn có thể đăng ký mới và xác minh ngay trong bước đăng ký.
                </p>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-3 pt-1">
              <Link
                href="/login?callbackUrl=/verify-pharmacy"
                className="btn-primary flex-1 min-h-[44px]"
              >
                <LogIn size={16} /> Đăng nhập ngay
              </Link>
              <Link
                href="/register"
                className="btn-outline flex-1 min-h-[44px]"
              >
                <UserPlus size={16} /> Đăng ký tài khoản
              </Link>
            </div>
          </div>
        ) : isVerified || verification?.status === 'APPROVED' ? (
          /* Already verified state */
          <div className="max-w-2xl border-2 border-ink bg-paper shadow-[6px_6px_0px_0px_#111] p-6 sm:p-8 space-y-5">
            <div className="flex items-start gap-3.5">
              <div className="w-12 h-12 border-2 border-ink bg-green-100 flex items-center justify-center shrink-0">
                <CheckCircle2 size={24} className="text-green-800" />
              </div>
              <div className="space-y-1.5">
                <span className="inline-block px-2.5 py-0.5 border border-ink bg-green-200 font-mono text-[10px] uppercase tracking-[0.14em] font-bold text-ink">
                  Đã xác minh
                </span>
                <h2 className="font-serif text-2xl font-bold text-ink">
                  Tài khoản của bạn đã có quyền Sinh viên Dược
                </h2>
                <p className="font-sans text-body-sm text-ink-light leading-relaxed">
                  Bạn đã có thể truy cập toàn bộ kho Bài giảng, đăng chia sẻ bài giảng mới và sử dụng hạn mức hỏi đáp quy chế dành cho Sinh viên Dược.
                </p>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-3 pt-2">
              <Link href="/video-lectures" className="btn-primary min-h-[44px]">
                <Video size={16} /> Vào mục Bài giảng <ArrowRight size={15} />
              </Link>
              <Link href="/profile" className="btn-outline min-h-[44px]">
                Xem hồ sơ cá nhân
              </Link>
            </div>
          </div>
        ) : verification?.status === 'PENDING' ? (
          /* Pending review state */
          <div className="max-w-2xl border-2 border-ink bg-paper shadow-[6px_6px_0px_0px_#111] overflow-hidden">
            {justSubmitted && (
              <div className="px-6 py-3.5 border-b-2 border-ink bg-green-50 flex items-center gap-2.5">
                <CheckCircle2 size={16} className="text-green-700 shrink-0" />
                <p className="font-sans text-body-sm text-ink font-medium">
                  Gửi hồ sơ xác minh thành công! Yêu cầu của bạn đã được chuyển tới Admin.
                </p>
              </div>
            )}

            <div className="p-6 sm:p-8 space-y-6">
              <div className="flex items-start gap-3.5">
                <div className="w-12 h-12 border-2 border-ink bg-red/10 flex items-center justify-center shrink-0">
                  <Clock size={24} className="text-red" />
                </div>
                <div className="space-y-1.5">
                  <span className="inline-block px-2.5 py-0.5 border border-red bg-red/5 font-mono text-[10px] uppercase tracking-[0.14em] font-bold text-red">
                    Đang chờ Admin duyệt
                  </span>
                  <h2 className="font-serif text-2xl font-bold text-ink">
                    Hồ sơ Sinh viên Dược đang được xét duyệt
                  </h2>
                  <p className="font-sans text-body-sm text-ink-light leading-relaxed">
                    Admin sẽ đối chiếu thông tin và ảnh thẻ sinh viên của bạn trong thời gian sớm nhất. Trong lúc chờ duyệt, bạn vẫn có thể sử dụng đầy đủ các tính năng khác của HUP Corner.
                  </p>
                </div>
              </div>

              {/* Submitted info summary */}
              <div className="border border-ink/30 bg-paper-light p-4 grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-lighter">
                    Họ tên sinh viên
                  </p>
                  <p className="font-sans text-body-sm font-semibold text-ink mt-1">
                    {verification.full_name}
                  </p>
                </div>
                <div>
                  <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-lighter">
                    Mã sinh viên
                  </p>
                  <p className="font-mono text-body-sm font-semibold text-ink mt-1">
                    {verification.student_id}
                  </p>
                </div>
                <div>
                  <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-lighter">
                    Thời gian gửi
                  </p>
                  <p className="font-mono text-body-sm text-ink mt-1">
                    {dayjs(verification.created_at).format('DD/MM/YYYY HH:mm')}
                  </p>
                </div>
              </div>

              <div className="border-l-4 border-red bg-paper-light px-4 py-3 flex items-start gap-2.5">
                <Bell size={16} className="text-red shrink-0 mt-0.5" />
                <p className="font-sans text-caption text-ink-light leading-relaxed">
                  Kết quả xét duyệt sẽ được gửi tự động tới biểu tượng <strong className="text-ink">chuông thông báo</strong> trên thanh đầu trang. Khi được duyệt, tài khoản sẽ tự động mở khóa mục Bài giảng.
                </p>
              </div>

              <div className="flex flex-col sm:flex-row gap-3 pt-1">
                <Link href="/home" className="btn-primary min-h-[44px]">
                  Về trang chủ
                </Link>
                <Link href="/profile" className="btn-outline min-h-[44px]">
                  Xem hồ sơ cá nhân
                </Link>
              </div>
            </div>
          </div>
        ) : (
          /* Verification submission form (NONE or REJECTED) */
          <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_340px] gap-8 items-start">
            <form
              onSubmit={handleSubmit}
              className="border-2 border-ink bg-paper shadow-[6px_6px_0px_0px_#111] p-6 sm:p-8 space-y-5"
            >
              {verification?.status === 'REJECTED' && (
                <div className="border-2 border-red bg-red/5 p-4 flex items-start gap-3">
                  <AlertCircle size={18} className="text-red shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <p className="font-serif font-bold text-body-sm text-red">
                      Hồ sơ trước đó chưa được chấp thuận
                    </p>
                    <p className="font-sans text-caption text-ink leading-relaxed">
                      Vui lòng kiểm tra lại họ tên, mã sinh viên và tải lên ảnh chụp thẻ sinh viên rõ nét hơn để gửi lại yêu cầu xét duyệt.
                    </p>
                  </div>
                </div>
              )}

              <div className="border border-red/30 bg-red/5 p-4">
                <p className="font-sans text-body-sm text-ink leading-relaxed">
                  Vui lòng cung cấp thông tin và tải lên ảnh chụp rõ nét thẻ sinh viên để xác nhận bạn là sinh viên Trường Đại học Dược Hà Nội. Ảnh chỉ dùng để Admin đối chiếu và xét duyệt.
                </p>
              </div>

              {formError && (
                <div className="border-2 border-red bg-red/5 px-4 py-3 flex items-start gap-2.5">
                  <AlertCircle size={16} className="text-red shrink-0 mt-0.5" />
                  <p className="font-sans text-body-sm text-red font-medium">{formError}</p>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label htmlFor="verify-student-full-name" className="label-red block">
                    Tên sinh viên *
                  </label>
                  <input
                    id="verify-student-full-name"
                    type="text"
                    value={studentFullName}
                    onChange={(e) => setStudentFullName(e.target.value)}
                    placeholder="Nguyễn Văn A"
                    maxLength={120}
                    className="input-field"
                    required
                    disabled={submitting}
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="verify-student-id" className="label-red block">
                    Mã sinh viên *
                  </label>
                  <input
                    id="verify-student-id"
                    type="text"
                    value={studentId}
                    onChange={(e) => setStudentId(e.target.value)}
                    placeholder="21010001"
                    maxLength={40}
                    className="input-field"
                    required
                    disabled={submitting}
                  />
                </div>
              </div>

              {/* Student ID Card Upload */}
              <div className="space-y-2">
                <label className="label-red block">Ảnh thẻ sinh viên *</label>

                {studentCardPreview && studentCardFile ? (
                  <div className="border-2 border-ink bg-paper-light p-3 space-y-3">
                    <div className="border border-ink/30 bg-paper flex items-center justify-center overflow-hidden">
                      <img
                        src={studentCardPreview}
                        alt="Xem trước ảnh thẻ sinh viên"
                        className="w-full max-h-72 object-contain"
                      />
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2 min-w-0">
                        <ImageIcon size={14} className="text-ink-lighter shrink-0" />
                        <span className="font-mono text-[11px] text-ink truncate">
                          {studentCardFile.name}
                        </span>
                        <span className="font-mono text-[11px] text-ink-lighter shrink-0">
                          ({(studentCardFile.size / (1024 * 1024)).toFixed(2)} MB)
                        </span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => cardInputRef.current?.click()}
                          disabled={submitting}
                          className="font-mono text-[11px] uppercase tracking-[0.1em] text-ink hover:text-red underline disabled:opacity-50"
                        >
                          Đổi ảnh
                        </button>
                        <button
                          type="button"
                          onClick={removeCardFile}
                          disabled={submitting}
                          className="p-1 border border-ink/30 text-ink-lighter hover:border-red hover:text-red disabled:opacity-50"
                          aria-label="Xoá ảnh thẻ"
                        >
                          <X size={14} />
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => !submitting && cardInputRef.current?.click()}
                    onKeyDown={(e) => {
                      if (!submitting && (e.key === 'Enter' || e.key === ' ')) {
                        e.preventDefault();
                        cardInputRef.current?.click();
                      }
                    }}
                    onDragOver={(e) => {
                      e.preventDefault();
                      setDragOver(true);
                    }}
                    onDragLeave={() => setDragOver(false)}
                    onDrop={(e) => {
                      e.preventDefault();
                      setDragOver(false);
                      if (!submitting) {
                        handleCardFileSelect(e.dataTransfer.files?.[0] || null);
                      }
                    }}
                    className={`border-2 border-dashed p-8 text-center transition-colors cursor-pointer ${
                      dragOver
                        ? 'border-red bg-red/5'
                        : 'border-ink/40 hover:border-ink hover:bg-paper-light/60'
                    }`}
                  >
                    <Upload size={26} className="mx-auto text-ink-lighter mb-2.5" strokeWidth={1.5} />
                    <p className="font-serif font-bold text-body-sm text-ink">
                      Nhấn để chọn hoặc kéo thả ảnh thẻ sinh viên
                    </p>
                    <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink-lighter mt-1.5">
                      JPG, PNG, WEBP hoặc GIF &bull; Tối đa 5MB
                    </p>
                  </div>
                )}

                <input
                  ref={cardInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  onChange={(e) => handleCardFileSelect(e.target.files?.[0] || null)}
                  className="hidden"
                />
              </div>

              {submitting && (
                <div className="border-2 border-ink bg-paper-light p-4 flex items-start gap-3">
                  <Loader2 size={18} className="animate-spin text-red shrink-0 mt-0.5" />
                  <div>
                    <p className="font-serif font-bold text-body-sm text-ink">
                      Đang gửi hồ sơ xác minh Sinh viên Dược...
                    </p>
                    <p className="font-sans text-caption text-ink-lighter mt-0.5">
                      Vui lòng giữ nguyên trang cho đến khi quá trình tải ảnh hoàn tất.
                    </p>
                  </div>
                </div>
              )}

              <div className="flex flex-col-reverse sm:flex-row gap-3 pt-2">
                <Link href="/home" className="btn-outline sm:w-40 min-h-[44px]">
                  <ArrowLeft size={16} /> Quay lại
                </Link>
                <button
                  type="submit"
                  disabled={submitting}
                  className="btn-primary flex-1 min-h-[44px] disabled:opacity-50"
                >
                  {submitting ? (
                    <Loader2 size={16} className="animate-spin" />
                  ) : (
                    <ShieldCheck size={16} />
                  )}
                  <span>
                    {submitting ? 'Đang gửi hồ sơ...' : 'Gửi hồ sơ xác minh →'}
                  </span>
                </button>
              </div>
            </form>

            {/* Right column: Benefits & Review Process */}
            <aside className="space-y-5">
              <div className="border-2 border-ink bg-paper-light p-5 space-y-3">
                <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-red font-semibold">
                  Quyền lợi sau khi duyệt
                </p>
                <ul className="space-y-2.5 font-sans text-body-sm text-ink-light">
                  <li className="flex items-start gap-2.5">
                    <Video size={16} className="text-red shrink-0 mt-0.5" />
                    <span>Truy cập toàn bộ kho <strong className="text-ink">Bài giảng</strong> và đóng góp bài giảng mới.</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <GraduationCap size={16} className="text-red shrink-0 mt-0.5" />
                    <span>Gắn huy hiệu <strong className="text-ink">Sinh viên Dược</strong> trên hồ sơ cá nhân.</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <CheckCircle2 size={16} className="text-red shrink-0 mt-0.5" />
                    <span>Tăng hạn mức hỏi đáp quy chế đào tạo lên <strong className="text-ink">10 lượt/ngày</strong>.</span>
                  </li>
                </ul>
              </div>

              <div className="border-2 border-ink bg-paper p-5 space-y-3">
                <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-ink font-semibold">
                  Quy trình xét duyệt
                </p>
                <ol className="space-y-2.5 font-sans text-caption text-ink-light leading-relaxed list-decimal list-inside">
                  <li>Điền họ tên, mã sinh viên và tải ảnh chụp rõ thông tin trên thẻ sinh viên.</li>
                  <li>Hệ thống ghi nhận hồ sơ vào hàng chờ và gửi xác nhận về chuông thông báo.</li>
                  <li>Admin xét duyệt và gửi thông báo kết quả ngay khi hoàn tất.</li>
                </ol>
                <p className="font-sans text-caption text-ink-lighter pt-2 border-t border-ink/15">
                  Cần hỗ trợ thêm? Liên hệ{' '}
                  <a
                    href="mailto:hupcorner.team@gmail.com"
                    className="text-red hover:underline font-medium"
                  >
                    hupcorner.team@gmail.com
                  </a>
                  .
                </p>
              </div>
            </aside>
          </div>
        )}
      </div>
    </div>
  );
}
