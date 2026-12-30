'use client';

import { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import { useSession } from 'next-auth/react';
import { AdminShell } from '@/components/admin/admin-shell';
import { isAdminRole } from '@/lib/auth-helpers';
import type { DocumentWithMajor } from '@/types/database';
import {
  FileCheck2,
  Video,
  UserCheck,
  BookUp,
  ClipboardList,
  Megaphone,
  MessageSquareText,
  ArrowRight,
  RefreshCw,
  Clock,
  CheckCircle2,
  FileText,
} from 'lucide-react';
import dayjs from 'dayjs';

interface OverviewStats {
  totalDocs: number;
  pendingDocs: number;
  approvedDocs: number;
  pendingVideos: number;
  pendingVerifications: number;
  publishedNotifications: number;
  recentPending: DocumentWithMajor[];
}

export default function AdminPortalPage() {
  const { data: session, status } = useSession();
  const [stats, setStats] = useState<OverviewStats>({
    totalDocs: 0,
    pendingDocs: 0,
    approvedDocs: 0,
    pendingVideos: 0,
    pendingVerifications: 0,
    publishedNotifications: 0,
    recentPending: [],
  });
  const [loading, setLoading] = useState(true);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    try {
      const [docsRes, videosRes, verRes, notifRes] = await Promise.all([
        fetch('/api/admin/documents/all', { cache: 'no-store' }),
        fetch('/api/admin/video-lectures', { cache: 'no-store' }),
        fetch('/api/admin/verifications', { cache: 'no-store' }),
        fetch('/api/admin/notifications', { cache: 'no-store' }),
      ]);

      const docs = docsRes.ok ? await docsRes.json() : [];
      const videos = videosRes.ok ? await videosRes.json() : [];
      const verifications = verRes.ok ? await verRes.json() : [];
      const notifications = notifRes.ok ? await notifRes.json() : [];

      const docList: DocumentWithMajor[] = Array.isArray(docs) ? docs : [];
      const pendingList = docList.filter((d) => d.status === 'PENDING');
      const approvedCount = docList.filter((d) => d.status === 'APPROVED').length;
      const pendingVideosCount = Array.isArray(videos)
        ? videos.filter((v: any) => v.status === 'PENDING').length
        : 0;
      const pendingVerCount = Array.isArray(verifications)
        ? verifications.filter((v: any) => v.status === 'PENDING').length
        : 0;
      const publishedNotifCount = Array.isArray(notifications)
        ? notifications.filter((n: any) => n.published).length
        : 0;

      setStats({
        totalDocs: docList.length,
        pendingDocs: pendingList.length,
        approvedDocs: approvedCount,
        pendingVideos: pendingVideosCount,
        pendingVerifications: pendingVerCount,
        publishedNotifications: publishedNotifCount,
        recentPending: pendingList.slice(0, 5),
      });
    } catch {
      // non-blocking
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (status === 'authenticated' && isAdminRole((session?.user as any)?.role)) {
      loadOverview();
    }
  }, [status, session, loadOverview]);

  const adminName = (session?.user as any)?.name || 'Admin';

  const modules = [
    {
      num: '01',
      title: 'Kiểm duyệt tài liệu',
      description: 'Xem trước, chỉnh sửa thông tin, phê duyệt hoặc từ chối tài liệu do sinh viên gửi lên.',
      href: '/admin/dashboard',
      label: 'Mô-đun chính',
      icon: FileCheck2,
      badge: stats.pendingDocs > 0 ? `${stats.pendingDocs} chờ duyệt` : undefined,
      urgent: stats.pendingDocs > 0,
    },
    {
      num: '02',
      title: 'Kiểm duyệt bài giảng',
      description: 'Xem trước, chỉnh sửa thông tin, phê duyệt hoặc từ chối bài giảng video do sinh viên gửi lên.',
      href: '/admin/video-lectures',
      label: 'Bài giảng trực tuyến',
      icon: Video,
      badge: stats.pendingVideos > 0 ? `${stats.pendingVideos} chờ duyệt` : undefined,
      urgent: stats.pendingVideos > 0,
    },
    {
      num: '03',
      title: 'Xác nhận sinh viên Dược',
      description: 'Kiểm tra thẻ sinh viên và cấp quyền truy cập bài giảng cho sinh viên HUP.',
      href: '/admin/verifications',
      label: 'Người dùng',
      icon: UserCheck,
      badge: stats.pendingVerifications > 0 ? `${stats.pendingVerifications} chờ duyệt` : undefined,
      urgent: stats.pendingVerifications > 0,
    },
    {
      num: '03',
      title: 'Tải lên tài liệu môn học',
      description: 'Đăng tải trực tiếp đề thi, slide bài giảng, giáo trình đã duyệt vào từng môn học.',
      href: '/admin/subjects/upload',
      label: 'Nội dung học thuật',
      icon: BookUp,
    },
    {
      num: '04',
      title: 'Tải lên đề cương ôn thi',
      description: 'Cập nhật đề cương ôn tập chính thức theo môn học cho mục Ôn thi.',
      href: '/admin/exam-prep/upload',
      label: 'Ôn thi',
      icon: ClipboardList,
    },
    {
      num: '05',
      title: 'Quản lý thông báo',
      description: 'Tạo, bật/tắt hiển thị và quản lý các thông báo quan trọng tới sinh viên.',
      href: '/admin/notifications',
      label: 'Truyền thông',
      icon: Megaphone,
      badge: stats.publishedNotifications > 0 ? `${stats.publishedNotifications} đang bật` : undefined,
    },
    {
      num: '06',
      title: 'Đánh giá & Phản hồi',
      description: 'Theo dõi ý kiến đóng góp từ cộng đồng và trả lời trực tiếp với tư cách Admin.',
      href: '/feedback',
      label: 'Cộng đồng',
      icon: MessageSquareText,
    },
  ];

  return (
    <AdminShell
      eyebrow="BẢNG ĐIỀU KHIỂN TỔNG QUAN"
      title={`Xin chào, ${adminName}`}
      description="Theo dõi nhanh tình trạng hệ thống và truy cập các mô-đun quản trị của HUP Corner."
      actions={
        <button
          type="button"
          onClick={loadOverview}
          disabled={loading}
          className="btn-outline px-4 py-2.5 text-xs"
        >
          <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> Làm mới số liệu
        </button>
      }
    >
      {/* Live KPI strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-10">
        <Link
          href="/admin/dashboard"
          className={`border-2 p-5 transition-colors block ${
            stats.pendingDocs > 0
              ? 'border-red bg-red/[0.04] hover:bg-red/[0.08]'
              : 'border-ink bg-paper hover:bg-paper-light'
          }`}
        >
          <div className="flex items-center justify-between mb-3">
            <span className="font-mono text-meta uppercase tracking-[0.14em] text-ink-lighter">
              Tài liệu chờ duyệt
            </span>
            <Clock size={15} className={stats.pendingDocs > 0 ? 'text-red' : 'text-ink-lighter'} />
          </div>
          <p className={`font-serif text-heading-1 font-bold leading-none ${stats.pendingDocs > 0 ? 'text-red' : 'text-ink'}`}>
            {loading ? '—' : stats.pendingDocs}
          </p>
          <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink-lighter mt-2">
            Trên tổng {stats.totalDocs} tài liệu
          </p>
        </Link>

        <Link
          href="/admin/dashboard"
          className="border-2 border-ink bg-paper p-5 hover:bg-paper-light transition-colors block"
        >
          <div className="flex items-center justify-between mb-3">
            <span className="font-mono text-meta uppercase tracking-[0.14em] text-ink-lighter">
              Tài liệu đã duyệt
            </span>
            <CheckCircle2 size={15} className="text-green-700" />
          </div>
          <p className="font-serif text-heading-1 font-bold text-ink leading-none">
            {loading ? '—' : stats.approvedDocs}
          </p>
          <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink-lighter mt-2">
            Đang công khai cho SV
          </p>
        </Link>

        <Link
          href="/admin/verifications"
          className={`border-2 p-5 transition-colors block ${
            stats.pendingVerifications > 0
              ? 'border-red bg-red/[0.04] hover:bg-red/[0.08]'
              : 'border-ink bg-paper hover:bg-paper-light'
          }`}
        >
          <div className="flex items-center justify-between mb-3">
            <span className="font-mono text-meta uppercase tracking-[0.14em] text-ink-lighter">
              Xác nhận SV Dược
            </span>
            <UserCheck size={15} className={stats.pendingVerifications > 0 ? 'text-red' : 'text-ink-lighter'} />
          </div>
          <p className={`font-serif text-heading-1 font-bold leading-none ${stats.pendingVerifications > 0 ? 'text-red' : 'text-ink'}`}>
            {loading ? '—' : stats.pendingVerifications}
          </p>
          <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink-lighter mt-2">
            Yêu cầu đang chờ xử lý
          </p>
        </Link>

        <Link
          href="/admin/notifications"
          className="border-2 border-ink bg-paper p-5 hover:bg-paper-light transition-colors block"
        >
          <div className="flex items-center justify-between mb-3">
            <span className="font-mono text-meta uppercase tracking-[0.14em] text-ink-lighter">
              Thông báo đang bật
            </span>
            <Megaphone size={15} className="text-ink-lighter" />
          </div>
          <p className="font-serif text-heading-1 font-bold text-ink leading-none">
            {loading ? '—' : stats.publishedNotifications}
          </p>
          <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink-lighter mt-2">
            Trạng thái công khai
          </p>
        </Link>
      </section>

      {/* Modules grid */}
      <section className="mb-12">
        <div className="flex items-center justify-between mb-5">
          <p className="label-red">CHỨC NĂNG QUẢN TRỊ</p>
          <span className="font-mono text-meta uppercase tracking-[0.14em] text-ink-lighter">
            6 MÔ-ĐUN
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {modules.map((mod) => {
            const Icon = mod.icon;
            return (
              <Link
                key={mod.href}
                href={mod.href}
                className="card p-6 flex flex-col justify-between group hover:shadow-[6px_6px_0px_0px_#111] hover:-translate-x-[2px] hover:-translate-y-[2px] transition-all"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-4">
                    <div className="flex items-center gap-2.5">
                      <span className="font-mono text-meta text-red font-semibold">{mod.num}</span>
                      <span className="w-4 h-px bg-ink/30" />
                      <span className="label-mono">{mod.label}</span>
                    </div>
                    <div className="w-9 h-9 border border-ink/25 bg-paper-light flex items-center justify-center group-hover:bg-ink group-hover:text-paper transition-colors">
                      <Icon size={16} strokeWidth={1.6} />
                    </div>
                  </div>

                  <h2 className="font-serif text-heading-4 font-bold text-ink mb-2 group-hover:text-red transition-colors">
                    {mod.title}
                  </h2>
                  <p className="font-sans text-body-sm text-ink-lighter leading-relaxed">
                    {mod.description}
                  </p>
                </div>

                <div className="mt-6 pt-4 border-t border-ink/15 flex items-center justify-between gap-2">
                  {mod.badge ? (
                    <span
                      className={`font-mono text-[10px] uppercase tracking-[0.12em] px-2.5 py-1 border ${
                        mod.urgent
                          ? 'border-red bg-red text-paper'
                          : 'border-ink/30 bg-paper-light text-ink'
                      }`}
                    >
                      {mod.badge}
                    </span>
                  ) : (
                    <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink-lighter">
                      Sẵn sàng
                    </span>
                  )}
                  <span className="inline-flex items-center gap-1.5 font-mono text-meta uppercase tracking-[0.14em] text-ink group-hover:text-red transition-colors">
                    Mở <ArrowRight size={13} />
                  </span>
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      {/* Pending queue preview */}
      {stats.recentPending.length > 0 && (
        <section className="border-2 border-ink bg-paper">
          <div className="px-6 py-4 border-b border-ink bg-paper-light flex items-center justify-between gap-4">
            <div className="flex items-center gap-2.5">
              <span className="w-2 h-2 rounded-full bg-red inline-block" />
              <h2 className="font-serif text-heading-4 font-bold text-ink">
                Tài liệu chờ duyệt gần nhất
              </h2>
            </div>
            <Link
              href="/admin/dashboard"
              className="inline-flex items-center gap-1.5 font-mono text-meta uppercase tracking-[0.14em] text-red hover:underline"
            >
              Xử lý tất cả ({stats.pendingDocs}) <ArrowRight size={13} />
            </Link>
          </div>
          <div className="divide-y divide-ink/15">
            {stats.recentPending.map((doc) => (
              <Link
                key={doc.id}
                href={`/documents/${doc.id}`}
                className="flex items-center justify-between gap-4 px-6 py-4 hover:bg-paper-light transition-colors group"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className="w-9 h-9 border border-ink/25 flex items-center justify-center shrink-0">
                    <FileText size={16} className="text-ink-lighter" />
                  </div>
                  <div className="min-w-0">
                    <p className="font-serif font-bold text-body-sm text-ink truncate group-hover:text-red transition-colors">
                      {doc.title}
                    </p>
                    <p className="font-mono text-[11px] text-ink-lighter truncate mt-0.5">
                      {doc.subject_name || 'Chưa gắn môn'} &bull; {doc.uploader_name || 'Ẩn danh'} &bull;{' '}
                      {dayjs(doc.created_at).format('DD/MM/YYYY HH:mm')}
                    </p>
                  </div>
                </div>
                <span className="font-mono text-[10px] uppercase tracking-[0.12em] px-2.5 py-1 border border-red/40 bg-red/5 text-red shrink-0">
                  Chờ duyệt
                </span>
              </Link>
            ))}
          </div>
        </section>
      )}
    </AdminShell>
  );
}
