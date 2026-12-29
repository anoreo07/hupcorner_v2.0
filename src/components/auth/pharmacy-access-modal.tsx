'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';
import { useSession } from 'next-auth/react';
import { GraduationCap, ShieldCheck, Clock, X, ArrowRight } from 'lucide-react';

interface PharmacyAccessModalProps {
  open: boolean;
  onClose: () => void;
}

export function PharmacyAccessModal({ open, onClose }: PharmacyAccessModalProps) {
  const router = useRouter();
  const { status } = useSession();
  const [mounted, setMounted] = useState(false);
  const [verificationStatus, setVerificationStatus] = useState<'NONE' | 'PENDING' | 'REJECTED' | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!open) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, onClose]);

  useEffect(() => {
    if (!open || status !== 'authenticated') {
      setVerificationStatus(null);
      return;
    }

    let cancelled = false;
    fetch('/api/auth/student-verification', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled || !data) return;
        const st = data.verification?.status;
        if (st === 'PENDING' || st === 'REJECTED') {
          setVerificationStatus(st);
        } else {
          setVerificationStatus('NONE');
        }
      })
      .catch(() => {
        if (!cancelled) setVerificationStatus(null);
      });

    return () => {
      cancelled = true;
    };
  }, [open, status]);

  if (!open || !mounted) return null;

  const handleVerifyClick = () => {
    onClose();
    if (status === 'authenticated') {
      router.push('/verify-pharmacy');
    } else {
      router.push('/login?callbackUrl=/verify-pharmacy');
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-ink/60 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pharmacy-access-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md border-2 border-ink bg-paper shadow-[6px_6px_0px_0px_#111] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top bar */}
        <div className="flex items-center justify-between gap-3 px-5 py-3.5 border-b-2 border-ink bg-paper-light">
          <div className="flex items-center gap-2 min-w-0">
            <GraduationCap size={16} className="text-red shrink-0" />
            <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-red font-semibold truncate">
              Dành riêng cho Sinh viên Dược
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng thông báo"
            className="w-8 h-8 flex items-center justify-center border border-ink/30 text-ink-lighter hover:border-ink hover:text-ink transition-colors shrink-0"
          >
            <X size={16} />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 sm:p-6 space-y-4">
          <h2
            id="pharmacy-access-modal-title"
            className="font-serif text-xl sm:text-2xl font-bold text-ink leading-snug"
          >
            Bạn cần xác minh Sinh viên Dược để xem Bài giảng
          </h2>

          <p className="font-sans text-body-sm text-ink-light leading-relaxed">
            Khu vực <strong className="text-ink">Bài giảng</strong> hiện chỉ mở cho sinh viên Trường Đại học Dược Hà Nội đã được xác minh tài khoản. Hãy gửi thông tin và ảnh thẻ sinh viên để Admin xét duyệt mở quyền truy cập.
          </p>

          {verificationStatus === 'PENDING' && (
            <div className="border border-ink bg-paper-light p-3.5 flex items-start gap-2.5">
              <Clock size={16} className="text-red shrink-0 mt-0.5" />
              <p className="font-sans text-caption text-ink leading-relaxed">
                Bạn đã gửi hồ sơ xác minh và đang chờ Admin xét duyệt. Kết quả sẽ được gửi qua biểu tượng chuông thông báo trên thanh đầu trang.
              </p>
            </div>
          )}

          {verificationStatus === 'REJECTED' && (
            <div className="border border-red bg-red/5 p-3.5 flex items-start gap-2.5">
              <ShieldCheck size={16} className="text-red shrink-0 mt-0.5" />
              <p className="font-sans text-caption text-ink leading-relaxed">
                Hồ sơ xác minh trước đó chưa được duyệt. Bạn có thể kiểm tra lại ảnh thẻ sinh viên và gửi yêu cầu mới.
              </p>
            </div>
          )}

          {status !== 'authenticated' && (
            <div className="border border-ink/25 bg-paper-light px-3.5 py-2.5">
              <p className="font-sans text-caption text-ink-lighter leading-relaxed">
                Nếu bạn chưa đăng nhập, hệ thống sẽ chuyển tới trang đăng nhập trước khi mở biểu mẫu xác minh.
              </p>
            </div>
          )}
        </div>

        {/* Footer actions: 2 buttons */}
        <div className="px-5 sm:px-6 pb-5 sm:pb-6 pt-1 flex flex-col-reverse sm:flex-row gap-3">
          <button
            type="button"
            onClick={onClose}
            className="btn-outline flex-1 min-h-[44px]"
          >
            Đóng
          </button>
          <button
            type="button"
            onClick={handleVerifyClick}
            className="btn-primary flex-1 min-h-[44px]"
          >
            <GraduationCap size={16} />
            <span>Xác minh sinh viên Dược</span>
            <ArrowRight size={15} className="hidden sm:inline" />
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
