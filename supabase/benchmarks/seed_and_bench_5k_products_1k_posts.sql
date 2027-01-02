-- ============================================================
-- BENCHMARK DỮ LIỆU GIẢ: 5.000 SẢN PHẨM & 1.000 BÀI VIẾT
-- Dự án: N.A.T Automation (Phần 02/10 — Dữ liệu nhiều và cache)
--
-- CẢNH BÁO QUAN TRỌNG:
-- - CHỈ CHẠY TRÊN DATABASE THỬ / BẢN SAO ĐỘC LẬP!
-- - TUYỆT ĐỐI KHÔNG CHẠY TRÊN DATABASE THẬT (PRODUCTION)!
-- - Yêu cầu đã áp dụng migration 009_search_unaccent_trgm_indexes.sql.
-- - Toàn bộ script nằm trong BEGIN ... ROLLBACK để không lưu dữ liệu giả.
-- - Mục tiêu: truy vấn danh sách & tìm kiếm đạt p95 < 200 ms.
-- ============================================================

BEGIN;

-- 1. Kiểm tra đã có migration 009 chưa (dừng an toàn nếu thiếu)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'products' AND column_name = 'search_text'
  ) THEN
    RAISE EXCEPTION 'Thiếu cột products.search_text — hãy chạy migration 009 trên DB thử trước.';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'posts' AND column_name = 'search_text'
  ) THEN
    RAISE EXCEPTION 'Thiếu cột posts.search_text — hãy chạy migration 009 trên DB thử trước.';
  END IF;
END $$;

-- 2. Sinh 5.000 sản phẩm giả (đa dạng nhóm, tồn kho, giá VND nguyên, tiếng Việt có dấu & đ/Đ)
INSERT INTO public.products (
  name,
  slug,
  sku,
  category,
  description,
  specs,
  price_vnd,
  is_contact_price,
  price,
  quantity,
  images,
  is_published,
  is_featured,
  created_at,
  updated_at
)
SELECT
  (CASE (g % 5)
    WHEN 0 THEN 'Động cơ Servo Fanuc Alpha iS '
    WHEN 1 THEN 'Biến tần Mitsubishi FR-A840 '
    WHEN 2 THEN 'Cảm biến tiệm cận Omron E2E '
    WHEN 3 THEN 'Máy phay CNC trung tâm gia công '
    ELSE 'Bộ điều khiển trục chính Spindle '
  END) || g,
  'bench-sp-' || g || '-' || substr(md5(g::text), 1, 6),
  'BENCH-SKU-' || lpad(g::text, 5, '0'),
  CASE WHEN (g % 5) = 3 THEN 'mua-ban' ELSE 'linh-kien' END,
  'Sản phẩm kiểm thử hiệu năng số ' || g || ' chuyên dùng cho máy CNC công nghiệp, hỗ trợ lắp đặt và bảo dưỡng.',
  jsonb_build_array(
    jsonb_build_object('label', 'Điện áp', 'value', CASE WHEN g % 2 = 0 THEN '220V' ELSE '380V 3 pha' END),
    jsonb_build_object('label', 'Hãng', 'value', CASE g % 4 WHEN 0 THEN 'Fanuc' WHEN 1 THEN 'Mitsubishi' WHEN 2 THEN 'Omron' ELSE 'Yaskawa' END)
  ),
  CASE WHEN g % 7 = 0 THEN NULL ELSE (500000 + (g % 500) * 150000) END,
  (g % 7 = 0),
  CASE WHEN g % 7 = 0 THEN 'Liên hệ' ELSE (500000 + (g % 500) * 150000)::text END,
  (g % 40),
  '[]'::jsonb,
  (g % 20 <> 0),
  (g % 25 = 0),
  now() - ((g % 365) || ' days')::interval - ((g % 1440) || ' minutes')::interval,
  now() - ((g % 180) || ' days')::interval
FROM generate_series(1, 5000) AS g;

-- 3. Sinh 1.000 bài viết giả (mã lỗi CNC, sửa chữa biến tần, bảo dưỡng định kỳ)
INSERT INTO public.posts (
  title,
  slug,
  content,
  excerpt,
  meta_description,
  category,
  image,
  is_published,
  created_at,
  updated_at
)
SELECT
  (CASE (g % 4)
    WHEN 0 THEN 'Hướng dẫn xử lý mã lỗi Alarm SV' || (400 + (g % 99)) || ' trên máy CNC Fanuc (bài '
    WHEN 1 THEN 'Cách kiểm tra biến tần báo quá dòng OC' || (g % 20) || ' tại xưởng (bài '
    WHEN 2 THEN 'Quy trình bảo dưỡng động cơ Servo định kỳ (bài '
    ELSE 'Chẩn đoán lỗi bộ nguồn điều khiển trục chính (bài '
  END) || g || ')',
  'bench-bv-' || g || '-' || substr(md5(('post-' || g)::text), 1, 6),
  '<p>Nội dung kiểm thử hiệu năng số ' || g || ' cho hệ thống kiến thức kỹ thuật N.A.T Automation.</p>',
  'Tóm tắt hướng dẫn kiểm tra lỗi máy CNC số ' || g,
  'Hướng dẫn kỹ thuật xử lý lỗi CNC và biến tần số ' || g,
  'kien-thuc',
  '',
  (g % 15 <> 0),
  now() - ((g % 365) || ' days')::interval - ((g % 720) || ' minutes')::interval,
  now() - ((g % 120) || ' days')::interval
FROM generate_series(1, 1000) AS g;

-- 4. Cập nhật thống kê planner trên bản sao thử nghiệm
ANALYZE public.products;
ANALYZE public.posts;

-- 5. Đo p50 / p95 / max (20 lượt mỗi truy vấn, mục tiêu p95 < 200 ms)
CREATE OR REPLACE FUNCTION pg_temp.nat_bench_report(p_label TEXT, p_times DOUBLE PRECISION[])
RETURNS void
LANGUAGE plpgsql
AS $$
DECLARE
  v_p50 DOUBLE PRECISION;
  v_p95 DOUBLE PRECISION;
  v_max DOUBLE PRECISION;
BEGIN
  SELECT
    percentile_cont(0.50) WITHIN GROUP (ORDER BY x),
    percentile_cont(0.95) WITHIN GROUP (ORDER BY x),
    max(x)
  INTO v_p50, v_p95, v_max
  FROM unnest(p_times) AS x;
  RAISE NOTICE '[BENCH] % | p50=% ms | p95=% ms | max=% ms | %',
    p_label,
    round(v_p50::numeric, 2),
    round(v_p95::numeric, 2),
    round(v_max::numeric, 2),
    CASE WHEN v_p95 < 200 THEN 'PASS (<200ms)' ELSE 'SLOW (>=200ms)' END;
END;
$$;

DO $$
DECLARE
  i INT;
  t0 TIMESTAMPTZ;
  ms DOUBLE PRECISION;
  arr DOUBLE PRECISION[];
  v_cnt BIGINT;
BEGIN
  -- Q1: /linh-kien trang 1 (12 dòng, mới nhất, cột thẻ sản phẩm)
  arr := '{}';
  FOR i IN 1..20 LOOP
    t0 := clock_timestamp();
    PERFORM id, name, slug, sku, category, category_id, price_vnd, is_contact_price, price, quantity, images, is_published, is_featured, created_at
    FROM public.products
    WHERE is_published = true AND category = 'linh-kien'
    ORDER BY created_at DESC, id DESC
    LIMIT 12 OFFSET 0;
    ms := EXTRACT(epoch FROM (clock_timestamp() - t0)) * 1000;
    arr := array_append(arr, ms);
  END LOOP;
  PERFORM pg_temp.nat_bench_report('Q1 linh-kien page 1 (newest)', arr);

  -- Q2: /linh-kien trang 100 (phân trang sâu)
  arr := '{}';
  FOR i IN 1..20 LOOP
    t0 := clock_timestamp();
    PERFORM id, name, slug, sku, category, price_vnd, is_contact_price, quantity, created_at
    FROM public.products
    WHERE is_published = true AND category = 'linh-kien'
    ORDER BY created_at DESC, id DESC
    LIMIT 12 OFFSET 1188;
    ms := EXTRACT(epoch FROM (clock_timestamp() - t0)) * 1000;
    arr := array_append(arr, ms);
  END LOOP;
  PERFORM pg_temp.nat_bench_report('Q2 linh-kien page 100 (OFFSET 1188)', arr);

  -- Q3: Sắp xếp giá tăng dần (bỏ liên hệ xuống cuối)
  arr := '{}';
  FOR i IN 1..20 LOOP
    t0 := clock_timestamp();
    PERFORM id, name, slug, price_vnd, is_contact_price
    FROM public.products
    WHERE is_published = true AND category = 'linh-kien'
    ORDER BY is_contact_price ASC, price_vnd ASC NULLS LAST, id DESC
    LIMIT 12 OFFSET 0;
    ms := EXTRACT(epoch FROM (clock_timestamp() - t0)) * 1000;
    arr := array_append(arr, ms);
  END LOOP;
  PERFORM pg_temp.nat_bench_report('Q3 linh-kien price-asc', arr);

  -- Q4: Tìm kiếm không dấu nhiều từ (GIN trigram)
  arr := '{}';
  FOR i IN 1..20 LOOP
    t0 := clock_timestamp();
    SELECT count(*) INTO v_cnt
    FROM public.products
    WHERE is_published = true
      AND search_text ILIKE '%dong%'
      AND search_text ILIKE '%servo%';
    PERFORM id, name, slug, sku, price_vnd
    FROM public.products
    WHERE is_published = true
      AND search_text ILIKE '%dong%'
      AND search_text ILIKE '%servo%'
    ORDER BY created_at DESC, id DESC
    LIMIT 12 OFFSET 0;
    ms := EXTRACT(epoch FROM (clock_timestamp() - t0)) * 1000;
    arr := array_append(arr, ms);
  END LOOP;
  PERFORM pg_temp.nat_bench_report('Q4 products search "dong servo" + count', arr);

  -- Q5: /kien-thuc tìm kiếm không dấu + count
  arr := '{}';
  FOR i IN 1..20 LOOP
    t0 := clock_timestamp();
    SELECT count(*) INTO v_cnt
    FROM public.posts
    WHERE is_published = true
      AND search_text ILIKE '%bien%'
      AND search_text ILIKE '%tan%';
    PERFORM id, title, slug, excerpt, created_at
    FROM public.posts
    WHERE is_published = true
      AND search_text ILIKE '%bien%'
      AND search_text ILIKE '%tan%'
    ORDER BY created_at DESC, id DESC
    LIMIT 12 OFFSET 0;
    ms := EXTRACT(epoch FROM (clock_timestamp() - t0)) * 1000;
    arr := array_append(arr, ms);
  END LOOP;
  PERFORM pg_temp.nat_bench_report('Q5 posts search "bien tan" + count', arr);

  -- Q6: Sitemap batch 1.000 slug sản phẩm
  arr := '{}';
  FOR i IN 1..20 LOOP
    t0 := clock_timestamp();
    PERFORM slug, updated_at
    FROM public.products
    WHERE is_published = true
    ORDER BY updated_at DESC, id DESC
    LIMIT 1000 OFFSET 0;
    ms := EXTRACT(epoch FROM (clock_timestamp() - t0)) * 1000;
    arr := array_append(arr, ms);
  END LOOP;
  PERFORM pg_temp.nat_bench_report('Q6 sitemap products batch 1000', arr);
END $$;

-- 6. In kế hoạch thực thi để xác nhận index được sử dụng (GIN / B-tree)
EXPLAIN (ANALYZE, BUFFERS)
SELECT id, name, slug, sku, category, price_vnd, is_contact_price, quantity, created_at
FROM public.products
WHERE is_published = true
  AND search_text ILIKE '%dong%'
  AND search_text ILIKE '%servo%'
ORDER BY created_at DESC, id DESC
LIMIT 12 OFFSET 0;

EXPLAIN (ANALYZE, BUFFERS)
SELECT id, title, slug, excerpt, created_at
FROM public.posts
WHERE is_published = true
  AND search_text ILIKE '%bien%'
  AND search_text ILIKE '%tan%'
ORDER BY created_at DESC, id DESC
LIMIT 12 OFFSET 0;

-- Tự động hoàn tác toàn bộ 5.000 sản phẩm + 1.000 bài viết giả
ROLLBACK;
