'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, useEffect, useRef, useCallback } from 'react';
import {
  Menu,
  Upload,
  User,
  LogOut,
  ChevronDown,
  Bell,
  Heart,
  MessageCircle,
  CheckCircle2,
  XCircle,
  Clock,
  Megaphone,
  CheckCheck,
  Trash2,
  FileEdit,
  Award,
  Loader2,
  AlertCircle,
  X,
  Sparkles,
} from 'lucide-react';
import { useSession, signOut } from 'next-auth/react';
import { useUploadModal, useBackgroundUpload } from '@/hooks/use-upload-modal';
import { isPharmacyOrAdmin } from '@/lib/auth-helpers';
import { resolveAvatarSrc } from '@/components/ui/avatar-preview-modal';
import { AnimatedLogo } from './animated-logo';
import { SeasonalLogo } from '@/components/seasonal/seasonal-logo';
import { SeasonalTopbarStage } from '@/components/seasonal/seasonal-topbar-stage';
import {
  SeasonalHeaderGarland,
  SeasonalTickerSnowCap,
  SeasonalTickerSeparator,
  SeasonalAdminPreviewBanner,
} from '@/components/seasonal/seasonal-header-garland';
import { useSeasonal } from '@/components/seasonal/seasonal-context';
import type { UserNotification, Notification as SystemNotification } from '@/types/database';
import dayjs from 'dayjs';
import relativeTime from 'dayjs/plugin/relativeTime';
import 'dayjs/locale/vi';

dayjs.extend(relativeTime);
dayjs.locale('vi');

interface HeaderProps {
  onMenuToggle?: () => void;
}

function ActionButton({
  children,
  onClick,
  href,
  color = '#111',
  className = '',
}: {
  children: React.ReactNode;
  onClick?: () => void;
  href?: string;
  color?: string;
  className?: string;
}) {
  const baseClass =
    'px-2.5 sm:px-3 py-1.5 min-h-[40px] inline-flex items-center justify-center whitespace-nowrap text-caption font-sans font-medium uppercase tracking-[0.08em] text-white ' +
    'border-2 border-ink transition-all duration-150 ' +
    'hover:translate-x-[2px] hover:translate-y-[2px] ' +
    className;

  const style = {
    backgroundColor: color,
    boxShadow: '4px 4px 0px 0px #111111',
  };

  const handleEnter = (e: React.MouseEvent<HTMLElement>) => {
    e.currentTarget.style.boxShadow = '2px 2px 0px 0px #111111';
  };
  const handleLeave = (e: React.MouseEvent<HTMLElement>) => {
    e.currentTarget.style.boxShadow = '4px 4px 0px 0px #111111';
  };

  if (href) {
    return (
      <Link href={href} className={baseClass} style={style} onMouseEnter={handleEnter} onMouseLeave={handleLeave}>
        {children}
      </Link>
    );
  }

  return (
    <button type="button" onClick={onClick} className={baseClass} style={style} onMouseEnter={handleEnter} onMouseLeave={handleLeave}>
      {children}
    </button>
  );
}

function getNotificationIcon(type: string) {
  switch (type) {
    case 'FORUM_LIKE':
      return <Heart size={14} className="text-red fill-red shrink-0 mt-0.5" />;
    case 'FORUM_COMMENT':
      return <MessageCircle size={14} className="text-ink shrink-0 mt-0.5" />;
    case 'DOCUMENT_APPROVED':
      return <Award size={14} className="text-green-700 shrink-0 mt-0.5" />;
    case 'DOCUMENT_UPLOAD_SUCCESS':
    case 'VERIFICATION_APPROVED':
    case 'VIDEO_APPROVED':
      return <CheckCircle2 size={14} className="text-green-700 shrink-0 mt-0.5" />;
    case 'DOCUMENT_UPLOAD_FAILED':
    case 'VERIFICATION_REJECTED':
    case 'DOCUMENT_REJECTED':
    case 'VIDEO_REJECTED':
      return <XCircle size={14} className="text-red shrink-0 mt-0.5" />;
    case 'DOCUMENT_DELETED':
    case 'VIDEO_DELETED':
    case 'FORUM_THREAD_DELETED':
    case 'FORUM_COMMENT_DELETED':
      return <Trash2 size={14} className="text-red shrink-0 mt-0.5" />;
    case 'DOCUMENT_UPDATED':
    case 'VIDEO_UPDATED':
      return <FileEdit size={14} className="text-ink shrink-0 mt-0.5" />;
    case 'VERIFICATION_PENDING':
      return <Clock size={14} className="text-red shrink-0 mt-0.5" />;
    default:
      return <Bell size={14} className="text-ink-lighter shrink-0 mt-0.5" />;
  }
}

export function Header({ onMenuToggle }: HeaderProps) {
  const router = useRouter();
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifTab, setNotifTab] = useState<'personal' | 'system'>('personal');
  const [notifications, setNotifications] = useState<UserNotification[]>([]);
  const [systemNotifications, setSystemNotifications] = useState<SystemNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);

  const { data: session, status } = useSession();
  const { openModal } = useUploadModal();
  const { bgUpload, resetBackgroundUpload } = useBackgroundUpload();
  const { active: seasonalActive, rawActive: seasonalRawActive, effectsDisabled, shouldAnimate, toggleEffectsDisabled } = useSeasonal();
  const dropdownRef = useRef<HTMLDivElement>(null);
  const notifRef = useRef<HTMLDivElement>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const leftRef = useRef<HTMLDivElement>(null);
  const rightRef = useRef<HTMLDivElement>(null);

  const user = session?.user as any;
  const isLoggedIn = status === 'authenticated' && user;
  const avatarSrc = resolveAvatarSrc(user?.avatar_url);

  const fetchNotifications = useCallback(async () => {
    if (!isLoggedIn) return;
    try {
      const res = await fetch('/api/user/notifications', { cache: 'no-store' });
      if (!res.ok) return;
      const data = await res.json();
      setNotifications(Array.isArray(data.notifications) ? data.notifications : []);
      setSystemNotifications(Array.isArray(data.systemNotifications) ? data.systemNotifications : []);
      setUnreadCount(typeof data.unreadCount === 'number' ? data.unreadCount : 0);
    } catch {
      // silent
    }
  }, [isLoggedIn]);

  useEffect(() => {
    if (!isLoggedIn) {
      setNotifications([]);
      setSystemNotifications([]);
      setUnreadCount(0);
      return;
    }
    fetchNotifications();
    const interval = setInterval(fetchNotifications, 60000);
    const onRefresh = () => {
      fetchNotifications();
    };
    window.addEventListener('hup-notifications-refresh', onRefresh);
    return () => {
      clearInterval(interval);
      window.removeEventListener('hup-notifications-refresh', onRefresh);
    };
  }, [isLoggedIn, fetchNotifications]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleMarkAllRead = async () => {
    if (unreadCount === 0) return;
    setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
    setUnreadCount(0);
    try {
      await fetch('/api/user/notifications', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ markAllRead: true }),
      });
    } catch {}
  };

  const handleNotificationClick = async (item: UserNotification) => {
    if (!item.is_read) {
      setNotifications((prev) =>
        prev.map((n) => (n.id === item.id ? { ...n, is_read: true } : n))
      );
      setUnreadCount((prev) => Math.max(0, prev - 1));
      fetch('/api/user/notifications', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: item.id }),
      }).catch(() => {});
    }
    setNotifOpen(false);
    if (item.link) {
      router.push(item.link);
    }
  };

  return (
    <header className="sticky top-0 z-50 border-b border-ink bg-paper">
      <SeasonalAdminPreviewBanner />
      <div ref={barRef} className="topbar-bar relative flex items-center justify-between h-16 md:h-20 gap-2">
        {/* Left: hamburger + logo */}
        <div ref={leftRef} className="relative z-20 flex items-center gap-2 md:gap-4 shrink-0">
          <button
            type="button"
            onClick={onMenuToggle}
            className="min-w-[40px] min-h-[40px] flex items-center justify-center text-ink-lighter hover:text-ink transition-colors"
            aria-label="Mở menu"
          >
            <Menu size={22} />
          </button>
          <Link href="/home" className="shrink-0">
            <SeasonalLogo>
              <AnimatedLogo />
            </SeasonalLogo>
          </Link>
        </div>

        {/* Pixel seasonal stage strictly within measured gap between logo & right actions */}
        <SeasonalTopbarStage barRef={barRef} leftRef={leftRef} rightRef={rightRef} />

        {/* Right: minimized upload progress + effect toggle (md+) + upload icon + notification bell + profile/login */}
        <div ref={rightRef} className="relative z-20 flex items-center gap-2 sm:gap-3 shrink-0">
          {/* Minimized background upload progress bar on top bar */}
          {bgUpload.active && bgUpload.minimized && (
            <div className="hidden md:flex items-center gap-2.5 border border-ink bg-paper-light px-3 py-1.5 max-w-[260px] lg:max-w-[320px]">
              {bgUpload.status === 'uploading' && (
                <button
                  type="button"
                  onClick={() => openModal('document')}
                  className="flex items-center gap-2.5 min-w-0 text-left group"
                  title="Nhấn để mở lại hộp thoại tải lên"
                >
                  <Loader2 size={14} className="animate-spin text-red shrink-0" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-sans text-[11px] font-medium text-ink truncate group-hover:text-red transition-colors">
                        {bgUpload.title || bgUpload.fileName || 'Đang đăng tài liệu...'}
                      </span>
                      <span className="font-mono text-[10px] font-bold text-red shrink-0">
                        {bgUpload.progress}%
                      </span>
                    </div>
                    <div className="w-full h-1 bg-ink/15 mt-1 overflow-hidden">
                      <div
                        className="h-full bg-red transition-all duration-300"
                        style={{ width: `${bgUpload.progress}%` }}
                      />
                    </div>
                  </div>
                </button>
              )}

              {bgUpload.status === 'success' && (
                <>
                  <CheckCircle2 size={14} className="text-green-700 shrink-0" />
                  <span className="font-sans text-[11px] font-medium text-ink truncate">
                    Đã đăng &ldquo;{bgUpload.title}&rdquo;
                  </span>
                  <button
                    type="button"
                    onClick={resetBackgroundUpload}
                    className="text-ink-lighter hover:text-ink shrink-0"
                    aria-label="Đóng thông báo tiến trình"
                  >
                    <X size={13} />
                  </button>
                </>
              )}

              {bgUpload.status === 'error' && (
                <>
                  <AlertCircle size={14} className="text-red shrink-0" />
                  <span
                    className="font-sans text-[11px] font-medium text-red truncate"
                    title={bgUpload.errorReason || bgUpload.message}
                  >
                    Đăng thất bại
                  </span>
                  <button
                    type="button"
                    onClick={resetBackgroundUpload}
                    className="text-ink-lighter hover:text-ink shrink-0"
                    aria-label="Đóng thông báo lỗi"
                  >
                    <X size={13} />
                  </button>
                </>
              )}
            </div>
          )}

          {/* Effects toggle button on desktop/tablet (>=768px); moved inside mobile menu on <768px */}
          {seasonalRawActive && (
            <button
              type="button"
              onClick={toggleEffectsDisabled}
              title={effectsDisabled ? 'Bật hiệu ứng sự kiện' : 'Tắt hiệu ứng sự kiện'}
              aria-label={effectsDisabled ? 'Bật hiệu ứng' : 'Tắt hiệu ứng'}
              className="hidden md:inline-flex items-center gap-1.5 min-h-[40px] px-2.5 py-1 border border-ink/25 bg-paper-light font-mono text-[10px] uppercase tracking-[0.12em] text-ink-lighter hover:border-ink hover:text-ink transition-colors whitespace-nowrap"
            >
              <Sparkles size={12} className={effectsDisabled ? 'opacity-40' : 'text-red'} />
              <span>{effectsDisabled ? 'Bật hiệu ứng' : 'Tắt hiệu ứng'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              if (!isLoggedIn) {
                window.location.href = '/login';
                return;
              }
              if (isPharmacyOrAdmin(user?.role)) {
                openModal(null);
              } else {
                openModal('document');
              }
            }}
            title="Tải lên tài liệu / bài giảng"
            aria-label="Tải lên"
            className="min-w-[40px] min-h-[40px] flex items-center justify-center text-ink hover:text-red transition-colors"
          >
            <Upload size={20} strokeWidth={1.75} />
          </button>

          {/* Notification bell icon (logged-in users) */}
          {isLoggedIn && (
            <div className="relative" ref={notifRef}>
              <button
                type="button"
                onClick={() => {
                  const next = !notifOpen;
                  setNotifOpen(next);
                  setDropdownOpen(false);
                  if (next) fetchNotifications();
                }}
                title="Thông báo"
                aria-label="Thông báo"
                className="relative min-w-[40px] min-h-[40px] flex items-center justify-center text-ink hover:text-red transition-colors"
              >
                <Bell size={20} strokeWidth={1.75} />
                {unreadCount > 0 && (
                  <span className="absolute top-0.5 right-0.5 min-w-[16px] h-4 px-1 bg-red text-paper font-mono text-[10px] font-bold flex items-center justify-center leading-none">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 top-full mt-2 w-80 sm:w-[390px] border-2 border-ink bg-paper shadow-[6px_6px_0px_0px_#111] z-50">
                  {/* Popover header */}
                  <div className="px-4 py-3 border-b border-ink bg-paper-light flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="label-red">THÔNG BÁO</span>
                      {unreadCount > 0 && (
                        <span className="px-1.5 py-0.5 bg-red text-paper font-mono text-[10px]">
                          {unreadCount} mới
                        </span>
                      )}
                    </div>
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={handleMarkAllRead}
                        className="inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-[0.1em] text-ink-lighter hover:text-red transition-colors"
                      >
                        <CheckCheck size={12} /> Đọc tất cả
                      </button>
                    )}
                  </div>

                  {/* Tabs: Personal vs System */}
                  <div className="grid grid-cols-2 border-b border-ink/20 bg-paper">
                    <button
                      type="button"
                      onClick={() => setNotifTab('personal')}
                      className={`py-2 font-mono text-[10px] uppercase tracking-[0.14em] transition-colors border-b-2 ${
                        notifTab === 'personal'
                          ? 'border-b-red text-ink font-semibold bg-paper-light/60'
                          : 'border-b-transparent text-ink-lighter hover:text-ink'
                      }`}
                    >
                      Cá nhân ({notifications.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setNotifTab('system')}
                      className={`py-2 font-mono text-[10px] uppercase tracking-[0.14em] transition-colors border-b-2 ${
                        notifTab === 'system'
                          ? 'border-b-red text-ink font-semibold bg-paper-light/60'
                          : 'border-b-transparent text-ink-lighter hover:text-ink'
                      }`}
                    >
                      Hệ thống ({systemNotifications.length})
                    </button>
                  </div>

                  {/* List */}
                  <div className="max-h-[360px] overflow-y-auto divide-y divide-ink/15">
                    {notifTab === 'personal' ? (
                      notifications.length === 0 ? (
                        <div className="py-10 px-4 text-center">
                          <Bell size={24} className="mx-auto text-ink-lighter/35 mb-2" />
                          <p className="font-sans text-body-sm text-ink-lighter">
                            Chưa có thông báo nào cho tài khoản của bạn.
                          </p>
                        </div>
                      ) : (
                        notifications.map((item) => (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => handleNotificationClick(item)}
                            className={`w-full text-left px-4 py-3.5 hover:bg-paper-light transition-colors flex items-start gap-3 ${
                              !item.is_read ? 'bg-red/[0.04] border-l-2 border-l-red' : ''
                            }`}
                          >
                            {getNotificationIcon(item.type)}
                            <div className="min-w-0 flex-1">
                              <div className="flex items-start justify-between gap-2">
                                <p className={`font-sans text-body-sm leading-snug ${!item.is_read ? 'font-semibold text-ink' : 'text-ink-light'}`}>
                                  {item.title}
                                </p>
                                {!item.is_read && (
                                  <span className="w-2 h-2 rounded-full bg-red shrink-0 mt-1.5" />
                                )}
                              </div>
                              <p className="font-sans text-caption text-ink-lighter mt-0.5 line-clamp-2">
                                {item.message}
                              </p>
                              <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-ink-lighter/80 mt-1.5">
                                {dayjs(item.created_at).fromNow()}
                              </p>
                            </div>
                          </button>
                        ))
                      )
                    ) : systemNotifications.length === 0 ? (
                      <div className="py-10 px-4 text-center">
                        <Megaphone size={24} className="mx-auto text-ink-lighter/35 mb-2" />
                        <p className="font-sans text-body-sm text-ink-lighter">
                          Chưa có thông báo hệ thống nào.
                        </p>
                      </div>
                    ) : (
                      systemNotifications.map((sys) => (
                        <div key={sys.id} className="px-4 py-3.5 flex items-start gap-3">
                          <Megaphone size={14} className="text-red shrink-0 mt-0.5" />
                          <div className="min-w-0 flex-1">
                            <p className="font-serif font-bold text-body-sm text-ink">{sys.title}</p>
                            {sys.description && (
                              <p className="font-sans text-caption text-ink-lighter mt-0.5 whitespace-pre-wrap">
                                {sys.description}
                              </p>
                            )}
                            <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-ink-lighter/80 mt-1.5">
                              {dayjs(sys.created_at).format('DD/MM/YYYY')}
                            </p>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Profile button (kept unchanged) */}
          {isLoggedIn ? (
            <div className="relative" ref={dropdownRef}>
              <button
                type="button"
                onClick={() => {
                  setDropdownOpen(!dropdownOpen);
                  setNotifOpen(false);
                }}
                aria-label="Tài khoản"
                className="topbar-profile-btn flex items-center justify-center gap-1.5 sm:gap-2 border-2 border-ink min-w-[40px] min-h-[40px] py-1 hover:bg-ink/5 transition-colors"
              >
                <div className="w-7 h-7 border border-ink overflow-hidden bg-ink-lighter flex items-center justify-center shrink-0">
                  {avatarSrc ? (
                    <img src={avatarSrc} alt={user.name || ''} className="w-full h-full object-cover" />
                  ) : (
                    <span className="text-paper text-xs font-bold">
                      {user.name?.charAt(0)?.toUpperCase() || 'U'}
                    </span>
                  )}
                </div>
                <span className="font-sans text-body-sm text-ink font-medium hidden sm:inline whitespace-nowrap">@{user.username || 'user'}</span>
                <ChevronDown size={14} className="topbar-profile-chevron text-ink-lighter shrink-0" />
              </button>

              {dropdownOpen && (
                <div className="absolute right-0 top-full mt-2 w-56 border-2 border-ink bg-paper shadow-[6px_6px_0px_0px_#111] z-50">
                  <div className="px-4 py-3 border-b border-ink/20">
                    <p className="font-serif font-bold text-ink text-sm truncate">{user.name}</p>
                    <p className="font-mono text-meta text-ink-lighter">@{user.username || 'user'}</p>
                  </div>
                  <Link
                    href="/profile"
                    onClick={() => setDropdownOpen(false)}
                    className="flex items-center gap-3 px-4 py-3 font-sans text-body-sm text-ink hover:bg-paper-light transition-colors"
                  >
                    <User size={14} />
                    Xem trang cá nhân
                  </Link>
                  <button
                    type="button"
                    onClick={() => signOut({ callbackUrl: '/home' })}
                    className="w-full flex items-center gap-3 px-4 py-3 font-sans text-body-sm text-red border-t border-ink/20 hover:bg-paper-light transition-colors"
                  >
                    <LogOut size={14} />
                    Đăng xuất tài khoản
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="flex items-center">
              <Link
                href="/login"
                aria-label="Đăng nhập"
                title="Đăng nhập"
                className="topbar-login-icon items-center justify-center w-10 h-10 bg-red text-white border-2 border-ink shadow-[3px_3px_0px_0px_#111]"
              >
                <User size={18} />
              </Link>
              <ActionButton href="/login" color="#D43B2C" className="topbar-login-text">
                Đăng nhập
              </ActionButton>
            </div>
          )}
        </div>
      </div>

      {/* Compact mobile upload progress bar when minimized */}
      {bgUpload.active && bgUpload.minimized && (
        <div className="md:hidden border-t border-ink/15 bg-paper-light px-4 py-2">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => (bgUpload.status === 'uploading' ? openModal('document') : resetBackgroundUpload())}
              className="flex items-center gap-2 min-w-0 text-left flex-1"
            >
              {bgUpload.status === 'uploading' ? (
                <Loader2 size={13} className="animate-spin text-red shrink-0" />
              ) : bgUpload.status === 'success' ? (
                <CheckCircle2 size={13} className="text-green-700 shrink-0" />
              ) : (
                <AlertCircle size={13} className="text-red shrink-0" />
              )}
              <span className="font-sans text-xs text-ink truncate">
                {bgUpload.status === 'uploading'
                  ? `Đang đăng "${bgUpload.title}"`
                  : bgUpload.status === 'success'
                  ? `Đã đăng "${bgUpload.title}" thành công`
                  : `Đăng thất bại: ${bgUpload.errorReason || bgUpload.message}`}
              </span>
            </button>
            {bgUpload.status === 'uploading' ? (
              <span className="font-mono text-[11px] font-bold text-red shrink-0">
                {bgUpload.progress}%
              </span>
            ) : (
              <button
                type="button"
                onClick={resetBackgroundUpload}
                className="text-ink-lighter hover:text-ink shrink-0"
                aria-label="Đóng"
              >
                <X size={14} />
              </button>
            )}
          </div>
          {bgUpload.status === 'uploading' && (
            <div className="w-full h-1 bg-ink/15 mt-1.5 overflow-hidden">
              <div
                className="h-full bg-red transition-all duration-300"
                style={{ width: `${bgUpload.progress}%` }}
              />
            </div>
          )}
        </div>
      )}

      {/* News ticker */}
      <div className="news-ticker border-t border-ink/10 relative">
        <SeasonalTickerSnowCap />
        <div
          className="news-ticker-inner"
          style={seasonalActive && !shouldAnimate ? { animationPlayState: 'paused' } : undefined}
        >
          {(() => {
            const defaultItems = [
              'KHO TÀNG TRI THỨC HỌC THUẬT DÀNH CHO SINH VIÊN HUP',
              'ĐỀ THI • BÀI GIẢNG • GIÁO TRÌNH',
              'ĐÓNG GÓP VÀ CHIA SẺ TRI THỨC',
              'MIỄN PHÍ CHO CỘNG ĐỒNG HUP',
            ];
            const useSeasonalTicker =
              seasonalActive &&
              seasonalActive.event.decor_config.tickerOverride &&
              seasonalActive.resolvedTickerMessages.length > 0;
            const items = useSeasonalTicker ? seasonalActive.resolvedTickerMessages : defaultItems;
            const doubled = [...items, ...items];
            const dotColor = useSeasonalTicker ? seasonalActive.event.accent_color : '#D43B2C';
            return doubled.map((text, idx) => (
              <span key={`${idx}-${text}`} className="inline-flex items-center gap-8">
                <span>{text}</span>
                <SeasonalTickerSeparator fallbackColor={dotColor} />
              </span>
            ));
          })()}
        </div>
      </div>
      {/* Seasonal garland below header/ticker */}
      <SeasonalHeaderGarland />
      {/* Edge-to-edge bottom progress line while background uploading */}
      {bgUpload.active && bgUpload.minimized && bgUpload.status === 'uploading' && (
        <div className="w-full h-[3px] bg-ink/10 overflow-hidden">
          <div
            className="h-full bg-red transition-all duration-300"
            style={{ width: `${bgUpload.progress}%` }}
          />
        </div>
      )}
    </header>
  );
}
