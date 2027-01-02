-- ============================================================
-- MIGRATION 011: SỔ KHO (THẺ KHO) & DANH BẠ KHÁCH HÀNG CRM
-- Dự án: N.A.T Automation (Phần 6/10 — Admin: kho và khách hàng)
--
-- CAM KẾT AN TOÀN:
-- - Chỉ bổ sung bảng, cột, chỉ mục, hàm RPC và chính sách RLS mới.
-- - Không DROP TABLE, không TRUNCATE, không DELETE dữ liệu.
-- - Idempotent: chạy lại nhiều lần không lỗi.
-- - KHÔNG tự chạy trên database thật; backup trước khi áp dụng.
-- ============================================================

-- 1. Ngưỡng cảnh báo tồn kho thấp trên public.products
ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS low_stock_threshold INTEGER NOT NULL DEFAULT 3;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'products_low_stock_threshold_non_negative'
      AND conrelid = 'public.products'::regclass
  ) THEN
    ALTER TABLE public.products
      ADD CONSTRAINT products_low_stock_threshold_non_negative
      CHECK (low_stock_threshold >= 0);
  END IF;
END $$;

-- 2. Bảng sổ kho bất biến (chỉ ghi thêm mỗi lần nhập/xuất/điều chỉnh)
CREATE TABLE IF NOT EXISTS public.stock_movements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id BIGINT NOT NULL REFERENCES public.products(id) ON DELETE RESTRICT,
  product_name TEXT NOT NULL,
  sku TEXT,
  movement_type TEXT NOT NULL CHECK (
    movement_type IN ('in_purchase', 'in_adjust', 'out_adjust', 'in_return')
  ),
  quantity_delta INTEGER NOT NULL CHECK (quantity_delta <> 0),
  quantity_before INTEGER NOT NULL CHECK (quantity_before >= 0),
  quantity_after INTEGER NOT NULL CHECK (quantity_after >= 0),
  unit_cost_vnd BIGINT CHECK (unit_cost_vnd IS NULL OR unit_cost_vnd >= 0),
  reference_code TEXT NOT NULL DEFAULT '',
  reason TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '',
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_by_email TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_stock_movements_created_at
  ON public.stock_movements(created_at DESC);

CREATE INDEX IF NOT EXISTS idx_stock_movements_product_created
  ON public.stock_movements(product_id, created_at DESC);

ALTER TABLE public.stock_movements ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "stock_movements_admin_select" ON public.stock_movements;
CREATE POLICY "stock_movements_admin_select"
  ON public.stock_movements FOR SELECT
  TO authenticated
  USING (public.has_admin_role(ARRAY['warehouse', 'accountant']));

DROP POLICY IF EXISTS "stock_movements_service_all" ON public.stock_movements;
CREATE POLICY "stock_movements_service_all"
  ON public.stock_movements FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

-- 3. RPC cập nhật tồn kho & ghi thẻ kho nguyên tử (khóa FOR UPDATE chống race condition)
CREATE OR REPLACE FUNCTION public.adjust_product_stock_atomic(
  p_product_id BIGINT,
  p_movement_type TEXT,
  p_quantity_delta INTEGER,
  p_unit_cost_vnd BIGINT,
  p_reference_code TEXT,
  p_reason TEXT,
  p_note TEXT,
  p_created_by UUID,
  p_created_by_email TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_product public.products%ROWTYPE;
  v_before INTEGER;
  v_after INTEGER;
  v_movement_id UUID;
BEGIN
  IF p_movement_type NOT IN ('in_purchase', 'in_adjust', 'out_adjust', 'in_return') THEN
    RAISE EXCEPTION 'INVALID_MOVEMENT_TYPE: Loại phiếu kho không hợp lệ';
  END IF;

  IF p_quantity_delta IS NULL OR p_quantity_delta = 0 THEN
    RAISE EXCEPTION 'INVALID_QUANTITY: Số lượng thay đổi phải khác 0';
  END IF;

  IF (p_movement_type IN ('in_purchase', 'in_adjust', 'in_return') AND p_quantity_delta < 0)
     OR (p_movement_type = 'out_adjust' AND p_quantity_delta > 0) THEN
    RAISE EXCEPTION 'DIRECTION_MISMATCH: Chiều tăng/giảm tồn kho không khớp loại phiếu';
  END IF;

  IF NULLIF(BTRIM(COALESCE(p_reason, '')), '') IS NULL THEN
    RAISE EXCEPTION 'REASON_REQUIRED: Vui lòng nhập lý do điều chỉnh / nhập kho';
  END IF;

  SELECT * INTO v_product
  FROM public.products
  WHERE id = p_product_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'PRODUCT_NOT_FOUND: Không tìm thấy sản phẩm';
  END IF;

  v_before := COALESCE(v_product.quantity, 0);
  v_after := v_before + p_quantity_delta;

  IF v_after < 0 THEN
    RAISE EXCEPTION 'INSUFFICIENT_STOCK: Tồn kho hiện tại chỉ còn %, không thể giảm thêm', v_before;
  END IF;

  UPDATE public.products
  SET quantity = v_after,
      updated_at = NOW()
  WHERE id = v_product.id;

  INSERT INTO public.stock_movements (
    product_id,
    product_name,
    sku,
    movement_type,
    quantity_delta,
    quantity_before,
    quantity_after,
    unit_cost_vnd,
    reference_code,
    reason,
    note,
    created_by,
    created_by_email
  ) VALUES (
    v_product.id,
    v_product.name,
    v_product.sku,
    p_movement_type,
    p_quantity_delta,
    v_before,
    v_after,
    p_unit_cost_vnd,
    COALESCE(BTRIM(p_reference_code), ''),
    BTRIM(p_reason),
    COALESCE(BTRIM(p_note), ''),
    p_created_by,
    COALESCE(BTRIM(p_created_by_email), '')
  )
  RETURNING id INTO v_movement_id;

  RETURN jsonb_build_object(
    'movement_id', v_movement_id,
    'product_id', v_product.id,
    'quantity_before', v_before,
    'quantity_after', v_after
  );
END;
$$;

REVOKE ALL ON FUNCTION public.adjust_product_stock_atomic(
  BIGINT, TEXT, INTEGER, BIGINT, TEXT, TEXT, TEXT, UUID, TEXT
) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.adjust_product_stock_atomic(
  BIGINT, TEXT, INTEGER, BIGINT, TEXT, TEXT, TEXT, UUID, TEXT
) TO service_role;

-- 4. Bảng hồ sơ khách hàng CRM (khóa theo SĐT chuẩn hóa)
CREATE TABLE IF NOT EXISTS public.customers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  phone TEXT NOT NULL UNIQUE,
  customer_name TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  address TEXT NOT NULL DEFAULT '',
  company_name TEXT NOT NULL DEFAULT '',
  tax_code TEXT NOT NULL DEFAULT '',
  customer_group TEXT NOT NULL DEFAULT 'retail' CHECK (
    customer_group IN ('retail', 'workshop', 'factory', 'dealer')
  ),
  internal_note TEXT NOT NULL DEFAULT '',
  updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_customers_updated_at
  ON public.customers(updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_customers_group
  ON public.customers(customer_group, updated_at DESC);

DROP TRIGGER IF EXISTS set_customers_updated_at ON public.customers;
CREATE TRIGGER set_customers_updated_at
  BEFORE UPDATE ON public.customers
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

ALTER TABLE public.customers ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "customers_admin_select" ON public.customers;
CREATE POLICY "customers_admin_select"
  ON public.customers FOR SELECT
  TO authenticated
  USING (public.has_admin_role(ARRAY['sales', 'accountant', 'technician']));

DROP POLICY IF EXISTS "customers_admin_insert" ON public.customers;
CREATE POLICY "customers_admin_insert"
  ON public.customers FOR INSERT
  TO authenticated
  WITH CHECK (public.has_admin_role(ARRAY['sales']));

DROP POLICY IF EXISTS "customers_admin_update" ON public.customers;
CREATE POLICY "customers_admin_update"
  ON public.customers FOR UPDATE
  TO authenticated
  USING (public.has_admin_role(ARRAY['sales']))
  WITH CHECK (public.has_admin_role(ARRAY['sales']));

DROP POLICY IF EXISTS "customers_service_all" ON public.customers;
CREATE POLICY "customers_service_all"
  ON public.customers FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

-- ============================================================
-- CÁCH HOÀN TÁC (chỉ chạy thủ công khi cần rollback sau khi backup):
--   REVOKE EXECUTE ON FUNCTION public.adjust_product_stock_atomic(
--     BIGINT, TEXT, INTEGER, BIGINT, TEXT, TEXT, TEXT, UUID, TEXT
--   ) FROM service_role;
--   DROP POLICY IF EXISTS "customers_admin_insert" ON public.customers;
--   DROP POLICY IF EXISTS "customers_admin_update" ON public.customers;
-- Giữ nguyên stock_movements và customers để không mất lịch sử giao dịch.
-- ============================================================
