'use client';

import { useEffect, useState, useCallback, useMemo } from 'react';
import Link from 'next/link';
import { useSession } from 'next-auth/react';
import { toast } from 'react-hot-toast';
import { DocumentWithMajor, DocumentType } from '@/types/database';
import { AdminShell } from '@/components/admin/admin-shell';
import { Badge } from '@/components/ui/badge';
import { isAdminRole } from '@/lib/auth-helpers';
import {
  Eye,
  Check,
  X,
  Trash2,
  RefreshCw,
  FileText,
  Search,
  Pencil,
  Upload,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Save,
} from 'lucide-react';
import dayjs from 'dayjs';

const documentTypeLabels: Record<DocumentType, string> = {
  EXAM: 'Đề thi',
  SLIDE: 'Bài giảng',
  TEXTBOOK: 'Giáo trình',
  OUTLINE: 'Đề cương',
  OTHER: 'Khác',
};

const PAGE_SIZE = 12;

export default function AdminDashboardPage() {
  const { data: session, status } = useSession();
  const [documents, setDocuments] = useState<DocumentWithMajor[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<'all' | 'PENDING' | 'APPROVED' | 'REJECTED'>('PENDING');
  const [typeFilter, setTypeFilter] = useState<'ALL' | DocumentType>('ALL');
  const [searchTerm, setSearchTerm] = useState('');
  const [page, setPage] = useState(1);
  const [actionId, setActionId] = useState<string | null>(null);

  // Edit modal state
  const [editingDoc, setEditingDoc] = useState<DocumentWithMajor | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editSubjectName, setEditSubjectName] = useState('');
  const [editAcademicYear, setEditAcademicYear] = useState('');
  const [editCategory, setEditCategory] = useState<'' | 'THEORY' | 'PRACTICAL'>('');
  const [savingEdit, setSavingEdit] = useState(false);

  const loadDocuments = useCallback(async (silent = false) => {
    try {
      if (!silent) setLoading(true);
      const res = await fetch('/api/admin/documents/all', { cache: 'no-store' });
      if (!res.ok) throw new Error('Failed to fetch');
      const data = await res.json();
      setDocuments(Array.isArray(data) ? data : []);
    } catch {
      if (!silent) toast.error('Không thể tải tài liệu');
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (status === 'authenticated' && isAdminRole((session?.user as any)?.role)) {
      loadDocuments();
    }
  }, [status, session, loadDocuments]);

  useEffect(() => {
    if (status !== 'authenticated' || !session || !isAdminRole((session.user as any)?.role)) return;
    const interval = setInterval(() => loadDocuments(true), 15000);
    let bc: BroadcastChannel | null = null;
    try {
      bc = new BroadcastChannel('documents');
      bc.onmessage = () => loadDocuments(true);
    } catch {}
    const handleStorage = (e: StorageEvent) => {
      if (e.key === 'documents-updated') loadDocuments(true);
    };
    window.addEventListener('storage', handleStorage);
    return () => {
      clearInterval(interval);
      bc?.close();
      window.removeEventListener('storage', handleStorage);
    };
  }, [status, session, loadDocuments]);

  useEffect(() => {
    setPage(1);
  }, [filter, typeFilter, searchTerm]);

  const openEditModal = (doc: DocumentWithMajor) => {
    setEditingDoc(doc);
    setEditTitle(doc.title || '');
    setEditSubjectName(doc.subject_name || '');
    setEditAcademicYear(doc.academic_year || '');
    setEditCategory(doc.category || '');
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingDoc || !editTitle.trim()) return;
    setSavingEdit(true);
    try {
      const res = await fetch('/api/admin/documents/update', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          documentId: editingDoc.id,
          title: editTitle.trim(),
          subject_name: editSubjectName.trim() || null,
          academic_year: editAcademicYear.trim() || null,
          category: editCategory || null,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Cập nhật thất bại');
      toast.success('Đã cập nhật thông tin tài liệu');
      setEditingDoc(null);
      loadDocuments(true);
    } catch (err: any) {
      toast.error(err?.message || 'Không thể cập nhật tài liệu');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleApprove = async (id: string) => {
    setActionId(id);
    try {
      const res = await fetch('/api/documents/approve', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id }),
      });
      if (!res.ok) throw new Error('Approve failed');
      toast.success('Đã phê duyệt tài liệu');
      loadDocuments(true);
    } catch {
      toast.error('Phê duyệt thất bại');
    } finally {
      setActionId(null);
    }
  };

  const handleReject = async (id: string) => {
    if (!confirm('Từ chối tài liệu này? Tệp đính kèm sẽ bị xoá khỏi hệ thống lưu trữ.')) return;
    setActionId(id);
    try {
      const res = await fetch('/api/documents/reject', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id }),
      });
      if (!res.ok) throw new Error('Reject failed');
      toast.success('Đã từ chối tài liệu');
      loadDocuments(true);
    } catch {
      toast.error('Từ chối thất bại');
    } finally {
      setActionId(null);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Xoá vĩnh viễn tài liệu này?')) return;
    setActionId(id);
    try {
      const res = await fetch('/api/documents/delete', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id }),
      });
      if (!res.ok) throw new Error('Delete failed');
      toast.success('Đã xoá tài liệu');
      loadDocuments(true);
    } catch {
      toast.error('Xoá thất bại');
    } finally {
      setActionId(null);
    }
  };

  const counts = useMemo(
    () => ({
      total: documents.length,
      pending: documents.filter((d) => d.status === 'PENDING').length,
      approved: documents.filter((d) => d.status === 'APPROVED').length,
      rejected: documents.filter((d) => d.status === 'REJECTED').length,
    }),
    [documents]
  );

  const filteredDocuments = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return documents.filter((doc) => {
      if (filter !== 'all' && doc.status !== filter) return false;
      if (typeFilter !== 'ALL' && doc.document_type !== typeFilter) return false;
      if (!q) return true;
      return (
        doc.title?.toLowerCase().includes(q) ||
        doc.subject_name?.toLowerCase().includes(q) ||
        doc.uploader_name?.toLowerCase().includes(q) ||
        doc.file_name?.toLowerCase().includes(q)
      );
    });
  }, [documents, filter, typeFilter, searchTerm]);

  const totalPages = Math.max(1, Math.ceil(filteredDocuments.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginatedDocs = filteredDocuments.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  return (
    <AdminShell
      eyebrow="KIỂM DUYỆT NỘI DUNG"
      title="Kiểm duyệt tài liệu"
      description="Xem trước, chỉnh sửa thông tin, phê duyệt hoặc từ chối tài liệu do sinh viên đóng góp."
      actions={
        <>
          <button
            type="button"
            onClick={() => loadDocuments()}
            disabled={loading}
            className="btn-outline px-4 py-2.5 text-xs"
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> Làm mới
          </button>
          <Link href="/admin/subjects/upload" className="btn-primary px-4 py-2.5 text-xs">
            <Upload size={14} /> Tải lên tài liệu
          </Link>
        </>
      }
    >
      {/* Status filter KPI cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
        {[
          { label: 'Chờ duyệt', value: counts.pending, key: 'PENDING' as const, accent: true },
          { label: 'Đã duyệt', value: counts.approved, key: 'APPROVED' as const, accent: false },
          { label: 'Từ chối', value: counts.rejected, key: 'REJECTED' as const, accent: false },
          { label: 'Tổng số', value: counts.total, key: 'all' as const, accent: false },
        ].map((stat) => {
          const active = filter === stat.key;
          return (
            <button
              key={stat.key}
              type="button"
              onClick={() => setFilter(stat.key)}
              className={`p-5 text-left border-2 transition-all ${
                active
                  ? 'bg-ink text-paper border-ink shadow-[5px_5px_0px_0px_#D43B2C]'
                  : 'bg-paper text-ink border-ink/25 hover:border-ink hover:bg-paper-light'
              }`}
            >
              <div className="flex items-center justify-between">
                <p
                  className={`font-mono text-meta uppercase tracking-[0.14em] ${
                    active ? 'text-paper/70' : 'text-ink-lighter'
                  }`}
                >
                  {stat.label}
                </p>
                {stat.accent && stat.value > 0 && (
                  <span className="w-2 h-2 rounded-full bg-red inline-block" />
                )}
              </div>
              <p
                className={`font-serif text-heading-1 font-bold leading-none mt-2 ${
                  active ? 'text-paper' : stat.accent && stat.value > 0 ? 'text-red' : 'text-ink'
                }`}
              >
                {stat.value}
              </p>
            </button>
          );
        })}
      </div>

      {/* Search & filter bar */}
      <div className="border-2 border-ink bg-paper p-4 mb-6 flex flex-col md:flex-row items-stretch md:items-center gap-3">
        <div className="relative flex-1">
          <Search
            size={15}
            className="absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-lighter pointer-events-none"
          />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Tìm theo tiêu đề, môn học, người tải lên hoặc tên tệp..."
            className="w-full border border-ink/30 bg-paper-light/60 pl-10 pr-4 py-2.5 text-body-sm text-ink placeholder:text-ink-muted focus:border-ink focus:bg-paper focus:outline-none transition-colors"
          />
        </div>

        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value as 'ALL' | DocumentType)}
          className="border border-ink/30 bg-paper px-4 py-2.5 text-body-sm text-ink focus:border-ink focus:outline-none md:w-48"
        >
          <option value="ALL">Tất cả loại tài liệu</option>
          <option value="EXAM">Đề thi</option>
          <option value="SLIDE">Bài giảng</option>
          <option value="TEXTBOOK">Giáo trình</option>
          <option value="OUTLINE">Đề cương</option>
          <option value="OTHER">Khác</option>
        </select>

        <div className="font-mono text-meta uppercase tracking-[0.12em] text-ink-lighter px-2 flex items-center justify-end md:justify-center shrink-0">
          {filteredDocuments.length} kết quả
        </div>
      </div>

      {/* Table */}
      <div className="border-2 border-ink bg-paper overflow-hidden">
        {loading ? (
          <div className="py-20 flex flex-col items-center justify-center gap-3">
            <Loader2 size={28} className="animate-spin text-ink-lighter" />
            <p className="font-mono text-meta uppercase tracking-[0.15em] text-ink-lighter">
              Đang tải danh sách tài liệu...
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="bg-paper-light">
                  <th className="table-header text-left pl-5 pt-3.5">Tài liệu</th>
                  <th className="table-header text-left pt-3.5">Loại &amp; Môn học</th>
                  <th className="table-header text-left pt-3.5">Trạng thái</th>
                  <th className="table-header text-left pt-3.5">Ngày gửi</th>
                  <th className="table-header text-right pr-5 pt-3.5">Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {paginatedDocs.map((doc) => {
                  const busy = actionId === doc.id;
                  const sizeLabel = doc.file_size
                    ? `${(doc.file_size / (1024 * 1024)).toFixed(1)} MB`
                    : '—';

                  return (
                    <tr key={doc.id} className="transition-colors duration-150">
                      <td className="table-cell pl-5 pr-4 max-w-[340px]">
                        <div className="flex items-start gap-3">
                          <div className="w-9 h-9 border border-ink/25 bg-paper-light flex items-center justify-center shrink-0 mt-0.5">
                            <FileText size={15} className="text-ink-lighter" />
                          </div>
                          <div className="min-w-0">
                            <Link
                              href={`/documents/${doc.id}`}
                              className="font-serif font-bold text-ink hover:text-red transition-colors line-clamp-1"
                            >
                              {doc.title}
                            </Link>
                            <p className="font-mono text-[11px] text-ink-lighter truncate mt-0.5">
                              {doc.uploader_name || 'Ẩn danh'} &bull; {sizeLabel}
                            </p>
                          </div>
                        </div>
                      </td>

                      <td className="table-cell pr-4">
                        <span className="inline-block font-mono text-[10px] uppercase tracking-[0.12em] px-2 py-0.5 border border-ink/25 bg-paper-light text-ink">
                          {documentTypeLabels[doc.document_type] || doc.document_type}
                        </span>
                        <p className="font-sans text-caption text-ink-lighter mt-1 line-clamp-1">
                          {doc.subject_name || 'Chưa gắn môn'}
                          {doc.academic_year ? ` • ${doc.academic_year}` : ''}
                        </p>
                      </td>

                      <td className="table-cell pr-4">
                        <Badge
                          variant={
                            doc.status === 'APPROVED'
                              ? 'success'
                              : doc.status === 'REJECTED'
                              ? 'danger'
                              : 'warning'
                          }
                        >
                          {doc.status === 'PENDING'
                            ? 'Chờ duyệt'
                            : doc.status === 'APPROVED'
                            ? 'Đã duyệt'
                            : 'Từ chối'}
                        </Badge>
                      </td>

                      <td className="table-cell pr-4 font-mono text-meta text-ink-lighter whitespace-nowrap">
                        {dayjs(doc.created_at).format('DD/MM/YYYY')}
                        <span className="block text-[10px] opacity-75">
                          {dayjs(doc.created_at).format('HH:mm')}
                        </span>
                      </td>

                      <td className="table-cell text-right pr-5">
                        <div className="flex items-center justify-end gap-1.5">
                          <Link
                            href={`/documents/${doc.id}`}
                            title="Xem tài liệu"
                            aria-label="Xem tài liệu"
                            className="p-2 border border-ink/20 text-ink-lighter hover:border-ink hover:text-ink hover:bg-paper transition-colors"
                          >
                            <Eye size={15} strokeWidth={1.6} />
                          </Link>

                          <button
                            type="button"
                            onClick={() => openEditModal(doc)}
                            title="Chỉnh sửa thông tin"
                            aria-label="Chỉnh sửa thông tin"
                            className="p-2 border border-ink/20 text-ink-lighter hover:border-ink hover:text-ink hover:bg-paper transition-colors"
                          >
                            <Pencil size={15} strokeWidth={1.6} />
                          </button>

                          {doc.status === 'PENDING' && (
                            <>
                              <button
                                type="button"
                                onClick={() => handleApprove(doc.id)}
                                disabled={busy}
                                title="Phê duyệt"
                                aria-label="Phê duyệt"
                                className="p-2 border border-green-700/40 bg-green-50 text-green-800 hover:bg-green-700 hover:text-white transition-colors disabled:opacity-30"
                              >
                                <Check size={15} strokeWidth={2} />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleReject(doc.id)}
                                disabled={busy}
                                title="Từ chối"
                                aria-label="Từ chối"
                                className="p-2 border border-red/40 bg-red/5 text-red hover:bg-red hover:text-paper transition-colors disabled:opacity-30"
                              >
                                <X size={15} strokeWidth={2} />
                              </button>
                            </>
                          )}

                          <button
                            type="button"
                            onClick={() => handleDelete(doc.id)}
                            disabled={busy}
                            title="Xoá vĩnh viễn"
                            aria-label="Xoá vĩnh viễn"
                            className="p-2 border border-ink/20 text-ink-lighter hover:border-red hover:text-red hover:bg-red/5 transition-colors disabled:opacity-30"
                          >
                            <Trash2 size={15} strokeWidth={1.6} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {paginatedDocs.length === 0 && (
                  <tr>
                    <td colSpan={5} className="py-16 px-6 text-center">
                      <FileText size={32} className="mx-auto text-ink-lighter/35 mb-3" />
                      <p className="font-sans text-body-sm text-ink-lighter">
                        Không có tài liệu nào phù hợp với bộ lọc hiện tại.
                      </p>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination footer */}
        {!loading && filteredDocuments.length > PAGE_SIZE && (
          <div className="px-5 py-3.5 border-t border-ink/20 bg-paper-light flex items-center justify-between gap-4">
            <p className="font-mono text-meta uppercase tracking-[0.12em] text-ink-lighter">
              Trang {safePage} / {totalPages}
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={safePage <= 1}
                className="inline-flex items-center gap-1 border border-ink bg-paper px-3 py-1.5 font-mono text-meta uppercase tracking-[0.1em] text-ink hover:bg-ink hover:text-paper transition-colors disabled:opacity-35"
              >
                <ChevronLeft size={13} /> Trước
              </button>
              <button
                type="button"
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={safePage >= totalPages}
                className="inline-flex items-center gap-1 border border-ink bg-paper px-3 py-1.5 font-mono text-meta uppercase tracking-[0.1em] text-ink hover:bg-ink hover:text-paper transition-colors disabled:opacity-35"
              >
                Sau <ChevronRight size={13} />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Edit Document Modal */}
      {editingDoc && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-ink/60 p-4"
          onClick={() => setEditingDoc(null)}
          role="dialog"
          aria-modal="true"
          aria-label="Chỉnh sửa thông tin tài liệu"
        >
          <div
            className="w-full max-w-lg border-2 border-ink bg-paper shadow-[8px_8px_0px_0px_#111]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 border-b border-ink bg-paper-light flex items-center justify-between">
              <div>
                <p className="label-red">CHỈNH SỬA</p>
                <h2 className="font-serif text-heading-4 font-bold text-ink mt-0.5">
                  Cập nhật thông tin tài liệu
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setEditingDoc(null)}
                className="w-8 h-8 border border-ink flex items-center justify-center text-ink hover:bg-ink hover:text-paper transition-colors"
                aria-label="Đóng"
              >
                <X size={15} />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="p-6 space-y-5">
              <div className="space-y-1.5">
                <label className="label-mono block">Tiêu đề tài liệu *</label>
                <input
                  type="text"
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="input-field"
                  required
                />
              </div>

              <div className="space-y-1.5">
                <label className="label-mono block">Tên môn học</label>
                <input
                  type="text"
                  value={editSubjectName}
                  onChange={(e) => setEditSubjectName(e.target.value)}
                  className="input-field"
                  placeholder="VD: DƯỢC LÝ HỌC"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="label-mono block">Năm học</label>
                  <input
                    type="text"
                    value={editAcademicYear}
                    onChange={(e) => setEditAcademicYear(e.target.value)}
                    className="input-field"
                    placeholder="VD: 2024-2025"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="label-mono block">Phân mục</label>
                  <select
                    value={editCategory}
                    onChange={(e) => setEditCategory(e.target.value as '' | 'THEORY' | 'PRACTICAL')}
                    className="select-field"
                  >
                    <option value="">Không phân loại</option>
                    <option value="THEORY">Lý thuyết (THEORY)</option>
                    <option value="PRACTICAL">Thực hành (PRACTICAL)</option>
                  </select>
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-2 border-t border-ink/15">
                <button
                  type="button"
                  onClick={() => setEditingDoc(null)}
                  className="btn-outline px-5 py-2.5 text-xs"
                >
                  Huỷ
                </button>
                <button
                  type="submit"
                  disabled={savingEdit || !editTitle.trim()}
                  className="btn-primary px-5 py-2.5 text-xs disabled:opacity-50"
                >
                  {savingEdit ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
                  Lưu thay đổi
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AdminShell>
  );
}
