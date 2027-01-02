# TIẾN ĐỘ NÂNG CẤP 10 PHẦN — N.A.T Automation

Cập nhật lần cuối: Hoàn tất 10/10 phần (60/60 bước) và kiểm chứng tổng thể cuối cùng.
Lưu ý môi trường: Container không có `.git` (chưa tạo nhánh/commit/PR được) và không nối PostgreSQL/Supabase thật.

## Tổng quan 10 phần
1. **[x] Phần 01 — Vá lỗi kho và bảo mật** *(đã hoàn tất cả 6 bước & kiểm chứng build/lint/test/typecheck/audit)*
2. **[x] Phần 02 — Dữ liệu nhiều và cache** *(đã hoàn tất cả 6 bước & kiểm chứng build/lint/test/typecheck/audit)*
3. **[x] Phần 03 — Phản hồi tức thì, ảnh, chuyển động** *(đã hoàn tất cả 6 bước & kiểm chứng build/lint/test/typecheck/audit)*
4. **[x] Phần 04 — Header, menu 3 gạch, giao diện khách** *(đã hoàn tất cả 6 bước & kiểm chứng build/lint/test/typecheck/audit)*
5. **[x] Phần 05 — Admin: phân quyền, tổng quan, đơn hàng** *(đã hoàn tất cả 6 bước & kiểm chứng build/lint/test/typecheck/audit)*
6. **[x] Phần 06 — Admin: kho và khách hàng** *(đã hoàn tất cả 6 bước & kiểm chứng build/lint/test/typecheck/audit)*
7. **[x] Phần 07 — Admin: báo giá, sửa chữa, nội dung, Excel** *(đã hoàn tất cả 6 bước & kiểm chứng build/lint/test/typecheck/audit)*
8. **[x] Phần 08 — Mã chứng từ và thuế** *(đã hoàn tất cả 6 bước & kiểm chứng build/lint/test/typecheck/audit)*
9. **[x] Phần 09 — Hóa đơn điện tử, kế toán, pháp lý** *(đã hoàn tất cả 6 bước & kiểm chứng build/lint/test/typecheck/audit; tự tắt & báo "chưa cấu hình" khi thiếu Resend/Telegram/HĐĐT, không bịa MST/ĐKKD)*
10. **[x] Phần 10 — SEO và kiểm thử cuối** *(đã hoàn tất cả 6 bước & kiểm chứng build/lint/test/typecheck/audit — xong 10/10 phần)*

*(Để sau theo yêu cầu: AI chẩn đoán video/âm thanh, xem 3D, định vị thợ GPS, thu cũ đổi mới AI, ký hợp đồng số.)*

---

## Phần 01 — Vá lỗi kho và bảo mật (6 bước)
- [x] **Bước 1 — Quét rò rỉ thông tin nhạy cảm & danh sách xoay vòng khóa**:
  - Đã quét `docs/` và `supabase/` (`CLEAN_SCAN`: không còn mật khẩu cứng, email cá nhân hay mã Formspree cũ).
  - Xác nhận đủ bộ file Phần 01 hiện có: migrations `004`–`008`, `components/orders/OrderExpiryCountdown.tsx`, `components/admin/{OrderLifecycleControls,OrderSettingsPanel,StockReturnSection}.tsx`, `tests/orders-inventory.test.ts`.
  - Việc chủ repo phải đổi do lịch sử git cũ vẫn còn lưu:
    1. Đổi mật khẩu admin Supabase Auth (không dùng lại mật khẩu cũ) và bật MFA.
    2. Xoay vòng `SUPABASE_SERVICE_ROLE_KEY`, `GROQ_API_KEY`, `GEMINI_API_KEY`, `RESEND_API_KEY`, `TELEGRAM_BOT_TOKEN` nếu từng lộ trong git/`.env`.
    3. Thay `ADMIN_SESSION_SECRET` (nếu còn dùng ở nơi khác) và tắt form Formspree cũ.
    4. Xoá lịch sử git nhạy cảm (chuyển repo sang private hoặc dùng `git filter-repo` / BFG) và thu hồi token GitHub/Vercel cũ.
- [x] **Bước 2 — Rà soát migrations `004`–`007` (khóa đơn, hoàn kho 1 lần, máy trạng thái, `pg_cron`)**:
  - `004`: bảng `app_settings` (mặc định 45 phút, tối đa 3 đơn pending/SĐT, 5/IP hash), cột `expires_at`/`cancelled_at`/`restocked_at`/`refund_reason`/`needs_attention`/`client_ip_hash`, partial indexes, bảng `stock_returns` & `stock_return_items`, RLS bật đủ, có hướng dẫn hoàn tác.
  - `005`: `create_order_atomic_v2` dùng `pg_advisory_xact_lock` theo SĐT & IP hash, khóa dòng sản phẩm theo `product_id ASC` chống deadlock, kiểm tra tồn & idempotency key, chỉ `service_role` gọi được, `SET search_path = ''`. *(Lưu ý nhỏ: cần kiểm tra chuẩn hóa `p_phone` ở `/api/orders` trong Bước 3 để không lách hạn mức bằng dấu cách/chấm hoặc `+84`.)*
  - `006`: `transition_order_status_atomic` khóa đơn `FOR UPDATE`, kiểm tra đúng luồng (`pending -> paid|cancelled`, `paid -> shipped|cancelled` bắt buộc `p_refund_reason`, `shipped -> completed`), hoàn kho đúng 1 lần qua `restocked_at IS NULL`, ghi lịch sử, tiền về muộn gắn `needs_attention = true`; `expire_pending_orders()` dùng `FOR UPDATE SKIP LOCKED`, `pg_cron` chạy mỗi phút.
  - `007`: `create_stock_return_atomic` chỉ cho đơn `shipped`/`completed`, khóa đơn, chặn trả vượt số lượng đã mua, cộng kho & ghi lịch sử.
  - Xác nhận cả 4 file ≤ 250 dòng, idempotent, không `DROP TABLE`/`TRUNCATE`/`DELETE`.
- [x] **Bước 3 — Rà soát API Phần 01**:
  - `/api/orders`: đã chuẩn hóa `phone` (`normalizePhone` + `VN_PHONE_REGEX`) trước RPC chống lách hạn mức, băm IP bằng SHA-256 + prefix, trả `429` cho `PENDING_LIMIT_PHONE`/`PENDING_LIMIT_IP`, gộp sản phẩm trùng, fallback `create_order_atomic`.
  - `/api/admin/orders`: gọi `transition_order_status_atomic`, lọc & xử lý cờ `needs_attention` (tiền về muộn), kèm `stockReturns`, kiểm tra `isSameOriginRequest` + `requireAdminApi`.
  - `/api/admin/settings`: Zod khóa biên TTL 5–1440 phút (mặc định 45), giới hạn SĐT 1–20, IP 1–50.
  - `/api/admin/stock-returns`: đã vá lỗi nhỏ không trả raw DB error khi status `500`.
  - `/api/orders/lookup`: rate limit 12 lần/phút, khớp SĐT đã chuẩn hóa, không lộ email/UUID nội bộ trong lịch sử, trả `expiresAt`/`cancelledAt`.
- [x] **Bước 4 — Rà soát giao diện Phần 01**:
  - `OrderExpiryCountdown.tsx` (62 dòng): khởi tạo `null` tránh lệch hydration, `clearInterval` sạch, `tabular-nums` chống rung chữ, chỉ hiện khi đơn `pending` có `expiresAt` trên `/thanh-toan` và `/tra-cuu-don`, báo rõ khi hết hạn.
  - `OrderSettingsPanel.tsx` (123 dòng): đọc/lưu cấu hình TTL (45 phút) và giới hạn SĐT/IP, báo rõ nếu chưa chạy migration `004`.
  - `OrderLifecycleControls.tsx` (185 dòng): chỉ hiện trạng thái hợp lệ kế tiếp theo `getAllowedNextStatuses`, bắt buộc lý do hoàn tiền khi hủy `paid`, hiện hạn giữ kho/đã hoàn kho/cờ tiền về muộn (`needs_attention`) và nút gắn cờ.
  - `StockReturnSection.tsx` (133 dòng): chỉ cho lập phiếu nhập trả riêng với đơn `shipped`/`completed`, liệt kê phiếu đã lập.
  - `AdminDashboardClient.tsx`: tích hợp bộ lọc "Cần xử lý (`needsAttentionCount`)", `OrderSettingsPanel`, `OrderLifecycleControls`.
- [x] **Bước 5 — Rà soát & bổ sung kiểm thử Phần 01**:
  - `tests/orders-inventory.test.ts`: phủ đầy đủ 3 kịch bản bắt buộc (hủy hai lần hoàn kho một lần — cả tuần tự & song song; hai người mua món cuối chỉ một người được; đơn hết hạn tự hủy & hoàn kho), thêm hạn mức SĐT/IP, tiền về muộn, phiếu nhập trả, hợp đồng SQL `004`–`007`, và kiểm tra ẩn lỗi DB `500` ở `/api/admin/stock-returns`.
  - `supabase/migrations/008_inventory_verification_test.sql` (73 dòng): kiểm thử SQL chạy trực tiếp trên PostgreSQL thật trong `BEGIN ... ROLLBACK` (không làm thay đổi dữ liệu thật).
- [x] **Bước 6 — Kiểm chứng cuối Phần 01 (kết quả thật)**:
  - `bun run lint` (`eslint .`): đạt (0 lỗi, 0 cảnh báo).
  - `bun run typecheck` (`tsc --noEmit`): đạt (0 lỗi).
  - `bun test`: **24/24 đạt** (2 file, 165 ms).
  - `bun run build` (`compile_applet`): thành công.
  - `bun audit`: **0 lỗ hổng** (kiểm tra 509 gói).
  - **Chưa kiểm tra được trong container**: chạy SQL `004`–`008` và `pg_cron` trên PostgreSQL/Supabase thật; đo hiệu năng 10 Mbps / 150 ms / JS đầu ≤ 160 KB gzip / Lighthouse mobile; commit/nhánh/PR (không có `.git`).

## Ghi chú rủi ro chính (Phần 01)
- Migration `004`–`008` chưa được chạy trên PostgreSQL/Supabase thật trong container nên cần backup DB và chạy thử trên bản sao trước khi áp dụng thật.
- Do lịch sử git cũ có thể vẫn giữ mật khẩu/email/khóa cũ, chỉ xóa trong working tree là chưa đủ — chủ repo bắt buộc xoay vòng toàn bộ khóa.
- VietQR (`MB`, `86886688686686`, `N.A.T AUTOMATION`) và tiền số nguyên VND phải giữ nguyên tuyệt đối.

---

## Phần 02 — Dữ liệu nhiều và cache (6 bước)
*(Rủi ro chính: `unaccent` phụ thuộc schema `extensions`/`public`; cache tag giữ dữ liệu cũ nếu quên revalidate; script seed 5.000/1.000 tuyệt đối không chạy trên DB thật.)*
- [x] **Bước 1 — Nền tảng SQL index & hệ thống cache tag**:
  - Xác nhận migration `supabase/migrations/009_search_unaccent_trgm_indexes.sql` đã có sẵn (`unaccent` + `pg_trgm`, `public.nat_unaccent` immutable xử lý `đ/Đ`, cột/trigger `search_text` cho `products`/`posts`, GIN trigram & B-tree index phân trang/sitemap).
  - Kiểm tra chữ ký `revalidateTag(tag, profile)` của Next.js `16.5.3` và tạo `lib/cache-tags.ts` (`{ expire: 0 }` để admin lưu là làm mới ngay).
- [x] **Bước 2 — Chuyển `lib/catalog.ts` xuống PostgreSQL & cache theo tag**:
  - Tách `lib/catalog-query.ts` (pure helpers: `sanitizeSearchQuery`, `escapeLikePattern`, `tokenizeUnaccentSearch`, `normalizePagination`, `buildPaginatedResult`, `PRODUCT_CARD_COLUMNS` bỏ `description`/`specs` nặng ở trang danh sách).
  - Cập nhật `lib/catalog.ts` (bỏ `.limit(200)` & JS filter/sort/paginate): dùng `{ count: "exact" }`, `.range(from, to)`, `search_text` `.ilike()` (có fallback an toàn nếu chưa chạy `009`), sort có tie-breaker `id`, bọc `unstable_cache` theo tag (`products`, `products:group:*`, `product:<slug>`, `categories`, `posts`, `post:<slug>`, `sitemap`).
  - `getAllPublicSlugsForSitemap()` bỏ `.limit(500)`, đọc theo lô 1.000 dòng (tối đa 50 lô/bảng).
- [x] **Bước 3 — Bỏ `force-dynamic`, bỏ giới hạn 60/500 trên trang khách & sitemap**:
  - `/linh-kien` và `/mua-ban`: đổi `dynamic = "force-dynamic"` thành `revalidate = 300`, dùng cache tag từ `lib/catalog.ts`.
  - `/kien-thuc`: đổi `getPublicPosts(60)` + lọc JS sang `getPublicPostsPaginated({ search, page, pageSize: 12 })` kèm tổng số bài và nút phân trang URL thật (`min-h-[44px] min-w-[44px]`).
  - `app/sitemap.ts`: thêm `revalidate = 300`, dùng `getAllPublicSlugsForSitemap()` đã đọc theo lô (bỏ giới hạn 500).
- [x] **Bước 4 — Phân trang server thật & vô hiệu hóa cache tag ở admin**:
  - Cập nhật `/api/admin/{products,posts,orders,quotes}`: bỏ `.limit(200/300/500)` và lọc JS, chuyển sang `{ count: "exact" }`, `.range(from, to)`, `.order("id", { ascending: false })` tie-breaker, lọc tìm kiếm đã escape ký tự wildcard/PostgREST (giữ fallback an toàn nếu chưa chạy migration `009`/`004`).
  - Gắn `invalidateCacheTags(...)` đúng tag (`products`, `products:group:*`, `product:<slug>`, `posts`, `post:<slug>`, `categories`, `sitemap`) cho `POST`/`PATCH`/`DELETE` của `products`, `posts`, `categories`; xóa cả tag slug/nhóm cũ khi sửa hoặc xóa.
  - Tạo `components/admin/AdminPagination.tsx` (vùng bấm ≥ 44px) và tích hợp vào 4 tab `orders`, `products`, `posts`, `quotes` trên `AdminDashboardClient.tsx`, kèm ô tìm kiếm debounce 250 ms chỉ tải lại đúng tab đang đổi bộ lọc và hiển thị tổng số thật từ server.
- [x] **Bước 5 — Benchmark dữ liệu giả (chỉ DB thử) & bộ test Phần 02**:
  - Tạo `supabase/benchmarks/seed_and_bench_5k_products_1k_posts.sql` (cảnh báo chỉ chạy trên DB thử, bọc trong `BEGIN ... ROLLBACK`, không `DROP TABLE`/`TRUNCATE`/`DELETE`): sinh 5.000 sản phẩm + 1.000 bài viết tiếng Việt có dấu/`đ/Đ`, chạy `ANALYZE`, đo `p50`/`p95`/`max` (20 lượt, mục tiêu p95 < 200 ms) cho 6 truy vấn thật và `EXPLAIN (ANALYZE, BUFFERS)`.
  - Tạo `tests/catalog-pagination.test.ts` (`node:test`): kiểm tra helper `lib/catalog-query.ts` (ẩn `description`/`specs` ở danh sách, escape LIKE/PostgREST, tách từ không dấu `đ/Đ`, kẹp phân trang, `normalizeProduct`) và hợp đồng bỏ cap 200/300/500/60, cache tag `revalidateTag(tag, { expire: 0 })`, an toàn migration `009` & script benchmark.
- [x] **Bước 6 — Kiểm chứng cuối Phần 02 (kết quả thật)**:
  - Đã sửa 1 false-positive trong `tests/catalog-pagination.test.ts` (bỏ dòng comment `--` trước khi kiểm tra không có `DROP TABLE`/`TRUNCATE`/`DELETE`).
  - `bun run lint` (`eslint .`): đạt (0 lỗi, 0 cảnh báo).
  - `bun run typecheck` (`tsc --noEmit`): đạt (0 lỗi).
  - `bun test`: **35/35 đạt** (3 file, 151 ms).
  - `bun run build` (`compile_applet`): thành công.
  - `bun audit`: **0 lỗ hổng** (kiểm tra 509 gói).
  - **Chưa kiểm tra được trong container**: chạy migration `009_search_unaccent_trgm_indexes.sql` và script benchmark `seed_and_bench_5k_products_1k_posts.sql` (đo p95 < 200 ms) trên PostgreSQL/Supabase thử nghiệm thật; kiểm chứng revalidateTag trực tiếp trên runtime có DB thật; đo hiệu năng 10 Mbps / 150 ms / JS đầu ≤ 160 KB gzip / Lighthouse mobile; tạo nhánh/commit/PR (không có `.git`).

---

## Phần 03 — Phản hồi tức thì, ảnh, chuyển động (6 bước)
*(Rủi ro chính: `sharp` dùng binary native cần kiểm tra chạy tốt với Next.js build trên Linux; ảnh EXIF/lớn cần giới hạn dung lượng & kích thước ở server; animation chỉ dùng `transform`/`opacity` và tắt khi `prefers-reduced-motion`.)*
- [x] **Bước 1 — Hoàn thiện skeleton `loading.tsx` & chống bấm hai lần cho form**:
  - Giữ 7 `loading.tsx` sẵn có (`Skeletons.tsx`), thêm `components/ui/PageSkeletons.tsx` và 3 `loading.tsx` còn thiếu: `/dich-vu/[slug]`, `/da-luu`, `/tra-cuu-don`.
  - Mở rộng `Button` (`components/ui/Primitives.tsx`) thêm `loading` / `loadingText` (`aria-busy`, khóa bấm, icon xoay `Loader2`).
  - Gắn khóa `useRef` chống bấm hai lần đồng bộ + trạng thái đang lưu cho `QuoteForm`, `/thanh-toan`, `/tra-cuu-don`, `AdminLoginForm` và 3 form lưu sản phẩm/danh mục/bài viết trong `AdminDashboardClient.tsx` (bắt lỗi mất mạng giữ nguyên dữ liệu).
- [x] **Bước 2 — Giỏ hàng có hoàn tác, báo mất mạng & xác nhận lưu nháp form**:
  - Cập nhật `app/utils/CartContext.tsx`: dùng `itemsRef` lưu bản chụp trước mỗi thao tác `addItem`/`removeItem` (an toàn với React Strict Mode), thêm nút **Hoàn tác** ngay trên thông báo (`4,5 s`, vùng bấm ≥ 36px, đặt `bottom-20 md:bottom-6`).
  - Tạo `components/ui/NetworkStatusBanner.tsx` và gắn dưới `SiteHeader` trong `app/layout.tsx`: báo rõ khi mất mạng (dữ liệu nhập vẫn giữ trên máy) và xác nhận 3 giây khi kết nối lại; tránh lệch hydration bằng `useEffect`.
  - Xác nhận cả `QuoteForm.tsx` và `app/thanh-toan/page.tsx` đều đã tự động lưu & khôi phục nháp từ `localStorage` và xóa nháp sau khi gửi thành công.
- [x] **Bước 3 — Xử lý ảnh bằng `sharp` & kéo thả nhiều ảnh có tiến trình**:
  - Đã cài `sharp` vào `package.json`.
  - Tạo `lib/image-resize.ts` thu nhỏ ảnh phía trình duyệt còn tối đa 1600px trước khi gửi (ưu tiên WebP, giữ đúng chiều `imageOrientation: "from-image"`).
  - Nâng cấp `/app/api/admin/upload/route.ts`: giữ xác thực admin/same-origin/magic bytes, giới hạn `limitInputPixels: 40_000_000`, dùng `sharp` `.rotate()` tự xoay đúng chiều, xóa sạch EXIF/GPS, xuất WebP (`quality: 82`), và trả thêm `blurDataURL` giữ chỗ.
  - Tạo `components/admin/AdminImageUploader.tsx` (kéo thả nhiều ảnh, thanh tiến trình thực qua `XMLHttpRequest`, lỗi ảnh nào có nút **Thử lại** ảnh đó) và thay thế nút tải cũ trong modal sản phẩm & bài viết trên `AdminDashboardClient.tsx`.
- [x] **Bước 4 — Chuẩn hóa `next/image` & ảnh trong bài viết chống CLS**:
  - Rà soát toàn bộ `next/image`: tất cả đều có `sizes` khớp lưới và khung cố định `aspect-*`; chỉ 3 ảnh LCP đầu trang dùng `priority` (hero trang chủ, ảnh bìa `/kien-thuc/[slug]`, ảnh chính `ProductPurchaseBox`).
  - Bổ sung `aspect-square` và `sizes="80px"` cho ảnh thu nhỏ khách gửi kèm báo giá trong `AdminDashboardClient.tsx`.
  - Cập nhật `lib/sanitize.ts`: giữ `width`/`height` nguyên dương hợp lệ (`1..4000`), luôn gắn `loading="lazy"`, `decoding="async"`, `sizes="(max-width: 896px) 100vw, 800px"`, và loại bỏ hẳn thẻ `<img>` không có `src` an toàn bằng `exclusiveFilter`.
  - Thêm CSS `.article-content img` trong `app/globals.css` (giữ khung `aspect-ratio: 16 / 10` với `object-fit: contain` khi ảnh thiếu `width`/`height` để không gây CLS và không cắt sơ đồ CNC) và gắn class `article-content` ở `app/kien-thuc/[slug]/page.tsx`.
- [x] **Bước 5 — Chuyển động CSS thuần & View Transitions**:
  - Rà soát `app/` và `components/`: không có `framer-motion`, `aos`, `scroll-reveal`, `IntersectionObserver` hay `transition-all`.
  - Thêm token thời lượng/easing chung (`--ease-ui`, `--dur-fast: 150ms`, `--dur-ui: 200ms`, `--dur-panel: 240ms`) và 3 class CSS thuần chỉ động `transform`/`opacity` trong `app/globals.css`: `.ui-toast-enter`, `.ui-panel-enter`, `.ui-drawer-enter` (sẵn cho Phần 04).
  - Thêm `@view-transition { navigation: auto; }` (180 ms, trình duyệt không hỗ trợ tự bỏ qua) và tắt cả View Transitions trong `@media (prefers-reduced-motion: reduce)`.
  - Gắn `.ui-toast-enter` cho thông báo giỏ hàng trong `app/utils/CartContext.tsx` (tách lớp căn giữa tránh xung đột `transform`) và `.ui-panel-enter` cho thanh tìm kiếm/menu di động trong `components/layout/SiteHeader.tsx`.
- [x] **Bước 6 — Kiểm chứng cuối Phần 03 (kết quả thật)**:
  - Đã tạo `tests/ux-media-motion.test.ts` (`node:test`): phủ skeleton `loading.tsx`, `Button` `loading`/`aria-busy`, khóa `useRef` chống bấm hai lần, hoàn tác giỏ hàng (`CartContext`), `NetworkStatusBanner`, `/api/admin/upload` (`sharp`, `.rotate()`, WebP, `blurDataURL`, không `.withMetadata()`), `AdminImageUploader`, `sanitizePostHtml` cho thẻ `<img>`, `.article-content img`, giới hạn `priority`, CSS chuyển động & View Transitions + `prefers-reduced-motion`.
  - `bun run lint` (`eslint .`): đạt (0 lỗi, 0 cảnh báo).
  - `bun run typecheck` (`tsc --noEmit`): đạt (0 lỗi).
  - `bun test`: **47/47 đạt** (4 file, 191 ms).
  - `bun run build` (`compile_applet`): thành công.
  - `bun audit`: **0 lỗ hổng** (kiểm tra 509 gói).
  - **Chưa kiểm tra được trong container**: tải ảnh thật qua `sharp` lên Supabase Storage thật (kiểm tra xóa EXIF/GPS và dung lượng đầu ra trên ảnh chụp điện thoại thật); đo thực tế LCP/INP/CLS/JS đầu ≤ 160 KB gzip trên mạng 10 Mbps / 150 ms và điện thoại thật; kiểm tra trực quan View Transitions trên Chrome/Safari; tạo nhánh/commit/PR (không có `.git`).

---

## Phần 04 — Header, menu 3 gạch, giao diện khách (6 bước)
*(Rủi ro chính: menu di động phải khóa cuộn nền, đóng bằng phím `Escape` và không lệch hydration khi đọc số đếm `localStorage`; mọi liên kết và vùng bấm trên điện thoại đạt tối thiểu 44px.)*
- [x] **Bước 1 — Khảo sát & gắn Yêu thích / So sánh / Vừa xem vào trang sản phẩm**:
  - Đã kiểm tra mã nguồn sẵn có: `lib/customer-lists.ts` (giới hạn 12 vừa xem / 50 yêu thích / 3 so sánh, phát sự kiện `nat:customer-lists-changed`), `ProductListActions.tsx`, `SavedListsClient.tsx`, `/da-luu/page.tsx`, `SiteHeader.tsx`, `ProductCard.tsx`, `ProductPurchaseBox.tsx`.
  - Phát hiện `ProductListActions` và `RecentlyViewedTracker` chưa được gắn trên trang chi tiết sản phẩm; đã tích hợp cả hai vào `app/san-pham/[slug]/page.tsx`.
- [x] **Bước 2 — Tách `MobileMenuDrawer.tsx` & nâng cấp `SiteHeader.tsx`**:
  - Tạo `components/layout/MobileMenuDrawer.tsx` dạng ngăn kéo trượt bên phải (`.ui-drawer-enter`): khóa cuộn nền, đóng bằng `Escape`/bấm nền mờ/đổi trang, giữ focus trong ngăn kéo, hiện số đếm Yêu thích & So sánh trực tiếp, có nút gọi kỹ thuật nhanh từ `SITE_CONFIG`, mọi vùng bấm ≥ 44px.
  - Cập nhật `components/layout/SiteHeader.tsx`: giữ header gọn 1 dòng trên desktop, thêm biểu tượng `/da-luu` kèm badge số lượng đồng bộ sự kiện `CUSTOMER_LISTS_EVENT` (khởi tạo 0 tránh lệch hydration), đóng thanh tìm kiếm bằng phím `Escape` và không mở chồng search với drawer.
- [x] **Bước 3 — Hoàn thiện `SiteFooter.tsx` & `ProductCard.tsx`**:
  - Cập nhật `components/layout/SiteFooter.tsx`: thêm liên kết `/da-luu` ("Đã lưu & so sánh") và `/kien-thuc`, hiển thị khu vực hỗ trợ từ `SITE_CONFIG.serviceAreas`, mở rộng vùng bấm dễ chạm trên mobile (`min-h-[36px] sm:min-h-0`).
  - Tinh chỉnh `components/ui/ProductCard.tsx`: hiển thị rõ trạng thái kho (`Còn N` / `Sắp hết (≤3)` / `Đặt trước`), bọc dòng giá/kho linh hoạt trên màn hình hẹp tránh tràn chữ, chuẩn hóa `duration-150`.
- [x] **Bước 4 — Nâng cấp bộ lọc/sắp xếp mobile & chip lọc cho `/linh-kien` và `/mua-ban`**:
  - Cập nhật `components/catalog/CatalogControls.tsx`: thêm nút **Lọc** thu gọn trên mobile (kèm badge số bộ lọc đang bật, luôn mở rộng trên desktop), đồng bộ ô tìm kiếm khi đổi URL/từ khóa từ header, và hiển thị chip từng bộ lọc đang áp dụng có nút bỏ nhanh (`×`).
- [x] **Bước 5 — Thanh mua nhanh dính đáy mobile & mục sản phẩm vừa xem**:
  - Tạo `components/catalog/MobileProductActionBar.tsx`: cố định đáy màn hình mobile (`lg:hidden`, hỗ trợ `safe-area-inset-bottom`), hiện giá VND và nút **Thêm giỏ / Mua ngay** (hoặc **Báo giá / Gọi** nếu cần liên hệ).
  - Tạo `components/catalog/RecentlyViewedStrip.tsx`: đọc `localStorage` sau hydration, đồng bộ qua `CUSTOMER_LISTS_EVENT`, hiển thị tối đa 4 sản phẩm vừa xem gần nhất kèm liên kết sang `/da-luu`.
  - Gắn cả hai vào `app/san-pham/[slug]/page.tsx` và chừa khoảng trống `pb-24 lg:pb-10` để không che nội dung.
- [x] **Bước 6 — Kiểm chứng cuối Phần 04 (kết quả thật)**:
  - Đã tạo `tests/customer-ui.test.ts` (`node:test`): phủ kiểm tra dữ liệu `lib/customer-lists.ts`, `MobileMenuDrawer` (khóa cuộn, `Escape`, focus trap, `/da-luu`), `SiteHeader`, `SiteFooter`, `ProductCard`, `CatalogControls` và trang chi tiết sản phẩm.
  - Cập nhật 1 assertion trong `tests/ux-media-motion.test.ts` để khớp việc tách `MobileMenuDrawer` dùng `.ui-drawer-enter` (còn `SiteHeader` dùng `.ui-panel-enter` cho ô tìm kiếm).
  - `bun run lint` (`eslint .`): đạt (0 lỗi, 0 cảnh báo).
  - `bun run typecheck` (`tsc --noEmit`): đạt (0 lỗi).
  - `bun test`: **55/55 đạt** (5 file, 171 ms).
  - `bun run build` (`compile_applet`): thành công.
  - `bun audit`: **0 lỗ hổng** (kiểm tra 509 gói).
  - **Chưa kiểm tra được trong container**: thao tác chạm/kéo thật của `MobileMenuDrawer`, `CatalogControls` và `MobileProductActionBar` trên điện thoại iOS/Android thật (kèm `safe-area-inset-bottom`); đo thực tế LCP/INP/CLS/JS đầu ≤ 160 KB gzip; kiểm chứng với dữ liệu sản phẩm thật từ Supabase; tạo nhánh/commit/PR (không có `.git`).

---

## Phần 05 — Admin: phân quyền, tổng quan, đơn hàng (6 bước)
*(Rủi ro chính: kiểm tra quyền phải đặt ở server trên từng API route — ẩn nút trên giao diện chỉ để gọn; không cho phép owner tự khóa hoặc tự hạ quyền chính mình; giữ tương thích an toàn khi chưa chạy migration `010`.)*
- [x] **Bước 1 — Khảo sát RBAC/audit/migration `010` & siết quyền toàn bộ API quản trị**:
  - Đã kiểm tra `lib/rbac.ts`, `lib/audit-log.ts`, `lib/auth.ts`, `supabase/migrations/010_admin_rbac_and_audit_logs.sql` (5 vai trò + tương thích `admin` cũ, bảng nhật ký bất biến `admin_audit_logs`, cột đối soát chuyển khoản trên `orders`).
  - Phát hiện 8 route API quản trị trước đó gọi `requireAdminApi()` mà chưa truyền quyền cụ thể và chưa ghi nhật ký thao tác.
  - Đã gắn đúng `requireAdminApi("<permission>")` và `recordAdminAudit(...)` cho: `/api/admin/products`, `/api/admin/categories`, `/api/admin/posts`, `/api/admin/quotes`, `/api/admin/settings`, `/api/admin/stock-returns`, `/api/admin/orders`, và giới hạn `/api/admin/upload` cho vai trò có `products:write` hoặc `posts:write`.
- [x] **Bước 2 — Thêm 3 API mới (`audit-logs`, `members`, `overview`)**:
  - Tạo `/api/admin/audit-logs/route.ts` (`audit:read`, phân trang server, escape LIKE, báo `migrationMissing` êm nếu chưa chạy migration `010`).
  - Tạo `/api/admin/members/route.ts` (`members:manage`, chặn tự khóa hoặc tự hạ quyền chính mình, ghi `recordAdminAudit`).
  - Tạo `/api/admin/overview/route.ts` (`overview:read`, chỉ trả số liệu đúng quyền vai trò từ DB thật: đơn chờ CK, đã thu chờ giao, cần xử lý, doanh thu tháng bằng số nguyên VND kèm cờ `revenueTruncated`, sắp hết kho, báo giá mới).
- [x] **Bước 3 — Đối soát chuyển khoản trên `/api/admin/orders` & `lib/types.ts`**:
  - Bổ sung các trường đối soát (`reconciled_at`, `reconciled_by`, `reconciled_by_email`, `bank_ref`, `reconciled_amount_vnd`) vào interface `Order` trong `lib/types.ts` và danh sách cột đọc ở `GET /api/admin/orders` (vẫn giữ fallback nếu chưa chạy migration `004`/`010`).
  - Nâng cấp `PATCH /api/admin/orders`: phân tách quyền đúng vai trò — `action: "reconcile"` chỉ cho vai trò có quyền `orders:reconcile` (Kế toán/Chủ), còn chuyển trạng thái & xử lý cảnh báo cần `orders:write` (Bán hàng/Kho/Chủ).
  - Kiểm tra đơn tồn tại & không ở trạng thái `cancelled`, lưu mã giao dịch + số tiền nguyên VND, ghi lịch sử lệch/khớp tiền vào `order_status_history` và `admin_audit_logs`.
- [x] **Bước 4 — Tạo màn hình Tổng quan & Form đối soát chuyển khoản**:
  - Tạo `components/admin/AdminOverviewPanel.tsx`: đọc `/api/admin/overview`, chỉ hiện các thẻ số liệu và danh sách "việc cần làm ngay" (đơn cần xử lý, tồn kho thấp, báo giá/sửa chữa mới) phù hợp quyền tài khoản, bấm vào nhảy thẳng tới tab/đơn tương ứng.
  - Tạo `components/admin/AdminReconcileForm.tsx`: chống bấm hai lần bằng `useRef` + `Button loading`, hiển thị trạng thái đã đối soát + chênh lệch nếu số thực nhận khác giá trị đơn, gọi `PATCH /api/admin/orders` (`action: "reconcile"`).
- [x] **Bước 5 — Hoàn thiện `AdminSecurityPanel.tsx`, phân quyền giao diện `AdminDashboardClient.tsx` & đường dẫn mặc định**:
  - Tạo `components/admin/AdminSecurityPanel.tsx`: quản lý phân quyền 5 vai trò (`members:manage`, khóa tự hạ quyền/tự khóa chính mình) và tra cứu nhật ký thao tác bất biến (`audit:read`, lọc theo đối tượng/từ khóa debounce 250 ms, phân trang server, nhắc nhẹ khi chưa chạy migration `010`).
  - Nâng cấp `components/admin/AdminDashboardClient.tsx`: hiển thị nhãn vai trò, ẩn/hiện tab, nút thêm/sửa/xóa, `OrderSettingsPanel`, `StockReturnSection`, `OrderLifecycleControls`, `AdminReconcileForm` và `AdminOverviewPanel` theo đúng `hasPermission(admin.role, ...)`; chỉ gọi API của mục mà tài khoản được đọc để tránh tự đá văng khi là nhân sự khác `owner`.
  - Cập nhật `getDefaultAdminRoute` trong `lib/rbac.ts`, trang từ chối quyền trong `lib/auth.ts` về `/admin/dashboard`, và gắn `requireAdminApi("orders:read")` cho `/api/admin/orders/export`.
- [x] **Bước 6 — Kiểm chứng cuối Phần 05 (kết quả thật)**:
  - Tách hàm thuần `sanitizeAuditSnapshot` sang `lib/audit-sanitize.ts` (re-export ở `lib/audit-log.ts`) để test trực tiếp không vướng guard `server-only`, và bổ sung `recordAdminAudit` khi tải ảnh ở `/app/api/admin/upload/route.ts`.
  - Tạo `tests/admin-rbac-audit.test.ts` (`node:test`): kiểm tra ma trận 5 vai trò + `admin` cũ, `normalizeAdminRole` fail-closed, `getDefaultAdminRoute`, `sanitizeAuditSnapshot` ẩn khóa nhạy cảm và cắt sâu/dài, `requireAdminApi` + `recordAdminAudit` trên 12 route admin, an toàn migration `010` và ẩn/hiện RBAC trên UI.
  - `bun run lint` (`eslint .`): đạt (0 lỗi, 0 cảnh báo).
  - `bun run typecheck` (`tsc --noEmit`): đạt (0 lỗi).
  - `bun test`: **63/63 đạt** (6 file, 231 ms).
  - `bun run build` (`compile_applet`): thành công.
  - `bun audit`: **0 lỗ hổng** (kiểm tra 509 gói).
  - **Chưa kiểm tra được trong container**: chạy `supabase/migrations/010_admin_rbac_and_audit_logs.sql` và kiểm chứng RLS `has_admin_role` với JWT thật của 5 vai trò trên Supabase/PostgreSQL thật; kiểm tra thao tác đăng nhập & đối soát thực tế trên 5 tài khoản nhân viên; đo hiệu năng JS/Lighthouse thật; tạo nhánh/commit/PR (không có `.git`).

---

## Phần 06 — Admin: kho và khách hàng (6 bước)
*(Rủi ro chính: điều chỉnh tồn kho phải khóa dòng `FOR UPDATE` để tránh ghi đè sai số khi đang có đơn đặt hàng; bảng `customers` không chứa trùng SĐT chưa chuẩn hóa; giữ tương thích an toàn khi chưa chạy migration `011`.)*
- [x] **Bước 1 — Thiết kế SQL `011` (thẻ kho & khách hàng), mở rộng RBAC & kiểu dữ liệu**:
  - Tạo `supabase/migrations/011_inventory_ledger_and_customers.sql` (idempotent, không `DROP TABLE`/`TRUNCATE`/`DELETE`, kèm hoàn tác): bổ sung cột `low_stock_threshold` trên `products`, bảng bất biến `stock_movements`, RPC nguyên tử `adjust_product_stock_atomic` (`FOR UPDATE`, `SET search_path = ''`, chặn âm kho, chỉ `service_role`), và bảng `customers` khóa theo `phone` chuẩn hóa kèm RLS theo vai trò.
  - Bổ sung quyền `inventory:read`, `inventory:write`, `customers:read`, `customers:write` vào `lib/rbac.ts` (Kho vận ghi kho; Kế toán xem kho & khách; Bán hàng ghi khách; Kỹ thuật xem khách).
  - Thêm kiểu `StockMovementType`, `StockMovement`, `CustomerGroup`, `CustomerSummary` vào `lib/types.ts`.
- [x] **Bước 2 — Tạo API Kho `/api/admin/inventory/route.ts`**:
  - Hỗ trợ `GET` hai chế độ: `view=stock` (tồn kho sắp tăng dần, lọc `lowOnly=1`, tìm kiếm không dấu/fallback an toàn nếu chưa chạy migration `011`) và `view=movements` (sổ thẻ kho phân trang server `page`/`pageSize`).
  - Hỗ trợ `POST` nhập kho (`in_purchase`, `in_adjust`) và xuất điều chỉnh (`out_adjust`) thông qua RPC nguyên tử `adjust_product_stock_atomic`, làm mới cache tag sản phẩm và ghi `recordAdminAudit`.
  - Hỗ trợ `PATCH` chỉnh ngưỡng cảnh báo tồn thấp `low_stock_threshold` (`0–10.000`), kiểm tra `requireAdminApi("inventory:write")` và `isSameOriginRequest`.
- [x] **Bước 3 — Tạo helper `/lib/customer-crm.ts` & API Khách hàng `/api/admin/customers/route.ts`**:
  - Tạo `lib/customer-crm.ts` (hàm thuần không `server-only`): chuẩn hóa SĐT `+84`/`84`/`0...` (`canonicalizePhone`, `getPhoneLookupVariants`), tổng hợp danh bạ khách hàng từ đơn hàng (`orders`), yêu cầu báo giá/sửa chữa (`quote_requests`) và bảng CRM `customers` (`buildCustomerDirectory`), tính tổng chi tiêu nguyên VND chỉ trên đơn `paid`/`shipped`/`completed`, tìm kiếm tiếng Việt không dấu theo tên/SĐT/công ty/MST.
  - Tạo `/api/admin/customers/route.ts`: `GET` tra danh bạ phân trang server hoặc chi tiết lịch sử đơn + báo giá theo `?phone=...` (kèm `migrationMissing` & `dataTruncated` minh bạch); `PATCH` lưu nhóm khách, công ty, MST và ghi chú nội bộ với `requireAdminApi("customers:write")`, `isSameOriginRequest` và `recordAdminAudit`.
- [x] **Bước 4 — Tạo giao diện Kho `AdminInventoryPanel.tsx` & `StockAdjustModal.tsx`**:
  - Tạo `components/admin/StockAdjustModal.tsx` (166 dòng): hộp thoại nhập mua hàng / cộng kiểm kê / xuất điều chỉnh với khóa `useRef` + `Button loading`, cho phép nhập đơn giá nhập (VND), chứng từ/PO và cập nhật ngưỡng cảnh báo tồn thấp.
  - Tạo `components/admin/AdminInventoryPanel.tsx` (240 dòng): hai chế độ **Tồn kho & cảnh báo** (lọc hàng sắp hết ≤ 3, tìm kiếm debounce 250 ms) và **Sổ xuất nhập kho** phân trang server qua `AdminPagination`, hiện nhắc rõ khi chưa chạy migration `011` và ẩn nút ghi nếu tài khoản chỉ có quyền xem (`inventory:read`).
- [x] **Bước 5 — Tạo giao diện Khách hàng `AdminCustomersPanel.tsx`, `CustomerDetailModal.tsx` & gắn vào `AdminDashboardClient.tsx`**:
  - Tạo `components/admin/CustomerDetailModal.tsx` (200 dòng): hiển thị tổng hợp đơn/báo giá/đã thanh toán VND, lịch sử đơn hàng & yêu cầu kỹ thuật gần nhất, cùng form cập nhật nhóm khách (`Khách lẻ`/`Xưởng gia công`/`Nhà máy`/`Đại lý`), công ty, MST, ghi chú nội bộ có khóa `useRef` (khóa chỉnh sửa nếu tài khoản chỉ có quyền `customers:read`).
  - Tạo `components/admin/AdminCustomersPanel.tsx` (194 dòng): tìm kiếm debounce 250 ms, lọc nhóm khách, phân trang server, thông báo minh bạch khi chưa chạy migration `011` hoặc chạm mốc 2.000 dòng tổng hợp.
  - Gắn hai tab **Kho hàng** (`inventory:read`/`write`) và **Khách hàng** (`customers:read`/`write`) vào `AdminDashboardClient.tsx` theo đúng RBAC.
- [x] **Bước 6 — Kiểm chứng cuối Phần 06 (kết quả thật)**:
  - Tạo `tests/inventory-customers.test.ts` (`node:test`): kiểm tra chuẩn hóa SĐT `+84`/`84`/`0...`, gộp danh bạ `buildCustomerDirectory` và tổng chi tiêu nguyên VND chỉ tính đơn đã thu/giao/hoàn tất, lọc không dấu + nhóm khách, RBAC quyền kho & khách hàng, an toàn migration `011`, kiểm tra API `/api/admin/inventory` & `/api/admin/customers`, và tích hợp UI kèm khóa chống bấm hai lần.
  - `bun run lint` (`eslint .`): đạt (0 lỗi, 0 cảnh báo).
  - `bun run typecheck` (`tsc --noEmit`): đạt (0 lỗi).
  - `bun test`: **69/69 đạt** (7 file, 255 ms).
  - `bun run build` (`compile_applet`): thành công.
  - `bun audit`: **0 lỗ hổng** (kiểm tra 509 gói).
  - **Chưa kiểm tra được trong container**: chạy `supabase/migrations/011_inventory_ledger_and_customers.sql` và kiểm chứng RPC `adjust_product_stock_atomic` / bảng `stock_movements` & `customers` + RLS trên PostgreSQL/Supabase thật; thử nghiệm thực tế thao tác kho/CRM với tài khoản Kho vận & Bán hàng trên dữ liệu thật; tạo nhánh/commit/PR (không có `.git`).

---

## Phần 07 — Admin: báo giá, sửa chữa, nội dung, Excel (6 bước)
*(Rủi ro chính: file Excel/CSV bắt buộc chặn công thức độc hại `= + - @ \t \r` theo CWE-1236 và có UTF-8 BOM cho tiếng Việt; báo giá & sửa chữa giữ tương thích khi chưa chạy migration `012`; xuất dữ liệu lớn giới hạn kích thước an toàn và ghi nhật ký audit.)*
- [x] **Bước 1 — Thiết kế SQL `012` (báo giá/sửa chữa & lịch sử xử lý), helper `lib/csv-export.ts` & kiểu dữ liệu**:
  - Tạo `supabase/migrations/012_quotes_repair_workflow.sql` (idempotent, không `DROP TABLE`/`TRUNCATE`/`DELETE`, kèm hoàn tác): bổ sung cột `assigned_to`, `assigned_to_email`, `quoted_amount_vnd` (nguyên VND ≥ 0), `scheduled_at`, `diagnosis_summary` trên `quote_requests` kèm index lọc trạng thái/loại dịch vụ/người phụ trách; tạo bảng bất biến `quote_status_history` kèm RLS cho `sales` & `technician` + `service_role`.
  - Cập nhật `lib/types.ts`: bổ sung trường theo dõi sửa chữa trên `QuoteRequest`, thêm `QuoteStatusHistory`, `QuoteStaffAssignee`, `ExportDatasetType`.
  - Tạo `lib/csv-export.ts` (226 dòng, thuần JS không `server-only`): `buildExcelCsv` luôn prefix UTF-8 BOM `\uFEFF` và gọi `csvCell` chống Excel formula injection (CWE-1236), kèm định dạng 5 bảng `orders`, `quotes`, `products`, `inventory`, `customers`.
- [x] **Bước 2 — Nâng cấp API Báo giá/Sửa chữa `/api/admin/quotes/route.ts` & API Xuất Excel/CSV đa bảng `/api/admin/export/route.ts`**:
  - Nâng cấp `GET`/`PATCH` `/api/admin/quotes`: lọc theo trạng thái, loại dịch vụ (`serviceType`), từ khóa (mã YC, tên, SĐT, hệ ĐK, mã lỗi); xem chi tiết `?id=...` trả kèm `quote_status_history` và danh sách nhân sự (`owner`/`sales`/`technician`); cập nhật phân công, giá báo nguyên VND, lịch hẹn, chẩn đoán kỹ thuật, ghi chú nội bộ kèm ghi lịch sử & `recordAdminAudit` (tương thích an toàn khi chưa chạy migration `012`).
  - Tạo `/api/admin/export/route.ts` (tối đa 2.000 dòng/lượt) xuất Excel/CSV có UTF-8 BOM & chống công thức độc hại cho 5 bảng (`orders`, `quotes`, `products`, `inventory`, `customers`) theo đúng RBAC đọc và ghi `recordAdminAudit`; đồng bộ `/api/admin/orders/export/route.ts` dùng chung `buildOrdersCsv`.
- [x] **Bước 3 — Hoàn thiện API Nội dung `/api/admin/posts/route.ts`**:
  - Bổ sung lọc trạng thái `published`/`draft` và chuyên mục trong `GET`, hỗ trợ `PATCH` chuyển nhanh trạng thái xuất bản (`action: "toggle_publish"`) mà không cần gửi lại nội dung HTML dài, bắt lỗi trùng slug `409` khi cập nhật, kiểm tra UUID ở `DELETE`, giữ làm mới cache tag & `recordAdminAudit`.
- [x] **Bước 4 — Tạo giao diện Báo giá & Sửa chữa (`AdminQuotesPanel.tsx` & `QuoteDetailModal.tsx`)**:
  - Tạo `components/admin/QuoteDetailModal.tsx` (266 dòng) và `components/admin/AdminQuotesPanel.tsx` (186 dòng): lọc trạng thái, lọc hạng mục dịch vụ, tìm kiếm debounce 250 ms, nút xuất Excel (CSV), modal phân công kỹ thuật/sales, nhập giá báo VND, lịch hẹn kiểm tra, chẩn đoán kỹ thuật, ảnh lỗi khách gửi, lịch sử xử lý phiếu và khóa chống bấm hai lần (`useRef` + `Button loading`). *(Sẽ gắn thay thế tab cũ trong `AdminDashboardClient.tsx` ở Bước 5.)*
- [x] **Bước 5 — Tạo giao diện Nội dung (`AdminPostsPanel.tsx` & `PostEditorModal.tsx`), gắn nút Xuất Excel đa bảng & làm gọn `AdminDashboardClient.tsx`**:
  - Tạo `components/admin/PostEditorModal.tsx` (175 dòng) và `components/admin/AdminPostsPanel.tsx` (267 dòng): lọc trạng thái Công khai/Nháp, lọc chuyên mục, tìm kiếm debounce, nút chuyển nhanh xuất bản (`toggle_publish`), xác nhận xóa hai bước an toàn trong UI, bộ đếm ký tự SEO meta, `AdminImageUploader`, xem trước Google và khóa `useRef` + `Button loading`.
  - Gắn `AdminQuotesPanel` và `AdminPostsPanel` thay thế phần mã trùng lặp trong `AdminDashboardClient.tsx` (rút gọn từ 1.750 dòng xuống ~1.300 dòng), đồng thời gắn nút **Xuất Excel (CSV)** trên Sản phẩm, Kho (`type=inventory`), Khách hàng (`type=customers`), Báo giá (`type=quotes`) và giữ `/api/admin/orders/export` kèm lọc trạng thái.
  - Cập nhật đường dẫn kiểm tra ảnh thu nhỏ báo giá trong `tests/ux-media-motion.test.ts` sang `QuoteDetailModal.tsx`.
- [x] **Bước 6 — Kiểm chứng cuối Phần 07 (kết quả thật)**:
  - Sửa thiếu `entityId` trong lời gọi `recordAdminAudit` tại `/app/api/admin/export/route.ts` và `/app/api/admin/orders/export/route.ts` phát hiện khi chạy typecheck/build lần đầu.
  - Tạo `tests/quotes-posts-export.test.ts` (`node:test`): kiểm tra UTF-8 BOM `\uFEFF` + CRLF + chặn công thức độc hại CWE-1236 (`= + - @ \t \r`) trên 5 bảng xuất Excel/CSV, đủ 9 trạng thái báo giá & 5 hạng mục dịch vụ, an toàn migration `012`, RBAC + audit log API `/api/admin/{quotes,posts,export}`, và tích hợp `AdminQuotesPanel`/`QuoteDetailModal`/`AdminPostsPanel`/`PostEditorModal` kèm khóa `useRef`.
  - `bun run lint` (`eslint .`): đạt (0 lỗi, 0 cảnh báo).
  - `bun run typecheck` (`tsc --noEmit`): đạt (0 lỗi).
  - `bun test`: **75/75 đạt** (8 file, 192 ms).
  - `bun run build` (`compile_applet`): thành công.
  - `bun audit`: **0 lỗ hổng** (kiểm tra 509 gói).
  - **Chưa kiểm tra được trong container**: chạy `supabase/migrations/012_quotes_repair_workflow.sql` và kiểm chứng bảng `quote_status_history` + RLS trên PostgreSQL/Supabase thật; mở thử file `.csv` vừa tải trên Microsoft Excel Windows/macOS với dữ liệu tiếng Việt & số điện thoại `0...` thật; kiểm tra thao tác trình duyệt thực tế cho `AdminQuotesPanel` / `AdminPostsPanel` / `PostEditorModal` khi đăng nhập Supabase thật; tạo nhánh/commit/PR (không có `.git`).

---

## Phần 08 — Mã chứng từ và thuế (6 bước)
*(Quy tắc mặc định chỉnh được từ Admin do kế toán gõ `tiếp` để dùng cấu hình chuẩn VN: tiền tố `BH`/`NK`/`XK`/`HT`/`BG`, reset theo tháng `YYYYMM`, đơn hủy giữ số không tái sử dụng, giá mặc định gồm VAT `10%`, làm tròn nguyên VND đảm bảo `subtotal + vat === total`, ngưỡng ≥ 20 triệu kiểm tra tên công ty + MST, và `sellerTaxCode` để trống chờ kế toán nhập — không bịa MST. Giữ nguyên VietQR.)*
- [x] **Bước 1 — Thiết kế SQL `013` (bộ đếm chứng từ nối tiếp & cột thuế VAT) và helper thuần `lib/tax-documents.ts`**:
  - Tạo `supabase/migrations/013_document_sequences_and_tax.sql` (idempotent, không `DROP TABLE`/`TRUNCATE`/`DELETE`, kèm hoàn tác): bảng `document_sequences`, hàm RPC nguyên tử `next_document_number` (chỉ `service_role`, `SET search_path = ''`, giữ số khi hủy), khóa cài đặt `accounting_tax_settings` trong `app_settings` (`sellerTaxCode: ""`), cột `vat_rate_pct` trên `products`, cột `document_no`/`subtotal_vnd`/`vat_amount_vnd`/`vat_rate_pct`/`price_includes_vat` trên `orders`, `adjustment_doc_no` trên `stock_returns`, và `document_no` trên `stock_movements` & `quote_requests`.
  - Tạo `lib/tax-documents.ts` (166 dòng, thuần JS không `server-only`): `validateVnTaxCode` (`10` hoặc `10-3` số), `normalizeAccountingTaxSettings`, `calculateVatBreakdown` nguyên VND (`subtotalVnd + vatAmountVnd === totalVnd`), `checkHighValueOrderPolicy` (kiểm tra ngưỡng ≥ 20 triệu).
  - Cập nhật `lib/types.ts`: bổ sung `VatRateOption`, `SequenceResetPeriod`, `DocumentTypeKey`, `AccountingTaxSettings` và các cột chứng từ/thuế.
- [x] **Bước 2 — Tạo API Cấu hình Thuế `/api/admin/accounting-settings` & tích hợp cấp số chứng từ + snapshot VAT**:
  - Tạo `lib/accounting-server.ts` (đọc cấu hình thuế/chứng từ từ `app_settings` kèm fallback an toàn, gọi RPC nguyên tử `next_document_number` với fallback êm nếu chưa chạy migration `013`) và bổ sung `calculateOrderVatSummary` trong `lib/tax-documents.ts` (không lệch làm tròn `subtotal + vat === total`).
  - Tạo `/api/admin/accounting-settings/route.ts` (`GET`/`PATCH` kiểm tra same-origin, RBAC Chủ/Kế toán, định dạng MST VN `10`/`10-3` số, 5 tiền tố chứng từ không trùng và ghi `recordAdminAudit`).
  - Tích hợp cấp số chứng từ & lưu VAT vào `/api/orders/route.ts` (kiểm tra định dạng MST + chặn đơn `>= ngưỡng 20 triệu` thiếu tên công ty/MST trước RPC, cấp số `BH-...`, lưu `subtotal_vnd`/`vat_amount_vnd`/`vat_rate_pct`/`price_includes_vat` nguyên VND), `/api/admin/inventory/route.ts` (`NK`/`XK`), `/api/admin/stock-returns/route.ts` (`HT`), và `/api/quotes/route.ts` (`BG`, giữ tương thích khi thiếu cột `012`/`013`).
- [x] **Bước 3 — Cập nhật API Sản phẩm, Đơn hàng & Xuất Excel kèm cột chứng từ và thuế VAT**:
  - Cập nhật `/app/api/admin/products/route.ts` (`POST`/`PATCH`): thêm `vat_rate_pct` (`null | 0 | 8 | 10`), ghi audit log và giữ fallback êm khi `vat_rate_pct` đang `null` mà chưa chạy migration `013`.
  - Cập nhật `/app/api/admin/orders/route.ts` & `/app/api/admin/quotes/route.ts`: chọn và hỗ trợ tìm kiếm theo `document_no`, cột bóc tách VAT (`subtotal_vnd`, `vat_amount_vnd`, `vat_rate_pct`, `price_includes_vat`) và `adjustment_doc_no` trên phiếu hoàn trả (giữ fallback khi thiếu cột).
  - Cập nhật `lib/csv-export.ts`, `/app/api/admin/export/route.ts` và `/app/api/admin/orders/export/route.ts`: bổ sung cột `Số chứng từ`, `Tiền trước thuế (VND)`, `Thuế VAT (VND)`, `Thuế suất (%)` cho đơn hàng, sản phẩm, báo giá và sổ kho (vẫn giữ prefix BOM UTF-8 & lọc chống công thức độc hại).
- [x] **Bước 4 — Cảnh báo đơn ≥ 20 triệu & hiển thị bóc tách VAT trên `/thanh-toan` và tra cứu đơn**:
  - Tạo `/app/api/tax-preview/route.ts` (`GET`/`POST`, giới hạn tần suất 30 lượt/phút/IP): chỉ trả quy tắc thuế công khai và bóc tách `subtotalVnd` + `vatAmountVnd` + `totalVnd` tính lại từ giá & `vat_rate_pct` trên máy chủ (fallback an toàn nếu chưa cấu hình Supabase hoặc chưa chạy migration `013`).
  - Nâng cấp `/app/thanh-toan/page.tsx`: hiển thị tạm tính trước thuế + VAT + tổng thanh toán ở tóm tắt giỏ và màn hình xác nhận đơn (kèm `documentNo` nếu có); tự động mở và bắt buộc tên công ty + MST (cùng nhắc chuyển khoản từ tài khoản công ty) khi đơn đạt ngưỡng `≥ 20 triệu`; giữ nguyên hoàn toàn VietQR.
  - Cập nhật `/app/api/orders/lookup/route.ts` & `/app/tra-cuu-don/page.tsx`: hỗ trợ tra cứu theo cả `document_no` (`BH-...`) lẫn `NAT-`/`SC-`/`BG-`, hiển thị `documentNo` và tiền trước thuế + VAT (với fallback khi thiếu cột `013`).
- [x] **Bước 5 — Giao diện Quản trị Thuế/Chứng từ (`AdminAccountingSettingsPanel.tsx`) & hiển thị mã chứng từ trong Admin**:
  - Tạo `components/admin/AdminAccountingSettingsPanel.tsx` (thu gọn, khóa `useRef` + `Button loading`, chỉ cho Chủ/Kế toán lưu MST công ty, chế độ giá gồm/chưa VAT, thuế suất mặc định, chu kỳ reset, 5 tiền tố & ngưỡng 20 triệu).
  - Cập nhật `components/admin/AdminDashboardClient.tsx` (gắn `AdminAccountingSettingsPanel` trong tab Đơn hàng, hiện `document_no` & bóc tách trước thuế/VAT ở bảng + chi tiết đơn, thêm chọn/hiển thị thuế suất VAT trên sản phẩm), `AdminInventoryPanel.tsx` (`document_no` trên sổ thẻ kho), `StockReturnSection.tsx` (khóa `useRef` + `adjustment_doc_no`), `AdminQuotesPanel.tsx` & `QuoteDetailModal.tsx` (`document_no` phiếu báo giá).
- [x] **Bước 6 — Kiểm chứng cuối Phần 08 (kết quả thật)**:
  - Đã tạo `tests/tax-documents.test.ts` (`node:test`): kiểm tra quy tắc mặc định VN (`sellerTaxCode: ""` không bịa MST), kiểm tra `validateVnTaxCode`, tính thuế nguyên VND không lệch làm tròn (`subtotal + vat === total`), bóc tách nhiều thuế suất, chính sách ngưỡng ≥ 20 triệu, cột VAT/số chứng từ trong CSV (UTF-8 BOM + chống công thức độc hại), an toàn migration `013`, giữ nguyên VietQR, RBAC/audit log `/api/admin/accounting-settings` & không lộ MST ở `/api/tax-preview`.
  - Đã sửa lỗi TypeScript phát hiện khi build/typecheck ở `/lib/rate-limit.ts` (thêm scope `"tax-preview"`), `/app/api/tax-preview/route.ts`, `/app/api/orders/route.ts`, `/app/api/orders/lookup/route.ts` và `/app/api/admin/export/route.ts`.
  - `bun run lint` (`eslint .`): đạt (0 lỗi, 0 cảnh báo).
  - `bun run typecheck` (`tsc --noEmit`): đạt (0 lỗi).
  - `bun test`: **86/86 đạt** (9 file, 222 ms).
  - `bun run build` (`compile_applet`): thành công.
  - `bun audit`: **0 lỗ hổng** (kiểm tra 509 gói).
  - **Chưa kiểm tra được trong container**: chạy `supabase/migrations/013_document_sequences_and_tax.sql` và kiểm chứng RPC `next_document_number` + giữ số khi hủy trên PostgreSQL/Supabase thật; thử nghiệm thực tế lưu MST trong `AdminAccountingSettingsPanel` và luồng đơn ≥ 20 triệu trên `/thanh-toan` với DB thật; tạo nhánh/commit/PR (không có `.git`).

---

## Phần 09 — Hóa đơn điện tử, kế toán, pháp lý (6 bước)
*(Người dùng chọn phương án chuẩn kế toán an toàn khi nhấn `tiếp`: kế toán duyệt phát hành hoặc nhập số HĐĐT sau đối soát trong Admin, có bộ chuyển tiếp HTTPS cấu hình qua biến môi trường cho MISA/Viettel/VNPT/Bkav/SoftDreams, tuyệt đối không bịa MST hay số ĐKKD.)*
- [x] **Bước 1 — Thiết kế SQL `014` (`einvoice_records`), helper thuần `lib/einvoice.ts` & biến môi trường HĐĐT**:
  - Tạo `supabase/migrations/014_einvoices_and_accounting.sql` (idempotent, không `DROP TABLE`/`TRUNCATE`/`DELETE`, kèm hoàn tác): bảng `einvoice_records` (ràng buộc `provider`/`status`/tiền nguyên VND, unique index ký hiệu + số hóa đơn đã phát hành, RLS cho `accountant`/`owner`) và 6 cột tóm tắt HĐĐT trên `orders`.
  - Tạo `lib/einvoice.ts` (thuần JS): chuẩn hóa ký hiệu/số hóa đơn, kiểm tra link tra cứu `http(s)` chống XSS, `validateSafeProviderWebhookUrl` chống SSRF (chỉ cho phép `https:` và chặn IP nội bộ/loopback), `buildOrderEinvoiceSnapshot` giữ nguyên `subtotal + vat === total`.
  - Bổ sung kiểu `EinvoiceProvider`, `EinvoiceStatus`, `EinvoiceRecord` vào `lib/types.ts` và thêm `EINVOICE_PROVIDER_WEBHOOK_URL=`, `EINVOICE_PROVIDER_API_KEY=` (chỉ chạy server) vào `.env.example`.
- [x] **Bước 2 — API Quản lý Hóa đơn điện tử `/api/admin/einvoices`, kiểm tra tích hợp & cập nhật tra cứu đơn**:
  - Cập nhật `lib/notify.ts` (`getNotificationIntegrationStatus`): xác nhận tự bỏ qua êm khi thiếu `RESEND_*` / `TELEGRAM_*` và chỉ trả boolean trạng thái đã cấu hình hay chưa (không lộ khóa).
  - Tạo `lib/einvoice-server.ts` (`import "server-only"`) và `/api/admin/einvoices/route.ts` (`GET`/`POST`/`PATCH` kiểm tra same-origin, RBAC Kế toán/Chủ, tự động tắt phát hành cổng API & trả `503` báo rõ khi chưa cấu hình `EINVOICE_PROVIDER_WEBHOOK_URL`, ghi `recordAdminAudit` & cập nhật tóm tắt trên `orders` khi kế toán nhập thủ công hoặc đối soát).
  - Cập nhật `/app/api/admin/overview/route.ts` (trả `integrations`), `/app/api/admin/orders/route.ts` (đọc cột HĐĐT `014` có fallback `013`/`010`/base và trả `einvoices` khi xem chi tiết) và `/app/api/orders/lookup/route.ts` (trả `einvoice` khi đã phát hành).
- [x] **Bước 3 — Bảng kê bán hàng & thuế GTGT theo kỳ (`/api/admin/accounting-export`) và mẫu in chứng từ**:
  - Cập nhật `lib/csv-export.ts` (`AccountingVatLedgerRow`, `getAccountingLedgerFilename`, `buildAccountingVatLedgerCsv`): xuất CSV chuẩn Excel (UTF-8 BOM `\uFEFF`, CRLF, lọc chống công thức độc hại), kèm dòng `TỔNG CỘNG` tiền trước thuế/VAT/tổng thanh toán/thực nhận CK nguyên VND.
  - Tạo `/app/api/admin/accounting-export/route.ts`: chỉ cho Chủ hệ thống hoặc Kế toán (`orders:reconcile`/`settings:write`), kiểm tra chặt định dạng ngày `YYYY-MM-DD`, giới hạn `2.000` dòng/lượt, tự tương thích fallback khi chưa chạy migration `014`/`013`, kèm `recordAdminAudit` và header `nosniff`/`no-store`.
  - Tạo `components/admin/PrintableVoucherModal.tsx` & thêm `@media print` gọn sạch vào `app/globals.css`: xem trước và in phiếu bán hàng, nhập/xuất kho, báo giá kỹ thuật (lấy MST bên bán từ `accounting-settings`, để `"Chưa cấu hình"` nếu bỏ trống, giữ nguyên VietQR).
- [x] **Bước 4 — Trang Điều khoản giao dịch (`/chinh-sach/dieu-khoan`), footer & tra cứu HĐĐT khách hàng**:
  - Tạo `app/chinh-sach/dieu-khoan/page.tsx` dựa trên thông tin thật từ `SITE_CONFIG` (giữ nguyên VietQR, quy định giữ tồn kho, VAT, ngưỡng ≥ 20 triệu & quy trình phát hành HĐĐT sau đối soát; không bịa MST/ĐKKD).
  - Gắn liên kết `/chinh-sach/dieu-khoan` vào `components/layout/SiteFooter.tsx` và `app/sitemap.ts`.
  - Cập nhật `app/tra-cuu-don/page.tsx`: hiển thị khối hóa đơn điện tử khi đơn đã phát hành kèm liên kết tra cứu được kiểm tra an toàn qua `sanitizeEinvoiceLookupUrl`.
- [x] **Bước 5 — Giao diện Admin phát hành/nhập HĐĐT, in phiếu chứng từ & xuất bảng kê GTGT**:
  - Tạo `components/admin/AdminEinvoiceSection.tsx` (khóa `useRef` + `Button loading`, hiển thị trạng thái `Cổng HĐĐT API: chưa cấu hình` khi thiếu env, chỉ Chủ/Kế toán nhập tay/phát hành/hủy HĐĐT kèm lý do nội tuyến không dùng `alert`/`prompt`, kiểm tra link qua `sanitizeEinvoiceLookupUrl`).
  - Cập nhật `components/admin/AdminOverviewPanel.tsx`: thêm mục **Tích hợp tùy chọn** báo rõ `Đã cấu hình` / `Chưa cấu hình` cho Email (Resend), Telegram báo đơn, và Cổng HĐĐT API (không lộ khóa).
  - Cập nhật `components/admin/AdminInventoryPanel.tsx` & `components/admin/QuoteDetailModal.tsx`: gắn nút **In phiếu** mở `PrintableVoucherModal` cho phiếu nhập/xuất kho và phiếu báo giá kỹ thuật.
  - Cập nhật `components/admin/AdminDashboardClient.tsx`: gắn nút **Bảng kê GTGT (CSV)** (`/api/admin/accounting-export`, chỉ Chủ/Kế toán), nhãn tóm tắt `HĐĐT` ở bảng đơn, nút **In phiếu** và `AdminEinvoiceSection` trong chi tiết đơn hàng (`activeEinvoices` lấy từ `data.einvoices`).
- [x] **Bước 6 — Kiểm chứng cuối Phần 09 (kết quả thật)**:
  - Tạo `tests/einvoice-legal.test.ts` (`node:test`): kiểm tra helper `lib/einvoice.ts` (chuẩn hóa ký hiệu/số HĐ, chặn XSS link tra cứu, chặn SSRF webhook nội bộ/http, snapshot VAT không lệch làm tròn), `buildAccountingVatLedgerCsv` (UTF-8 BOM, CRLF, lọc CWE-1236, dòng `TỔNG CỘNG`), an toàn migration `014`, biến môi trường tùy chọn để trống + tự tắt êm ở `lib/notify.ts` & `lib/einvoice-server.ts`, RBAC/audit/header ở `/api/admin/einvoices` & `/api/admin/accounting-export`, `/chinh-sach/dieu-khoan` + footer + sitemap + `/tra-cuu-don` (giữ nguyên VietQR, không bịa MST/ĐKKD) và giao diện Admin (`AdminEinvoiceSection`, `AdminOverviewPanel` `"Chưa cấu hình"`, `PrintableVoucherModal`).
  - Đã sửa 3 lỗi TypeScript phát hiện khi build/typecheck lần đầu: bổ sung `EINVOICE_PROVIDER_WEBHOOK_URL` và `EINVOICE_PROVIDER_API_KEY` vào `serverEnvSchema` trong `lib/env.ts`; ghi rõ kiểu `const cols: string` tại `app/api/admin/orders/export/route.ts` tránh `TS2590`; đổi `import.meta.dir` sang `process.cwd()` trong `tests/einvoice-legal.test.ts`.
  - `bun run lint` (`eslint .`): đạt (0 lỗi, 0 cảnh báo).
  - `bun run typecheck` (`tsc --noEmit`): đạt (0 lỗi).
  - `bun test`: **96/96 đạt** (10 file, 313 ms).
  - `bun run build` (`compile_applet`): thành công.
  - `bun audit`: **0 lỗ hổng** (kiểm tra 509 gói).
  - **Chưa kiểm tra được trong container**: chạy `supabase/migrations/014_einvoices_and_accounting.sql` và kiểm chứng RLS/unique index `einvoice_records` trên PostgreSQL/Supabase thật; thử nghiệm thực tế in A4 (`window.print()`), tải bảng kê GTGT trên Microsoft Excel và kết nối cổng HĐĐT API/Resend/Telegram thật (hiện chưa cấu hình theo yêu cầu); tạo nhánh/commit/PR (không có `.git`).

---

## Phần 10 — SEO và kiểm thử cuối (6 bước)
*(Rủi ro chính: không để URL bị `Disallow`/`noindex` lọt vào `sitemap.xml`; không bịa review/rating/MST/ĐKKD giả trong JSON-LD; giữ nguyên toàn bộ URL công khai và thông tin VietQR.)*
- [x] **Bước 1 — Khảo sát tổng thể SEO & lập kế hoạch 6 bước**:
  - Đã kiểm tra `app/layout.tsx`, `app/robots.ts`, `app/sitemap.ts`, `public/og-image.png` (121 KB, tồn tại thật), `app/san-pham/[slug]/page.tsx`, `app/kien-thuc/[slug]/page.tsx`, và metadata các trang tĩnh.
  - Phát hiện 4 điểm cần cải thiện: (1) xung đột `sitemap.ts` đang chứa `/tra-cuu-don` dù `robots.ts` chặn và layout đặt `noindex`; (2) thiếu `app/manifest.ts` và schema `WebSite` (`SearchAction`) ở `app/layout.tsx`; (3) thiếu helper `lib/seo.ts` và thẻ `twitter` riêng dùng ảnh sản phẩm/bài viết trên trang động; (4) thiếu `openGraph`/`twitter` tường minh trên nhóm trang tĩnh (`/bao-gia`, `/bao-duong`, `/gioi-thieu`, `/lien-he`, `/kien-thuc`, `/chinh-sach/*`).
  - Ghi nhận thêm thư mục dư `app/Nsb05zz-s-digital-marketing-web/` (chỉ có `README.md`) — không tự ý xóa để chủ repo quyết định.
- [x] **Bước 2 — Vá xung đột `sitemap.ts`, thêm `app/manifest.ts`, `lib/seo.ts` & `WebSite` JSON-LD**:
  - Đã bỏ `/tra-cuu-don` khỏi `app/sitemap.ts` để đồng bộ với `robots.ts` và `noindex`.
  - Tạo `app/manifest.ts` (tên thương hiệu, màu `#0B4F8A`/`#F7F8FA`, ngôn ngữ `vi`) và helper thuần `lib/seo.ts` (`stripHtmlForMeta`, `buildAbsoluteUrl`, `buildPageMetadata`, `buildBreadcrumbSchema`, `buildWebsiteSchema`).
  - Gắn `WebSite` JSON-LD (`SearchAction` tới `/linh-kien?q=...`) qua `safeJsonLd` vào `app/layout.tsx`.
- [x] **Bước 3 — Chuẩn hóa SEO trang động (`/san-pham/[slug]`, `/kien-thuc/[slug]`, `/dich-vu/[slug]`)**:
  - Đã chuyển `generateMetadata` cả 3 trang sang `buildPageMetadata` (đầy đủ `canonical`, `openGraph`, `twitter:card=summary_large_image` dùng ảnh thật hoặc fallback `/og-image.png`).
  - Lọc sạch HTML trong mô tả SEO/JSON-LD qua `stripHtmlForMeta`, chuẩn hóa `BreadcrumbList` qua `buildBreadcrumbSchema` (thêm mới `BreadcrumbList` cho `/dich-vu/[slug]`), giữ nguyên URL và `safeJsonLd`.
- [x] **Bước 4 — Chuẩn hóa metadata `openGraph`/`twitter`/`canonical` cho các trang tĩnh**:
  - Đã áp dụng `buildPageMetadata` cho toàn bộ 10 trang tĩnh (`/bao-gia`, `/bao-duong`, `/gioi-thieu`, `/lien-he`, `/kien-thuc`, và 5 trang `/chinh-sach/*`), đồng thời dọn import `SITE_CONFIG` dư ở `/bao-duong` và `/kien-thuc`. Giữ nguyên URL và nội dung thật, không bịa đánh giá/MST.
- [x] **Bước 5 — Tài liệu bàn giao vận hành (`docs/CHECKLIST_BAN_GIAO_VAN_HANH.md`)**:
  - Đã tạo `docs/CHECKLIST_BAN_GIAO_VAN_HANH.md` gồm: danh sách xoay vòng khóa cũ, biến môi trường bắt buộc vs tùy chọn để trống (`RESEND_*`, `TELEGRAM_*`, `EINVOICE_PROVIDER_*`), thứ tự chạy SQL `001`–`014` kèm lưu ý backup & câu `SELECT a.user_id`, thiết lập MST thật/RBAC/VietQR sau deploy, và checklist nghiệm thu thực tế trên Supabase/điện thoại/Excel/in A4/Search Console.
- [x] **Bước 6 — Kiểm thử SEO, hồi quy tổng thể & chốt nghiệm thu 10/10 phần (kết quả thật)**:
  - Tạo `tests/seo-final.test.ts` (`node:test`): kiểm tra `lib/seo.ts` (`stripHtmlForMeta`, `buildAbsoluteUrl`, `buildPageMetadata` chặn ảnh không an toàn, `buildBreadcrumbSchema`, `buildWebsiteSchema`), đồng bộ `robots.ts` / `sitemap.ts` / `manifest.ts` / `public/og-image.png` (không lọt `/tra-cuu-don`, `/admin`, `/thanh-toan`, `/da-luu`, `/api`), JSON-LD `safeJsonLd` không bịa rating/review giả trên layout & trang động, đủ 10 trang tĩnh dùng `buildPageMetadata`, checklist bàn giao đủ migrations `001`–`014` và giữ nguyên VietQR (`MB`, `86886688686686`, `N.A.T AUTOMATION`).
  - `bun run lint` (`eslint .`): đạt (0 lỗi, 0 cảnh báo).
  - `bun run typecheck` (`tsc --noEmit`): đạt (0 lỗi).
  - `bun test`: **104/104 đạt** (11 file, 248 ms).
  - `bun run build` (`compile_applet`): thành công.
  - `bun audit`: **0 lỗ hổng** (kiểm tra 509 gói).
  - **Chưa kiểm tra được trong container**: chạy migrations `001`–`014` và `pg_cron` trên PostgreSQL/Supabase thật; thử nghiệm thực tế RLS 5 vai trò, `sharp` tải ảnh EXIF thật, mở CSV trên Microsoft Excel, in A4, giao diện trên điện thoại thật, đo Lighthouse/mạng 10 Mbps và gửi `sitemap.xml` lên Google Search Console; tạo nhánh/commit/PR (không có `.git`). Chi tiết nghiệm thu xem tại `docs/CHECKLIST_BAN_GIAO_VAN_HANH.md`.




