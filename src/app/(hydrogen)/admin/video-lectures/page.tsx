'use client';

import { useEffect, useState, useCallback, useMemo } from 'react';
import { useSession } from 'next-auth/react';
import { toast } from 'react-hot-toast';
import { AdminShell } from '@/components/admin/admin-shell';
import { isAdminRole } from '@/lib/auth-helpers';
import { getMajors } from '@/lib/supabase';
import type { Major, VideoLecture, DocumentStatus } from '@/types/database';
import {
  Video,
  Check,
  X,
  Pencil,
  Trash2,
  RefreshCw,
  Search,
  ExternalLink,
  Play,
  Loader2,
  Save,
  CheckCircle2,
  Clock,
  XCircle,
  User,
  BookOpen,
  GraduationCap,
} from 'lucide-react';
import dayjs from 'dayjs';

interface AdminVideoLecture extends VideoLecture {
  majors?: { id: string; name: string; code: string } | null;
}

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

export default function AdminVideoLecturesPage() {
  const { data: session, status } = useSession();
  const [lectures, setLectures] = useState<AdminVideoLecture[]>([]);
  const [majors, setMajors] = useState<Major[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<'PENDING' | 'APPROVED' | 'REJECTED' | 'ALL'>('PENDING');
  const [searchTerm, setSearchTerm] = useState('');
  const [actionId, setActionId] = useState<string | null>(null);

  // Preview modal
  const [previewVideo, setPreviewVideo] = useState<AdminVideoLecture | null>(null);

  // Edit modal
  const [editing, setEditing] = useState<AdminVideoLecture | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editUrl, setEditUrl] = useState('');
  const [editSubjectName, setEditSubjectName] = useState('');
  const [editLecturerName, setEditLecturerName] = useState('');
  const [editMajorId, setEditMajorId] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  const loadData = useCallback(async (silent = false) => {
    try {
      if (!silent) setLoading(true);
      const [lecRes, majorList] = await Promise.all([
        fetch('/api/admin/video-lectures', { cache: 'no-store' }),
        getMajors().catch(() => [] as Major[]),
      ]);
      if (!lecRes.ok) throw new Error('Không thể tải danh sách bài giảng');
      const data = await lecRes.json();
      setLectures(Array.isArray(data) ? data : []);
      setMajors(majorList);
    } catch (err: any) {
      if (!silent) toast.error(err?.message || 'Không thể tải danh sách bài giảng');
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (status === 'authenticated' && isAdminRole((session?.user as any)?.role)) {
      loadData();
    }
  }, [status, session, loadData]);

  const counts = useMemo(() => {
    let pending = 0;
    let approved = 0;
    let rejected = 0;
    for (const item of lectures) {
      const st = item.status || 'APPROVED';
      if (st === 'PENDING') pending++;
      else if (st === 'APPROVED') approved++;
      else if (st === 'REJECTED') rejected++;
    }
    return { pending, approved, rejected, all: lectures.length };
  }, [lectures]);

  const filtered = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return lectures.filter((item) => {
      const st = item.status || 'APPROVED';
      if (filter !== 'ALL' && st !== filter) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        (item.subject_name || '').toLowerCase().includes(q) ||
        (item.lecturer_name || '').toLowerCase().includes(q) ||
        (item.uploader_name || '').toLowerCase().includes(q) ||
        (item.majors?.name || '').toLowerCase().includes(q)
      );
    });
  }, [lectures, filter, searchTerm]);

  const openEditModal = (item: AdminVideoLecture) => {
    setEditing(item);
    setEditTitle(item.title || '');
    setEditUrl(item.youtube_url || '');
    setEditSubjectName(item.subject_name || '');
    setEditLecturerName(item.lecturer_name || '');
    setEditMajorId(item.major_id || '');
    setEditDescription(item.description || '');
  };

  const handleModerate = async (id: string, nextStatus: DocumentStatus) => {
    setActionId(id);
    try {
      const res = await fetch(`/api/admin/video-lectures/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: nextStatus }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Thao tác thất bại');

      setLectures((prev) => prev.map((v) => (v.id === id ? data : v)));
      toast.success(
        nextStatus === 'APPROVED'
          ? 'Đã phê duyệt bài giảng'
          : nextStatus === 'REJECTED'
          ? 'Đã từ chối bài giảng'
          : 'Đã chuyển về chờ duyệt'
      );
    } catch (err: any) {
      toast.error(err?.message || 'Không thể cập nhật trạng thái');
    } finally {
      setActionId(null);
    }
  };

  const handleSaveEdit = async (andApprove: boolean) => {
    if (!editing) return;
    if (!editTitle.trim() || !editUrl.trim()) {
      toast.error('Tiêu đề và đường dẫn YouTube không được để trống');
      return;
    }
    setSavingEdit(true);
    try {
      const payload: Record<string, any> = {
        title: editTitle.trim(),
        youtube_url: editUrl.trim(),
        subject_name: editSubjectName.trim() || null,
        lecturer_name: editLecturerName.trim() || null,
        major_id: editMajorId || null,
        description: editDescription.trim() || null,
      };
      if (andApprove) {
        payload.status = 'APPROVED';
      }

      const res = await fetch(`/api/admin/video-lectures/${encodeURIComponent(editing.id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Cập nhật thất bại');

      setLectures((prev) => prev.map((v) => (v.id === editing.id ? data : v)));
      setEditing(null);
      toast.success(andApprove ? 'Đã lưu chỉnh sửa và phê duyệt bài giảng' : 'Đã cập nhật thông tin bài giảng');
    } catch (err: any) {
      toast.error(err?.message || 'Không thể cập nhật bài giảng');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDelete = async (item: AdminVideoLecture) => {
    if (!window.confirm(`Bạn có chắc chắn muốn xoá bài giảng "${item.title}"?`)) return;
    setActionId(item.id);
    try {
      const res = await fetch(`/api/admin/video-lectures/${encodeURIComponent(item.id)}`, {
        method: 'DELETE',
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || 'Xoá thất bại');
      }
      setLectures((prev) => prev.filter((v) => v.id !== item.id));
      toast.success('Đã xoá bài giảng');
    } catch (err: any) {
      toast.error(err?.message || 'Không thể xoá bài giảng');
    } finally {
      setActionId(null);
    }
  };

  const editYoutubeId = getYoutubeId(editUrl);

  return (
    <AdminShell
      eyebrow="KIỂM DUYỆT NỘI DUNG"
      title="Kiểm duyệt bài giảng"
      description="Xem trước, chỉnh sửa thông tin và phê duyệt bài giảng trực tuyến do sinh viên đóng góp trước khi hiển thị công khai."
      actions={
        <button
          type="button"
          onClick={() => loadData(false)}
          disabled={loading}
          className="btn-outline text-xs py-2 px-3.5 inline-flex items-center gap-2"
        >
          <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> Làm mới
        </button>
      }
    >
      {/* Filter tabs + Search */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
        <div className="flex flex-wrap gap-2">
          {[
            { key: 'PENDING' as const, label: 'Chờ duyệt', count: counts.pending },
            { key: 'APPROVED' as const, label: 'Đã duyệt', count: counts.approved },
            { key: 'REJECTED' as const, label: 'Bị từ chối', count: counts.rejected },
            { key: 'ALL' as const, label: 'Tất cả', count: counts.all },
          ].map((tab) => {
            const active = filter === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setFilter(tab.key)}
                className={`px-3.5 py-2 border-2 font-mono text-xs uppercase tracking-[0.1em] transition-colors inline-flex items-center gap-2 ${
                  active
                    ? 'border-ink bg-ink text-paper'
                    : 'border-ink/30 bg-paper text-ink hover:border-ink'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`px-1.5 py-0.5 text-[10px] font-bold ${
                    active
                      ? 'bg-paper text-ink'
                      : tab.key === 'PENDING' && tab.count > 0
                      ? 'bg-red text-paper'
                      : 'bg-ink/10 text-ink'
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="relative w-full md:w-72">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-lighter" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Tìm tiêu đề, môn, giảng viên..."
            className="input-field pl-9 py-2 text-body-sm"
          />
        </div>
      </div>

      {/* Content */}
      {loading ? (
        <div className="border-2 border-ink bg-paper p-16 flex flex-col items-center justify-center gap-3">
          <Loader2 size={28} className="animate-spin text-ink-lighter" />
          <p className="font-mono text-meta uppercase tracking-[0.14em] text-ink-lighter">
            Đang tải danh sách bài giảng...
          </p>
        </div>
      ) : filtered.length === 0 ? (
        <div className="border-2 border-ink bg-paper p-16 text-center">
          <Video size={36} className="mx-auto text-ink-lighter/40 mb-3" strokeWidth={1.5} />
          <p className="font-serif text-lg font-bold text-ink">
            {filter === 'PENDING'
              ? 'Không có bài giảng nào đang chờ duyệt'
              : 'Không tìm thấy bài giảng phù hợp'}
          </p>
          <p className="font-sans text-body-sm text-ink-lighter mt-1">
            Khi sinh viên gửi bài giảng mới, bài giảng sẽ xuất hiện tại đây để bạn kiểm duyệt.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((item) => {
            const st = item.status || 'APPROVED';
            const ytId = getYoutubeId(item.youtube_url);
            const isBusy = actionId === item.id;

            return (
              <div
                key={item.id}
                className="border-2 border-ink bg-paper shadow-[4px_4px_0px_0px_#111] p-4 sm:p-5 flex flex-col lg:flex-row gap-4"
              >
                {/* Thumbnail preview trigger */}
                <button
                  type="button"
                  onClick={() => setPreviewVideo(item)}
                  className="relative w-full lg:w-56 aspect-video border border-ink bg-ink overflow-hidden shrink-0 group text-left"
                  title="Xem trước bài giảng"
                >
                  {ytId ? (
                    <img
                      src={`https://img.youtube.com/vi/${ytId}/hqdefault.jpg`}
                      alt={item.title}
                      className="w-full h-full object-cover opacity-90 group-hover:opacity-100 group-hover:scale-105 transition-all"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-paper/60">
                      <Video size={32} />
                    </div>
                  )}
                  <span className="absolute inset-0 flex items-center justify-center bg-ink/35 group-hover:bg-ink/20 transition-colors">
                    <span className="w-11 h-11 border-2 border-paper bg-red text-paper flex items-center justify-center shadow-[3px_3px_0px_0px_#111]">
                      <Play size={18} className="fill-paper ml-0.5" />
                    </span>
                  </span>
                </button>

                {/* Metadata */}
                <div className="flex-1 min-w-0 space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    {st === 'PENDING' && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 border border-red bg-red/10 font-mono text-[10px] uppercase tracking-[0.12em] font-bold text-red">
                        <Clock size={11} /> Chờ duyệt
                      </span>
                    )}
                    {st === 'APPROVED' && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 border border-green-700 bg-green-100 font-mono text-[10px] uppercase tracking-[0.12em] font-bold text-green-800">
                        <CheckCircle2 size={11} /> Đã duyệt
                      </span>
                    )}
                    {st === 'REJECTED' && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 border border-ink/40 bg-ink/10 font-mono text-[10px] uppercase tracking-[0.12em] font-bold text-ink-lighter">
                        <XCircle size={11} /> Bị từ chối
                      </span>
                    )}
                    <span className="font-mono text-[11px] text-ink-lighter">
                      {dayjs(item.created_at).format('DD/MM/YYYY HH:mm')}
                    </span>
                  </div>

                  <h3 className="font-serif text-lg font-bold text-ink leading-snug">
                    {item.title}
                  </h3>

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-caption font-sans text-ink-light">
                    {item.subject_name && (
                      <span className="inline-flex items-center gap-1">
                        <BookOpen size={13} className="text-red shrink-0" />
                        {item.subject_name}
                      </span>
                    )}
                    {item.lecturer_name && (
                      <span className="inline-flex items-center gap-1">
                        <GraduationCap size={13} className="text-ink-lighter shrink-0" />
                        GV: {item.lecturer_name}
                      </span>
                    )}
                    {item.majors?.name && (
                      <span className="font-mono text-[11px] uppercase tracking-wider px-2 py-0.5 border border-ink/25 bg-paper-light">
                        {item.majors.name}
                      </span>
                    )}
                    {item.uploader_name && (
                      <span className="inline-flex items-center gap-1 text-ink-lighter">
                        <User size={12} /> Đăng bởi: <strong className="text-ink">{item.uploader_name}</strong>
                      </span>
                    )}
                  </div>

                  {item.description && (
                    <p className="font-sans text-body-sm text-ink-lighter line-clamp-2">
                      {item.description}
                    </p>
                  )}

                  <a
                    href={item.youtube_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-mono text-[11px] text-red hover:underline break-all"
                  >
                    <ExternalLink size={12} className="shrink-0" />
                    {item.youtube_url}
                  </a>
                </div>

                {/* Actions */}
                <div className="flex flex-row lg:flex-col justify-end lg:justify-center gap-2 shrink-0 pt-2 lg:pt-0 border-t lg:border-t-0 lg:border-l border-ink/15 lg:pl-4">
                  {st !== 'APPROVED' && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleModerate(item.id, 'APPROVED')}
                      className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 border-2 border-ink bg-green-700 text-paper font-mono text-[11px] uppercase tracking-wider hover:bg-green-800 transition-colors disabled:opacity-50"
                    >
                      {isBusy ? <Loader2 size={13} className="animate-spin" /> : <Check size={13} />}
                      Duyệt
                    </button>
                  )}

                  {st !== 'REJECTED' && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleModerate(item.id, 'REJECTED')}
                      className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 border-2 border-ink bg-paper text-red font-mono text-[11px] uppercase tracking-wider hover:bg-red hover:text-paper transition-colors disabled:opacity-50"
                    >
                      <X size={13} /> Từ chối
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => openEditModal(item)}
                    className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 border-2 border-ink bg-paper-light text-ink font-mono text-[11px] uppercase tracking-wider hover:bg-ink hover:text-paper transition-colors disabled:opacity-50"
                  >
                    <Pencil size={13} /> Sửa
                  </button>

                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => handleDelete(item)}
                    className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 border border-ink/30 text-ink-lighter font-mono text-[11px] uppercase tracking-wider hover:border-red hover:text-red transition-colors disabled:opacity-50"
                  >
                    <Trash2 size={13} /> Xoá
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Video Preview Modal */}
      {previewVideo && (
        <div
          className="fixed inset-0 z-[100] bg-ink/75 flex items-center justify-center p-4"
          onClick={() => setPreviewVideo(null)}
        >
          <div
            className="w-full max-w-3xl border-2 border-ink bg-paper shadow-[6px_6px_0px_0px_#111] overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 border-b-2 border-ink bg-paper-light flex items-center justify-between gap-3">
              <h3 className="font-serif text-lg font-bold text-ink truncate">{previewVideo.title}</h3>
              <button
                type="button"
                onClick={() => setPreviewVideo(null)}
                aria-label="Đóng xem trước"
                className="w-8 h-8 border border-ink/30 flex items-center justify-center text-ink-lighter hover:text-ink hover:border-ink"
              >
                <X size={16} />
              </button>
            </div>
            <div className="aspect-video bg-black">
              {getYoutubeId(previewVideo.youtube_url) ? (
                <iframe
                  src={`https://www.youtube.com/embed/${getYoutubeId(previewVideo.youtube_url)}`}
                  title={previewVideo.title}
                  className="w-full h-full border-0"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-paper font-sans text-body-sm">
                  Không thể nhúng video này.
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Edit Video Modal */}
      {editing && (
        <div
          className="fixed inset-0 z-[100] bg-ink/60 flex items-center justify-center p-4 overflow-y-auto"
          onClick={() => !savingEdit && setEditing(null)}
        >
          <div
            className="w-full max-w-xl border-2 border-ink bg-paper shadow-[6px_6px_0px_0px_#111] overflow-hidden my-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b-2 border-ink bg-paper-light flex items-center justify-between gap-3">
              <div>
                <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-red">
                  CHỈNH SỬA BÀI GIẢNG
                </p>
                <h3 className="font-serif text-xl font-bold text-ink mt-0.5">
                  Cập nhật thông tin bài giảng
                </h3>
              </div>
              <button
                type="button"
                disabled={savingEdit}
                onClick={() => setEditing(null)}
                aria-label="Đóng"
                className="w-8 h-8 border border-ink/30 flex items-center justify-center text-ink-lighter hover:text-ink hover:border-ink"
              >
                <X size={16} />
              </button>
            </div>

            <div className="p-5 sm:p-6 space-y-4 max-h-[75vh] overflow-y-auto">
              <div className="space-y-1.5">
                <label className="label-red block">Tiêu đề bài giảng *</label>
                <input
                  type="text"
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="input-field"
                  maxLength={300}
                  disabled={savingEdit}
                />
              </div>

              <div className="space-y-1.5">
                <label className="label-red block">Đường dẫn YouTube *</label>
                <input
                  type="url"
                  value={editUrl}
                  onChange={(e) => setEditUrl(e.target.value)}
                  className="input-field"
                  placeholder="https://www.youtube.com/watch?v=..."
                  disabled={savingEdit}
                />
                {editYoutubeId && (
                  <div className="mt-2 border border-ink/30 bg-paper-light p-2 flex items-center gap-3">
                    <img
                      src={`https://img.youtube.com/vi/${editYoutubeId}/default.jpg`}
                      alt=""
                      className="w-20 h-14 object-cover border border-ink/30 shrink-0"
                    />
                    <span className="font-mono text-[11px] text-green-800">
                      Đường dẫn YouTube hợp lệ
                    </span>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="label-red block">Tên môn học</label>
                  <input
                    type="text"
                    value={editSubjectName}
                    onChange={(e) => setEditSubjectName(e.target.value)}
                    className="input-field"
                    maxLength={200}
                    placeholder="VD: Dược lý 1"
                    disabled={savingEdit}
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="label-red block">Giảng viên</label>
                  <input
                    type="text"
                    value={editLecturerName}
                    onChange={(e) => setEditLecturerName(e.target.value)}
                    className="input-field"
                    maxLength={150}
                    placeholder="VD: PGS.TS. Nguyễn Văn A"
                    disabled={savingEdit}
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="label-red block">Chuyên ngành</label>
                <select
                  value={editMajorId}
                  onChange={(e) => setEditMajorId(e.target.value)}
                  className="input-field"
                  disabled={savingEdit}
                >
                  <option value="">-- Không chọn --</option>
                  {majors.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="label-red block">Mô tả ngắn</label>
                <textarea
                  value={editDescription}
                  onChange={(e) => setEditDescription(e.target.value)}
                  rows={3}
                  maxLength={2000}
                  className="input-field resize-none"
                  disabled={savingEdit}
                />
              </div>
            </div>

            <div className="px-5 sm:px-6 py-4 border-t-2 border-ink bg-paper-light flex flex-wrap items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={savingEdit}
                onClick={() => setEditing(null)}
                className="btn-outline text-xs py-2.5 px-4"
              >
                Huỷ
              </button>
              <button
                type="button"
                disabled={savingEdit}
                onClick={() => handleSaveEdit(false)}
                className="btn-outline text-xs py-2.5 px-4 inline-flex items-center gap-1.5"
              >
                {savingEdit ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
                Lưu thay đổi
              </button>
              {editing.status !== 'APPROVED' && (
                <button
                  type="button"
                  disabled={savingEdit}
                  onClick={() => handleSaveEdit(true)}
                  className="btn-primary text-xs py-2.5 px-4 inline-flex items-center gap-1.5"
                >
                  {savingEdit ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}
                  Lưu &amp; Phê duyệt
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </AdminShell>
  );
}
