'use client';

import { useState } from 'react';
import {
  Bot,
  Send,
  RotateCcw,
  BookMarked,
  Scale,
  Award,
  FileCheck2,
  ClipboardList,
  Info,
  Sparkles,
  User,
} from 'lucide-react';

type PolicyTopic = 'all' | 'academic' | 'exam' | 'scholarship' | 'procedure';

interface ChatMessage {
  id: string;
  role: 'assistant' | 'user';
  text: string;
  tag?: string;
}

const TOPICS: Array<{ id: PolicyTopic; label: string; icon: typeof Scale }> = [
  { id: 'all', label: 'Tất cả chủ đề', icon: BookMarked },
  { id: 'academic', label: 'Đào tạo & Tín chỉ', icon: Scale },
  { id: 'exam', label: 'Thi cử & Điểm số', icon: FileCheck2 },
  { id: 'scholarship', label: 'Học bổng & Rèn luyện', icon: Award },
  { id: 'procedure', label: 'Thủ tục sinh viên', icon: ClipboardList },
];

const SUGGESTED_QUESTIONS: Array<{ topic: Exclude<PolicyTopic, 'all'>; text: string }> = [
  {
    topic: 'academic',
    text: 'Quy định số tín chỉ tối thiểu và tối đa được đăng ký trong một học kỳ là bao nhiêu?',
  },
  {
    topic: 'academic',
    text: 'Điều kiện bị cảnh báo học vụ và buộc thôi học theo quy chế đào tạo tín chỉ?',
  },
  {
    topic: 'exam',
    text: 'Cách tính điểm trung bình tích lũy (GPA) và ngưỡng xếp loại tốt nghiệp?',
  },
  {
    topic: 'exam',
    text: 'Thủ tục xin hoãn thi hoặc phúc khảo bài thi cuối kỳ cần làm trong bao lâu?',
  },
  {
    topic: 'scholarship',
    text: 'Điều kiện điểm học tập và điểm rèn luyện để xét học bổng khuyến khích học tập?',
  },
  {
    topic: 'procedure',
    text: 'Quy định về bảo lưu kết quả học tập, học lại và cải thiện điểm học phần?',
  },
];

const INITIAL_MESSAGES: ChatMessage[] = [
  {
    id: 'welcome',
    role: 'assistant',
    tag: 'TRỢ LÝ QUY CHẾ HUP',
    text: 'Xin chào! Đây là khu vực trợ lý AI hỗ trợ tra cứu quy định, quy chế đào tạo, thi cử, học bổng và thủ tục sinh viên của Trường Đại học Dược Hà Nội.\n\nHiện trang đang ở giai đoạn hoàn thiện giao diện (chưa kết nối mô hình AI và kho văn bản chính thức). Bạn có thể xem trước bố cục và thử bấm các câu hỏi gợi ý bên dưới.',
  },
];

export default function PolicyAssistantPage() {
  const [selectedTopic, setSelectedTopic] = useState<PolicyTopic>('all');
  const [messages, setMessages] = useState<ChatMessage[]>(INITIAL_MESSAGES);
  const [draft, setDraft] = useState('');

  const visibleSuggestions =
    selectedTopic === 'all'
      ? SUGGESTED_QUESTIONS
      : SUGGESTED_QUESTIONS.filter((q) => q.topic === selectedTopic);

  const handlePreviewSend = (textToSend?: string) => {
    const content = (textToSend ?? draft).trim();
    if (!content) return;

    const now = Date.now();
    const userMsg: ChatMessage = {
      id: `u-${now}`,
      role: 'user',
      text: content,
    };
    const previewReply: ChatMessage = {
      id: `a-${now + 1}`,
      role: 'assistant',
      tag: 'BẢN XEM TRƯỚC GIAO DIỆN',
      text: 'Tính năng trả lời tự động bằng AI chưa được kích hoạt ở bản giao diện này. Khi hoàn thiện, trợ lý sẽ tra cứu trực tiếp từ bộ văn bản quy chế, quy định của Trường Đại học Dược Hà Nội và trích dẫn điều khoản liên quan cho câu hỏi của bạn.',
    };

    setMessages((prev) => [...prev, userMsg, previewReply]);
    if (!textToSend) setDraft('');
  };

  const handleReset = () => {
    setMessages(INITIAL_MESSAGES);
    setDraft('');
  };

  return (
    <div className="arionear-container py-6 md:py-10">
      {/* Editorial Header */}
      <section className="border-b-2 border-ink pb-7 mb-8">
        <div className="flex flex-wrap items-center gap-2.5 mb-3">
          <span className="label-red">TRỢ LÝ AI &bull; QUY ĐỊNH &amp; CHÍNH SÁCH</span>
          <span className="font-mono text-[10px] uppercase tracking-[0.14em] px-2 py-0.5 border border-ink/30 bg-paper-light text-ink-lighter">
            Giao diện xem trước
          </span>
        </div>
        <h1 className="page-heading max-w-3xl mb-3">
          Hỏi đáp <span className="italic text-red">quy chế</span> nhà trường
        </h1>
        <p className="subheading max-w-2xl">
          Tra cứu nhanh các quy định đào tạo tín chỉ, thi cử, điểm rèn luyện, học bổng và thủ tục
          dành cho sinh viên Trường Đại học Dược Hà Nội.
        </p>
      </section>

      {/* Main 2-column workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left column: Scope & Topics */}
        <aside className="lg:col-span-4 space-y-6">
          <div className="border-2 border-ink bg-paper shadow-[5px_5px_0px_0px_#111] p-5 space-y-4">
            <div className="flex items-center gap-2.5 pb-3 border-b border-ink/20">
              <div className="w-9 h-9 border border-ink bg-ink text-paper flex items-center justify-center shrink-0">
                <Bot size={18} strokeWidth={1.7} />
              </div>
              <div>
                <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-red">
                  PHẠM VI HỖ TRỢ
                </p>
                <h2 className="font-serif font-bold text-base text-ink">Chủ đề quy định</h2>
              </div>
            </div>

            <div className="space-y-1.5">
              {TOPICS.map((topic) => {
                const Icon = topic.icon;
                const active = selectedTopic === topic.id;
                return (
                  <button
                    key={topic.id}
                    type="button"
                    onClick={() => setSelectedTopic(topic.id)}
                    className={`w-full flex items-center gap-2.5 px-3 py-2.5 text-left font-sans text-body-sm border transition-colors ${
                      active
                        ? 'border-ink bg-ink text-paper font-medium'
                        : 'border-ink/20 bg-paper-light text-ink-light hover:border-ink hover:text-ink'
                    }`}
                  >
                    <Icon size={15} className={active ? 'text-red-light' : 'text-red'} />
                    <span>{topic.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="border border-ink/30 bg-paper-light p-5 space-y-2.5">
            <div className="flex items-center gap-2">
              <Info size={15} className="text-red shrink-0" />
              <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-ink font-semibold">
                Lưu ý sử dụng
              </p>
            </div>
            <p className="text-body-sm text-ink-lighter leading-relaxed">
              Đây mới là giao diện mẫu trước khi tích hợp AI. Khi đi vào hoạt động, câu trả lời sẽ
              chỉ mang tính tham khảo nhanh; với các thủ tục quan trọng, bạn vẫn nên đối chiếu văn
              bản gốc của Phòng Đào tạo / Phòng Công tác Sinh viên.
            </p>
          </div>
        </aside>

        {/* Right column: Chat Window */}
        <section className="lg:col-span-8 border-2 border-ink bg-paper shadow-[6px_6px_0px_0px_#111] flex flex-col min-h-[560px]">
          {/* Chat Header */}
          <div className="px-5 py-4 border-b-2 border-ink bg-paper-light flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 border border-ink bg-paper flex items-center justify-center shrink-0">
                <Sparkles size={17} className="text-red" />
              </div>
              <div>
                <h2 className="font-serif font-bold text-base text-ink leading-tight">
                  Trợ lý Quy chế &amp; Chính sách HUP
                </h2>
                <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink-lighter mt-0.5 flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-amber-500 inline-block" />
                  Chế độ xem trước UI &bull; Chưa kết nối AI
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleReset}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-ink/30 bg-paper font-mono text-[10px] uppercase tracking-[0.12em] text-ink-lighter hover:border-ink hover:text-ink transition-colors"
            >
              <RotateCcw size={12} /> Làm mới
            </button>
          </div>

          {/* Messages Stream */}
          <div className="flex-1 p-5 md:p-6 space-y-5 overflow-y-auto max-h-[460px]">
            {messages.map((msg) => {
              const isUser = msg.role === 'user';
              return (
                <div
                  key={msg.id}
                  className={`flex items-start gap-3 ${isUser ? 'flex-row-reverse' : ''}`}
                >
                  <div
                    className={`w-8 h-8 border border-ink flex items-center justify-center shrink-0 mt-0.5 ${
                      isUser ? 'bg-ink text-paper' : 'bg-paper-light text-red'
                    }`}
                  >
                    {isUser ? <User size={15} /> : <Bot size={16} />}
                  </div>

                  <div
                    className={`max-w-[85%] border p-4 ${
                      isUser
                        ? 'border-ink bg-ink text-paper'
                        : 'border-ink/25 bg-paper-light text-ink'
                    }`}
                  >
                    {msg.tag && !isUser && (
                      <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-red mb-1.5">
                        {msg.tag}
                      </p>
                    )}
                    <p
                      className={`font-sans text-body-sm leading-relaxed whitespace-pre-line ${
                        isUser ? 'text-paper' : 'text-ink-light'
                      }`}
                    >
                      {msg.text}
                    </p>
                  </div>
                </div>
              );
            })}

            {/* Suggested Questions */}
            <div className="pt-3 border-t border-ink/15">
              <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-lighter mb-3">
                Câu hỏi gợi ý
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {visibleSuggestions.map((item) => (
                  <button
                    key={item.text}
                    type="button"
                    onClick={() => handlePreviewSend(item.text)}
                    className="text-left p-3 border border-ink/25 bg-paper hover:border-red hover:bg-paper-light transition-colors font-sans text-xs text-ink leading-relaxed"
                  >
                    {item.text}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Input Composer */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handlePreviewSend();
            }}
            className="p-4 border-t-2 border-ink bg-paper-light"
          >
            <div className="flex items-end gap-2.5">
              <textarea
                rows={1}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    handlePreviewSend();
                  }
                }}
                placeholder="Nhập câu hỏi về quy chế đào tạo, học bổng, thi cử..."
                className="input-field bg-paper py-2.5 px-3.5 min-h-[44px] max-h-[120px] resize-none flex-1"
              />
              <button
                type="submit"
                disabled={!draft.trim()}
                className="btn-primary min-h-[44px] px-4 py-2.5 text-xs shrink-0 disabled:opacity-45"
                aria-label="Gửi câu hỏi"
              >
                <Send size={15} />
                <span className="hidden sm:inline">Gửi</span>
              </button>
            </div>
            <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink-lighter mt-2">
              Chỉ mới là giao diện mẫu &bull; Chưa kết nối API AI
            </p>
          </form>
        </section>
      </div>
    </div>
  );
}
