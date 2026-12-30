'use client';

import { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { useSession } from 'next-auth/react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Download, ArrowLeft, FileText, ZoomIn, ZoomOut,
  Maximize2, X, Verified, Bookmark, Share2, ChevronRight, LogIn,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { DocumentWithMajor, DocumentReview } from '@/types/database';
import { InfoRow } from '@/components/editorial/info-row';
import { StarRating } from '@/components/ui/star-rating';
import { supabase, getDocumentReviews, submitDocumentReview } from '@/lib/supabase';
import {
  canPreviewOfficeFile,
  downloadFileParallel,
  downloadTelegramChunksAsBlob,
  shouldDeferChunkedPreview,
} from '@/utils/file-chunking';
import { toast } from 'react-hot-toast';
import dayjs from 'dayjs';
import { documentTypeLabels, documentTypeVariants } from '@/components/editorial/document-card';
import {
  formatDocumentSize,
  getDocumentFormatLabel,
  recordRecentlyViewedDocument,
} from '@/lib/document-format';

import type { User } from '@/types/database';

interface DocumentDetailClientProps {
  document: DocumentWithMajor;
  relatedDocuments: DocumentWithMajor[];
}

export default function DocumentDetailClient({ document, relatedDocuments }: DocumentDetailClientProps) {
  const { data: session, status } = useSession();
  const user = session?.user as (User & { id: string }) | undefined;
  const isLoggedIn = status === 'authenticated' && !!user;

  const [zoom, setZoom] = useState(1);
  const [downloading, setDownloading] = useState(false);
  const [loadingPreview, setLoadingPreview] = useState(true);
  const [previewProgressText, setPreviewProgressText] = useState<string | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [chunkedBlobUrl, setChunkedBlobUrl] = useState<string | null>(null);
  const [manualPreviewRequested, setManualPreviewRequested] = useState(false);
  const [clientOrigin, setClientOrigin] = useState('');
  const [viewCount, setViewCount] = useState(document.view_count || 0);
  const [isMaximized, setIsMaximized] = useState(false);
  const [bookmarked, setBookmarked] = useState(false);
  const [feedbackRating, setFeedbackRating] = useState(0);
  const [feedbackText, setFeedbackText] = useState('');
  const [submittingFeedback, setSubmittingFeedback] = useState(false);
  const [documentReviews, setDocumentReviews] = useState<DocumentReview[]>([]);
  const [showLoginPopup, setShowLoginPopup] = useState(false);
  const [loginAction, setLoginAction] = useState('');
  const lastIncrementedId = useRef<string | null>(null);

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
    window.document.body.style.overflow = isMaximized ? 'hidden' : '';
    return () => { window.document.body.style.overflow = ''; };
  }, [isMaximized]);

  useEffect(() => {
    setViewCount(document.view_count || 0);
    setZoom(1);
    setPreviewError(null);
    setPreviewProgressText(null);
    setManualPreviewRequested(false);
    setLoadingPreview(true);
    if (lastIncrementedId.current === document.id) return;
    lastIncrementedId.current = document.id;
    fetch(`/api/documents/${encodeURIComponent(document.id)}/view`, { method: 'POST' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (typeof data?.view_count === 'number') {
          setViewCount(data.view_count);
        } else {
          setViewCount((prev) => prev + 1);
        }
      })
      .catch(() => {});
    loadReviews();
    recordRecentlyViewedDocument({
      id: document.id,
      title: document.title,
      majorName: document.majors?.name || 'Khác',
      fileName: document.file_name,
      mimeType: document.mime_type,
      fileSize: document.file_size,
    });
  }, [document.id]);

  // For chunked Telegram files (>4MB), merge chunks client-side via bounded worker pool
  // to avoid Vercel's 4.5MB response limit and avoid auto-downloading huge (>25MB) files on open.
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
    setPreviewProgressText('Đang tải và ghép tệp xem trước...');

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

  useEffect(() => {
    if (!isLoggedIn) {
      setBookmarked(false);
      return;
    }
    fetch('/api/user/bookmarks', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : []))
      .then((list) => {
        if (Array.isArray(list)) {
          setBookmarked(list.some((bm: any) => bm.document_id === document.id));
        }
      })
      .catch(() => {});
  }, [isLoggedIn, document.id]);

  const loadReviews = async () => {
    try {
      const reviews = await getDocumentReviews(document.id);
      setDocumentReviews(reviews);
    } catch {
      // silent
    }
  };

  const requireLogin = (action: string) => {
    if (!isLoggedIn) {
      setLoginAction(action);
      setShowLoginPopup(true);
      return false;
    }
    return true;
  };

  const handleBookmark = async () => {
    if (!requireLogin('bookmark')) return;
    if (!user) return;
    try {
      if (bookmarked) {
        const res = await fetch(`/api/user/bookmarks/manage?documentId=${encodeURIComponent(document.id)}`, {
          method: 'DELETE',
        });
        if (!res.ok) throw new Error();
        setBookmarked(false);
        toast.success('Đã bỏ lưu tài liệu');
      } else {
        const res = await fetch('/api/user/bookmarks/manage', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ documentId: document.id }),
        });
        if (!res.ok) throw new Error();
        setBookmarked(true);
        toast.success('Đã lưu tài liệu');
      }
    } catch {
      toast.error('Không thể thực hiện thao tác');
    }
  };

  const handleShare = async () => {
    const url = window.location.href;
    if (navigator.share) {
      await navigator.share({ title: document.title, url });
    } else {
      await navigator.clipboard.writeText(url);
      toast.success('Đã sao chép liên kết');
    }
  };

  const getPreviewUrl = (): string | null => {
    const botQuery = document.telegram_bot_index ? `&botIndex=${document.telegram_bot_index}` : '';

    if (isChunkedTelegram) {
      if (isPdf || isImage) return chunkedBlobUrl;
      // Allow Office/Word previews up to 9MB (streamed or converted server-side)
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

    // For Telegram .docx files, use built-in sanitized mammoth HTML preview directly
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
        await downloadFileParallel(document.file_path, document.file_name || document.title, (p, msg) => {
          if (msg) toast.loading(msg, { id: toastId });
        }, document.telegram_bot_index || 1);
      } else {
        const { data } = supabase.storage.from('documents').getPublicUrl(document.file_path);
        window.open(data.publicUrl, '_blank');
      }
      await supabase.rpc('increment_download_count', { doc_id: document.id });
      if (isLoggedIn && user) {
        try { await fetch('/api/user/record-download', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ documentId: document.id }) }); } catch {};
      }
      toast.success('Tải xuống hoàn tất!', { id: toastId });
    } catch {
      toast.error('Tải xuống thất bại.', { id: toastId });
    } finally {
      setDownloading(false);
    }
  };

  const handleSubmitFeedback = async () => {
    if (!feedbackRating) { toast.error('Vui lòng chọn số sao'); return; }
    setSubmittingFeedback(true);
    try {
      await submitDocumentReview(document.id, {
        rating: feedbackRating,
        content: feedbackText.trim(),
        is_anonymous: true,
      });
      toast.success('Cảm ơn bạn đã đánh giá!');
      setFeedbackRating(0);
      setFeedbackText('');
      loadReviews();
    } catch (err: any) {
      toast.error(err.message || 'Gửi đánh giá thất bại');
    } finally {
      setSubmittingFeedback(false);
    }
  };

  const fileSize = document.file_size ? `${(document.file_size / (1024 * 1024)).toFixed(1)} MB` : '—';
  const fileType = document.mime_type?.includes('pdf') ? 'PDF' : (document.mime_type?.includes('word') || document.mime_type?.includes('document') ? 'DOC' : 'Khác');
  const downloadCount = document.download_count || 0;
  const previewUrl = getPreviewUrl();
  const isWaitingForPreviewUrl =
    (!isDeferredLargePreview && isChunkedTelegram && (isPdf || isImage) && !chunkedBlobUrl && !previewError) ||
    (isOffice && !isDocx && canPreviewOfficeFile(document.file_path, document.file_size) && !clientOrigin);
  const cannotPreviewInBrowser =
    !isDeferredLargePreview &&
    (isZipFile ||
      Boolean(previewError) ||
      (!isWaitingForPreviewUrl && !previewUrl));

  return (
    <div className="arionear-container py-6 md:py-10">
      {/* Breadcrumb */}
      <nav className="flex items-center gap-2 font-mono text-meta uppercase tracking-[0.15em] text-ink-lighter mb-10">
        <Link href="/home" className="hover:text-ink transition-colors">Trang chủ</Link>
        <ChevronRight size={12} strokeWidth={1.5} />
        <Link href="/all-majors" className="hover:text-ink transition-colors">Tài liệu</Link>
        <ChevronRight size={12} strokeWidth={1.5} />
        <span className="text-ink truncate max-w-[200px]">{document.title}</span>
      </nav>

      {/* Title + Meta */}
      <div className="mb-10 max-w-content">
        <div className="flex items-start justify-between gap-4 mb-4">
          <h1 className="document-title text-ink">{document.title}</h1>
          {document.status === 'APPROVED' && (
            <span className="inline-flex items-center gap-1.5 font-mono text-meta uppercase tracking-[0.1em] px-3 py-1 border border-ink/20 text-ink bg-ink/5 shrink-0">
              <Verified size={12} strokeWidth={1.5} /> Đã xác minh
            </span>
          )}
        </div>
        <p className="text-body-sm text-ink-lighter">
          {document.majors?.name || 'Khác'} • {document.subject_name || 'Chung'} {document.academic_year ? `• Năm ${document.academic_year}` : ''}
        </p>
      </div>

      {/* Preview Section */}
      <div className="relative bg-ink/[0.02] border border-ink/20 overflow-hidden min-h-[500px] md:min-h-[700px] flex items-center justify-center group mb-0">
        {isDeferredLargePreview ? (
          <div className="flex flex-col items-center justify-center p-10 text-center">
            <FileText size={64} className="text-ink-lighter mb-6" strokeWidth={1} />
            <h3 className="font-serif text-heading-3 font-bold text-ink mb-3">
              Tài liệu dung lượng lớn ({fileSize})
            </h3>
            <p className="text-body text-ink-lighter max-w-md mb-6">
              Để tiết kiệm dung lượng mạng và tránh đơ trình duyệt (đặc biệt trên điện thoại), hệ thống tạm tắt tự động xem trước với tệp lớn hơn 25 MB.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                onClick={handleDownload}
                disabled={downloading}
                className="btn-primary inline-flex items-center gap-2"
              >
                <Download size={16} strokeWidth={1.5} className={downloading ? 'animate-bounce' : ''} />
                Tải xuống ngay
              </button>
              <button
                type="button"
                onClick={() => setManualPreviewRequested(true)}
                className="btn-secondary inline-flex items-center gap-2"
              >
                Vẫn tải bản xem trước
              </button>
            </div>
          </div>
        ) : cannotPreviewInBrowser ? (
          <div className="flex flex-col items-center justify-center p-10 text-center">
            <FileText size={64} className="text-ink-lighter mb-6" strokeWidth={1} />
            <h3 className="font-serif text-heading-3 font-bold text-ink mb-3">
              {isZipFile ? 'Nhiều nội dung' : 'Không thể xem trực tiếp tệp này'}
            </h3>
            <p className="text-body text-ink-lighter max-w-md mb-6">
              {previewError
                ? previewError
                : isZipFile
                ? 'Tài liệu này chứa nhiều nội dung. Bạn hãy tải về để xem nhé!'
                : 'Định dạng hoặc dung lượng tệp này không hỗ trợ xem trực tiếp trên trình duyệt. Hãy tải về máy để xem đầy đủ nhé!'}
            </p>
            <button
              onClick={handleDownload}
              disabled={downloading}
              className="btn-primary inline-flex items-center gap-2"
            >
              <Download size={16} strokeWidth={1.5} className={downloading ? 'animate-bounce' : ''} />
              Tải xuống ngay
            </button>
          </div>
        ) : (
          <>
            {(loadingPreview || isWaitingForPreviewUrl) && (
              <div className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-paper/80 px-6 text-center">
                <div className="w-8 h-8 border-2 border-ink/10 border-t-ink animate-spin mb-4" />
                <p className="font-mono text-meta uppercase tracking-[0.15em] text-ink-lighter">
                  {isChunkedTelegram
                    ? (previewProgressText || 'Đang tải và ghép tệp xem trước...')
                    : 'Đang tải...'}
                </p>
              </div>
            )}
            {previewUrl && (
              <div
                className="transition-transform duration-300 ease-out flex justify-center w-full h-full"
                style={{ transform: `scale(${zoom})` }}
              >
                {isImage ? (
                  <img
                    src={previewUrl}
                    alt={document.title}
                    className="max-w-full max-h-[700px] object-contain bg-white"
                    onLoad={() => setLoadingPreview(false)}
                    onError={() => {
                      setPreviewError('Không thể tải ảnh xem trước.');
                      setLoadingPreview(false);
                    }}
                  />
                ) : (
                  <iframe
                    src={previewUrl}
                    className="w-full h-[500px] md:h-[700px] border-none bg-white"
                    title={document.title}
                    onLoad={() => setLoadingPreview(false)}
                  />
                )}
              </div>
            )}
          </>
        )}
      </div>

      {/* Toolbar */}
      <div className="flex items-center justify-between border border-t-0 border-ink/20 bg-ink/[0.02] px-4 md:px-6 py-3 mb-16">
        <div className="flex items-center gap-1 md:gap-2">
          <button
            onClick={() => setZoom(z => Math.max(z - 0.1, 0.5))}
            className="p-2 text-ink-lighter hover:text-ink hover:bg-ink/5 transition-colors"
            title="Thu nhỏ"
          >
            <ZoomOut size={16} />
          </button>
          <span className="font-mono text-meta text-ink-lighter w-8 text-center">{Math.round(zoom * 100)}%</span>
          <button
            onClick={() => setZoom(z => Math.min(z + 0.1, 2))}
            className="p-2 text-ink-lighter hover:text-ink hover:bg-ink/5 transition-colors"
            title="Phóng to"
          >
            <ZoomIn size={16} />
          </button>
        </div>

        <div className="flex items-center gap-1 md:gap-2">
          <button
            onClick={handleDownload}
            disabled={downloading}
            className="inline-flex items-center gap-2 bg-ink text-paper px-4 py-2 text-sm font-medium tracking-[0.05em] uppercase hover:bg-ink/90 transition-colors duration-200 disabled:opacity-50"
            title="Tải xuống"
          >
            <Download size={16} strokeWidth={1.5} className={downloading ? 'animate-bounce' : ''} />
            <span className="hidden sm:inline">Tải xuống</span>
          </button>
          <div className="w-px h-5 bg-ink/20 mx-1 hidden sm:block" />
          <button
            onClick={handleBookmark}
            className={`p-2 transition-colors ${bookmarked ? 'text-red' : 'text-ink-lighter hover:text-ink'}`}
            title={bookmarked ? 'Đã lưu' : 'Lưu'}
          >
            <Bookmark size={16} strokeWidth={1.5} fill={bookmarked ? 'currentColor' : 'none'} />
          </button>
          <button
            onClick={handleShare}
            className="p-2 text-ink-lighter hover:text-ink transition-colors"
            title="Chia sẻ"
          >
            <Share2 size={16} strokeWidth={1.5} />
          </button>
          <button
            onClick={() => setIsMaximized(true)}
            className="p-2 text-ink-lighter hover:text-ink transition-colors"
            title="Toàn màn hình"
          >
            <Maximize2 size={16} strokeWidth={1.5} />
          </button>
        </div>
      </div>

      {/* Thông tin tài liệu */}
      <section className="mb-16 max-w-content">
        <p className="label-red mb-3">CHI TIẾT</p>
        <h2 className="section-heading mb-8">Thông tin tài liệu</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-y-5 gap-x-16">
          <InfoRow label="Môn học" value={document.subject_name || 'Đang cập nhật'} />
          <InfoRow label="Khoa" value={document.majors?.name || 'Khác'} />
          <InfoRow label="Học kỳ" value={document.academic_year ? `Năm ${document.academic_year}` : 'Không có'} />
          <InfoRow label="Loại tài liệu" value={
            <Badge variant={documentTypeVariants[document.document_type]}>{documentTypeLabels[document.document_type] || 'Khác'}</Badge>
          } />
          <InfoRow label="Dung lượng" value={fileSize} />
          <InfoRow label="Ngày đăng" value={new Date(document.created_at).toLocaleDateString('vi-VN')} />
          <InfoRow label="Người đăng" value={
            document.user_id ? (
              <Link href={`/users/${document.user_id}`} className="text-ink underline underline-offset-4 decoration-1 hover:text-red transition-colors">
                {document.uploader_name || 'Người dùng ẩn danh'}
              </Link>
            ) : (
              <span>{document.uploader_name || 'Người dùng ẩn danh'}</span>
            )
          } />
          <InfoRow label="Lượt xem" value={`${viewCount.toLocaleString('vi-VN')}`} />
          <InfoRow label="Lượt tải" value={`${downloadCount.toLocaleString('vi-VN')}`} />
          <InfoRow label="Trạng thái" value={
            document.status === 'APPROVED'
              ? <span className="inline-flex items-center gap-1 text-ink"><Verified size={13} strokeWidth={1.5} /> Đã xác minh</span>
              : 'Chờ xác minh'
          } />
        </div>
      </section>

      {/* Mô tả */}
      {document.description && (
        <section className="mb-16 max-w-content">
          <p className="label-red mb-3">MÔ TẢ</p>
          <div className="text-body-sm text-ink leading-relaxed whitespace-pre-line">
            {document.description}
          </div>
        </section>
      )}

      {/* Đánh giá */}
      <section className="mb-16 max-w-content">
        <p className="label-red mb-3">ĐÁNH GIÁ</p>
        <h2 className="section-heading mb-2">Đánh giá tài liệu</h2>
        <p className="text-body-sm text-ink-lighter mb-6">Chia sẻ trải nghiệm của bạn về tài liệu này.</p>
        <div className="flex items-center gap-4 mb-6">
          <StarRating value={feedbackRating} onChange={setFeedbackRating} size={24} />
          {feedbackRating > 0 && (
            <span className="font-mono text-meta uppercase tracking-[0.15em] text-ink-lighter">
              {feedbackRating === 1 ? 'Rất tệ' : feedbackRating === 2 ? 'Tệ' : feedbackRating === 3 ? 'Tạm ổn' : feedbackRating === 4 ? 'Tốt' : 'Xuất sắc'}
            </span>
          )}
        </div>
        <textarea
          value={feedbackText}
          onChange={(e) => setFeedbackText(e.target.value)}
          className="input-field min-h-[100px] mb-4"
          placeholder="Viết nhận xét... (không bắt buộc)"
        />
        <button
          onClick={handleSubmitFeedback}
          disabled={submittingFeedback || !feedbackRating}
          className="btn-primary disabled:opacity-50"
        >
          {submittingFeedback ? 'Đang gửi...' : 'Gửi đánh giá'}
        </button>

        {documentReviews.length > 0 && (
          <div className="mt-8 space-y-4">
            <p className="font-mono text-meta uppercase tracking-[0.15em] text-ink-lighter">
              CÓ {documentReviews.length} ĐÁNH GIÁ
            </p>
            {documentReviews.map((review) => (
              <div key={review.id} className="border border-ink/20 p-4">
                <div className="flex items-center gap-3 mb-2">
                  <StarRating value={review.rating} readonly size={14} />
                  <span className="font-mono text-meta text-ink-lighter">
                    {dayjs(review.created_at).format('DD/MM/YYYY')}
                  </span>
                </div>
                {review.content && review.content !== 'Không có nhận xét' && (
                  <p className="text-body-sm text-ink-light">{review.content}</p>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Tài liệu liên quan */}
      <section className="mb-16">
        <p className="label-red mb-3">LIÊN QUAN</p>
        <h2 className="section-heading mb-8">Tài liệu liên quan</h2>
        {relatedDocuments.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {relatedDocuments.map((doc) => (
              <Link
                key={doc.id}
                href={`/documents/${doc.id}`}
                className="group border border-ink p-5 hover:border-red transition-colors duration-200 flex flex-col justify-between bg-paper-light"
              >
                <div>
                  <div className="flex items-start justify-between gap-3 mb-3">
                    <Badge variant={documentTypeVariants[doc.document_type]}>
                      {documentTypeLabels[doc.document_type]}
                    </Badge>
                    {doc.status === 'APPROVED' && (
                      <Verified size={13} strokeWidth={1.5} className="text-ink shrink-0 mt-0.5" />
                    )}
                  </div>
                  <h3 className="font-serif text-heading-4 font-bold text-ink leading-snug group-hover:text-red transition-colors mb-3 line-clamp-2">
                    {doc.title}
                  </h3>
                  <p className="text-body-sm text-ink-lighter mb-4 line-clamp-1">
                    {doc.majors?.name || 'Khác'} • {doc.subject_name || 'Chung'}
                  </p>
                </div>
                <div className="flex items-center justify-between gap-3 font-mono text-meta uppercase tracking-[0.1em] text-ink-lighter pt-3 border-t border-ink/20">
                  <span>{getDocumentFormatLabel(doc.file_name, doc.mime_type)} • {formatDocumentSize(doc.file_size)}</span>
                  <span className="flex items-center gap-1"><Download size={11} strokeWidth={1.5} />{doc.download_count || 0}</span>
                </div>
              </Link>
            ))}
          </div>
        ) : (
          <p className="text-body-sm text-ink-lighter">Không có tài liệu liên quan.</p>
        )}
      </section>

      {/* Login Required Popup */}
      <AnimatePresence>
        {showLoginPopup && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-ink/40"
            onClick={() => setShowLoginPopup(false)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-paper border border-ink p-8 max-w-sm w-full text-center"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="w-12 h-12 border border-ink bg-ink text-paper flex items-center justify-center mx-auto mb-4">
                <LogIn size={20} />
              </div>
              <h3 className="font-serif text-heading-3 font-bold text-ink mb-2">Yêu cầu đăng nhập</h3>
              <p className="text-body-sm text-ink-lighter mb-6">
                Bạn cần đăng nhập để sử dụng tính năng <strong>{loginAction}</strong>.
              </p>
              <div className="flex gap-3 justify-center">
                <Link
                  href="/login"
                  className="btn-primary"
                  onClick={() => setShowLoginPopup(false)}
                >
                  Đăng nhập
                </Link>
                <button
                  onClick={() => setShowLoginPopup(false)}
                  className="btn-outline"
                >
                  Để sau
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Fullscreen Overlay */}
      <AnimatePresence>
        {isMaximized && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-ink/95 flex flex-col"
          >
            <div className="flex items-center justify-between px-6 py-3 border-b border-white/20">
              <div className="flex items-center gap-3">
                <FileText size={16} strokeWidth={1.5} className="text-paper/60" />
                <h3 className="text-paper font-serif font-bold text-sm truncate max-w-md">{document.title}</h3>
              </div>
              <button onClick={() => setIsMaximized(false)} className="text-paper/60 hover:text-paper"><X size={20} strokeWidth={1.5} /></button>
            </div>
            <div className="flex-1 bg-paper flex items-center justify-center overflow-auto">
              {previewUrl ? (
                isImage ? (
                  <img src={previewUrl} alt={document.title} className="max-w-full max-h-full object-contain" />
                ) : (
                  <iframe src={previewUrl} className="w-full h-full border-none" title={document.title} />
                )
              ) : null}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
