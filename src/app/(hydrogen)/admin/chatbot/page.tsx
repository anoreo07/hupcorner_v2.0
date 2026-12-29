'use client';

import { useState, useEffect, useCallback } from 'react';
import { AdminShell } from '@/components/admin/admin-shell';
import {
  Power,
  RefreshCw,
  FileText,
  AlertTriangle,
  CheckCircle2,
  Send,
  Plus,
  Trash2,
  GitBranch,
  RotateCcw,
  Loader2,
  Search,
  Eye,
  Scale,
  BarChart3,
} from 'lucide-react';
import toast from 'react-hot-toast';
import type { ChatbotAskResponse } from '@/lib/chatbot/types';
import { ChatbotAvatarIcon } from '@/components/chatbot/chatbot-avatar-icon';

type AdminTab = 'overview' | 'ocr' | 'conflicts' | 'test';

export default function AdminChatbotPage() {
  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [loading, setLoading] = useState(true);
  const [overview, setOverview] = useState<any>(null);
  const [documents, setDocuments] = useState<any[]>([]);
  const [chunks, setChunks] = useState<any[]>([]);
  const [selectedDocId, setSelectedDocId] = useState<string>('');
  const [chunkStatusFilter, setChunkStatusFilter] = useState<string>('draft');
  const [editingChunk, setEditingChunk] = useState<any>(null);
  const [editText, setEditText] = useState('');
  const [editDieu, setEditDieu] = useState('');
  const [savingChunk, setSavingChunk] = useState(false);

  // Add new doc form
  const [showAddDoc, setShowAddDoc] = useState(false);
  const [newDoc, setNewDoc] = useState({
    doc_id: '',
    title: '',
    so_hieu: '',
    ngay_ky: '',
    source_type: 'text_pdf',
    url_nguon: '',
    supersedes_doc_id: '',
  });

  // Conflict note form
  const [newConflict, setNewConflict] = useState({
    slug: '',
    title: '',
    keywords: '',
    docIds: '',
    noteText: '',
  });

  // Publish version & index check
  const [publishSummary, setPublishSummary] = useState('');
  const [checkingUpdates, setCheckingUpdates] = useState(false);
  const [indexCheckResult, setIndexCheckResult] = useState<any>(null);

  // Admin test console
  const [testQuestion, setTestQuestion] = useState('');
  const [testIncludeDraft, setTestIncludeDraft] = useState(false);
  const [testLoading, setTestLoading] = useState(false);
  const [testResult, setTestResult] = useState<ChatbotAskResponse | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [ovRes, docRes] = await Promise.all([
        fetch('/api/admin/chatbot/overview', { cache: 'no-store' }),
        fetch('/api/admin/chatbot/documents', { cache: 'no-store' }),
      ]);
      if (ovRes.ok) setOverview(await ovRes.json());
      if (docRes.ok) {
        const dj = await docRes.json();
        setDocuments(dj.documents || []);
      }
    } catch {
      toast.error('Không thể tải dữ liệu quản trị Trợ lý AI');
    } finally {
      setLoading(false);
    }
  }, []);

  const loadChunks = useCallback(async () => {
    const params = new URLSearchParams();
    if (selectedDocId) params.set('doc_id', selectedDocId);
    if (chunkStatusFilter) params.set('status', chunkStatusFilter);
    const res = await fetch(`/api/admin/chatbot/chunks?${params.toString()}`, {
      cache: 'no-store',
    });
    if (res.ok) {
      const json = await res.json();
      setChunks(json.chunks || []);
    }
  }, [selectedDocId, chunkStatusFilter]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  useEffect(() => {
    if (activeTab === 'ocr') loadChunks();
  }, [activeTab, loadChunks]);

  const handleToggleEnabled = async () => {
    if (!overview) return;
    const next = !overview.config.enabled;
    const res = await fetch('/api/admin/chatbot/overview', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ enabled: next }),
    });
    if (res.ok) {
      toast.success(next ? 'Đã BẬT Trợ lý AI Quy chế' : 'Đã TẮT Trợ lý AI Quy chế ngay lập tức');
      loadAll();
    } else {
      const j = await res.json().catch(() => ({}));
      toast.error(j.error || 'Không thể đổi trạng thái (kiểm tra cấu hình cơ sở dữ liệu)');
    }
  };

  const handlePublishVersion = async () => {
    if (!publishSummary.trim()) {
      toast.error('Nhập ghi chú phiên bản trước khi xuất bản');
      return;
    }
    const res = await fetch('/api/admin/chatbot/overview', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ publish_new_version_summary: publishSummary.trim() }),
    });
    if (res.ok) {
      toast.success('Đã xuất bản phiên bản kho văn bản mới');
      setPublishSummary('');
      loadAll();
    } else {
      toast.error('Xuất bản thất bại');
    }
  };

  const handleRollback = async (version: number) => {
    if (!confirm(`Quay lại phiên bản kho văn bản v${version}?`)) return;
    const res = await fetch('/api/admin/chatbot/overview', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ rollback_to_version: version }),
    });
    if (res.ok) {
      toast.success(`Đã quay lại phiên bản kho văn bản v${version}`);
      loadAll();
    } else {
      toast.error('Không thể quay lại phiên bản này');
    }
  };

  const handleCheckIndexUpdates = async () => {
    setCheckingUpdates(true);
    try {
      const res = await fetch('/api/admin/chatbot/check-updates', { method: 'POST' });
      const json = await res.json();
      setIndexCheckResult(json);
      if (json.new_titles_count > 0) {
        toast.success(`Phát hiện ${json.new_titles_count} tiêu đề mới trên cổng HUP!`);
      } else {
        toast.success(`Đã quét ${json.total_titles_found} mục — chưa có văn bản mới.`);
      }
    } catch {
      toast.error('Kiểm tra cổng HUP thất bại');
    } finally {
      setCheckingUpdates(false);
    }
  };

  const handleSaveChunk = async (newStatus?: 'draft' | 'approved' | 'superseded') => {
    if (!editingChunk) return;
    setSavingChunk(true);
    try {
      const res = await fetch('/api/admin/chatbot/chunks', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: editingChunk.id,
          content: editText,
          dieu: editDieu || null,
          ...(newStatus ? { status: newStatus } : {}),
        }),
      });
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        throw new Error(j.error || 'Lưu thất bại');
      }
      toast.success(
        newStatus === 'approved'
          ? 'Đã duyệt đoạn văn bản!'
          : newStatus === 'superseded'
            ? 'Đã đánh dấu hết hiệu lực'
            : 'Đã lưu chỉnh sửa'
      );
      setEditingChunk(null);
      loadChunks();
      loadAll();
    } catch (e: any) {
      toast.error(e.message || 'Lỗi lưu đoạn');
    } finally {
      setSavingChunk(false);
    }
  };

  const handleCreateDoc = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/admin/chatbot/documents', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...newDoc,
        supersedes_doc_id: newDoc.supersedes_doc_id.trim() || null,
      }),
    });
    const j = await res.json().catch(() => ({}));
    if (!res.ok) {
      toast.error(j.error || 'Không thể thêm văn bản');
      return;
    }
    toast.success('Đã thêm văn bản mới (trạng thái draft)');
    setShowAddDoc(false);
    setNewDoc({ doc_id: '', title: '', so_hieu: '', ngay_ky: '', source_type: 'text_pdf', url_nguon: '', supersedes_doc_id: '' });
    loadAll();
  };

  const handleSaveConflict = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/admin/chatbot/conflicts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        slug: newConflict.slug.trim(),
        title: newConflict.title.trim(),
        topic_keywords: newConflict.keywords.split(',').map((s) => s.trim()).filter(Boolean),
        related_doc_ids: newConflict.docIds.split(',').map((s) => s.trim()).filter(Boolean),
        note_text: newConflict.noteText.trim(),
        is_active: true,
      }),
    });
    if (!res.ok) {
      toast.error('Không thể lưu ghi chú mâu thuẫn');
      return;
    }
    toast.success('Đã lưu ghi chú mâu thuẫn');
    setNewConflict({ slug: '', title: '', keywords: '', docIds: '', noteText: '' });
    loadAll();
  };

  const handleDeleteConflict = async (id: string) => {
    if (!confirm('Xóa ghi chú mâu thuẫn này?')) return;
    const res = await fetch(`/api/admin/chatbot/conflicts?id=${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    if (res.ok) {
      toast.success('Đã xóa ghi chú');
      loadAll();
    }
  };

  const handleRunTest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (testQuestion.trim().length < 2) return;
    setTestLoading(true);
    setTestResult(null);
    try {
      const res = await fetch('/api/admin/chatbot/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: testQuestion.trim(), include_draft: testIncludeDraft }),
      });
      const json = await res.json();
      setTestResult(json);
      loadAll();
    } catch {
      toast.error('Lỗi gọi khung hỏi thử');
    } finally {
      setTestLoading(false);
    }
  };

  const enabled = Boolean(overview?.config?.enabled);

  return (
    <AdminShell
      title="Trợ lý AI Quy chế"
      eyebrow="KIỂM DUYỆT VĂN BẢN & HẠN MỨC AI"
      description="Quản lý kho văn bản quy định HUP, đối chiếu bản chụp song song ảnh gốc, theo dõi hạn mức AI, ghi chú khác biệt văn bản và công tắc bật/tắt tức thì."
      actions={
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleCheckIndexUpdates}
            disabled={checkingUpdates}
            className="btn-outline bg-paper text-xs py-2.5 px-4 inline-flex items-center gap-1.5"
          >
            {checkingUpdates ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />}
            Quét văn bản mới HUP
          </button>
          <button
            type="button"
            onClick={handleToggleEnabled}
            disabled={loading}
            className={`px-4 py-2.5 border-2 border-ink font-mono text-xs uppercase tracking-[0.12em] inline-flex items-center gap-2 transition-colors ${
              enabled
                ? 'bg-red text-paper hover:bg-ink'
                : 'bg-emerald-700 text-paper hover:bg-ink'
            }`}
          >
            <Power size={14} />
            {enabled ? 'Tắt Trợ lý AI ngay' : 'Bật Trợ lý AI'}
          </button>
        </div>
      }
    >
      {/* DB Migration notice if tables not created yet */}
      {overview && !overview.db_ready && (
        <div className="mb-6 border-2 border-red bg-red/5 p-4 flex items-start gap-3">
          <AlertTriangle size={18} className="text-red shrink-0 mt-0.5" />
          <p className="text-body-sm text-ink">
            Dữ liệu Trợ lý AI Quy chế chưa được khởi tạo trên cơ sở dữ liệu. Vui lòng hoàn tất bước khởi tạo bảng dữ liệu và nạp kho văn bản trước khi sử dụng.
          </p>
        </div>
      )}

      {indexCheckResult && (
        <div className="mb-6 border border-ink bg-paper-light p-4 space-y-2">
          <p className="font-mono text-xs uppercase text-ink font-semibold">
            Kết quả quét cổng daotao.hup.edu.vn ({indexCheckResult.total_titles_found} tiêu đề • {indexCheckResult.new_titles_count} mới)
          </p>
          {indexCheckResult.new_titles?.length > 0 ? (
            <ul className="list-disc pl-5 text-xs text-ink-light space-y-1">
              {indexCheckResult.new_titles.map((t: string) => (
                <li key={t}>{t}</li>
              ))}
            </ul>
          ) : (
            <p className="text-xs text-ink-lighter">Không có văn bản mới kể từ lần kiểm tra trước.</p>
          )}
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex flex-wrap border-b-2 border-ink mb-6 gap-1">
        {(
          [
            { id: 'overview', label: 'Tổng quan & Hạn mức', icon: BarChart3 },
            { id: 'ocr', label: 'Văn bản & Duyệt bản chụp', icon: FileText },
            { id: 'conflicts', label: 'Ghi chú mâu thuẫn', icon: Scale },
            { id: 'test', label: 'Hỏi thử (Admin)', icon: ChatbotAvatarIcon },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`px-4 py-3 font-mono text-xs uppercase tracking-[0.12em] inline-flex items-center gap-2 border-b-2 -mb-[2px] transition-colors ${
                active
                  ? 'border-red text-ink bg-paper-light font-semibold'
                  : 'border-transparent text-ink-lighter hover:text-ink'
              }`}
            >
              <Icon size={14} className={active ? 'text-red' : ''} />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: OVERVIEW, QUOTAS & TELEMETRY */}
      {activeTab === 'overview' && overview && (
        <div className="space-y-8">
          {/* KPI Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
            <div className="border-2 border-ink bg-paper-light p-4">
              <p className="font-mono text-[10px] uppercase text-ink-lighter">Trạng thái</p>
              <p className={`font-serif text-xl font-bold mt-1 ${enabled ? 'text-emerald-700' : 'text-red'}`}>
                {enabled ? 'ĐANG BẬT' : 'ĐANG TẮT'}
              </p>
              <p className="font-mono text-[10px] text-ink-lighter mt-1">
                Kho văn bản v{overview.config.active_corpus_version}
              </p>
            </div>
            <div className="border border-ink bg-paper p-4">
              <p className="font-mono text-[10px] uppercase text-ink-lighter">Tổng câu hỏi (500 gần nhất)</p>
              <p className="font-serif text-2xl font-bold text-ink mt-1">{overview.metrics.total_queries}</p>
              <p className="font-mono text-[10px] text-ink-lighter mt-1">
                Khách {overview.metrics.by_tier.guest} • Thường {overview.metrics.by_tier.user} • SV Dược {overview.metrics.by_tier.pharmacy_student}
              </p>
            </div>
            <div className="border border-ink bg-paper p-4">
              <p className="font-mono text-[10px] uppercase text-ink-lighter">Tỷ lệ dự phòng</p>
              <p className="font-serif text-2xl font-bold text-ink mt-1">{overview.metrics.fallback_rate}%</p>
            </div>
            <div className="border border-ink bg-paper p-4">
              <p className="font-mono text-[10px] uppercase text-ink-lighter">Tỷ lệ không tìm thấy</p>
              <p className="font-serif text-2xl font-bold text-ink mt-1">{overview.metrics.not_found_rate}%</p>
            </div>
            <div className="border border-ink bg-paper p-4">
              <p className="font-mono text-[10px] uppercase text-ink-lighter">Tỷ lệ ý bị loại khi kiểm chứng</p>
              <p className="font-serif text-2xl font-bold text-red mt-1">{overview.metrics.dropped_claim_rate}%</p>
            </div>
          </div>

          {/* Model Quotas Table */}
          <div className="border-2 border-ink bg-paper">
            <div className="px-5 py-3.5 border-b border-ink bg-paper-light flex items-center justify-between">
              <h2 className="font-serif font-bold text-lg text-ink">
                Hạn mức AI trong ngày (Múi giờ Thái Bình Dương: {overview.pacific_date})
              </h2>
              <span className="font-mono text-[10px] uppercase text-ink-lighter">Tự dừng ở 90%</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-ink/20 bg-paper-light font-mono text-[10px] uppercase text-ink-lighter">
                  <tr>
                    <th className="px-4 py-2.5">Mô hình AI</th>
                    <th className="px-4 py-2.5">Lượt / Ngày</th>
                    <th className="px-4 py-2.5">Lượt / Phút</th>
                    <th className="px-4 py-2.5">Lưu lượng / Phút</th>
                    <th className="px-4 py-2.5">Trạng thái</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-ink/15">
                  {overview.model_quotas.map((m: any) => (
                    <tr key={m.model_id}>
                      <td className="px-4 py-3 font-mono font-semibold text-ink">{m.model_id}</td>
                      <td className="px-4 py-3 font-mono">
                        {m.rpd_used} / {m.rpd_limit}
                      </td>
                      <td className="px-4 py-3 font-mono">
                        {m.rpm_used} / {m.rpm_limit}
                      </td>
                      <td className="px-4 py-3 font-mono">
                        {m.tpm_used.toLocaleString()} / {m.tpm_limit.toLocaleString()}
                      </td>
                      <td className="px-4 py-3">
                        {m.disabled_until_reset ? (
                          <span className="font-mono text-[10px] px-2 py-0.5 bg-red text-paper">
                            TẮT ({m.disabled_reason})
                          </span>
                        ) : m.circuit_open_until ? (
                          <span className="font-mono text-[10px] px-2 py-0.5 bg-amber-600 text-paper">
                            NGẮT MẠCH
                          </span>
                        ) : (
                          <span className="font-mono text-[10px] px-2 py-0.5 border border-emerald-700 text-emerald-700">
                            SẴN SÀNG
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Publish / Rollback Corpus Versions */}
          <div className="border border-ink bg-paper-light p-5 space-y-4">
            <div className="flex items-center gap-2">
              <GitBranch size={16} className="text-red" />
              <h2 className="font-serif font-bold text-base text-ink">Xuất bản &amp; Quay lại phiên bản kho văn bản</h2>
            </div>
            <div className="flex flex-wrap gap-2">
              <input
                type="text"
                value={publishSummary}
                onChange={(e) => setPublishSummary(e.target.value)}
                placeholder="Ghi chú phiên bản mới (VD: Đã duyệt bản chụp QĐ 728 & QĐ 1512)..."
                className="input-field bg-paper flex-1 min-w-[240px] py-2 text-xs"
              />
              <button type="button" onClick={handlePublishVersion} className="btn-primary text-xs py-2 px-4">
                Xuất bản phiên bản mới
              </button>
            </div>
            {overview.snapshots?.length > 0 && (
              <div className="space-y-1.5">
                {overview.snapshots.map((s: any) => (
                  <div key={s.version} className="flex items-center justify-between gap-3 border border-ink/20 bg-paper px-3.5 py-2 text-xs">
                    <div>
                      <strong className="font-mono">v{s.version}</strong> — {s.summary}{' '}
                      <span className="text-ink-lighter">({s.approved_chunk_count} đoạn)</span>
                    </div>
                    {s.version !== overview.config.active_corpus_version && (
                      <button
                        type="button"
                        onClick={() => handleRollback(s.version)}
                        className="font-mono text-[10px] uppercase text-red hover:underline inline-flex items-center gap-1"
                      >
                        <RotateCcw size={11} /> Quay lại
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Incorrect feedback & Not-found questions */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="border border-ink bg-paper p-5 space-y-3">
              <h3 className="font-serif font-bold text-base text-ink">Phản hồi &ldquo;Chưa đúng&rdquo; gần đây</h3>
              {overview.incorrect_feedback.length === 0 ? (
                <p className="text-xs text-ink-lighter">Chưa có báo cáo sai.</p>
              ) : (
                <div className="space-y-2 max-h-72 overflow-y-auto">
                  {overview.incorrect_feedback.map((l: any) => (
                    <div key={l.id} className="border border-red/30 bg-red/5 p-3 text-xs space-y-1">
                      <p className="font-medium text-ink">{l.question_redacted}</p>
                      {l.feedback_reason && <p className="text-red">Lý do: {l.feedback_reason}</p>}
                      <p className="font-mono text-[10px] text-ink-lighter">Mô hình: {l.model_used || '-'}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="border border-ink bg-paper p-5 space-y-3">
              <h3 className="font-serif font-bold text-base text-ink">Câu hỏi &ldquo;Không tìm thấy&rdquo; (cần bổ sung văn bản)</h3>
              {overview.not_found_questions.length === 0 ? (
                <p className="text-xs text-ink-lighter">Chưa có câu hỏi không tìm thấy.</p>
              ) : (
                <div className="space-y-2 max-h-72 overflow-y-auto">
                  {overview.not_found_questions.map((l: any) => (
                    <div key={l.id} className="border border-ink/20 bg-paper-light p-3 text-xs">
                      <p className="text-ink">{l.question_redacted}</p>
                      <p className="font-mono text-[10px] text-ink-lighter mt-1">{l.status}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: DOCUMENTS & SIDE-BY-SIDE OCR REVIEW */}
      {activeTab === 'ocr' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-serif font-bold text-lg text-ink">Kho văn bản chính thức ({documents.length})</h2>
            <button
              type="button"
              onClick={() => setShowAddDoc(!showAddDoc)}
              className="btn-primary text-xs py-2 px-4 inline-flex items-center gap-1.5"
            >
              <Plus size={14} /> Thêm văn bản mới / Thay thế văn bản cũ
            </button>
          </div>

          {showAddDoc && (
            <form onSubmit={handleCreateDoc} className="border-2 border-ink bg-paper-light p-5 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <input
                required
                placeholder="Mã văn bản (VD: qd-999-2026)"
                value={newDoc.doc_id}
                onChange={(e) => setNewDoc({ ...newDoc, doc_id: e.target.value })}
                className="input-field bg-paper py-2"
              />
              <input
                required
                placeholder="Số hiệu (VD: 999/QĐ-DHN)"
                value={newDoc.so_hieu}
                onChange={(e) => setNewDoc({ ...newDoc, so_hieu: e.target.value })}
                className="input-field bg-paper py-2"
              />
              <input
                required
                placeholder="Tiêu đề văn bản"
                value={newDoc.title}
                onChange={(e) => setNewDoc({ ...newDoc, title: e.target.value })}
                className="input-field bg-paper py-2 sm:col-span-2"
              />
              <input
                required
                placeholder="Đường dẫn nguồn chính thức (http://daotao.hup.edu.vn/...)"
                value={newDoc.url_nguon}
                onChange={(e) => setNewDoc({ ...newDoc, url_nguon: e.target.value })}
                className="input-field bg-paper py-2 sm:col-span-2"
              />
              <input
                placeholder="Ngày ký (YYYY-MM-DD)"
                value={newDoc.ngay_ky}
                onChange={(e) => setNewDoc({ ...newDoc, ngay_ky: e.target.value })}
                className="input-field bg-paper py-2"
              />
              <input
                placeholder="Thay thế mã văn bản cũ (nếu có, VD: qd-537)"
                value={newDoc.supersedes_doc_id}
                onChange={(e) => setNewDoc({ ...newDoc, supersedes_doc_id: e.target.value })}
                className="input-field bg-paper py-2"
              />
              <div className="sm:col-span-2 flex justify-end gap-2">
                <button type="button" onClick={() => setShowAddDoc(false)} className="btn-outline py-2 px-4">Hủy</button>
                <button type="submit" className="btn-primary py-2 px-4">Lưu văn bản (Draft)</button>
              </div>
            </form>
          )}

          {/* Document Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {documents.map((d) => (
              <button
                key={d.doc_id}
                type="button"
                onClick={() => {
                  setSelectedDocId(selectedDocId === d.doc_id ? '' : d.doc_id);
                  setChunkStatusFilter('all');
                }}
                className={`text-left border p-3.5 transition-colors ${
                  selectedDocId === d.doc_id
                    ? 'border-2 border-red bg-red/5'
                    : 'border-ink/30 bg-paper hover:border-ink'
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-1">
                  <span className="font-mono text-[10px] font-bold text-ink">{d.doc_id}</span>
                  <span className="font-mono text-[10px] uppercase px-1.5 py-0.5 border border-ink/25">
                    {d.status}
                  </span>
                </div>
                <p className="font-serif font-bold text-sm text-ink line-clamp-2">{d.title}</p>
                <p className="font-mono text-[10px] text-ink-lighter mt-1.5">
                  Duyệt: {d.chunk_counts?.approved || 0} • Chờ duyệt: {d.chunk_counts?.draft || 0} • Cũ: {d.chunk_counts?.superseded || 0}
                </p>
              </button>
            ))}
          </div>

          {/* Chunk Filters */}
          <div className="flex flex-wrap items-center gap-3 pt-4 border-t border-ink/20">
            <span className="font-mono text-xs uppercase text-ink-lighter">Lọc đoạn:</span>
            {(['draft', 'approved', 'transitional', 'superseded', 'all'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setChunkStatusFilter(st)}
                className={`px-3 py-1.5 font-mono text-[11px] uppercase border ${
                  chunkStatusFilter === st
                    ? 'bg-ink text-paper border-ink'
                    : 'bg-paper text-ink-lighter border-ink/25'
                }`}
              >
                {st}
              </button>
            ))}
          </div>

          {/* Side-by-side OCR editor modal/panel */}
          {editingChunk && (
            <div className="border-2 border-ink bg-paper-light p-5 space-y-4 shadow-[5px_5px_0px_0px_#111]">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="font-mono text-[10px] uppercase text-red">KIỂM DUYỆT ĐOẠN: {editingChunk.id}</p>
                  <p className="font-mono text-xs text-ink-lighter">
                    {editingChunk.so_hieu} • Trang {editingChunk.trang_pdf ?? '-'} • Trạng thái: {editingChunk.status}
                  </p>
                </div>
                <button type="button" onClick={() => setEditingChunk(null)} className="btn-outline py-1 px-3 text-xs">
                  Đóng
                </button>
              </div>

              {Array.isArray(editingChunk.ocr_diffs) && editingChunk.ocr_diffs.length > 0 && (
                <div className="border border-red bg-red/5 p-3 space-y-1">
                  <p className="font-mono text-[10px] uppercase text-red font-bold">
                    Cảnh báo khác biệt giữa 2 lượt nhận diện bản chụp ({editingChunk.ocr_diffs.length}):
                  </p>
                  {editingChunk.ocr_diffs.map((df: any, i: number) => (
                    <p key={i} className="text-xs text-ink">
                      <span className="font-mono uppercase text-red">[{df.kind}]</span> {df.context}
                    </p>
                  ))}
                </div>
              )}

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="border border-ink/30 bg-white p-2 max-h-[520px] overflow-auto">
                  {editingChunk.page_image_path ? (
                    <img
                      src={editingChunk.page_image_path}
                      alt={`Trang ${editingChunk.trang_pdf}`}
                      className="w-full h-auto"
                    />
                  ) : (
                    <p className="p-6 text-xs text-ink-lighter text-center">Không có ảnh trang gốc cho đoạn này.</p>
                  )}
                </div>

                <div className="space-y-3 flex flex-col">
                  <input
                    type="text"
                    value={editDieu}
                    onChange={(e) => setEditDieu(e.target.value)}
                    placeholder="Số Điều / Mục (VD: Điều 11)"
                    className="input-field bg-paper py-2 text-xs font-mono"
                  />
                  <textarea
                    value={editText}
                    onChange={(e) => setEditText(e.target.value)}
                    rows={16}
                    className="input-field bg-paper p-3 text-xs font-mono leading-relaxed flex-1"
                  />
                  <div className="flex flex-wrap justify-end gap-2">
                    <button
                      type="button"
                      disabled={savingChunk}
                      onClick={() => handleSaveChunk('superseded')}
                      className="btn-outline text-xs py-2 px-3 text-red border-red"
                    >
                      Đánh dấu đã hết hiệu lực
                    </button>
                    <button
                      type="button"
                      disabled={savingChunk}
                      onClick={() => handleSaveChunk()}
                      className="btn-outline text-xs py-2 px-3"
                    >
                      Lưu nháp
                    </button>
                    <button
                      type="button"
                      disabled={savingChunk}
                      onClick={() => handleSaveChunk('approved')}
                      className="btn-primary text-xs py-2 px-4 inline-flex items-center gap-1.5"
                    >
                      <CheckCircle2 size={14} /> Lưu &amp; Phê duyệt
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Chunk List */}
          <div className="space-y-2">
            {chunks.length === 0 ? (
              <p className="text-xs text-ink-lighter py-6 text-center border border-dashed border-ink/25">
                Không có đoạn nào khớp bộ lọc hiện tại.
              </p>
            ) : (
              chunks.map((c) => (
                <div key={c.id} className="border border-ink/25 bg-paper p-3.5 flex items-start justify-between gap-4">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 mb-1">
                      <span className="font-mono text-[11px] font-bold text-ink">{c.id}</span>
                      <span className="font-mono text-[10px] px-1.5 py-0.5 border border-ink/25 uppercase">
                        {c.status}
                      </span>
                      {c.dieu && <span className="font-mono text-[10px] text-red">{c.dieu}</span>}
                      {c.trang_pdf && <span className="font-mono text-[10px] text-ink-lighter">Tr.{c.trang_pdf}</span>}
                      {Array.isArray(c.ocr_diffs) && c.ocr_diffs.length > 0 && (
                        <span className="font-mono text-[10px] px-1.5 py-0.5 bg-red text-paper">
                          {c.ocr_diffs.length} điểm cần đối chiếu
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-ink-light line-clamp-2">{c.content}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingChunk(c);
                      setEditText(c.content);
                      setEditDieu(c.dieu || '');
                    }}
                    className="btn-outline text-[11px] py-1.5 px-3 shrink-0 inline-flex items-center gap-1"
                  >
                    <Eye size={12} /> Đối chiếu &amp; Duyệt
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* TAB 3: CONFLICT NOTES */}
      {activeTab === 'conflicts' && (
        <div className="space-y-6">
          <form onSubmit={handleSaveConflict} className="border-2 border-ink bg-paper-light p-5 space-y-3 text-xs">
            <h2 className="font-serif font-bold text-base text-ink">Thêm / Cập nhật ghi chú mâu thuẫn</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                required
                placeholder="Slug (VD: han-phuc-khao-2026)"
                value={newConflict.slug}
                onChange={(e) => setNewConflict({ ...newConflict, slug: e.target.value })}
                className="input-field bg-paper py-2"
              />
              <input
                required
                placeholder="Tiêu đề mâu thuẫn"
                value={newConflict.title}
                onChange={(e) => setNewConflict({ ...newConflict, title: e.target.value })}
                className="input-field bg-paper py-2"
              />
              <input
                required
                placeholder="Từ khóa kích hoạt (phân cách dấu phẩy: phúc khảo, hạn phúc khảo)"
                value={newConflict.keywords}
                onChange={(e) => setNewConflict({ ...newConflict, keywords: e.target.value })}
                className="input-field bg-paper py-2"
              />
              <input
                placeholder="doc_id liên quan (VD: qd-1512, tb-phuckhao-2627)"
                value={newConflict.docIds}
                onChange={(e) => setNewConflict({ ...newConflict, docIds: e.target.value })}
                className="input-field bg-paper py-2"
              />
            </div>
            <textarea
              required
              rows={3}
              placeholder="Nội dung hướng dẫn cách trả lời cả hai mốc và khuyến nghị..."
              value={newConflict.noteText}
              onChange={(e) => setNewConflict({ ...newConflict, noteText: e.target.value })}
              className="input-field bg-paper p-2.5 w-full"
            />
            <button type="submit" className="btn-primary text-xs py-2 px-4">Lưu ghi chú mâu thuẫn</button>
          </form>

          <div className="space-y-3">
            {(overview?.conflict_notes || []).map((n: any) => (
              <div key={n.id} className="border border-ink bg-paper p-4 flex items-start justify-between gap-4">
                <div className="space-y-1 text-xs">
                  <p className="font-serif font-bold text-sm text-ink">{n.title}</p>
                  <p className="font-mono text-[10px] text-ink-lighter">
                    Docs: {(n.related_doc_ids || []).join(', ')} • Từ khóa: {(n.topic_keywords || []).join(', ')}
                  </p>
                  <p className="text-ink-light leading-relaxed">{n.note_text}</p>
                </div>
                <button
                  type="button"
                  onClick={() => handleDeleteConflict(n.id)}
                  className="p-2 border border-red/40 text-red hover:bg-red hover:text-paper"
                  aria-label="Xóa ghi chú"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 4: ADMIN TEST CONSOLE */}
      {activeTab === 'test' && (
        <div className="space-y-6 max-w-3xl">
          <div className="border-2 border-ink bg-paper-light p-5 space-y-4">
            <p className="text-xs text-ink-light">
              Khung hỏi thử <strong>không trừ lượt cá nhân</strong>, nhưng <strong>vẫn tính vào hạn mức AI trong ngày</strong> của hệ thống.
            </p>
            <form onSubmit={handleRunTest} className="space-y-3">
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-lighter" />
                  <input
                    type="text"
                    value={testQuestion}
                    onChange={(e) => setTestQuestion(e.target.value)}
                    placeholder="Nhập câu hỏi kiểm thử..."
                    className="input-field bg-paper pl-9 py-2.5 text-sm w-full"
                  />
                </div>
                <button type="submit" disabled={testLoading} className="btn-primary px-5 text-xs">
                  {testLoading ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
                  Chạy thử
                </button>
              </div>
              <label className="inline-flex items-center gap-2 text-xs text-ink cursor-pointer">
                <input
                  type="checkbox"
                  checked={testIncludeDraft}
                  onChange={(e) => setTestIncludeDraft(e.target.checked)}
                  className="accent-[#D43B2C]"
                />
                Bao gồm các đoạn bản chụp đang ở trạng thái <strong>nháp</strong> (chỉ để quản trị viên kiểm tra trước khi duyệt)
              </label>
            </form>
          </div>

          {testResult && (
            <div className="border-2 border-ink bg-paper p-5 space-y-3 text-xs">
              <div className="flex flex-wrap gap-2 font-mono text-[10px] uppercase">
                <span className="px-2 py-0.5 bg-ink text-paper">Trạng thái: {testResult.status}</span>
                {testResult.meta?.model_used && (
                  <span className="px-2 py-0.5 border border-ink">Mô hình: {testResult.meta.model_used}</span>
                )}
              </div>
              {testResult.message && <p className="text-sm text-ink whitespace-pre-line">{testResult.message}</p>}
              {testResult.claims.length > 0 && (
                <ul className="list-disc pl-5 space-y-1.5 text-sm text-ink">
                  {testResult.claims.map((c, i) => (
                    <li key={i}>
                      {c.text}{' '}
                      <span className="font-mono text-xs text-red">
                        {c.citationIndexes.map((idx) => `[${idx}]`).join('')}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
              {testResult.citations.length > 0 && (
                <div className="pt-3 border-t border-ink/20 space-y-1.5">
                  <p className="font-mono text-[10px] uppercase text-ink-lighter">Nguồn kiểm chứng ({testResult.citations.length}):</p>
                  {testResult.citations.map((cit) => (
                    <div key={cit.index} className="border border-ink/20 bg-paper-light p-2.5">
                      <p className="font-mono font-semibold text-ink">
                        [{cit.index}] {cit.so_hieu} • {cit.dieu || '-'} • Tr.{cit.trang_pdf ?? '-'} ({cit.status})
                      </p>
                      <p className="text-ink-light mt-1 italic">&ldquo;{cit.quote}&rdquo;</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </AdminShell>
  );
}
