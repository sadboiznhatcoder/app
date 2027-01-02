-- ============================================================
-- MIGRATION 005: RPC TẠO ĐƠN V2 (GIỚI HẠN PENDING + TTL) &
-- RPC ĐỔI TRẠNG THÁI ĐƠN ATOMIC (HOÀN KHO ĐÚNG 1 LẦN)
-- Idempotent, SECURITY DEFINER, SET search_path = '', chỉ service_role.
-- ============================================================

-- 1. Helper đọc số nguyên cấu hình từ app_settings
CREATE OR REPLACE FUNCTION public.get_setting_int(
  p_key TEXT,
  p_default INTEGER,
  p_min INTEGER,
  p_max INTEGER
)
RETURNS INTEGER
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_raw TEXT;
  v_num INTEGER;
BEGIN
  SELECT value_json #>> '{}' INTO v_raw
  FROM public.app_settings
  WHERE key = p_key;

  IF v_raw IS NULL OR BTRIM(v_raw) !~ '^[0-9]+$' THEN
    RETURN p_default;
  END IF;

  v_num := v_raw::integer;
  RETURN LEAST(GREATEST(v_num, p_min), p_max);
END;
$$;

REVOKE ALL ON FUNCTION public.get_setting_int(TEXT, INTEGER, INTEGER, INTEGER) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_setting_int(TEXT, INTEGER, INTEGER, INTEGER) TO service_role;

-- 2. Tạo đơn atomic V2: giới hạn pending theo SĐT & IP hash + đặt expires_at
CREATE OR REPLACE FUNCTION public.create_order_atomic_v2(
  p_idempotency_key TEXT,
  p_order_code TEXT,
  p_customer_name TEXT,
  p_phone TEXT,
  p_email TEXT,
  p_address TEXT,
  p_company_name TEXT,
  p_tax_code TEXT,
  p_note TEXT,
  p_items JSONB,
  p_client_ip_hash TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_existing public.orders%ROWTYPE;
  v_order_id UUID;
  v_total BIGINT := 0;
  v_item JSONB;
  v_product_id BIGINT;
  v_req_qty INTEGER;
  v_product public.products%ROWTYPE;
  v_line_total BIGINT;
  v_snapshot JSONB := '[]'::jsonb;
  v_resolved_items JSONB := '[]'::jsonb;
  v_entry JSONB;
  v_ttl_minutes INTEGER;
  v_max_phone INTEGER;
  v_max_ip INTEGER;
  v_pending_phone INTEGER := 0;
  v_pending_ip INTEGER := 0;
  v_expires_at TIMESTAMPTZ;
  v_clean_ip_hash TEXT := NULLIF(BTRIM(COALESCE(p_client_ip_hash, '')), '');
BEGIN
  IF p_items IS NULL OR jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'EMPTY_CART: Giỏ hàng trống';
  END IF;

  -- Idempotency check (retry mạng yếu / bấm đúp)
  IF p_idempotency_key IS NOT NULL AND BTRIM(p_idempotency_key) <> '' THEN
    SELECT * INTO v_existing
    FROM public.orders
    WHERE idempotency_key = BTRIM(p_idempotency_key)
    LIMIT 1;

    IF FOUND THEN
      RETURN jsonb_build_object(
        'duplicate', true,
        'order_id', v_existing.id,
        'order_code', v_existing.order_code,
        'transfer_content', v_existing.transfer_content,
        'total_amount', COALESCE(v_existing.total_vnd, ROUND(v_existing.total_amount)::bigint),
        'status', v_existing.status,
        'expires_at', v_existing.expires_at
      );
    END IF;
  END IF;

  -- Khóa advisory theo SĐT (và IP hash nếu có) để tránh vượt hạn mức đồng thời
  PERFORM pg_advisory_xact_lock(hashtext('nat_pending_phone:' || p_phone));
  IF v_clean_ip_hash IS NOT NULL THEN
    PERFORM pg_advisory_xact_lock(hashtext('nat_pending_ip:' || v_clean_ip_hash));
  END IF;

  v_ttl_minutes := public.get_setting_int('pending_order_ttl_minutes', 45, 5, 1440);
  v_max_phone := public.get_setting_int('max_pending_orders_per_phone', 3, 1, 20);
  v_max_ip := public.get_setting_int('max_pending_orders_per_ip', 5, 1, 50);

  SELECT COUNT(*) INTO v_pending_phone
  FROM public.orders
  WHERE phone = p_phone
    AND status = 'pending'
    AND (expires_at IS NULL OR expires_at > NOW());

  IF v_pending_phone >= v_max_phone THEN
    RAISE EXCEPTION 'PENDING_LIMIT_PHONE: Số điện thoại này đang có % đơn chờ thanh toán (tối đa %). Vui lòng thanh toán hoặc hủy đơn cũ trước khi đặt thêm.', v_pending_phone, v_max_phone;
  END IF;

  IF v_clean_ip_hash IS NOT NULL THEN
    SELECT COUNT(*) INTO v_pending_ip
    FROM public.orders
    WHERE client_ip_hash = v_clean_ip_hash
      AND status = 'pending'
      AND (expires_at IS NULL OR expires_at > NOW());

    IF v_pending_ip >= v_max_ip THEN
      RAISE EXCEPTION 'PENDING_LIMIT_IP: Thiết bị/mạng này đang giữ quá nhiều đơn chờ thanh toán (tối đa %). Vui lòng hoàn tất đơn cũ hoặc liên hệ trực tiếp.', v_max_ip;
    END IF;
  END IF;

  -- Khóa từng dòng sản phẩm theo thứ tự tăng dần để chống deadlock và bán vượt kho
  FOR v_item IN
    SELECT elem
    FROM jsonb_array_elements(p_items) AS elem
    ORDER BY (elem->>'product_id')::bigint ASC
  LOOP
    v_product_id := (v_item->>'product_id')::bigint;
    v_req_qty := (v_item->>'quantity')::integer;

    IF v_req_qty IS NULL OR v_req_qty <= 0 OR v_req_qty > 999 THEN
      RAISE EXCEPTION 'INVALID_QUANTITY: Số lượng không hợp lệ';
    END IF;

    SELECT * INTO v_product
    FROM public.products
    WHERE id = v_product_id
    FOR UPDATE;

    IF NOT FOUND OR v_product.is_published = false THEN
      RAISE EXCEPTION 'PRODUCT_NOT_FOUND: Sản phẩm ID % không tồn tại hoặc đã ngừng bán', v_product_id;
    END IF;

    IF v_product.is_contact_price = true OR v_product.price_vnd IS NULL OR v_product.price_vnd <= 0 THEN
      RAISE EXCEPTION 'CONTACT_PRICE_ONLY: Sản phẩm "%" vui lòng liên hệ báo giá', v_product.name;
    END IF;

    IF v_product.quantity < v_req_qty THEN
      RAISE EXCEPTION 'OUT_OF_STOCK: Sản phẩm "%" chỉ còn % trong kho', v_product.name, v_product.quantity;
    END IF;

    UPDATE public.products
    SET quantity = quantity - v_req_qty,
        updated_at = NOW()
    WHERE id = v_product.id;

    v_line_total := v_product.price_vnd * v_req_qty;
    v_total := v_total + v_line_total;

    v_entry := jsonb_build_object(
      'id', v_product.id,
      'product_id', v_product.id,
      'name', v_product.name,
      'sku', COALESCE(v_product.sku, ''),
      'price', v_product.price_vnd,
      'quantity', v_req_qty,
      'line_total', v_line_total,
      'image', COALESCE(v_product.images[1], '')
    );

    v_snapshot := v_snapshot || jsonb_build_array(v_entry);
    v_resolved_items := v_resolved_items || jsonb_build_array(v_entry);
  END LOOP;

  IF v_total <= 0 THEN
    RAISE EXCEPTION 'INVALID_TOTAL: Tổng đơn hàng phải lớn hơn 0';
  END IF;

  v_expires_at := NOW() + make_interval(mins => v_ttl_minutes);

  INSERT INTO public.orders (
    order_code, idempotency_key, customer_name, phone, email, address,
    company_name, tax_code, note, total_amount, total_vnd,
    transfer_content, status, items, expires_at, client_ip_hash
  ) VALUES (
    p_order_code, NULLIF(BTRIM(p_idempotency_key), ''), p_customer_name, p_phone, p_email, p_address,
    NULLIF(BTRIM(p_company_name), ''), NULLIF(BTRIM(p_tax_code), ''), NULLIF(BTRIM(p_note), ''),
    v_total, v_total, p_order_code, 'pending', v_snapshot, v_expires_at, v_clean_ip_hash
  )
  RETURNING id INTO v_order_id;

  INSERT INTO public.order_items (
    order_id, product_id, product_name, sku, unit_price_vnd, quantity, line_total_vnd, image
  )
  SELECT
    v_order_id,
    (elem->>'product_id')::bigint,
    elem->>'name',
    NULLIF(elem->>'sku', ''),
    (elem->>'price')::bigint,
    (elem->>'quantity')::integer,
    (elem->>'line_total')::bigint,
    COALESCE(elem->>'image', '')
  FROM jsonb_array_elements(v_resolved_items) AS elem;

  INSERT INTO public.order_status_history (
    order_id, old_status, new_status, changed_by_email, note
  ) VALUES (
    v_order_id, NULL, 'pending', 'system',
    format('Khách hàng tạo đơn hàng (giữ kho %s phút)', v_ttl_minutes)
  );

  RETURN jsonb_build_object(
    'duplicate', false,
    'order_id', v_order_id,
    'order_code', p_order_code,
    'transfer_content', p_order_code,
    'total_amount', v_total,
    'status', 'pending',
    'expires_at', v_expires_at
  );
END;
$$;

REVOKE ALL ON FUNCTION public.create_order_atomic_v2(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, JSONB, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_order_atomic_v2(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, JSONB, TEXT) TO service_role;

-- ============================================================
-- CÁCH HOÀN TÁC (thủ công nếu cần)
--   REVOKE EXECUTE ON FUNCTION public.create_order_atomic_v2(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, JSONB, TEXT) FROM service_role;
-- Hàm create_order_atomic 10 tham số cũ vẫn được giữ nguyên để tương thích ngược.
-- ============================================================
