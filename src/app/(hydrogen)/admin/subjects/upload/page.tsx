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
  Search,
  Upload,
  FileText,
  X,
  Check,
  BookOpen,
  Loader2,
} from 'lucide-react';

export default function AdminSubjectUploadPage() {
  const { data: session, status } = useSession();
  const { uploads, uploadFile, clearUploads } = useFileUploader();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [loadingSubjects, setLoadingSubjects] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedSubject, setSelectedSubject] = useState<Subject | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [title, setTitle] = useState('');
  const [documentType, setDocumentType] = useState<DocumentType>('EXAM');
  const [academicYear, setAcademicYear] = useState('');
  const [submitting, setSubmitting] = useState(false);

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
      const base = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ');
      setTitle(base);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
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

  return (
    <AdminShell
      eyebrow="NỘI DUNG HỌC THUẬT"
      title="Tải lên tài liệu môn học"
      description="Đăng tải tài liệu được phê duyệt sẵn trực tiếp vào từng môn học trong chương trình đào tạo HUP."
    >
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

              <form onSubmit={handleSubmit} className="p-6 md:p-7 space-y-6">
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
                              {(selectedFile.size / (1024 * 1024)).toFixed(2)} MB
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
                      <option value="EXAM">Đề thi</option>
                      <option value="SLIDE">Bài giảng</option>
                      <option value="TEXTBOOK">Giáo trình</option>
                      <option value="OUTLINE">Đề cương</option>
                      <option value="OTHER">Khác</option>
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
    </AdminShell>
  );
}
