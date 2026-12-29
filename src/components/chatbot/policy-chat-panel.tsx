'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import {
  Bot,
  Send,
  RotateCcw,
  Trash2,
  Copy,
  Check,
  ThumbsUp,
  ThumbsDown,
  ExternalLink,
  AlertTriangle,
  ShieldCheck,
  X,
  User,
  FileText,
  Image as ImageIcon,
  Phone,
  LogIn,
  GraduationCap,
  Clock,
  Loader2,
  BookOpen,
} from 'lucide-react';
import toast from 'react-hot-toast';
import type { ChatbotAskResponse, CitationMetadata } from '@/lib/chatbot/types';

export interface PolicyChatPanelProps {
  mode: 'page' | 'floating';
  selectedTopic?: 'all' | 'academic' | 'exam' | 'scholarship' | 'procedure';
  onCloseFloating?: () => void;
}

interface UiMessage {
  id: string;
  role: 'user' | 'assistant';
  text?: string;
  response?: ChatbotAskResponse;
  feedbackSent?: 'helpful' | 'incorrect' | null;
}

interface StatusState {
  loading: boolean;
  enabled: boolean;
  consentAccepted: boolean;
  consentVersion: string;
  verificationStatus: string;
  quota: {
    tier: 'guest' | 'user' | 'pharmacy_student';
    used: number;
    limit: number;
    remaining: number;
    reset_at_vn: string;
  };
}

const SAMPLE_QUESTIONS: Array<{ topic: 'academic' | 'exam' | 'scholarship' | 'procedure'; text: string }> = [
  { topic: 'academic', text: 'Ngành Dược được học tối đa mấy năm?' },
  { topic: 'academic', text: 'Nghỉ 25% buổi lý thuyết thì sao?' },
  { topic: 'exam', text: '8,6 quy đổi ra điểm chữ và thang 4 như thế nào?' },
  { topic: 'exam', text: 'Ốm muốn hoãn thi thì cần làm thủ tục gì?' },
  { topic: 'scholarship', text: 'Học bổng loại Giỏi cần điều kiện gì và được bao nhiêu?' },
  { topic: 'procedure', text: 'Muốn bảo lưu vì lý do cá nhân cần điều kiện gì?' },
];

/**
 * Safe inline text renderer: supports ONLY `**bold**` (NO raw HTML, Section 7.2).
 */
function renderSafeBoldText(text: string): React.ReactNode {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-ink">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

function renderHighlightedExcerpt(
  excerpt: string,
  quote: string,
  markRef?: React.Ref<HTMLElement>
): React.ReactNode {
  if (!quote || quote.length < 4) return excerpt;
  const trimmedQuote = quote.trim();
  let start = excerpt.toLowerCase().indexOf(trimmedQuote.toLowerCase());
  let matchLen = trimmedQuote.length;

  if (start === -1) {
    // Fallback: tolerant whitespace matching (line breaks vs spaces in PDF excerpts)
    const escaped = trimmedQuote
      .replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      .replace(/\s+/g, '\\s+');
    try {
      const m = new RegExp(escaped, 'i').exec(excerpt);
      if (m && typeof m.index === 'number') {
        start = m.index;
        matchLen = m[0].length;
      }
    } catch {
      // ignore invalid regex fallback
    }
  }

  if (start === -1) return excerpt;
  return (
    <>
      {excerpt.slice(0, start)}
      <mark
        ref={markRef}
        className="bg-amber-200/90 text-ink px-1 py-0.5 font-medium scroll-my-12"
      >
        {excerpt.slice(start, start + matchLen)}
      </mark>
      {excerpt.slice(start + matchLen)}
    </>
  );
}

function formatResetTimeVn(iso?: string): string {
  if (!iso) return '00:00 ngày mai (giờ Việt Nam)';
  try {
    return new Intl.DateTimeFormat('vi-VN', {
      timeZone: 'Asia/Ho_Chi_Minh',
      hour: '2-digit',
      minute: '2-digit',
      day: '2-digit',
      month: '2-digit',
    }).format(new Date(iso));
  } catch {
    return '00:00 ngày mai (giờ Việt Nam)';
  }
}

export function PolicyChatPanel({
  mode,
  selectedTopic = 'all',
  onCloseFloating,
}: PolicyChatPanelProps) {
  const [status, setStatus] = useState<StatusState>({
    loading: true,
    enabled: false,
    consentAccepted: false,
    consentVersion: 'v1.0',
    verificationStatus: 'NONE',
    quota: {
      tier: 'guest',
      used: 0,
      limit: 1,
      remaining: 1,
      reset_at_vn: '',
    },
  });
  const [consentSubmitting, setConsentSubmitting] = useState(false);
  const [messages, setMessages] = useState<UiMessage[]>([]);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [loadingStage, setLoadingStage] = useState<string | null>(null);
  const [activeCitation, setActiveCitation] = useState<CitationMetadata | null>(null);
  const [zoomedPageImage, setZoomedPageImage] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [feedbackOpenLogId, setFeedbackOpenLogId] = useState<string | null>(null);
  const [feedbackReason, setFeedbackReason] = useState('');
  const [offlineError, setOfflineError] = useState(false);

  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const excerptColumnRef = useRef<HTMLDivElement>(null);
  const highlightMarkRef = useRef<HTMLElement>(null);

  const loadStatusAndHistory = useCallback(async () => {
    try {
      const [statusRes, histRes] = await Promise.all([
        fetch('/api/chatbot/status', { cache: 'no-store' }),
        fetch('/api/chatbot/history', { cache: 'no-store' }),
      ]);
      if (statusRes.ok) {
        const sJson = await statusRes.json();
        setStatus({
          loading: false,
          enabled: Boolean(sJson.enabled),
          consentAccepted: Boolean(sJson.consent_accepted),
          consentVersion: sJson.consent_version || 'v1.0',
          verificationStatus: sJson.verification_status || 'NONE',
          quota: sJson.quota || {
            tier: 'guest',
            used: 0,
            limit: 1,
            remaining: 1,
            reset_at_vn: '',
          },
        });
      } else {
        setStatus((prev) => ({ ...prev, loading: false }));
      }

      if (histRes.ok) {
        const hJson = await histRes.json();
        if (hJson.active_conversation_id) setConversationId(hJson.active_conversation_id);
        if (Array.isArray(hJson.messages) && hJson.messages.length > 0) {
          setMessages(
            hJson.messages.map((m: any) => ({
              id: m.id,
              role: m.role,
              text: m.role === 'user' ? m.content_redacted : undefined,
              response: m.role === 'assistant' ? (m.payload as ChatbotAskResponse) : undefined,
            }))
          );
        }
      }
    } catch {
      setStatus((prev) => ({ ...prev, loading: false }));
    }
  }, []);

  useEffect(() => {
    loadStatusAndHistory();
  }, [loadStatusAndHistory]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, loadingStage]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (zoomedPageImage) setZoomedPageImage(null);
        else if (activeCitation) setActiveCitation(null);
        else if (onCloseFloating) onCloseFloating();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [zoomedPageImage, activeCitation, onCloseFloating]);

  // Lock background scroll and auto-scroll to highlighted excerpt when Citation Modal opens
  useEffect(() => {
    if (!activeCitation && !zoomedPageImage) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    let rafId = 0;
    if (activeCitation) {
      rafId = window.requestAnimationFrame(() => {
        const markEl = highlightMarkRef.current;
        const containerEl = excerptColumnRef.current;
        if (!markEl) return;
        if (containerEl && containerEl.scrollHeight > containerEl.clientHeight + 4) {
          const markRect = markEl.getBoundingClientRect();
          const containerRect = containerEl.getBoundingClientRect();
          const targetTop =
            containerEl.scrollTop +
            (markRect.top - containerRect.top) -
            containerEl.clientHeight / 2 +
            markRect.height / 2;
          containerEl.scrollTo({
            top: Math.max(0, targetTop),
            behavior: 'smooth',
          });
        } else {
          markEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      });
    }

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      document.body.style.overflow = prevOverflow;
    };
  }, [activeCitation, zoomedPageImage]);

  const handleAcceptConsent = async () => {
    setConsentSubmitting(true);
    try {
      const res = await fetch('/api/chatbot/consent', { method: 'POST' });
      if (res.ok) {
        setStatus((prev) => ({ ...prev, consentAccepted: true }));
        setTimeout(() => inputRef.current?.focus(), 50);
      } else {
        toast.error('Không thể lưu xác nhận, vui lòng thử lại.');
      }
    } catch {
      toast.error('Mất kết nối mạng, vui lòng thử lại.');
    } finally {
      setConsentSubmitting(false);
    }
  };

  const handleSend = async (overrideText?: string) => {
    const question = (overrideText ?? draft).trim();
    if (!question || loadingStage) return;
    const hasEmoji = /\p{Extended_Pictographic}/u.test(question);
    if ((question.length < 2 && !hasEmoji) || question.length > 500) {
      toast.error('Câu hỏi cần từ 2 đến 500 ký tự.');
      return;
    }

    setOfflineError(false);
    let prevUserMessage: string | null = null;
    for (let i = messages.length - 1; i >= 0; i -= 1) {
      if (messages[i].role === 'user') {
        const nextMsg = messages[i + 1];
        if (nextMsg?.role === 'assistant' && nextMsg.response?.status === 'smalltalk') {
          continue;
        }
        prevUserMessage = messages[i].text || null;
        break;
      }
    }
    const idempotencyKey =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(36).slice(2)}`;

    const userMsgId = `u-${Date.now()}`;
    setMessages((prev) => [...prev, { id: userMsgId, role: 'user', text: question }]);
    if (!overrideText) setDraft('');

    setLoadingStage('Đang tìm quy định…');
    const stageTimer = setTimeout(() => {
      setLoadingStage('Đang soạn câu trả lời…');
    }, 1500);

    try {
      const res = await fetch('/api/chatbot/ask', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question,
          previous_question: prevUserMessage,
          idempotency_key: idempotencyKey,
          conversation_id: conversationId,
          consent_accepted: status.consentAccepted,
        }),
      });

      const data = await res.json().catch(() => null);
      if (!data) throw new Error('Invalid response');

      if (data.code === 'CONSENT_REQUIRED') {
        setStatus((prev) => ({ ...prev, consentAccepted: false }));
        setMessages((prev) => prev.filter((m) => m.id !== userMsgId));
        return;
      }

      if (data.quota) {
        setStatus((prev) => ({ ...prev, quota: data.quota }));
      }
      if (data.meta?.conversation_id) {
        setConversationId(data.meta.conversation_id);
      }

      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          response: data as ChatbotAskResponse,
        },
      ]);
    } catch {
      setOfflineError(true);
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: 'assistant',
          response: {
            status: 'fallback_excerpts',
            claims: [],
            citations: [],
            message:
              'Không thể kết nối tới máy chủ (mất mạng hoặc kết nối không ổn định). Lượt hỏi của bạn không bị trừ — vui lòng kiểm tra mạng và thử lại nhé.',
          },
        },
      ]);
    } finally {
      clearTimeout(stageTimer);
      setLoadingStage(null);
    }
  };

  const handleNewChat = () => {
    setMessages([]);
    setConversationId(null);
    setActiveCitation(null);
    setDraft('');
  };

  const handleDeleteHistory = async () => {
    if (!confirm('Xóa toàn bộ lịch sử trò chuyện trợ lý quy chế của bạn?')) return;
    try {
      const res = await fetch('/api/chatbot/history', { method: 'DELETE' });
      if (!res.ok) throw new Error();
      setMessages([]);
      setConversationId(null);
      setActiveCitation(null);
      toast.success('Đã xóa lịch sử trò chuyện');
    } catch {
      toast.error('Không thể xóa lịch sử lúc này');
    }
  };

  const handleCopyAnswer = async (msg: UiMessage) => {
    const resp = msg.response;
    if (!resp) return;
    const lines: string[] = [];
    if (resp.message) lines.push(resp.message);
    for (const c of resp.claims) {
      const cites = c.citationIndexes.map((i) => `[${i}]`).join('');
      lines.push(`- ${c.text} ${cites}`);
    }
    if (resp.citations.length > 0) {
      lines.push('\nNguồn:');
      for (const cit of resp.citations) {
        lines.push(
          `[${cit.index}] ${cit.so_hieu}${cit.dieu ? `, ${cit.dieu}` : ''}${cit.trang_pdf ? ` (trang ${cit.trang_pdf})` : ''} — ${cit.url_nguon}`
        );
      }
    }
    await navigator.clipboard.writeText(lines.join('\n'));
    setCopiedId(msg.id);
    toast.success('Đã sao chép câu trả lời');
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleSendFeedback = async (
    msgId: string,
    logId: string | null | undefined,
    value: 'helpful' | 'incorrect',
    reason?: string
  ) => {
    if (!logId) {
      setMessages((prev) =>
        prev.map((m) => (m.id === msgId ? { ...m, feedbackSent: value } : m))
      );
      setFeedbackOpenLogId(null);
      setFeedbackReason('');
      toast.success('Cảm ơn phản hồi của bạn!');
      return;
    }
    try {
      await fetch('/api/chatbot/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ log_id: logId, feedback: value, reason: reason || null }),
      });
      setMessages((prev) =>
        prev.map((m) => (m.id === msgId ? { ...m, feedbackSent: value } : m))
      );
      setFeedbackOpenLogId(null);
      setFeedbackReason('');
      toast.success(
        value === 'helpful'
          ? 'Cảm ơn bạn đã đánh giá hữu ích!'
          : 'Đã ghi nhận báo cáo chưa đúng để Admin kiểm tra bổ sung.'
      );
    } catch {
      toast.error('Không thể gửi phản hồi lúc này');
    }
  };

  const visibleSamples =
    selectedTopic === 'all'
      ? SAMPLE_QUESTIONS
      : SAMPLE_QUESTIONS.filter((q) => q.topic === selectedTopic);

  const isExhausted = !status.loading && status.enabled && status.quota.remaining <= 0;
  const trimmedDraft = draft.trim();
  const canSendDraft =
    trimmedDraft.length >= 2 || /\p{Extended_Pictographic}/u.test(trimmedDraft);

  const isPage = mode === 'page';
  const tierLabel =
    status.quota.tier === 'guest'
      ? 'Khách'
      : status.quota.tier === 'pharmacy_student'
        ? 'SV Dược'
        : 'Tài khoản thường';

  const citationModal =
    activeCitation && typeof document !== 'undefined'
      ? createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Chi tiết nguồn trích dẫn"
            className="fixed inset-0 z-[120] bg-ink/65 flex items-center justify-center p-2 sm:p-4"
            onClick={() => setActiveCitation(null)}
          >
            <div
              className="bg-paper border-2 border-ink shadow-[6px_6px_0px_0px_#111] w-[96vw] h-[94dvh] lg:w-[min(1200px,92vw)] lg:h-[85vh] flex flex-col overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Fixed Modal Header */}
              <div className="px-4 sm:px-5 py-3 border-b-2 border-ink bg-paper-light flex items-start justify-between gap-3 shrink-0">
                <div className="min-w-0">
                  <p className="font-mono text-xs uppercase tracking-[0.12em] text-red">
                    NGUỒN TRÍCH DẪN [{activeCitation.index}]
                    {activeCitation.status === 'transitional' ? ' • QUY ĐỊNH CHUYỂN TIẾP' : ''}
                  </p>
                  <h3 className="font-serif font-bold text-base sm:text-lg text-ink leading-snug">
                    {activeCitation.title}
                  </h3>
                  <p className="font-mono text-xs text-ink-lighter mt-0.5 break-words">
                    {activeCitation.so_hieu}
                    {activeCitation.ngay_ky ? ` • Ký ngày ${activeCitation.ngay_ky}` : ''}
                    {activeCitation.dieu ? ` • ${activeCitation.dieu}` : ''}
                    {activeCitation.khoan ? ` • ${activeCitation.khoan}` : ''}
                    {activeCitation.trang_pdf ? ` • Trang PDF ${activeCitation.trang_pdf}` : ''}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveCitation(null)}
                  aria-label="Đóng thẻ nguồn"
                  className="min-w-[36px] min-h-[36px] inline-flex items-center justify-center border border-ink/40 bg-paper text-ink hover:bg-ink hover:text-paper transition-colors shrink-0"
                >
                  <X size={18} />
                </button>
              </div>

              {/* Scrollable Split Body: Desktop 45% text / 55% page image (independent scroll); <1024px stacked */}
              <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-y-auto lg:overflow-hidden">
                {/* Left Column (45%): Verbatim excerpt with yellow highlight */}
                <div
                  ref={excerptColumnRef}
                  className={`p-4 sm:p-5 space-y-3 bg-paper min-w-0 ${
                    activeCitation.page_image_path
                      ? 'lg:w-[45%] lg:h-full lg:overflow-y-auto lg:border-r-2 lg:border-ink border-b-2 lg:border-b-0 border-ink/20'
                      : 'w-full lg:h-full lg:overflow-y-auto'
                  }`}
                >
                  <p className="font-mono text-xs uppercase tracking-[0.12em] text-ink-lighter flex items-center gap-1.5">
                    <FileText size={14} className="shrink-0" /> Đoạn nguyên văn trong kho văn bản
                  </p>
                  <div className="font-sans text-[15px] sm:text-base text-ink leading-[1.65] whitespace-pre-line">
                    {renderHighlightedExcerpt(
                      activeCitation.excerpt,
                      activeCitation.quote,
                      highlightMarkRef
                    )}
                  </div>
                </div>

                {/* Right Column (55%): Full-width readable original page image */}
                {activeCitation.page_image_path && (
                  <div className="p-4 sm:p-5 space-y-3 bg-paper-light min-w-0 lg:w-[55%] lg:h-full lg:overflow-y-auto">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-mono text-xs uppercase tracking-[0.12em] text-ink-lighter flex items-center gap-1.5">
                        <ImageIcon size={14} className="shrink-0" /> Ảnh trang văn bản gốc
                        {activeCitation.trang_pdf ? ` (trang ${activeCitation.trang_pdf})` : ''}
                      </p>
                      <button
                        type="button"
                        onClick={() => setZoomedPageImage(activeCitation.page_image_path)}
                        className="min-h-[36px] px-3 py-1.5 border border-ink/30 bg-paper hover:border-red hover:text-red transition-colors font-mono text-xs uppercase text-ink"
                      >
                        Phóng to ảnh
                      </button>
                    </div>
                    <img
                      src={activeCitation.page_image_path}
                      alt={`Trang ${activeCitation.trang_pdf} - ${activeCitation.so_hieu}`}
                      onClick={() => setZoomedPageImage(activeCitation.page_image_path)}
                      className="w-full h-auto block border border-ink/25 bg-white cursor-zoom-in"
                    />
                  </div>
                )}
              </div>

              {/* Fixed Bottom Footer: Actions + 404 hint on one row */}
              <div className="px-4 sm:px-5 py-3 border-t-2 border-ink bg-paper-light flex flex-wrap lg:flex-nowrap items-center justify-between gap-2.5 sm:gap-4 shrink-0">
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <a
                    href={activeCitation.url_nguon}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn-primary min-h-[36px] text-xs py-2 px-3.5 inline-flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <ExternalLink size={14} /> Mở văn bản gốc
                  </a>
                  <button
                    type="button"
                    onClick={async () => {
                      await navigator.clipboard.writeText(activeCitation.url_nguon);
                      toast.success('Đã sao chép đường dẫn gốc');
                    }}
                    className="btn-outline min-h-[36px] text-xs py-2 px-3.5 inline-flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <Copy size={14} /> Sao chép link
                  </button>
                </div>
                {activeCitation.url_nguon.startsWith('http://') && (
                  <p className="text-xs text-ink-lighter leading-snug min-w-0">
                    <strong className="text-ink">Lưu ý 404:</strong> Cổng trường dùng{' '}
                    <code className="font-mono">http://</code> — nếu trình duyệt báo 404, hãy đổi{' '}
                    <code className="font-mono">https://</code> thành{' '}
                    <code className="font-mono">http://</code> trên thanh địa chỉ.
                  </p>
                )}
              </div>
            </div>
          </div>,
          document.body
        )
      : null;

  const zoomedImageModal =
    zoomedPageImage && typeof document !== 'undefined'
      ? createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Phóng to ảnh trang văn bản gốc"
            className="fixed inset-0 z-[130] bg-ink/85 flex items-center justify-center p-4"
            onClick={() => setZoomedPageImage(null)}
          >
            <button
              type="button"
              onClick={() => setZoomedPageImage(null)}
              aria-label="Đóng xem ảnh"
              className="fixed top-4 right-4 min-w-[40px] min-h-[40px] inline-flex items-center justify-center bg-paper border-2 border-ink text-ink hover:bg-ink hover:text-paper transition-colors"
            >
              <X size={20} />
            </button>
            <img
              src={zoomedPageImage}
              alt="Ảnh trang văn bản gốc phóng to"
              className="max-w-full max-h-[92dvh] object-contain bg-white border-2 border-ink"
              onClick={(e) => e.stopPropagation()}
            />
          </div>,
          document.body
        )
      : null;

  return (
    <div
      className={`flex flex-col bg-paper border-2 border-ink overflow-hidden ${
        mode === 'floating'
          ? 'h-full w-full shadow-[6px_6px_0px_0px_#111]'
          : 'shadow-[6px_6px_0px_0px_#111] min-h-[560px] h-[max(560px,calc(100dvh-280px))] lg:h-[max(560px,calc(100dvh-218px))]'
      }`}
    >
      {/* Top Bar — ONLY place showing remaining daily asks */}
      <div className="px-4 sm:px-5 py-3 border-b-2 border-ink bg-paper-light flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 border border-ink bg-ink text-paper flex items-center justify-center shrink-0">
            <Bot size={17} />
          </div>
          <div className="min-w-0">
            <h2 className="font-serif font-bold text-base text-ink truncate leading-tight">
              Trợ lý Quy chế HUP
            </h2>
            <p className="font-mono text-xs text-ink-lighter flex items-center gap-1.5 mt-0.5 truncate">
              <span
                className={`w-2 h-2 rounded-full inline-block shrink-0 ${
                  status.loading
                    ? 'bg-ink/30'
                    : status.enabled
                      ? 'bg-emerald-600'
                      : 'bg-amber-500'
                }`}
              />
              <span className="truncate">
                {status.loading
                  ? 'Đang kiểm tra…'
                  : status.enabled
                    ? `Còn ${status.quota.remaining}/${status.quota.limit} lượt hôm nay • ${tierLabel}`
                    : 'Đang chờ Admin kích hoạt'}
              </span>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={handleNewChat}
            title="Cuộc trò chuyện mới"
            aria-label="Tạo cuộc trò chuyện mới"
            className="min-w-[36px] min-h-[36px] px-2.5 border border-ink/25 bg-paper text-ink-lighter hover:border-ink hover:text-ink transition-colors inline-flex items-center justify-center gap-1.5 font-mono text-xs uppercase"
          >
            <RotateCcw size={14} />
            <span className="hidden sm:inline">Mới</span>
          </button>
          <button
            type="button"
            onClick={handleDeleteHistory}
            title="Xóa lịch sử trò chuyện"
            aria-label="Xóa lịch sử trò chuyện"
            className="min-w-[36px] min-h-[36px] px-2 border border-ink/25 bg-paper text-ink-lighter hover:border-red hover:text-red transition-colors inline-flex items-center justify-center"
          >
            <Trash2 size={14} />
          </button>
          {onCloseFloating && (
            <button
              type="button"
              onClick={onCloseFloating}
              aria-label="Đóng hộp thoại trợ lý"
              className="min-w-[36px] min-h-[36px] border border-ink bg-paper text-ink hover:bg-ink hover:text-paper transition-colors inline-flex items-center justify-center"
            >
              <X size={16} />
            </button>
          )}
        </div>
      </div>

      {/* Disabled notice (feature flag OFF on production until admin finishes OCR approval) */}
      {!status.loading && !status.enabled && (
        <div className="px-4 py-3 border-b border-ink/20 bg-amber-50 text-ink flex items-start gap-2.5 text-xs shrink-0">
          <AlertTriangle size={16} className="text-amber-700 shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold">Trợ lý AI đang ở chế độ tạm tắt (chờ duyệt văn bản OCR).</p>
            <p className="text-ink-light mt-0.5">
              Admin cần hoàn tất kiểm duyệt các quyết định scan và bật công tắc kích hoạt trong mục Quản trị → Trợ lý AI Quy chế.
            </p>
          </div>
        </div>
      )}

      {/* First-time Consent Gate (Section 8) */}
      {!status.loading && !status.consentAccepted ? (
        <div className="flex-1 min-h-0 p-4 sm:p-6 overflow-y-auto flex flex-col justify-center">
          <div className="border-2 border-ink bg-paper-light p-5 space-y-4 max-w-xl mx-auto">
            <div className="flex items-center gap-2.5">
              <ShieldCheck size={20} className="text-red shrink-0" />
              <div>
                <p className="font-mono text-xs uppercase tracking-[0.12em] text-red">
                  LƯU Ý TRƯỚC KHI SỬ DỤNG
                </p>
                <h3 className="font-serif font-bold text-lg text-ink">
                  Trợ lý AI tra cứu quy chế HUP Corner
                </h3>
              </div>
            </div>

            <ul className="space-y-2 text-sm sm:text-base text-ink-light list-disc pl-5 leading-[1.6]">
              <li>
                Đây là <strong>trợ lý AI</strong>, <strong>không phải</strong> kênh phát ngôn hay kết luận chính thức của Trường Đại học Dược Hà Nội.
              </li>
              <li>
                Câu hỏi của bạn (đã tự động che mã sinh viên, email, SĐT, CCCD, số tài khoản) sẽ được gửi tới <strong>AI</strong> để tạo câu trả lời.
              </li>
              <li>
                <strong>Không nhập thông tin cá nhân nhạy cảm</strong> khi trò chuyện.
              </li>
              <li>
                Tính năng dành cho người dùng <strong>từ 18 tuổi trở lên</strong>. Mọi câu trả lời chỉ mang tính tham khảo — hãy bấm mở trích dẫn nguồn để tự đối chiếu trước khi quyết định.
              </li>
            </ul>

            <div className="pt-3 flex flex-wrap items-center justify-between gap-3 border-t border-ink/15">
              <Link href="/privacy" className="font-mono text-xs underline text-ink-lighter hover:text-red">
                Xem Chính sách bảo mật
              </Link>
              <button
                type="button"
                onClick={handleAcceptConsent}
                disabled={consentSubmitting}
                className="btn-primary min-h-[40px] text-xs py-2.5 px-5"
              >
                {consentSubmitting ? <Loader2 size={14} className="animate-spin" /> : null}
                Tôi đã hiểu và đồng ý
              </button>
            </div>
          </div>
        </div>
      ) : (
        <>
          {/* Messages stream — ONLY scrolling area inside chat panel */}
          <div
            ref={scrollRef}
            aria-live="polite"
            className="flex-1 min-h-0 p-3 sm:p-5 space-y-4 overflow-y-auto"
          >
            {/* Welcome & sample questions when empty */}
            {messages.length === 0 && (
              <div className="space-y-4 max-w-[80ch]">
                <div className="border border-ink/25 bg-paper-light p-4 sm:p-5 space-y-2">
                  <p className="font-mono text-xs uppercase tracking-[0.12em] text-red">
                    TRỢ LÝ QUY CHẾ &bull; CHỈ TRẢ LỜI CÓ NGUỒN
                  </p>
                  <p
                    className={`font-sans text-ink-light ${
                      isPage ? 'text-base leading-[1.6]' : 'text-sm leading-relaxed'
                    }`}
                  >
                    Xin chào! Mình hỗ trợ tra cứu quy chế đào tạo, thi cử, phúc khảo, cảnh báo học tập, chuẩn tiếng Anh, học bổng, điểm rèn luyện và thủ tục sinh viên của Trường Đại học Dược Hà Nội kèm trích dẫn văn bản gốc.
                  </p>
                </div>

                <div>
                  <p className="font-mono text-xs uppercase tracking-[0.12em] text-ink-lighter mb-2.5">
                    Câu hỏi gợi ý
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {visibleSamples.map((item) => (
                      <button
                        key={item.text}
                        type="button"
                        disabled={!status.enabled || Boolean(loadingStage)}
                        onClick={() => handleSend(item.text)}
                        className="text-left min-h-[44px] p-3 border border-ink/25 bg-paper hover:border-red hover:bg-paper-light transition-colors font-sans text-sm text-ink leading-relaxed disabled:opacity-50"
                      >
                        {item.text}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* Message list */}
            {messages.map((msg) => {
              if (msg.role === 'user') {
                return (
                  <div key={msg.id} className="flex items-start gap-2.5 flex-row-reverse">
                    <div className="w-8 h-8 border border-ink bg-ink text-paper flex items-center justify-center shrink-0 mt-0.5">
                      <User size={15} />
                    </div>
                    <div
                      className={`max-w-[min(80ch,calc(100%-2.75rem))] border border-ink bg-ink text-paper px-4 py-2.5 font-sans whitespace-pre-line break-words ${
                        isPage ? 'text-base leading-[1.6]' : 'text-sm leading-relaxed'
                      }`}
                    >
                      {msg.text}
                    </div>
                  </div>
                );
              }

              const resp = msg.response;
              if (!resp) return null;
              const isCrisis = resp.status === 'crisis';
              const isSmallTalk = resp.status === 'smalltalk';

              return (
                <div key={msg.id} className="flex items-start gap-2.5">
                  <div
                    className={`w-8 h-8 border border-ink flex items-center justify-center shrink-0 mt-0.5 ${
                      isCrisis
                        ? 'bg-red text-paper'
                        : isSmallTalk
                          ? 'bg-paper-light text-ink'
                          : 'bg-paper-light text-red'
                    }`}
                  >
                    <Bot size={15} />
                  </div>
                  <div
                    className={`max-w-[min(80ch,calc(100%-2.75rem))] border p-3.5 sm:p-5 space-y-3 min-w-0 break-words ${
                      isCrisis
                        ? 'border-2 border-red bg-red/5 text-ink'
                        : 'border-ink/25 bg-paper-light text-ink'
                    }`}
                  >
                    {/* Main message (guardrail / not_found / fallback / crisis / smalltalk) */}
                    {resp.message && (
                      <p
                        className={`font-sans text-ink-light whitespace-pre-line ${
                          isPage ? 'text-base leading-[1.6]' : 'text-sm leading-relaxed'
                        }`}
                      >
                        {renderSafeBoldText(resp.message)}
                      </p>
                    )}

                    {/* Verified claims list with clickable [1] citations */}
                    {resp.claims && resp.claims.length > 0 && (
                      <ul
                        className={`space-y-2.5 text-ink-light list-disc pl-5 ${
                          isPage ? 'text-base leading-[1.6]' : 'text-sm leading-relaxed'
                        }`}
                      >
                        {resp.claims.map((claim, cIdx) => (
                          <li key={cIdx}>
                            <span>{renderSafeBoldText(claim.text)}</span>{' '}
                            {claim.citationIndexes.map((citNum) => {
                              const citObj = resp.citations.find((c) => c.index === citNum);
                              if (!citObj) return null;
                              return (
                                <button
                                  key={citNum}
                                  type="button"
                                  onClick={() => setActiveCitation(citObj)}
                                  className="inline-flex items-center justify-center font-mono text-xs font-bold px-1.5 py-0.5 mx-0.5 border border-red text-red bg-paper hover:bg-red hover:text-paper transition-colors align-baseline"
                                  aria-label={`Mở nguồn trích dẫn số ${citNum}: ${citObj.so_hieu}`}
                                >
                                  [{citNum}]
                                </button>
                              );
                            })}
                          </li>
                        ))}
                      </ul>
                    )}

                    {/* Conflict notes highlight */}
                    {resp.conflict_notes && resp.conflict_notes.length > 0 && (
                      <div className="border border-amber-700/50 bg-amber-50 p-3.5 space-y-1">
                        <p className="font-mono text-xs uppercase tracking-[0.12em] text-amber-900 font-semibold">
                          Lưu ý khác biệt giữa các văn bản
                        </p>
                        {resp.conflict_notes.map((n, i) => (
                          <p key={i} className="text-sm text-ink-light leading-relaxed">
                            <strong className="text-ink">{n.title}:</strong> {n.note_text}
                          </p>
                        ))}
                      </div>
                    )}

                    {/* Need more info */}
                    {resp.need_info && (
                      <p className="text-sm text-ink-light border-l-2 border-red pl-3 italic leading-relaxed">
                        Cần làm rõ thêm: {resp.need_info}
                      </p>
                    )}

                    {/* Fallback verbatim excerpts OR citation buttons */}
                    {resp.citations && resp.citations.length > 0 && (
                      <div className="pt-2.5 border-t border-ink/15 space-y-2">
                        <p className="font-mono text-xs uppercase tracking-[0.1em] text-ink-lighter flex items-center gap-1.5">
                          <BookOpen size={13} className="shrink-0" /> Nguồn trích dẫn (bấm để xem nguyên văn &amp; ảnh trang)
                        </p>
                        <div className="flex flex-wrap gap-2">
                          {resp.citations.map((cit) => (
                            <button
                              key={cit.index}
                              type="button"
                              onClick={() => setActiveCitation(cit)}
                              className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 border border-ink/30 bg-paper hover:border-red hover:text-red transition-colors font-mono text-xs text-ink max-w-full"
                            >
                              <span className="font-bold text-red shrink-0">[{cit.index}]</span>
                              <span className="truncate max-w-[240px]">
                                {cit.so_hieu}
                                {cit.dieu ? ` • ${cit.dieu}` : ''}
                                {cit.trang_pdf ? ` • tr.${cit.trang_pdf}` : ''}
                              </span>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Suggested HUP office contacts */}
                    {resp.suggested_contacts && resp.suggested_contacts.length > 0 && (
                      <div className="border border-ink/20 bg-paper p-3.5 space-y-1.5">
                        <p className="font-mono text-xs uppercase tracking-[0.12em] text-ink-lighter">
                          Đơn vị phụ trách tại HUP
                        </p>
                        {resp.suggested_contacts.map((c, idx) => (
                          <div key={idx} className="text-sm text-ink-light leading-relaxed">
                            <strong className="text-ink">{c.office}:</strong> {c.scope}
                            {c.phone && (
                              <span className="inline-flex items-center gap-1 ml-1.5 font-mono text-xs text-red font-semibold">
                                <Phone size={12} /> {c.phone}
                              </span>
                            )}
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Suggested follow-up / out-of-scope / small-talk questions */}
                    {resp.suggested_questions && resp.suggested_questions.length > 0 && (
                      <div className="flex flex-wrap gap-2 pt-1">
                        {resp.suggested_questions.map((sq) => (
                          <button
                            key={sq}
                            type="button"
                            onClick={() => handleSend(sq)}
                            className="min-h-[36px] text-left text-xs sm:text-sm px-3 py-1.5 border border-ink/25 bg-paper hover:border-red transition-colors text-ink"
                          >
                            {sq}
                          </button>
                        ))}
                      </div>
                    )}

                    {/* Disclaimer + action bar (Copy + Helpful / Incorrect) */}
                    {!isCrisis && !isSmallTalk && (
                      <div className="pt-2.5 border-t border-ink/15 space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="font-mono text-xs text-ink-lighter">
                            AI có thể sai. Hãy mở nguồn để kiểm tra trước khi quyết định.
                          </p>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleCopyAnswer(msg)}
                              aria-label="Sao chép câu trả lời"
                              className="min-w-[36px] min-h-[36px] inline-flex items-center justify-center border border-ink/25 bg-paper text-ink-lighter hover:border-ink hover:text-ink transition-colors"
                            >
                              {copiedId === msg.id ? (
                                <Check size={15} className="text-emerald-600" />
                              ) : (
                                <Copy size={15} />
                              )}
                            </button>
                            <button
                              type="button"
                              disabled={Boolean(msg.feedbackSent)}
                              onClick={() =>
                                handleSendFeedback(msg.id, resp.meta?.log_id, 'helpful')
                              }
                              aria-label="Hữu ích"
                              className={`min-w-[36px] min-h-[36px] inline-flex items-center justify-center border bg-paper transition-colors ${
                                msg.feedbackSent === 'helpful'
                                  ? 'border-emerald-600 text-emerald-700'
                                  : 'border-ink/25 text-ink-lighter hover:border-ink hover:text-ink'
                              }`}
                            >
                              <ThumbsUp size={15} />
                            </button>
                            <button
                              type="button"
                              disabled={Boolean(msg.feedbackSent)}
                              onClick={() => setFeedbackOpenLogId(msg.id)}
                              aria-label="Chưa đúng"
                              className={`min-w-[36px] min-h-[36px] inline-flex items-center justify-center border bg-paper transition-colors ${
                                msg.feedbackSent === 'incorrect'
                                  ? 'border-red text-red'
                                  : 'border-ink/25 text-ink-lighter hover:border-red hover:text-red'
                              }`}
                            >
                              <ThumbsDown size={15} />
                            </button>
                          </div>
                        </div>

                        {feedbackOpenLogId === msg.id && !msg.feedbackSent && (
                          <div className="flex items-center gap-2 pt-1">
                            <input
                              type="text"
                              value={feedbackReason}
                              onChange={(e) => setFeedbackReason(e.target.value)}
                              placeholder="Mô tả ngắn điểm chưa đúng (không bắt buộc)..."
                              className="input-field bg-paper py-2 px-3 min-h-[36px] text-xs sm:text-sm flex-1"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                handleSendFeedback(
                                  msg.id,
                                  resp.meta?.log_id,
                                  'incorrect',
                                  feedbackReason
                                )
                              }
                              className="btn-primary min-h-[36px] py-1.5 px-4 text-xs"
                            >
                              Gửi
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}

            {/* Progressive loading status (non-streaming, Section 5.8) */}
            {loadingStage && (
              <div className="flex items-start gap-2.5">
                <div className="w-8 h-8 border border-ink bg-paper-light text-red flex items-center justify-center shrink-0">
                  <Loader2 size={15} className="animate-spin motion-reduce:animate-none" />
                </div>
                <div className="border border-ink/25 bg-paper-light px-4 py-3 font-mono text-xs text-ink-lighter">
                  {loadingStage}
                </div>
              </div>
            )}

            {/* Exhausted quota guidance (Section 9) */}
            {isExhausted && (
              <div className="border-2 border-ink bg-paper-light p-4 space-y-2.5 max-w-[80ch]">
                <p className="font-serif font-bold text-base text-ink">
                  Bạn đã dùng hết lượt hỏi quy chế hôm nay
                </p>
                {status.quota.tier === 'guest' && (
                  <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-ink-light">
                    <span>
                      Đăng nhập tài khoản HUP Corner để nhận ngay <strong>5 lượt/ngày</strong>.
                    </span>
                    <Link
                      href="/login"
                      className="btn-primary min-h-[36px] py-2 px-3.5 text-xs inline-flex items-center gap-1.5"
                    >
                      <LogIn size={14} /> Đăng nhập
                    </Link>
                  </div>
                )}
                {status.quota.tier === 'user' && (
                  <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-ink-light">
                    <span>
                      Xác minh tài khoản <strong>Sinh viên Dược</strong> để nâng lên{' '}
                      <strong>10 lượt/ngày</strong>.
                    </span>
                    <Link
                      href="/profile"
                      className="btn-primary min-h-[36px] py-2 px-3.5 text-xs inline-flex items-center gap-1.5"
                    >
                      <GraduationCap size={14} /> Xác minh SV Dược
                    </Link>
                  </div>
                )}
                {status.quota.tier === 'pharmacy_student' && (
                  <p className="text-sm text-ink-light flex items-center gap-1.5">
                    <Clock size={14} className="text-red shrink-0" />
                    Lượt hỏi sẽ tự động đặt lại lúc{' '}
                    <strong>{formatResetTimeVn(status.quota.reset_at_vn)}</strong> (giờ Việt Nam).
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Input Composer — pinned at bottom; 48px input & Send button */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSend();
            }}
            className="px-3.5 sm:px-4 py-3 border-t-2 border-ink bg-paper-light shrink-0"
          >
            <div className="flex items-end gap-2">
              <textarea
                ref={inputRef}
                rows={1}
                value={draft}
                disabled={!status.enabled || Boolean(loadingStage)}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    handleSend();
                  }
                }}
                maxLength={500}
                placeholder={
                  !status.enabled
                    ? 'Trợ lý AI đang chờ Admin kích hoạt...'
                    : isExhausted
                      ? 'Bạn đã hết lượt hỏi quy chế hôm nay (vẫn có thể chào hỏi)...'
                      : 'Nhập câu hỏi về quy chế HUP (không nhập thông tin cá nhân)...'
                }
                className="input-field bg-paper py-2.5 px-3.5 min-h-[48px] max-h-[120px] resize-none flex-1 text-base leading-[1.45] disabled:opacity-60"
              />
              <button
                type="submit"
                disabled={!status.enabled || Boolean(loadingStage) || !canSendDraft}
                className="btn-primary min-h-[48px] h-[48px] min-w-[48px] px-4 sm:px-5 text-sm shrink-0 disabled:opacity-45"
                aria-label="Gửi câu hỏi"
              >
                <Send size={16} />
                <span className="hidden sm:inline">Gửi</span>
              </button>
            </div>
            <div className="mt-1.5 flex items-center justify-between gap-2 font-mono text-xs text-ink-lighter">
              <span className="truncate">
                {offlineError ? 'Mất kết nối máy chủ' : 'Enter để gửi • Không nhập thông tin cá nhân'}
              </span>
              <span className="shrink-0">{draft.length}/500</span>
            </div>
          </form>
        </>
      )}

      {citationModal}
      {zoomedImageModal}
    </div>
  );
}
