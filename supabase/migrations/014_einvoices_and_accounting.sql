-- ============================================================
-- MIGRATION 014: HÓA ĐƠN ĐIỆN TỬ (HĐĐT) & BẢNG KÊ KẾ TOÁN
-- Dự án: N.A.T Automation (Phần 9/10 — Hóa đơn điện tử, kế toán, pháp lý)
--
-- CAM KẾT AN TOÀN:
-- - Chỉ bổ sung bảng einvoice_records và cột tóm tắt HĐĐT trên orders.
-- - Không DROP TABLE, không TRUNCATE, không DELETE dữ liệu.
-- - Không tự điền MST hay số ĐKKD giả; chỉ lưu dữ liệu kế toán nhập hoặc đối soát.
-- - Idempotent: chạy lại nhiều lần không lỗi.
-- - KHÔNG tự chạy trên database thật; backup trước khi áp dụng.
-- ============================================================

-- 1. Cột tóm tắt trạng thái HĐĐT trên public.orders để hiển thị & tra cứu nhanh
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS einvoice_status TEXT;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS einvoice_series TEXT;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS einvoice_number TEXT;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS einvoice_lookup_code TEXT;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS einvoice_lookup_url TEXT;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS einvoice_issued_at TIMESTAMPTZ;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'orders_einvoice_status_valid'
      AND conrelid = 'public.orders'::regclass
  ) THEN
    ALTER TABLE public.orders
      ADD CONSTRAINT orders_einvoice_status_valid
      CHECK (
        einvoice_status IS NULL
        OR einvoice_status IN ('pending', 'draft', 'issued', 'cancelled', 'error')
      );
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_orders_einvoice_lookup
  ON public.orders(einvoice_status, einvoice_issued_at DESC)
  WHERE einvoice_status IS NOT NULL;

-- 2. Bảng lịch sử & hồ sơ hóa đơn điện tử gắn với từng đơn hàng
CREATE TABLE IF NOT EXISTS public.einvoice_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE RESTRICT,
  order_code TEXT NOT NULL,
  document_no TEXT,
  provider TEXT NOT NULL DEFAULT 'manual'
    CHECK (provider IN ('manual', 'misa', 'viettel', 'vnpt', 'bkav', 'softdreams')),
  status TEXT NOT NULL DEFAULT 'issued'
    CHECK (status IN ('draft', 'issued', 'cancelled', 'error')),
  invoice_series TEXT NOT NULL DEFAULT '',
  invoice_number TEXT NOT NULL DEFAULT '',
  lookup_code TEXT NOT NULL DEFAULT '',
  lookup_url TEXT NOT NULL DEFAULT '',
  external_id TEXT NOT NULL DEFAULT '',
  buyer_company_name TEXT NOT NULL DEFAULT '',
  buyer_tax_code TEXT NOT NULL DEFAULT '',
  buyer_address TEXT NOT NULL DEFAULT '',
  buyer_email TEXT NOT NULL DEFAULT '',
  subtotal_vnd BIGINT NOT NULL DEFAULT 0 CHECK (subtotal_vnd >= 0),
  vat_rate_pct SMALLINT CHECK (vat_rate_pct IS NULL OR vat_rate_pct IN (0, 8, 10)),
  vat_amount_vnd BIGINT NOT NULL DEFAULT 0 CHECK (vat_amount_vnd >= 0),
  total_vnd BIGINT NOT NULL DEFAULT 0 CHECK (total_vnd >= 0),
  issued_at TIMESTAMPTZ,
  cancelled_at TIMESTAMPTZ,
  cancel_reason TEXT NOT NULL DEFAULT '',
  error_message TEXT NOT NULL DEFAULT '',
  created_by UUID,
  created_by_email TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_einvoice_records_order_id
  ON public.einvoice_records(order_id, created_at DESC);

CREATE UNIQUE INDEX IF NOT EXISTS idx_einvoice_records_active_serial_unique
  ON public.einvoice_records(invoice_series, invoice_number)
  WHERE status = 'issued' AND BTRIM(invoice_series) <> '' AND BTRIM(invoice_number) <> '';

DROP TRIGGER IF EXISTS set_einvoice_records_updated_at ON public.einvoice_records;
CREATE TRIGGER set_einvoice_records_updated_at
  BEFORE UPDATE ON public.einvoice_records
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

ALTER TABLE public.einvoice_records ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "einvoice_records_admin_select" ON public.einvoice_records;
CREATE POLICY "einvoice_records_admin_select"
  ON public.einvoice_records FOR SELECT
  TO authenticated
  USING (public.has_admin_role(ARRAY['accountant', 'sales']));

DROP POLICY IF EXISTS "einvoice_records_accountant_insert" ON public.einvoice_records;
CREATE POLICY "einvoice_records_accountant_insert"
  ON public.einvoice_records FOR INSERT
  TO authenticated
  WITH CHECK (public.has_admin_role(ARRAY['accountant']));

DROP POLICY IF EXISTS "einvoice_records_accountant_update" ON public.einvoice_records;
CREATE POLICY "einvoice_records_accountant_update"
  ON public.einvoice_records FOR UPDATE
  TO authenticated
  USING (public.has_admin_role(ARRAY['accountant']))
  WITH CHECK (public.has_admin_role(ARRAY['accountant']));

DROP POLICY IF EXISTS "einvoice_records_service_all" ON public.einvoice_records;
CREATE POLICY "einvoice_records_service_all"
  ON public.einvoice_records FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

-- ============================================================
-- CÁCH HOÀN TÁC (chỉ chạy thủ công khi cần rollback sau khi backup):
--   -- Thu hồi quyền sửa từ client authenticated và giữ nguyên dữ liệu lịch sử đã phát hành:
--   --   DROP POLICY IF EXISTS "einvoice_records_accountant_insert" ON public.einvoice_records;
--   --   DROP POLICY IF EXISTS "einvoice_records_accountant_update" ON public.einvoice_records;
--   --   DROP POLICY IF EXISTS "einvoice_records_admin_select" ON public.einvoice_records;
-- ============================================================
