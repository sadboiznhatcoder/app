# BÁO CÁO KIỂM THỬ — N.A.T Automation

Cập nhật: sau khi hoàn tất Bài 0–12 (bao gồm sửa lỗi regex che SĐT cho AI, hiển thị ảnh/khu vực/mã lỗi trong admin, viết test tự động bằng `node:test` chạy trên `bun test`).

| Hạng mục kiểm thử | Trạng thái | Ghi chú thực tế |
| --- | --- | --- |
| Kiểm thử tự động (`bun test`) | **ĐẠT** | 17/17 test đạt (`tests/core.test.ts`): định dạng giá VND, chặn mua sản phẩm giá liên hệ, chuẩn hóa SĐT & slug tiếng Việt, model AI mặc định (`openai/gpt-oss-120b` / `gemini-3.5-flash-lite`), lọc `<think>`/`<reasoning>`, che PII (đã bắt và sửa lỗi regex bỏ sót SĐT `0912.258.461`), lọc XSS HTML, kiểm tra URL an toàn, `safeJsonLd`, chống formula injection CSV, giữ nguyên VietQR MB Bank, hợp đồng `idempotencyKey`/`create_order_atomic`, `requireAdminApi`/`requireAdminPage`, `import "server-only"`. |
| TypeScript (`bun run typecheck` / `tsc --noEmit`) | **ĐẠT** | 0 lỗi kiểu dữ liệu (gồm cả mã ứng dụng và `tests/core.test.ts`). |
| ESLint (`bun run lint`) | **ĐẠT** | 0 lỗi, 0 cảnh báo (đã đổi `<img>` ảnh lỗi trong modal admin sang `next/image` `unoptimized`). |
| Production Build (`bun run build`) | **ĐẠT** | Build thành công trên Next.js 16.5.3 (Turbopack) + React 19.3.1. |
| Kiểm tra lỗ hổng phụ thuộc (`bun audit`) | **ĐẠT** | Không phát hiện lỗ hổng nào. |
| Quét khóa bí mật trong mã nguồn | **ĐẠT** | Không phát hiện khóa bí mật hay `NEXT_PUBLIC_*(SECRET|SERVICE_ROLE|GEMINI|GROQ|RESEND|TELEGRAM)` rò rỉ. |
| Gỡ bỏ hoàn toàn lỗi tự vào chế độ admin | **ĐẠT (mã nguồn)** | Đã xóa `localStorage.isLoggedIn`, cookie `isLoggedIn`, các file `app/utils/auth*.ts`, mật khẩu cứng và toàn bộ khối `ADMIN MODE` cũ. |
| Giữ nguyên tài khoản VietQR | **ĐẠT** | `lib/site-config.ts` giữ nguyên `MB`, `86886688686686`, `N.A.T AUTOMATION` (được khóa bằng unit test). |
| Test RLS trực tiếp trên Supabase thật | **CHƯA KIỂM TRA** | Container không kết nối DB thật và không được phép chạy SQL trên DB thật. Đã chuẩn bị `supabase/migrations/003_rls_verification_test.sql` (`BEGIN ... ROLLBACK`) để chạy sau khi áp dụng file 01 & 02. |
| Test đăng nhập admin, đặt hàng, tra cứu `NAT-`/`SC-`/`BG-`, tải ảnh lỗi thật | **CHƯA KIỂM TRA** | Cần cấu hình `.env` thật (Supabase URL, anon key, service role key) và tạo tài khoản `minhnhat1234depjai@gmail.com` trong Supabase Auth. |
| Test AI chat trực tiếp (Groq / Gemini) | **CHƯA KIỂM TRA** | Không có `GROQ_API_KEY` / `GEMINI_API_KEY` thật trong container. |
| Lighthouse mobile & kiểm thử Slow 3G | **CHƯA KIỂM TRA** | Container không có Chrome/Lighthouse để đo điểm số và tốc độ tải thực tế. |
| Kiểm tra giao diện thực tế ở màn hình 360px | **CHƯA KIỂM TRA** | Đã thiết kế responsive mobile-first nhưng cần mở trực tiếp trên thiết bị thật hoặc DevTools. |
| Tạo nhánh `nang-cap-web`, commit & mở PR GitHub | **CHƯA KIỂM TRA** | Container hiện tại không có thư mục `.git` (`fatal: not a git repository`). |
