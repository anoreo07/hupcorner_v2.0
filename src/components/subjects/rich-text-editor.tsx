'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  Bold,
  Italic,
  Underline,
  Heading3,
  List,
  ListOrdered,
  Quote,
  RemoveFormatting,
  Pilcrow,
} from 'lucide-react';
import { extractPlainTextFromHtml, sanitizeRichTextHtml } from '@/lib/rich-text';

interface RichTextEditorProps {
  value: string;
  onChange: (html: string) => void;
  placeholder?: string;
  disabled?: boolean;
  /** Increment to force-sync external value (e.g. inserting prompt template or resetting form) */
  syncKey?: number;
}

export function RichTextEditor({
  value,
  onChange,
  placeholder = 'Chia sẻ trải nghiệm thực tế của bạn về môn học này...',
  disabled = false,
  syncKey = 0,
}: RichTextEditorProps) {
  const editorRef = useRef<HTMLDivElement | null>(null);
  const [focused, setFocused] = useState(false);

  // Sync external value changes (initial load, template insert, reset)
  useEffect(() => {
    const el = editorRef.current;
    if (!el) return;
    if (el.innerHTML !== value) {
      el.innerHTML = value;
    }
  }, [syncKey]);

  const emitChange = () => {
    const el = editorRef.current;
    if (!el) return;
    onChange(el.innerHTML);
  };

  const exec = (command: string, commandValue?: string) => {
    if (disabled) return;
    editorRef.current?.focus();
    try {
      document.execCommand(command, false, commandValue);
    } catch {
      // ignore unsupported browser command
    }
    emitChange();
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (disabled) return;
    const htmlData = e.clipboardData.getData('text/html');
    const plainData = e.clipboardData.getData('text/plain');
    if (htmlData) {
      const safe = sanitizeRichTextHtml(htmlData);
      document.execCommand('insertHTML', false, safe);
    } else if (plainData) {
      document.execCommand('insertText', false, plainData);
    }
    emitChange();
  };

  const plainText = extractPlainTextFromHtml(value);
  const isEmpty = plainText.length === 0;

  const toolbarButtons = [
    { label: 'In đậm (Ctrl+B)', icon: Bold, onClick: () => exec('bold') },
    { label: 'In nghiêng (Ctrl+I)', icon: Italic, onClick: () => exec('italic') },
    { label: 'Gạch chân (Ctrl+U)', icon: Underline, onClick: () => exec('underline') },
    { label: 'Tiêu đề mục', icon: Heading3, onClick: () => exec('formatBlock', '<h3>') },
    { label: 'Đoạn văn thường', icon: Pilcrow, onClick: () => exec('formatBlock', '<p>') },
    { label: 'Danh sách chấm', icon: List, onClick: () => exec('insertUnorderedList') },
    { label: 'Danh sách đánh số', icon: ListOrdered, onClick: () => exec('insertOrderedList') },
    { label: 'Trích dẫn', icon: Quote, onClick: () => exec('formatBlock', '<blockquote>') },
    { label: 'Xóa định dạng', icon: RemoveFormatting, onClick: () => exec('removeFormat') },
  ];

  return (
    <div
      className={`border bg-paper transition-colors ${
        focused ? 'border-red' : 'border-ink'
      } ${disabled ? 'opacity-60 pointer-events-none' : ''}`}
    >
      {/* Toolbar */}
      <div
        role="toolbar"
        aria-label="Thanh công cụ định dạng văn bản"
        className="flex flex-wrap items-center gap-1 px-2.5 py-2 border-b border-ink/20 bg-paper-light"
      >
        {toolbarButtons.map(({ label, icon: Icon, onClick }) => (
          <button
            key={label}
            type="button"
            title={label}
            aria-label={label}
            onMouseDown={(e) => {
              // Keep text selection active when clicking toolbar buttons
              e.preventDefault();
              onClick();
            }}
            className="w-8 h-8 flex items-center justify-center border border-transparent text-ink-light hover:border-ink hover:bg-paper hover:text-ink transition-colors"
          >
            <Icon size={15} strokeWidth={1.75} />
          </button>
        ))}
      </div>

      {/* Editable Area */}
      <div className="relative">
        {isEmpty && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-3.5 left-4 right-4 font-sans text-body-sm text-ink-muted select-none"
          >
            {placeholder}
          </div>
        )}
        <div
          ref={editorRef}
          contentEditable={!disabled}
          suppressContentEditableWarning
          onInput={emitChange}
          onPaste={handlePaste}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          aria-label="Nội dung đánh giá môn học"
          className="course-review-prose min-h-[200px] max-h-[420px] overflow-y-auto px-4 py-3.5 text-body-sm text-ink focus:outline-none"
        />
      </div>

      {/* Footer counter */}
      <div className="flex items-center justify-between px-3.5 py-1.5 border-t border-ink/15 bg-paper-light font-mono text-[10px] uppercase tracking-wider text-ink-lighter">
        <span>Hỗ trợ: in đậm, in nghiêng, gạch chân, tiêu đề, danh sách</span>
        <span className={plainText.length > 0 && plainText.length < 15 ? 'text-red' : ''}>
          {plainText.length.toLocaleString('vi-VN')} / 10.000 ký tự
        </span>
      </div>
    </div>
  );
}
