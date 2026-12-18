import Link from 'next/link';
import { metaObject } from '@/config/site.config';
import { Mail, Trash2, Clock, ShieldCheck, ExternalLink, ArrowLeft, CheckCircle2 } from 'lucide-react';

export const metadata = metaObject('Hướng dẫn xóa dữ liệu người dùng');

const LAST_UPDATED = '18/12/2026';
const SUPPORT_EMAIL = 'hupcorner.team@gmail.com';
const MAILTO_LINK = `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent('[Yêu cầu xóa dữ liệu] - <Email tài khoản của bạn>')}&body=${encodeURIComponent(
  'Xin chào Ban quản trị HUP Corner,\n\nTôi muốn yêu cầu xóa toàn bộ tài khoản và dữ liệu cá nhân liên kết với email: <Nhập email tài khoản của bạn tại đây>.\n\nXin cảm ơn.'
)}`;

export default function DataDeletionPage() {
  return (
    <div className="min-h-screen bg-paper">
      {/* Header band */}
      <section className="border-b border-ink bg-paper-light">
        <div className="arionear-container py-12 md:py-16">
          <div className="flex flex-wrap items-center gap-3 mb-4">
            <span className="label-red">QUYỀN DỮ LIỆU NGƯỜI DÙNG</span>
            <span className="text-ink/30">&bull;</span>
            <span className="font-mono text-meta uppercase tracking-[0.14em] text-ink-lighter">
              Cập nhật lần cuối: {LAST_UPDATED}
            </span>
          </div>
          <h1 className="page-heading max-w-3xl">Hướng dẫn xóa dữ liệu người dùng</h1>
          <p className="subheading mt-4 max-w-2xl">
            Trang này hướng dẫn chi tiết cách yêu cầu xóa hoàn toàn tài khoản và mọi dữ liệu cá nhân của bạn trên{' '}
            <strong className="text-ink font-medium">HUP Corner</strong> (
            <a href="https://hupcorner.vercel.app" className="underline hover:text-red transition-colors">
              https://hupcorner.vercel.app
            </a>
            ), cũng như cách tự gỡ quyền kết nối ứng dụng trực tiếp trên Facebook.
          </p>
        </div>
      </section>

      {/* Main content */}
      <section className="arionear-container py-12 md:py-16">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-start">
          <div className="lg:col-span-8 space-y-12">
            {/* Method 1: Email deletion request */}
            <div>
              <p className="card-number mb-2">CÁCH 01 &bull; XÓA TOÀN BỘ TÀI KHOẢN &amp; DỮ LIỆU</p>
              <h2 className="font-serif text-heading-3 font-bold text-ink mb-4">
                Gửi yêu cầu xóa dữ liệu qua Email
              </h2>
              <p className="text-body text-ink-light leading-relaxed mb-6">
                Để yêu cầu xóa vĩnh viễn tài khoản và toàn bộ dữ liệu cá nhân liên quan trên hệ thống HUP Corner, bạn hãy thực hiện theo 3 bước sau:
              </p>

              <ol className="space-y-4">
                <li className="border-2 border-ink bg-paper p-5 flex items-start gap-4">
                  <span className="font-mono text-sm font-bold bg-ink text-paper w-8 h-8 flex items-center justify-center shrink-0">
                    01
                  </span>
                  <div className="min-w-0 flex-1">
                    <h3 className="font-serif font-bold text-ink text-base mb-1">
                      Soạn email từ địa chỉ email đã đăng ký
                    </h3>
                    <p className="text-body-sm text-ink-light leading-relaxed">
                      Gửi thư đến địa chỉ hỗ trợ chính thức của HUP Corner:{' '}
                      <a
                        href={`mailto:${SUPPORT_EMAIL}`}
                        className="font-mono text-red font-semibold underline hover:text-ink transition-colors"
                      >
                        {SUPPORT_EMAIL}
                      </a>
                    </p>
                  </div>
                </li>

                <li className="border-2 border-ink bg-paper p-5 flex items-start gap-4">
                  <span className="font-mono text-sm font-bold bg-ink text-paper w-8 h-8 flex items-center justify-center shrink-0">
                    02
                  </span>
                  <div className="min-w-0 flex-1">
                    <h3 className="font-serif font-bold text-ink text-base mb-1">
                      Đặt đúng tiêu đề email theo mẫu
                    </h3>
                    <p className="text-body-sm text-ink-light mb-2.5">
                      Sử dụng cấu trúc tiêu đề sau để hệ thống ưu tiên tiếp nhận nhanh nhất:
                    </p>
                    <div className="border border-ink bg-paper-light px-4 py-2.5 font-mono text-xs md:text-sm text-ink select-all">
                      [Yêu cầu xóa dữ liệu] - &lt;Email tài khoản&gt;
                    </div>
                    <p className="font-sans text-caption text-ink-lighter mt-2">
                      Ví dụ: <span className="font-mono text-ink">[Yêu cầu xóa dữ liệu] - nguyenvana@gmail.com</span>
                    </p>
                  </div>
                </li>

                <li className="border-2 border-ink bg-paper p-5 flex items-start gap-4">
                  <span className="font-mono text-sm font-bold bg-ink text-paper w-8 h-8 flex items-center justify-center shrink-0">
                    03
                  </span>
                  <div className="min-w-0 flex-1">
                    <h3 className="font-serif font-bold text-ink text-base mb-1">
                      Xác nhận &amp; Hoàn tất trong vòng 7 ngày làm việc
                    </h3>
                    <p className="text-body-sm text-ink-light leading-relaxed">
                      Ban quản trị sẽ xác minh quyền sở hữu tài khoản, tiến hành xóa toàn bộ dữ liệu liên quan trong vòng{' '}
                      <strong className="text-ink">7 ngày làm việc</strong> kể từ khi nhận được yêu cầu và gửi email thông báo hoàn tất cho bạn.
                    </p>
                  </div>
                </li>
              </ol>

              <div className="mt-6 flex flex-wrap gap-3">
                <a href={MAILTO_LINK} className="btn-primary">
                  <Mail size={15} /> Gửi email yêu cầu xóa dữ liệu
                </a>
                <Link href="/profile" className="btn-outline">
                  Mở cài đặt tài khoản
                </Link>
              </div>
            </div>

            <hr className="border-t border-ink/20" />

            {/* Scope of deleted data */}
            <div>
              <p className="card-number mb-2">PHẠM VI XÓA DỮ LIỆU</p>
              <h2 className="font-serif text-heading-3 font-bold text-ink mb-4">
                Những dữ liệu nào sẽ bị xóa?
              </h2>
              <div className="border border-ink bg-paper-light p-6">
                <ul className="space-y-3 text-body-sm text-ink-light">
                  {[
                    'Thông tin hồ sơ tài khoản: họ tên hiển thị, địa chỉ email, username, mô tả cá nhân và ảnh đại diện (trên cơ sở dữ liệu và Supabase Storage).',
                    'Thông tin xác nhận sinh viên (nếu bạn từng gửi ảnh thẻ và mã sinh viên).',
                    'Toàn bộ tài liệu đã lưu (bookmarks), lịch sử tải xuống và lượt thích diễn đàn gắn với tài khoản.',
                    'Các bài viết và bình luận diễn đàn thuộc tài khoản của bạn.',
                  ].map((item) => (
                    <li key={item} className="flex items-start gap-2.5">
                      <CheckCircle2 size={16} className="text-red shrink-0 mt-0.5" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            <hr className="border-t border-ink/20" />

            {/* Method 2: Revoke access on Facebook */}
            <div>
              <p className="card-number mb-2">CÁCH 02 &bull; GỠ QUYỀN TRUY CẬP TRỰC TIẾP TRÊN FACEBOOK</p>
              <h2 className="font-serif text-heading-3 font-bold text-ink mb-4">
                Tự gỡ ứng dụng HUP Corner trên Facebook
              </h2>
              <p className="text-body text-ink-light leading-relaxed mb-5">
                Bạn có thể chủ động thu hồi quyền truy cập của <strong>HUP Corner</strong> đối với tài khoản Facebook của mình bất kỳ lúc nào theo các bước sau:
              </p>

              <ol className="space-y-3 border-2 border-ink bg-paper p-6">
                <li className="flex items-start gap-3 text-body-sm text-ink-light">
                  <span className="font-mono text-meta font-bold text-red pt-0.5 shrink-0">BƯỚC 1.</span>
                  <span>
                    Đăng nhập vào tài khoản Facebook của bạn, nhấn vào ảnh đại diện ở góc trên bên phải và chọn{' '}
                    <strong className="text-ink">Cài đặt &amp; quyền riêng tư</strong> (Settings &amp; Privacy) →{' '}
                    <strong className="text-ink">Cài đặt</strong> (Settings).
                  </span>
                </li>
                <li className="flex items-start gap-3 text-body-sm text-ink-light pt-3 border-t border-ink/15">
                  <span className="font-mono text-meta font-bold text-red pt-0.5 shrink-0">BƯỚC 2.</span>
                  <span>
                    Ở thanh điều hướng bên trái (hoặc trong Trung tâm tài khoản), tìm và chọn mục{' '}
                    <strong className="text-ink">Ứng dụng và trang web</strong> (Apps and Websites).
                  </span>
                </li>
                <li className="flex items-start gap-3 text-body-sm text-ink-light pt-3 border-t border-ink/15">
                  <span className="font-mono text-meta font-bold text-red pt-0.5 shrink-0">BƯỚC 3.</span>
                  <span>
                    Tìm ứng dụng <strong className="text-ink">HUP Corner</strong> trong danh sách đang hoạt động, sau đó nhấn nút{' '}
                    <strong className="text-ink">Gỡ</strong> (Remove).
                  </span>
                </li>
                <li className="flex items-start gap-3 text-body-sm text-ink-light pt-3 border-t border-ink/15">
                  <span className="font-mono text-meta font-bold text-red pt-0.5 shrink-0">BƯỚC 4.</span>
                  <span>
                    Xác nhận <strong className="text-ink">Gỡ</strong> trong hộp thoại hiện ra. Facebook sẽ ngay lập tức thu hồi quyền truy cập của HUP Corner đối với tài khoản Facebook của bạn.
                  </span>
                </li>
              </ol>

              <p className="font-sans text-caption text-ink-lighter mt-4">
                Lưu ý: Việc gỡ kết nối trên Facebook sẽ ngắt quyền đăng nhập mới qua Facebook; để xóa sạch dữ liệu đã lưu trước đó trên máy chủ HUP Corner, vui lòng thực hiện thêm <strong>Cách 01</strong> ở trên.
              </p>
            </div>
          </div>

          {/* Right info card */}
          <aside className="lg:col-span-4 lg:sticky lg:top-28 space-y-6">
            <div className="border-2 border-ink bg-paper shadow-[6px_6px_0px_0px_#111] p-6 space-y-5">
              <div className="flex items-center gap-2.5 pb-4 border-b border-ink/20">
                <Trash2 size={18} className="text-red shrink-0" />
                <div>
                  <p className="label-red">CAM KẾT XỬ LÝ</p>
                  <h3 className="font-serif text-heading-4 font-bold text-ink">Hỗ trợ nhanh chóng</h3>
                </div>
              </div>

              <div className="space-y-4 text-body-sm">
                <div className="flex items-start gap-3">
                  <Clock size={16} className="text-red shrink-0 mt-0.5" />
                  <div>
                    <p className="font-mono text-meta uppercase tracking-[0.12em] text-ink-lighter">Thời gian xử lý</p>
                    <p className="font-medium text-ink mt-0.5">Trong vòng 7 ngày làm việc</p>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <Mail size={16} className="text-red shrink-0 mt-0.5" />
                  <div>
                    <p className="font-mono text-meta uppercase tracking-[0.12em] text-ink-lighter">Email tiếp nhận</p>
                    <a
                      href={`mailto:${SUPPORT_EMAIL}`}
                      className="font-mono text-xs text-red hover:underline mt-0.5 block"
                    >
                      {SUPPORT_EMAIL}
                    </a>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <ShieldCheck size={16} className="text-red shrink-0 mt-0.5" />
                  <div>
                    <p className="font-mono text-meta uppercase tracking-[0.12em] text-ink-lighter">Tự động gỡ trên Facebook</p>
                    <a
                      href="https://www.facebook.com/settings?tab=applications"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-ink underline hover:text-red mt-0.5 text-xs"
                    >
                      Mở cài đặt Ứng dụng Facebook <ExternalLink size={11} />
                    </a>
                  </div>
                </div>
              </div>

              <div className="pt-4 border-t border-ink/20">
                <Link href="/privacy" className="btn-outline w-full text-xs py-2.5">
                  <ArrowLeft size={14} /> Đọc Chính sách bảo mật
                </Link>
              </div>
            </div>
          </aside>
        </div>
      </section>
    </div>
  );
}
