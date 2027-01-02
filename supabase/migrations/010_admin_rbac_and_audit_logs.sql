-- ============================================================
-- MIGRATION 010: PHÂN QUYỀN 5 VAI TRÒ (RBAC), NHẬT KÝ THAO TÁC & ĐỐI SOÁT CK
-- Dự án: N.A.T Automation (Phần 5/10 — Admin: phân quyền, tổng quan, đơn hàng)
--
-- CAM KẾT AN TOÀN:
-- - Chỉ bổ sung vai trò mới (giữ nguyên 'owner' và 'admin' cũ để không khóa tài khoản).
-- - Không DROP TABLE, không TRUNCATE, không DELETE dữ liệu.
-- - Idempotent: chạy lại nhiều lần không lỗi.
-- - KHÔNG tự chạy trên database thật; backup trước khi áp dụng.
-- ============================================================

-- 1. Mở rộng ràng buộc vai trò trong public.admins (5 vai trò + tương thích 'admin' cũ)
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'admins_role_check'
      AND conrelid = 'public.admins'::regclass
  ) THEN
    ALTER TABLE public.admins DROP CONSTRAINT admins_role_check;
  END IF;

  ALTER TABLE public.admins
    ADD CONSTRAINT admins_role_check
    CHECK (role IN ('owner', 'admin', 'sales', 'warehouse', 'accountant', 'technician'));
END $$;

-- 2. Hàm SQL kiểm tra vai trò (dùng cho RLS)
CREATE OR REPLACE FUNCTION public.has_admin_role(p_roles TEXT[])
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.admins a
    WHERE a.user_id = (SELECT auth.uid())
      AND a.is_active = true
      AND (a.role = 'owner' OR a.role = 'admin' OR a.role = ANY(p_roles))
  );
$$;

REVOKE ALL ON FUNCTION public.has_admin_role(TEXT[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.has_admin_role(TEXT[]) TO authenticated, service_role;

-- 3. Bảng nhật ký thao tác bất biến (chỉ thêm, không sửa/xóa)
CREATE TABLE IF NOT EXISTS public.admin_audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  actor_email TEXT NOT NULL DEFAULT '',
  actor_role TEXT NOT NULL DEFAULT '',
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL DEFAULT '',
  before_data JSONB,
  after_data JSONB,
  note TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_admin_audit_logs_created_at
  ON public.admin_audit_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_admin_audit_logs_entity
  ON public.admin_audit_logs(entity_type, entity_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_admin_audit_logs_actor
  ON public.admin_audit_logs(actor_id, created_at DESC);

ALTER TABLE public.admin_audit_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "audit_logs_owner_accountant_select" ON public.admin_audit_logs;
CREATE POLICY "audit_logs_owner_accountant_select"
  ON public.admin_audit_logs FOR SELECT
  TO authenticated
  USING (public.has_admin_role(ARRAY['accountant']));

DROP POLICY IF EXISTS "audit_logs_service_all" ON public.admin_audit_logs;
CREATE POLICY "audit_logs_service_all"
  ON public.admin_audit_logs FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

-- 4. Cột đối soát chuyển khoản thủ công trên public.orders (additive)
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS reconciled_at TIMESTAMPTZ;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS reconciled_by UUID REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS reconciled_by_email TEXT;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS bank_ref TEXT;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS reconciled_amount_vnd BIGINT;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'orders_reconciled_amount_non_negative'
      AND conrelid = 'public.orders'::regclass
  ) THEN
    ALTER TABLE public.orders
      ADD CONSTRAINT orders_reconciled_amount_non_negative
      CHECK (reconciled_amount_vnd IS NULL OR reconciled_amount_vnd >= 0);
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_orders_bank_ref
  ON public.orders(bank_ref)
  WHERE bank_ref IS NOT NULL AND BTRIM(bank_ref) <> '';

-- 5. Siết RLS theo đúng vai trò trên các bảng nghiệp vụ chính
-- PRODUCTS: chỉ chủ/admin/kho được ghi
DROP POLICY IF EXISTS "products_admin_insert" ON public.products;
DROP POLICY IF EXISTS "products_admin_update" ON public.products;
DROP POLICY IF EXISTS "products_admin_delete" ON public.products;
CREATE POLICY "products_admin_insert"
  ON public.products FOR INSERT TO authenticated
  WITH CHECK (public.has_admin_role(ARRAY['warehouse']));
CREATE POLICY "products_admin_update"
  ON public.products FOR UPDATE TO authenticated
  USING (public.has_admin_role(ARRAY['warehouse']))
  WITH CHECK (public.has_admin_role(ARRAY['warehouse']));
CREATE POLICY "products_admin_delete"
  ON public.products FOR DELETE TO authenticated
  USING (public.has_admin_role(ARRAY['warehouse']));

-- CATEGORIES: chỉ chủ/admin/kho được ghi
DROP POLICY IF EXISTS "categories_admin_insert" ON public.categories;
DROP POLICY IF EXISTS "categories_admin_update" ON public.categories;
DROP POLICY IF EXISTS "categories_admin_delete" ON public.categories;
CREATE POLICY "categories_admin_insert"
  ON public.categories FOR INSERT TO authenticated
  WITH CHECK (public.has_admin_role(ARRAY['warehouse']));
CREATE POLICY "categories_admin_update"
  ON public.categories FOR UPDATE TO authenticated
  USING (public.has_admin_role(ARRAY['warehouse']))
  WITH CHECK (public.has_admin_role(ARRAY['warehouse']));
CREATE POLICY "categories_admin_delete"
  ON public.categories FOR DELETE TO authenticated
  USING (public.has_admin_role(ARRAY['warehouse']));

-- POSTS: chỉ chủ/admin/kỹ thuật viên được ghi
DROP POLICY IF EXISTS "posts_admin_insert" ON public.posts;
DROP POLICY IF EXISTS "posts_admin_update" ON public.posts;
DROP POLICY IF EXISTS "posts_admin_delete" ON public.posts;
CREATE POLICY "posts_admin_insert"
  ON public.posts FOR INSERT TO authenticated
  WITH CHECK (public.has_admin_role(ARRAY['technician']));
CREATE POLICY "posts_admin_update"
  ON public.posts FOR UPDATE TO authenticated
  USING (public.has_admin_role(ARRAY['technician']))
  WITH CHECK (public.has_admin_role(ARRAY['technician']));
CREATE POLICY "posts_admin_delete"
  ON public.posts FOR DELETE TO authenticated
  USING (public.has_admin_role(ARRAY['technician']));

-- ORDERS: bán hàng/kho/kế toán được đọc; bán hàng/kho/kế toán được cập nhật (kiểm tra chi tiết tại API/RPC)
DROP POLICY IF EXISTS "orders_admin_select" ON public.orders;
DROP POLICY IF EXISTS "orders_admin_update" ON public.orders;
CREATE POLICY "orders_admin_select"
  ON public.orders FOR SELECT TO authenticated
  USING (public.has_admin_role(ARRAY['sales', 'warehouse', 'accountant']));
CREATE POLICY "orders_admin_update"
  ON public.orders FOR UPDATE TO authenticated
  USING (public.has_admin_role(ARRAY['sales', 'warehouse', 'accountant']))
  WITH CHECK (public.has_admin_role(ARRAY['sales', 'warehouse', 'accountant']));

-- QUOTE_REQUESTS: bán hàng/kỹ thuật viên được đọc/cập nhật
DROP POLICY IF EXISTS "quote_requests_admin_select" ON public.quote_requests;
DROP POLICY IF EXISTS "quote_requests_admin_update" ON public.quote_requests;
CREATE POLICY "quote_requests_admin_select"
  ON public.quote_requests FOR SELECT TO authenticated
  USING (public.has_admin_role(ARRAY['sales', 'technician']));
CREATE POLICY "quote_requests_admin_update"
  ON public.quote_requests FOR UPDATE TO authenticated
  USING (public.has_admin_role(ARRAY['sales', 'technician']))
  WITH CHECK (public.has_admin_role(ARRAY['sales', 'technician']));

-- ============================================================
-- CÁCH HOÀN TÁC (chỉ chạy thủ công khi cần rollback):
--   -- Đưa policy RLS về public.is_admin() như supabase/migrations/002_rls_and_storage.sql
--   -- DROP POLICY IF EXISTS "audit_logs_owner_accountant_select" ON public.admin_audit_logs;
--   -- Giữ bảng admin_audit_logs và các cột đối soát để không mất dữ liệu lịch sử.
--   -- Chỉ thu hẹp admins_role_check sau khi đảm bảo không còn dòng role mới.
-- ============================================================
