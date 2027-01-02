# TIẾN ĐỘ NÂNG CẤP — N.A.T Automation

Cập nhật lần cuối: Hoàn tất mã nguồn các giai đoạn 0–6 trong môi trường container.

## Đã hoàn thành
- **Giai đoạn 0 (Khảo sát)**: Viết `docs/AUDIT.md`, xác định nguyên nhân gốc lỗi tự vào admin, lỗ hổng SQL cũ, lộ mật khẩu cứng và cấu hình VietQR cần giữ nguyên.
- **Giai đoạn 1 (Cơ sở dữ liệu & SQL)**:
  - Thống nhất nền tảng về Supabase (không có Firebase trong repo).
  - Viết `supabase/01_truoc_khi_deploy.sql` (tương thích ngược, idempotent, không xóa dữ liệu, RPC `create_order_atomic` và `check_rate_limit`, bucket `images`, hướng dẫn cấp admin đầu tiên cho `<EMAIL_ADMIN>`).
  - Viết `supabase/02_sau_khi_deploy.sql` (bật RLS 9 bảng, gỡ toàn bộ policy cũ qua `pg_policies`, tạo policy chặt theo `public.is_admin()` / `service_role`).
- **Giai đoạn 2 (Bảo mật & nâng cấp core)**:
  - Nâng `next` lên `16.5.3`, `react`/`react-dom` lên `19.3.1`, `eslint-config-next` lên `16.5.3`.
  - Xóa bỏ hoàn toàn đăng nhập bằng `localStorage` / cookie giả / mật khẩu cứng và 8 file cũ (`app/ChatWidget.tsx`, `app/ChatWidgetLoader.tsx`, `app/components/CurrencyBar.tsx`, `app/components/CartFloatingButton.tsx`, `app/utils/auth.ts`, `app/utils/auth-server.ts`, `app/utils/env.ts`, `app/utils/supabase.ts`).
  - Security headers (`next.config.ts`), redirect 301 `/home` → `/`, rate limit lưu bền trên PostgreSQL, honeypot form, XSS sanitize, magic-byte upload check, CSRF same-origin check.
- **Giai đoạn 3 (API & AI)**:
  - Hoàn tất `/api/orders`, `/api/orders/lookup`, `/api/quotes`, `/api/chat` (Gemini `@google/genai` + Groq fallback), và toàn bộ `/api/admin/*` (login, logout, session, products, categories, posts, orders, orders/export CSV, quotes, upload).
- **Giai đoạn 4 (Giao diện & tính năng khách hàng)**:
  - Hệ thống thiết kế kỹ thuật công nghiệp (Be Vietnam Pro, palette trung tính/xanh công nghiệp/vàng cảnh báo, blueprint spec grid motif), ảnh xưởng CNC thật (`/public/images/hero-cnc.jpg`, `/public/images/servos-inspection.jpg`).
  - Hoàn tất: `/`, `/mua-ban`, `/linh-kien`, `/san-pham/[slug]`, `/thanh-toan` (nháp tự lưu, idempotency key, VietQR giữ nguyên), `/tra-cuu-don`, `/bao-gia`, `/sua-chua`, `/bao-duong`, 6 trang `/dich-vu/[slug]`, `/kien-thuc`, `/kien-thuc/[slug]`, `/gioi-thieu`, `/lien-he`, 4 trang `/chinh-sach/*`, `not-found`, `error`.
  - Chat widget chỉ lazy-load khi người dùng bấm mở.
- **Giai đoạn 5 (Trang quản trị)**:
  - `/admin` (Supabase Auth form) và `/admin/dashboard` (Server Component kiểm tra `requireAdminPage()`).
  - Các tab: Tổng quan, Đơn hàng (+ chi tiết + đổi trạng thái lưu lịch sử + xuất CSV an toàn), Sản phẩm (+ thông số + giá VND/liên hệ + upload ảnh), Danh mục, Bài viết (+ xem trước SEO + lọc XSS), Yêu cầu báo giá.
- **Giai đoạn 6 (SEO & Kiểm chứng)**:
  - Cập nhật `app/sitemap.ts` (gồm sản phẩm động, bài viết, trang tĩnh/chính sách, 6 trang local SEO) và `app/robots.ts`.
  - Gỡ `framer-motion` và `@vercel/analytics` khỏi `package.json`.
  - Viết `docs/TEST.md`.
  - Chạy `npx tsc --noEmit`, `npm run lint`, `npm run build` đều đạt 0 lỗi.

## Còn lại (cần thực hiện ngoài container)
- Repo trong container không có `.git`: bạn cần đưa mã lên nhánh `nang-cap-toan-dien` trên GitHub, mở PR và kiểm tra preview.
- Chạy `supabase/01_truoc_khi_deploy.sql` và `supabase/02_sau_khi_deploy.sql` trên Supabase Dashboard thật (sau khi backup DB).
- Tạo user `<EMAIL_ADMIN>` trong Supabase Auth và điền biến môi trường thật trên nền tảng deploy.
- Xoay vòng các khóa cũ (`ADMIN_PASSWORD`, `ADMIN_SESSION_SECRET`, rà soát lịch sử GitHub).
- Đo Lighthouse mobile, Slow 3G, giao diện 360px thật và test `bun audit` (hoặc tạo `package-lock.json` để chạy `npm audit`).

## Phần 1/10 — Vá lỗi kho và bảo mật
- [x] **Bước 1**: Dọn mật khẩu cũ, session secret cũ, mã endpoint Formspree và email cá nhân khỏi `docs/` và file SQL mẫu; lập danh sách mục chủ repo cần xoay vòng vì lịch sử git vẫn còn.
- [x] **Bước 2**: Đã tạo 4 migration SQL chạy lại được (kèm hoàn tác, ≤ 250 dòng/file, không DROP TABLE/TRUNCATE/DELETE): `004_inventory_settings_and_returns.sql`, `005_order_lifecycle_rpcs.sql`, `006_order_lifecycle_and_cron.sql`, `007_stock_return_receipt_rpc.sql`.
- [x] **Bước 3**: Thêm `lib/order-state.ts`, cập nhật `lib/types.ts`, `/api/orders` (IP SHA-256 + `create_order_atomic_v2` fallback + `expiresAt`), `/api/admin/orders` (RPC `transition_order_status_atomic`, lọc & xử lý `needs_attention`, `refundReason`, kèm `stockReturns`), `/api/orders/lookup` (trả `expiresAt`/`cancelledAt`); thêm `/api/admin/settings` và `/api/admin/stock-returns`.
- [x] **Bước 4**: Thêm `OrderExpiryCountdown.tsx` (hiển thị đếm ngược trên `/thanh-toan` và `/tra-cuu-don`), `OrderSettingsPanel.tsx` (cấu hình thời hạn giữ kho & giới hạn pending/SĐT/IP), `OrderLifecycleControls.tsx` (khóa luồng trạng thái, ô lý do hoàn tiền, cờ tiền về muộn, phiếu nhập trả); tích hợp tối thiểu vào `AdminDashboardClient.tsx` kèm lọc "Cần xử lý".
- [x] **Bước 5**: Thêm `tests/orders-inventory.test.ts` (test state machine, hủy 2 lần hoàn 1 lần, 2 người mua món cuối, đơn hết hạn hoàn kho, hạn mức SĐT/IP, tiền về muộn, phiếu nhập trả & hợp đồng SQL/API) và `supabase/migrations/008_inventory_verification_test.sql` (`BEGIN ... ROLLBACK` để kiểm chứng trực tiếp trên PostgreSQL thật).
- [x] **Bước 6**: Đã chạy `bun test` (24/24 đạt), `bun run typecheck` (0 lỗi), `bun run lint` (0 lỗi, 0 cảnh báo), `bun run build` (thành công), `bun audit` (0 lỗ hổng / 509 gói); đã cập nhật `docs/TEST.md`. (Chưa kiểm tra trên PostgreSQL/Supabase thật, `pg_cron` thật, Lighthouse/10 Mbps/360px, và chưa commit/PR do không có `.git`.)

### Chủ repo PHẢI đổi / rà soát (do lịch sử git cũ có thể vẫn lưu)
- Đổi mật khẩu admin Supabase Auth (không dùng lại mật khẩu cũ từng lộ) và bật MFA nếu có thể.
- Xoay vòng `SUPABASE_SERVICE_ROLE_KEY`, `GROQ_API_KEY`, `GEMINI_API_KEY`, `RESEND_API_KEY`, `TELEGRAM_BOT_TOKEN` (nếu từng lộ trong lịch sử commit hoặc file `.env`).
- Tạo lại `ADMIN_SESSION_SECRET` mới (nếu còn dùng ở dịch vụ khác) và vô hiệu/xóa form Formspree cũ nếu không còn dùng.
- Cân nhắc dọn lịch sử git công khai (hoặc chuyển repo sang private rồi rewrite history bằng `git filter-repo` / BFG) và thu hồi mọi token cũ trên GitHub/Vercel.
- Lưu ý: container không có `.git` nên bước này chưa tạo commit / PR được.

## Phần 2/10 — Dữ liệu nhiều và cache
- [x] **Bước 1**: Rà soát `lib/catalog.ts`, `/linh-kien`, `/mua-ban`, `/kien-thuc`, `app/sitemap.ts` và các admin API; tạo migration `supabase/migrations/009_search_unaccent_trgm_indexes.sql` (`unaccent` + `pg_trgm`, hàm `public.nat_unaccent`, cột/trigger `search_text` cho `products` và `posts`, GIN trigram index + B-tree index phân trang/sitemap, kèm hoàn tác, không DROP TABLE/TRUNCATE/DELETE).
- [ ] **Bước 2**: Thêm `lib/cache-tags.ts` và chuyển toàn bộ lọc/tìm/sắp xếp/đếm tổng/`range()` của `lib/catalog.ts` xuống PostgreSQL (chỉ select cột cần hiển thị, bỏ giới hạn 200), kèm cache theo tag (fallback an toàn nếu chưa chạy SQL 009).
- [ ] **Bước 3**: Cập nhật `/linh-kien`, `/mua-ban` (bỏ `force-dynamic`, dùng cache tag), `/kien-thuc` (bỏ giới hạn 60, phân trang thật ở server) và `app/sitemap.ts` (bỏ giới hạn 500, lấy hết slug theo lô).
- [ ] **Bước 4**: Phân trang server thật (`page`, `pageSize`, `q`, `total`) cho admin API (`products`, `posts`, `orders`, `quotes`) + điều khiển phân trang tối thiểu trên `AdminDashboardClient.tsx`, và gọi `revalidateTag` đúng tag khi lưu/xóa.
- [ ] **Bước 5**: Tạo script benchmark dữ liệu giả **chỉ cho DB thử** (5.000 sản phẩm, 1.000 bài viết, đo p95 < 200 ms) và thêm `tests/catalog-pagination.test.ts`.
- [ ] **Bước 6**: Chạy `lint`, `typecheck`, `test`, `build`, `audit`; ghi kết quả thật và mục chưa kiểm tra được vào `docs/TEST.md` & `docs/TIEN_DO.md`.

## Phần 3/10 — Phản hồi tức thì, ảnh, chuyển động
*(Lưu ý: Phần 2/10 đang dừng sau Bước 1 do chuyển sang yêu cầu Phần 3/10.)*
- [x] **Bước 1**: Tạo `components/ui/Skeletons.tsx` (207 dòng) và thêm 7 file `loading.tsx` đúng kích thước (giảm CLS) cho `/`, `/linh-kien`, `/mua-ban`, `/san-pham/[slug]`, `/kien-thuc`, `/kien-thuc/[slug]`, `/admin/dashboard`.
- [ ] **Bước 2**: Thêm banner mất mạng (`NetworkStatusBanner`), hoàn tác giỏ hàng tức thì (`CartContext` + toast undo), kiểm tra lưu nháp & trạng thái đang gửi/chống bấm hai lần trên `QuoteForm`, `/thanh-toan`, `/tra-cuu-don`.
- [ ] **Bước 3**: Cài `sharp` và nâng cấp `/api/admin/upload/route.ts` (xoay đúng chiều EXIF, xóa metadata EXIF, xuất WebP ≤ 1600px, giới hạn `limitInputPixels`, tạo ảnh mờ giữ chỗ `blurDataURL`).
- [ ] **Bước 4**: Tạo helper nén/thu nhỏ ảnh ≤ 1600px ở trình duyệt (`lib/client-image.ts`) và `MultiImageUploader.tsx` (kéo thả nhiều ảnh, tiến trình, thử lại từng ảnh lỗi), tích hợp vào `AdminDashboardClient.tsx`.
- [ ] **Bước 5**: Chuẩn hóa `next/image` (`sizes`, `priority` chỉ ảnh đầu trang, khung tỉ lệ cố định) và ảnh trong nội dung HTML bài viết (`lib/sanitize.ts` + `/kien-thuc/[slug]`).
- [ ] **Bước 6**: Thêm token chuyển động CSS 150–250 ms (`transform`/`opacity`, 1 easing, View Transitions không thư viện, `prefers-reduced-motion`); chạy `lint`, `typecheck`, `test`, `build`, `audit` và cập nhật `docs/TEST.md` & `docs/TIEN_DO.md`.

## Phần 4/10 — Header, menu 3 gạch, giao diện khách
*(Lưu ý: Phần 2/10 và Phần 3/10 đang dừng sau Bước 1 do chuyển sang yêu cầu Phần 4/10.)*
- [x] **Bước 1**: Tạo kho lưu client `lib/customer-lists.ts` (vừa xem tối đa 12, yêu thích 50, so sánh tối đa 3 — lưu `localStorage` có `try/catch` & validate dữ liệu), `components/catalog/ProductListActions.tsx` và trang thật `/da-luu` (`SavedListsClient.tsx` với bảng so sánh thông số kiểu `.spec-grid`).
- [ ] **Bước 2**: Tạo `/api/search/suggest` (rate limit, cắt ngắn `q`, escape LIKE, trả cột tối thiểu) và `components/layout/HeaderSearchBox.tsx` (debounce 250 ms, `AbortController` hủy request cũ, điều hướng phím mũi tên/Esc).
- [ ] **Bước 3**: Tạo menu 3 gạch trượt mượt `components/layout/MainDrawer.tsx` (cả máy tính & điện thoại, 4 nhóm Mua hàng / Dịch vụ / Tra cứu / Hỗ trợ, khóa cuộn, bẫy focus, Esc/bấm nền, vùng bấm ≥ 44px, hiện số lượng đã lưu thật).
- [ ] **Bước 4**: Nâng cấp `SiteHeader.tsx` (thanh phụ máy tính + thanh chính gọn), thêm thanh đáy 4 nút trên điện thoại (`MobileBottomBar.tsx`: Gọi, Zalo, Báo giá, Tra cứu) và đẩy `ChatWidget`/padding đáy để không che nút chat, toast hay nút đặt hàng.
- [ ] **Bước 5**: Nâng cấp trang sản phẩm (`/san-pham/[slug]` & `ProductPurchaseBox.tsx`): sao chép mã SKU, tình trạng kho, nhãn VAT minh bạch, bảo hành, hỏi Zalo kèm tên & mã hàng, gắn nút Yêu thích/So sánh & ghi nhận vừa xem.
- [ ] **Bước 6**: Bộ lọc danh mục (hãng, loại, tình trạng, khoảng giá lưu trên URL) trên `CatalogControls.tsx` + `lib/catalog.ts`; chạy `lint`, `typecheck`, `test`, `build`, `audit` và cập nhật `docs/TEST.md` & `docs/TIEN_DO.md`.

## Phần 5/10 — Admin: phân quyền, tổng quan, đơn hàng
*(Lưu ý: Phần 2/10, 3/10 và 4/10 đang dừng sau Bước 1 do chuyển sang yêu cầu Phần 5/10.)*
- [x] **Bước 1**: Tạo ma trận RBAC 5 vai trò (`lib/rbac.ts`: `owner`/`sales`/`warehouse`/`accountant`/`technician`, giữ tương thích `admin`), logger nhật ký bất biến có che dữ liệu nhạy cảm (`lib/audit-log.ts`), nâng cấp `lib/auth.ts` + `lib/types.ts` và tạo migration `supabase/migrations/010_admin_rbac_and_audit_logs.sql` (186 dòng, RLS theo vai trò, `admin_audit_logs`, cột đối soát chuyển khoản, kèm hoàn tác, không DROP TABLE/TRUNCATE/DELETE).
- [ ] **Bước 2**: Gắn kiểm tra quyền server & ghi nhật ký (trước/sau) vào các API quản trị hiện có; thêm `/api/admin/audit-logs` và `/api/admin/members`.
- [ ] **Bước 3**: Tạo shell quản trị chung (`components/admin/AdminShell.tsx`), route `/admin/nhat-ky` và `/admin/nhan-su` (giữ URL `/admin/dashboard`).
- [ ] **Bước 4**: Tạo route `/admin/tong-quan` và `/api/admin/overview` (doanh thu đã thanh toán, đơn chờ, hàng sắp hết, yêu cầu mới, phiếu sửa đang mở — bấm vào mở đúng danh sách gốc).
- [ ] **Bước 5**: Tạo route `/admin/don-hang` tách nhỏ (`OrdersWorkspace`, `OrderBulkBar`, `OrderPrintSlip`, `BankReconcileModal`) + API `/api/admin/orders/bulk` & `/api/admin/orders/reconcile`.
- [ ] **Bước 6**: Thêm `tests/rbac-audit.test.ts`, chạy `lint`, `typecheck`, `test`, `build`, `audit` và cập nhật `docs/TEST.md` & `docs/TIEN_DO.md`.




