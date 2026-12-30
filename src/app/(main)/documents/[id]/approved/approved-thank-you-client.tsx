'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  Award,
  Verified,
  FileText,
  ArrowRight,
  Upload,
  ChevronRight,
  Calendar,
  BookOpen,
  HardDrive,
  Download,
} from 'lucide-react';
import type { DocumentWithMajor } from '@/types/database';
import { Badge } from '@/components/ui/badge';
import { documentTypeLabels, documentTypeVariants } from '@/components/editorial/document-card';
import { supabase } from '@/lib/supabase';
import { useUploadModal } from '@/hooks/use-upload-modal';
import {
  canPreviewOfficeFile,
  downloadFileParallel,
  downloadTelegramChunksAsBlob,
  shouldDeferChunkedPreview,
} from '@/utils/file-chunking';
import { toast } from 'react-hot-toast';
import dayjs from 'dayjs';

interface ApprovedThankYouClientProps {
  document: DocumentWithMajor;
  recipientName: string;
}

export default function ApprovedThankYouClient({
  document,
  recipientName,
}: ApprovedThankYouClientProps) {
  const { openModal } = useUploadModal();
  const [loadingPreview, setLoadingPreview] = useState(true);
  const [previewProgressText, setPreviewProgressText] = useState<string | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [chunkedBlobUrl, setChunkedBlobUrl] = useState<string | null>(null);
  const [manualPreviewRequested, setManualPreviewRequested] = useState(false);
  const [clientOrigin, setClientOrigin] = useState('');
  const [downloading, setDownloading] = useState(false);

  const fileNameLower = (document.file_name || '').toLowerCase();
  const isPdf = fileNameLower.endsWith('.pdf') || document.mime_type === 'application/pdf';
  const isImage =
    /\.(jpg|jpeg|png|webp|gif)$/i.test(fileNameLower) ||
    Boolean(document.mime_type?.startsWith('image/'));
  const isDocx =
    fileNameLower.endsWith('.docx') ||
    document.mime_type === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  const isOffice =
    /\.(docx|doc|pptx|ppt|xlsx|xls)$/i.test(fileNameLower) ||
    Boolean(document.mime_type?.includes('officedocument')) ||
    Boolean(document.mime_type?.includes('msword'));
  const isZipFile =
    document.mime_type === 'application/zip' || fileNameLower.endsWith('.zip');
  const isChunkedTelegram =
    document.storage_provider === 'telegram' && Boolean(document.file_path?.startsWith('chunk:'));
  const isDeferredLargePreview =
    isChunkedTelegram &&
    (isPdf || isImage) &&
    shouldDeferChunkedPreview(document.file_path, document.file_size) &&
    !manualPreviewRequested;
  const targetMime = isPdf
    ? 'application/pdf'
    : isImage
      ? document.mime_type || 'image/jpeg'
      : 'application/octet-stream';

  useEffect(() => {
    setClientOrigin(window.location.origin);
  }, []);

  useEffect(() => {
    if (!isChunkedTelegram || (!isPdf && !isImage)) {
      setChunkedBlobUrl(null);
      setPreviewProgressText(null);
      return;
    }

    if (isDeferredLargePreview) {
      setChunkedBlobUrl(null);
      setPreviewProgressText(null);
      setLoadingPreview(false);
      return;
    }

    const controller = new AbortController();
    let cancelled = false;
    let objectUrl: string | null = null;
    setLoadingPreview(true);
    setPreviewError(null);
    setPreviewProgressText('Đang tải và ghép bản xem trước...');

    const loadChunkedPreview = async () => {
      try {
        const botIndex = document.telegram_bot_index || 1;
        const merged = await downloadTelegramChunksAsBlob(
          document.file_path,
          targetMime,
          botIndex,
          (_p, msg) => {
            if (!cancelled && msg) setPreviewProgressText(msg);
          },
          controller.signal
        );
        if (cancelled) return;
        objectUrl = URL.createObjectURL(merged);
        setChunkedBlobUrl(objectUrl);
      } catch (err: any) {
        if (cancelled || err?.name === 'AbortError') return;
        setPreviewError(err?.message || 'Không thể xem trước tệp này trên trình duyệt.');
        setLoadingPreview(false);
      }
    };

    loadChunkedPreview();

    return () => {
      cancelled = true;
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [
    document.id,
    document.file_path,
    document.telegram_bot_index,
    isChunkedTelegram,
    isDeferredLargePreview,
    isPdf,
    isImage,
    targetMime,
  ]);

  const getPreviewUrl = (): string | null => {
    const botQuery = document.telegram_bot_index ? `&botIndex=${document.telegram_bot_index}` : '';

    if (isChunkedTelegram) {
      if (isPdf || isImage) return chunkedBlobUrl;
      if (!canPreviewOfficeFile(document.file_path, document.file_size)) {
        return null;
      }
      if (isDocx) {
        return `/api/telegram/preview-word?fileId=${encodeURIComponent(document.file_path)}${botQuery}`;
      }
      if (isOffice) {
        if (!clientOrigin) return null;
        if (clientOrigin.includes('localhost') || clientOrigin.includes('127.0.0.1')) return null;
        const streamUrl = `${clientOrigin}/api/telegram/download?fileId=${encodeURIComponent(document.file_path)}&fileName=${encodeURIComponent(document.file_name || document.title)}&preview=true&mimeType=${encodeURIComponent(targetMime)}${botQuery}`;
        return `https://docs.google.com/gview?url=${encodeURIComponent(streamUrl)}&embedded=true`;
      }
      return null;
    }

    if (document.storage_provider === 'telegram' && isDocx) {
      return `/api/telegram/preview-word?fileId=${encodeURIComponent(document.file_path)}${botQuery}`;
    }

    let rawUrl = '';
    if (document.storage_provider === 'telegram') {
      rawUrl = `/api/telegram/download?fileId=${encodeURIComponent(document.file_path)}&fileName=${encodeURIComponent(document.file_name || document.title)}&preview=true&mimeType=${encodeURIComponent(targetMime)}${botQuery}`;
    } else {
      const { data } = supabase.storage.from('documents').getPublicUrl(document.file_path);
      rawUrl = data.publicUrl;
    }

    if (isOffice) {
      if (!clientOrigin) return null;
      if (clientOrigin.includes('localhost') || clientOrigin.includes('127.0.0.1')) return null;
      const absoluteUrl = /^https?:\/\//i.test(rawUrl) ? rawUrl : `${clientOrigin}${rawUrl}`;
      return `https://docs.google.com/gview?url=${encodeURIComponent(absoluteUrl)}&embedded=true`;
    }

    return rawUrl;
  };

  const handleDownload = async () => {
    setDownloading(true);
    const toastId = toast.loading('Đang chuẩn bị tải xuống...');
    try {
      if (document.storage_provider === 'telegram') {
        await downloadFileParallel(
          document.file_path,
          document.file_name || document.title,
          (_p, msg) => {
            if (msg) toast.loading(msg, { id: toastId });
          },
          document.telegram_bot_index || 1
        );
      } else {
        const { data } = supabase.storage.from('documents').getPublicUrl(document.file_path);
        window.open(data.publicUrl, '_blank');
      }
      toast.success('Tải xuống hoàn tất!', { id: toastId });
    } catch {
      toast.error('Tải xuống thất bại.', { id: toastId });
    } finally {
      setDownloading(false);
    }
  };

  const previewUrl = getPreviewUrl();
  const isWaitingForPreviewUrl =
    (!isDeferredLargePreview && isChunkedTelegram && (isPdf || isImage) && !chunkedBlobUrl && !previewError) ||
    (isOffice && !isDocx && !isChunkedTelegram && !clientOrigin);
  const cannotPreviewInBrowser =
    !isDeferredLargePreview &&
    (isZipFile || Boolean(previewError) || (!isWaitingForPreviewUrl && !previewUrl));

  const fileSize = document.file_size
    ? `${(document.file_size / (1024 * 1024)).toFixed(2)} MB`
    : '—';
  const approvedDate = dayjs((document as any).approved_at || document.created_at).format('DD/MM/YYYY');

  return (
    <div className="min-h-screen bg-paper">
      <div className="arionear-container max-w-7xl py-8 md:py-10">
        {/* Breadcrumb */}
        <nav className="flex items-center gap-2 font-mono text-meta uppercase tracking-[0.15em] text-ink-lighter mb-6">
          <Link href="/home" className="hover:text-ink transition-colors">
            Trang chủ
          </Link>
          <ChevronRight size={12} strokeWidth={1.5} />
          <Link href={`/documents/${document.id}`} className="hover:text-ink transition-colors truncate max-w-[200px]">
            {document.title}
          </Link>
          <ChevronRight size={12} strokeWidth={1.5} />
          <span className="text-red">Thư cảm ơn</span>
        </nav>

        {/* Side-by-side layout: Thank-You Letter (left) + Document Preview (right) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          {/* Left: Editorial Thank-You Letter Card */}
          <section className="lg:col-span-5 border-2 border-ink bg-paper-light shadow-[6px_6px_0px_0px_#111] flex flex-col">
            {/* Masthead */}
            <div className="flex flex-wrap items-center justify-between gap-2 px-5 md:px-7 py-3.5 border-b-2 border-ink bg-paper">
              <div className="flex items-center gap-2">
                <span className="w-6 h-6 bg-red text-paper flex items-center justify-center shrink-0">
                  <Award size={14} />
                </span>
                <span className="font-mono text-[11px] uppercase tracking-[0.16em] text-red font-semibold">
                  Thư cảm ơn
                </span>
              </div>
              <span className="inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-wider px-2 py-0.5 border border-ink/30 bg-paper-light text-ink">
                <Verified size={11} /> Đã duyệt • {approvedDate}
              </span>
            </div>

            {/* Letter Body */}
            <div className="p-6 md:p-7 flex-1 flex flex-col justify-between">
              <div>
                <h1 className="font-serif text-2xl xl:text-3xl font-bold text-ink leading-tight tracking-tight">
                  Cảm ơn <span className="text-red italic">{recipientName}</span> vì đã đóng góp tài liệu cho cộng đồng HUP!
                </h1>

                <div className="mt-5 space-y-3.5 font-sans text-body-sm text-ink leading-relaxed">
                  <p>
                    Thân gửi <strong>{recipientName}</strong>,
                  </p>
                  <p>
                    Tài liệu <strong>&ldquo;{document.title}&rdquo;</strong> mà bạn tải lên đã được Ban Quản Trị kiểm duyệt và chính thức đăng tải công khai trên kho tri thức học thuật <strong>HUP Corner</strong>.
                  </p>
                  <p>
                    Mỗi tài liệu bạn chia sẻ đều góp phần giúp các bạn sinh viên Trường Đại học Dược Hà Nội tiết kiệm thời gian ôn tập, tiếp cận nguồn học liệu chất lượng và cùng nhau tiến bộ hơn mỗi ngày.
                  </p>
                  <p>
                    Rất mong bạn sẽ tiếp tục đồng hành, giữ lửa tinh thần sẻ chia và cống hiến thêm nhiều tài liệu giá trị hơn nữa cho cộng đồng HUP trong thời gian tới!
                  </p>
                </div>
              </div>

              {/* Admin Signature & Actions */}
              <div className="mt-7 pt-5 border-t border-ink/20 space-y-5">
                <div>
                  <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-ink-lighter mb-1.5">
                    Trân trọng cảm ơn,
                  </p>
                  <p className="font-serif italic text-2xl font-bold text-ink tracking-tight">
                    Admin — HUP Corner
                  </p>
                  <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-lighter mt-1">
                    Ban Quản Trị Cộng Đồng HUP Corner
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <Link
                    href={`/documents/${document.id}`}
                    className="btn-primary inline-flex items-center justify-center gap-2 text-xs py-2.5 px-4 flex-1 min-w-[160px]"
                  >
                    Xem trang tài liệu <ArrowRight size={14} />
                  </Link>
                  <button
                    type="button"
                    onClick={() => openModal()}
                    className="btn-secondary inline-flex items-center justify-center gap-2 text-xs py-2.5 px-4 flex-1 min-w-[160px]"
                  >
                    <Upload size={14} /> Tiếp tục đóng góp
                  </button>
                </div>
              </div>
            </div>
          </section>

          {/* Right: Live Document Preview Section */}
          <section className="lg:col-span-7 flex flex-col">
            <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
              <div className="min-w-0 flex-1">
                <p className="label-red mb-1">BẢN XEM TRƯỚC TÀI LIỆU</p>
                <h2 className="font-serif text-xl md:text-2xl font-bold text-ink leading-snug line-clamp-2">
                  {document.title}
                </h2>
              </div>
              <Badge variant={documentTypeVariants[document.document_type]}>
                {documentTypeLabels[document.document_type] || 'Khác'}
              </Badge>
            </div>

            {/* Quick Meta Strip */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 mb-4">
              <div className="border border-ink/25 bg-paper-light px-3.5 py-2.5 flex items-center gap-2.5">
                <BookOpen size={15} className="text-red shrink-0" />
                <div className="min-w-0">
                  <p className="font-mono text-[9px] uppercase tracking-wider text-ink-lighter">
                    Khoa / Môn học
                  </p>
                  <p className="font-sans text-xs font-medium text-ink truncate">
                    {document.majors?.name || 'Khác'} • {document.subject_name || 'Chung'}
                  </p>
                </div>
              </div>
              <div className="border border-ink/25 bg-paper-light px-3.5 py-2.5 flex items-center gap-2.5">
                <HardDrive size={15} className="text-ink shrink-0" />
                <div className="min-w-0">
                  <p className="font-mono text-[9px] uppercase tracking-wider text-ink-lighter">
                    Dung lượng tệp
                  </p>
                  <p className="font-sans text-xs font-medium text-ink truncate">{fileSize}</p>
                </div>
              </div>
              <div className="border border-ink/25 bg-paper-light px-3.5 py-2.5 flex items-center gap-2.5">
                <Calendar size={15} className="text-ink shrink-0" />
                <div className="min-w-0">
                  <p className="font-mono text-[9px] uppercase tracking-wider text-ink-lighter">
                    Ngày phê duyệt
                  </p>
                  <p className="font-sans text-xs font-medium text-ink truncate">{approvedDate}</p>
                </div>
              </div>
            </div>

            {/* Live Document Preview Container */}
            <div className="relative flex-1 bg-ink/[0.02] border-2 border-ink overflow-hidden min-h-[460px] lg:min-h-[540px] flex items-center justify-center">
              {isDeferredLargePreview ? (
                <div className="flex flex-col items-center justify-center p-8 text-center">
                  <FileText size={52} className="text-ink-lighter mb-4" strokeWidth={1.2} />
                  <h3 className="font-serif text-xl font-bold text-ink mb-2">
                    Tài liệu dung lượng lớn ({fileSize})
                  </h3>
                  <p className="font-sans text-body-sm text-ink-lighter max-w-md mb-6">
                    Hệ thống tạm tắt tự động xem trước với tệp lớn hơn 25 MB để tránh giật lag trình duyệt.
                  </p>
                  <div className="flex flex-wrap items-center justify-center gap-3">
                    <button
                      type="button"
                      onClick={handleDownload}
                      disabled={downloading}
                      className="btn-primary inline-flex items-center gap-2 text-sm py-2.5 px-5"
                    >
                      <Download size={15} /> Tải xuống tài liệu
                    </button>
                    <button
                      type="button"
                      onClick={() => setManualPreviewRequested(true)}
                      className="btn-secondary inline-flex items-center gap-2 text-sm py-2.5 px-5"
                    >
                      Vẫn tải bản xem trước
                    </button>
                  </div>
                </div>
              ) : cannotPreviewInBrowser ? (
                <div className="flex flex-col items-center justify-center p-8 text-center">
                  <FileText size={52} className="text-ink-lighter mb-4" strokeWidth={1.2} />
                  <h3 className="font-serif text-xl font-bold text-ink mb-2">
                    {isZipFile ? 'Tệp nén nhiều nội dung' : 'Không thể xem trực tiếp định dạng này'}
                  </h3>
                  <p className="font-sans text-body-sm text-ink-lighter max-w-md mb-6">
                    {previewError ||
                      'Bạn có thể tải tài liệu về máy hoặc mở trang chi tiết tài liệu để xem đầy đủ thông tin.'}
                  </p>
                  <div className="flex flex-wrap items-center justify-center gap-3">
                    <button
                      type="button"
                      onClick={handleDownload}
                      disabled={downloading}
                      className="btn-primary inline-flex items-center gap-2 text-sm py-2.5 px-5"
                    >
                      <Download size={15} /> Tải xuống tài liệu
                    </button>
                    <Link
                      href={`/documents/${document.id}`}
                      className="btn-secondary inline-flex items-center gap-2 text-sm py-2.5 px-5"
                    >
                      Mở trang chi tiết
                    </Link>
                  </div>
                </div>
              ) : (
                <>
                  {(loadingPreview || isWaitingForPreviewUrl) && (
                    <div className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-paper/85 px-6 text-center">
                      <div className="w-8 h-8 border-2 border-ink/10 border-t-ink animate-spin mb-3" />
                      <p className="font-mono text-meta uppercase tracking-[0.15em] text-ink-lighter">
                        {isChunkedTelegram
                          ? (previewProgressText || 'Đang tải và ghép bản xem trước...')
                          : 'Đang tải bản xem trước...'}
                      </p>
                    </div>
                  )}
                  {previewUrl && (
                    isImage ? (
                      <img
                        src={previewUrl}
                        alt={document.title}
                        className="max-w-full max-h-[580px] object-contain bg-white"
                        onLoad={() => setLoadingPreview(false)}
                        onError={() => {
                          setPreviewError('Không thể tải ảnh xem trước.');
                          setLoadingPreview(false);
                        }}
                      />
                    ) : (
                      <iframe
                        src={previewUrl}
                        className="w-full h-full min-h-[460px] lg:min-h-[540px] border-none bg-white"
                        title={document.title}
                        onLoad={() => setLoadingPreview(false)}
                      />
                    )
                  )}
                </>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
