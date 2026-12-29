'use client';

import { useState } from 'react';
import { usePathname } from 'next/navigation';
import { ChatbotAvatarIcon } from './chatbot-avatar-icon';
import { PolicyChatPanel } from './policy-chat-panel';

/**
 * Floating bottom-right launcher + chat drawer (Section 10):
 * - z-[45] sits cleanly above SeasonalOverlay (z-30) & Sidebar (z-40),
 *   below Header dropdowns (z-50) & WelcomeModal (z-[9999]).
 * - On mobile (<640px), expands fullscreen with h-[100dvh] at z-[60]
 *   so virtual keyboards never obscure the input composer.
 * - Hidden on /policy-assistant so it does not duplicate the dedicated page.
 */
export function FloatingPolicyChat() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  if (pathname?.startsWith('/policy-assistant')) {
    return null;
  }

  return (
    <>
      {!open && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Mở trợ lý AI hỏi đáp quy chế HUP"
          className="fixed bottom-5 right-5 z-[45] min-w-[48px] min-h-[48px] px-3.5 py-2 border-2 border-ink bg-ink text-paper shadow-[4px_4px_0px_0px_#D43B2C] hover:bg-red hover:border-ink transition-colors motion-reduce:transition-none inline-flex items-center gap-2.5 font-mono text-xs uppercase tracking-[0.12em]"
        >
          <ChatbotAvatarIcon size={28} className="border border-paper/40 bg-paper" />
          <span className="hidden sm:inline">Hỏi quy chế AI</span>
        </button>
      )}

      {open && (
        <div
          className="fixed inset-0 z-[60] h-[100dvh] sm:inset-auto sm:bottom-5 sm:right-5 sm:z-[45] sm:w-[420px] sm:h-[600px] sm:max-h-[calc(100dvh-6rem)]"
          role="dialog"
          aria-label="Trợ lý AI Hỏi đáp Quy chế HUP"
        >
          <PolicyChatPanel mode="floating" onCloseFloating={() => setOpen(false)} />
        </div>
      )}
    </>
  );
}
