'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useSession } from 'next-auth/react';
import { cn } from '@/lib/utils';
import { isPharmacyOrAdmin } from '@/lib/auth-helpers';
import { Home, BookOpen, GraduationCap, FileText, Video, MessageCircle, Star, X, Sparkles, Bot } from 'lucide-react';
import { useSeasonal } from '@/components/seasonal/seasonal-context';
import { PharmacyAccessModal } from '@/components/auth/pharmacy-access-modal';

interface SidebarProps {
  open: boolean;
  onClose: () => void;
}

const sidebarItems = [
  { href: '/home', label: 'Trang chủ', icon: Home },
  { href: '/all-majors', label: 'Tài liệu', icon: BookOpen },
  { href: '/subjects', label: 'Môn học', icon: GraduationCap },
  { href: '/exam-prep', label: 'Ôn thi', icon: FileText },
  { href: '/video-lectures', label: 'Bài giảng', icon: Video, requiredRole: 'PHARMACY_STUDENT' },
  { href: '/policy-assistant', label: 'Hỏi đáp quy chế', icon: Bot, badge: 'AI' },
  { href: '/forum', label: 'Diễn đàn', icon: MessageCircle },
  { href: '/feedback', label: 'Đánh giá', icon: Star },
];

export function Sidebar({ open, onClose }: SidebarProps) {
  const pathname = usePathname();
  const { data: session } = useSession();
  const { rawActive: seasonalRawActive, effectsDisabled, toggleEffectsDisabled } = useSeasonal();
  const [pharmacyModalOpen, setPharmacyModalOpen] = useState(false);
  const user = session?.user as any;

  const isActive = (href: string) => {
    if (href === '/home') return pathname === '/home' || pathname === '/';
    return pathname.startsWith(href);
  };

  const handleRestrictedClick = (e: React.MouseEvent, item: typeof sidebarItems[0]) => {
    if (item.requiredRole) {
      const userRole = user?.role;
      if (!isPharmacyOrAdmin(userRole)) {
        e.preventDefault();
        setPharmacyModalOpen(true);
      }
    }
    onClose();
  };

  return (
    <>
      {open && (
        <div className="fixed inset-0 bg-ink/40 z-30" onClick={onClose} />
      )}

      <aside
        className={cn(
          'fixed top-16 md:top-20 left-0 z-40 w-64 h-[calc(100vh-4rem)] md:h-[calc(100vh-5rem)] bg-paper border-r border-ink overflow-y-auto transition-transform duration-200 flex flex-col',
          open ? 'translate-x-0' : '-translate-x-full'
        )}
      >
        <div className="flex items-center justify-between px-4 py-3 shrink-0">
          <span className="font-mono text-meta uppercase tracking-widest text-ink-lighter">Menu</span>
          <button onClick={onClose} className="text-ink-lighter hover:text-ink">
            <X size={20} />
          </button>
        </div>

        <nav className="py-3 flex-1">
          {sidebarItems.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={(e) => handleRestrictedClick(e, item)}
                className={cn(
                  'flex items-center gap-3 px-5 py-3 font-sans text-body-sm transition-colors border-l-2',
                  active
                    ? 'text-ink font-semibold border-l-red bg-red/5'
                    : 'text-ink-lighter font-normal border-l-transparent hover:text-ink hover:bg-paper-light'
                )}
              >
                <Icon size={18} className={active ? 'text-red' : ''} />
                <span className="flex-1">{item.label}</span>
                {'badge' in item && item.badge && (
                  <span className="font-mono text-[9px] uppercase tracking-wider px-1.5 py-0.5 border border-red text-red bg-red/5 leading-none">
                    {item.badge}
                  </span>
                )}
              </Link>
            );
          })}
          {/* Mobile (<768px) seasonal effects toggle inside menu drawer */}
          {seasonalRawActive && (
            <div className="md:hidden mt-3 mx-4 pt-3 border-t border-ink/20">
              <button
                type="button"
                onClick={toggleEffectsDisabled}
                aria-pressed={!effectsDisabled}
                className="w-full min-h-[44px] flex items-center justify-between gap-2 px-3 py-2.5 border border-ink bg-paper-light text-left hover:bg-paper transition-colors"
              >
                <span className="inline-flex items-center gap-2 font-sans text-body-sm font-medium text-ink">
                  <Sparkles size={16} className={effectsDisabled ? 'text-ink-lighter opacity-50' : 'text-red'} />
                  <span>{effectsDisabled ? 'Bật hiệu ứng' : 'Tắt hiệu ứng'}</span>
                </span>
                <span
                  className={`font-mono text-[10px] uppercase tracking-wider px-2 py-0.5 border shrink-0 ${
                    effectsDisabled
                      ? 'border-ink/30 text-ink-lighter bg-paper'
                      : 'border-red text-red bg-red/5'
                  }`}
                >
                  {effectsDisabled ? 'Đang tắt' : 'Đang bật'}
                </span>
              </button>
            </div>
          )}
        </nav>
      </aside>

      <PharmacyAccessModal
        open={pharmacyModalOpen}
        onClose={() => setPharmacyModalOpen(false)}
      />
    </>
  );
}
