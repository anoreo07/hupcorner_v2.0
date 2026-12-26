'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import { useSession } from 'next-auth/react';
import { AdminShell } from '@/components/admin/admin-shell';
import { isAdminRole } from '@/lib/auth-helpers';
import {
  Check,
  X,
  Loader2,
  RefreshCw,
  Search,
  UserCheck,
  ZoomIn,
  Mail,
  IdCard,
  Calendar,
  ExternalLink,
} from 'lucide-react';
import toast from 'react-hot-toast';
import dayjs from 'dayjs';

function resolveStudentCardUrl(raw?: string | null): string | null {
  if (!raw) return null;
  if (raw.startsWith('tgfile:')) {
    // Format: tgfile:<fileId>|<messageId>:<ext> (or tgfile:<fileId>:<ext>)
    const payload = raw.slice('tgfile:'.length);
    const lastColon = payload.lastIndexOf(':');
    const fileRef = lastColon > 0 ? payload.slice(0, lastColon) : payload;
    const ext = lastColon > 0 ? payload.slice(lastColon + 1) : 'jpg';
    const fileId = fileRef.split('|')[0];
    return `/api/admin/verifications/card?tgFile=${encodeURIComponent(fileId)}&ext=${encodeURIComponent(ext)}`;
  }
  if (raw.startsWith('storage:')) {
    const path = raw.slice('storage:'.length);
    return `/api/admin/verifications/card?path=${encodeURIComponent(path)}`;
  }
  return raw;
}

interface Verification {
  id: string;
  user_id: string;
  full_name: string;
  student_id: string;
  id_card_image: string | null;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  created_at: string;
  users?: {
    id: string;
    name: string;
    email: string;
    username: string;
    role: string;
  } | null;
}

export default function AdminVerificationsPage() {
  const { data: session, status: sessionStatus } = useSession();
  const [verifications, setVerifications] = useState<Verification[]>([]);
  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState<string | null>(null);
  const [filter, setFilter] = useState<'PENDING' | 'APPROVED' | 'REJECTED' | 'ALL'>('PENDING');
  const [searchTerm, setSearchTerm] = useState('');
  const [previewCard, setPreviewCard] = useState<{ url: string; name: string; studentId: string } | null>(null);

  const loadVerifications = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/admin/verifications', { cache: 'no-store' });
      if (!res.ok) throw new Error();
      const data = await res.json();
      setVerifications(Array.isArray(data) ? data : []);
    } catch {
      toast.error('Không thể tải danh sách xác nhận');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (sessionStatus === 'authenticated' && isAdminRole((session?.user as any)?.role)) {
      loadVerifications();
    }
  }, [sessionStatus, session, loadVerifications]);

  const handleAction = async (id: string, nextStatus: 'APPROVED' | 'REJECTED') => {
    setProcessing(id);
    try {
      const res = await fetch(`/api/admin/verifications/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: nextStatus }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Thao tác thất bại');

      toast.success(nextStatus === 'APPROVED' ? 'Đã xác nhận sinh viên Dược' : 'Đã từ chối yêu cầu');
      loadVerifications();
    } catch (err: any) {
      toast.error(err?.message || 'Thao tác thất bại');
    } finally {
      setProcessing(null);
    }
  };

  const counts = useMemo(
    () => ({
      pending: verifications.filter((v) => v.status === 'PENDING').length,
      approved: verifications.filter((v) => v.status === 'APPROVED').length,
      rejected: verifications.filter((v) => v.status === 'REJECTED').length,
      all: verifications.length,
    }),
    [verifications]
  );

  const filteredList = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return verifications.filter((v) => {
      if (filter !== 'ALL' && v.status !== filter) return false;
      if (!q) return true;
      return (
        v.full_name?.toLowerCase().includes(q) ||
        v.student_id?.toLowerCase().includes(q) ||
        v.users?.name?.toLowerCase().includes(q) ||
        v.users?.email?.toLowerCase().includes(q) ||
        v.users?.username?.toLowerCase().includes(q)
      );
    });
  }, [verifications, filter, searchTerm]);

  return (
    <AdminShell
      eyebrow="XÁC THỰC NGƯỜI DÙNG"
      title="Xác nhận sinh viên Dược"
      description="Kiểm tra mã sinh viên, ảnh thẻ sinh viên và phê duyệt quyền truy cập kho bài giảng cho sinh viên HUP."
      actions={
        <button
          type="button"
          onClick={loadVerifications}
          disabled={loading}
          className="btn-outline px-4 py-2.5 text-xs"
        >
          <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> Làm mới
        </button>
      }
    >
      {/* KPI Filter strip */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
        {[
          { label: 'Chờ duyệt', value: counts.pending, key: 'PENDING' as const, accent: true },
          { label: 'Đã duyệt', value: counts.approved, key: 'APPROVED' as const, accent: false },
          { label: 'Đã từ chối', value: counts.rejected, key: 'REJECTED' as const, accent: false },
          { label: 'Tổng yêu cầu', value: counts.all, key: 'ALL' as const, accent: false },
        ].map((item) => {
          const active = filter === item.key;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => setFilter(item.key)}
              className={`p-5 text-left border-2 transition-all ${
                active
                  ? 'bg-ink text-paper border-ink shadow-[5px_5px_0px_0px_#D43B2C]'
                  : 'bg-paper text-ink border-ink/25 hover:border-ink hover:bg-paper-light'
              }`}
            >
              <div className="flex items-center justify-between">
                <span
                  className={`font-mono text-meta uppercase tracking-[0.14em] ${
                    active ? 'text-paper/70' : 'text-ink-lighter'
                  }`}
                >
                  {item.label}
                </span>
                {item.accent && item.value > 0 && (
                  <span className="w-2 h-2 rounded-full bg-red inline-block" />
                )}
              </div>
              <p
                className={`font-serif text-heading-1 font-bold leading-none mt-2 ${
                  active ? 'text-paper' : item.accent && item.value > 0 ? 'text-red' : 'text-ink'
                }`}
              >
                {item.value}
              </p>
            </button>
          );
        })}
      </div>

      {/* Search bar */}
      <div className="border-2 border-ink bg-paper p-4 mb-6 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
        <div className="relative flex-1">
          <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-lighter pointer-events-none" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Tìm theo họ tên, MSSV, email hoặc username..."
            className="w-full border border-ink/30 bg-paper-light/60 pl-10 pr-4 py-2.5 text-body-sm text-ink placeholder:text-ink-muted focus:border-ink focus:bg-paper focus:outline-none transition-colors"
          />
        </div>
        <span className="font-mono text-meta uppercase tracking-[0.12em] text-ink-lighter px-2 self-end sm:self-center">
          {filteredList.length} yêu cầu
        </span>
      </div>

      {/* Verification cards */}
      {loading ? (
        <div className="border-2 border-ink bg-paper py-20 flex flex-col items-center justify-center gap-3">
          <Loader2 size={28} className="animate-spin text-ink-lighter" />
          <p className="font-mono text-meta uppercase tracking-[0.15em] text-ink-lighter">
            Đang tải yêu cầu xác nhận...
          </p>
        </div>
      ) : filteredList.length === 0 ? (
        <div className="border-2 border-dashed border-ink/25 bg-paper py-16 px-6 text-center">
          <UserCheck size={36} className="mx-auto text-ink-lighter/40 mb-3" />
          <p className="font-serif text-heading-4 font-bold text-ink">Không có yêu cầu nào</p>
          <p className="font-sans text-body-sm text-ink-lighter mt-1">
            Chưa có yêu cầu xác nhận sinh viên phù hợp với bộ lọc hiện tại.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredList.map((v) => {
            const displayName = v.full_name || v.users?.name || 'Người dùng';
            const isPending = v.status === 'PENDING';
            const isBusy = processing === v.id;

            return (
              <div
                key={v.id}
                className={`border-2 bg-paper p-6 transition-colors ${
                  isPending ? 'border-ink shadow-[5px_5px_0px_0px_#111]' : 'border-ink/30'
                }`}
              >
                <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-6">
                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-3 mb-4">
                      <h3 className="font-serif text-heading-4 font-bold text-ink">{displayName}</h3>
                      <span
                        className={`px-2.5 py-0.5 border font-mono text-[10px] uppercase tracking-[0.12em] font-semibold ${
                          v.status === 'APPROVED'
                            ? 'border-green-700/40 bg-green-100 text-green-900'
                            : v.status === 'REJECTED'
                            ? 'border-red/40 bg-red/10 text-red'
                            : 'border-ink bg-yellow-200 text-ink'
                        }`}
                      >
                        {v.status === 'APPROVED' ? 'ĐÃ DUYỆT' : v.status === 'REJECTED' ? 'ĐÃ TỪ CHỐI' : 'CHỜ DUYỆT'}
                      </span>
                      {v.users?.username && (
                        <span className="font-mono text-meta text-ink-lighter">@{v.users.username}</span>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 p-4 border border-ink/15 bg-paper-light">
                      <div>
                        <span className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.14em] text-ink-lighter">
                          <IdCard size={12} /> Mã sinh viên
                        </span>
                        <p className="font-mono font-semibold text-body-sm text-ink mt-1">
                          {v.student_id || '—'}
                        </p>
                      </div>
                      <div>
                        <span className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.14em] text-ink-lighter">
                          <Mail size={12} /> Email
                        </span>
                        <p className="font-sans text-body-sm text-ink truncate mt-1">
                          {v.users?.email || '—'}
                        </p>
                      </div>
                      <div>
                        <span className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.14em] text-ink-lighter">
                          <Calendar size={12} /> Ngày gửi
                        </span>
                        <p className="font-mono text-body-sm text-ink mt-1">
                          {dayjs(v.created_at).format('DD/MM/YYYY HH:mm')}
                        </p>
                      </div>
                    </div>

                    {(() => {
                      const cardSrc = resolveStudentCardUrl(v.id_card_image);
                      if (!cardSrc) return null;
                      return (
                        <div className="mt-4">
                          <div className="flex items-center justify-between gap-2 mb-2">
                            <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-lighter">
                              Ảnh thẻ sinh viên đầy đủ (nhấn để phóng to toàn màn hình)
                            </p>
                            <button
                              type="button"
                              onClick={() =>
                                setPreviewCard({
                                  url: cardSrc,
                                  name: displayName,
                                  studentId: v.student_id || '—',
                                })
                              }
                              className="inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-[0.12em] text-red hover:underline"
                            >
                              <ZoomIn size={12} /> Phóng to
                            </button>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              setPreviewCard({
                                url: cardSrc,
                                name: displayName,
                                studentId: v.student_id || '—',
                              })
                            }
                            className="relative group border-2 border-ink bg-paper-light w-full max-w-lg overflow-hidden block"
                          >
                            <img
                              src={cardSrc}
                              alt={`Thẻ sinh viên của ${displayName}`}
                              className="w-full max-h-[340px] object-contain bg-paper-light"
                            />
                            <span className="absolute bottom-2 right-2 bg-ink/85 text-paper px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.12em] inline-flex items-center gap-1 opacity-90 group-hover:bg-red transition-colors">
                              <ZoomIn size={12} /> Xem đầy đủ
                            </span>
                          </button>
                        </div>
                      );
                    })()}
                  </div>

                  {isPending && (
                    <div className="flex sm:flex-row lg:flex-col gap-2.5 shrink-0 lg:w-40">
                      <button
                        type="button"
                        onClick={() => handleAction(v.id, 'APPROVED')}
                        disabled={isBusy}
                        className="flex-1 bg-ink text-paper border-2 border-ink px-4 py-2.5 font-mono text-meta uppercase tracking-[0.12em] font-semibold flex items-center justify-center gap-2 hover:bg-green-700 hover:border-green-700 transition-colors disabled:opacity-50"
                      >
                        {isBusy ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}
                        Phê duyệt
                      </button>
                      <button
                        type="button"
                        onClick={() => handleAction(v.id, 'REJECTED')}
                        disabled={isBusy}
                        className="flex-1 bg-paper text-red border-2 border-red px-4 py-2.5 font-mono text-meta uppercase tracking-[0.12em] font-semibold flex items-center justify-center gap-2 hover:bg-red hover:text-paper transition-colors disabled:opacity-50"
                      >
                        <X size={14} /> Từ chối
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Student ID Card Full-size Lightbox */}
      {previewCard && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-ink/70 p-4"
          onClick={() => setPreviewCard(null)}
          role="dialog"
          aria-modal="true"
          aria-label="Xem ảnh thẻ sinh viên"
        >
          <div
            className="w-full max-w-4xl border-2 border-ink bg-paper shadow-[8px_8px_0px_0px_#111]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-ink bg-paper-light flex items-center justify-between gap-4">
              <div>
                <p className="label-red">ẢNH THẺ SINH VIÊN ĐẦY ĐỦ</p>
                <p className="font-serif font-bold text-ink mt-0.5">
                  {previewCard.name} &bull; MSSV: {previewCard.studentId}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <a
                  href={previewCard.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-ink bg-paper font-mono text-[10px] uppercase tracking-[0.12em] text-ink hover:bg-ink hover:text-paper transition-colors"
                >
                  <ExternalLink size={12} /> Mở tab mới
                </a>
                <button
                  type="button"
                  onClick={() => setPreviewCard(null)}
                  className="w-8 h-8 border border-ink flex items-center justify-center text-ink hover:bg-ink hover:text-paper transition-colors"
                  aria-label="Đóng"
                >
                  <X size={16} />
                </button>
              </div>
            </div>
            <div className="p-4 md:p-6 bg-paper-light flex items-center justify-center max-h-[82vh] overflow-auto">
              <img
                src={previewCard.url}
                alt={`Thẻ sinh viên ${previewCard.name}`}
                className="max-w-full max-h-[75vh] object-contain border border-ink bg-paper"
              />
            </div>
          </div>
        </div>
      )}
    </AdminShell>
  );
}
