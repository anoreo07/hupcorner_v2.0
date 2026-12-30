'use client';

import { useState, useRef, useEffect } from 'react';
import { useSession } from 'next-auth/react';
import { Dialog } from '@/components/ui/dialog';
import { useUploadModal, useBackgroundUpload, notifyNotificationsRefresh } from '@/hooks/use-upload-modal';
import { isPharmacyOrAdmin } from '@/lib/auth-helpers';
import { uploadFileWithChunking, needsChunking, calculateChunks } from '@/utils/file-chunking';
import { uploadDocument, getMajors, getSubjects } from '@/lib/supabase';
import { Upload, File as FileIcon, X, Check, Loader2, Search, BookOpen, Video, ArrowLeft, Image, Archive } from 'lucide-react';
import type { DocumentType, Major, Subject } from '@/types/database';
import JSZip from 'jszip';
import { PDFDocument } from 'pdf-lib';
import { UploadGuideModal } from '@/components/ui/UploadGuideModal';
import toast from 'react-hot-toast';

type Step = 'choose' | 'document-form' | 'video-form' | 'done';

const DESC_MAX_LENGTH = 150;
const MAX_UPLOAD_SIZE_BYTES = 500 * 1024 * 1024; // 500MB
const ALLOWED_EXTENSIONS = new Set([
  '.pdf',
  '.doc',
  '.docx',
  '.xls',
  '.xlsx',
  '.ppt',
  '.pptx',
  '.jpg',
  '.jpeg',
  '.png',
  '.webp',
  '.gif',
  '.zip',
  '.rar',
  '.txt',
]);

function validateSelectedFiles(files: File[]): string | null {
  let totalSize = 0;
  for (const file of files) {
    if (file.size === 0) {
      return `Tệp "${file.name}" bị rỗng (0 byte), vui lòng chọn tệp khác.`;
    }
    const lastDot = file.name.lastIndexOf('.');
    const ext = lastDot > 0 ? file.name.slice(lastDot).toLowerCase() : '';
    if (!ext || !ALLOWED_EXTENSIONS.has(ext)) {
      return `Loại tệp "${ext || file.name}" không phù hợp. Hệ thống hỗ trợ: PDF, Word, Excel, PowerPoint, ảnh (JPG/PNG/WEBP/GIF), ZIP, RAR, TXT.`;
    }
    if (file.size > MAX_UPLOAD_SIZE_BYTES) {
      return `Dung lượng tệp "${file.name}" quá cao (${(file.size / 1024 / 1024).toFixed(1)} MB). Giới hạn tối đa là 500 MB.`;
    }
    totalSize += file.size;
  }
  if (totalSize > MAX_UPLOAD_SIZE_BYTES) {
    return `Tổng dung lượng các tệp quá cao (${(totalSize / 1024 / 1024).toFixed(1)} MB). Giới hạn tối đa là 500 MB.`;
  }
  return null;
}

function isValidAcademicYear(value: string): boolean {
  const match = value.match(/^(\d{4})-(\d{4})$/);
  if (!match) return false;
  const start = parseInt(match[1], 10);
  const end = parseInt(match[2], 10);
  return end === start + 1;
}

function isValidYoutubeUrl(value: string): boolean {
  try {
    const parsed = new URL(value.trim());
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
    const host = parsed.hostname.toLowerCase();
    if (host === 'youtu.be') return parsed.pathname.length > 1;
    if (host === 'youtube.com' || host === 'www.youtube.com' || host === 'm.youtube.com') {
      if (parsed.pathname === '/watch') return Boolean(parsed.searchParams.get('v'));
      return /^\/(shorts|embed|live)\/[^/?#]+/.test(parsed.pathname);
    }
    return false;
  } catch {
    return false;
  }
}

export function UploadModal() {
  const { data: session } = useSession();
  const user = session?.user as any;
  const isLoggedIn = !!user;
  const role = user?.role;
  const isPharmacyStudent = isPharmacyOrAdmin(role);
  const { isOpen, closeModal, uploadType } = useUploadModal();
  const { updateBackgroundUpload, resetBackgroundUpload } = useBackgroundUpload();
  const isOpenRef = useRef(isOpen);
  const submittingRef = useRef(false);
  const [dragOver, setDragOver] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const [step, setStep] = useState<Step>('choose');
  const [isVideoUpload, setIsVideoUpload] = useState(false);

  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadStatus, setUploadStatus] = useState<'idle' | 'uploading' | 'success' | 'error'>('idle');
  const [uploadMessage, setUploadMessage] = useState('');

  const [title, setTitle] = useState('');
  const [documentType, setDocumentType] = useState<DocumentType>('OTHER');
  const [academicYear, setAcademicYear] = useState('');
  const [academicYearError, setAcademicYearError] = useState('');
  const [lecturerName, setLecturerName] = useState('');
  const [description, setDescription] = useState('');
  const [anonymous, setAnonymous] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [showUploadGuide, setShowUploadGuide] = useState(false);

  const [majors, setMajors] = useState<Major[]>([]);
  const [selectedMajorId, setSelectedMajorId] = useState('');

  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [subjectSearch, setSubjectSearch] = useState('');
  const [selectedSubject, setSelectedSubject] = useState<Subject | null>(null);
  const [showSubjectDropdown, setShowSubjectDropdown] = useState(false);
  const subjectSearchRef = useRef<HTMLDivElement>(null);

  const [videoTitle, setVideoTitle] = useState('');
  const [videoUrl, setVideoUrl] = useState('');
  const [videoLecturer, setVideoLecturer] = useState('');
  const [videoSubjectName, setVideoSubjectName] = useState('');
  const [videoSubjectCode, setVideoSubjectCode] = useState('');
  const [videoDescription, setVideoDescription] = useState('');
  const [videoMajorId, setVideoMajorId] = useState('');
  const [videoError, setVideoError] = useState('');
  const [videoSubmitting, setVideoSubmitting] = useState(false);
  const [videoRequiresApproval, setVideoRequiresApproval] = useState(true);

  useEffect(() => {
    isOpenRef.current = isOpen;
  }, [isOpen]);

  useEffect(() => {
    if (isOpen) {
      if (submittingRef.current) {
        // Restore active upload view without resetting form
        setStep('document-form');
        return;
      }
      setStep(uploadType === 'document' ? 'document-form' : uploadType === 'video' ? 'video-form' : 'choose');
      resetForm();
      getMajors().then(setMajors).catch(() => {});
      getSubjects().then(setSubjects).catch(() => {});
    }
  }, [isOpen, uploadType]);

  useEffect(() => {
    if (step === 'document-form') {
      const hasSeen = sessionStorage.getItem('hup_corner_upload_guide_shown');
      if (!hasSeen) setShowUploadGuide(true);
    }
  }, [step]);

  function resetForm() {
    setSelectedFiles([]);
    setUploadProgress(0);
    setUploadStatus('idle');
    setUploadMessage('');
    setTitle('');
    setDocumentType('OTHER');
    setSelectedMajorId('');
    setSelectedSubject(null);
    setSubjectSearch('');
    setAcademicYear('');
    setAcademicYearError('');
    setLecturerName('');
    setDescription('');
    setAnonymous(false);
    setSubmitting(false);
    setVideoTitle('');
    setVideoUrl('');
    setVideoLecturer('');
    setVideoSubjectName('');
    setVideoSubjectCode('');
    setVideoDescription('');
    setVideoMajorId('');
    setVideoError('');
    setVideoSubmitting(false);
    setIsVideoUpload(false);
  }

  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (subjectSearchRef.current && !subjectSearchRef.current.contains(e.target as Node)) {
        setShowSubjectDropdown(false);
      }
    }
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, []);

  const filteredSubjects = subjects.filter((s) =>
    s.name.toLowerCase().includes(subjectSearch.toLowerCase())
  );

  const handleFileSelect = (files: File[]) => {
    setSelectedFiles(files);
    setUploadStatus('idle');
    setUploadProgress(0);
    setUploadMessage('');
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    const files = Array.from(e.dataTransfer.files);
    if (files.length > 0) handleFileSelect(files);
  };

  const handleInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files ? Array.from(e.target.files) : [];
    if (files.length > 0) handleFileSelect(files);
    if (inputRef.current) inputRef.current.value = '';
  };

  const handleAcademicYearChange = (value: string) => {
    setAcademicYear(value);
    if (value && !isValidAcademicYear(value)) {
      setAcademicYearError('Định dạng không hợp lệ. VD: 2024-2025');
    } else {
      setAcademicYearError('');
    }
  };

  function isImageFile(file: File): boolean {
    return /\.(jpg|jpeg|png|webp|gif)$/i.test(file.name);
  }

  async function imageToPngBytes(file: File): Promise<Uint8Array> {
    const bitmapUrl = URL.createObjectURL(file);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new window.Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('Không thể đọc ảnh'));
        el.src = bitmapUrl;
      });
      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth || img.width;
      canvas.height = img.naturalHeight || img.height;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Không thể khởi tạo canvas');
      ctx.drawImage(img, 0, 0);
      const pngBlob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
      if (!pngBlob) throw new Error('Không thể chuyển đổi ảnh sang PNG');
      return new Uint8Array(await pngBlob.arrayBuffer());
    } finally {
      URL.revokeObjectURL(bitmapUrl);
    }
  }

  async function processMultipleFiles(files: File[]): Promise<{ blob: Blob; fileName: string; mimeType: string }> {
    const allImages = files.every(isImageFile);

    if (allImages) {
      setUploadMessage('Đang tạo file PDF từ ảnh...');
      const pdfDoc = await PDFDocument.create();
      for (const file of files) {
        const lowerName = file.name.toLowerCase();
        const isPng = file.type === 'image/png' || lowerName.endsWith('.png');
        const isJpg =
          file.type === 'image/jpeg' ||
          file.type === 'image/jpg' ||
          lowerName.endsWith('.jpg') ||
          lowerName.endsWith('.jpeg');

        let image;
        if (isPng) {
          image = await pdfDoc.embedPng(await file.arrayBuffer());
        } else if (isJpg) {
          image = await pdfDoc.embedJpg(await file.arrayBuffer());
        } else {
          const pngBytes = await imageToPngBytes(file);
          image = await pdfDoc.embedPng(pngBytes);
        }
        const page = pdfDoc.addPage([image.width, image.height]);
        page.drawImage(image, { x: 0, y: 0, width: image.width, height: image.height });
      }
      const pdfBytes = await pdfDoc.save();
      const blob = new Blob([new Uint8Array(pdfBytes)], { type: 'application/pdf' });
      const safeTitle = title.trim().replace(/[\\/:*?"<>|]/g, '_') || 'tai-lieu';
      return { blob, fileName: `${safeTitle}.pdf`, mimeType: 'application/pdf' };
    }

    setUploadMessage('Đang nén file...');
    const zip = new JSZip();
    for (const file of files) {
      const buffer = await file.arrayBuffer();
      zip.file(file.name, buffer);
    }
    const blob = await zip.generateAsync({ type: 'blob' });
    const safeTitle = title.trim().replace(/[\\/:*?"<>|]/g, '_') || 'tai-lieu';
    return { blob, fileName: `${safeTitle}.zip`, mimeType: 'application/zip' };
  }

  const recordUploadFailureNotification = async (docTitle: string, reason: string) => {
    if (!isLoggedIn) return;
    try {
      await fetch('/api/user/notifications', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'DOCUMENT_UPLOAD_FAILED',
          title: 'Đăng tải tài liệu thất bại',
          message: `Không thể đăng "${docTitle}": ${reason}`,
        }),
      });
      notifyNotificationsRefresh();
    } catch {
      // non-blocking
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title || selectedFiles.length === 0) return;
    if (academicYear && !isValidAcademicYear(academicYear)) {
      setAcademicYearError('Định dạng không hợp lệ. VD: 2024-2025');
      return;
    }

    const docTitle = title.trim();
    const displayFileName =
      selectedFiles.length === 1 ? selectedFiles[0].name : `${selectedFiles.length} tệp đính kèm`;

    // Validate file size & type before starting upload
    const validationError = validateSelectedFiles(selectedFiles);
    if (validationError) {
      setUploadStatus('error');
      setUploadMessage(validationError);
      toast.error(validationError);
      void recordUploadFailureNotification(docTitle, validationError);
      return;
    }

    setSubmitting(true);
    submittingRef.current = true;
    setUploadStatus('uploading');
    setUploadProgress(2);
    setUploadMessage('Đang chuẩn bị tệp tải lên...');

    updateBackgroundUpload({
      active: true,
      minimized: false,
      title: docTitle,
      fileName: displayFileName,
      progress: 2,
      status: 'uploading',
      message: 'Đang chuẩn bị tệp tải lên...',
      errorReason: undefined,
    });

    try {
      let uploadFile: File;
      let actualFileName: string;
      let actualMimeType: string | null;

      if (selectedFiles.length === 1) {
        uploadFile = selectedFiles[0];
        actualFileName = uploadFile.name;
        const ext = uploadFile.name.split('.').pop()?.toLowerCase();
        const mimeMap: Record<string, string> = {
          pdf: 'application/pdf', doc: 'application/msword',
          docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
          ppt: 'application/vnd.ms-powerpoint',
          pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
          xls: 'application/vnd.ms-excel',
          xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png',
          webp: 'image/webp', gif: 'image/gif', zip: 'application/zip', txt: 'text/plain',
        };
        actualMimeType = ext ? (mimeMap[ext] || uploadFile.type || null) : (uploadFile.type || null);
      } else {
        updateBackgroundUpload({ progress: 5, message: 'Đang gộp/nén các tệp...' });
        const { blob, fileName, mimeType } = await processMultipleFiles(selectedFiles);
        uploadFile = new File([blob], fileName, { type: mimeType });
        actualFileName = fileName;
        actualMimeType = mimeType;
        if (uploadFile.size > MAX_UPLOAD_SIZE_BYTES) {
          throw new Error(
            `Dung lượng tệp sau khi gộp quá cao (${(uploadFile.size / 1024 / 1024).toFixed(1)} MB). Giới hạn tối đa là 500 MB.`
          );
        }
      }

      const channelId = process.env.NEXT_PUBLIC_TELEGRAM_CHANNEL_ID || '-1003810443754';
      let botIndex = 1;
      try {
        const res = await fetch('/api/telegram/upload-proxy');
        if (res.ok) {
          const data = await res.json();
          if (data.bot_index) botIndex = data.bot_index;
        }
      } catch {}

      const isChunked = needsChunking(uploadFile.size);
      const chunkCount = calculateChunks(uploadFile.size);

      if (isChunked) {
        const chunkMsg = `Chia nhỏ file thành ${chunkCount} phần...`;
        setUploadMessage(chunkMsg);
        updateBackgroundUpload({ message: chunkMsg });
      }

      const fileIds = await uploadFileWithChunking(uploadFile, channelId, (progress, message) => {
        const clamped = Math.min(96, Math.max(progress, 5));
        const msg = message || `Đang tải lên... (${clamped}%)`;
        setUploadProgress(clamped);
        setUploadMessage(msg);
        updateBackgroundUpload({ progress: clamped, message: msg });
      }, botIndex);

      if (!fileIds || fileIds.length === 0) {
        throw new Error('Không thể tải tệp lên máy chủ lưu trữ. Vui lòng thử lại.');
      }

      const isChunkedResult = fileIds.length > 1;
      const fileId = isChunkedResult ? `chunk:${fileIds.join(',')}` : fileIds[0];
      setUploadProgress(98);
      setUploadMessage('Đang lưu thông tin tài liệu...');
      updateBackgroundUpload({ progress: 98, message: 'Đang lưu thông tin tài liệu...' });

      await uploadDocument({
        title: docTitle,
        document_type: documentType,
        storage_provider: 'telegram',
        file_path: fileId,
        file_name: actualFileName,
        file_size: uploadFile.size,
        mime_type: actualMimeType,
        major_id: selectedMajorId || null,
        subject_id: selectedSubject?.id || null,
        subject_name: selectedSubject?.name || null,
        academic_year: academicYear || null,
        lecturer_name: lecturerName || null,
        description: description || null,
        telegram_bot_index: botIndex,
        is_anonymous: isLoggedIn ? anonymous : true,
        uploader_name: isLoggedIn ? (anonymous ? 'Người dùng ẩn danh' : (user?.username || null)) : 'Người dùng ẩn danh',
      });

      setUploadProgress(100);
      setUploadStatus('success');
      setStep('done');
      notifyNotificationsRefresh();

      if (!isOpenRef.current) {
        updateBackgroundUpload({
          active: true,
          minimized: true,
          progress: 100,
          status: 'success',
          message: `Đã đăng "${docTitle}" thành công!`,
        });
        toast.success(`Đăng tải "${docTitle}" thành công! Đã gửi thông báo về tài khoản.`);
        setTimeout(() => {
          resetBackgroundUpload();
        }, 6000);
      } else {
        resetBackgroundUpload();
      }
    } catch (err: any) {
      const rawMsg = err instanceof Error ? err.message : '';
      const reason =
        rawMsg && rawMsg !== 'Failed to upload document'
          ? rawMsg
          : 'Không thể hoàn tất tải lên tài liệu (lỗi kết nối hoặc máy chủ). Vui lòng thử lại.';

      setUploadStatus('error');
      setUploadMessage(reason);
      void recordUploadFailureNotification(docTitle, reason);
      toast.error(`Đăng tài liệu thất bại: ${reason}`);

      if (!isOpenRef.current) {
        updateBackgroundUpload({
          active: true,
          minimized: true,
          status: 'error',
          message: reason,
          errorReason: reason,
        });
      } else {
        resetBackgroundUpload();
      }
      console.error(err);
    } finally {
      setSubmitting(false);
      submittingRef.current = false;
    }
  };

  const handleVideoSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setVideoError('');

    if (!videoTitle || !videoUrl) {
      setVideoError('Vui lòng điền tiêu đề và link bài giảng');
      return;
    }
    if (!isValidYoutubeUrl(videoUrl)) {
      setVideoError('Đường dẫn YouTube không hợp lệ. VD: https://www.youtube.com/watch?v=...');
      return;
    }

    setVideoSubmitting(true);
    try {
      const res = await fetch('/api/video-lectures', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: videoTitle,
          youtube_url: videoUrl,
          lecturer_name: videoLecturer || null,
          subject_name: videoSubjectName || null,
          subject_code: videoSubjectCode || null,
          description: videoDescription || null,
          major_id: videoMajorId || null,
        }),
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || 'Không thể đăng bài giảng');
      }

      const created = await res.json().catch(() => ({}));
      setVideoRequiresApproval(created?.requiresApproval !== false);

      if (typeof window !== 'undefined') {
        window.dispatchEvent(new Event('hup-videos-refresh'));
      }
      setStep('done');
    } catch (err: any) {
      setVideoError(err.message || 'Có lỗi xảy ra. Vui lòng thử lại.');
    } finally {
      setVideoSubmitting(false);
    }
  };

  const canSubmit = selectedFiles.length > 0 && title && !submitting;

  const modalTitle = step === 'done' ? 'Tải lên thành công'
    : step === 'choose' ? 'Bạn muốn đóng góp?'
    : step === 'video-form' ? 'Đăng bài giảng'
    : 'Tải lên tài liệu';

  return (
    <Dialog
      open={isOpen}
      onClose={videoSubmitting ? () => {} : closeModal}
      title={modalTitle}
      className="max-w-2xl"
    >
      {/* Step: Choose */}
      {step === 'choose' && (
        <div className="space-y-6 py-4">
          <p className="text-body-sm text-ink-lighter text-center">
            Chọn loại nội dung bạn muốn đóng góp cho cộng đồng
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <button
              onClick={() => { setStep('document-form'); setIsVideoUpload(false); }}
              className="border-2 border-ink p-8 text-center hover:bg-ink/5 transition-colors group"
            >
              <BookOpen size={40} className="mx-auto text-ink-lighter group-hover:text-ink transition-colors" />
              <h3 className="font-serif font-bold text-lg text-ink mt-4">Tài liệu</h3>
              <p className="font-sans text-body-sm text-ink-lighter mt-2">
                Đề thi, bài giảng, giáo trình, đề cương,...
              </p>
            </button>
            <button
              onClick={() => { setStep('video-form'); setIsVideoUpload(true); }}
              className="border-2 border-ink p-8 text-center hover:bg-ink/5 transition-colors group"
            >
              <Video size={40} className="mx-auto text-ink-lighter group-hover:text-ink transition-colors" />
              <h3 className="font-serif font-bold text-lg text-ink mt-4">Video bài giảng</h3>
              <p className="font-sans text-body-sm text-ink-lighter mt-2">
                Chia sẻ video bài giảng từ YouTube
              </p>
            </button>
          </div>
        </div>
      )}

      {/* Step: Video Form */}
      {step === 'video-form' && (
        <form onSubmit={handleVideoSubmit} className="space-y-5">
          <div className="bg-ink/5 border border-ink/20 p-4 space-y-2">
            <p className="font-serif font-bold text-ink text-sm">Hướng dẫn đăng bài giảng</p>
            <ol className="font-sans text-body-sm text-ink-lighter list-decimal list-inside space-y-1">
              <li>Tìm video bài giảng trên YouTube</li>
              <li>Sao chép đường dẫn từ thanh địa chỉ</li>
              <li>Điền thông tin bài giảng vào form bên dưới</li>
              <li>Nhấn "Đăng bài giảng" để chia sẻ với cộng đồng</li>
            </ol>
          </div>

          <div className="grid grid-cols-2 gap-x-6 gap-y-4">
            <div className="col-span-2 space-y-1.5">
              <label className="font-mono text-meta uppercase tracking-[0.15em] text-ink-lighter">Tiêu đề *</label>
              <input type="text" value={videoTitle} onChange={(e) => setVideoTitle(e.target.value)} className="input-field" placeholder="VD: Bài 1 - Đại cương về dược lý" required />
            </div>

            <div className="col-span-2 space-y-1.5">
              <label className="font-mono text-meta uppercase tracking-[0.15em] text-ink-lighter">Link bài giảng (YouTube) *</label>
              <input type="url" value={videoUrl} onChange={(e) => setVideoUrl(e.target.value)} className="input-field" placeholder="https://www.youtube.com/watch?v=..." required />
            </div>

            <div className="space-y-1.5">
              <label className="font-mono text-meta uppercase tracking-[0.15em] text-ink-lighter">Giảng viên</label>
              <input type="text" value={videoLecturer} onChange={(e) => setVideoLecturer(e.target.value)} className="input-field" placeholder="Tên giảng viên" />
            </div>

            <div className="space-y-1.5">
              <label className="font-mono text-meta uppercase tracking-[0.15em] text-ink-lighter">Khoa</label>
              <select value={videoMajorId} onChange={(e) => setVideoMajorId(e.target.value)} className="select-field">
                <option value="">-- Chọn khoa --</option>
                {majors.map((m) => (
                  <option key={m.id} value={m.id}>{m.name}</option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="font-mono text-meta uppercase tracking-[0.15em] text-ink-lighter">Tên môn học</label>
              <input type="text" value={videoSubjectName} onChange={(e) => setVideoSubjectName(e.target.value)} className="input-field" placeholder="VD: Dược lý" />
            </div>

            <div className="space-y-1.5">
              <label className="font-mono text-meta uppercase tracking-[0.15em] text-ink-lighter">Mã môn học</label>
              <input type="text" value={videoSubjectCode} onChange={(e) => setVideoSubjectCode(e.target.value)} className="input-field" placeholder="VD: DL101" />
            </div>

            <div className="col-span-2 space-y-1.5">
              <label className="font-mono text-meta uppercase tracking-[0.15em] text-ink-lighter">Mô tả</label>
              <textarea
                value={videoDescription}
                onChange={(e) => setVideoDescription(e.target.value)}
                className="input-field min-h-[80px]"
                placeholder="Mô tả ngắn về bài giảng"
              />
            </div>
          </div>

          {videoError && (
            <div className="p-3 border border-red bg-red/5">
              <p className="font-sans text-body-sm text-red">{videoError}</p>
            </div>
          )}

          <div className="flex items-center gap-3">
            <button type="button" onClick={() => setStep('choose')} className="btn-outline flex-1" disabled={videoSubmitting}>
              <span className="flex items-center justify-center gap-2">
                <ArrowLeft size={14} /> Quay lại
              </span>
            </button>
            <button type="submit" disabled={videoSubmitting || !videoTitle || !videoUrl} className="btn-primary flex-1 disabled:opacity-50">
              {videoSubmitting ? (
                <span className="flex items-center justify-center gap-2">
                  <Loader2 size={16} className="animate-spin" /> Đang đăng...
                </span>
              ) : (
                'Đăng bài giảng'
              )}
            </button>
          </div>
        </form>
      )}

      {/* Step: Document Form */}
      {step === 'document-form' && (
        <form onSubmit={handleSubmit} className="space-y-5">
          {isPharmacyStudent && (
            <button
              type="button"
              onClick={() => setStep('choose')}
              className="font-mono text-meta text-ink-lighter hover:text-ink flex items-center gap-1"
            >
              <ArrowLeft size={12} /> Quay lại
            </button>
          )}

          <div>
            {selectedFiles.length === 0 ? (
              <div
                onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
                onDragLeave={() => setDragOver(false)}
                onDrop={handleDrop}
                onClick={() => inputRef.current?.click()}
                className={`border-2 border-dashed p-10 text-center cursor-pointer transition-colors ${
                  dragOver ? 'border-burgundy bg-burgundy/5' : 'border-border hover:border-ink/30'
                }`}
              >
                <Upload size={32} className="mx-auto text-ink-lighter mb-3" />
                <p className="text-body-sm text-ink font-medium mb-1">Kéo thả file vào đây</p>
                <p className="font-mono text-meta uppercase tracking-wider text-ink-lighter">hoặc nhấp để chọn file</p>
                <p className="font-mono text-meta text-ink-lighter mt-1">Có thể chọn nhiều file</p>
                <input ref={inputRef} type="file" className="hidden" multiple onChange={handleInput} />
              </div>
            ) : (
              <div className="space-y-2">
                {selectedFiles.map((file, index) => (
                  <div key={index} className="flex items-center gap-3 border border-border-light p-3">
                    <FileIcon size={18} className="text-ink-lighter shrink-0" />
                    <div className="flex-1 min-w-0">
                      <p className="text-body-sm text-ink font-medium truncate">{file.name}</p>
                      <p className="font-mono text-meta text-ink-lighter">
                        {(file.size / 1024 / 1024).toFixed(2)} MB
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedFiles(prev => prev.filter((_, i) => i !== index))}
                      className="text-ink-lighter hover:text-ink shrink-0"
                      disabled={submitting}
                    >
                      <X size={16} />
                    </button>
                  </div>
                ))}
                <button
                  type="button"
                  onClick={() => { setSelectedFiles([]); if (inputRef.current) inputRef.current.value = ''; }}
                  className="font-mono text-meta text-ink-lighter hover:text-ink"
                  disabled={submitting}
                >
                  Xoá tất cả
                </button>
              </div>
            )}

            {uploadStatus === 'uploading' && (
              <div className="mt-3 space-y-2 border border-ink/20 bg-paper-light p-3">
                <div className="flex items-center justify-between font-mono text-meta">
                  <span className="text-ink truncate">{uploadMessage}</span>
                  <span className="text-red font-bold shrink-0 ml-2">{uploadProgress}%</span>
                </div>
                <div className="w-full bg-ink/10 h-1.5">
                  <div
                    className="h-full bg-red transition-all duration-300"
                    style={{ width: `${uploadProgress}%` }}
                  />
                </div>
                <p className="font-sans text-xs text-ink-lighter">
                  Bạn có thể nhấn ra bên ngoài hộp thoại để tiếp tục duyệt web — tiến trình sẽ hiển thị trên thanh điều hướng.
                </p>
              </div>
            )}

            {uploadStatus === 'error' && (
              <div className="mt-3 p-3 border border-red bg-red/5">
                <p className="font-sans text-body-sm text-red">{uploadMessage}</p>
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-x-6 gap-y-4">
            <div className="col-span-2 space-y-1.5">
              <label className="font-mono text-meta uppercase tracking-[0.15em] text-ink-lighter">Tiêu đề *</label>
              <input type="text" value={title} onChange={(e) => setTitle(e.target.value)} className="input-field" placeholder="Nhập tiêu đề tài liệu" required />
            </div>

            <div className="space-y-1.5">
              <label className="font-mono text-meta uppercase tracking-[0.15em] text-ink-lighter">Loại tài liệu</label>
              <select value={documentType} onChange={(e) => setDocumentType(e.target.value as DocumentType)} className="select-field">
                <option value="EXAM">Đề thi</option>
                <option value="SLIDE">Bài giảng</option>
                <option value="TEXTBOOK">Giáo trình</option>
                <option value="OUTLINE">Đề cương</option>
                <option value="OTHER">Khác</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="font-mono text-meta uppercase tracking-[0.15em] text-ink-lighter">Khoa</label>
              <select
                value={selectedMajorId}
                onChange={(e) => setSelectedMajorId(e.target.value)}
                className="select-field"
              >
                <option value="">-- Chọn khoa --</option>
                {majors.map((m) => (
                  <option key={m.id} value={m.id}>{m.name}</option>
                ))}
              </select>
            </div>

            <div className="col-span-2 space-y-1.5">
              <label className="font-mono text-meta uppercase tracking-[0.15em] text-ink-lighter">Môn học</label>
              <div className="relative" ref={subjectSearchRef}>
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-lighter" size={16} strokeWidth={1.5} />
                  <input
                    type="text"
                    value={selectedSubject ? selectedSubject.name : subjectSearch}
                    onChange={(e) => { setSubjectSearch(e.target.value); setSelectedSubject(null); setShowSubjectDropdown(true); }}
                    onFocus={() => setShowSubjectDropdown(true)}
                    className="input-field pl-10"
                    placeholder="Tìm môn học..."
                  />
                  {selectedSubject && (
                    <button
                      type="button"
                      onClick={() => { setSelectedSubject(null); setSubjectSearch(''); }}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-lighter hover:text-ink"
                    >
                      <X size={16} />
                    </button>
                  )}
                </div>
                {showSubjectDropdown && !selectedSubject && (
                  <div className="absolute z-10 mt-1 w-full border border-ink bg-paper max-h-[200px] overflow-y-auto">
                    {filteredSubjects.length === 0 ? (
                      <div className="p-3 text-body-sm text-ink-lighter">Không tìm thấy môn học</div>
                    ) : (
                      filteredSubjects.map((s) => (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => { setSelectedSubject(s); setShowSubjectDropdown(false); }}
                          className="w-full text-left p-3 hover:bg-paper-light transition-colors"
                        >
                          <p className="text-body-sm text-ink font-medium">{s.name}</p>
                        </button>
                      ))
                    )}
                  </div>
                )}
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="font-mono text-meta uppercase tracking-[0.15em] text-ink-lighter">Năm học</label>
              <input
                type="text"
                value={academicYear}
                onChange={(e) => handleAcademicYearChange(e.target.value)}
                className={`input-field ${academicYearError ? 'border-red' : ''}`}
                placeholder="VD: 2024-2025"
              />
              {academicYearError && (
                <p className="font-sans text-caption text-red">{academicYearError}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <label className="font-mono text-meta uppercase tracking-[0.15em] text-ink-lighter">Giảng viên</label>
              <input type="text" value={lecturerName} onChange={(e) => setLecturerName(e.target.value)} className="input-field" placeholder="Tên giảng viên" />
            </div>

            <div className="col-span-2 space-y-1.5">
              <label className="font-mono text-meta uppercase tracking-[0.15em] text-ink-lighter">
                Mô tả ({description.length}/{DESC_MAX_LENGTH})
              </label>
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value.slice(0, DESC_MAX_LENGTH))}
                className="input-field min-h-[80px]"
                placeholder="Mô tả ngắn về tài liệu (tối đa 150 ký tự)"
                maxLength={DESC_MAX_LENGTH}
              />
            </div>

            <div className="col-span-2 space-y-1.5">
              <label className="font-mono text-meta uppercase tracking-[0.15em] text-ink-lighter">Người tải lên</label>
              <div className="flex items-center gap-4 py-3">
                {isLoggedIn ? (
                  <>
                    <span className="text-body-sm text-ink font-medium">
                      {anonymous ? 'Người dùng ẩn danh' : `@${user?.username || 'user'}`}
                    </span>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={anonymous}
                        onChange={(e) => setAnonymous(e.target.checked)}
                        className="w-4 h-4 border border-ink"
                      />
                      <span className="font-mono text-meta uppercase tracking-[0.15em] text-ink-lighter">Ẩn danh</span>
                    </label>
                  </>
                ) : (
                  <span className="text-body-sm text-ink-lighter italic">
                    Người dùng ẩn danh
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button type="button" onClick={closeModal} className="btn-outline flex-1">
              {submitting ? 'Ẩn xuống thanh điều hướng' : 'Huỷ'}
            </button>
            <button type="submit" disabled={!canSubmit} className="btn-primary flex-1 disabled:opacity-50">
              {submitting ? (
                <span className="flex items-center justify-center gap-2">
                  <Loader2 size={16} className="animate-spin" /> {uploadMessage || 'Đang xử lý...'}
                </span>
              ) : (
                'Lưu thông tin tài liệu'
              )}
            </button>
          </div>
        </form>
      )}

      <UploadGuideModal
        isOpen={showUploadGuide}
        onClose={() => {
          setShowUploadGuide(false);
          sessionStorage.setItem('hup_corner_upload_guide_shown', 'true');
        }}
      />

      {/* Step: Done (success) */}
      {step === 'done' && (
        <div className="text-center py-6 space-y-4">
          <div className="w-16 h-16 flex items-center justify-center mx-auto border border-ink bg-ink/5">
            <Check size={32} className="text-ink" />
          </div>
          <div>
            <p className="text-heading-4 font-serif font-bold text-ink">Tải lên thành công!</p>
            <p className="text-body-sm text-ink-lighter mt-1">
              {isVideoUpload
                ? videoRequiresApproval
                  ? 'Bài giảng của bạn đã được gửi và đang chờ Admin kiểm duyệt trước khi hiển thị.'
                  : 'Bài giảng của bạn đã được đăng tải trực tiếp.'
                : 'Tài liệu của bạn đã được gửi và chờ phê duyệt.'}
            </p>
          </div>
          <button onClick={closeModal} className="btn-primary">
            Đóng
          </button>
        </div>
      )}
    </Dialog>
  );
}
