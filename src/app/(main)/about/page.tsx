import Link from 'next/link';
import { metaObject } from '@/config/site.config';
import {
  BookOpen,
  GraduationCap,
  FileText,
  MessageCircle,
  Mail,
  ArrowRight,
  Info,
  HeartHandshake,
  ShieldAlert,
} from 'lucide-react';

export const metadata = metaObject('Về chúng tôi');

const CONTACT_EMAIL = 'hupcorner.team@gmail.com';

const FEATURES = [
  {
    href: '/all-majors',
    icon: BookOpen,
    title: 'Kho tài liệu theo ngành',
    desc: 'Đề thi cũ, slide, giáo trình, đề cương do sinh viên đóng góp. Có thể lọc theo ngành, môn học, xem trước ngay trên trình duyệt hoặc tải về máy.',
  },
  {
    href: '/subjects',
    icon: GraduationCap,
    title: 'Môn học & Review môn',
    desc: 'Tra cứu tín chỉ, số giờ lý thuyết – thực hành và đọc chia sẻ thực tế từ những người đã học qua: học thế nào đỡ ngợp, thi cuối kỳ có được mở tài liệu không.',
  },
  {
    href: '/exam-prep',
    icon: FileText,
    title: 'Góc ôn thi & Bài giảng',
    desc: 'Tổng hợp đề luyện và video bài giảng theo môn. Phần bài giảng chuyên sâu dành riêng cho các bạn đã xác minh là sinh viên Dược.',
  },
  {
    href: '/forum',
    icon: MessageCircle,
    title: 'Diễn đàn trao đổi',
    desc: 'Chỗ hỏi bài lúc ôn thi, nhờ tìm tài liệu còn thiếu hoặc chia sẻ mấy kinh nghiệm nho nhỏ quanh chuyện học ở 13–15 Lê Thánh Tông.',
  },
];

export default function AboutPage() {
  return (
    <div className="min-h-screen bg-paper">
      {/* Header band */}
      <section className="border-b border-ink bg-paper-light">
        <div className="arionear-container py-12 md:py-16">
          <div className="flex flex-wrap items-center gap-3 mb-4">
            <span className="label-red">VỀ CHÚNG TÔI</span>
            <span className="text-ink/30">&bull;</span>
            <span className="font-mono text-meta uppercase tracking-[0.14em] text-ink-lighter">
              HUP CORNER
            </span>
          </div>
          <h1 className="page-heading max-w-3xl">
            Một góc nhỏ giữ lại tài liệu học cho sinh viên Dược
          </h1>
          <p className="subheading mt-4 max-w-2xl">
            HUP Corner là trang lưu trữ và chia sẻ tài liệu học tập do sinh viên tự làm và duy trì,
            dành cho các bạn đang học tại Trường Đại học Dược Hà Nội.
          </p>
        </div>
      </section>

      {/* Main content */}
      <section className="arionear-container py-12 md:py-16">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-start">
          {/* Article body */}
          <article className="lg:col-span-8 space-y-12 prose-article">
            {/* 01 */}
            <div id="cau-chuyen" className="scroll-mt-28">
              <p className="card-number mb-2">MỤC 01</p>
              <h2 className="font-serif text-heading-3 font-bold text-ink mb-4">
                Vì sao tụi mình làm trang này?
              </h2>
              <div className="space-y-4 text-body text-ink-light leading-relaxed">
                <p>
                  Ai học Dược chắc cũng từng trải qua cảnh sát ngày thi mới cuống cuồng lục lại mấy
                  nhóm chat từ kỳ trước để tìm một bộ đề cũ hay bản slide tóm tắt. Có khi tìm thấy
                  link Drive thì đã bị khóa quyền, hoặc bài đăng trôi tít lên trên không biết đường
                  nào mà lần. Mấy khóa sau vào học lại tiếp tục đi hỏi lại đúng những thứ khóa trước
                  từng gom rất kỳ công.
                </p>
                <p>
                  Tụi mình làm <strong>HUP Corner</strong> xuất phát từ đúng chuyện đó — không có gì
                  to tát cả. Chỉ mong có một chỗ gọn gàng, sắp xếp theo môn và theo ngành cho dễ tìm,
                  để tài liệu anh chị để lại không bị thất lạc theo từng mùa thi, còn mấy bạn khóa
                  sau cần gì thì mở lên là thấy.
                </p>
              </div>
            </div>

            <hr className="border-t border-ink/20" />

            {/* 02 */}
            <div id="noi-dung" className="scroll-mt-28">
              <p className="card-number mb-2">MỤC 02</p>
              <h2 className="font-serif text-heading-3 font-bold text-ink mb-4">
                Trên HUP Corner hiện có gì?
              </h2>
              <p className="text-body text-ink-light leading-relaxed mb-6">
                Tụi mình giữ giao diện đơn giản nhất có thể, tập trung vào mấy phần sinh viên hay cần
                dùng nhất trong kỳ học:
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {FEATURES.map((item) => {
                  const Icon = item.icon;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      className="group border border-ink bg-paper-light p-5 hover:border-red transition-colors flex flex-col justify-between"
                    >
                      <div>
                        <Icon size={18} className="text-red mb-3" strokeWidth={1.6} />
                        <h3 className="font-serif font-bold text-base text-ink group-hover:text-red transition-colors mb-1.5">
                          {item.title}
                        </h3>
                        <p className="font-sans text-body-sm text-ink-lighter leading-relaxed">
                          {item.desc}
                        </p>
                      </div>
                      <span className="inline-flex items-center gap-1 font-mono text-[11px] uppercase tracking-[0.12em] text-ink-lighter group-hover:text-red mt-4 transition-colors">
                        Mở mục này <ArrowRight size={12} />
                      </span>
                    </Link>
                  );
                })}
              </div>
            </div>

            <hr className="border-t border-ink/20" />

            {/* 03 */}
            <div id="nguyen-tac" className="scroll-mt-28">
              <p className="card-number mb-2">MỤC 03</p>
              <h2 className="font-serif text-heading-3 font-bold text-ink mb-4">
                Cách tụi mình giữ trang này chạy ổn định
              </h2>

              <div className="space-y-4">
                <div className="border border-ink bg-paper-light p-5">
                  <h3 className="font-serif font-bold text-base text-ink mb-1.5">
                    Miễn phí và không mua bán tài liệu
                  </h3>
                  <p className="text-body-sm text-ink-light leading-relaxed">
                    Mọi tài liệu trên HUP Corner đều do sinh viên tự nguyện chia sẻ lại cho nhau.
                    Trang không thu phí tải, không bán điểm mở khóa và cũng không bán dữ liệu người
                    dùng.
                  </p>
                </div>

                <div className="border border-ink bg-paper-light p-5">
                  <h3 className="font-serif font-bold text-base text-ink mb-1.5">
                    Duyệt tay trước khi hiển thị công khai
                  </h3>
                  <p className="text-body-sm text-ink-light leading-relaxed">
                    File gửi lên sẽ được admin xem qua trước để tránh file hỏng, nhầm môn hoặc nội
                    dung không phù hợp. Tụi mình cũng đang đi học nên có những tuần sát lịch thi duyệt
                    sẽ hơi chậm một chút — rất mong mọi người thông cảm.
                  </p>
                </div>

                <div className="border-2 border-ink bg-paper p-5">
                  <div className="flex items-center gap-2 mb-1.5">
                    <ShieldAlert size={16} className="text-red shrink-0" />
                    <h3 className="font-serif font-bold text-base text-ink">
                      Lưu ý về tính độc lập và bản quyền
                    </h3>
                  </div>
                  <p className="text-body-sm text-ink-light leading-relaxed">
                    HUP Corner là dự án cá nhân của sinh viên, <strong>không phải</strong> website
                    chính thức của Trường Đại học Dược Hà Nội. Nếu có tài liệu nào chưa phù hợp để
                    chia sẻ công khai, hoặc thầy cô / tác giả muốn gỡ xuống, xin vui lòng nhắn qua
                    email{' '}
                    <a
                      href={`mailto:${CONTACT_EMAIL}`}
                      className="font-mono text-xs text-red underline hover:text-ink transition-colors"
                    >
                      {CONTACT_EMAIL}
                    </a>
                    , tụi mình sẽ kiểm tra và gỡ ngay.
                  </p>
                </div>
              </div>
            </div>

            <hr className="border-t border-ink/20" />

            {/* 04 */}
            <div id="dong-gop" className="scroll-mt-28">
              <p className="card-number mb-2">MỤC 04</p>
              <h2 className="font-serif text-heading-3 font-bold text-ink mb-4">
                Muốn góp một phần nhỏ vào kho này?
              </h2>
              <div className="space-y-4 text-body text-ink-light leading-relaxed">
                <p>
                  Trang này chỉ thực sự có ích khi có người dùng chung và cùng giữ cho nó mới. Bạn
                  không cần phải có cả một kho tài liệu lớn mới chia sẻ được — đôi khi chỉ là một
                  file tóm tắt công thức trước kỳ thi, vài trang đề cũ chụp rõ nét, hay dăm dòng
                  review môn vừa thi xong là đã đỡ cho khóa sau rất nhiều rồi.
                </p>
                <p>
                  Nếu trong lúc dùng bạn gặp lỗi, thấy thiếu môn học nào hoặc có ý tưởng muốn góp ý,
                  cứ nhắn thẳng ở mục{' '}
                  <Link href="/feedback" className="text-ink underline hover:text-red transition-colors">
                    Đánh giá &amp; Góp ý
                  </Link>{' '}
                  hoặc gửi thư về{' '}
                  <a
                    href={`mailto:${CONTACT_EMAIL}`}
                    className="font-mono text-body-sm text-red underline hover:text-ink transition-colors"
                  >
                    {CONTACT_EMAIL}
                  </a>
                  . Tụi mình đọc hết.
                </p>
              </div>

              <div className="mt-7 flex flex-wrap gap-3">
                <Link href="/all-majors" className="btn-primary">
                  Xem kho tài liệu <ArrowRight size={15} />
                </Link>
                <Link href="/feedback" className="btn-outline bg-paper">
                  Gửi góp ý cho tụi mình
                </Link>
              </div>
            </div>
          </article>

          {/* Right sticky summary */}
          <aside className="lg:col-span-4 lg:sticky lg:top-28 space-y-6">
            <div className="border-2 border-ink bg-paper shadow-[6px_6px_0px_0px_#111] p-6 space-y-5">
              <div className="flex items-center gap-2.5 pb-4 border-b border-ink/20">
                <Info size={18} className="text-red shrink-0" />
                <div>
                  <p className="label-red">THÔNG TIN NHANH</p>
                  <h3 className="font-serif text-heading-4 font-bold text-ink">HUP Corner</h3>
                </div>
              </div>

              <dl className="space-y-3.5 text-body-sm">
                <div>
                  <dt className="font-mono text-meta uppercase tracking-[0.14em] text-ink-lighter">
                    Dành cho
                  </dt>
                  <dd className="font-medium text-ink mt-0.5">
                    Sinh viên Trường Đại học Dược Hà Nội
                  </dd>
                </div>
                <div>
                  <dt className="font-mono text-meta uppercase tracking-[0.14em] text-ink-lighter">
                    Hình thức
                  </dt>
                  <dd className="text-ink-light mt-0.5">
                    Phi lợi nhuận &bull; Dự án sinh viên tự duy trì
                  </dd>
                </div>
                <div>
                  <dt className="font-mono text-meta uppercase tracking-[0.14em] text-ink-lighter">
                    Liên hệ &amp; Báo bản quyền
                  </dt>
                  <dd className="mt-0.5">
                    <a
                      href={`mailto:${CONTACT_EMAIL}`}
                      className="inline-flex items-center gap-1.5 font-mono text-xs text-red hover:underline"
                    >
                      <Mail size={12} /> {CONTACT_EMAIL}
                    </a>
                  </dd>
                </div>
              </dl>

              <div className="pt-4 border-t border-ink/20 space-y-2.5">
                <Link href="/feedback" className="btn-outline w-full text-xs py-2.5">
                  <HeartHandshake size={14} /> Đóng góp ý kiến
                </Link>
                <div className="flex items-center justify-between pt-1 font-mono text-[11px] text-ink-lighter">
                  <Link href="/privacy" className="hover:text-ink underline underline-offset-4">
                    Bảo mật
                  </Link>
                  <Link href="/data-deletion" className="hover:text-ink underline underline-offset-4">
                    Xóa dữ liệu
                  </Link>
                </div>
              </div>
            </div>

            <div className="border border-ink/25 bg-paper-light p-5">
              <p className="font-mono text-meta uppercase tracking-[0.14em] text-ink-lighter mb-3">
                Trong trang này
              </p>
              <nav className="space-y-2 text-body-sm">
                <a href="#cau-chuyen" className="block text-ink-light hover:text-red transition-colors">
                  01. Vì sao tụi mình làm trang này?
                </a>
                <a href="#noi-dung" className="block text-ink-light hover:text-red transition-colors">
                  02. Trên HUP Corner hiện có gì?
                </a>
                <a href="#nguyen-tac" className="block text-ink-light hover:text-red transition-colors">
                  03. Cách vận hành &amp; bản quyền
                </a>
                <a href="#dong-gop" className="block text-ink-light hover:text-red transition-colors">
                  04. Góp một phần nhỏ
                </a>
              </nav>
            </div>
          </aside>
        </div>
      </section>
    </div>
  );
}
