-- ============================================================
-- MIGRATION 007: RPC PHIẾU NHẬP TRẢ RIÊNG (HÀNG ĐÃ GỬI QUAY VỀ)
-- Idempotent, SECURITY DEFINER, SET search_path = '', chỉ service_role.
-- ============================================================

CREATE OR REPLACE FUNCTION public.create_stock_return_atomic(
  p_order_id UUID,
  p_return_code TEXT,
  p_reason TEXT,
  p_note TEXT,
  p_created_by UUID,
  p_created_by_email TEXT,
  p_items JSONB
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_order public.orders%ROWTYPE;
  v_return_id UUID;
  v_item JSONB;
  v_product_id BIGINT;
  v_qty INTEGER;
  v_ordered_qty INTEGER;
  v_returned_qty INTEGER;
  v_product_name TEXT;
BEGIN
  IF NULLIF(BTRIM(COALESCE(p_reason, '')), '') IS NULL THEN
    RAISE EXCEPTION 'REASON_REQUIRED: Vui lòng nhập lý do nhập trả';
  END IF;

  IF p_items IS NULL OR jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'EMPTY_RETURN: Chưa chọn sản phẩm nhập trả';
  END IF;

  SELECT * INTO v_order
  FROM public.orders
  WHERE id = p_order_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'ORDER_NOT_FOUND: Không tìm thấy đơn hàng';
  END IF;

  IF v_order.status NOT IN ('shipped', 'completed') THEN
    RAISE EXCEPTION 'INVALID_RETURN_ORDER: Chỉ lập phiếu nhập trả cho đơn Đang giao hoặc Hoàn thành';
  END IF;

  INSERT INTO public.stock_returns (
    return_code, order_id, reason, note, created_by, created_by_email
  ) VALUES (
    p_return_code, v_order.id, BTRIM(p_reason), COALESCE(BTRIM(p_note), ''), p_created_by, p_created_by_email
  )
  RETURNING id INTO v_return_id;

  FOR v_item IN
    SELECT elem
    FROM jsonb_array_elements(p_items) AS elem
    ORDER BY (elem->>'product_id')::bigint ASC
  LOOP
    v_product_id := (v_item->>'product_id')::bigint;
    v_qty := (v_item->>'quantity')::integer;

    IF v_qty IS NULL OR v_qty <= 0 THEN
      RAISE EXCEPTION 'INVALID_RETURN_QTY: Số lượng nhập trả phải lớn hơn 0';
    END IF;

    SELECT COALESCE(SUM(quantity), 0)::integer, MAX(product_name)
    INTO v_ordered_qty, v_product_name
    FROM public.order_items
    WHERE order_id = v_order.id
      AND product_id = v_product_id;

    IF v_ordered_qty <= 0 THEN
      RAISE EXCEPTION 'RETURN_ITEM_NOT_IN_ORDER: Sản phẩm ID % không thuộc đơn hàng', v_product_id;
    END IF;

    SELECT COALESCE(SUM(sri.quantity), 0)::integer INTO v_returned_qty
    FROM public.stock_return_items sri
    JOIN public.stock_returns sr ON sr.id = sri.stock_return_id
    WHERE sr.order_id = v_order.id
      AND sri.product_id = v_product_id;

    IF v_returned_qty + v_qty > v_ordered_qty THEN
      RAISE EXCEPTION 'RETURN_QTY_EXCEEDED: Số lượng nhập trả vượt quá số đã mua';
    END IF;

    INSERT INTO public.stock_return_items (stock_return_id, product_id, product_name, quantity)
    VALUES (v_return_id, v_product_id, COALESCE(v_product_name, 'Sản phẩm'), v_qty);

    UPDATE public.products
    SET quantity = quantity + v_qty,
        updated_at = NOW()
    WHERE id = v_product_id;
  END LOOP;

  INSERT INTO public.order_status_history (
    order_id, old_status, new_status, changed_by, changed_by_email, note
  ) VALUES (
    v_order.id, v_order.status, v_order.status, p_created_by, COALESCE(p_created_by_email, 'system'),
    format('Lập phiếu nhập trả %s | Lý do: %s', p_return_code, BTRIM(p_reason))
  );

  RETURN jsonb_build_object('return_id', v_return_id, 'return_code', p_return_code);
END;
$$;

REVOKE ALL ON FUNCTION public.create_stock_return_atomic(UUID, TEXT, TEXT, TEXT, UUID, TEXT, JSONB) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_stock_return_atomic(UUID, TEXT, TEXT, TEXT, UUID, TEXT, JSONB) TO service_role;

-- ============================================================
-- CÁCH HOÀN TÁC (thủ công nếu cần tạm khóa chức năng nhập trả)
--   REVOKE EXECUTE ON FUNCTION public.create_stock_return_atomic(UUID, TEXT, TEXT, TEXT, UUID, TEXT, JSONB) FROM service_role;
-- Không xóa dữ liệu stock_returns / stock_return_items đã phát sinh.
-- ============================================================
