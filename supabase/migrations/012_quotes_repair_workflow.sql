-- ============================================================
-- MIGRATION 012: QUY TRÌNH BÁO GIÁ / SỬA CHỮA & LỊCH SỬ XỬ LÝ
-- Dự án: N.A.T Automation (Phần 7/10 — Admin: báo giá, sửa chữa, nội dung, Excel)
--
-- CAM KẾT AN TOÀN:
-- - Chỉ bổ sung cột, bảng lịch sử bất biến, chỉ mục và chính sách RLS mới.
-- - Không DROP TABLE, không TRUNCATE, không DELETE dữ liệu.
-- - Idempotent: chạy lại nhiều lần không lỗi.
-- - KHÔNG tự chạy trên database thật; backup trước khi áp dụng.
-- ============================================================

-- 1. Mở rộng cột theo dõi báo giá & sửa chữa trên public.quote_requests
ALTER TABLE public.quote_requests
  ADD COLUMN IF NOT EXISTS assigned_to UUID REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE public.quote_requests
  ADD COLUMN IF NOT EXISTS assigned_to_email TEXT NOT NULL DEFAULT '';

ALTER TABLE public.quote_requests
  ADD COLUMN IF NOT EXISTS quoted_amount_vnd BIGINT;

ALTER TABLE public.quote_requests
  ADD COLUMN IF NOT EXISTS scheduled_at TIMESTAMPTZ;

ALTER TABLE public.quote_requests
  ADD COLUMN IF NOT EXISTS diagnosis_summary TEXT NOT NULL DEFAULT '';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'quote_requests_quoted_amount_non_negative'
      AND conrelid = 'public.quote_requests'::regclass
  ) THEN
    ALTER TABLE public.quote_requests
      ADD CONSTRAINT quote_requests_quoted_amount_non_negative
      CHECK (quoted_amount_vnd IS NULL OR quoted_amount_vnd >= 0);
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_quote_requests_status_created
  ON public.quote_requests(status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_quote_requests_service_created
  ON public.quote_requests(service_type, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_quote_requests_assigned_to
  ON public.quote_requests(assigned_to, created_at DESC)
  WHERE assigned_to IS NOT NULL;

-- 2. Bảng lịch sử xử lý phiếu báo giá / sửa chữa (bất biến, chỉ ghi thêm)
CREATE TABLE IF NOT EXISTS public.quote_status_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  quote_id UUID NOT NULL REFERENCES public.quote_requests(id) ON DELETE CASCADE,
  old_status TEXT,
  new_status TEXT NOT NULL,
  changed_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  changed_by_email TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_quote_status_history_quote_id
  ON public.quote_status_history(quote_id, created_at ASC);

ALTER TABLE public.quote_status_history ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "quote_status_history_admin_select" ON public.quote_status_history;
CREATE POLICY "quote_status_history_admin_select"
  ON public.quote_status_history FOR SELECT
  TO authenticated
  USING (public.has_admin_role(ARRAY['sales', 'technician']));

DROP POLICY IF EXISTS "quote_status_history_service_all" ON public.quote_status_history;
CREATE POLICY "quote_status_history_service_all"
  ON public.quote_status_history FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

-- ============================================================
-- CÁCH HOÀN TÁC (chỉ chạy thủ công khi cần rollback sau khi backup):
--   -- Gỡ policy RLS đọc lịch sử nếu cần:
--   --   DROP POLICY IF EXISTS "quote_status_history_admin_select" ON public.quote_status_history;
--   -- Giữ nguyên bảng quote_status_history và các cột bổ sung để không mất nhật ký kỹ thuật.
-- ============================================================
