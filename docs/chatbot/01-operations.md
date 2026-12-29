# 01 — Tài liệu Vận hành Chatbot RAG Quy chế HUP Corner

## 1. Biến môi trường cần cấu hình (trên Vercel / `.env`)

| Biến | Bắt buộc | Mô tả |
|---|---|---|
| `GEMINI_API_KEY` | Bắt buộc | API key Google AI Studio **thuộc project Google riêng cho chatbot** (gói miễn phí, chỉ đọc phía server — không dùng prefix `NEXT_PUBLIC_`). |
| `CHATBOT_SIGNING_SECRET` | Khuyến nghị | Chuỗi ngẫu nhiên >= 32 ký tự để ký cookie khách `hup_chat_guest` và băm HMAC địa chỉ IP (mặc định fallback sang `NEXTAUTH_SECRET`). |
| `CRON_SECRET` | Tùy chọn | Token bảo vệ endpoint kiểm tra văn bản mới hàng tuần `GET /api/admin/chatbot/check-updates` (header `Authorization: Bearer <CRON_SECRET>`). |
| `CHATBOT_DEV_ENABLED` | Chỉ dev | Đặt `true` ở môi trường dev nếu muốn bật giao diện chat khi chưa chạy migration DB. **Không đặt trên production.** |

---

## 2. Quy trình kích hoạt lần đầu (theo đúng thứ tự an toàn)

1. **Chạy Migration DB:**
   - Mở **Supabase Dashboard → SQL Editor**, chạy file `supabase/migrations/20261229000001_rag_chatbot.sql`.
   - Mặc định cờ `chatbot_config.enabled = false` (tắt trên production).
2. **Xác nhận 4 model & embedding hoạt động với `GEMINI_API_KEY`:**
   ```bash
   GEMINI_API_KEY=... node scripts/chatbot/verify-models.mjs
   ```
3. **Chạy OCR 2 lượt cho 4 PDF scan** (`qd-728`, `qd-1512` trang 2–27, `qd-976` trang 1–10, `qd-811` trang 1–3):
   ```bash
   GEMINI_API_KEY=... node scripts/chatbot/ocr-scans.mjs
   ```
   - Mọi đoạn OCR được lưu ở trạng thái `draft` cùng danh sách khác biệt `ocr_diffs` (con số, ngày, phủ định `"không"`, số Điều/khoản).
4. **Đồng bộ kho văn bản & tạo embedding `gemini-embedding-2` (768 chiều) lên Supabase:**
   ```bash
   NEXT_PUBLIC_SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... GEMINI_API_KEY=... \
     node scripts/chatbot/sync-corpus-to-db.mjs
   ```
5. **Admin kiểm duyệt OCR song song ảnh gốc:**
   - Truy cập `/admin/chatbot` → tab **Văn bản & Duyệt OCR** → lọc `draft`.
   - Đối chiếu ảnh trang gốc bên trái với văn bản bên phải, chú ý các dòng được gắn cảnh báo khác biệt giữa lượt 1 & lượt 2, sửa nếu cần rồi bấm **Lưu & Duyệt (Approved)**.
6. **Chạy bộ kiểm thử đánh giá từng model:**
   ```bash
   node scripts/chatbot/eval-retrieval.mjs
   GEMINI_API_KEY=... node scripts/chatbot/eval-answers.mjs
   ```
   - Chỉ bật production khi đạt 100% số liệu câu 1–33, 100% câu N1–N11, 0 lần dẫn đoạn `superseded`, 100% trích dẫn khớp nguyên văn, recall top-6 ≥ 95%.
   - Rà soát **Mục 07** trong trang `/privacy` trước khi công bố chính thức.
7. **Bật Chatbot trên production:**
   - Vào `/admin/chatbot` → xuất bản phiên bản corpus mới → bấm **Bật Chatbot**.

---

## 3. Vận hành định kỳ & xử lý sự cố

- **Tắt khẩn cấp (Kill Switch):** Vào `/admin/chatbot` bấm **Tắt Chatbot ngay** (có hiệu lực tức thì trên toàn bộ API `/api/chatbot/ask`).
- **Kiểm tra văn bản mới hàng tuần (Thông tư 56/2026/TT-BGDĐT có thể khiến trường sớm thay QĐ 537):**
  - Bấm **Quét văn bản mới HUP** trong `/admin/chatbot` hoặc cấu hình Vercel Cron gọi `GET /api/admin/chatbot/check-updates` mỗi tuần 1 lần.
  - Hệ thống chỉ báo tiêu đề mới cho Admin, **không tự nạp**.
- **Khi có quyết định mới thay thế văn bản cũ:**
  - Vào `/admin/chatbot` → **Thêm văn bản mới**, điền `supersedes_doc_id` (VD: `qd-537`) để tự động chuyển văn bản & các đoạn cũ sang `superseded` mà không cần sửa code.
- **Dọn nhật ký 30 ngày & cache hết hạn:**
  - Chạy định kỳ `SELECT public.chatbot_cleanup_expired();` trong Supabase (hoặc pg_cron).
