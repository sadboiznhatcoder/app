-- ============================================================
-- FILE KIỂM THỬ RLS (CHẠY TRONG TRANSACTION & ROLLBACK — KHÔNG LƯU DỮ LIỆU)
-- Dự án: N.A.T Automation
-- Mục đích: Chứng minh anon và user authenticated thường KHÔNG đọc được
-- đơn hàng / yêu cầu sửa chữa, KHÔNG sửa được sản phẩm / bài viết;
-- còn admin (có mặt trong public.admins) THÌ ĐƯỢC.
--
-- Cách chạy: Dán vào Supabase Dashboard -> SQL Editor -> Run.
-- Lưu ý: Mọi thay đổi đều nằm giữa BEGIN ... ROLLBACK nên an toàn 100%.
-- ============================================================

BEGIN;

-- Tạo dữ liệu mẫu tạm thời trong transaction (sẽ bị ROLLBACK ở cuối)
INSERT INTO public.orders (
  order_code, customer_name, phone, email, address, total_amount, total_vnd, transfer_content, status
) VALUES (
  'NAT-RLSTEST1', 'Test User', '0912000001', 'test@example.com', 'Địa chỉ thử nghiệm', 100000, 100000, 'NAT-RLSTEST1', 'pending'
) ON CONFLICT (order_code) DO NOTHING;

INSERT INTO public.quote_requests (
  request_code, customer_name, phone, service_type, message, status
) VALUES (
  'BG-RLSTEST', 'Test Repair', '0912000002', 'sua-chua', 'Thử nghiệm phân quyền RLS', 'new'
) ON CONFLICT (request_code) DO NOTHING;

-- ── TEST 1: Role ANON (khách chưa đăng nhập) ─────────────────
SET LOCAL ROLE anon;

DO $$
DECLARE
  v_order_count INTEGER;
  v_quote_count INTEGER;
  v_blocked BOOLEAN := false;
BEGIN
  SELECT COUNT(*) INTO v_order_count FROM public.orders WHERE order_code = 'NAT-RLSTEST1';
  IF v_order_count <> 0 THEN
    RAISE EXCEPTION 'FAIL: anon đọc được bảng orders (%)', v_order_count;
  END IF;

  SELECT COUNT(*) INTO v_quote_count FROM public.quote_requests WHERE request_code = 'BG-RLSTEST';
  IF v_quote_count <> 0 THEN
    RAISE EXCEPTION 'FAIL: anon đọc được bảng quote_requests (%)', v_quote_count;
  END IF;

  BEGIN
    INSERT INTO public.posts (title, slug, content) VALUES ('Hacked', 'hacked-rls-test', 'hacked');
  EXCEPTION WHEN insufficient_privilege THEN
    v_blocked := true;
  END;
  IF NOT v_blocked THEN
    RAISE EXCEPTION 'FAIL: anon ghi được vào bảng posts!';
  END IF;

  v_blocked := false;
  BEGIN
    INSERT INTO public.products (name, slug, category, quantity) VALUES ('Hacked', 'hacked-prod-test', 'linh-kien', 1);
  EXCEPTION WHEN insufficient_privilege THEN
    v_blocked := true;
  END;
  IF NOT v_blocked THEN
    RAISE EXCEPTION 'FAIL: anon ghi được vào bảng products!';
  END IF;

  RAISE NOTICE 'PASS [TEST 1 - anon]: bị chặn đúng ở orders, quote_requests, posts, products.';
END $$;

-- ── TEST 2: Role AUTHENTICATED thường (KHÔNG nằm trong public.admins) ──
RESET ROLE;
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claim.sub" = '00000000-0000-0000-0000-000000000099';

DO $$
DECLARE
  v_order_count INTEGER;
  v_quote_count INTEGER;
  v_blocked BOOLEAN := false;
BEGIN
  SELECT COUNT(*) INTO v_order_count FROM public.orders WHERE order_code = 'NAT-RLSTEST1';
  IF v_order_count <> 0 THEN
    RAISE EXCEPTION 'FAIL: user authenticated thường đọc được bảng orders (%)', v_order_count;
  END IF;

  SELECT COUNT(*) INTO v_quote_count FROM public.quote_requests WHERE request_code = 'BG-RLSTEST';
  IF v_quote_count <> 0 THEN
    RAISE EXCEPTION 'FAIL: user authenticated thường đọc được bảng quote_requests (%)', v_quote_count;
  END IF;

  BEGIN
    INSERT INTO public.products (name, slug, category, quantity) VALUES ('HackedAuth', 'hacked-auth-prod', 'linh-kien', 1);
  EXCEPTION WHEN insufficient_privilege THEN
    v_blocked := true;
  END;
  IF NOT v_blocked THEN
    RAISE EXCEPTION 'FAIL: user authenticated thường ghi được vào bảng products!';
  END IF;

  RAISE NOTICE 'PASS [TEST 2 - authenticated thường]: bị chặn đúng ở orders, quote_requests, products.';
END $$;

-- ── TEST 3: ADMIN thực sự (lấy user_id đầu tiên từ public.admins nếu có) ──
RESET ROLE;
DO $$
DECLARE
  v_admin_uid UUID;
  v_order_count INTEGER;
BEGIN
  SELECT user_id INTO v_admin_uid FROM public.admins WHERE is_active = true LIMIT 1;
  IF v_admin_uid IS NULL THEN
    RAISE NOTICE 'SKIP [TEST 3 - admin]: chưa có dòng nào trong public.admins. Hãy tạo user Auth và thêm vào public.admins trước.';
    RETURN;
  END IF;

  PERFORM set_config('request.jwt.claim.sub', v_admin_uid::text, true);
  SET LOCAL ROLE authenticated;

  SELECT COUNT(*) INTO v_order_count FROM public.orders WHERE order_code = 'NAT-RLSTEST1';
  IF v_order_count <> 1 THEN
    RAISE EXCEPTION 'FAIL: admin không đọc được đơn hàng (%)', v_order_count;
  END IF;

  RAISE NOTICE 'PASS [TEST 3 - admin]: admin đọc được orders đúng quyền.';
END $$;

ROLLBACK;
