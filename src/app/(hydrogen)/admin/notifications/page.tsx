'use client';

import { useEffect, useState, useCallback, useMemo } from 'react';
import { useSession } from 'next-auth/react';
import { toast } from 'react-hot-toast';
import { Notification } from '@/types/database';
import { AdminShell } from '@/components/admin/admin-shell';
import { isAdminRole } from '@/lib/auth-helpers';
import {
  Plus,
  Trash2,
  Megaphone,
  Eye,
  EyeOff,
  RefreshCw,
  Loader2,
} from 'lucide-react';
import dayjs from 'dayjs';

export default function AdminNotificationsPage() {
  const { data: session, status } = useSession();
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(true);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [published, setPublished] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const loadNotifications = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/admin/notifications', { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        setNotifications(Array.isArray(data) ? data : []);
      }
    } catch {
      toast.error('Không thể tải danh sách thông báo');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (status === 'authenticated' && isAdminRole((session?.user as any)?.role)) {
      loadNotifications();
    }
  }, [status, session, loadNotifications]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setSubmitting(true);
    try {
      const res = await fetch('/api/admin/notifications', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: title.trim(),
          description: description.trim() || null,
          published,
        }),
      });
      if (!res.ok) throw new Error('Failed');
      toast.success('Đã tạo thông báo');
      setTitle('');
      setDescription('');
      setPublished(true);
      loadNotifications();
    } catch {
      toast.error('Tạo thông báo thất bại');
    } finally {
      setSubmitting(false);
    }
  };

  const handleTogglePublished = async (item: Notification) => {
    setTogglingId(item.id);
    try {
      const res = await fetch(`/api/admin/notifications/${item.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ published: !item.published }),
      });
      if (!res.ok) throw new Error();
      toast.success(!item.published ? 'Đã bật hiển thị thông báo' : 'Đã ẩn thông báo');
      loadNotifications();
    } catch {
      toast.error('Không thể cập nhật trạng thái');
    } finally {
      setTogglingId(null);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Xoá thông báo này?')) return;
    try {
      const res = await fetch(`/api/admin/notifications/${id}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Failed');
      toast.success('Đã xoá thông báo');
      loadNotifications();
    } catch {
      toast.error('Xoá thất bại');
    }
  };

  const stats = useMemo(
    () => ({
      total: notifications.length,
      published: notifications.filter((n) => n.published).length,
      hidden: notifications.filter((n) => !n.published).length,
    }),
    [notifications]
  );

  return (
    <AdminShell
      eyebrow="TRUYỀN THÔNG HỆ THỐNG"
      title="Quản lý thông báo"
      description="Soạn thảo, bật/tắt trạng thái công khai và quản lý các thông báo gửi tới cộng đồng HUP Corner."
      actions={
        <button
          type="button"
          onClick={loadNotifications}
          disabled={loading}
          className="btn-outline px-4 py-2.5 text-xs"
        >
          <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> Làm mới
        </button>
      }
    >
      {/* Summary KPI bar */}
      <div className="grid grid-cols-3 gap-4 mb-8">
        <div className="border-2 border-ink bg-paper p-5">
          <p className="font-mono text-meta uppercase tracking-[0.14em] text-ink-lighter">Tổng thông báo</p>
          <p className="font-serif text-heading-2 font-bold text-ink mt-1">{stats.total}</p>
        </div>
        <div className="border-2 border-ink bg-paper p-5">
          <p className="font-mono text-meta uppercase tracking-[0.14em] text-ink-lighter">Đang hiển thị</p>
          <p className="font-serif text-heading-2 font-bold text-green-700 mt-1">{stats.published}</p>
        </div>
        <div className="border-2 border-ink bg-paper p-5">
          <p className="font-mono text-meta uppercase tracking-[0.14em] text-ink-lighter">Đang ẩn</p>
          <p className="font-serif text-heading-2 font-bold text-ink-lighter mt-1">{stats.hidden}</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left: Composer */}
        <section className="lg:col-span-5 lg:sticky lg:top-20 space-y-6">
          <div className="border-2 border-ink bg-paper shadow-[6px_6px_0px_0px_#111]">
            <div className="px-6 py-4 border-b border-ink bg-paper-light">
              <p className="label-red">SOẠN THÔNG BÁO MỚI</p>
              <h2 className="font-serif text-heading-4 font-bold text-ink mt-0.5">
                Tạo bản tin thông báo
              </h2>
            </div>

            <form onSubmit={handleCreate} className="p-6 space-y-5">
              <div className="space-y-1.5">
                <label className="label-mono block">Tiêu đề *</label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="input-field"
                  placeholder="VD: Cập nhật đề thi học kỳ 2 năm 2025-2026"
                  required
                />
              </div>

              <div className="space-y-1.5">
                <label className="label-mono block">Nội dung mô tả</label>
                <textarea
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="input-field min-h-[110px] resize-y"
                  placeholder="Chi tiết thông báo (không bắt buộc)..."
                />
              </div>

              <label className="flex items-center gap-3 pt-1">
                <input
                  type="checkbox"
                  checked={published}
                  onChange={(e) => setPublished(e.target.checked)}
                  className="w-4 h-4 border border-ink accent-ink"
                />
                <span className="font-mono text-meta uppercase tracking-[0.12em] text-ink">
                  Công khai ngay sau khi tạo
                </span>
              </label>

              <button
                type="submit"
                disabled={submitting || !title.trim()}
                className="btn-primary w-full disabled:opacity-50"
              >
                {submitting ? <Loader2 size={15} className="animate-spin" /> : <Plus size={16} strokeWidth={1.75} />}
                {submitting ? 'Đang tạo...' : 'Tạo thông báo'}
              </button>
            </form>
          </div>

          {/* Live Preview */}
          {(title.trim() || description.trim()) && (
            <div className="border border-dashed border-ink/40 bg-paper-light p-5">
              <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-ink-lighter mb-2">
                XEM TRƯỚC HIỂN THỊ
              </p>
              <div className="border border-ink bg-paper p-4">
                <div className="flex items-center gap-2 mb-1">
                  <Megaphone size={14} className="text-red shrink-0" />
                  <p className="font-serif font-bold text-ink">{title || 'Tiêu đề thông báo'}</p>
                </div>
                {description && <p className="text-body-sm text-ink-lighter mt-1">{description}</p>}
              </div>
            </div>
          )}
        </section>

        {/* Right: List */}
        <section className="lg:col-span-7">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-serif text-heading-3 font-bold text-ink">Danh sách thông báo</h2>
            <span className="font-mono text-meta uppercase tracking-[0.12em] text-ink-lighter">
              {notifications.length} bản ghi
            </span>
          </div>

          {loading ? (
            <div className="border-2 border-ink bg-paper py-20 flex flex-col items-center justify-center gap-3">
              <Loader2 size={28} className="animate-spin text-ink-lighter" />
              <p className="font-mono text-meta uppercase tracking-[0.15em] text-ink-lighter">
                Đang tải thông báo...
              </p>
            </div>
          ) : notifications.length > 0 ? (
            <div className="space-y-4">
              {notifications.map((n) => (
                <div
                  key={n.id}
                  className={`border-2 bg-paper p-5 transition-colors ${
                    n.published ? 'border-ink' : 'border-ink/25 bg-paper-light/60'
                  }`}
                >
                  <div className="flex items-start justify-between gap-4">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2.5 mb-2">
                        <Megaphone
                          size={15}
                          strokeWidth={1.6}
                          className={n.published ? 'text-red shrink-0' : 'text-ink-lighter shrink-0'}
                        />
                        <h3 className="font-serif text-heading-4 font-bold text-ink">{n.title}</h3>
                        <span
                          className={`px-2 py-0.5 border font-mono text-[10px] uppercase tracking-[0.12em] ${
                            n.published
                              ? 'border-green-700/40 bg-green-100 text-green-900'
                              : 'border-ink/25 bg-paper-light text-ink-lighter'
                          }`}
                        >
                          {n.published ? 'HIỂN THỊ' : 'ĐANG ẨN'}
                        </span>
                      </div>
                      {n.description && (
                        <p className="font-sans text-body-sm text-ink-lighter whitespace-pre-wrap">
                          {n.description}
                        </p>
                      )}
                      <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-ink-lighter mt-3">
                        Tạo ngày {dayjs(n.created_at).format('DD/MM/YYYY HH:mm')}
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleTogglePublished(n)}
                        disabled={togglingId === n.id}
                        title={n.published ? 'Ẩn thông báo' : 'Bật hiển thị'}
                        aria-label={n.published ? 'Ẩn thông báo' : 'Bật hiển thị'}
                        className="p-2 border border-ink/25 text-ink-lighter hover:border-ink hover:text-ink hover:bg-paper-light transition-colors disabled:opacity-40"
                      >
                        {togglingId === n.id ? (
                          <Loader2 size={15} className="animate-spin" />
                        ) : n.published ? (
                          <EyeOff size={15} />
                        ) : (
                          <Eye size={15} />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(n.id)}
                        title="Xoá thông báo"
                        aria-label="Xoá thông báo"
                        className="p-2 border border-ink/25 text-ink-lighter hover:border-red hover:text-red hover:bg-red/5 transition-colors"
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="border-2 border-dashed border-ink/25 bg-paper p-14 text-center">
              <Megaphone size={34} className="mx-auto text-ink-lighter/35 mb-3" />
              <p className="font-serif text-heading-4 font-bold text-ink">Chưa có thông báo nào</p>
              <p className="font-sans text-body-sm text-ink-lighter mt-1">
                Tạo thông báo đầu tiên bằng biểu mẫu ở cột bên trái.
              </p>
            </div>
          )}
        </section>
      </div>
    </AdminShell>
  );
}
