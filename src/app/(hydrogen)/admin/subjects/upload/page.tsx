'use client';

import { useEffect, useState, useRef } from 'react';
import { useSession } from 'next-auth/react';
import { toast } from 'react-hot-toast';
import { getSubjects, uploadDocument } from '@/lib/supabase';
import { Subject, DocumentType } from '@/types/database';
import { useFileUploader } from '@/hooks/use-file-uploader';
import { AdminShell } from '@/components/admin/admin-shell';
import { isAdminRole } from '@/lib/auth-helpers';
import {
  buildCleanTitleFromFileName,
  buildFolderUploadPlans,
  inferDocumentTypeFromPath,
  type FolderSubjectMatchResult,
} from '@/lib/subject-folder-matcher';
import {
  Search,
  Upload,
  FileText,
  X,
  Check,
  BookOpen,
  Loader2,
  FolderUp,
  FolderOpen,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  RotateCcw,
  Trash2,
} from 'lucide-react';

type UploadMode = 'single' | 'folder';

interface BulkQueueItem {
  id: string;
  file: File;
  relativePath: string;
  title: string;
  documentType: DocumentType;
  typeManuallySet: boolean;
  status: 'pending' | 'uploading' | 'success' | 'error';
  errorMessage?: string;
}

interface BulkFolderGroup {
  id: string;
  folderName: string;
  match: FolderSubjectMatchResult;
  selectedSubjectId: string;
  items: BulkQueueItem[];
  skippedFiles: Array<{ name: string; reason: string }>;
}

const DOC_TYPE_OPTIONS: Array<{ value: DocumentType; label: string }> = [
  { value: 'EXAM', label: 'Đề thi' },
  { value: 'SLIDE', label: 'Bài giảng' },
  { value: 'TEXTBOOK', label: 'Giáo trình' },
  { value: 'OUTLINE', label: 'Đề cương' },
  { value: 'OTHER', label: 'Khác' },
];

function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export default function AdminSubjectUploadPage() {
  const { data: session, status } = useSession();
  const { uploads, uploadFile, clearUploads } = useFileUploader();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);

  const [mode, setMode] = useState<UploadMode>('single');
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [loadingSubjects, setLoadingSubjects] = useState(true);

  // Single-file upload state
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedSubject, setSelectedSubject] = useState<Subject | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [title, setTitle] = useState('');
  const [documentType, setDocumentType] = useState<DocumentType>('EXAM');
  const [academicYear, setAcademicYear] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Bulk folder upload state
  const [bulkDefaultType, setBulkDefaultType] = useState<DocumentType>('EXAM');
  const [bulkAutoInferType, setBulkAutoInferType] = useState(true);
  const [bulkAcademicYear, setBulkAcademicYear] = useState('');
  const [folderGroups, setFolderGroups] = useState<BulkFolderGroup[]>([]);
  const [bulkUploading, setBulkUploading] = useState(false);
  const [bulkCurrentItemId, setBulkCurrentItemId] = useState<string | null>(null);
  const [bulkSummary, setBulkSummary] = useState<{ total: number; done: number; failed: number } | null>(null);

  useEffect(() => {
    if (status === 'authenticated' && isAdminRole((session?.user as any)?.role)) {
      getSubjects()
        .then(setSubjects)
        .catch(() => toast.error('Không thể tải danh sách môn học'))
        .finally(() => setLoadingSubjects(false));
    }
  }, [status, session]);

  const filteredSubjects = subjects.filter(
    (s) =>
      s.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      s.code.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const latestUpload = uploads[uploads.length - 1];

  const handleFilePicked = (file: File | null) => {
    if (!file) return;
    setSelectedFile(file);
    if (!title.trim()) {
      const base = buildCleanTitleFromFileName(file.name);
      setTitle(base);
    }
  };

  const handleSubmitSingle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSubject || !selectedFile || !title.trim()) {
      toast.error('Vui lòng chọn môn học, tệp và điền tiêu đề');
      return;
    }
    setSubmitting(true);
    clearUploads();
    try {
      const uploadResult = await uploadFile(selectedFile);
      if (!uploadResult?.file_id) throw new Error('Tải tệp lên hệ thống lưu trữ thất bại');

      await uploadDocument({
        title: title.trim(),
        document_type: documentType,
        major_id: selectedSubject.major_id,
        subject_id: selectedSubject.id,
        subject_name: selectedSubject.name,
        academic_year: academicYear.trim() || null,
        storage_provider: 'telegram',
        file_path: uploadResult.file_id,
        file_name: uploadResult.file_name,
        file_size: uploadResult.file_size,
        mime_type: selectedFile.type || null,
        telegram_bot_index: uploadResult.telegram_bot_index || 1,
        status: 'APPROVED',
      });

      toast.success('Đã tải lên và phê duyệt tài liệu!');
      setSelectedFile(null);
      setTitle('');
      setAcademicYear('');
      if (fileInputRef.current) fileInputRef.current.value = '';
    } catch (err: any) {
      toast.error(err.message || 'Tải lên thất bại');
    } finally {
      setSubmitting(false);
    }
  };

  const handleFolderSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const rawFiles = Array.from(e.target.files || []);
    if (rawFiles.length === 0) return;

    const wrapped = rawFiles.map((file) => ({
      file,
      name: file.name,
      size: file.size,
      relativePath: (file as any).webkitRelativePath || file.name,
    }));

    const plans = buildFolderUploadPlans(wrapped, subjects);
    if (plans.length === 0) {
      toast.error('Thư mục không có tệp tài liệu nào.');
      if (folderInputRef.current) folderInputRef.current.value = '';
      return;
    }

    const builtGroups: BulkFolderGroup[] = plans.map((plan, gIdx) => ({
      id: `grp-${Date.now()}-${gIdx}`,
      folderName: plan.folderName,
      match: plan.match,
      selectedSubjectId: plan.match.subject?.id || '',
      items: plan.validFiles.map((wf, fIdx) => ({
        id: `item-${Date.now()}-${gIdx}-${fIdx}`,
        file: wf.file,
        relativePath: wf.relativePath,
        title: buildCleanTitleFromFileName(wf.name),
        documentType: bulkAutoInferType
          ? inferDocumentTypeFromPath(wf.relativePath, bulkDefaultType)
          : bulkDefaultType,
        typeManuallySet: false,
        status: 'pending',
      })),
      skippedFiles: plan.skippedFiles.map((sf) => ({
        name: sf.file.name,
        reason: sf.reason,
      })),
    }));

    setFolderGroups(builtGroups);
    setBulkSummary(null);

    const matchedCount = builtGroups.filter((g) => Boolean(g.selectedSubjectId)).length;
    const totalValid = builtGroups.reduce((sum, g) => sum + g.items.length, 0);
    if (matchedCount === builtGroups.length) {
      toast.success(`Đã nhận diện ${matchedCount} môn học với ${totalValid} tệp hợp lệ.`);
    } else {
      toast(
        `Đã quét ${totalValid} tệp (${matchedCount}/${builtGroups.length} thư mục khớp tự động). Kiểm tra các thư mục cần chọn môn.`,
        { icon: '⚠️' }
      );
    }

    if (folderInputRef.current) folderInputRef.current.value = '';
  };

  const applyDefaultTypeToBulk = (nextType: DocumentType, nextAutoInfer: boolean) => {
    setBulkDefaultType(nextType);
    setBulkAutoInferType(nextAutoInfer);
    setFolderGroups((prev) =>
      prev.map((g) => ({
        ...g,
        items: g.items.map((item) =>
          item.typeManuallySet || item.status === 'success'
            ? item
            : {
                ...item,
                documentType: nextAutoInfer
                  ? inferDocumentTypeFromPath(item.relativePath, nextType)
                  : nextType,
              }
        ),
      }))
    );
  };

  const updateGroupSubject = (groupId: string, subjectId: string) => {
    setFolderGroups((prev) =>
      prev.map((g) => (g.id === groupId ? { ...g, selectedSubjectId: subjectId } : g))
    );
  };

  const updateItemField = (
    groupId: string,
    itemId: string,
    patch: Partial<Pick<BulkQueueItem, 'title' | 'documentType' | 'typeManuallySet'>>
  ) => {
    setFolderGroups((prev) =>
      prev.map((g) =>
        g.id === groupId
          ? {
              ...g,
              items: g.items.map((it) => (it.id === itemId ? { ...it, ...patch } : it)),
            }
          : g
      )
    );
  };

  const removeItemFromGroup = (groupId: string, itemId: string) => {
    setFolderGroups((prev) =>
      prev
        .map((g) =>
          g.id === groupId ? { ...g, items: g.items.filter((it) => it.id !== itemId) } : g
        )
        .filter((g) => g.items.length > 0 || g.skippedFiles.length > 0)
    );
  };

  const removeGroup = (groupId: string) => {
    setFolderGroups((prev) => prev.filter((g) => g.id !== groupId));
  };

  const runBulkUpload = async (onlyFailed = false) => {
    const tasks: Array<{ groupId: string; subject: Subject; item: BulkQueueItem }> = [];
    for (const grp of folderGroups) {
      const subject = subjects.find((s) => s.id === grp.selectedSubjectId);
      if (!subject) continue;
      for (const item of grp.items) {
        if (onlyFailed ? item.status === 'error' : item.status === 'pending' || item.status === 'error') {
          tasks.push({ groupId: grp.id, subject, item });
        }
      }
    }

    if (tasks.length === 0) {
      toast.error('Không có tệp hợp lệ nào thuộc môn học đã khớp để tải lên.');
      return;
    }

    setBulkUploading(true);
    clearUploads();
    let doneCount = 0;
    let failedCount = 0;
    setBulkSummary({ total: tasks.length, done: 0, failed: 0 });

    const setItemStatus = (
      groupId: string,
      itemId: string,
      statusVal: BulkQueueItem['status'],
      errorMessage?: string
    ) => {
      setFolderGroups((prev) =>
        prev.map((g) =>
          g.id === groupId
            ? {
                ...g,
                items: g.items.map((it) =>
                  it.id === itemId ? { ...it, status: statusVal, errorMessage } : it
                ),
              }
            : g
        )
      );
    };

    for (const task of tasks) {
      setBulkCurrentItemId(task.item.id);
      setItemStatus(task.groupId, task.item.id, 'uploading', undefined);

      try {
        const cleanTitle = task.item.title.trim() || buildCleanTitleFromFileName(task.item.file.name);
        const uploadResult = await uploadFile(task.item.file);
        if (!uploadResult?.file_id) {
          throw new Error('Tải tệp lên hệ thống lưu trữ thất bại');
        }

        await uploadDocument({
          title: cleanTitle,
          document_type: task.item.documentType,
          major_id: task.subject.major_id,
          subject_id: task.subject.id,
          subject_name: task.subject.name,
          academic_year: bulkAcademicYear.trim() || null,
          storage_provider: 'telegram',
          file_path: uploadResult.file_id,
          file_name: uploadResult.file_name,
          file_size: uploadResult.file_size,
          mime_type: task.item.file.type || null,
          telegram_bot_index: uploadResult.telegram_bot_index || 1,
          status: 'APPROVED',
        });

        doneCount += 1;
        setItemStatus(task.groupId, task.item.id, 'success', undefined);
      } catch (err: any) {
        failedCount += 1;
        setItemStatus(
          task.groupId,
          task.item.id,
          'error',
          err?.message || 'Tải lên thất bại'
        );
      }

      setBulkSummary({ total: tasks.length, done: doneCount, failed: failedCount });
    }

    setBulkCurrentItemId(null);
    setBulkUploading(false);

    if (failedCount === 0) {
      toast.success(`Đã tải lên và phê duyệt thành công toàn bộ ${doneCount} tài liệu!`);
    } else {
      toast.error(`Hoàn tất: ${doneCount} thành công, ${failedCount} tệp gặp lỗi.`);
    }
  };

  const readyToUploadCount = folderGroups.reduce((sum, g) => {
    if (!g.selectedSubjectId) return sum;
    return sum + g.items.filter((i) => i.status === 'pending' || i.status === 'error').length;
  }, 0);

  const failedItemsCount = folderGroups.reduce(
    (sum, g) => sum + g.items.filter((i) => i.status === 'error').length,
    0
  );

  const succeededItemsCount = folderGroups.reduce(
    (sum, g) => sum + g.items.filter((i) => i.status === 'success').length,
    0
  );

  const unmatchedGroupsCount = folderGroups.filter((g) => !g.selectedSubjectId).length;

  return (
    <AdminShell
      eyebrow="NỘI DUNG HỌC THUẬT"
      title="Tải lên tài liệu môn học"
      description="Đăng tải tài liệu được phê duyệt sẵn trực tiếp vào từng môn học hoặc tải lên hàng loạt theo tên thư mục kèm mã môn."
    >
      {/* Mode Switcher Tabs */}
      <div className="flex flex-wrap border-b-2 border-ink mb-6 gap-1">
        <button
          type="button"
          onClick={() => setMode('single')}
          disabled={bulkUploading}
          className={`px-5 py-3 font-mono text-xs uppercase tracking-[0.12em] inline-flex items-center gap-2 border-b-2 -mb-[2px] transition-colors disabled:opacity-50 ${
            mode === 'single'
              ? 'border-red text-ink bg-paper-light font-semibold'
              : 'border-transparent text-ink-lighter hover:text-ink'
          }`}
        >
          <Upload size={14} className={mode === 'single' ? 'text-red' : ''} />
          Tải lên từng tệp
        </button>
        <button
          type="button"
          onClick={() => setMode('folder')}
          disabled={submitting}
          className={`px-5 py-3 font-mono text-xs uppercase tracking-[0.12em] inline-flex items-center gap-2 border-b-2 -mb-[2px] transition-colors disabled:opacity-50 ${
            mode === 'folder'
              ? 'border-red text-ink bg-paper-light font-semibold'
              : 'border-transparent text-ink-lighter hover:text-ink'
          }`}
        >
          <FolderUp size={14} className={mode === 'folder' ? 'text-red' : ''} />
          Tải lên hàng loạt theo thư mục
        </button>
      </div>

      {mode === 'single' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Step 01: Subject Picker */}
          <section className="lg:col-span-5 border-2 border-ink bg-paper">
            <div className="px-5 py-4 border-b border-ink bg-paper-light flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="font-mono text-meta text-red font-semibold">01</span>
                <span className="font-mono text-meta uppercase tracking-[0.14em] text-ink">
                  Chọn môn học
                </span>
              </div>
              <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink-lighter">
                {filteredSubjects.length} môn
              </span>
            </div>

            <div className="p-4 border-b border-ink/20">
              <div className="relative">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-lighter pointer-events-none" size={15} />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full border border-ink/30 bg-paper-light/60 pl-10 pr-4 py-2.5 text-body-sm text-ink placeholder:text-ink-muted focus:border-ink focus:bg-paper focus:outline-none"
                  placeholder="Tìm theo tên hoặc mã môn..."
                />
              </div>
            </div>

            <div className="max-h-[460px] overflow-y-auto divide-y divide-ink/15">
              {loadingSubjects ? (
                <div className="py-12 flex justify-center">
                  <Loader2 size={22} className="animate-spin text-ink-lighter" />
                </div>
              ) : filteredSubjects.length === 0 ? (
                <div className="py-12 px-4 text-center">
                  <p className="font-sans text-body-sm text-ink-lighter">Không tìm thấy môn học phù hợp.</p>
                </div>
              ) : (
                filteredSubjects.map((subject) => {
                  const isSelected = selectedSubject?.id === subject.id;
                  return (
                    <button
                      key={subject.id}
                      type="button"
                      onClick={() => setSelectedSubject(subject)}
                      className={`w-full text-left px-5 py-3.5 transition-colors flex items-center justify-between gap-3 ${
                        isSelected ? 'bg-ink text-paper' : 'hover:bg-paper-light text-ink'
                      }`}
                    >
                      <div className="min-w-0">
                        <p
                          className={`font-mono text-[10px] uppercase tracking-[0.12em] ${
                            isSelected ? 'text-red-light' : 'text-ink-lighter'
                          }`}
                        >
                          {subject.code} &bull; {subject.credits} tín chỉ
                        </p>
                        <p className="font-serif font-bold text-body-sm truncate mt-0.5">{subject.name}</p>
                      </div>
                      {isSelected && <Check size={16} className="text-red-light shrink-0" />}
                    </button>
                  );
                })
              )}
            </div>
          </section>

          {/* Step 02: Upload Form */}
          <section className="lg:col-span-7">
            {selectedSubject ? (
              <div className="border-2 border-ink bg-paper shadow-[6px_6px_0px_0px_#111]">
                <div className="px-6 py-4 border-b border-ink bg-paper-light flex items-center justify-between gap-4">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-meta text-red font-semibold">02</span>
                    <span className="font-mono text-meta uppercase tracking-[0.14em] text-ink">
                      Thông tin &amp; Tệp tải lên
                    </span>
                  </div>
                  <span className="px-2 py-0.5 border border-green-700/40 bg-green-100 text-green-900 font-mono text-[10px] uppercase tracking-[0.12em]">
                    Tự động duyệt
                  </span>
                </div>

                <form onSubmit={handleSubmitSingle} className="p-6 md:p-7 space-y-6">
                  {/* Selected subject pill */}
                  <div className="border border-ink bg-paper-light p-4 flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-lighter">
                        Môn học đã chọn &bull; {selectedSubject.code}
                      </p>
                      <p className="font-serif text-heading-4 font-bold text-ink truncate mt-0.5">
                        {selectedSubject.name}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedSubject(null)}
                      className="font-mono text-meta uppercase tracking-[0.12em] text-red hover:underline shrink-0"
                    >
                      Đổi môn
                    </button>
                  </div>

                  {/* Dropzone */}
                  <div className="space-y-1.5">
                    <label className="label-mono block">Tệp tài liệu *</label>
                    <div
                      onDragOver={(e) => {
                        e.preventDefault();
                        setDragOver(true);
                      }}
                      onDragLeave={() => setDragOver(false)}
                      onDrop={(e) => {
                        e.preventDefault();
                        setDragOver(false);
                        handleFilePicked(e.dataTransfer.files?.[0] || null);
                      }}
                      onClick={() => fileInputRef.current?.click()}
                      className={`border-2 border-dashed p-6 text-center transition-colors cursor-pointer ${
                        dragOver
                          ? 'border-red bg-red/5'
                          : selectedFile
                            ? 'border-ink bg-paper-light'
                            : 'border-ink/35 hover:border-ink hover:bg-paper-light/60'
                      }`}
                    >
                      {selectedFile ? (
                        <div className="flex items-center justify-between gap-4 text-left">
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="w-10 h-10 border border-ink bg-paper flex items-center justify-center shrink-0">
                              <FileText size={18} className="text-red" />
                            </div>
                            <div className="min-w-0">
                              <p className="font-serif font-bold text-body-sm text-ink truncate">
                                {selectedFile.name}
                              </p>
                              <p className="font-mono text-[11px] text-ink-lighter">
                                {formatBytes(selectedFile.size)}
                              </p>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedFile(null);
                              if (fileInputRef.current) fileInputRef.current.value = '';
                            }}
                            className="p-1.5 border border-ink/30 text-ink-lighter hover:border-red hover:text-red"
                            aria-label="Bỏ chọn tệp"
                          >
                            <X size={15} />
                          </button>
                        </div>
                      ) : (
                        <div className="py-2">
                          <Upload size={26} className="mx-auto text-ink-lighter mb-2" strokeWidth={1.5} />
                          <p className="font-serif font-bold text-body-sm text-ink">
                            Kéo thả tệp vào đây hoặc nhấn để chọn
                          </p>
                          <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink-lighter mt-1">
                            PDF, DOC, DOCX, PPT, PPTX, XLS, XLSX, JPG, PNG, MP4, MP3
                          </p>
                        </div>
                      )}
                      <input
                        ref={fileInputRef}
                        type="file"
                        onChange={(e) => handleFilePicked(e.target.files?.[0] || null)}
                        className="hidden"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="label-mono block">Tiêu đề tài liệu *</label>
                    <input
                      type="text"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      className="input-field"
                      placeholder="VD: Đề thi cuối kỳ Dược lý 1 - K76"
                      required
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <label className="label-mono block">Loại tài liệu</label>
                      <select
                        value={documentType}
                        onChange={(e) => setDocumentType(e.target.value as DocumentType)}
                        className="select-field"
                      >
                        {DOC_TYPE_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-1.5">
                      <label className="label-mono block">Năm học</label>
                      <input
                        type="text"
                        value={academicYear}
                        onChange={(e) => setAcademicYear(e.target.value)}
                        className="input-field"
                        placeholder="VD: 2024-2025"
                      />
                    </div>
                  </div>

                  {/* Live upload progress */}
                  {submitting && latestUpload && (
                    <div className="border border-ink bg-paper-light p-4 space-y-2">
                      <div className="flex items-center justify-between font-mono text-[11px] uppercase tracking-[0.1em]">
                        <span className="text-ink truncate">{latestUpload.message || 'Đang tải tệp lên...'}</span>
                        <span className="text-red font-semibold">{latestUpload.progress}%</span>
                      </div>
                      <div className="w-full h-2 bg-ink/10 overflow-hidden">
                        <div
                          className="h-full bg-red transition-all duration-200"
                          style={{ width: `${latestUpload.progress}%` }}
                        />
                      </div>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={submitting || !selectedFile || !title.trim()}
                    className="btn-primary w-full disabled:opacity-50"
                  >
                    {submitting ? <Loader2 size={16} className="animate-spin" /> : <Upload size={16} />}
                    {submitting ? 'Đang tải lên & lưu...' : 'Tải lên & Phê duyệt ngay'}
                  </button>
                </form>
              </div>
            ) : (
              <div className="border-2 border-dashed border-ink/25 bg-paper py-24 px-8 text-center">
                <BookOpen size={40} strokeWidth={1.3} className="mx-auto text-ink-lighter/40 mb-4" />
                <h3 className="font-serif text-heading-4 font-bold text-ink">Chưa chọn môn học</h3>
                <p className="font-sans text-body-sm text-ink-lighter mt-1 max-w-sm mx-auto">
                  Vui lòng chọn một môn học ở cột bên trái để bắt đầu tải lên tài liệu đã duyệt.
                </p>
              </div>
            )}
          </section>
        </div>
      ) : (
        /* BULK FOLDER UPLOAD MODE */
        <div className="space-y-6">
          {/* Folder Picker + Naming Convention Card */}
          <div className="border-2 border-ink bg-paper shadow-[6px_6px_0px_0px_#111] p-6 space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-ink/20 pb-4">
              <div className="space-y-1">
                <p className="font-mono text-xs uppercase tracking-[0.12em] text-red">
                  TỰ ĐỘNG KHỚP TÊN MÔN &amp; MÃ MÔN
                </p>
                <h2 className="font-serif text-xl font-bold text-ink">
                  Chọn thư mục tài liệu môn học
                </h2>
                <p className="font-sans text-body-sm text-ink-light leading-relaxed max-w-3xl">
                  Đặt tên thư mục theo mẫu{' '}
                  <strong className="text-ink">Tên môn học - Mã_môn</strong> (ví dụ:{' '}
                  <code className="font-mono text-xs px-1.5 py-0.5 border border-ink/25 bg-paper-light">
                    Chủ nghĩa xã hội khoa học - DHA0812052
                  </code>
                  ). Bạn có thể chọn trực tiếp <strong>1 thư mục môn học</strong> hoặc <strong>1 thư mục lớn</strong> chứa nhiều thư mục môn học bên trong.
                </p>
              </div>
              <span className="px-2.5 py-1 border border-green-700/40 bg-green-100 text-green-900 font-mono text-xs uppercase tracking-[0.1em] shrink-0">
                Tự động duyệt
              </span>
            </div>

            {/* Default Batch Settings */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
              <div className="space-y-1.5">
                <label className="label-mono block">Loại tài liệu mặc định</label>
                <select
                  value={bulkDefaultType}
                  disabled={bulkUploading}
                  onChange={(e) =>
                    applyDefaultTypeToBulk(e.target.value as DocumentType, bulkAutoInferType)
                  }
                  className="select-field bg-paper"
                >
                  {DOC_TYPE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="label-mono block">Năm học chung (tùy chọn)</label>
                <input
                  type="text"
                  value={bulkAcademicYear}
                  disabled={bulkUploading}
                  onChange={(e) => setBulkAcademicYear(e.target.value)}
                  className="input-field bg-paper"
                  placeholder="VD: 2025-2026"
                />
              </div>

              <div className="pb-1">
                <label className="inline-flex items-center gap-2.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={bulkAutoInferType}
                    disabled={bulkUploading}
                    onChange={(e) => applyDefaultTypeToBulk(bulkDefaultType, e.target.checked)}
                    className="w-4 h-4 accent-[#D43B2C]"
                  />
                  <span className="font-sans text-sm text-ink">
                    Tự đoán loại tài liệu từ tên tệp / thư mục con
                  </span>
                </label>
              </div>
            </div>

            {/* Folder Picker Trigger */}
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                disabled={loadingSubjects || bulkUploading}
                onClick={() => folderInputRef.current?.click()}
                className="btn-primary text-xs py-3 px-6 inline-flex items-center gap-2 disabled:opacity-50"
              >
                {loadingSubjects ? (
                  <Loader2 size={16} className="animate-spin" />
                ) : (
                  <FolderOpen size={16} />
                )}
                {loadingSubjects
                  ? 'Đang tải danh sách môn...'
                  : folderGroups.length > 0
                    ? 'Chọn thư mục khác'
                    : 'Chọn thư mục để tải lên'}
              </button>

              {folderGroups.length > 0 && !bulkUploading && (
                <button
                  type="button"
                  onClick={() => {
                    setFolderGroups([]);
                    setBulkSummary(null);
                    clearUploads();
                  }}
                  className="btn-outline text-xs py-3 px-4 inline-flex items-center gap-1.5"
                >
                  <Trash2 size={14} /> Xóa danh sách
                </button>
              )}

              <span className="font-mono text-xs text-ink-lighter">
                Hệ thống hiện có {subjects.length} môn học • Hỗ trợ PDF, DOC/DOCX, PPT/PPTX, XLS/XLSX, JPG, PNG, MP4, MP3 (tối đa 500 MB/tệp)
              </span>
            </div>

            <input
              ref={folderInputRef}
              type="file"
              multiple
              {...({ webkitdirectory: '', directory: '' } as any)}
              onChange={handleFolderSelected}
              className="hidden"
            />
          </div>

          {/* Overall Bulk Progress Banner */}
          {bulkSummary && (
            <div className="border-2 border-ink bg-paper-light p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-serif font-bold text-base text-ink">
                  {bulkUploading
                    ? `Đang tải lên hàng loạt (${bulkSummary.done + bulkSummary.failed}/${bulkSummary.total} tệp)...`
                    : `Hoàn tất tải lên: ${bulkSummary.done}/${bulkSummary.total} thành công${
                        bulkSummary.failed > 0 ? ` • ${bulkSummary.failed} lỗi` : ''
                      }`}
                </p>
                <span className="font-mono text-xs font-semibold text-red">
                  {Math.round(((bulkSummary.done + bulkSummary.failed) / Math.max(1, bulkSummary.total)) * 100)}%
                </span>
              </div>
              <div className="w-full h-2.5 bg-ink/10 overflow-hidden">
                <div
                  className="h-full bg-red transition-all duration-200"
                  style={{
                    width: `${Math.round(
                      ((bulkSummary.done + bulkSummary.failed) / Math.max(1, bulkSummary.total)) * 100
                    )}%`,
                  }}
                />
              </div>
              {bulkUploading && latestUpload && (
                <p className="font-mono text-xs text-ink-lighter truncate">
                  Đang xử lý: <strong className="text-ink">{latestUpload.fileName}</strong> —{' '}
                  {latestUpload.message || `${latestUpload.progress}%`}
                </p>
              )}
            </div>
          )}

          {/* Folder Groups Preview & Editable Queue */}
          {folderGroups.length > 0 ? (
            <div className="space-y-5">
              {folderGroups.map((group) => {
                const resolvedSubject = subjects.find((s) => s.id === group.selectedSubjectId) || null;
                const isExact =
                  group.match.status === 'matched' &&
                  group.selectedSubjectId === group.match.subject?.id &&
                  group.match.confidence === 'exact_name_and_code';

                return (
                  <section
                    key={group.id}
                    className="border-2 border-ink bg-paper shadow-[4px_4px_0px_0px_#111]"
                  >
                    {/* Group Header: Folder Name + Matched Subject */}
                    <div className="px-5 py-4 border-b-2 border-ink bg-paper-light space-y-3">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <FolderOpen size={17} className="text-red shrink-0" />
                            <h3 className="font-serif font-bold text-lg text-ink break-words">
                              {group.folderName}
                            </h3>
                            {resolvedSubject ? (
                              <span className="font-mono text-xs px-2 py-0.5 border border-emerald-700/40 bg-emerald-50 text-emerald-900">
                                {isExact ? 'Khớp tên & mã môn' : 'Đã chọn môn học'}
                              </span>
                            ) : (
                              <span className="font-mono text-xs px-2 py-0.5 border border-red bg-red/10 text-red font-semibold">
                                {group.match.status === 'ambiguous'
                                  ? 'Trùng tên — cần chọn mã môn'
                                  : 'Chưa khớp môn học'}
                              </span>
                            )}
                          </div>
                          <p className="font-mono text-xs text-ink-lighter">
                            {group.items.length} tệp hợp lệ
                            {group.skippedFiles.length > 0
                              ? ` • ${group.skippedFiles.length} tệp bị bỏ qua`
                              : ''}
                          </p>
                        </div>

                        {!bulkUploading && (
                          <button
                            type="button"
                            onClick={() => removeGroup(group.id)}
                            aria-label="Xóa thư mục này khỏi danh sách"
                            className="p-2 border border-ink/30 bg-paper text-ink-lighter hover:border-red hover:text-red transition-colors"
                          >
                            <X size={15} />
                          </button>
                        )}
                      </div>

                      {/* Warning if ambiguous / unmatched / name differs */}
                      {group.match.warning && !isExact && (
                        <div className="border border-amber-700/50 bg-amber-50 px-3.5 py-2.5 flex items-start gap-2 text-xs text-ink">
                          <AlertTriangle size={15} className="text-amber-700 shrink-0 mt-0.5" />
                          <span>{group.match.warning}</span>
                        </div>
                      )}

                      {/* Target Subject Selector (pre-filled when matched, editable for override/disambiguation) */}
                      <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3 pt-1">
                        <label className="font-mono text-xs uppercase tracking-[0.1em] text-ink-lighter shrink-0">
                          Môn học đích:
                        </label>
                        <select
                          value={group.selectedSubjectId}
                          disabled={bulkUploading}
                          onChange={(e) => updateGroupSubject(group.id, e.target.value)}
                          className={`select-field py-2 text-sm flex-1 bg-paper ${
                            !group.selectedSubjectId ? 'border-red' : ''
                          }`}
                        >
                          <option value="">-- Chọn môn học & mã môn trong cơ sở dữ liệu --</option>
                          {group.match.candidates.length > 1 && (
                            <optgroup label="Môn gợi ý trùng tên">
                              {group.match.candidates.map((s) => (
                                <option key={`cand-${s.id}`} value={s.id}>
                                  {s.code} — {s.name}
                                </option>
                              ))}
                            </optgroup>
                          )}
                          <optgroup label="Toàn bộ môn học">
                            {subjects.map((s) => (
                              <option key={s.id} value={s.id}>
                                {s.code} — {s.name}
                              </option>
                            ))}
                          </optgroup>
                        </select>
                      </div>
                    </div>

                    {/* Skipped files summary */}
                    {group.skippedFiles.length > 0 && (
                      <div className="px-5 py-3 border-b border-ink/20 bg-amber-50/60 text-xs text-ink-light space-y-1">
                        <p className="font-mono uppercase text-amber-900 font-semibold">
                          Bỏ qua {group.skippedFiles.length} tệp không hợp lệ:
                        </p>
                        <div className="flex flex-wrap gap-2">
                          {group.skippedFiles.map((sf, idx) => (
                            <span
                              key={`${sf.name}-${idx}`}
                              className="px-2 py-0.5 border border-amber-700/30 bg-paper text-ink"
                            >
                              {sf.name} ({sf.reason})
                            </span>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Files Table / List */}
                    <div className="divide-y divide-ink/15 max-h-[420px] overflow-y-auto">
                      {group.items.length === 0 ? (
                        <p className="p-6 text-center text-sm text-ink-lighter">
                          Không có tệp hợp lệ nào trong thư mục này.
                        </p>
                      ) : (
                        group.items.map((item) => {
                          const isCurrent = bulkCurrentItemId === item.id;
                          return (
                            <div
                              key={item.id}
                              className={`px-5 py-3 flex flex-col md:flex-row md:items-center gap-3 ${
                                item.status === 'success'
                                  ? 'bg-emerald-50/40'
                                  : item.status === 'error'
                                    ? 'bg-red/5'
                                    : isCurrent
                                      ? 'bg-paper-light'
                                      : 'bg-paper'
                              }`}
                            >
                              {/* Status Icon */}
                              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                                <div className="shrink-0">
                                  {item.status === 'uploading' ? (
                                    <Loader2 size={18} className="animate-spin text-red" />
                                  ) : item.status === 'success' ? (
                                    <CheckCircle2 size={18} className="text-emerald-700" />
                                  ) : item.status === 'error' ? (
                                    <XCircle size={18} className="text-red" />
                                  ) : (
                                    <FileText size={18} className="text-ink-lighter" />
                                  )}
                                </div>

                                <div className="min-w-0 flex-1 space-y-1">
                                  <input
                                    type="text"
                                    value={item.title}
                                    disabled={bulkUploading || item.status === 'success'}
                                    onChange={(e) =>
                                      updateItemField(group.id, item.id, { title: e.target.value })
                                    }
                                    className="w-full border border-ink/25 bg-paper px-2.5 py-1.5 text-sm font-medium text-ink focus:border-ink focus:outline-none disabled:opacity-70"
                                    placeholder="Tiêu đề tài liệu"
                                  />
                                  <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 font-mono text-xs text-ink-lighter">
                                    <span className="truncate max-w-[320px]">{item.relativePath}</span>
                                    <span>{formatBytes(item.file.size)}</span>
                                    {isCurrent && latestUpload && (
                                      <span className="text-red font-semibold">
                                        {latestUpload.progress}%
                                      </span>
                                    )}
                                    {item.errorMessage && (
                                      <span className="text-red font-semibold">
                                        Lỗi: {item.errorMessage}
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </div>

                              {/* Per-file DocumentType + Remove */}
                              <div className="flex items-center gap-2 shrink-0">
                                <select
                                  value={item.documentType}
                                  disabled={bulkUploading || item.status === 'success'}
                                  onChange={(e) =>
                                    updateItemField(group.id, item.id, {
                                      documentType: e.target.value as DocumentType,
                                      typeManuallySet: true,
                                    })
                                  }
                                  className="select-field py-1.5 px-2.5 text-xs bg-paper w-36 disabled:opacity-70"
                                >
                                  {DOC_TYPE_OPTIONS.map((opt) => (
                                    <option key={opt.value} value={opt.value}>
                                      {opt.label}
                                    </option>
                                  ))}
                                </select>

                                {!bulkUploading && item.status !== 'success' && (
                                  <button
                                    type="button"
                                    onClick={() => removeItemFromGroup(group.id, item.id)}
                                    aria-label="Bỏ tệp này"
                                    className="p-2 border border-ink/25 bg-paper text-ink-lighter hover:border-red hover:text-red"
                                  >
                                    <X size={14} />
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                  </section>
                );
              })}

              {/* Sticky-style Batch Submit Footer */}
              <div className="border-2 border-ink bg-paper-light p-5 flex flex-wrap items-center justify-between gap-4">
                <div className="space-y-0.5 text-sm text-ink">
                  <p className="font-serif font-bold text-base">
                    Sẵn sàng tải lên: <span className="text-red">{readyToUploadCount}</span> tệp
                    {succeededItemsCount > 0 && (
                      <span className="text-emerald-700 ml-2">
                        • Đã xong: {succeededItemsCount}
                      </span>
                    )}
                  </p>
                  {unmatchedGroupsCount > 0 && (
                    <p className="text-xs text-red">
                      Còn {unmatchedGroupsCount} thư mục chưa chọn môn học đích (sẽ chưa được tải lên cho đến khi chọn môn).
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  {failedItemsCount > 0 && !bulkUploading && (
                    <button
                      type="button"
                      onClick={() => runBulkUpload(true)}
                      className="btn-outline text-xs py-3 px-4 inline-flex items-center gap-1.5"
                    >
                      <RotateCcw size={14} /> Thử lại {failedItemsCount} tệp lỗi
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={bulkUploading || readyToUploadCount === 0}
                    onClick={() => runBulkUpload(false)}
                    className="btn-primary text-xs py-3 px-6 inline-flex items-center gap-2 disabled:opacity-50"
                  >
                    {bulkUploading ? (
                      <Loader2 size={16} className="animate-spin" />
                    ) : (
                      <Upload size={16} />
                    )}
                    {bulkUploading
                      ? 'Đang tải lên hàng loạt...'
                      : `Tải lên & Phê duyệt (${readyToUploadCount} tệp)`}
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div
              onClick={() => !loadingSubjects && folderInputRef.current?.click()}
              className="border-2 border-dashed border-ink/30 hover:border-ink hover:bg-paper-light/60 transition-colors cursor-pointer bg-paper py-16 px-8 text-center"
            >
              <FolderUp size={42} strokeWidth={1.3} className="mx-auto text-ink-lighter mb-3" />
              <h3 className="font-serif text-heading-4 font-bold text-ink">
                Nhấn để chọn thư mục môn học từ máy tính
              </h3>
              <p className="font-sans text-body-sm text-ink-lighter mt-1.5 max-w-lg mx-auto">
                Ví dụ thư mục <strong className="text-ink">Chủ nghĩa xã hội khoa học - DHA0812052</strong> sẽ tự động khớp đúng môn và mã môn, sau đó tải toàn bộ tài liệu bên trong lên và phê duyệt ngay.
              </p>
            </div>
          )}
        </div>
      )}
    </AdminShell>
  );
}
