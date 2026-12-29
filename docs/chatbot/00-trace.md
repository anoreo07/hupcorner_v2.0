# 00 — Trace Codebase cho Chatbot RAG Quy chế HUP Corner

Ngày trace: 2026-12-29  
Repo: `/home/haiannguyen/Desktop/hupcorner_v2.0`

---

## 1. Framework, phiên bản, tổ chức API & hạ tầng deploy

- **Framework & Runtime:** Next.js `15.5.19` (App Router), React `18.3.1`, TypeScript `5.7.2`, Tailwind CSS `3.4.17` ([package.json](../../package.json)).
- **Tổ chức API:** Route Handlers đặt tại `src/app/api/**/route.ts`. Middleware tại [src/middleware.ts](../../src/middleware.ts) bảo vệ toàn bộ `/admin/:path*` và `/api/admin/:path*` bằng `getAuthToken(request)` + `isAdminRole(token.role)`.
- **Deploy & Timeout:** Triển khai dạng **Vercel Serverless** (`.vercel/`, Node.js runtime).
  - Trên Vercel Hobby mặc định timeout `10s`; gói Pro hỗ trợ `export const maxDuration = 60` (tối đa theo gói).
  - Do là serverless nhiều instance và có cold-start, **mọi trạng thái chia sẻ (hạn mức model, lượt hỏi người dùng, circuit breaker, cache, log)** phải lưu trong PostgreSQL (Supabase), **không** lưu trong RAM tiến trình.
  - Tổng thời gian xử lý chuỗi gọi model cho 1 câu hỏi đặt trần **≤ 25 giây** (và từng route chatbot khai báo `export const maxDuration = 30`).

---

## 2. Cơ sở dữ liệu, ORM, Migration, Vector & Full-Text Search

- **Cơ sở dữ liệu:** Supabase PostgreSQL, truy cập qua `@supabase/supabase-js` `2.95.3` (không dùng Prisma/Drizzle).
  - Client phía server (bypass RLS): `getSupabaseAdmin()` trong [src/lib/supabaseAdmin.ts](../../src/lib/supabaseAdmin.ts) dùng `SUPABASE_SERVICE_ROLE_KEY`.
  - Client phía browser / public read: `supabase` trong [src/lib/supabase.ts](../../src/lib/supabase.ts) dùng `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
- **Migration:** Thư mục `supabase/migrations/` gồm các file SQL tăng dần theo timestamp (`YYYYMMDDNNNNNN_name.sql`). Chủ web tự review và chạy trong Supabase SQL Editor (không tự chạy lên production từ máy dev).
- **Vector & Full-Text Search:**
  - Kho quy chế HUP chỉ khoảng ~300–600 đoạn (`chunks`).
  - PostgreSQL hỗ trợ lưu cột `embedding double precision[]` (768 chiều) trực tiếp trong bảng `chatbot_chunks` mà **không** phụ thuộc bắt buộc vào extension `pgvector` (tránh lỗi deploy nếu project chưa bật `vector`), đồng thời tính cosine similarity trong bộ nhớ cho ~500 đoạn chỉ tốn `< 2 ms`.
  - Tìm kiếm từ khóa có dấu và không dấu lưu kèm cột `content_unaccent text` được chuẩn hóa sẵn khi nạp dữ liệu (và hỗ trợ `tsvector` + chấm điểm BM25/keyword + từ điển đồng nghĩa HUP ở tầng tìm kiếm), trộn kết quả với vector bằng **Reciprocal Rank Fusion (RRF)**.

---

## 3. Đăng nhập & phân quyền phía server

- **Thư viện:** `next-auth` `4.24.11` với chiến lược `session.strategy = 'jwt'` (`maxAge: 24h`), cấu hình tại `authOptions` trong [src/app/api/auth/[...nextauth]/auth-options.ts](../../src/app/api/auth/%5B...nextauth%5D/auth-options.ts).
- **Bảng người dùng:** `public.users` ([supabase/migrations/20260701000001_users_and_auth.sql](../../supabase/migrations/20260701000001_users_and_auth.sql)):
  - Cột chính: `id (uuid)`, `email`, `password_hash`, `name`, `username`, `role (user_role)`, `status (user_status)`, `locked_until`, `deleted_at`.
  - Enum `user_role`: `'USER'`, `'PHARMACY_STUDENT'`, `'ADMIN'`.
  - Enum `user_status`: `'ACTIVE'`, `'LOCKED'`, `'DELETED'`.
  - Admin đăng nhập qua provider `admin-credentials` (đọc `ADMIN_USERNAME`/`ADMIN_PASSWORD`) có `id = '1'` (không phải UUID) và `role = 'ADMIN'`.
- **Cách lấy user ở server:**
  - `getAuthToken(req)` trong [src/lib/auth-token.ts](../../src/lib/auth-token.ts) (tự xử lý cả cookie `__Secure-next-auth.session-token` lẫn `next-auth.session-token`).
  - `getServerSession(authOptions)` trong các route cần session object.
  - Hàm kiểm tra vai trò sẵn có: `isAdminRole(role)`, `isPharmacyOrAdmin(role)`, `isValidUuid(value)` trong [src/lib/auth-helpers.ts](../../src/lib/auth-helpers.ts).

---

## 4. Luồng chứng minh Sinh viên Dược do Admin duyệt

- **Bảng & cột liên quan** ([20260701000001_users_and_auth.sql](../../supabase/migrations/20260701000001_users_and_auth.sql)):
  - `public.student_verifications`: `id (uuid)`, `user_id (uuid -> users.id ON DELETE CASCADE)`, `full_name`, `student_id`, `id_card_image`, `status (verification_status: 'PENDING' | 'APPROVED' | 'REJECTED')`, `reviewed_by (uuid -> users.id)`, `reviewed_at (timestamptz)`, `created_at (timestamptz)`.
  - `public.users`: `role ('USER' | 'PHARMACY_STUDENT' | 'ADMIN')`, `status ('ACTIVE' | 'LOCKED' | 'DELETED')`.
  - **Hết hạn:** Hiện bảng không có cột hết hạn (`expires_at`).
- **Đường đi từ lúc nộp đến lúc duyệt:**
  1. **Nộp hồ sơ lúc đăng ký:** `POST /api/auth/register` ([src/app/api/auth/register/route.ts](../../src/app/api/auth/register/route.ts)) tạo user với `role = 'USER'`, tải ảnh thẻ sinh viên lên Telegram file channel, chèn 1 bản ghi `status = 'PENDING'` vào `student_verifications`.
  2. **Nộp hồ sơ sau khi đã có tài khoản:** `POST /api/auth/student-verification` ([src/app/api/auth/student-verification/route.ts](../../src/app/api/auth/student-verification/route.ts)) kiểm tra chưa có bản ghi `PENDING`/`APPROVED`, chèn bản ghi `PENDING`.
  3. **Admin xem danh sách:** Trang `/admin/verifications` ([src/app/(hydrogen)/admin/verifications/page.tsx](../../src/app/(hydrogen)/admin/verifications/page.tsx)) gọi `GET /api/admin/verifications` ([src/app/api/admin/verifications/route.ts](../../src/app/api/admin/verifications/route.ts)) và xem ảnh thẻ qua `/api/admin/verifications/card`.
  4. **Admin duyệt / từ chối:** `PUT /api/admin/verifications/[id]` ([src/app/api/admin/verifications/[id]/route.ts](../../src/app/api/admin/verifications/%5Bid%5D/route.ts)):
     - Cập nhật `student_verifications.status = 'APPROVED' | 'REJECTED'`, `reviewed_by`, `reviewed_at`.
     - Nếu `APPROVED`: cập nhật `users.role = 'PHARMACY_STUDENT'` (trừ khi user là `ADMIN`), gửi thông báo `VERIFICATION_APPROVED`.
     - Nếu `REJECTED`: giữ `users.role = 'USER'`, gửi thông báo `VERIFICATION_REJECTED`.
  5. **Thu hồi quyền:** Chưa có nút thu hồi riêng trên UI; khi admin hạ `users.role` về `'USER'` hoặc đổi `student_verifications.status` khỏi `'APPROVED'`, token JWT cũ có thể còn hạn tới 24h nếu chỉ đọc JWT.
- **Hàm duy nhất phía server xác định sinh viên Dược đã duyệt:**
  - Chưa có hàm riêng truy vấn DB trực tiếp (trước đây chỉ dùng `isPharmacyOrAdmin(token.role)` đọc từ JWT).
  - Đã tạo hàm chuẩn duy nhất: **`isVerifiedPharmacyStudent(userId: string)`** (và `resolveChatbotActor(req)`) tại [src/lib/chatbot/auth.ts](../../src/lib/chatbot/auth.ts):
    - Truy vấn trực tiếp `public.users` (`role`, `status`) và `public.student_verifications` (`status`, sắp xếp mới nhất theo `reviewed_at DESC, created_at DESC`) ở **mỗi lần gọi**, không tin client và không dựa vào JWT cũ.
    - Trả về `true` chỉ khi `users.status === 'ACTIVE'` VÀ:
      - `users.role === 'PHARMACY_STUDENT'` và nếu user có bản ghi trong `student_verifications` thì bản ghi mới nhất phải có `status === 'APPROVED'` (trường hợp bị thu hồi `users.role` về `'USER'` hoặc đổi bản ghi mới nhất thành `'REJECTED'`/`'PENDING'` đều lập tức mất quyền `10 lượt` về `5 lượt`).
      - (Riêng `ADMIN` cũng được hưởng hạn mức cao nhất của sinh viên Dược/quản trị khi dùng chat công khai, và có khung hỏi thử riêng trong `/admin/chatbot`).

---

## 5. Rate limit, Cache, Log, Job nền & Trang Admin hiện có

- **Rate limit hiện có:** `checkRateLimit()` trong [src/utils/rate-limiter.ts](../../src/utils/rate-limiter.ts) lưu bằng `Map` trong RAM → **không dùng cho chatbot**; chatbot dùng bảng và hàm RPC nguyên tử trong PostgreSQL.
- **Cache & Log:** Chưa có Redis/Upstash hay dịch vụ log ngoài; dùng bảng PostgreSQL `chatbot_cache` và `chatbot_logs` (tự dọn sau 30 ngày).
- **Job nền:** Không có worker chạy nền; kiểm tra trang chỉ mục hàng tuần triển khai qua endpoint `/api/admin/chatbot/check-updates` (hỗ trợ cả Vercel Cron kèm `CRON_SECRET` lẫn nút bấm thủ công của admin).
- **Trang Admin hiện có:** Dùng chung component `AdminShell` trong [src/components/admin/admin-shell.tsx](../../src/components/admin/admin-shell.tsx) với các mục `/admin`, `/admin/dashboard`, `/admin/verifications`, `/admin/subjects/upload`, `/admin/exam-prep/upload`, `/admin/notifications`, `/admin/events`. Sẽ thêm mục `/admin/chatbot` vào `NAV_GROUPS`.

---

## 6. Component dùng chung, Style & Z-Index hệ thống sự kiện

- **Hệ thống giao diện (Editorial Paper):**
  - Màu nền: `bg-paper` (`#F6F5F1`), `bg-paper-light`, viền `border-ink` (`#111`), bóng cứng `shadow-[5px_5px_0px_0px_#111]`, nhấn đỏ `text-red` / `bg-red` (`#D43B2C`).
  - Kiểu chữ: `font-serif` (tiêu đề), `font-sans` (nội dung), `font-mono` (nhãn/metadata).
  - Nút chuẩn trong `globals.css`: `.btn-primary`, `.btn-outline`, `.btn-secondary`, `.input-field`, `.label-red`.
  - Trang chat xem trước sẵn có tại [src/app/(main)/policy-assistant/page.tsx](../../src/app/(main)/policy-assistant/page.tsx) và đã có mục `"Hỏi đáp quy chế"` trên [Sidebar](../../src/components/layout/sidebar.tsx).
- **Bản đồ Z-Index hiện tại:**
  - `z-0`: `SeasonalCanvas` (hạt rơi), `SeasonalHeroFireworks`
  - `z-10`: `MainLayout` (`main`, `footer`), `SeasonalTopbarStage`, `SeasonalClockDecor`
  - `z-20`: `SeasonalHeaderGarland`, `SeasonalMobileClockMascot`, cụm nút trái/phải của `Header`
  - `z-30`: `SeasonalOverlay`, nền mờ mobile `Sidebar`
  - `z-40`: `Sidebar` drawer
  - `z-50`: `Header` sticky, dropdown thông báo/profile, `SeasonalLuckyEnvelope` modal
  - `z-[100]`: `AvatarPreviewModal`
  - `z-[9999]`: `WelcomeModal`, `UploadGuideModal`
- **Vị trí an toàn cho Chatbot nổi:**
  - Nút nổi đặt góc dưới bên phải (`fixed bottom-5 right-5 z-[45]`): cao hơn `SeasonalOverlay` (`z-30`) và `Sidebar` (`z-40`), thấp hơn dropdown của `Header` (`z-50`) và các modal quan trọng (`z-[100]`, `z-[9999]`), không che Upload/Đăng nhập/nhân vật sự kiện trên topbar.
  - Trên mobile (`< 640px`), khi mở chat nổi sẽ mở toàn màn hình (`fixed inset-0 z-[60] h-[100dvh]`), dùng `100dvh` để bàn phím ảo không che ô nhập.

---

## 7. Xác nhận API Google Gemini / Gemma (kiểm tra tài liệu ngày 29/12/2026)

- Endpoint REST chính thức (`v1beta`):
  - Sinh câu trả lời: `POST https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent` với header `x-goog-api-key: $GEMINI_API_KEY`.
  - Structured output JSON: khai báo trong `generationConfig` gồm `responseMimeType: "application/json"` và `responseSchema` (OpenAPI 3.0 types).
  - Thinking config: `generationConfig.thinkingConfig = { thinkingLevel: "LOW", includeThoughts: false }` cho Gemini 3.x Flash Lite (giảm độ trễ và token suy nghĩ không cần thiết).
  - Embedding: `POST https://generativelanguage.googleapis.com/v1beta/models/gemini-embedding-2:embedContent` với `outputDimensionality: 768` (không dùng tham số `task_type`, đưa tiền tố trực tiếp vào nội dung theo mục 4).
  - **Ghi chú gọi thử trực tiếp:** Người dùng thông báo sẽ bổ sung `GEMINI_API_KEY` sau nên chưa gọi live API trong bước trace; mã nguồn cung cấp sẵn script `scripts/chatbot/verify-models.mjs` để chạy kiểm tra từng model (1 request/model) ngay khi có key.
