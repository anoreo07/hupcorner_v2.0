'use client';

import { useEffect, useRef, useState } from 'react';
import { DocumentWithMajor, Major, TopUploader } from '@/types/database';
import { DocumentCard } from '@/components/editorial/document-card';
import { resolveAvatarSrc } from '@/components/ui/avatar-preview-modal';
import {
  SeasonalClockTopBorder,
  SeasonalClockCornerSprite,
  SeasonalClockGreeting,
} from '@/components/seasonal/seasonal-clock-decor';
import { SeasonalHeroFireworks } from '@/components/seasonal/seasonal-hero-fireworks';
import { SeasonalHeroSkyline } from '@/components/seasonal/seasonal-hero-skyline';
import { SeasonalEmptyMascot } from '@/components/seasonal/seasonal-empty-mascot';
import { SeasonalMobileClockMascot } from '@/components/seasonal/seasonal-mobile-clock-mascot';
import { useSeasonal } from '@/components/seasonal/seasonal-context';
import { getVietnamDateParts } from '@/lib/seasonal/resolver';
import Link from 'next/link';
import { ArrowRight, FileText, Trophy, Award, Bell, Clock, X } from 'lucide-react';

interface HomePageClientProps {
  featuredDocuments: DocumentWithMajor[];
  recentDocuments: DocumentWithMajor[];
  majors: Major[];
  topUploaders: TopUploader[];
}

export default function HomePageClient({
  featuredDocuments,
  recentDocuments,
  topUploaders,
}: HomePageClientProps) {
  const [showPendingPharmacyNotice, setShowPendingPharmacyNotice] = useState(false);
  const heroRef = useRef<HTMLElement>(null);
  const heroTextRef = useRef<HTMLDivElement>(null);
  const clockCardRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      const flag = sessionStorage.getItem('hup_corner_pending_pharmacy_notice');
      if (flag === '1') {
        sessionStorage.removeItem('hup_corner_pending_pharmacy_notice');
        setShowPendingPharmacyNotice(true);
      }
    } catch {}
  }, []);

  return (
    <div>
      {/* One-time notice shown ONLY right after registering as Pharmacy Student */}
      {showPendingPharmacyNotice && (
        <div className="border-b-2 border-ink bg-paper-light">
          <div className="arionear-container py-4">
            <div className="border-2 border-ink bg-paper shadow-[5px_5px_0px_0px_#D43B2C] p-4 md:p-5 flex items-start justify-between gap-4">
              <div className="flex items-start gap-3.5 min-w-0">
                <div className="w-10 h-10 border border-red bg-red/10 text-red flex items-center justify-center shrink-0 mt-0.5">
                  <Clock size={18} strokeWidth={1.75} />
                </div>
                <div className="min-w-0">
                  <p className="label-red mb-1">XÁC NHẬN SINH VIÊN DƯỢC &bull; ĐANG CHỜ DUYỆT</p>
                  <p className="font-serif font-bold text-base text-ink">
                    Tài khoản đã được tạo thành công!
                  </p>
                  <p className="font-sans text-body-sm text-ink-light mt-1 leading-relaxed">
                    Hồ sơ chứng minh Sinh viên Dược của bạn đang được gửi tới Admin xét duyệt. Trong thời gian chờ, bạn vẫn có thể sử dụng đầy đủ tính năng như sinh viên thường. Kết quả duyệt sẽ được gửi về tài khoản của bạn qua nút{' '}
                    <span className="inline-flex items-center gap-1 font-medium text-ink">
                      <Bell size={13} className="text-red" /> Thông báo
                    </span>{' '}
                    trên thanh công cụ phía trên.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowPendingPharmacyNotice(false)}
                aria-label="Đóng thông báo"
                className="w-8 h-8 border border-ink/30 flex items-center justify-center text-ink-lighter hover:border-ink hover:text-ink shrink-0 transition-colors"
              >
                <X size={15} />
              </button>
            </div>
          </div>
        </div>
      )}
      {/* HERO SECTION — transparent over page background so falling particles stay strictly behind content */}
      <section ref={heroRef} className="border-b border-ink relative overflow-hidden">
        <SeasonalHeroSkyline sectionRef={heroRef} clockRef={clockCardRef} />
        <SeasonalHeroFireworks sectionRef={heroRef} textRef={heroTextRef} clockRef={clockCardRef} />
        <div className="arionear-container py-10 md:py-16 relative z-10 pointer-events-none">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-16 lg:gap-24">
            {/* Left: text */}
            <div ref={heroTextRef} className="max-w-xl pointer-events-auto">
              <p className="label-red mb-5">CỔNG TRI THỨC HỌC THUẬT</p>
              <h1 className="page-heading mb-6">
                Kho tàng <span className="italic">học thuật</span>
                <br />
                dành cho sinh viên HUP
              </h1>
              <p className="subheading mb-10">
                Bộ sưu tập các đề thi, bài giảng, giáo trình và tài nguyên học thuật
                được đóng góp bởi cộng đồng Trường Đại học Dược Hà Nội.
              </p>
              <div className="flex flex-wrap gap-4">
                <Link href="/all-majors" className="btn-primary">
                  Tra cứu tài liệu <ArrowRight size={16} strokeWidth={1.5} />
                </Link>
                <Link href="/subjects" className="btn-outline bg-paper">
                  Xem môn học
                </Link>
              </div>
            </div>

            {/* Right: Vietnam clock (reserved top headroom on mobile for perched seasonal mascot) */}
            <div ref={clockCardRef} className="card p-8 self-start relative mt-9 md:mt-0 pointer-events-auto">
              <SeasonalClockTopBorder />
              <SeasonalMobileClockMascot />
              <SeasonalClockCornerSprite />
              <div className="flex items-center gap-2 mb-1 pr-8">
                <span className="w-2 h-2 rounded-full bg-red inline-block" />
                <span className="label-red">ĐỒNG HỒ &bull; GIỜ VIỆT NAM</span>
              </div>
              <h3 className="font-serif text-heading-3 font-bold text-ink mb-6">Giờ Hà Nội</h3>
              <VietnamClock />
              <SeasonalClockGreeting />
            </div>
          </div>
        </div>
      </section>

      {/* FEATURED DOCUMENTS + TOP UPLOADERS — alt bg */}
      <section className="section-alt border-b border-ink">
        <div className="mx-auto w-full max-w-[1340px] px-8 md:px-12 lg:px-16 py-14 md:py-20">
          <div className="flex items-end justify-between mb-12">
            <div>
              <p className="label-red mb-3">TÀI LIỆU CHỌN LỌC</p>
              <h2 className="section-heading">Tài liệu nổi bật</h2>
            </div>
            <Link href="/all-majors" className="btn-meta hidden md:flex">
              Xem tất cả <ArrowRight size={14} strokeWidth={1.5} />
            </Link>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
            {/* Left: Featured Documents */}
            <div className="lg:col-span-8 flex flex-col">
              {featuredDocuments.length > 0 ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {featuredDocuments.map((doc, i) => (
                    <DocumentCard key={doc.id} doc={doc} index={i} />
                  ))}
                </div>
              ) : (
                <div className="card p-14 md:p-16 min-h-[360px] flex-1 flex flex-col items-center justify-center text-center">
                  <SeasonalEmptyMascot
                    className="mb-4"
                    fallback={<FileText size={40} strokeWidth={1.5} className="mx-auto text-ink-lighter/40 mb-3" />}
                  />
                  <p className="text-body text-ink-lighter">Chưa có tài liệu nổi bật.</p>
                </div>
              )}

              <Link href="/all-majors" className="btn-meta mt-8 md:hidden">
                Xem tất cả <ArrowRight size={14} strokeWidth={1.5} />
              </Link>
            </div>

            {/* Right: Top Uploaders Leaderboard beside Featured Documents */}
            <aside className="lg:col-span-4 self-start">
              <TopUploadersLeaderboard uploaders={topUploaders} />
            </aside>
          </div>
        </div>
      </section>

      {/* HOW THE PRESS RUNS — black bg */}
      <section className="section-black border-b border-ink/10">
        <div className="arionear-container py-14 md:py-20">
          <div className="flex items-end justify-between mb-16">
            <p className="label-red">QUY TRÌNH</p>
            <Link href="/feedback" className="btn-meta text-paper/60 hover:text-paper hidden md:flex">
              Gửi góp ý &rarr;
            </Link>
          </div>

          <h2 className="font-serif text-heading-1 font-bold text-paper leading-[1.0] mb-16">
            Cách thức hoạt động
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-4 divide-y md:divide-y-0 md:divide-x divide-paper/10">
            <div className="pr-8 pb-8 md:pb-0">
              <p className="card-number mb-4">BƯỚC 01</p>
              <h3 className="font-serif text-heading-3 font-bold text-paper mb-3">Tìm kiếm &amp; Khám phá</h3>
              <p className="text-body-sm text-paper/60 leading-relaxed">
                Tra cứu kho tàng tài liệu học thuật theo ngành, môn học hoặc từ khoá.
              </p>
            </div>
            <div className="px-8 py-8 md:py-0 md:pt-0">
              <p className="card-number mb-4">BƯỚC 02</p>
              <h3 className="font-serif text-heading-3 font-bold text-paper mb-3">Đóng góp &amp; Chia sẻ</h3>
              <p className="text-body-sm text-paper/60 leading-relaxed">
                Tải lên tài liệu — đề thi, bài giảng, giáo trình — để chia sẻ với cộng đồng.
              </p>
            </div>
            <div className="px-8 py-8 md:py-0">
              <p className="card-number mb-4">BƯỚC 03</p>
              <h3 className="font-serif text-heading-3 font-bold text-paper mb-3">Kiểm duyệt</h3>
              <p className="text-body-sm text-paper/60 leading-relaxed">
                Ban quản trị xem xét và phê duyệt tài liệu trước khi công bố.
              </p>
            </div>
            <div className="pl-8 pt-8 md:pt-0">
              <p className="card-number mb-4">BƯỚC 04</p>
              <h3 className="font-serif text-heading-3 font-bold text-paper mb-3">Tri thức học thuật</h3>
              <p className="text-body-sm text-paper/60 leading-relaxed">
                Tài liệu đã duyệt sẽ có sẵn cho toàn thể sinh viên HUP.
              </p>
            </div>
          </div>

          <div className="text-center mt-16">
            <Link href="/all-majors" className="btn-outline-white">
              BẮT ĐẦU TRA CỨU <ArrowRight size={16} strokeWidth={1.5} />
            </Link>
          </div>
        </div>
      </section>

      {/* RECENT UPLOADS — white bg */}
      <section className="border-b border-ink">
        <div className="arionear-container py-14 md:py-20">
          <div className="flex items-end justify-between mb-12">
            <div>
              <p className="label-red mb-3">MỚI CẬP NHẬT</p>
              <h2 className="section-heading">Tải lên gần đây</h2>
            </div>
          </div>

          <div className="border border-ink divide-y divide-ink/20">
            {recentDocuments.map((doc) => (
              <Link
                key={doc.id}
                href={`/documents/${doc.id}`}
                className="flex items-center gap-4 p-5 transition-colors duration-200 hover:bg-paper-light group"
              >
                <div className="w-10 h-10 border border-ink/20 flex items-center justify-center shrink-0">
                  <FileText size={18} strokeWidth={1.5} className="text-ink-lighter" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-body-sm text-ink font-medium truncate transition-colors duration-200 group-hover:text-red">
                    {doc.title}
                  </p>
                  <p className="font-mono text-meta uppercase tracking-[0.1em] text-ink-lighter mt-0.5">
                    {new Date(doc.created_at).toLocaleDateString('vi-VN')} &bull; {doc.majors?.name || 'Học thuật'}
                  </p>
                </div>
                <span className="font-mono text-meta uppercase tracking-[0.1em] text-ink-lighter shrink-0">
                  {doc.file_size ? `${(doc.file_size / (1024 * 1024)).toFixed(1)} MB` : ''}
                </span>
              </Link>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}

function TopUploadersLeaderboard({ uploaders }: { uploaders: TopUploader[] }) {
  return (
    <div className="card p-7 md:p-8 min-h-[360px] flex flex-col">
      <div className="flex items-center justify-between gap-2 mb-1">
        <div className="flex items-center gap-2">
          <Trophy size={15} strokeWidth={1.75} className="text-red shrink-0" />
          <span className="label-red">BẢNG XẾP HẠNG &bull; ĐÓNG GÓP</span>
        </div>
        {uploaders.length > 0 && (
          <span className="font-mono text-meta uppercase tracking-[0.12em] text-ink-lighter">
            TOP {uploaders.length}
          </span>
        )}
      </div>

      <h3 className="font-serif text-heading-3 font-bold text-ink">
        Đóng góp nhiều nhất
      </h3>
      <p className="font-sans text-body-sm text-ink-lighter mt-1 mb-5">
        Thành viên chia sẻ nhiều tài liệu đã duyệt nhất.
      </p>

      <div className="border-t border-ink/20 flex-1 flex flex-col">
        {uploaders.length === 0 ? (
          <div className="flex-1 py-12 flex flex-col items-center justify-center text-center">
            <Award size={36} strokeWidth={1.5} className="mx-auto text-ink-lighter/40 mb-3" />
            <p className="font-sans text-body-sm text-ink-lighter">
              Chưa có dữ liệu bảng xếp hạng.
            </p>
            <p className="font-mono text-meta uppercase tracking-[0.12em] text-ink-lighter/70 mt-1">
              Hãy là người đầu tiên đóng góp tài liệu!
            </p>
          </div>
        ) : (
          <ol className="divide-y divide-ink/15">
            {uploaders.map((item, idx) => {
              const rank = idx + 1;
              const rankStr = String(rank).padStart(2, '0');
              const isTopThree = rank <= 3;
              const avatarSrc = resolveAvatarSrc(item.avatar_url);

              const rowContent = (
                <div className="flex items-center gap-3.5 py-3.5 group">
                  <span
                    className={`font-mono text-sm w-7 shrink-0 tracking-[0.1em] ${
                      rank === 1
                        ? 'text-red font-bold'
                        : isTopThree
                        ? 'text-ink font-bold'
                        : 'text-ink-lighter'
                    }`}
                  >
                    {rankStr}
                  </span>

                  <div
                    className={`w-9 h-9 border overflow-hidden shrink-0 flex items-center justify-center ${
                      rank === 1 ? 'border-red bg-red/5' : 'border-ink/40 bg-paper-light'
                    }`}
                  >
                    {avatarSrc ? (
                      <img
                        src={avatarSrc}
                        alt={item.name}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <span className="font-serif font-bold text-sm text-ink">
                        {item.name.charAt(0).toUpperCase()}
                      </span>
                    )}
                  </div>

                  <div className="flex-1 min-w-0">
                    <p className="font-serif font-bold text-body-sm text-ink truncate group-hover:text-red transition-colors">
                      {item.name}
                    </p>
                    <p className="font-mono text-[11px] text-ink-lighter truncate">
                      {item.username ? `@${item.username}` : 'Cộng tác viên HUP'}
                    </p>
                  </div>

                  <span
                    className={`font-mono text-meta uppercase tracking-[0.08em] px-2.5 py-1 border shrink-0 ${
                      rank === 1
                        ? 'border-ink bg-ink text-paper'
                        : 'border-ink/25 bg-paper-light text-ink'
                    }`}
                  >
                    {item.upload_count} tài liệu
                  </span>
                </div>
              );

              return (
                <li key={item.user_id || `${item.name}-${idx}`}>
                  {item.user_id ? (
                    <Link
                      href={`/users/${item.user_id}`}
                      className="block hover:bg-paper-light/80 -mx-2 px-2 transition-colors"
                    >
                      {rowContent}
                    </Link>
                  ) : (
                    rowContent
                  )}
                </li>
              );
            })}
          </ol>
        )}
      </div>
    </div>
  );
}

function VietnamClock() {
  const { getNow, active } = useSeasonal();
  const [angles, setAngles] = useState({ h: 0, m: 0, s: 0 });
  const [digital, setDigital] = useState('00:00:00');
  const [today, setToday] = useState('');

  useEffect(() => {
    function tick() {
      const now = getNow();
      const vn = getVietnamDateParts(now);

      setAngles({
        h: (vn.hour % 12) * 30 + vn.minute * 0.5,
        m: vn.minute * 6 + vn.second * 0.1,
        s: vn.second * 6,
      });
      setDigital(
        `${String(vn.hour).padStart(2, '0')}:${String(vn.minute).padStart(2, '0')}:${String(vn.second).padStart(2, '0')}`
      );
      setToday(
        now.toLocaleDateString('vi-VN', {
          weekday: 'long',
          year: 'numeric',
          month: 'long',
          day: 'numeric',
          timeZone: 'Asia/Ho_Chi_Minh',
        })
      );
    }
    tick();
    const id = setInterval(tick, 250);
    return () => clearInterval(id);
  }, [getNow, active?.vnDateIso]);

  const cx = 100,
    cy = 100;

  return (
    <div className="border-t border-ink/20 pt-6 flex flex-col items-center gap-4">
      <svg viewBox="0 0 200 200" className="w-[180px] h-[180px]">
        {/* Outer circle */}
        <circle cx={cx} cy={cy} r="90" fill="#F7F5F1" stroke="#111" strokeWidth="2.5" />

        {/* Tick marks */}
        {Array.from({ length: 12 }, (_, i) => {
          const rad = (i * 30 * Math.PI) / 180;
          const isLong = i % 3 === 0;
          const innerR = isLong ? 74 : 82;
          const outerR = 88;
          return (
            <line
              key={i}
              x1={cx + innerR * Math.sin(rad)}
              y1={cy - innerR * Math.cos(rad)}
              x2={cx + outerR * Math.sin(rad)}
              y2={cy - outerR * Math.cos(rad)}
              stroke={isLong ? '#111' : '#777'}
              strokeWidth={isLong ? 2 : 1}
            />
          );
        })}

        {/* Numbers at 12, 3, 6, 9 */}
        <text x={cx} y="65" textAnchor="middle" dominantBaseline="middle" fontFamily="Playfair Display, Georgia, serif" fontSize="11" fill="#111" fontWeight="700">12</text>
        <text x="136" y={cy} textAnchor="middle" dominantBaseline="middle" fontFamily="Playfair Display, Georgia, serif" fontSize="11" fill="#111" fontWeight="700">3</text>
        <text x={cx} y="135" textAnchor="middle" dominantBaseline="middle" fontFamily="Playfair Display, Georgia, serif" fontSize="11" fill="#111" fontWeight="700">6</text>
        <text x="64" y={cy} textAnchor="middle" dominantBaseline="middle" fontFamily="Playfair Display, Georgia, serif" fontSize="11" fill="#111" fontWeight="700">9</text>

        {/* Hour hand */}
        <g transform={`rotate(${angles.h}, ${cx}, ${cy})`}>
          <line x1={cx} y1={cy + 12} x2={cx} y2={cy - 38} stroke="#111" strokeWidth="4.5" strokeLinecap="round" />
        </g>

        {/* Minute hand */}
        <g transform={`rotate(${angles.m}, ${cx}, ${cy})`}>
          <line x1={cx} y1={cy + 12} x2={cx} y2={cy - 58} stroke="#111" strokeWidth="2.5" strokeLinecap="round" />
        </g>

        {/* Second hand */}
        <g transform={`rotate(${angles.s}, ${cx}, ${cy})`}>
          <line x1={cx} y1={cy + 18} x2={cx} y2={cy - 73} stroke="#D43B2C" strokeWidth="1.2" strokeLinecap="round" />
        </g>

        {/* Center dot */}
        <circle cx={cx} cy={cy} r="3" fill="#111" />
      </svg>

      <p className="font-serif font-bold text-heading-2 text-ink leading-none tracking-tight">
        {digital}
      </p>
      {today && (
        <p className="font-mono text-meta uppercase tracking-[0.12em] text-ink-lighter">
          {today}
        </p>
      )}
      <p className="font-mono text-meta uppercase tracking-[0.12em] text-ink-lighter">
        GMT+7 &bull; ASIA/HO_CHI_MINH
      </p>
    </div>
  );
}
