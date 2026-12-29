# TIẾN ĐỘ NÂNG CẤP — N.A.T Automation

Cập nhật lần cuối: Hoàn tất mã nguồn các giai đoạn 0–6 trong môi trường container.

## Đã hoàn thành
- **Giai đoạn 0 (Khảo sát)**: Viết `docs/AUDIT.md`, xác định nguyên nhân gốc lỗi tự vào admin, lỗ hổng SQL cũ, lộ mật khẩu cứng và cấu hình VietQR cần giữ nguyên.
- **Giai đoạn 1 (Cơ sở dữ liệu & SQL)**:
  - Thống nhất nền tảng về Supabase (không có Firebase trong repo).
  - Viết `supabase/01_truoc_khi_deploy.sql` (tương thích ngược, idempotent, không xóa dữ liệu, RPC `create_order_atomic` và `check_rate_limit`, bucket `images`, cấp admin đầu tiên cho `minhnhat1234depjai@gmail.com`).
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
- Tạo user `minhnhat1234depjai@gmail.com` trong Supabase Auth và điền biến môi trường thật trên nền tảng deploy.
- Xoay vòng các khóa cũ (`ADMIN_PASSWORD`, `ADMIN_SESSION_SECRET`, rà soát lịch sử GitHub).
- Đo Lighthouse mobile, Slow 3G, giao diện 360px thật và test `bun audit` (hoặc tạo `package-lock.json` để chạy `npm audit`).
