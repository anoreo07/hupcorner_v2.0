'use client';

import { useState } from 'react';
import {
  Bot,
  BookMarked,
  Scale,
  Award,
  FileCheck2,
  ClipboardList,
  Info,
  ChevronDown,
} from 'lucide-react';
import { PolicyChatPanel } from '@/components/chatbot/policy-chat-panel';

type PolicyTopic = 'all' | 'academic' | 'exam' | 'scholarship' | 'procedure';

const TOPICS: Array<{ id: PolicyTopic; label: string; icon: typeof Scale }> = [
  { id: 'all', label: 'Tất cả chủ đề', icon: BookMarked },
  { id: 'academic', label: 'Đào tạo & Tín chỉ', icon: Scale },
  { id: 'exam', label: 'Thi cử & Điểm số', icon: FileCheck2 },
  { id: 'scholarship', label: 'Học bổng & Rèn luyện', icon: Award },
  { id: 'procedure', label: 'Thủ tục sinh viên', icon: ClipboardList },
];

function PrinciplesAccordion({
  open,
  onToggle,
}: {
  open: boolean;
  onToggle: () => void;
}) {
  return (
    <div className="border border-ink/30 bg-paper-light">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className="w-full min-h-[40px] px-4 py-2.5 flex items-center justify-between gap-2 text-left hover:bg-paper transition-colors"
      >
        <span className="flex items-center gap-2 min-w-0">
          <Info size={15} className="text-red shrink-0" />
          <span className="font-mono text-xs uppercase tracking-[0.12em] text-ink font-semibold truncate">
            Nguyên tắc tra cứu
          </span>
        </span>
        <ChevronDown
          size={16}
          className={`text-ink-lighter shrink-0 transition-transform duration-150 ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>
      {open && (
        <div className="px-4 pb-4 pt-2 border-t border-ink/15">
          <ul className="text-sm text-ink-light leading-relaxed space-y-1.5 list-disc pl-4">
            <li>
              Chỉ sử dụng văn bản quy định công khai của HUP (không dùng tài liệu người dùng tải lên).
            </li>
            <li>
              Hạn mức/ngày: Khách <strong>1 lượt</strong>, tài khoản thường <strong>5 lượt</strong>, Sinh viên Dược đã xác minh <strong>10 lượt</strong>.
            </li>
            <li>
              Với các thủ tục quan trọng, luôn bấm mở nguồn trích dẫn để đối chiếu văn bản gốc trước khi quyết định.
            </li>
          </ul>
        </div>
      )}
    </div>
  );
}

export default function PolicyAssistantPage() {
  const [selectedTopic, setSelectedTopic] = useState<PolicyTopic>('all');
  const [principlesOpen, setPrinciplesOpen] = useState(false);

  return (
    <div className="w-full lg:w-[min(1440px,94vw)] max-w-full mx-auto px-3 sm:px-4 lg:px-4 pt-5 pb-4 lg:pt-6 lg:pb-5">
      {/* Compact Editorial Header — clears seasonal garland & keeps chat + input above the fold */}
      <section className="border-b-2 border-ink pb-2 mb-2.5 lg:pb-2.5 lg:mb-3.5 flex flex-col gap-1">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 min-w-0">
            <h1 className="font-serif font-bold text-xl sm:text-[26px] text-ink leading-tight tracking-tight">
              Hỏi đáp <span className="italic text-red">quy chế</span> nhà trường
            </h1>
            <span className="hidden sm:inline font-mono text-xs uppercase tracking-[0.12em] px-2 py-0.5 border border-ink/30 bg-paper-light text-ink-lighter">
              RAG có trích dẫn nguồn gốc
            </span>
          </div>
          <span className="hidden xl:inline font-mono text-xs uppercase tracking-[0.12em] text-red">
            TRỢ LÝ AI &bull; QUY ĐỊNH &amp; THỦ TỤC HUP
          </span>
        </div>
        <p className="font-sans text-xs sm:text-sm text-ink-lighter leading-snug line-clamp-2 sm:line-clamp-none">
          Tra cứu quy chế đào tạo, thi cử, phúc khảo, chuẩn tiếng Anh, học bổng, điểm rèn luyện và thủ tục sinh viên HUP từ văn bản chính thức.
        </p>
      </section>

      {/* Mobile & Tablet (<1024px): Horizontal scrollable topics strip */}
      <nav
        aria-label="Chủ đề quy định"
        className="lg:hidden mb-2.5 -mx-3 px-3 sm:-mx-4 sm:px-4 overflow-x-auto"
      >
        <div className="flex items-center gap-2 w-max pb-1">
          {TOPICS.map((topic) => {
            const Icon = topic.icon;
            const active = selectedTopic === topic.id;
            return (
              <button
                key={topic.id}
                type="button"
                onClick={() => setSelectedTopic(topic.id)}
                className={`min-h-[38px] shrink-0 whitespace-nowrap inline-flex items-center gap-2 px-3 py-1.5 font-sans text-sm border transition-colors ${
                  active
                    ? 'border-ink bg-ink text-paper font-medium'
                    : 'border-ink/25 bg-paper-light text-ink-light hover:border-ink hover:text-ink'
                }`}
              >
                <Icon size={15} className={active ? 'text-red-light' : 'text-red'} />
                <span>{topic.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Main workspace: Desktop 280px topics + remaining chat; <1024px full-width chat */}
      <div className="grid grid-cols-1 lg:grid-cols-[280px_minmax(0,1fr)] gap-4 lg:gap-5 items-start">
        {/* Desktop Left Column (280px): Topics + Collapsible Principles */}
        <aside className="hidden lg:flex lg:flex-col gap-4 min-w-0">
          <div className="border-2 border-ink bg-paper shadow-[5px_5px_0px_0px_#111] p-4 space-y-3">
            <div className="flex items-center gap-2.5 pb-2.5 border-b border-ink/20">
              <div className="w-9 h-9 border border-ink bg-ink text-paper flex items-center justify-center shrink-0">
                <Bot size={18} strokeWidth={1.7} />
              </div>
              <div className="min-w-0">
                <p className="font-mono text-xs uppercase tracking-[0.12em] text-red">
                  PHẠM VI HỖ TRỢ
                </p>
                <h2 className="font-serif font-bold text-base text-ink leading-tight">
                  Chủ đề quy định
                </h2>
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
                    className={`w-full min-h-[40px] flex items-center gap-2.5 px-3 py-2 text-left font-sans text-sm border transition-colors ${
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

          <PrinciplesAccordion
            open={principlesOpen}
            onToggle={() => setPrinciplesOpen((prev) => !prev)}
          />
        </aside>

        {/* Right / Main Column: Expanded Policy Chat Panel */}
        <section className="min-w-0 w-full">
          <PolicyChatPanel mode="page" selectedTopic={selectedTopic} />
        </section>

        {/* Mobile & Tablet (<1024px): Collapsible Principles below chat so chat stays above the fold */}
        <div className="lg:hidden min-w-0 w-full">
          <PrinciplesAccordion
            open={principlesOpen}
            onToggle={() => setPrinciplesOpen((prev) => !prev)}
          />
        </div>
      </div>
    </div>
  );
}
