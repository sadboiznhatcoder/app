-- ============================================================
-- MIGRATION 006: RPC ĐỔI TRẠNG THÁI (HOÀN KHO 1 LẦN) &
-- TỰ HỦY ĐƠN HẾT HẠN (pg_cron)
-- Idempotent, SECURITY DEFINER, SET search_path = '', chỉ service_role.
-- ============================================================

-- 1. Chuyển trạng thái đơn atomic:
--    pending -> paid | cancelled
--    paid    -> shipped | cancelled (bắt buộc p_refund_reason)
--    shipped -> completed (hàng quay về dùng create_stock_return_atomic ở migration 007)
--    cancelled + p_late_payment=true -> gắn cờ needs_attention, KHÔNG mất dấu tiền về muộn
CREATE OR REPLACE FUNCTION public.transition_order_status_atomic(
  p_order_id UUID,
  p_new_status TEXT,
  p_changed_by UUID DEFAULT NULL,
  p_changed_by_email TEXT DEFAULT 'system',
  p_note TEXT DEFAULT '',
  p_refund_reason TEXT DEFAULT NULL,
  p_late_payment BOOLEAN DEFAULT false
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_order public.orders%ROWTYPE;
  v_old_status TEXT;
  v_restocked_now BOOLEAN := false;
  v_clean_note TEXT := COALESCE(NULLIF(BTRIM(p_note), ''), '');
  v_clean_refund TEXT := NULLIF(BTRIM(COALESCE(p_refund_reason, '')), '');
  v_row RECORD;
BEGIN
  IF p_new_status NOT IN ('pending', 'paid', 'shipped', 'completed', 'cancelled') THEN
    RAISE EXCEPTION 'INVALID_STATUS: Trạng thái không hợp lệ';
  END IF;

  SELECT * INTO v_order
  FROM public.orders
  WHERE id = p_order_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'ORDER_NOT_FOUND: Không tìm thấy đơn hàng';
  END IF;

  v_old_status := v_order.status;

  -- Tiền về sau khi đơn đã hủy -> gắn cờ "cần xử lý", giữ nguyên trạng thái cancelled
  IF v_old_status = 'cancelled' AND p_new_status = 'paid' AND p_late_payment = true THEN
    UPDATE public.orders
    SET needs_attention = true,
        attention_reason = COALESCE(
          NULLIF(v_clean_note, ''),
          'Tiền về sau khi đơn đã hủy (cần kiểm tra hoàn tiền hoặc tạo đơn mới)'
        ),
        payment_confirmed_at = COALESCE(payment_confirmed_at, NOW()),
        payment_confirmed_by = COALESCE(payment_confirmed_by, p_changed_by),
        updated_at = NOW()
    WHERE id = v_order.id;

    INSERT INTO public.order_status_history (
      order_id, old_status, new_status, changed_by, changed_by_email, note
    ) VALUES (
      v_order.id, v_old_status, 'cancelled', p_changed_by, COALESCE(p_changed_by_email, 'system'),
      'CẢNH BÁO TIỀN VỀ MUỘN: ' || COALESCE(NULLIF(v_clean_note, ''), 'Cần xử lý hoàn tiền hoặc đối soát kho')
    );

    RETURN jsonb_build_object(
      'changed', false,
      'needs_attention', true,
      'restocked', false,
      'status', v_old_status
    );
  END IF;

  -- Hủy lặp lại / đặt lại cùng trạng thái: an toàn idempotent, KHÔNG hoàn kho lần hai
  IF v_old_status = p_new_status THEN
    RETURN jsonb_build_object(
      'changed', false,
      'needs_attention', v_order.needs_attention,
      'restocked', false,
      'status', v_old_status
    );
  END IF;

  -- Kiểm tra luồng chuyển trạng thái hợp lệ
  IF v_old_status = 'pending' AND p_new_status NOT IN ('paid', 'cancelled') THEN
    RAISE EXCEPTION 'INVALID_TRANSITION: Từ Chờ thanh toán chỉ chuyển sang Đã thanh toán hoặc Đã hủy';
  ELSIF v_old_status = 'paid' AND p_new_status NOT IN ('shipped', 'cancelled') THEN
    RAISE EXCEPTION 'INVALID_TRANSITION: Từ Đã thanh toán chỉ chuyển sang Đang giao hoặc Đã hủy';
  ELSIF v_old_status = 'shipped' AND p_new_status <> 'completed' THEN
    RAISE EXCEPTION 'RETURN_RECEIPT_REQUIRED: Hàng đã gửi quay về phải lập phiếu nhập trả riêng';
  ELSIF v_old_status IN ('completed', 'cancelled') THEN
    RAISE EXCEPTION 'INVALID_TRANSITION: Đơn đã kết thúc (%) không thể chuyển sang %', v_old_status, p_new_status;
  END IF;

  IF v_old_status = 'paid' AND p_new_status = 'cancelled' AND v_clean_refund IS NULL THEN
    RAISE EXCEPTION 'REFUND_REASON_REQUIRED: Hủy đơn đã thanh toán bắt buộc nhập lý do hoàn tiền';
  END IF;

  -- Hoàn kho đúng 1 lần khi hủy đơn (ưu tiên order_items, dự phòng orders.items)
  IF p_new_status = 'cancelled' AND v_order.restocked_at IS NULL THEN
    FOR v_row IN
      SELECT oi.product_id, SUM(oi.quantity)::integer AS qty
      FROM public.order_items oi
      WHERE oi.order_id = v_order.id
        AND oi.product_id IS NOT NULL
      GROUP BY oi.product_id
      ORDER BY oi.product_id ASC
    LOOP
      UPDATE public.products
      SET quantity = quantity + v_row.qty,
          updated_at = NOW()
      WHERE id = v_row.product_id;
      v_restocked_now := true;
    END LOOP;

    IF NOT v_restocked_now AND v_order.items IS NOT NULL AND jsonb_typeof(v_order.items) = 'array' THEN
      FOR v_row IN
        SELECT
          (COALESCE(elem->>'product_id', elem->>'id'))::bigint AS product_id,
          SUM((elem->>'quantity')::integer)::integer AS qty
        FROM jsonb_array_elements(v_order.items) AS elem
        WHERE COALESCE(elem->>'product_id', elem->>'id') ~ '^[0-9]+$'
          AND (elem->>'quantity') ~ '^[0-9]+$'
        GROUP BY 1
        ORDER BY 1 ASC
      LOOP
        UPDATE public.products
        SET quantity = quantity + v_row.qty,
            updated_at = NOW()
        WHERE id = v_row.product_id;
        v_restocked_now := true;
      END LOOP;
    END IF;
  END IF;

  UPDATE public.orders
  SET status = p_new_status,
      cancelled_at = CASE WHEN p_new_status = 'cancelled' THEN COALESCE(cancelled_at, NOW()) ELSE cancelled_at END,
      restocked_at = CASE WHEN p_new_status = 'cancelled' AND restocked_at IS NULL THEN NOW() ELSE restocked_at END,
      refund_reason = CASE WHEN p_new_status = 'cancelled' AND v_clean_refund IS NOT NULL THEN v_clean_refund ELSE refund_reason END,
      payment_confirmed_at = CASE WHEN p_new_status = 'paid' THEN COALESCE(payment_confirmed_at, NOW()) ELSE payment_confirmed_at END,
      payment_confirmed_by = CASE WHEN p_new_status = 'paid' THEN COALESCE(payment_confirmed_by, p_changed_by) ELSE payment_confirmed_by END,
      updated_at = NOW()
  WHERE id = v_order.id;

  INSERT INTO public.order_status_history (
    order_id, old_status, new_status, changed_by, changed_by_email, note
  ) VALUES (
    v_order.id,
    v_old_status,
    p_new_status,
    p_changed_by,
    COALESCE(p_changed_by_email, 'system'),
    CASE
      WHEN p_new_status = 'cancelled' AND v_clean_refund IS NOT NULL THEN
        COALESCE(NULLIF(v_clean_note, ''), 'Hủy đơn đã thanh toán') || ' | Lý do hoàn tiền: ' || v_clean_refund
      WHEN p_new_status = 'cancelled' THEN
        COALESCE(NULLIF(v_clean_note, ''), 'Hủy đơn và hoàn kho')
      ELSE
        COALESCE(NULLIF(v_clean_note, ''), 'Cập nhật trạng thái đơn')
    END
  );

  RETURN jsonb_build_object(
    'changed', true,
    'needs_attention', v_order.needs_attention,
    'restocked', v_restocked_now,
    'old_status', v_old_status,
    'status', p_new_status
  );
END;
$$;

REVOKE ALL ON FUNCTION public.transition_order_status_atomic(UUID, TEXT, UUID, TEXT, TEXT, TEXT, BOOLEAN) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.transition_order_status_atomic(UUID, TEXT, UUID, TEXT, TEXT, TEXT, BOOLEAN) TO service_role;

-- 2. Hủy & hoàn kho tự động các đơn pending quá hạn
CREATE OR REPLACE FUNCTION public.expire_pending_orders()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_rec RECORD;
  v_count INTEGER := 0;
  v_codes JSONB := '[]'::jsonb;
BEGIN
  FOR v_rec IN
    SELECT id, order_code
    FROM public.orders
    WHERE status = 'pending'
      AND expires_at IS NOT NULL
      AND expires_at <= NOW()
    ORDER BY expires_at ASC
    LIMIT 100
    FOR UPDATE SKIP LOCKED
  LOOP
    PERFORM public.transition_order_status_atomic(
      v_rec.id,
      'cancelled',
      NULL,
      'system-cron',
      'Tự động hủy đơn quá hạn thanh toán và hoàn kho',
      NULL,
      false
    );
    v_count := v_count + 1;
    v_codes := v_codes || jsonb_build_array(v_rec.order_code);
  END LOOP;

  RETURN jsonb_build_object('expired_count', v_count, 'order_codes', v_codes);
END;
$$;

REVOKE ALL ON FUNCTION public.expire_pending_orders() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.expire_pending_orders() TO service_role;

-- 3. Lập lịch pg_cron chạy mỗi phút (bỏ qua an toàn nếu extension chưa bật)
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    PERFORM cron.schedule(
      'expire-pending-orders-nat',
      '* * * * *',
      'SELECT public.expire_pending_orders();'
    );
  END IF;
END $$;

-- ============================================================
-- CÁCH HOÀN TÁC (chỉ chạy thủ công khi cần dừng tự hủy)
--   SELECT cron.unschedule('expire-pending-orders-nat'); -- nếu đã bật pg_cron
--   REVOKE EXECUTE ON FUNCTION public.expire_pending_orders() FROM service_role;
-- ============================================================
