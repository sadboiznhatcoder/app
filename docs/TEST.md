# BÁO CÁO KIỂM THỬ — N.A.T Automation

Cập nhật: sau khi hoàn tất **Phần 1/10 (Vá lỗi kho và bảo mật)** — Bước 1 đến Bước 6.

| Hạng mục kiểm thử | Trạng thái | Ghi chú thực tế |
| --- | --- | --- |
| Kiểm thử tự động (`bun test`) | **ĐẠT** | 24/24 test đạt (`tests/core.test.ts` + `tests/orders-inventory.test.ts`): giá VND, chặn mua sản phẩm liên hệ, AI an toàn/che PII, XSS/URL/JSON-LD/CSV, giữ nguyên VietQR MB Bank, state machine đơn chặt, hủy 2 lần chỉ hoàn kho 1 lần (tuần tự & đồng thời), 2 người mua món cuối chỉ 1 người được, đơn hết hạn tự hủy & hoàn kho 1 lần, hạn mức pending SĐT/IP, cờ tiền về muộn, phiếu nhập trả & hợp đồng SQL/API. |
| TypeScript (`bun run typecheck` / `tsc --noEmit`) | **ĐẠT** | 0 lỗi kiểu dữ liệu. |
| ESLint (`bun run lint` / `eslint .`) | **ĐẠT** | 0 lỗi, 0 cảnh báo. |
| Production Build (`bun run build`) | **ĐẠT** | Build thành công trên Next.js 16.5.3 (Turbopack) + React 19.3.1. |
| Kiểm tra lỗ hổng phụ thuộc (`bun audit`) | **ĐẠT** | Không phát hiện lỗ hổng (đã kiểm tra 509 gói). |
| Dọn bí mật cũ khỏi `docs/` & SQL mẫu | **ĐẠT** | Quét lại không còn mật khẩu cứng cũ, session secret cũ, endpoint Formspree hay email cá nhân trong repo hiện tại. |
| Giữ nguyên tài khoản VietQR | **ĐẠT** | `MB`, `86886688686686`, `N.A.T AUTOMATION` được khóa bằng unit test. |
| Test RPC kho trực tiếp trên PostgreSQL thật & `pg_cron` | **CHƯA KIỂM TRA** | Container không kết nối DB thật; đã sẵn sàng `supabase/migrations/008_inventory_verification_test.sql` (`BEGIN ... ROLLBACK`) để chạy sau khi áp dụng `004`–`007`. |
| Test RLS trực tiếp trên Supabase thật | **CHƯA KIỂM TRA** | Đã sẵn sàng `supabase/migrations/003_rls_verification_test.sql` (`BEGIN ... ROLLBACK`). |
| Test đăng nhập admin, đặt hàng, tra cứu `NAT-`/`SC-`/`BG-`, AI thật | **CHƯA KIỂM TRA** | Cần `.env` thật (Supabase, Groq, Gemini) và tạo user `<EMAIL_ADMIN>` trong Supabase Auth. |
| Đo Lighthouse mobile / 10 Mbps (150ms) / JS gzip / 360px thật | **CHƯA KIỂM TRA** | Container không có Chrome/Lighthouse. |
| Nhánh git riêng, commit & Pull Request GitHub | **CHƯA KIỂM TRA** | Container không có thư mục `.git`. |
