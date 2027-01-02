-- ============================================================
-- MIGRATION 013: BỘ ĐẾM MÃ CHỨNG TỪ NỐI TIẾP & THUẾ GTGT (VAT)
-- Dự án: N.A.T Automation (Phần 8/10 — Mã chứng từ và thuế)
--
-- CAM KẾT AN TOÀN:
-- - Chỉ bổ sung bảng bộ đếm chứng từ, cột thuế/số chứng từ và hàm RPC cấp số nối tiếp.
-- - Không DROP TABLE, không TRUNCATE, không DELETE dữ liệu.
-- - Đơn hủy hoặc xóa nháp vẫn giữ số chứng từ đã cấp (không tái sử dụng).
-- - Idempotent: chạy lại nhiều lần không lỗi.
-- - KHÔNG tự chạy trên database thật; backup trước khi áp dụng.
-- ============================================================

-- 1. Cài đặt mặc định mã chứng từ & thuế GTGT trong public.app_settings
-- Lưu ý: seller_tax_code để rỗng cho đến khi kế toán nhập chính xác MST công ty trong Admin.
INSERT INTO public.app_settings (key, value_json, description)
VALUES (
  'accounting_tax_settings',
  '{
    "sellerTaxCode": "",
    "priceIncludesVat": true,
    "defaultVatRate": 10,
    "highValueThresholdVnd": 20000000,
    "requireCompanyInfoOverThreshold": true,
    "sequenceResetPeriod": "monthly",
    "orderDocPrefix": "BH",
    "inventoryInDocPrefix": "NK",
    "inventoryOutDocPrefix": "XK",
    "returnDocPrefix": "HT",
    "quoteDocPrefix": "BG"
  }'::jsonb,
  'Cấu hình mã chứng từ kế toán, thuế GTGT mặc định và ngưỡng kiểm soát đơn >= 20 triệu.'
)
ON CONFLICT (key) DO NOTHING;

-- 2. Bảng bộ đếm mã chứng từ nối tiếp không trùng (khóa theo doc_type + period_key)
CREATE TABLE IF NOT EXISTS public.document_sequences (
  doc_type TEXT NOT NULL,
  period_key TEXT NOT NULL,
  last_number BIGINT NOT NULL DEFAULT 0 CHECK (last_number >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (doc_type, period_key)
);

DROP TRIGGER IF EXISTS set_document_sequences_updated_at ON public.document_sequences;
CREATE TRIGGER set_document_sequences_updated_at
  BEFORE UPDATE ON public.document_sequences
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

ALTER TABLE public.document_sequences ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "document_sequences_admin_select" ON public.document_sequences;
CREATE POLICY "document_sequences_admin_select"
  ON public.document_sequences FOR SELECT
  TO authenticated
  USING (public.has_admin_role(ARRAY['accountant']));

DROP POLICY IF EXISTS "document_sequences_service_all" ON public.document_sequences;
CREATE POLICY "document_sequences_service_all"
  ON public.document_sequences FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

-- 3. Hàm RPC cấp mã chứng từ kế tiếp nguyên tử (UPSERT + cộng 1 trên dòng khóa)
CREATE OR REPLACE FUNCTION public.next_document_number(
  p_doc_type TEXT,
  p_prefix TEXT,
  p_reset_period TEXT DEFAULT 'monthly'
)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_doc_type TEXT;
  v_prefix TEXT;
  v_period_key TEXT;
  v_seq BIGINT;
  v_now TIMESTAMPTZ := TIMEZONE('Asia/Ho_Chi_Minh', NOW());
BEGIN
  v_doc_type := LOWER(REGEXP_REPLACE(COALESCE(BTRIM(p_doc_type), ''), '[^a-z0-9_]', '', 'g'));
  v_prefix := UPPER(REGEXP_REPLACE(COALESCE(BTRIM(p_prefix), ''), '[^A-Z0-9]', '', 'g'));

  IF v_doc_type = '' OR v_prefix = '' THEN
    RAISE EXCEPTION 'INVALID_DOCUMENT_CONFIG: Loại chứng từ hoặc tiền tố không hợp lệ';
  END IF;

  IF p_reset_period = 'yearly' THEN
    v_period_key := TO_CHAR(v_now, 'YYYY');
  ELSIF p_reset_period = 'continuous' THEN
    v_period_key := 'ALL';
  ELSE
    v_period_key := TO_CHAR(v_now, 'YYYYMM');
  END IF;

  INSERT INTO public.document_sequences (doc_type, period_key, last_number)
  VALUES (v_doc_type, v_period_key, 1)
  ON CONFLICT (doc_type, period_key)
  DO UPDATE SET
    last_number = public.document_sequences.last_number + 1,
    updated_at = NOW()
  RETURNING last_number INTO v_seq;

  IF v_period_key = 'ALL' THEN
    RETURN v_prefix || '-' || LPAD(v_seq::TEXT, 5, '0');
  END IF;

  RETURN v_prefix || '-' || v_period_key || '-' || LPAD(v_seq::TEXT, 4, '0');
END;
$$;

REVOKE ALL ON FUNCTION public.next_document_number(TEXT, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.next_document_number(TEXT, TEXT, TEXT) TO service_role;

-- 4. Bổ sung cột thuế suất & số chứng từ trên products, orders, stock_returns, stock_movements, quote_requests
ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS vat_rate_pct SMALLINT;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'products_vat_rate_pct_valid'
      AND conrelid = 'public.products'::regclass
  ) THEN
    ALTER TABLE public.products
      ADD CONSTRAINT products_vat_rate_pct_valid
      CHECK (vat_rate_pct IS NULL OR vat_rate_pct IN (0, 8, 10));
  END IF;
END $$;

ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS document_no TEXT;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS subtotal_vnd BIGINT;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS vat_amount_vnd BIGINT;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS vat_rate_pct SMALLINT;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS price_includes_vat BOOLEAN;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'orders_vat_amounts_non_negative'
      AND conrelid = 'public.orders'::regclass
  ) THEN
    ALTER TABLE public.orders
      ADD CONSTRAINT orders_vat_amounts_non_negative
      CHECK (
        (subtotal_vnd IS NULL OR subtotal_vnd >= 0)
        AND (vat_amount_vnd IS NULL OR vat_amount_vnd >= 0)
        AND (vat_rate_pct IS NULL OR vat_rate_pct IN (0, 8, 10))
      );
  END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS idx_orders_document_no_unique
  ON public.orders(document_no)
  WHERE document_no IS NOT NULL AND BTRIM(document_no) <> '';

ALTER TABLE public.stock_returns ADD COLUMN IF NOT EXISTS adjustment_doc_no TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS idx_stock_returns_adj_doc_unique
  ON public.stock_returns(adjustment_doc_no)
  WHERE adjustment_doc_no IS NOT NULL AND BTRIM(adjustment_doc_no) <> '';

ALTER TABLE public.stock_movements ADD COLUMN IF NOT EXISTS document_no TEXT;
CREATE INDEX IF NOT EXISTS idx_stock_movements_document_no
  ON public.stock_movements(document_no)
  WHERE document_no IS NOT NULL AND BTRIM(document_no) <> '';

ALTER TABLE public.quote_requests ADD COLUMN IF NOT EXISTS document_no TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS idx_quote_requests_document_no_unique
  ON public.quote_requests(document_no)
  WHERE document_no IS NOT NULL AND BTRIM(document_no) <> '';

-- ============================================================
-- CÁCH HOÀN TÁC (chỉ chạy thủ công khi cần rollback sau khi backup):
--   -- Thu hồi quyền gọi RPC cấp số:
--   --   REVOKE EXECUTE ON FUNCTION public.next_document_number(TEXT, TEXT, TEXT) FROM service_role;
--   --   DROP POLICY IF EXISTS "document_sequences_admin_select" ON public.document_sequences;
--   -- Giữ nguyên document_sequences, document_no và cột thuế đã ghi để không mất sổ chứng từ.
-- ============================================================
