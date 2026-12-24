'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import { AdminShell } from '@/components/admin/admin-shell';
import { ADMIN_PREVIEW_STORAGE_KEY } from '@/components/seasonal/seasonal-context';
import type {
  SeasonalDecorConfig,
  SeasonalEventConfig,
  SeasonalEventKey,
  SeasonalEventStatus,
  SeasonalGlobalMode,
  SeasonalGlobalSettings,
} from '@/lib/seasonal/types';
import toast from 'react-hot-toast';
import {
  Sparkles,
  Calendar,
  Eye,
  RotateCcw,
  Save,
  Loader2,
  AlertTriangle,
  CheckCircle2,
  Clock,
  PowerOff,
  Sliders,
  RefreshCw,
  Play,
  CalendarClock,
  X,
} from 'lucide-react';

interface AdminEventRow extends SeasonalEventConfig {
  computed_status: SeasonalEventStatus;
  days_until_start: number | null;
  resolved_window: {
    start: string;
    end: string;
    displayYear: number;
  } | null;
}

const MONTHS = ['T1', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'T8', 'T9', 'T10', 'T11', 'T12'];

function getStatusBadge(ev: AdminEventRow, isCurrentlyActive: boolean) {
  if (isCurrentlyActive) {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-green-700 text-paper font-mono text-[10px] uppercase tracking-wider">
        <CheckCircle2 size={10} /> Đang hiển thị
      </span>
    );
  }
  if (!ev.enabled || ev.computed_status === 'DISABLED') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 border border-ink/25 bg-paper text-ink-lighter font-mono text-[10px] uppercase tracking-wider">
        <PowerOff size={10} /> Đang tắt
      </span>
    );
  }
  if (ev.computed_status === 'ACTIVE') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 border border-amber-700/40 bg-amber-50 text-amber-800 font-mono text-[10px] uppercase tracking-wider">
        Trùng lịch (ưu tiên thấp hơn)
      </span>
    );
  }
  if (ev.computed_status === 'UPCOMING') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 border border-red/40 bg-red/10 text-red font-mono text-[10px] uppercase tracking-wider">
        <Clock size={10} /> Sắp diễn ra {ev.days_until_start !== null ? `(còn ${ev.days_until_start} ngày)` : ''}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 border border-ink/20 bg-paper text-ink-lighter font-mono text-[10px] uppercase tracking-wider">
      Đã kết thúc
    </span>
  );
}

function getMonthBarSegments(ev: AdminEventRow): Array<{ startPct: number; widthPct: number }> {
  let startMonth = ev.start_month;
  let startDay = ev.start_day;
  let endMonth = ev.end_month;
  let endDay = ev.end_day;

  if (ev.resolved_window) {
    const [, sm, sd] = ev.resolved_window.start.split('-').map(Number);
    const [, em, ed] = ev.resolved_window.end.split('-').map(Number);
    if (sm && sd && em && ed) {
      startMonth = sm;
      startDay = sd;
      endMonth = em;
      endDay = ed;
    }
  }

  const toPct = (m: number, d: number) => (((m - 1) + (d - 1) / 31) / 12) * 100;
  const s = toPct(startMonth, startDay);
  const e = toPct(endMonth, Math.min(31, endDay + 1));

  if (e >= s) {
    return [{ startPct: s, widthPct: Math.max(1.5, e - s) }];
  }
  // Crosses year boundary -> two segments (Dec end + Jan start)
  return [
    { startPct: s, widthPct: Math.max(1.5, 100 - s) },
    { startPct: 0, widthPct: Math.max(1.5, e) },
  ];
}

export default function AdminSeasonalEventsPage() {
  const [loading, setLoading] = useState(true);
  const [dbReady, setDbReady] = useState(true);
  const [vnToday, setVnToday] = useState('');
  const [settings, setSettings] = useState<SeasonalGlobalSettings>({
    global_mode: 'AUTO',
    manual_event_key: null,
  });
  const [activeEventKey, setActiveEventKey] = useState<SeasonalEventKey | null>(null);
  const [events, setEvents] = useState<AdminEventRow[]>([]);
  const [selectedKey, setSelectedKey] = useState<SeasonalEventKey>('christmas');

  // Form state for currently selected event
  const [draft, setDraft] = useState<SeasonalEventConfig | null>(null);
  const [tickerText, setTickerText] = useState('');
  const [luckyWishesText, setLuckyWishesText] = useState('');
  const [savingGlobal, setSavingGlobal] = useState(false);
  const [savingEvent, setSavingEvent] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [forcingKey, setForcingKey] = useState<SeasonalEventKey | null>(null);

  // Schedule modal state
  const [scheduleTarget, setScheduleTarget] = useState<AdminEventRow | null>(null);
  const [scheduleStartDate, setScheduleStartDate] = useState('');
  const [scheduleEndDate, setScheduleEndDate] = useState('');
  const [scheduleRepeatYearly, setScheduleRepeatYearly] = useState(false);
  const [savingSchedule, setSavingSchedule] = useState(false);

  const loadEvents = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/admin/events', { cache: 'no-store' });
      if (!res.ok) throw new Error('Không thể tải dữ liệu mùa sự kiện');
      const data = await res.json();
      setDbReady(Boolean(data.dbReady));
      setVnToday(data.vnToday || '');
      setSettings(data.settings || { global_mode: 'AUTO', manual_event_key: null });
      setActiveEventKey(data.activeEventKey || null);
      const list: AdminEventRow[] = Array.isArray(data.events) ? data.events : [];
      setEvents(list);
      setSelectedKey((prev) => (list.some((e) => e.event_key === prev) ? prev : list[0]?.event_key || 'christmas'));
    } catch (err: any) {
      toast.error(err?.message || 'Lỗi tải dữ liệu');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadEvents();
  }, [loadEvents]);

  const selectedEvent = useMemo(
    () => events.find((e) => e.event_key === selectedKey) || null,
    [events, selectedKey]
  );

  useEffect(() => {
    if (!selectedEvent) return;
    setDraft(structuredClone(selectedEvent));
    setTickerText((selectedEvent.ticker_messages || []).join('\n'));
    setLuckyWishesText((selectedEvent.decor_config.luckyWishes || []).join('\n'));
  }, [selectedEvent]);

  const todayPct = useMemo(() => {
    if (!vnToday) return 0;
    const [, m, d] = vnToday.split('-').map(Number);
    if (!m || !d) return 0;
    return (((m - 1) + (d - 1) / 31) / 12) * 100;
  }, [vnToday]);

  const handleSaveGlobal = async (nextMode?: SeasonalGlobalMode, nextManualKey?: SeasonalEventKey | null) => {
    const modeToSave = nextMode ?? settings.global_mode;
    const manualToSave = nextManualKey !== undefined ? nextManualKey : settings.manual_event_key;

    if (modeToSave === 'MANUAL' && !manualToSave) {
      toast.error('Vui lòng chọn một sự kiện cho chế độ thủ công');
      return;
    }

    setSavingGlobal(true);
    try {
      const res = await fetch('/api/admin/events', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          kind: 'settings',
          global_mode: modeToSave,
          manual_event_key: modeToSave === 'MANUAL' ? manualToSave : null,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || 'Không thể lưu chế độ toàn cục');
      toast.success('Đã cập nhật chế độ mùa sự kiện toàn cục');
      await loadEvents();
    } catch (err: any) {
      toast.error(err?.message || 'Lưu thất bại');
    } finally {
      setSavingGlobal(false);
    }
  };

  const handleSaveEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft) return;

    const tickerMessages = tickerText
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean);

    const luckyWishes = luckyWishesText
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean);

    const payload: SeasonalEventConfig = {
      ...draft,
      ticker_messages: tickerMessages,
      decor_config: {
        ...draft.decor_config,
        ...(draft.event_key === 'lunar_new_year' && luckyWishes.length > 0
          ? { luckyWishes }
          : {}),
      },
      lunar_override_start: draft.lunar_override_start?.trim() || null,
      lunar_override_end: draft.lunar_override_end?.trim() || null,
    };

    setSavingEvent(true);
    try {
      const res = await fetch('/api/admin/events', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || 'Không thể lưu sự kiện');
      toast.success(`Đã lưu cấu hình "${draft.name}"`);
      await loadEvents();
    } catch (err: any) {
      toast.error(err?.message || 'Lưu sự kiện thất bại');
    } finally {
      setSavingEvent(false);
    }
  };

  const handleResetEvent = async () => {
    if (!draft) return;
    if (!confirm(`Khôi phục "${draft.name}" về cấu hình mặc định?`)) return;
    setResetting(true);
    try {
      const res = await fetch('/api/admin/events', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'reset', event_key: draft.event_key }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || 'Không thể khôi phục mặc định');
      toast.success(`Đã khôi phục mặc định cho "${draft.name}"`);
      await loadEvents();
    } catch (err: any) {
      toast.error(err?.message || 'Khôi phục thất bại');
    } finally {
      setResetting(false);
    }
  };

  const handlePreviewEvent = (key: SeasonalEventKey) => {
    try {
      sessionStorage.setItem(ADMIN_PREVIEW_STORAGE_KEY, key);
    } catch {}
    window.open('/home', '_blank', 'noopener,noreferrer');
    toast.success('Đã mở tab xem trước riêng tư cho Admin (người dùng khác không thấy)');
  };

  const handleShowNow = async (ev: AdminEventRow) => {
    const isAlreadyForced =
      settings.global_mode === 'MANUAL' && settings.manual_event_key === ev.event_key;

    setForcingKey(ev.event_key);
    try {
      const nextMode: SeasonalGlobalMode = isAlreadyForced ? 'AUTO' : 'MANUAL';
      const res = await fetch('/api/admin/events', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          kind: 'settings',
          global_mode: nextMode,
          manual_event_key: nextMode === 'MANUAL' ? ev.event_key : null,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || 'Không thể cập nhật trạng thái hiển thị');
      toast.success(
        nextMode === 'MANUAL'
          ? `Đã bật hiển thị ngay "${ev.name}" cho toàn bộ người dùng!`
          : 'Đã chuyển về chế độ tự động hiển thị theo lịch'
      );
      await loadEvents();
    } catch (err: any) {
      toast.error(err?.message || 'Thao tác thất bại');
    } finally {
      setForcingKey(null);
    }
  };

  const openScheduleModal = (ev: AdminEventRow) => {
    setScheduleTarget(ev);
    const fallbackYear = Number((vnToday || '').slice(0, 4)) || new Date().getFullYear();
    const startIso =
      ev.lunar_override_start ||
      ev.resolved_window?.start ||
      `${ev.start_year || fallbackYear}-${String(ev.start_month).padStart(2, '0')}-${String(ev.start_day).padStart(2, '0')}`;
    const endIso =
      ev.lunar_override_end ||
      ev.resolved_window?.end ||
      `${ev.end_year || fallbackYear}-${String(ev.end_month).padStart(2, '0')}-${String(ev.end_day).padStart(2, '0')}`;
    setScheduleStartDate(startIso);
    setScheduleEndDate(endIso);
    setScheduleRepeatYearly(ev.repeat_yearly);
  };

  const handleSaveSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!scheduleTarget) return;
    if (!scheduleStartDate || !scheduleEndDate) {
      toast.error('Vui lòng chọn đủ ngày bắt đầu và ngày kết thúc');
      return;
    }
    if (scheduleEndDate < scheduleStartDate) {
      toast.error('Ngày kết thúc phải lớn hơn hoặc bằng ngày bắt đầu');
      return;
    }

    const [sy, sm, sd] = scheduleStartDate.split('-').map(Number);
    const [ey, em, ed] = scheduleEndDate.split('-').map(Number);

    setSavingSchedule(true);
    try {
      const eventPayload: SeasonalEventConfig =
        scheduleTarget.calendar_type === 'LUNAR'
          ? {
              ...scheduleTarget,
              enabled: true,
              repeat_yearly: scheduleRepeatYearly,
              lunar_override_start: scheduleStartDate,
              lunar_override_end: scheduleEndDate,
            }
          : {
              ...scheduleTarget,
              enabled: true,
              repeat_yearly: scheduleRepeatYearly,
              start_day: sd,
              start_month: sm,
              start_year: scheduleRepeatYearly ? null : sy,
              end_day: ed,
              end_month: em,
              end_year: scheduleRepeatYearly ? null : ey,
              lunar_override_start: null,
              lunar_override_end: null,
            };

      const saveRes = await fetch('/api/admin/events', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(eventPayload),
      });
      const saveJson = await saveRes.json().catch(() => ({}));
      if (!saveRes.ok) throw new Error(saveJson.error || 'Không thể lưu lịch sự kiện');

      // Switch global mode back to AUTO if it was MANUAL or OFF so scheduled dates take effect automatically
      if (settings.global_mode !== 'AUTO') {
        await fetch('/api/admin/events', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            kind: 'settings',
            global_mode: 'AUTO',
            manual_event_key: null,
          }),
        });
      }

      toast.success(`Đã lên lịch "${scheduleTarget.name}" (${scheduleStartDate} → ${scheduleEndDate}) theo chế độ tự động!`);
      setScheduleTarget(null);
      await loadEvents();
    } catch (err: any) {
      toast.error(err?.message || 'Lên lịch thất bại');
    } finally {
      setSavingSchedule(false);
    }
  };

  const updateDecor = <K extends keyof SeasonalDecorConfig>(key: K, val: SeasonalDecorConfig[K]) => {
    setDraft((prev) =>
      prev ? { ...prev, decor_config: { ...prev.decor_config, [key]: val } } : prev
    );
  };

  return (
    <AdminShell
      title="Mùa sự kiện"
      eyebrow="TRANG TRÍ THEO DỊP LỄ • ASIA/HO_CHI_MINH"
      description="Quản lý giao diện lễ hội, lịch âm/dương, độ ưu tiên và thông số hiệu ứng trên toàn hệ thống HUP Corner."
      actions={
        <button
          type="button"
          onClick={loadEvents}
          disabled={loading}
          className="inline-flex items-center gap-2 border border-ink bg-paper px-4 py-2 font-mono text-meta uppercase tracking-[0.14em] text-ink hover:bg-ink hover:text-paper transition-colors"
        >
          <RefreshCw size={13} className={loading ? 'animate-spin' : ''} /> Làm mới
        </button>
      }
    >
      {loading ? (
        <div className="py-20 flex flex-col items-center justify-center gap-3">
          <Loader2 size={28} className="animate-spin text-ink" />
          <p className="font-mono text-meta uppercase tracking-widest text-ink-lighter">
            Đang tải cấu hình mùa sự kiện...
          </p>
        </div>
      ) : (
        <div className="space-y-8">
          {/* DB Migration Notice if tables aren't created yet */}
          {!dbReady && (
            <div className="border-2 border-red bg-red/5 p-5 flex items-start gap-3">
              <AlertTriangle size={20} className="text-red shrink-0 mt-0.5" />
              <div className="text-body-sm text-ink space-y-1">
                <p className="font-serif font-bold text-base">
                  Cơ sở dữ liệu chưa có bảng <code className="font-mono text-xs">seasonal_settings</code> / <code className="font-mono text-xs">seasonal_events</code>
                </p>
                <p className="text-ink-light">
                  Website vẫn đang hoạt động bình thường bằng preset mặc định trong code (và bạn vẫn có thể bấm <strong>Xem trước</strong> ngay). Để lưu chỉnh sửa từ Admin, hãy chạy file SQL migration <code className="font-mono text-xs">supabase/migrations/20261224000001_seasonal_events.sql</code> trong Supabase SQL Editor.
                </p>
              </div>
            </div>
          )}

          {/* 1. Global Mode Control */}
          <section className="border-2 border-ink bg-paper-light p-6 shadow-[4px_4px_0px_0px_#111]">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div>
                <p className="label-red mb-1">CHẾ ĐỘ TOÀN CỤC</p>
                <h2 className="font-serif text-xl font-bold text-ink">
                  Điều khiển hiển thị mùa sự kiện
                </h2>
                <p className="font-mono text-[11px] uppercase tracking-wider text-ink-lighter mt-1">
                  Hôm nay (GMT+7): <strong className="text-ink">{vnToday}</strong> • Đang hiển thị:{' '}
                  <strong className="text-red">
                    {activeEventKey
                      ? events.find((e) => e.event_key === activeEventKey)?.name || activeEventKey
                      : 'Không có (Giao diện chuẩn)'}
                  </strong>
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {(
                  [
                    { mode: 'AUTO', label: 'Tự động theo lịch' },
                    { mode: 'MANUAL', label: 'Chọn thủ công' },
                    { mode: 'OFF', label: 'Tắt tất cả' },
                  ] as const
                ).map(({ mode, label }) => {
                  const active = settings.global_mode === mode;
                  return (
                    <button
                      key={mode}
                      type="button"
                      onClick={() =>
                        setSettings((prev) => ({
                          ...prev,
                          global_mode: mode,
                          manual_event_key:
                            mode === 'MANUAL' ? prev.manual_event_key || selectedKey : null,
                        }))
                      }
                      className={`px-3.5 py-2 font-mono text-xs uppercase tracking-wider border transition-colors ${
                        active
                          ? 'bg-ink text-paper border-ink'
                          : 'bg-paper text-ink-lighter border-ink/30 hover:border-ink hover:text-ink'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}

                {settings.global_mode === 'MANUAL' && (
                  <select
                    value={settings.manual_event_key || ''}
                    onChange={(e) =>
                      setSettings((prev) => ({
                        ...prev,
                        manual_event_key: (e.target.value || null) as SeasonalEventKey | null,
                      }))
                    }
                    className="border border-ink bg-paper px-3 py-2 font-sans text-sm text-ink focus:outline-none"
                  >
                    {events.map((ev) => (
                      <option key={ev.event_key} value={ev.event_key}>
                        {ev.name}
                      </option>
                    ))}
                  </select>
                )}

                <button
                  type="button"
                  onClick={() => handleSaveGlobal()}
                  disabled={savingGlobal}
                  className="inline-flex items-center gap-1.5 bg-red text-paper px-4 py-2 font-mono text-xs uppercase tracking-wider border border-ink hover:bg-ink transition-colors disabled:opacity-50"
                >
                  {savingGlobal ? <Loader2 size={13} className="animate-spin" /> : <Save size={13} />}
                  Lưu chế độ
                </button>
              </div>
            </div>
          </section>

          {/* 2. 12-Month Timeline */}
          <section className="border border-ink bg-paper-light p-6">
            <div className="flex items-center justify-between mb-4">
              <div>
                <p className="label-red mb-1">DÒNG THỜI GIAN CẢ NĂM</p>
                <h2 className="font-serif text-lg font-bold text-ink">Lịch sự kiện 12 tháng</h2>
              </div>
              <span className="font-mono text-[10px] uppercase tracking-wider text-red">
                │ Vạch đỏ: Hôm nay ({vnToday})
              </span>
            </div>

            <div className="overflow-x-auto">
              <div className="min-w-[680px]">
                {/* Month Headers */}
                <div className="grid grid-cols-12 border-b border-ink pb-2 mb-3">
                  {MONTHS.map((m) => (
                    <div key={m} className="font-mono text-[10px] uppercase tracking-widest text-ink-lighter text-center">
                      {m}
                    </div>
                  ))}
                </div>

                {/* Bars */}
                <div className="relative space-y-2.5">
                  {/* Today vertical marker */}
                  {todayPct > 0 && (
                    <div
                      className="pointer-events-none absolute top-0 bottom-0 w-[2px] bg-red z-20"
                      style={{ left: `${todayPct}%` }}
                      title={`Hôm nay: ${vnToday}`}
                    />
                  )}

                  {events.map((ev) => {
                    const segments = getMonthBarSegments(ev);
                    const isSelected = ev.event_key === selectedKey;
                    return (
                      <div key={ev.event_key} className="flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => setSelectedKey(ev.event_key)}
                          className={`w-44 text-left font-sans text-xs truncate shrink-0 transition-colors ${
                            isSelected ? 'font-bold text-red' : 'text-ink hover:text-red'
                          }`}
                        >
                          {ev.name}
                        </button>
                        <div className="relative flex-1 h-5 bg-paper border border-ink/15 overflow-hidden">
                          {segments.map((seg, i) => (
                            <button
                              key={i}
                              type="button"
                              onClick={() => setSelectedKey(ev.event_key)}
                              style={{
                                left: `${seg.startPct}%`,
                                width: `${seg.widthPct}%`,
                                backgroundColor: ev.enabled ? ev.accent_color : '#AAAAAA',
                              }}
                              className="absolute top-0.5 bottom-0.5 opacity-85 hover:opacity-100 transition-opacity"
                              title={`${ev.name} (${ev.resolved_window ? `${ev.resolved_window.start} → ${ev.resolved_window.end}` : `${ev.start_day}/${ev.start_month}–${ev.end_day}/${ev.end_month}`})`}
                            />
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </section>

          {/* 3. Event List + Detail Editor */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
            {/* Left: Event List */}
            <aside className="xl:col-span-4 space-y-2.5">
              <p className="font-mono text-meta uppercase tracking-[0.16em] text-ink-lighter mb-2">
                DANH SÁCH SỰ KIỆN ({events.length})
              </p>
              {events.map((ev) => {
                const isSelected = ev.event_key === selectedKey;
                const isActiveNow = ev.event_key === activeEventKey;
                return (
                  <div
                    key={ev.event_key}
                    onClick={() => setSelectedKey(ev.event_key)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') setSelectedKey(ev.event_key);
                    }}
                    className={`cursor-pointer border-2 p-4 transition-all ${
                      isSelected
                        ? 'border-ink bg-paper-light shadow-[4px_4px_0px_0px_#111]'
                        : 'border-ink/25 bg-paper hover:border-ink'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="w-3 h-3 shrink-0 border border-ink"
                          style={{ backgroundColor: ev.accent_color }}
                        />
                        <h3 className="font-serif font-bold text-base text-ink truncate">
                          {ev.name}
                        </h3>
                      </div>
                      <span className="font-mono text-[10px] px-1.5 py-0.5 border border-ink/25 text-ink-lighter shrink-0">
                        P{ev.priority}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 mt-2">
                      {getStatusBadge(ev, isActiveNow)}
                      <span className="font-mono text-[10px] uppercase tracking-wider text-ink-lighter">
                        {ev.calendar_type === 'LUNAR' ? 'Âm lịch' : 'Dương lịch'}:{' '}
                        {ev.start_day}/{ev.start_month} – {ev.end_day}/{ev.end_month}
                      </span>
                    </div>

                    {ev.calendar_type === 'LUNAR' && ev.resolved_window && (
                      <p className="font-mono text-[10px] text-ink-lighter mt-1.5">
                        Quy đổi dương lịch: {ev.resolved_window.start} → {ev.resolved_window.end}
                      </p>
                    )}

                    <div className="mt-3 pt-2.5 border-t border-ink/10 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={forcingKey === ev.event_key}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleShowNow(ev);
                          }}
                          className={`inline-flex items-center gap-1 px-2 py-1 border font-mono text-[10px] uppercase tracking-wider transition-colors ${
                            settings.global_mode === 'MANUAL' && settings.manual_event_key === ev.event_key
                              ? 'bg-green-700 text-paper border-green-700 hover:bg-ink hover:border-ink'
                              : 'bg-red text-paper border-ink hover:bg-ink'
                          }`}
                          title={
                            settings.global_mode === 'MANUAL' && settings.manual_event_key === ev.event_key
                              ? 'Nhấn để quay về tự động theo lịch'
                              : 'Hiển thị ngay sự kiện này cho toàn bộ người dùng'
                          }
                        >
                          {forcingKey === ev.event_key ? (
                            <Loader2 size={10} className="animate-spin" />
                          ) : (
                            <Play size={10} className="fill-current" />
                          )}
                          {settings.global_mode === 'MANUAL' && settings.manual_event_key === ev.event_key
                            ? 'Đang bật ngay'
                            : 'Hiển thị ngay'}
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            openScheduleModal(ev);
                          }}
                          className="inline-flex items-center gap-1 px-2 py-1 border border-ink/30 bg-paper font-mono text-[10px] uppercase tracking-wider text-ink hover:border-ink hover:bg-ink hover:text-paper transition-colors"
                          title="Lên lịch ngày hiển thị sự kiện"
                        >
                          <CalendarClock size={11} /> Lên lịch
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handlePreviewEvent(ev.event_key);
                        }}
                        className="inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-wider text-ink-lighter hover:text-red transition-colors"
                      >
                        <Eye size={12} /> Xem trước
                      </button>
                    </div>
                  </div>
                );
              })}
            </aside>

            {/* Right: Edit Form */}
            {draft && selectedEvent && (
              <form
                onSubmit={handleSaveEvent}
                className="xl:col-span-8 border-2 border-ink bg-paper-light p-6 md:p-8 space-y-6"
              >
                <div className="flex flex-wrap items-start justify-between gap-4 border-b border-ink/20 pb-4">
                  <div>
                    <p className="label-red mb-1">CHỈNH SỬA SỰ KIỆN • {draft.event_key}</p>
                    <h2 className="font-serif text-2xl font-bold text-ink">{draft.name}</h2>
                    {draft.updated_at && (
                      <p className="font-mono text-[10px] text-ink-lighter mt-1">
                        Cập nhật lần cuối: {new Date(draft.updated_at).toLocaleString('vi-VN')} bởi {draft.updated_by || 'Admin'}
                      </p>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={forcingKey === selectedEvent.event_key}
                      onClick={() => handleShowNow(selectedEvent)}
                      className={`inline-flex items-center gap-1.5 px-3 py-2 border font-mono text-[11px] uppercase tracking-wider transition-colors ${
                        settings.global_mode === 'MANUAL' && settings.manual_event_key === selectedEvent.event_key
                          ? 'bg-green-700 text-paper border-green-700 hover:bg-ink hover:border-ink'
                          : 'bg-red text-paper border-ink hover:bg-ink'
                      }`}
                    >
                      {forcingKey === selectedEvent.event_key ? (
                        <Loader2 size={13} className="animate-spin" />
                      ) : (
                        <Play size={13} className="fill-current" />
                      )}
                      {settings.global_mode === 'MANUAL' && settings.manual_event_key === selectedEvent.event_key
                        ? 'Đang bật ngay (Về theo lịch)'
                        : 'Hiển thị ngay'}
                    </button>
                    <button
                      type="button"
                      onClick={() => openScheduleModal(selectedEvent)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 border border-ink bg-paper font-mono text-[11px] uppercase tracking-wider text-ink hover:bg-ink hover:text-paper transition-colors"
                    >
                      <CalendarClock size={13} /> Lên lịch
                    </button>
                    <button
                      type="button"
                      onClick={() => handlePreviewEvent(draft.event_key)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 border border-ink/40 bg-paper font-mono text-[11px] uppercase tracking-wider text-ink hover:border-ink hover:bg-ink hover:text-paper transition-colors"
                    >
                      <Eye size={13} /> Xem trước
                    </button>
                    <button
                      type="button"
                      onClick={handleResetEvent}
                      disabled={resetting}
                      className="inline-flex items-center gap-1.5 px-3 py-2 border border-ink/35 bg-paper font-mono text-[11px] uppercase tracking-wider text-ink-lighter hover:border-red hover:text-red transition-colors"
                    >
                      {resetting ? <Loader2 size={13} className="animate-spin" /> : <RotateCcw size={13} />}
                      Khôi phục mặc định
                    </button>
                  </div>
                </div>

                {/* Core fields */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="md:col-span-2 space-y-1.5">
                    <label className="font-mono text-meta uppercase tracking-widest text-ink-lighter">
                      Tên sự kiện
                    </label>
                    <input
                      type="text"
                      value={draft.name}
                      onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                      className="input-field bg-paper"
                      required
                    />
                  </div>

                  <div className="flex items-center justify-between border border-ink/25 bg-paper px-4 py-3">
                    <span className="font-sans text-sm font-medium text-ink">Bật sự kiện này</span>
                    <input
                      type="checkbox"
                      checked={draft.enabled}
                      onChange={(e) => setDraft({ ...draft, enabled: e.target.checked })}
                      className="w-4 h-4 accent-[#D43B2C]"
                    />
                  </div>

                  <div className="flex items-center justify-between border border-ink/25 bg-paper px-4 py-3">
                    <span className="font-sans text-sm font-medium text-ink">Lặp hằng năm</span>
                    <input
                      type="checkbox"
                      checked={draft.repeat_yearly}
                      onChange={(e) => setDraft({ ...draft, repeat_yearly: e.target.checked })}
                      className="w-4 h-4 accent-[#D43B2C]"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="font-mono text-meta uppercase tracking-widest text-ink-lighter">
                      Loại lịch
                    </label>
                    <select
                      value={draft.calendar_type}
                      onChange={(e) =>
                        setDraft({ ...draft, calendar_type: e.target.value as 'SOLAR' | 'LUNAR' })
                      }
                      className="select-field bg-paper"
                    >
                      <option value="SOLAR">Dương lịch</option>
                      <option value="LUNAR">Âm lịch (tự đổi sang dương lịch Việt Nam)</option>
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label className="font-mono text-meta uppercase tracking-widest text-ink-lighter">
                      Độ ưu tiên (cao hơn thắng khi trùng lịch)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={1000}
                      value={draft.priority}
                      onChange={(e) => setDraft({ ...draft, priority: Number(e.target.value) || 0 })}
                      className="input-field bg-paper"
                    />
                  </div>
                </div>

                {/* Date range */}
                <div className="border border-ink/25 bg-paper p-4 space-y-4">
                  <div className="flex items-center gap-2">
                    <Calendar size={14} className="text-red" />
                    <span className="font-mono text-meta uppercase tracking-widest text-ink">
                      Khoảng ngày ({draft.calendar_type === 'LUNAR' ? 'Âm lịch' : 'Dương lịch'})
                    </span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-6 gap-3">
                    <div>
                      <label className="font-mono text-[10px] uppercase text-ink-lighter">Ngày BĐ</label>
                      <input
                        type="number"
                        min={1}
                        max={31}
                        value={draft.start_day}
                        onChange={(e) => setDraft({ ...draft, start_day: Number(e.target.value) || 1 })}
                        className="input-field py-2 mt-1"
                      />
                    </div>
                    <div>
                      <label className="font-mono text-[10px] uppercase text-ink-lighter">Tháng BĐ</label>
                      <input
                        type="number"
                        min={1}
                        max={12}
                        value={draft.start_month}
                        onChange={(e) => setDraft({ ...draft, start_month: Number(e.target.value) || 1 })}
                        className="input-field py-2 mt-1"
                      />
                    </div>
                    <div>
                      <label className="font-mono text-[10px] uppercase text-ink-lighter">Năm BĐ</label>
                      <input
                        type="number"
                        disabled={draft.repeat_yearly}
                        placeholder="Hằng năm"
                        value={draft.start_year ?? ''}
                        onChange={(e) =>
                          setDraft({ ...draft, start_year: e.target.value ? Number(e.target.value) : null })
                        }
                        className="input-field py-2 mt-1 disabled:opacity-45"
                      />
                    </div>
                    <div>
                      <label className="font-mono text-[10px] uppercase text-ink-lighter">Ngày KT</label>
                      <input
                        type="number"
                        min={1}
                        max={31}
                        value={draft.end_day}
                        onChange={(e) => setDraft({ ...draft, end_day: Number(e.target.value) || 1 })}
                        className="input-field py-2 mt-1"
                      />
                    </div>
                    <div>
                      <label className="font-mono text-[10px] uppercase text-ink-lighter">Tháng KT</label>
                      <input
                        type="number"
                        min={1}
                        max={12}
                        value={draft.end_month}
                        onChange={(e) => setDraft({ ...draft, end_month: Number(e.target.value) || 1 })}
                        className="input-field py-2 mt-1"
                      />
                    </div>
                    <div>
                      <label className="font-mono text-[10px] uppercase text-ink-lighter">Năm KT</label>
                      <input
                        type="number"
                        disabled={draft.repeat_yearly}
                        placeholder="Hằng năm"
                        value={draft.end_year ?? ''}
                        onChange={(e) =>
                          setDraft({ ...draft, end_year: e.target.value ? Number(e.target.value) : null })
                        }
                        className="input-field py-2 mt-1 disabled:opacity-45"
                      />
                    </div>
                  </div>

                  {draft.calendar_type === 'LUNAR' && (
                    <div className="pt-3 border-t border-ink/15 space-y-2.5">
                      <p className="font-sans text-xs text-ink-light">
                        Ngày dương lịch tự động tính cho chu kỳ hiện tại:{' '}
                        <strong className="font-mono text-ink">
                          {selectedEvent.resolved_window
                            ? `${selectedEvent.resolved_window.start} → ${selectedEvent.resolved_window.end}`
                            : '—'}
                        </strong>
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="font-mono text-[10px] uppercase text-ink-lighter">
                            Ghi đè ngày dương bắt đầu (tuỳ chọn)
                          </label>
                          <input
                            type="date"
                            value={draft.lunar_override_start || ''}
                            onChange={(e) =>
                              setDraft({ ...draft, lunar_override_start: e.target.value || null })
                            }
                            className="input-field py-2 mt-1"
                          />
                        </div>
                        <div>
                          <label className="font-mono text-[10px] uppercase text-ink-lighter">
                            Ghi đè ngày dương kết thúc (tuỳ chọn)
                          </label>
                          <input
                            type="date"
                            value={draft.lunar_override_end || ''}
                            onChange={(e) =>
                              setDraft({ ...draft, lunar_override_end: e.target.value || null })
                            }
                            className="input-field py-2 mt-1"
                          />
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                {/* Branding & Copy */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="space-y-1.5">
                    <label className="font-mono text-meta uppercase tracking-widest text-ink-lighter">
                      Màu nhấn
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={draft.accent_color}
                        onChange={(e) => setDraft({ ...draft, accent_color: e.target.value })}
                        className="w-11 h-11 border border-ink p-0.5 bg-paper cursor-pointer"
                      />
                      <input
                        type="text"
                        value={draft.accent_color}
                        onChange={(e) => setDraft({ ...draft, accent_color: e.target.value })}
                        className="input-field bg-paper font-mono"
                      />
                    </div>
                  </div>
                  <div className="md:col-span-2 space-y-1.5">
                    <label className="font-mono text-meta uppercase tracking-widest text-ink-lighter">
                      Lời chào (hỗ trợ {'{năm}'}, {'{can_chi}'}, {'{nam_giai_phong}'}, {'{nam_quoc_khanh}'})
                    </label>
                    <input
                      type="text"
                      value={draft.greeting}
                      onChange={(e) => setDraft({ ...draft, greeting: e.target.value })}
                      className="input-field bg-paper"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="font-mono text-meta uppercase tracking-widest text-ink-lighter">
                    Nội dung dải chữ chạy (mỗi dòng 1 thông điệp)
                  </label>
                  <textarea
                    rows={4}
                    value={tickerText}
                    onChange={(e) => setTickerText(e.target.value)}
                    className="input-field bg-paper font-mono text-xs leading-relaxed"
                  />
                </div>

                {/* Decoration toggles & parameters */}
                <div className="border border-ink/25 bg-paper p-5 space-y-5">
                  <div className="flex items-center gap-2">
                    <Sliders size={14} className="text-red" />
                    <span className="font-mono text-meta uppercase tracking-widest text-ink">
                      Thành phần trang trí & Thông số hiệu ứng
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                    {(
                      [
                        ['logoAccessory', 'Phụ kiện trên Logo'],
                        ['particles', 'Hiệu ứng hạt rơi / bay'],
                        ['headerGarland', 'Dây trang trí dưới Header'],
                        ['tickerOverride', 'Đổi nội dung chữ chạy'],
                        ['tickerSnow', 'Tuyết đọng mép chữ chạy'],
                        ['footerDecor', 'Trang trí góc Footer'],
                        ['clockDecor', 'Viền & lời chúc Đồng hồ'],
                        ['screenFrost', 'Sương mờ viền màn hình'],
                        ['luckyEnvelope', 'Bao lì xì lời chúc'],
                        ['confettiOnceDaily', 'Confetti 1 lần/ngày'],
                        ['countdownToNewYear', 'Đếm ngược năm mới'],
                      ] as const
                    ).map(([field, label]) => (
                      <label
                        key={field}
                        className="flex items-center justify-between gap-2 border border-ink/20 px-3 py-2 cursor-pointer hover:border-ink"
                      >
                        <span className="font-sans text-xs text-ink">{label}</span>
                        <input
                          type="checkbox"
                          checked={Boolean(draft.decor_config[field])}
                          onChange={(e) => updateDecor(field, e.target.checked)}
                          className="w-4 h-4 accent-[#D43B2C]"
                        />
                      </label>
                    ))}
                  </div>

                  {/* Particle parameters */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-3 border-t border-ink/15">
                    <div>
                      <div className="flex justify-between font-mono text-[10px] uppercase text-ink-lighter mb-1">
                        <span>Mật độ hạt</span>
                        <span className="text-ink font-bold">{draft.decor_config.particleDensity}</span>
                      </div>
                      <input
                        type="range"
                        min={10}
                        max={120}
                        step={5}
                        value={draft.decor_config.particleDensity}
                        onChange={(e) => updateDecor('particleDensity', Number(e.target.value))}
                        className="w-full accent-[#D43B2C]"
                      />
                    </div>
                    <div>
                      <div className="flex justify-between font-mono text-[10px] uppercase text-ink-lighter mb-1">
                        <span>Tốc độ</span>
                        <span className="text-ink font-bold">{draft.decor_config.particleSpeed}x</span>
                      </div>
                      <input
                        type="range"
                        min={0.3}
                        max={2.5}
                        step={0.1}
                        value={draft.decor_config.particleSpeed}
                        onChange={(e) => updateDecor('particleSpeed', Number(e.target.value))}
                        className="w-full accent-[#D43B2C]"
                      />
                    </div>
                    <div>
                      <div className="flex justify-between font-mono text-[10px] uppercase text-ink-lighter mb-1">
                        <span>Kích thước</span>
                        <span className="text-ink font-bold">{draft.decor_config.particleSize}x</span>
                      </div>
                      <input
                        type="range"
                        min={0.6}
                        max={2}
                        step={0.1}
                        value={draft.decor_config.particleSize}
                        onChange={(e) => updateDecor('particleSize', Number(e.target.value))}
                        className="w-full accent-[#D43B2C]"
                      />
                    </div>
                  </div>

                  {/* Lucky wishes editor for Lunar New Year */}
                  {draft.event_key === 'lunar_new_year' && (
                    <div className="pt-3 border-t border-ink/15 space-y-1.5">
                      <label className="font-mono text-[10px] uppercase tracking-widest text-ink-lighter">
                        Danh sách lời chúc trong Bao lì xì (mỗi dòng 1 lời chúc)
                      </label>
                      <textarea
                        rows={5}
                        value={luckyWishesText}
                        onChange={(e) => setLuckyWishesText(e.target.value)}
                        className="input-field text-xs leading-relaxed"
                        placeholder="Mỗi dòng một lời chúc học tập..."
                      />
                    </div>
                  )}
                </div>

                {/* Submit Bar */}
                <div className="flex items-center justify-end gap-3 pt-2">
                  <button
                    type="submit"
                    disabled={savingEvent}
                    className="btn-primary text-sm py-3 px-6 disabled:opacity-50"
                  >
                    {savingEvent ? (
                      <Loader2 size={15} className="animate-spin" />
                    ) : (
                      <Sparkles size={15} />
                    )}
                    Lưu cấu hình sự kiện
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Quick Schedule Modal */}
      {scheduleTarget && (
        <div
          className="fixed inset-0 z-50 bg-ink/55 flex items-center justify-center p-4"
          onClick={() => !savingSchedule && setScheduleTarget(null)}
          role="dialog"
          aria-modal="true"
          aria-label="Lên lịch sự kiện"
        >
          <form
            onSubmit={handleSaveSchedule}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg border-2 border-ink bg-paper shadow-[8px_8px_0px_0px_#111] overflow-hidden"
          >
            <div className="px-6 py-4 border-b-2 border-ink bg-paper-light flex items-center justify-between">
              <div>
                <p className="label-red mb-0.5">LÊN LỊCH HIỂN THỊ TỰ ĐỘNG</p>
                <h3 className="font-serif text-xl font-bold text-ink">{scheduleTarget.name}</h3>
              </div>
              <button
                type="button"
                onClick={() => setScheduleTarget(null)}
                disabled={savingSchedule}
                className="p-1 text-ink-lighter hover:text-ink"
                aria-label="Đóng"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-6 space-y-5">
              <p className="font-sans text-body-sm text-ink-light leading-relaxed">
                Chọn khoảng ngày dương lịch muốn hiển thị sự kiện (theo giờ Việt Nam GMT+7). Khi lưu, hệ thống sẽ tự chuyển về chế độ <strong>Tự động theo lịch</strong>; nếu không lên lịch riêng, sự kiện sẽ luôn chạy đúng theo lịch mặc định hằng năm.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="font-mono text-meta uppercase tracking-widest text-ink-lighter">
                    Ngày bắt đầu *
                  </label>
                  <input
                    type="date"
                    value={scheduleStartDate}
                    onChange={(e) => setScheduleStartDate(e.target.value)}
                    className="input-field bg-paper-light"
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="font-mono text-meta uppercase tracking-widest text-ink-lighter">
                    Ngày kết thúc *
                  </label>
                  <input
                    type="date"
                    value={scheduleEndDate}
                    min={scheduleStartDate || undefined}
                    onChange={(e) => setScheduleEndDate(e.target.value)}
                    className="input-field bg-paper-light"
                    required
                  />
                </div>
              </div>

              {scheduleTarget.calendar_type === 'SOLAR' && (
                <label className="flex items-center justify-between border border-ink/25 bg-paper-light px-4 py-3 cursor-pointer">
                  <div>
                    <span className="font-sans text-sm font-medium text-ink block">
                      Lặp lại hằng năm theo ngày/tháng này
                    </span>
                    <span className="font-sans text-xs text-ink-lighter">
                      Tắt nếu chỉ muốn lên lịch chạy duy nhất trong năm đã chọn
                    </span>
                  </div>
                  <input
                    type="checkbox"
                    checked={scheduleRepeatYearly}
                    onChange={(e) => setScheduleRepeatYearly(e.target.checked)}
                    className="w-4 h-4 accent-[#D43B2C]"
                  />
                </label>
              )}

              {scheduleTarget.calendar_type === 'LUNAR' && (
                <p className="font-mono text-[11px] text-ink-lighter border border-ink/20 bg-paper-light p-3">
                  Sự kiện âm lịch: ngày bạn chọn sẽ ghi đè lịch dương cho đợt này. Bạn có thể bấm &ldquo;Khôi phục mặc định&rdquo; bất cứ lúc nào để quay lại tự động tính âm lịch hằng năm.
                </p>
              )}

              <div className="flex items-center justify-end gap-3 pt-2 border-t border-ink/15">
                <button
                  type="button"
                  onClick={() => setScheduleTarget(null)}
                  disabled={savingSchedule}
                  className="btn-outline text-xs py-2.5 px-5"
                >
                  Huỷ
                </button>
                <button
                  type="submit"
                  disabled={savingSchedule}
                  className="btn-primary text-xs py-2.5 px-5 disabled:opacity-50"
                >
                  {savingSchedule ? (
                    <Loader2 size={14} className="animate-spin" />
                  ) : (
                    <CalendarClock size={14} />
                  )}
                  Lưu lịch & chạy tự động
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </AdminShell>
  );
}
