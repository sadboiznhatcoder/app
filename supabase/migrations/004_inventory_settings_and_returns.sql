-- ============================================================
-- MIGRATION 004: CẤU HÌNH THỜI HẠN ĐƠN, CỘT KHO & PHIẾU NHẬP TRẢ
-- Idempotent (chạy lại nhiều lần không lỗi), KHÔNG DROP/TRUNCATE/DELETE.
-- ============================================================

-- 1. Bảng cấu hình hệ thống (thời hạn đơn pending, giới hạn giữ kho)
CREATE TABLE IF NOT EXISTS public.app_settings (
  key TEXT PRIMARY KEY,
  value_json JSONB NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DROP TRIGGER IF EXISTS set_app_settings_updated_at ON public.app_settings;
CREATE TRIGGER set_app_settings_updated_at
  BEFORE UPDATE ON public.app_settings
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

INSERT INTO public.app_settings (key, value_json, description)
VALUES
  (
    'pending_order_ttl_minutes',
    '45'::jsonb,
    'Thời hạn giữ tồn kho cho đơn chờ thanh toán (phút, mặc định 45).'
  ),
  (
    'max_pending_orders_per_phone',
    '3'::jsonb,
    'Số đơn chờ thanh toán tối đa cho mỗi số điện thoại.'
  ),
  (
    'max_pending_orders_per_ip',
    '5'::jsonb,
    'Số đơn chờ thanh toán tối đa cho mỗi địa chỉ IP (đã băm SHA-256).'
  )
ON CONFLICT (key) DO NOTHING;

-- 2. Bổ sung cột quản lý hết hạn, hoàn kho một lần, cờ tiền về muộn & chống giữ kho
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS expires_at TIMESTAMPTZ;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS cancelled_at TIMESTAMPTZ;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS restocked_at TIMESTAMPTZ;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS refund_reason TEXT;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS needs_attention BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS attention_reason TEXT;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS client_ip_hash TEXT;

-- Backfill expires_at cho các đơn pending cũ chưa có hạn (45 phút từ created_at)
UPDATE public.orders
SET expires_at = COALESCE(created_at, NOW()) + INTERVAL '45 minutes'
WHERE status = 'pending'
  AND expires_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_orders_pending_expires
  ON public.orders(expires_at)
  WHERE status = 'pending' AND expires_at IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_orders_pending_phone
  ON public.orders(phone)
  WHERE status = 'pending';

CREATE INDEX IF NOT EXISTS idx_orders_pending_ip_hash
  ON public.orders(client_ip_hash)
  WHERE status = 'pending' AND client_ip_hash IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_orders_needs_attention
  ON public.orders(created_at DESC)
  WHERE needs_attention = true;

-- 3. Phiếu nhập trả riêng (cho hàng đã giao 'shipped'/'completed' quay về)
CREATE TABLE IF NOT EXISTS public.stock_returns (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  return_code TEXT NOT NULL UNIQUE,
  order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE RESTRICT,
  reason TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_by_email TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_stock_returns_order_id
  ON public.stock_returns(order_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.stock_return_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  stock_return_id UUID NOT NULL REFERENCES public.stock_returns(id) ON DELETE RESTRICT,
  product_id BIGINT NOT NULL REFERENCES public.products(id) ON DELETE RESTRICT,
  product_name TEXT NOT NULL,
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_stock_return_items_return_id
  ON public.stock_return_items(stock_return_id);

CREATE INDEX IF NOT EXISTS idx_stock_return_items_product_id
  ON public.stock_return_items(product_id);

-- 4. Bật RLS & phân quyền chặt
ALTER TABLE public.app_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stock_returns ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stock_return_items ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "app_settings_admin_all" ON public.app_settings;
CREATE POLICY "app_settings_admin_all"
  ON public.app_settings FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "app_settings_service_all" ON public.app_settings;
CREATE POLICY "app_settings_service_all"
  ON public.app_settings FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

DROP POLICY IF EXISTS "stock_returns_admin_select" ON public.stock_returns;
CREATE POLICY "stock_returns_admin_select"
  ON public.stock_returns FOR SELECT
  TO authenticated
  USING (public.is_admin());

DROP POLICY IF EXISTS "stock_returns_service_all" ON public.stock_returns;
CREATE POLICY "stock_returns_service_all"
  ON public.stock_returns FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

DROP POLICY IF EXISTS "stock_return_items_admin_select" ON public.stock_return_items;
CREATE POLICY "stock_return_items_admin_select"
  ON public.stock_return_items FOR SELECT
  TO authenticated
  USING (public.is_admin());

DROP POLICY IF EXISTS "stock_return_items_service_all" ON public.stock_return_items;
CREATE POLICY "stock_return_items_service_all"
  ON public.stock_return_items FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

-- ============================================================
-- CÁCH HOÀN TÁC (chỉ chạy thủ công nếu cần quay lui, sau khi backup)
-- ------------------------------------------------------------
-- Không khuyến nghị xóa bảng/cột đang có dữ liệu. Nếu muốn tạm ngưng:
--   DROP INDEX IF EXISTS public.idx_orders_pending_expires;
--   DROP INDEX IF EXISTS public.idx_orders_pending_phone;
--   DROP INDEX IF EXISTS public.idx_orders_pending_ip_hash;
--   DROP INDEX IF EXISTS public.idx_orders_needs_attention;
-- Giữ nguyên stock_returns, stock_return_items và app_settings để bảo toàn lịch sử.
-- ============================================================
