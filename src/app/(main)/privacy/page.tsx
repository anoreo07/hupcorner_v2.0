import Link from 'next/link';
import { metaObject } from '@/config/site.config';
import { Shield, Mail, Trash2, ArrowRight, Lock, Database, UserCheck } from 'lucide-react';

export const metadata = metaObject('Chính sách bảo mật');

const LAST_UPDATED = '29/12/2026';

export default function PrivacyPolicyPage() {
  return (
    <div className="min-h-screen bg-paper">
      {/* Masthead / Header band */}
      <section className="border-b border-ink bg-paper-light">
        <div className="arionear-container py-12 md:py-16">
          <div className="flex flex-wrap items-center gap-3 mb-4">
            <span className="label-red">PHÁP LÝ &amp; QUYỀN RIÊNG TƯ</span>
            <span className="text-ink/30">&bull;</span>
            <span className="font-mono text-meta uppercase tracking-[0.14em] text-ink-lighter">
              Cập nhật lần cuối: {LAST_UPDATED}
            </span>
          </div>
          <h1 className="page-heading max-w-3xl">Chính sách bảo mật</h1>
          <p className="subheading mt-4 max-w-2xl">
            Chính sách này giải thích cách ứng dụng <strong className="text-ink font-medium">HUP Corner</strong>{' '}
            (<a href="https://hupcorner.vercel.app" className="underline hover:text-red transition-colors">https://hupcorner.vercel.app</a>) thu thập, sử dụng và bảo vệ thông tin cá nhân của bạn khi sử dụng nền tảng, bao gồm tính năng đăng nhập bằng Facebook.
          </p>
        </div>
      </section>

      {/* Main content */}
      <section className="arionear-container py-12 md:py-16">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-start">
          {/* Article body */}
          <article className="lg:col-span-8 space-y-10 prose-article">
            {/* 01 */}
            <div id="gioi-thieu" className="scroll-mt-28">
              <p className="card-number mb-2">MỤC 01</p>
              <h2 className="font-serif text-heading-3 font-bold text-ink mb-4">
                Giới thiệu về HUP Corner
              </h2>
              <p className="text-body text-ink-light leading-relaxed">
                <strong>HUP Corner</strong> là nền tảng chia sẻ tài liệu học thuật, đề thi, bài giảng và diễn đàn trao đổi kiến thức dành cho sinh viên Trường Đại học Dược Hà Nội, vận hành tại địa chỉ{' '}
                <a
                  href="https://hupcorner.vercel.app"
                  className="text-ink underline decoration-ink/40 hover:text-red hover:decoration-red transition-colors"
                >
                  https://hupcorner.vercel.app
                </a>.
                Chúng tôi tôn trọng quyền riêng tư của người dùng và cam kết xử lý dữ liệu cá nhân một cách minh bạch, tối thiểu và an toàn.
              </p>
            </div>

            <hr className="border-t border-ink/20" />

            {/* 02 */}
            <div id="du-lieu-thu-thap" className="scroll-mt-28">
              <p className="card-number mb-2">MỤC 02</p>
              <h2 className="font-serif text-heading-3 font-bold text-ink mb-4">
                Dữ liệu chúng tôi thu thập khi đăng nhập qua Facebook
              </h2>
              <p className="text-body text-ink-light leading-relaxed mb-5">
                Khi bạn chọn đăng nhập vào <strong>HUP Corner</strong> thông qua <strong>Facebook Login</strong> (hoặc các phương thức đăng nhập khác như Google / Email), chúng tôi chỉ yêu cầu quyền truy cập cơ bản và thu thập các thông tin sau:
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 my-6">
                <div className="border border-ink bg-paper-light p-5">
                  <UserCheck size={18} className="text-red mb-2.5" strokeWidth={1.6} />
                  <h3 className="font-serif font-bold text-base text-ink mb-1">Tên hiển thị</h3>
                  <p className="font-sans text-body-sm text-ink-lighter">
                    Tên công khai trên Facebook để hiển thị trên hồ sơ cá nhân, bình luận và tài liệu bạn đóng góp.
                  </p>
                </div>
                <div className="border border-ink bg-paper-light p-5">
                  <Mail size={18} className="text-red mb-2.5" strokeWidth={1.6} />
                  <h3 className="font-serif font-bold text-base text-ink mb-1">Địa chỉ Email</h3>
                  <p className="font-sans text-body-sm text-ink-lighter">
                    Dùng làm định danh duy nhất để tạo, xác thực phiên đăng nhập và khôi phục tài khoản của bạn.
                  </p>
                </div>
                <div className="border border-ink bg-paper-light p-5">
                  <Database size={18} className="text-red mb-2.5" strokeWidth={1.6} />
                  <h3 className="font-serif font-bold text-base text-ink mb-1">Ảnh đại diện</h3>
                  <p className="font-sans text-body-sm text-ink-lighter">
                    Đường dẫn ảnh đại diện công khai để hiển thị trực quan trên thanh điều hướng và trang hồ sơ cá nhân.
                  </p>
                </div>
              </div>

              <p className="text-body-sm text-ink-lighter leading-relaxed">
                Chúng tôi <strong>không</strong> thu thập danh sách bạn bè, tin nhắn riêng tư, bài đăng cá nhân trên Facebook hay bất kỳ dữ liệu nhạy cảm nào khác ngoài phạm vi trên.
              </p>
            </div>

            <hr className="border-t border-ink/20" />

            {/* 03 */}
            <div id="muc-dich-su-dung" className="scroll-mt-28">
              <p className="card-number mb-2">MỤC 03</p>
              <h2 className="font-serif text-heading-3 font-bold text-ink mb-4">
                Mục đích sử dụng dữ liệu
              </h2>
              <p className="text-body text-ink-light leading-relaxed mb-4">
                Thông tin thu thập từ tài khoản của bạn <strong>chỉ được sử dụng</strong> cho các mục đích trực tiếp vận hành tính năng của HUP Corner:
              </p>
              <ul className="space-y-2.5 text-body text-ink-light list-disc pl-5">
                <li>Xác thực danh tính và duy trì phiên đăng nhập an toàn (qua cookie phiên mã hóa).</li>
                <li>Hiển thị hồ sơ người dùng (tên hiển thị, username, ảnh đại diện) khi bạn tham gia diễn đàn, đóng góp tài liệu hoặc đánh giá.</li>
                <li>Lưu trữ các tài liệu bạn đã đánh dấu (bookmarks), lịch sử tải xuống và trạng thái tài khoản cá nhân.</li>
                <li>Hỗ trợ người dùng và xử lý các yêu cầu liên quan đến tài khoản khi bạn liên hệ.</li>
              </ul>
            </div>

            <hr className="border-t border-ink/20" />

            {/* 04 */}
            <div id="cam-ket-chia-se" className="scroll-mt-28">
              <p className="card-number mb-2">MỤC 04</p>
              <h2 className="font-serif text-heading-3 font-bold text-ink mb-4">
                Cam kết không bán hoặc chia sẻ dữ liệu cho bên thứ ba
              </h2>
              <div className="border-2 border-ink bg-paper-light p-6 space-y-3">
                <div className="flex items-center gap-2.5">
                  <Lock size={18} className="text-red shrink-0" />
                  <p className="font-serif font-bold text-ink text-lg">
                    Cam kết bảo vệ quyền riêng tư tuyệt đối
                  </p>
                </div>
                <p className="text-body text-ink-light leading-relaxed">
                  <strong>HUP Corner cam kết không bán, không cho thuê, không trao đổi và không chia sẻ dữ liệu cá nhân của người dùng cho bất kỳ bên thứ ba nào</strong> vì mục đích thương mại, quảng cáo hay tiếp thị.
                </p>
                <p className="text-body-sm text-ink-lighter leading-relaxed">
                  Dữ liệu chỉ được lưu trữ trên hạ tầng cơ sở dữ liệu bảo mật phục vụ trực tiếp cho việc vận hành website (Vercel, Supabase) và chỉ được cung cấp trong trường hợp có yêu cầu bắt buộc từ cơ quan pháp luật có thẩm quyền.
                </p>
              </div>
            </div>

            <hr className="border-t border-ink/20" />

            {/* 05 */}
            <div id="quyen-nguoi-dung" className="scroll-mt-28">
              <p className="card-number mb-2">MỤC 05</p>
              <h2 className="font-serif text-heading-3 font-bold text-ink mb-4">
                Quyền kiểm soát &amp; Yêu cầu xóa dữ liệu
              </h2>
              <p className="text-body text-ink-light leading-relaxed mb-4">
                Bạn có toàn quyền xem, chỉnh sửa thông tin hồ sơ cá nhân tại trang tài khoản của mình, gỡ quyền truy cập ứng dụng trên Facebook, hoặc yêu cầu <strong>xóa vĩnh viễn toàn bộ tài khoản và dữ liệu cá nhân</strong> bất cứ lúc nào.
              </p>
              <p className="text-body text-ink-light leading-relaxed mb-5">
                Để gửi yêu cầu xóa dữ liệu, vui lòng liên hệ trực tiếp qua email{' '}
                <a
                  href="mailto:hupcorner.team@gmail.com"
                  className="font-mono text-body-sm text-red underline hover:text-ink transition-colors"
                >
                  hupcorner.team@gmail.com
                </a>{' '}
                hoặc xem hướng dẫn chi tiết từng bước tại trang Hướng dẫn xóa dữ liệu người dùng.
              </p>

              <Link href="/data-deletion" className="btn-primary">
                <Trash2 size={15} /> Xem hướng dẫn xóa dữ liệu <ArrowRight size={15} />
              </Link>
            </div>

            <hr className="border-t border-ink/20" />

            {/* 07 — AI Policy Chatbot Privacy Notice (marked for site owner review before publishing) */}
            <div id="tro-ly-ai" className="scroll-mt-28">
              <div className="flex flex-wrap items-center gap-2 mb-2">
                <p className="card-number">MỤC 07</p>
                <span className="font-mono text-[10px] uppercase tracking-[0.14em] px-2 py-0.5 border border-amber-700 bg-amber-50 text-amber-900">
                  Cần chủ web rà soát trước khi công bố chính thức
                </span>
              </div>
              <h2 className="font-serif text-heading-3 font-bold text-ink mb-4">
                Dữ liệu khi sử dụng Trợ lý AI hỏi đáp quy chế
              </h2>
              <div className="space-y-3 text-body text-ink-light leading-relaxed">
                <p>
                  Khi bạn sử dụng tính năng <strong>Trợ lý AI hỏi đáp quy chế HUP Corner</strong> (tại trang{' '}
                  <Link href="/policy-assistant" className="underline hover:text-red">/policy-assistant</Link> hoặc nút nổi trên web):
                </p>
                <ul className="space-y-2 list-disc pl-5">
                  <li>
                    <strong>Gửi nội dung tới API Google (gói miễn phí):</strong> Câu hỏi của bạn được gửi tới các mô hình Google Gemini / Gemma để tạo câu trả lời có trích dẫn. Theo điều khoản gói miễn phí của Google, nội dung gửi qua API có thể được Google sử dụng để cải tiến sản phẩm và có thể có nhân sự rà soát.
                  </li>
                  <li>
                    <strong>Che thông tin cá nhân trước khi gửi:</strong> Hệ thống tự động che mã sinh viên, email, số điện thoại, CCCD/CMND và số tài khoản ngân hàng trước khi gọi API Google và trước khi ghi nhật ký; đồng thời <strong>không</strong> gửi tên, email hay mã tài khoản của bạn sang Google. Tuy nhiên, bạn không nên chủ động nhập dữ liệu cá nhân nhạy cảm vào khung chat.
                  </li>
                  <li>
                    <strong>Nhật ký &amp; thời hạn lưu trữ:</strong> Hệ thống lưu câu hỏi đã che, danh sách đoạn văn bản được trích dẫn, tên model, thời gian phản hồi, số token và kết quả kiểm chứng trong tối đa <strong>30 ngày</strong> rồi tự động xóa. Hệ thống <strong>không lưu địa chỉ IP dạng thô</strong> (chỉ dùng giá trị băm HMAC để chống lạm dụng lượt khách).
                  </li>
                  <li>
                    <strong>Quyền kiểm soát của bạn:</strong> Bạn có thể xóa toàn bộ lịch sử trò chuyện của mình bất kỳ lúc nào bằng nút xóa lịch sử trong hộp thoại chat. Tính năng chỉ dành cho người dùng từ <strong>18 tuổi trở lên</strong> và câu trả lời chỉ mang tính tham khảo.
                  </li>
                </ul>
              </div>
            </div>

            <hr className="border-t border-ink/20" />

            {/* 06 */}
            <div id="lien-he" className="scroll-mt-28">
              <p className="card-number mb-2">MỤC 06</p>
              <h2 className="font-serif text-heading-3 font-bold text-ink mb-4">
                Thông tin liên hệ &amp; Cập nhật chính sách
              </h2>
              <p className="text-body text-ink-light leading-relaxed">
                Nếu bạn có bất kỳ câu hỏi, góp ý hoặc yêu cầu nào liên quan đến Chính sách bảo mật này, vui lòng liên hệ quản trị viên <strong>HUP Corner</strong> qua email:{' '}
                <a
                  href="mailto:hupcorner.team@gmail.com"
                  className="font-mono text-body-sm text-red underline hover:text-ink transition-colors"
                >
                  hupcorner.team@gmail.com
                </a>.
              </p>
              <p className="text-body-sm text-ink-lighter mt-3">
                Chính sách này có thể được cập nhật định kỳ để phù hợp với quy định mới. Mọi thay đổi sẽ được công bố công khai ngay tại trang này kèm ngày cập nhật mới nhất ({LAST_UPDATED}).
              </p>
            </div>
          </article>

          {/* Sidebar summary card */}
          <aside className="lg:col-span-4 lg:sticky lg:top-28 space-y-6">
            <div className="border-2 border-ink bg-paper shadow-[6px_6px_0px_0px_#111] p-6 space-y-5">
              <div className="flex items-center gap-2.5 pb-4 border-b border-ink/20">
                <Shield size={18} className="text-red shrink-0" />
                <div>
                  <p className="label-red">TÓM TẮT NHANH</p>
                  <h3 className="font-serif text-heading-4 font-bold text-ink">HUP Corner</h3>
                </div>
              </div>

              <dl className="space-y-3 text-body-sm">
                <div>
                  <dt className="font-mono text-meta uppercase tracking-[0.14em] text-ink-lighter">Ứng dụng</dt>
                  <dd className="font-medium text-ink mt-0.5">HUP Corner</dd>
                </div>
                <div>
                  <dt className="font-mono text-meta uppercase tracking-[0.14em] text-ink-lighter">Website</dt>
                  <dd className="font-mono text-xs text-ink mt-0.5 break-all">https://hupcorner.vercel.app</dd>
                </div>
                <div>
                  <dt className="font-mono text-meta uppercase tracking-[0.14em] text-ink-lighter">Dữ liệu Facebook Login</dt>
                  <dd className="text-ink-light mt-0.5">Tên hiển thị, Email, Ảnh đại diện</dd>
                </div>
                <div>
                  <dt className="font-mono text-meta uppercase tracking-[0.14em] text-ink-lighter">Liên hệ &amp; Xóa dữ liệu</dt>
                  <dd className="mt-0.5">
                    <a href="mailto:hupcorner.team@gmail.com" className="font-mono text-xs text-red hover:underline">
                      hupcorner.team@gmail.com
                    </a>
                  </dd>
                </div>
                <div>
                  <dt className="font-mono text-meta uppercase tracking-[0.14em] text-ink-lighter">Cập nhật gần nhất</dt>
                  <dd className="font-mono text-xs text-ink mt-0.5">{LAST_UPDATED}</dd>
                </div>
              </dl>

              <div className="pt-4 border-t border-ink/20">
                <Link href="/data-deletion" className="btn-outline w-full text-xs py-2.5">
                  Hướng dẫn xóa dữ liệu <ArrowRight size={14} />
                </Link>
              </div>
            </div>

            <div className="border border-ink/25 bg-paper-light p-5">
              <p className="font-mono text-meta uppercase tracking-[0.14em] text-ink-lighter mb-3">
                Mục lục
              </p>
              <nav className="space-y-2 text-body-sm">
                <a href="#gioi-thieu" className="block text-ink-light hover:text-red transition-colors">01. Giới thiệu về HUP Corner</a>
                <a href="#du-lieu-thu-thap" className="block text-ink-light hover:text-red transition-colors">02. Dữ liệu thu thập qua Facebook</a>
                <a href="#muc-dich-su-dung" className="block text-ink-light hover:text-red transition-colors">03. Mục đích sử dụng dữ liệu</a>
                <a href="#cam-ket-chia-se" className="block text-ink-light hover:text-red transition-colors">04. Cam kết không chia sẻ bên thứ ba</a>
                <a href="#quyen-nguoi-dung" className="block text-ink-light hover:text-red transition-colors">05. Quyền kiểm soát &amp; Xóa dữ liệu</a>
                <a href="#tro-ly-ai" className="block text-ink-light hover:text-red transition-colors">07. Trợ lý AI hỏi đáp quy chế</a>
                <a href="#lien-he" className="block text-ink-light hover:text-red transition-colors">06. Liên hệ &amp; Cập nhật</a>
              </nav>
            </div>
          </aside>
        </div>
      </section>
    </div>
  );
}
