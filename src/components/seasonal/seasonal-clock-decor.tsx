'use client';

import { useEffect, useState } from 'react';
import { useSeasonal } from './seasonal-context';

function NewYearCountdown({ targetYear }: { targetYear: number }) {
  const [remaining, setRemaining] = useState<{ d: number; h: number; m: number; s: number } | null>(null);

  useEffect(() => {
    // Target is 00:00:00 Jan 1 of targetYear in Vietnam GMT+7 == Dec 31 (targetYear-1) 17:00:00 UTC
    const targetMs = Date.UTC(targetYear, 0, 1, -7, 0, 0);

    const update = () => {
      const diff = targetMs - Date.now();
      if (diff <= 0) {
        setRemaining(null);
        return;
      }
      const totalSec = Math.floor(diff / 1000);
      const d = Math.floor(totalSec / 86400);
      const h = Math.floor((totalSec % 86400) / 3600);
      const m = Math.floor((totalSec % 3600) / 60);
      const s = totalSec % 60;
      setRemaining({ d, h, m, s });
    };

    update();
    const id = setInterval(update, 1000);
    return () => clearInterval(id);
  }, [targetYear]);

  if (!remaining) return null;

  return (
    <div className="mt-4 p-3 border border-ink/25 bg-paper-light">
      <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-red mb-1.5">
        Đếm ngược đến giao thừa {targetYear}
      </p>
      <div className="grid grid-cols-4 gap-2 text-center">
        {[
          { v: remaining.d, label: 'Ngày' },
          { v: remaining.h, label: 'Giờ' },
          { v: remaining.m, label: 'Phút' },
          { v: remaining.s, label: 'Giây' },
        ].map(({ v, label }) => (
          <div key={label} className="border border-ink/20 bg-paper py-1.5">
            <p className="font-serif font-bold text-lg text-ink leading-none">
              {String(v).padStart(2, '0')}
            </p>
            <p className="font-mono text-[9px] uppercase text-ink-lighter mt-1">{label}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

export function SeasonalClockTopBorder() {
  const { active } = useSeasonal();
  if (!active || !active.event.decor_config.clockDecor) return null;

  const key = active.event.event_key;

  if (key === 'christmas') {
    return (
      <div aria-hidden="true" className="pointer-events-none select-none -mx-8 -mt-8 mb-5 overflow-hidden">
        <svg viewBox="0 0 400 18" preserveAspectRatio="none" className="w-full h-4">
          <rect width="400" height="4" fill="#B83020" />
          <path
            d="M0,4 L400,4 L400,10 Q370,17 340,10 T280,12 T220,9 T160,14 T100,9 T40,13 T0,10 Z"
            fill="#FFFFFF"
            stroke="#111111"
            strokeWidth="0.9"
          />
        </svg>
      </div>
    );
  }

  if (key === 'mid_autumn') {
    // Full moon & jade rabbit badge at top of clock card
    return (
      <div
        aria-hidden="true"
        className="pointer-events-none select-none -mx-8 -mt-8 mb-5 px-6 py-2.5 bg-[#1B1E2E] text-paper flex items-center justify-between border-b border-ink"
      >
        <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#FDE68A]">
          Trăng rằm tháng Tám • Thỏ Ngọc
        </span>
        <svg viewBox="0 0 40 40" className="w-9 h-9 shrink-0">
          <circle cx="20" cy="20" r="16" fill="#FEF08A" stroke="#C26D1F" strokeWidth="1.2" />
          {/* Jade rabbit silhouette */}
          <ellipse cx="18" cy="25" rx="6" ry="5" fill="#C26D1F" opacity="0.6" />
          <circle cx="23" cy="19" r="3.6" fill="#C26D1F" opacity="0.6" />
          <ellipse cx="22" cy="13" rx="1.3" ry="4" transform="rotate(-14 22 13)" fill="#C26D1F" opacity="0.6" />
          <ellipse cx="25" cy="13.5" rx="1.2" ry="3.8" transform="rotate(10 25 13.5)" fill="#C26D1F" opacity="0.6" />
        </svg>
      </div>
    );
  }

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none -mx-8 -mt-8 mb-5 h-1.5"
      style={{ backgroundColor: active.event.accent_color }}
    />
  );
}

export function SeasonalClockGreeting() {
  const { active } = useSeasonal();
  if (!active || !active.event.decor_config.clockDecor) return null;

  const showCountdown =
    active.event.event_key === 'new_year' && active.event.decor_config.countdownToNewYear;

  return (
    <div
      className="mt-5 pt-4 border-t border-ink/15 text-center"
      style={{ borderTopColor: `${active.event.accent_color}45` }}
    >
      <p
        className="font-mono text-[10px] uppercase tracking-[0.14em] mb-1"
        style={{ color: active.event.accent_color }}
      >
        {active.event.name}
      </p>
      {active.resolvedGreeting && (
        <p className="font-sans text-body-sm text-ink leading-relaxed">
          {active.resolvedGreeting}
        </p>
      )}
      {showCountdown && <NewYearCountdown targetYear={active.vnYear} />}
    </div>
  );
}
