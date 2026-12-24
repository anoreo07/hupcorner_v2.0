'use client';

import { useState } from 'react';
import { X, RefreshCw } from 'lucide-react';
import { DEFAULT_LUCKY_WISHES } from '@/lib/seasonal/presets';
import { getCanChiYear } from '@/lib/seasonal/lunar';

interface SeasonalLuckyEnvelopeProps {
  wishes?: string[];
  vnYear: number;
}

/**
 * Interactive Lunar New Year lucky envelope (Bao lì xì) tucked unobtrusively at bottom-right.
 * Clicking opens a study wish from the admin-configurable list.
 */
export function SeasonalLuckyEnvelope({ wishes, vnYear }: SeasonalLuckyEnvelopeProps) {
  const pool = wishes && wishes.length > 0 ? wishes : DEFAULT_LUCKY_WISHES;
  const [open, setOpen] = useState(false);
  const [wishIdx, setWishIdx] = useState(0);

  const pickRandom = () => {
    if (pool.length <= 1) {
      setWishIdx(0);
      return;
    }
    let next = Math.floor(Math.random() * pool.length);
    if (next === wishIdx) next = (next + 1) % pool.length;
    setWishIdx(next);
  };

  const handleOpen = () => {
    pickRandom();
    setOpen(true);
  };

  const canChi = getCanChiYear(vnYear);

  return (
    <>
      <button
        type="button"
        onClick={handleOpen}
        aria-label="Mở bao lì xì nhận lời chúc học tập"
        className="fixed bottom-5 right-5 z-40 group flex items-center gap-2 border-2 border-ink bg-[#C62828] text-paper px-3.5 py-2.5 shadow-[4px_4px_0px_0px_#111] hover:translate-x-[2px] hover:translate-y-[2px] hover:shadow-[2px_2px_0px_0px_#111] transition-all"
      >
        <svg viewBox="0 0 26 32" className="w-5 h-6 shrink-0" aria-hidden="true">
          <rect x="1" y="1" width="24" height="30" rx="2" fill="#B71C1C" stroke="#FACC15" strokeWidth="1.5" />
          <path d="M1 10 Q13 18 25 10" fill="none" stroke="#FACC15" strokeWidth="1.5" />
          <circle cx="13" cy="14" r="3.5" fill="#FACC15" />
        </svg>
        <span className="font-mono text-[11px] uppercase tracking-wider font-medium">
          Lì xì Xuân
        </span>
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 bg-ink/50 flex items-center justify-center p-4"
          onClick={() => setOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Lời chúc đầu xuân"
        >
          <div
            className="w-full max-w-md border-2 border-ink bg-paper shadow-[8px_8px_0px_0px_#111] overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-[#C62828] text-paper px-6 py-4 flex items-center justify-between border-b-2 border-ink">
              <div>
                <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#FEF08A]">
                  LÌ XÌ HỌC TẬP • XUÂN {canChi.toUpperCase()} {vnYear}
                </p>
                <h3 className="font-serif text-xl font-bold mt-0.5">Chúc mừng năm mới!</h3>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="p-1 text-paper/80 hover:text-paper"
                aria-label="Đóng"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-6 text-center space-y-5">
              <p className="font-serif text-lg text-ink leading-relaxed">
                &ldquo;{pool[wishIdx]}&rdquo;
              </p>

              <div className="flex items-center justify-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={pickRandom}
                  className="inline-flex items-center gap-1.5 border border-ink bg-paper-light px-4 py-2 font-mono text-xs uppercase tracking-wider text-ink hover:bg-ink hover:text-paper transition-colors"
                >
                  <RefreshCw size={13} /> Rút lời chúc khác
                </button>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="bg-[#C62828] text-paper border border-ink px-4 py-2 font-mono text-xs uppercase tracking-wider hover:bg-ink transition-colors"
                >
                  Cảm ơn!
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
