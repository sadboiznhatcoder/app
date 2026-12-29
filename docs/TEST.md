# BÁO CÁO KIỂM THỬ — N.A.T Automation

Cập nhật: sau khi hoàn tất viết lại toàn bộ các trang, API, bảo mật và tài liệu bàn giao.

| Hạng mục kiểm thử | Trạng thái | Ghi chú thực tế |
| --- | --- | --- |
| TypeScript (`npx tsc --noEmit`) | **ĐẠT** | 0 lỗi kiểu dữ liệu sau khi nâng cấp Next.js 16.5.3 / React 19.3.1 và xóa bỏ toàn bộ file cũ. |
| ESLint (`npm run lint`) | **ĐẠT** | 0 lỗi; đã xử lý sạch cảnh báo unused variable trước lần chạy cuối. |
| Production Build (`npm run build`) | **ĐẠT** | Build standalone thành công với tất cả route public, API và admin. |
| Gỡ bỏ hoàn toàn lỗi tự vào chế độ admin | **ĐẠT (mã nguồn)** | Đã xóa `localStorage.isLoggedIn`, cookie `isLoggedIn`, `app/utils/auth.ts`, `app/utils/auth-server.ts`, mật khẩu cứng `66771508` và toàn bộ khối `ADMIN MODE` khỏi `/mua-ban`, `/linh-kien`. |
| Bảo vệ route/API quản trị phía server | **ĐẠT (mã nguồn)** | `/admin/dashboard` gọi `requireAdminPage()`; toàn bộ `/api/admin/*` gọi `requireAdminApi()` và kiểm tra `public.admins` + `isSameOriginRequest()`. |
| Lọc XSS cho nội dung bài viết | **ĐẠT (mã nguồn)** | `sanitizePostHtml()` bằng `sanitize-html` được chạy cả khi lưu ở `/api/admin/posts` và khi render tại `/kien-thuc/[slug]`. |
| Chống tạo đơn trùng & tính tiền phía server | **ĐẠT (mã nguồn)** | Checkout gửi `idempotencyKey` (`crypto.randomUUID()`), server gọi `create_order_atomic()` khóa dòng `FOR UPDATE`, tự tính tổng VND từ DB, tạo mã `NAT-` ngẫu nhiên không lộ tên/SĐT. |
| Kiểm tra không lộ secret `NEXT_PUBLIC_` | **ĐẠT** | Quét mã nguồn bằng `grep` không còn `NEXT_PUBLIC_*(SECRET|SERVICE_ROLE|GEMINI|GROQ|RESEND|TELEGRAM)`. |
| Giữ nguyên tài khoản VietQR | **ĐẠT** | `lib/site-config.ts` giữ nguyên `MB`, `86886688686686`, `N.A.T AUTOMATION`. |
| `npm audit --omit=dev` | **CHƯA KIỂM TRA** | Dự án dùng `bun.lock` thay vì `package-lock.json`; `npm audit` báo `ENOLOCK`. Cần chạy `bun audit` hoặc tạo lockfile riêng trên máy dev khi kiểm tra lỗ hổng. |
| Test RLS trực tiếp bằng anon key trên Supabase thật | **CHƯA KIỂM TRA** | Môi trường container không có kết nối và không được phép chạy SQL trên DB thật. Sau khi chạy `supabase/01_truoc_khi_deploy.sql` và `02_sau_khi_deploy.sql`, cần kiểm tra theo câu SQL cuối mỗi file. |
| Test đăng nhập admin, đặt hàng, tra cứu đơn, tải ảnh thật | **CHƯA KIỂM TRA** | Cần cấu hình `.env` thật (Supabase URL, anon key, service role key) và tài khoản `minhnhat1234depjai@gmail.com` trong Supabase Auth. |
| Test AI chat trực tiếp (Gemini / Groq) | **CHƯA KIỂM TRA** | Môi trường không có `GEMINI_API_KEY` / `GROQ_API_KEY` thật; đã viết fallback sang Groq và fallback thông tin liên hệ khi lỗi/thiếu key. |
| Lighthouse mobile & kiểm thử Slow 3G | **CHƯA KIỂM TRA** | Môi trường container không có trình duyệt Chrome/Lighthouse để đo điểm số và dung lượng tải thực tế. |
| Kiểm tra giao diện thực tế ở màn hình 360px | **CHƯA KIỂM TRA** | Đã thiết kế responsive theo lưới 2 cột mobile, tap target ≥ 44px, bảng admin cuộn ngang, menu drawer di động; cần mở trực tiếp trên điện thoại/DevTools để xác nhận. |
| Tạo nhánh `nang-cap-toan-dien` & commit/PR GitHub | **CHƯA KIỂM TRA** | Container hiện tại không chứa thư mục `.git` (`git status` báo `fatal: not a git repository`). |
