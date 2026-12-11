-- =============================================================================
-- NORTH STAR (NS CHECK) — TẠO CƠ SỞ DỮ LIỆU WEB ĐỘNG TRÊN SUPABASE (1 LẦN DUY NHẤT)
-- Hướng dẫn: Copy toàn bộ nội dung tệp này -> dán vào Supabase SQL Editor -> bấm Run
-- =============================================================================

-- 1. Bảng danh sách email Quản trị viên (Admin)
-- Chỉ những email nằm trong bảng này mới thấy nút "Quản trị" trên web để xem thống kê & cập nhật dữ liệu thuốc
CREATE TABLE IF NOT EXISTS public.admin_users (
  email TEXT PRIMARY KEY,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Thêm sẵn email quản trị của nhóm North Star (có thể thêm/sửa trực tiếp trong Table Editor sau này)
INSERT INTO public.admin_users (email) VALUES
  ('lbtkimngan@gmail.com'),
  ('northstar15122026@gmail.com')
ON CONFLICT (email) DO NOTHING;

-- 2. Bảng lưu bộ dữ liệu thuốc - dược liệu trực tuyến (Cập nhật tức thì, không cần deploy lại Netlify)
CREATE TABLE IF NOT EXISTS public.hdi_datasets (
  id TEXT PRIMARY KEY,
  version_label TEXT,
  payload JSONB NOT NULL,
  updated_by TEXT,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 3. Bảng lưu Tủ thuốc nền đồng bộ theo tài khoản người bệnh
CREATE TABLE IF NOT EXISTS public.user_cabinets (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  drugs JSONB DEFAULT '[]'::jsonb,
  conditions JSONB DEFAULT '[]'::jsonb,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 4. Bảng lưu Phiếu báo lỗi & góp ý từ mọi người dùng
CREATE TABLE IF NOT EXISTS public.error_reports (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  ticket_id TEXT,
  report_type TEXT,
  pair_name TEXT,
  description TEXT NOT NULL,
  reporter_email TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 5. Bảng lưu Thống kê lượt tra cứu ẩn danh (phục vụ nghiên cứu & nâng cấp dữ liệu)
CREATE TABLE IF NOT EXISTS public.search_logs (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  space TEXT,
  view_mode TEXT,
  drugs JSONB DEFAULT '[]'::jsonb,
  botanicals JSONB DEFAULT '[]'::jsonb,
  conditions JSONB DEFAULT '[]'::jsonb,
  red_count INT DEFAULT 0,
  yellow_count INT DEFAULT 0,
  green_count INT DEFAULT 0,
  dark_gray_count INT DEFAULT 0,
  light_gray_count INT DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- =============================================================================
-- BẬT BẢO MẬT PHÂN QUYỀN (ROW LEVEL SECURITY - RLS)
-- Đảm bảo người lạ KHÔNG THỂ sửa/xóa dữ liệu y khoa hoặc xem trộm tủ thuốc người khác
-- =============================================================================

ALTER TABLE public.admin_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hdi_datasets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_cabinets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.error_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.search_logs ENABLE ROW LEVEL SECURITY;

-- Hàm kiểm tra nhanh tài khoản đang đăng nhập có phải Admin không
CREATE OR REPLACE FUNCTION public.is_northstar_admin()
RETURNS BOOLEAN
LANGUAGE SQL
SECURITY DEFINER
STABLE
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.admin_users
    WHERE lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  );
$$;

-- Quyền bảng admin_users: tài khoản đăng nhập chỉ kiểm tra được đúng email của chính mình
DROP POLICY IF EXISTS "Check own admin status" ON public.admin_users;
CREATE POLICY "Check own admin status" ON public.admin_users
  FOR SELECT TO authenticated
  USING (lower(email) = lower(coalesce(auth.jwt() ->> 'email', '')));

-- Quyền bảng hdi_datasets: ai cũng đọc được dữ liệu thuốc; chỉ Admin được cập nhật
DROP POLICY IF EXISTS "Public read datasets" ON public.hdi_datasets;
CREATE POLICY "Public read datasets" ON public.hdi_datasets
  FOR SELECT TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "Admin write datasets" ON public.hdi_datasets;
CREATE POLICY "Admin write datasets" ON public.hdi_datasets
  FOR ALL TO authenticated
  USING (public.is_northstar_admin())
  WITH CHECK (public.is_northstar_admin());

-- Quyền bảng user_cabinets: người dùng chỉ đọc/ghi đúng tủ thuốc của chính họ
DROP POLICY IF EXISTS "Users manage own cabinet" ON public.user_cabinets;
CREATE POLICY "Users manage own cabinet" ON public.user_cabinets
  FOR ALL TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- Quyền bảng error_reports: ai cũng gửi được phiếu báo lỗi; chỉ Admin được xem danh sách
DROP POLICY IF EXISTS "Anyone insert error report" ON public.error_reports;
CREATE POLICY "Anyone insert error report" ON public.error_reports
  FOR INSERT TO anon, authenticated
  WITH CHECK (true);

DROP POLICY IF EXISTS "Admin read error reports" ON public.error_reports;
CREATE POLICY "Admin read error reports" ON public.error_reports
  FOR SELECT TO authenticated
  USING (public.is_northstar_admin());

-- Quyền bảng search_logs: ai cũng ghi log ẩn danh khi tra cứu; chỉ Admin được xem thống kê
DROP POLICY IF EXISTS "Anyone insert search log" ON public.search_logs;
CREATE POLICY "Anyone insert search log" ON public.search_logs
  FOR INSERT TO anon, authenticated
  WITH CHECK (true);

DROP POLICY IF EXISTS "Admin read search logs" ON public.search_logs;
CREATE POLICY "Admin read search logs" ON public.search_logs
  FOR SELECT TO authenticated
  USING (public.is_northstar_admin());
