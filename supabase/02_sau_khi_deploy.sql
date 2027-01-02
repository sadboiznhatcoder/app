-- ============================================================
-- FILE 02: CHẠY SAU KHI ĐÃ DEPLOY CODE MỚI & ĐĂNG NHẬP ADMIN OK
-- Dự án: N.A.T Automation
-- Chạy trên: Supabase Dashboard -> SQL Editor
--
-- CAM KẾT AN TOÀN:
-- - Không DROP TABLE, không TRUNCATE, không DELETE dữ liệu.
-- - Chạy lại nhiều lần không lỗi.
-- - Gỡ TOÀN BỘ policy cũ (bất kể tên) qua pg_policies trên mọi bảng
--   liên quan và trên storage.objects (chỉ các policy của bucket 'images').
-- - Sau khi chạy file này:
--   * Khách (anon) CHỈ đọc được categories active, products/posts đã công khai.
--   * Khách KHÔNG đọc/ghi trực tiếp orders, order_items, order_status_history,
--     quote_requests, rate_limits, admins.
--   * Mọi thao tác ghi sản phẩm/danh mục/bài viết/ảnh/đơn hàng chỉ cho admin
--     (trong bảng public.admins có is_active = true) hoặc service_role.
-- ============================================================

-- ────────────────────────────────────────────────────────────
-- 1. ĐẢM BẢO CẤP QUYỀN ADMIN ĐẦU TIÊN TRƯỚC KHI KHÓA RLS
-- ────────────────────────────────────────────────────────────
INSERT INTO public.admins (user_id, email, role, is_active)
SELECT id, email, 'owner', true
FROM auth.users
WHERE email = 'REPLACE_WITH_ADMIN_EMAIL'
ON CONFLICT (user_id) DO UPDATE
SET role = 'owner', is_active = true, email = EXCLUDED.email;

-- ────────────────────────────────────────────────────────────
-- 2. BẬT RLS TRÊN TOÀN BỘ BẢNG PUBLIC
-- ────────────────────────────────────────────────────────────
ALTER TABLE public.admins ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.posts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_status_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quote_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rate_limits ENABLE ROW LEVEL SECURITY;

-- ────────────────────────────────────────────────────────────
-- 3. GỠ TOÀN BỘ POLICY CŨ TRÊN CÁC BẢNG LIÊN QUAN QUA pg_policies
-- ────────────────────────────────────────────────────────────
DO $$
DECLARE
  pol RECORD;
BEGIN
  FOR pol IN
    SELECT schemaname, tablename, policyname
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename IN (
        'admins',
        'categories',
        'products',
        'posts',
        'orders',
        'order_items',
        'order_status_history',
        'quote_requests',
        'rate_limits'
      )
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON %I.%I', pol.policyname, pol.schemaname, pol.tablename);
  END LOOP;
END $$;

-- ────────────────────────────────────────────────────────────
-- 4. GỠ TOÀN BỘ POLICY CŨ TRÊN storage.objects LIÊN QUAN BUCKET 'images'
-- ────────────────────────────────────────────────────────────
DO $$
DECLARE
  pol RECORD;
BEGIN
  FOR pol IN
    SELECT policyname
    FROM pg_policies
    WHERE schemaname = 'storage'
      AND tablename = 'objects'
      AND (
        COALESCE(qual, '') ILIKE '%images%'
        OR COALESCE(with_check, '') ILIKE '%images%'
        OR policyname ILIKE '%images%'
      )
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON storage.objects', pol.policyname);
  END LOOP;
END $$;

-- ────────────────────────────────────────────────────────────
-- 5. TẠO POLICY MỚI CHUẨN BẢO MẬT
-- ────────────────────────────────────────────────────────────

-- 5a. ADMINS: Chỉ user tự xem trạng thái của chính mình hoặc service_role quản lý
CREATE POLICY "admins_self_select"
  ON public.admins FOR SELECT
  TO authenticated
  USING (user_id = auth.uid() OR public.is_admin());

CREATE POLICY "admins_service_all"
  ON public.admins FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

-- 5b. CATEGORIES: Public chỉ đọc danh mục đang bật; Admin/service_role toàn quyền
CREATE POLICY "categories_public_select"
  ON public.categories FOR SELECT
  TO anon, authenticated
  USING (is_active = true OR public.is_admin());

CREATE POLICY "categories_admin_insert"
  ON public.categories FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin());

CREATE POLICY "categories_admin_update"
  ON public.categories FOR UPDATE
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

CREATE POLICY "categories_admin_delete"
  ON public.categories FOR DELETE
  TO authenticated
  USING (public.is_admin());

CREATE POLICY "categories_service_all"
  ON public.categories FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

-- 5c. PRODUCTS: Public chỉ đọc sản phẩm đã công khai; Admin/service_role toàn quyền
CREATE POLICY "products_public_select"
  ON public.products FOR SELECT
  TO anon, authenticated
  USING (is_published = true OR public.is_admin());

CREATE POLICY "products_admin_insert"
  ON public.products FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin());

CREATE POLICY "products_admin_update"
  ON public.products FOR UPDATE
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

CREATE POLICY "products_admin_delete"
  ON public.products FOR DELETE
  TO authenticated
  USING (public.is_admin());

CREATE POLICY "products_service_all"
  ON public.products FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

-- 5d. POSTS: Public chỉ đọc bài viết đã công khai; Admin/service_role toàn quyền
CREATE POLICY "posts_public_select"
  ON public.posts FOR SELECT
  TO anon, authenticated
  USING (is_published = true OR public.is_admin());

CREATE POLICY "posts_admin_insert"
  ON public.posts FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin());

CREATE POLICY "posts_admin_update"
  ON public.posts FOR UPDATE
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

CREATE POLICY "posts_admin_delete"
  ON public.posts FOR DELETE
  TO authenticated
  USING (public.is_admin());

CREATE POLICY "posts_service_all"
  ON public.posts FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

-- 5e. ORDERS: Khách KHÔNG đọc/ghi trực tiếp. Chỉ Admin đọc/cập nhật; service_role toàn quyền.
CREATE POLICY "orders_admin_select"
  ON public.orders FOR SELECT
  TO authenticated
  USING (public.is_admin());

CREATE POLICY "orders_admin_update"
  ON public.orders FOR UPDATE
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

CREATE POLICY "orders_service_all"
  ON public.orders FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

-- 5f. ORDER_ITEMS: Chỉ Admin đọc; service_role toàn quyền
CREATE POLICY "order_items_admin_select"
  ON public.order_items FOR SELECT
  TO authenticated
  USING (public.is_admin());

CREATE POLICY "order_items_service_all"
  ON public.order_items FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

-- 5g. ORDER_STATUS_HISTORY: Chỉ Admin đọc/thêm; service_role toàn quyền
CREATE POLICY "order_status_history_admin_select"
  ON public.order_status_history FOR SELECT
  TO authenticated
  USING (public.is_admin());

CREATE POLICY "order_status_history_admin_insert"
  ON public.order_status_history FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin());

CREATE POLICY "order_status_history_service_all"
  ON public.order_status_history FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

-- 5h. QUOTE_REQUESTS: Khách gửi qua API server (service_role); chỉ Admin đọc/cập nhật
CREATE POLICY "quote_requests_admin_select"
  ON public.quote_requests FOR SELECT
  TO authenticated
  USING (public.is_admin());

CREATE POLICY "quote_requests_admin_update"
  ON public.quote_requests FOR UPDATE
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

CREATE POLICY "quote_requests_service_all"
  ON public.quote_requests FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

-- 5i. RATE_LIMITS: CHỈ service_role truy cập
CREATE POLICY "rate_limits_service_all"
  ON public.rate_limits FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

-- 5j. STORAGE BUCKET 'images': Public chỉ xem; chỉ Admin/service_role tải lên/sửa/xóa
CREATE POLICY "images_public_select"
  ON storage.objects FOR SELECT
  TO anon, authenticated
  USING (bucket_id = 'images');

CREATE POLICY "images_admin_insert"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (bucket_id = 'images' AND public.is_admin());

CREATE POLICY "images_admin_update"
  ON storage.objects FOR UPDATE
  TO authenticated
  USING (bucket_id = 'images' AND public.is_admin())
  WITH CHECK (bucket_id = 'images' AND public.is_admin());

CREATE POLICY "images_admin_delete"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (bucket_id = 'images' AND public.is_admin());

CREATE POLICY "images_service_all"
  ON storage.objects FOR ALL
  TO service_role
  USING (bucket_id = 'images')
  WITH CHECK (bucket_id = 'images');

-- ────────────────────────────────────────────────────────────
-- 6. CÂU KIỂM TRA BẢO MẬT SAU KHI CHẠY FILE 02
-- ────────────────────────────────────────────────────────────
SELECT tablename, rowsecurity
FROM pg_tables
WHERE schemaname = 'public'
  AND tablename IN (
    'admins', 'categories', 'products', 'posts',
    'orders', 'order_items', 'order_status_history',
    'quote_requests', 'rate_limits'
  )
ORDER BY tablename;

SELECT schemaname, tablename, policyname, cmd, roles, qual, with_check
FROM pg_policies
WHERE (schemaname = 'public' AND tablename IN (
  'admins', 'categories', 'products', 'posts',
  'orders', 'order_items', 'order_status_history',
  'quote_requests', 'rate_limits'
))
OR (schemaname = 'storage' AND tablename = 'objects' AND (
  COALESCE(qual, '') ILIKE '%images%' OR COALESCE(with_check, '') ILIKE '%images%'
))
ORDER BY schemaname, tablename, policyname;

SELECT a.user_id, a.email, a.role, a.is_active
FROM public.admins a
JOIN auth.users u ON u.id = a.user_id
WHERE a.email = 'minhnhat1234depjai@gmail.com';
