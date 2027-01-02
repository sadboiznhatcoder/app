-- ============================================================
-- KIỂM THỬ RPC KHO & ĐƠN HÀNG TRÊN POSTGRESQL THẬT (AN TOÀN)
-- Toàn bộ nằm trong BEGIN ... ROLLBACK nên KHÔNG thay đổi dữ liệu thật.
-- Chạy sau khi áp dụng migration 004, 005, 006, 007.
-- ============================================================

BEGIN;

DO $$
DECLARE
  v_prod_id BIGINT;
  v_stock_after INTEGER;
  v_res1 JSONB;
  v_res2 JSONB;
  v_ord_id UUID;
  v_ord2_id UUID;
  v_exp_res JSONB;
  v_caught BOOLEAN := false;
BEGIN
  -- Tạo sản phẩm thử nghiệm với tồn kho = 1
  INSERT INTO public.products (name, slug, category, price, price_vnd, is_contact_price, quantity, is_published)
  VALUES ('TEST-LOCK-CNC', 'test-lock-cnc-verify', 'linh-kien', '100000', 100000, false, 1, true)
  RETURNING id INTO v_prod_id;

  -- Kịch bản 1: Mua món cuối cùng -> thành công; người thứ 2 mua -> OUT_OF_STOCK
  v_res1 := public.create_order_atomic_v2(
    'idem-test-1', 'NAT-TEST01', 'Khách A', '0912000101', '', 'HN', '', '', '',
    jsonb_build_array(jsonb_build_object('product_id', v_prod_id, 'quantity', 1)),
    'hash-ip-a'
  );
  v_ord_id := (v_res1->>'order_id')::uuid;

  BEGIN
    PERFORM public.create_order_atomic_v2(
      'idem-test-2', 'NAT-TEST02', 'Khách B', '0912000102', '', 'HN', '', '', '',
      jsonb_build_array(jsonb_build_object('product_id', v_prod_id, 'quantity', 1)),
      'hash-ip-b'
    );
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM LIKE '%OUT_OF_STOCK%' THEN v_caught := true; END IF;
  END;
  ASSERT v_caught, 'Kịch bản 1 thất bại: người thứ 2 không bị chặn OUT_OF_STOCK';

  -- Kịch bản 2: Hủy đơn 2 lần -> hoàn kho đúng 1 lần (stock = 1, không phải 2)
  PERFORM public.transition_order_status_atomic(v_ord_id, 'cancelled', NULL, 'test', 'Hủy lần 1', NULL, false);
  v_res2 := public.transition_order_status_atomic(v_ord_id, 'cancelled', NULL, 'test', 'Hủy lần 2', NULL, false);
  SELECT quantity INTO v_stock_after FROM public.products WHERE id = v_prod_id;
  ASSERT v_stock_after = 1, format('Kịch bản 2 thất bại: tồn kho sau hủy 2 lần = %s', v_stock_after);
  ASSERT (v_res2->>'restocked')::boolean = false, 'Kịch bản 2 thất bại: lần hủy 2 không được hoàn kho';

  -- Kịch bản 3: Tiền về sau khi đơn đã hủy -> gắn cờ needs_attention
  v_res2 := public.transition_order_status_atomic(v_ord_id, 'paid', NULL, 'test', 'CK muộn', NULL, true);
  ASSERT (v_res2->>'needs_attention')::boolean = true, 'Kịch bản 3 thất bại: không gắn cờ needs_attention';

  -- Kịch bản 4: Đơn pending quá hạn được expire_pending_orders tự hủy & hoàn kho
  v_res1 := public.create_order_atomic_v2(
    'idem-test-3', 'NAT-TEST03', 'Khách C', '0912000103', '', 'HN', '', '', '',
    jsonb_build_array(jsonb_build_object('product_id', v_prod_id, 'quantity', 1)),
    'hash-ip-c'
  );
  v_ord2_id := (v_res1->>'order_id')::uuid;
  UPDATE public.orders SET expires_at = NOW() - INTERVAL '1 minute' WHERE id = v_ord2_id;

  v_exp_res := public.expire_pending_orders();
  SELECT quantity INTO v_stock_after FROM public.products WHERE id = v_prod_id;
  ASSERT v_stock_after = 1, format('Kịch bản 4 thất bại: tồn kho sau hết hạn = %s', v_stock_after);
  ASSERT (SELECT status FROM public.orders WHERE id = v_ord2_id) = 'cancelled', 'Kịch bản 4 thất bại: đơn chưa chuyển cancelled';

  RAISE NOTICE 'TẤT CẢ 4 KỊCH BẢN KIỂM THỬ SQL ĐỀU ĐẠT (sẽ tự ROLLBACK).';
END $$;

ROLLBACK;
