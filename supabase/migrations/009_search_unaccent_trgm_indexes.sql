-- ============================================================
-- MIGRATION 009: TÌM KIẾM KHÔNG DẤU (unaccent + pg_trgm) & INDEX PHÂN TRANG
-- Dự án: N.A.T Automation (Phần 2/10 — Dữ liệu nhiều và cache)
--
-- CAM KẾT AN TOÀN:
-- - Chỉ thêm extension, hàm, cột search_text, trigger và index.
-- - Không DROP TABLE, không TRUNCATE, không DELETE dữ liệu.
-- - Idempotent: chạy lại nhiều lần không lỗi.
-- - KHÔNG tự chạy trên database thật; backup trước khi áp dụng.
-- ============================================================

-- 1. Bật extension tìm kiếm không dấu và trigram
CREATE EXTENSION IF NOT EXISTS unaccent;
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- 2. Tạo hàm immutable public.nat_unaccent(text) tương thích cả schema extensions & public
DO $$
DECLARE
  v_unaccent_schema TEXT;
  v_dict_ref TEXT;
BEGIN
  SELECT n.nspname
  INTO v_unaccent_schema
  FROM pg_proc p
  JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE p.proname = 'unaccent'
    AND p.pronargs = 1
  ORDER BY CASE WHEN n.nspname = 'extensions' THEN 0 WHEN n.nspname = 'public' THEN 1 ELSE 2 END
  LIMIT 1;

  IF v_unaccent_schema IS NULL THEN
    RAISE EXCEPTION 'Extension unaccent chưa khả dụng trong database.';
  END IF;

  v_dict_ref := quote_literal(v_unaccent_schema || '.unaccent');

  EXECUTE format(
    $fn$
    CREATE OR REPLACE FUNCTION public.nat_unaccent(p_text TEXT)
    RETURNS TEXT
    LANGUAGE sql
    IMMUTABLE
    PARALLEL SAFE
    SET search_path = ''
    AS $body$
      SELECT lower(
        translate(
          %I.unaccent(%s::regdictionary, COALESCE(p_text, '')),
          'đĐ',
          'dD'
        )
      );
    $body$;
    $fn$,
    v_unaccent_schema,
    v_dict_ref
  );
END $$;

-- 3. Cột search_text chuẩn hóa không dấu cho products & trigger tự cập nhật
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS search_text TEXT NOT NULL DEFAULT '';

CREATE OR REPLACE FUNCTION public.build_product_search_text(
  p_name TEXT,
  p_sku TEXT,
  p_description TEXT,
  p_specs JSONB
)
RETURNS TEXT
LANGUAGE plpgsql
IMMUTABLE
SET search_path = ''
AS $$
DECLARE
  v_specs_text TEXT := '';
BEGIN
  IF p_specs IS NOT NULL AND jsonb_typeof(p_specs) = 'array' THEN
    SELECT COALESCE(
      string_agg(
        COALESCE(elem->>'label', '') || ' ' || COALESCE(elem->>'value', ''),
        ' '
      ),
      ''
    )
    INTO v_specs_text
    FROM jsonb_array_elements(p_specs) AS elem;
  END IF;

  RETURN btrim(
    regexp_replace(
      public.nat_unaccent(
        COALESCE(p_name, '') || ' ' ||
        COALESCE(p_sku, '') || ' ' ||
        COALESCE(p_description, '') || ' ' ||
        v_specs_text
      ),
      '\s+',
      ' ',
      'g'
    )
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.sync_product_search_text()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  NEW.search_text := public.build_product_search_text(
    NEW.name,
    NEW.sku,
    NEW.description,
    NEW.specs
  );
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_products_search_text ON public.products;
CREATE TRIGGER trg_products_search_text
  BEFORE INSERT OR UPDATE OF name, sku, description, specs
  ON public.products
  FOR EACH ROW
  EXECUTE FUNCTION public.sync_product_search_text();

-- Backfill idempotent cho các sản phẩm cũ chưa có search_text
UPDATE public.products
SET search_text = public.build_product_search_text(name, sku, description, specs)
WHERE search_text = ''
  AND (
    COALESCE(name, '') <> ''
    OR COALESCE(sku, '') <> ''
    OR COALESCE(description, '') <> ''
  );

-- 4. Cột search_text chuẩn hóa không dấu cho posts & trigger tự cập nhật
ALTER TABLE public.posts ADD COLUMN IF NOT EXISTS search_text TEXT NOT NULL DEFAULT '';

CREATE OR REPLACE FUNCTION public.build_post_search_text(
  p_title TEXT,
  p_excerpt TEXT,
  p_meta_description TEXT,
  p_slug TEXT
)
RETURNS TEXT
LANGUAGE sql
IMMUTABLE
PARALLEL SAFE
SET search_path = ''
AS $$
  SELECT btrim(
    regexp_replace(
      public.nat_unaccent(
        COALESCE(p_title, '') || ' ' ||
        COALESCE(p_excerpt, '') || ' ' ||
        COALESCE(p_meta_description, '') || ' ' ||
        replace(COALESCE(p_slug, ''), '-', ' ')
      ),
      '\s+',
      ' ',
      'g'
    )
  );
$$;

CREATE OR REPLACE FUNCTION public.sync_post_search_text()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  NEW.search_text := public.build_post_search_text(
    NEW.title,
    NEW.excerpt,
    NEW.meta_description,
    NEW.slug
  );
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_posts_search_text ON public.posts;
CREATE TRIGGER trg_posts_search_text
  BEFORE INSERT OR UPDATE OF title, excerpt, meta_description, slug
  ON public.posts
  FOR EACH ROW
  EXECUTE FUNCTION public.sync_post_search_text();

-- Backfill idempotent cho các bài viết cũ chưa có search_text
UPDATE public.posts
SET search_text = public.build_post_search_text(title, excerpt, meta_description, slug)
WHERE search_text = ''
  AND (
    COALESCE(title, '') <> ''
    OR COALESCE(excerpt, '') <> ''
    OR COALESCE(meta_description, '') <> ''
  );

-- 5. GIN trigram indexes cho tìm kiếm ILIKE '%token%' nhanh trên hàng nghìn dòng
CREATE INDEX IF NOT EXISTS idx_products_search_trgm
  ON public.products USING gin (search_text gin_trgm_ops);

CREATE INDEX IF NOT EXISTS idx_posts_search_trgm
  ON public.posts USING gin (search_text gin_trgm_ops);

-- 6. B-tree composite indexes cho phân trang, sắp xếp và sitemap (có tie-breaker id)
CREATE INDEX IF NOT EXISTS idx_products_pub_cat_created_id
  ON public.products(category, created_at DESC, id DESC)
  WHERE is_published = true;

CREATE INDEX IF NOT EXISTS idx_products_pub_cat_price_asc
  ON public.products(category, is_contact_price ASC, price_vnd ASC NULLS LAST, id DESC)
  WHERE is_published = true;

CREATE INDEX IF NOT EXISTS idx_products_pub_cat_price_desc
  ON public.products(category, is_contact_price ASC, price_vnd DESC NULLS LAST, id DESC)
  WHERE is_published = true;

CREATE INDEX IF NOT EXISTS idx_products_pub_cat_name_asc
  ON public.products(category, name ASC, id ASC)
  WHERE is_published = true;

CREATE INDEX IF NOT EXISTS idx_products_pub_updated_id
  ON public.products(updated_at DESC, id DESC)
  WHERE is_published = true;

CREATE INDEX IF NOT EXISTS idx_products_admin_created_id
  ON public.products(created_at DESC, id DESC);

CREATE INDEX IF NOT EXISTS idx_posts_pub_created_id
  ON public.posts(created_at DESC, id DESC)
  WHERE is_published = true;

CREATE INDEX IF NOT EXISTS idx_posts_pub_updated_id
  ON public.posts(updated_at DESC, id DESC)
  WHERE is_published = true;

CREATE INDEX IF NOT EXISTS idx_posts_admin_created_id
  ON public.posts(created_at DESC, id DESC);

CREATE INDEX IF NOT EXISTS idx_orders_created_id
  ON public.orders(created_at DESC, id DESC);

CREATE INDEX IF NOT EXISTS idx_quote_requests_created_id
  ON public.quote_requests(created_at DESC, id DESC);

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'orders' AND column_name = 'needs_attention'
  ) THEN
    CREATE INDEX IF NOT EXISTS idx_orders_needs_attention_created
      ON public.orders(needs_attention, created_at DESC, id DESC)
      WHERE needs_attention = true;
  END IF;
END $$;

-- ============================================================
-- CÁCH HOÀN TÁC (chỉ chạy thủ công khi cần rollback):
--   DROP TRIGGER IF EXISTS trg_products_search_text ON public.products;
--   DROP TRIGGER IF EXISTS trg_posts_search_text ON public.posts;
--   DROP INDEX IF EXISTS idx_products_search_trgm, idx_posts_search_trgm;
--   DROP INDEX IF EXISTS idx_products_pub_cat_created_id, idx_products_pub_cat_price_asc,
--     idx_products_pub_cat_price_desc, idx_products_pub_cat_name_asc,
--     idx_products_pub_updated_id, idx_products_admin_created_id;
--   DROP INDEX IF EXISTS idx_posts_pub_created_id, idx_posts_pub_updated_id,
--     idx_posts_admin_created_id, idx_orders_created_id, idx_quote_requests_created_id,
--     idx_orders_needs_attention_created;
--   -- Giữ lại cột search_text (hoặc chỉ bỏ nếu chắc chắn không dùng nữa) để tránh mất dữ liệu.
-- ============================================================
