'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useSession, signOut } from 'next-auth/react';
import { toast } from 'react-hot-toast';
import { isAdminRole } from '@/lib/auth-helpers';
import {
  LayoutGrid,
  FileCheck2,
  UserCheck,
  BookUp,
  ClipboardList,
  Megaphone,
  MessageSquareText,
  CalendarHeart,
  ExternalLink,
  LogOut,
  Menu,
  X,
  Shield,
  ChevronRight,
  Loader2,
  type LucideIcon,
} from 'lucide-react';
import { ChatbotAvatarIcon } from '@/components/chatbot/chatbot-avatar-icon';

interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon | typeof ChatbotAvatarIcon;
  external?: boolean;
}

interface NavGroup {
  heading: string;
  items: NavItem[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    heading: 'TỔNG QUAN',
    items: [
      { href: '/admin', label: 'Cổng quản trị', icon: LayoutGrid },
    ],
  },
  {
    heading: 'KIỂM DUYỆT',
    items: [
      { href: '/admin/dashboard', label: 'Kiểm duyệt tài liệu', icon: FileCheck2 },
      { href: '/admin/verifications', label: 'Xác nhận SV Dược', icon: UserCheck },
    ],
  },
  {
    heading: 'NỘI DUNG HỌC THUẬT',
    items: [
      { href: '/admin/subjects/upload', label: 'Tải lên môn học', icon: BookUp },
      { href: '/admin/exam-prep/upload', label: 'Đề cương ôn thi', icon: ClipboardList },
      { href: '/admin/notifications', label: 'Quản lý thông báo', icon: Megaphone },
      { href: '/admin/events', label: 'Mùa sự kiện', icon: CalendarHeart },
      { href: '/admin/chatbot', label: 'Trợ lý AI Quy chế', icon: ChatbotAvatarIcon },
    ],
  },
  {
    heading: 'CỘNG ĐỒNG',
    items: [
      { href: '/feedback', label: 'Đánh giá & Phản hồi', icon: MessageSquareText },
    ],
  },
];

interface AdminShellProps {
  title: string;
  eyebrow?: string;
  description?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
}

export function AdminShell({
  title,
  eyebrow = 'QUẢN TRỊ HỆ THỐNG',
  description,
  actions,
  children,
}: AdminShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { data: session, status } = useSession();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const isAuthorized = status === 'authenticated' && isAdminRole((session?.user as any)?.role);

  useEffect(() => {
    if (status === 'loading') return;
    if (!isAuthorized) {
      router.replace('/admin/login');
    }
  }, [status, isAuthorized, router]);

  useEffect(() => {
    setMobileMenuOpen(false);
  }, [pathname]);

  const handleLogout = async () => {
    await signOut({ redirect: false });
    toast.success('Đã đăng xuất quản trị');
    window.location.assign('/admin/login');
  };

  if (status === 'loading') {
    return (
      <div className="min-h-screen bg-paper flex flex-col items-center justify-center gap-3">
        <Loader2 size={28} className="animate-spin text-ink" />
        <p className="font-mono text-meta uppercase tracking-[0.15em] text-ink-lighter">
          Đang xác thực phiên quản trị...
        </p>
      </div>
    );
  }

  if (!isAuthorized) return null;

  const adminName = (session?.user as any)?.name || 'Administrator';
  const adminEmail = (session?.user as any)?.email || 'admin@hupcorner';

  const isNavActive = (href: string) => {
    if (href === '/admin') return pathname === '/admin';
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  const sidebarContent = (
    <div className="flex flex-col h-full bg-paper">
      {/* Brand header inside sidebar */}
      <div className="px-5 py-5 border-b border-ink flex items-center justify-between">
        <Link href="/admin" className="group block">
          <div className="flex items-center gap-2">
            <span className="font-serif font-bold text-xl text-ink tracking-tight leading-none">
              HUP Corner
            </span>
            <span className="px-1.5 py-0.5 bg-red text-paper font-mono text-[10px] uppercase tracking-[0.12em]">
              ADMIN
            </span>
          </div>
          <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-lighter mt-1">
            Editorial Control Desk
          </p>
        </Link>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          className="lg:hidden p-1.5 text-ink-lighter hover:text-ink"
          aria-label="Đóng menu"
        >
          <X size={18} />
        </button>
      </div>

      {/* Navigation groups */}
      <nav className="flex-1 overflow-y-auto py-5 px-3 space-y-6">
        {NAV_GROUPS.map((group) => (
          <div key={group.heading}>
            <p className="px-3 mb-2 font-mono text-[10px] uppercase tracking-[0.16em] text-ink-lighter">
              {group.heading}
            </p>
            <div className="space-y-1">
              {group.items.map((item) => {
                const Icon = item.icon;
                const active = isNavActive(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`flex items-center justify-between gap-2.5 px-3 py-2.5 text-body-sm font-sans transition-colors border-l-2 ${
                      active
                        ? 'bg-ink text-paper border-l-red font-medium'
                        : 'text-ink-light border-l-transparent hover:bg-paper-light hover:text-ink hover:border-l-ink/40'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <Icon size={16} strokeWidth={1.6} className={active ? 'text-red-light shrink-0' : 'text-ink-lighter shrink-0'} />
                      <span className="truncate">{item.label}</span>
                    </span>
                    {active && <ChevronRight size={14} className="text-paper/60 shrink-0" />}
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* Admin profile footer inside sidebar */}
      <div className="p-4 border-t border-ink bg-paper-light space-y-3">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 border border-ink bg-ink text-paper flex items-center justify-center shrink-0">
            <Shield size={16} strokeWidth={1.6} />
          </div>
          <div className="min-w-0 flex-1">
            <p className="font-serif font-bold text-sm text-ink truncate leading-tight">{adminName}</p>
            <p className="font-mono text-[10px] text-ink-lighter truncate">{adminEmail}</p>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <Link
            href="/home"
            className="flex items-center justify-center gap-1.5 border border-ink bg-paper px-2.5 py-2 font-mono text-[10px] uppercase tracking-[0.1em] text-ink hover:bg-ink hover:text-paper transition-colors"
          >
            <ExternalLink size={12} /> Trang chủ
          </Link>
          <button
            type="button"
            onClick={handleLogout}
            className="flex items-center justify-center gap-1.5 border border-red/50 bg-paper px-2.5 py-2 font-mono text-[10px] uppercase tracking-[0.1em] text-red hover:bg-red hover:text-paper transition-colors"
          >
            <LogOut size={12} /> Đăng xuất
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-paper flex">
      {/* Desktop persistent sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 border-r border-ink sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile slide-over drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-ink/50"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 w-72 max-w-[85vw] h-full border-r-2 border-ink shadow-[8px_0px_0px_0px_rgba(17,17,17,0.15)]">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main workspace column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top editorial utility bar */}
        <header className="sticky top-0 z-30 border-b border-ink bg-paper/95 backdrop-blur-sm">
          <div className="px-5 md:px-8 lg:px-10 h-14 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                className="lg:hidden p-1.5 border border-ink text-ink hover:bg-ink hover:text-paper transition-colors"
                aria-label="Mở thanh điều hướng quản trị"
              >
                <Menu size={18} />
              </button>
              <div className="flex items-center gap-2 font-mono text-meta uppercase tracking-[0.14em] text-ink-lighter truncate">
                <Link href="/admin" className="hover:text-ink transition-colors">
                  ADMIN
                </Link>
                {pathname !== '/admin' && (
                  <>
                    <span>/</span>
                    <span className="text-ink truncate">{title}</span>
                  </>
                )}
              </div>
            </div>

            <div className="flex items-center gap-3 shrink-0">
              <span className="hidden sm:inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.14em] text-ink-lighter px-2.5 py-1 border border-ink/20 bg-paper-light">
                <span className="w-1.5 h-1.5 rounded-full bg-green-600 inline-block" />
                Trực tuyến
              </span>
              <Link
                href="/home"
                className="hidden md:inline-flex items-center gap-1.5 font-mono text-meta uppercase tracking-[0.12em] text-ink-lighter hover:text-red transition-colors"
              >
                Trang sinh viên <ExternalLink size={12} />
              </Link>
            </div>
          </div>
        </header>

        {/* Page header band */}
        <div className="border-b border-ink bg-paper-light/60">
          <div className="px-5 md:px-8 lg:px-10 py-7 md:py-9 max-w-[1360px] mx-auto w-full flex flex-col md:flex-row md:items-end justify-between gap-5">
            <div className="min-w-0">
              <p className="label-red mb-2">{eyebrow}</p>
              <h1 className="font-serif text-heading-2 md:text-heading-1 font-bold text-ink leading-[1.02] tracking-tight">
                {title}
              </h1>
              {description && (
                <p className="font-sans text-body-sm md:text-body text-ink-lighter mt-2 max-w-2xl">
                  {description}
                </p>
              )}
            </div>
            {actions && <div className="flex flex-wrap items-center gap-3 shrink-0">{actions}</div>}
          </div>
        </div>

        {/* Main content body */}
        <main className="flex-1 px-5 md:px-8 lg:px-10 py-7 md:py-10 max-w-[1360px] mx-auto w-full">
          {children}
        </main>
      </div>
    </div>
  );
}
