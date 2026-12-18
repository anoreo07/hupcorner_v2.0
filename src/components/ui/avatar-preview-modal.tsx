'use client';

import { useEffect } from 'react';
import { X } from 'lucide-react';

interface AvatarPreviewModalProps {
  open: boolean;
  onClose: () => void;
  avatarUrl?: string | null;
  name: string;
  username?: string | null;
}

export function resolveAvatarSrc(avatarUrl?: string | null): string | null {
  if (!avatarUrl) return null;
  if (avatarUrl.startsWith('http://') || avatarUrl.startsWith('https://') || avatarUrl.startsWith('/')) {
    return avatarUrl;
  }
  return `/api/telegram/preview?fileId=${encodeURIComponent(avatarUrl)}&mimeType=image/jpeg`;
}

export function AvatarPreviewModal({
  open,
  onClose,
  avatarUrl,
  name,
  username,
}: AvatarPreviewModalProps) {
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const src = resolveAvatarSrc(avatarUrl);

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-ink/60 p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Xem ảnh đại diện"
    >
      <div
        className="w-full max-w-md border-2 border-ink bg-paper shadow-[8px_8px_0px_0px_#111] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-ink">
          <div>
            <p className="label-red">ẢNH ĐẠI DIỆN</p>
            <p className="font-serif font-bold text-ink text-base mt-0.5">{name}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="w-8 h-8 border border-ink flex items-center justify-center text-ink hover:bg-ink hover:text-paper transition-colors"
          >
            <X size={16} strokeWidth={1.75} />
          </button>
        </div>

        <div className="p-6 bg-paper-light flex items-center justify-center">
          <div className="w-full aspect-square max-h-[360px] border-2 border-ink bg-paper overflow-hidden flex items-center justify-center">
            {src ? (
              <img
                src={src}
                alt={`Ảnh đại diện của ${name}`}
                className="w-full h-full object-contain bg-paper"
              />
            ) : (
              <div className="w-full h-full bg-ink-lighter flex flex-col items-center justify-center text-paper gap-2">
                <span className="font-serif text-7xl font-bold">
                  {(name || 'U').charAt(0).toUpperCase()}
                </span>
                <span className="font-mono text-meta uppercase tracking-[0.15em] text-paper/80">
                  Chưa có ảnh đại diện
                </span>
              </div>
            )}
          </div>
        </div>

        <div className="px-5 py-3 border-t border-ink/20 bg-paper flex items-center justify-between">
          <span className="font-mono text-meta text-ink-lighter">
            {username ? `@${username}` : 'HUP Corner'}
          </span>
          <button
            type="button"
            onClick={onClose}
            className="font-mono text-meta uppercase tracking-[0.15em] text-ink hover:text-red transition-colors"
          >
            Đóng [ESC]
          </button>
        </div>
      </div>
    </div>
  );
}
