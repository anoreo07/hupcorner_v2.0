-- ============================================================================
-- HUP Corner — Seasonal Events & Decorations Configuration
-- Additive migration ONLY (does not modify or delete any existing tables/columns)
-- RLS enabled on both tables; NO policies for anon/authenticated; access restricted to service_role.
-- ============================================================================

-- 1. Global seasonal settings (singleton row id = 1)
CREATE TABLE IF NOT EXISTS public.seasonal_settings (
  id INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  global_mode TEXT NOT NULL DEFAULT 'AUTO' CHECK (global_mode IN ('AUTO', 'MANUAL', 'OFF')),
  manual_event_key TEXT NULL,
  updated_by TEXT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Individual seasonal event definitions & overrides
CREATE TABLE IF NOT EXISTS public.seasonal_events (
  event_key TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  enabled BOOLEAN NOT NULL DEFAULT TRUE,
  calendar_type TEXT NOT NULL DEFAULT 'SOLAR' CHECK (calendar_type IN ('SOLAR', 'LUNAR')),
  start_day INTEGER NOT NULL CHECK (start_day BETWEEN 1 AND 31),
  start_month INTEGER NOT NULL CHECK (start_month BETWEEN 1 AND 12),
  start_year INTEGER NULL,
  end_day INTEGER NOT NULL CHECK (end_day BETWEEN 1 AND 31),
  end_month INTEGER NOT NULL CHECK (end_month BETWEEN 1 AND 12),
  end_year INTEGER NULL,
  repeat_yearly BOOLEAN NOT NULL DEFAULT TRUE,
  priority INTEGER NOT NULL DEFAULT 50,
  ticker_messages JSONB NOT NULL DEFAULT '[]'::jsonb,
  greeting TEXT NOT NULL DEFAULT '',
  accent_color TEXT NOT NULL DEFAULT '#D43B2C',
  decor_config JSONB NOT NULL DEFAULT '{}'::jsonb,
  lunar_override_start DATE NULL,
  lunar_override_end DATE NULL,
  updated_by TEXT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_seasonal_events_enabled_priority
  ON public.seasonal_events (enabled, priority DESC);

-- 3. Strict Row Level Security: block anon & authenticated, grant only to service_role
ALTER TABLE public.seasonal_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.seasonal_events ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.seasonal_settings FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.seasonal_events FROM PUBLIC, anon, authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.seasonal_settings TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.seasonal_events TO service_role;

-- 4. Seed singleton global settings (safe idempotent insert)
INSERT INTO public.seasonal_settings (id, global_mode, manual_event_key)
VALUES (1, 'AUTO', NULL)
ON CONFLICT (id) DO NOTHING;

-- 5. Seed default 8 seasonal events (safe idempotent insert)
INSERT INTO public.seasonal_events (
  event_key, name, enabled, calendar_type,
  start_day, start_month, start_year, end_day, end_month, end_year,
  repeat_yearly, priority, ticker_messages, greeting, accent_color, decor_config
) VALUES
(
  'christmas',
  'Giáng Sinh',
  TRUE,
  'SOLAR',
  1, 12, NULL, 27, 12, NULL,
  TRUE,
  90,
  '["GIÁNG SINH AN LÀNH CÙNG CỘNG ĐỒNG SINH VIÊN HUP","CHÚC BẠN ÔN THI THẬT TỐT VÀ ĐẠT ĐIỂM CAO","KHO TÀNG TRI THỨC HỌC THUẬT DÀNH CHO SINH VIÊN HUP","MERRY CHRISTMAS • ẤM ÁP MÙA LỄ HỘI DƯỢC KHOA"]'::jsonb,
  'Giáng Sinh an lành! Chúc bạn ôn thi thật tốt và có một mùa lễ hội ấm áp.',
  '#B83020',
  '{"logoAccessory":true,"particles":true,"particleDensity":50,"particleSpeed":1,"particleSize":1,"headerGarland":true,"tickerSnow":false,"tickerOverride":true,"footerDecor":true,"clockDecor":true,"screenFrost":false,"luckyEnvelope":false,"confettiOnceDaily":false,"countdownToNewYear":false}'::jsonb
),
(
  'new_year',
  'Tết Dương lịch',
  TRUE,
  'SOLAR',
  28, 12, NULL, 3, 1, NULL,
  TRUE,
  92,
  '["CHÚC MỪNG NĂM MỚI {năm} • HUP CORNER","CHÚC SINH VIÊN HUP NĂM {năm} HỌC TẬP THĂNG HOA VÀ BỨT PHÁ","KHO TÀNG TRI THỨC HỌC THUẬT DÀNH CHO SINH VIÊN HUP","HAPPY NEW YEAR {năm} • ĐÓNG GÓP VÀ CHIA SẺ TRI THỨC"]'::jsonb,
  'Chúc mừng năm mới {năm}! Chúc bạn một năm tràn đầy năng lượng và thành công rực rỡ.',
  '#C88A1E',
  '{"logoAccessory":true,"particles":true,"particleDensity":45,"particleSpeed":1,"particleSize":1,"headerGarland":true,"tickerSnow":false,"tickerOverride":true,"footerDecor":true,"clockDecor":true,"screenFrost":false,"luckyEnvelope":false,"confettiOnceDaily":true,"countdownToNewYear":true}'::jsonb
),
(
  'lunar_new_year',
  'Tết Nguyên Đán',
  TRUE,
  'LUNAR',
  23, 12, NULL, 7, 1, NULL,
  TRUE,
  95,
  '["CHÚC MỪNG NĂM MỚI {can_chi} {năm} • AN KHANG THỊNH VƯỢNG","XUÂN {can_chi} • CHÚC SINH VIÊN HUP HỌC GIỎI, QUA MÔN RỰC RỠ","MỞ BAO LÌ XÌ NHẬN LỜI CHÚC HỌC TẬP ĐẦU XUÂN TẠI HUP CORNER","KHO TÀNG TRI THỨC HỌC THUẬT DÀNH CHO SINH VIÊN HUP"]'::jsonb,
  'Chúc mừng năm mới {can_chi}! Chúc bạn vạn sự như ý, học hành tấn tới.',
  '#C62828',
  '{"logoAccessory":true,"particles":true,"particleDensity":40,"particleSpeed":0.9,"particleSize":1,"headerGarland":true,"tickerSnow":false,"tickerOverride":true,"footerDecor":true,"clockDecor":true,"screenFrost":false,"luckyEnvelope":true,"confettiOnceDaily":false,"countdownToNewYear":false}'::jsonb
),
(
  'reunification',
  '30/4 – Giải phóng miền Nam, thống nhất đất nước',
  TRUE,
  'SOLAR',
  25, 4, NULL, 2, 5, NULL,
  TRUE,
  95,
  '["KỶ NIỆM {nam_giai_phong} NĂM NGÀY GIẢI PHÓNG MIỀN NAM, THỐNG NHẤT ĐẤT NƯỚC (30/4/1975 – 30/4/{năm})","TỰ HÀO TRUYỀN THỐNG DÂN TỘC • SINH VIÊN ĐẠI HỌC DƯỢC HÀ NỘI","KHO TÀNG TRI THỨC HỌC THUẬT DÀNH CHO SINH VIÊN HUP","CHÀO MỪNG NGÀY 30/4 VÀ QUỐC TẾ LAO ĐỘNG 1/5"]'::jsonb,
  'Kỷ niệm {nam_giai_phong} năm Ngày Giải phóng miền Nam, thống nhất đất nước (30/4/1975 – 30/4/{năm}).',
  '#C81E1E',
  '{"logoAccessory":true,"particles":true,"particleDensity":24,"particleSpeed":0.8,"particleSize":1,"headerGarland":true,"tickerSnow":false,"tickerOverride":true,"footerDecor":true,"clockDecor":true,"screenFrost":false,"luckyEnvelope":false,"confettiOnceDaily":false,"countdownToNewYear":false}'::jsonb
),
(
  'national_day',
  '2/9 – Quốc khánh nước CHXHCN Việt Nam',
  TRUE,
  'SOLAR',
  28, 8, NULL, 4, 9, NULL,
  TRUE,
  100,
  '["CHÀO MỪNG QUỐC KHÁNH 2/9 • KỶ NIỆM {nam_quoc_khanh} NĂM (2/9/1945 – 2/9/{năm})","TỰ HÀO VIỆT NAM • TUỔI TRẺ TRƯỜNG ĐẠI HỌC DƯỢC HÀ NỘI","KHO TÀNG TRI THỨC HỌC THUẬT DÀNH CHO SINH VIÊN HUP","ĐỘC LẬP – TỰ DO – HẠNH PHÚC"]'::jsonb,
  'Chào mừng Quốc khánh 2/9 — Kỷ niệm {nam_quoc_khanh} năm ngày lập nước (1945 – {năm}).',
  '#DA251D',
  '{"logoAccessory":true,"particles":true,"particleDensity":35,"particleSpeed":0.9,"particleSize":1,"headerGarland":true,"tickerSnow":false,"tickerOverride":true,"footerDecor":true,"clockDecor":true,"screenFrost":false,"luckyEnvelope":false,"confettiOnceDaily":false,"countdownToNewYear":false}'::jsonb
),
(
  'mid_autumn',
  'Tết Trung Thu',
  TRUE,
  'LUNAR',
  1, 8, NULL, 16, 8, NULL,
  TRUE,
  85,
  '["TẾT TRUNG THU ĐOÀN VIÊN • TRĂNG RẰM THÁNG TÁM HUP CORNER","CHÚC SINH VIÊN HUP MÙA TRUNG THU ẤM ÁP VÀ TRỌN VẸN","KHO TÀNG TRI THỨC HỌC THUẬT DÀNH CHO SINH VIÊN HUP","ĐÈN ÔNG SAO SÁNG LỐI TRI THỨC DƯỢC KHOA"]'::jsonb,
  'Chúc bạn một mùa Tết Trung Thu ấm áp, đoàn viên và nhiều niềm vui dưới ánh trăng rằm.',
  '#C26D1F',
  '{"logoAccessory":true,"particles":true,"particleDensity":26,"particleSpeed":0.7,"particleSize":1,"headerGarland":true,"tickerSnow":false,"tickerOverride":true,"footerDecor":true,"clockDecor":true,"screenFrost":false,"luckyEnvelope":false,"confettiOnceDaily":false,"countdownToNewYear":false}'::jsonb
),
(
  'summer',
  'Mùa Hè',
  TRUE,
  'SOLAR',
  1, 6, NULL, 15, 8, NULL,
  TRUE,
  20,
  '["CHÀO HÈ RỰC RỠ • CHÚC BẠN KỲ NGHỈ HÈ VUI KHỎE VÀ BỔ ÍCH","MÙA PHƯỢNG NỞ • ÔN TẬP NHẸ NHÀNG CÙNG HUP CORNER","KHO TÀNG TRI THỨC HỌC THUẬT DÀNH CHO SINH VIÊN HUP","ĐÓNG GÓP VÀ CHIA SẺ TÀI LIỆU HỌC TẬP CÙNG CỘNG ĐỒNG"]'::jsonb,
  'Chúc bạn một kỳ nghỉ hè thật rực rỡ, nhiều trải nghiệm thú vị và năng lượng tích cực!',
  '#D9531E',
  '{"logoAccessory":true,"particles":true,"particleDensity":28,"particleSpeed":0.85,"particleSize":1,"headerGarland":false,"tickerSnow":false,"tickerOverride":true,"footerDecor":true,"clockDecor":true,"screenFrost":false,"luckyEnvelope":false,"confettiOnceDaily":false,"countdownToNewYear":false}'::jsonb
),
(
  'winter',
  'Mùa Đông Hà Nội',
  TRUE,
  'SOLAR',
  1, 12, NULL, 28, 2, NULL,
  TRUE,
  10,
  '["ĐÔNG HÀ NỘI SE LẠNH • GIỮ ẤM VÀ HỌC TẬP THẬT TỐT NHÉ SINH VIÊN HUP","MỘT TÁCH TRÀ NÓNG VÀ KHO TÀI LIỆU HUP CORNER CHO MÙA ÔN THI","KHO TÀNG TRI THỨC HỌC THUẬT DÀNH CHO SINH VIÊN HUP","ĐÓNG GÓP VÀ CHIA SẺ TRI THỨC DƯỢC KHOA"]'::jsonb,
  'Hà Nội vào đông rồi — nhớ giữ ấm, uống trà nóng và học tập thật hiệu quả nhé!',
  '#4A5D73',
  '{"logoAccessory":true,"particles":true,"particleDensity":24,"particleSpeed":0.8,"particleSize":1,"headerGarland":false,"tickerSnow":false,"tickerOverride":true,"footerDecor":true,"clockDecor":true,"screenFrost":true,"luckyEnvelope":false,"confettiOnceDaily":false,"countdownToNewYear":false}'::jsonb
)
ON CONFLICT (event_key) DO NOTHING;
