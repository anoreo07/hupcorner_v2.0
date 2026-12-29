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

export default function PolicyAssistantPage() {
  const [selectedTopic, setSelectedTopic] = useState<PolicyTopic>('all');

  return (
    <div className="arionear-container py-6 md:py-10">
      {/* Editorial Header */}
      <section className="border-b-2 border-ink pb-7 mb-8">
        <div className="flex flex-wrap items-center gap-2.5 mb-3">
          <span className="label-red">TRỢ LÝ AI &bull; QUY ĐỊNH &amp; THỦ TỤC HUP</span>
          <span className="font-mono text-[10px] uppercase tracking-[0.14em] px-2 py-0.5 border border-ink/30 bg-paper-light text-ink-lighter">
            RAG có trích dẫn nguồn gốc
          </span>
        </div>
        <h1 className="page-heading max-w-3xl mb-3">
          Hỏi đáp <span className="italic text-red">quy chế</span> nhà trường
        </h1>
        <p className="subheading max-w-2xl">
          Tra cứu quy chế đào tạo tín chỉ, thi cử, phúc khảo, chuẩn đầu ra tiếng Anh, học bổng,
          điểm rèn luyện và thủ tục sinh viên Trường Đại học Dược Hà Nội — chỉ trả lời dựa trên văn
          bản chính thức kèm nguồn đối chiếu.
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
                Nguyên tắc tra cứu &amp; Hạn mức
              </p>
            </div>
            <ul className="text-body-sm text-ink-lighter leading-relaxed space-y-1.5 list-disc pl-4">
              <li>Chỉ sử dụng văn bản quy định công khai của HUP (không dùng tài liệu người dùng tải lên).</li>
              <li>Hạn mức/ngày: Khách <strong>1 lượt</strong>, tài khoản thường <strong>5 lượt</strong>, Sinh viên Dược đã xác minh <strong>10 lượt</strong>.</li>
              <li>Với các thủ tục quan trọng, luôn bấm mở nguồn trích dẫn để đối chiếu văn bản gốc trước khi quyết định.</li>
            </ul>
          </div>
        </aside>

        {/* Right column: Shared Policy Chat Panel */}
        <section className="lg:col-span-8">
          <PolicyChatPanel mode="page" selectedTopic={selectedTopic} />
        </section>
      </div>
    </div>
  );
}
