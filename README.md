# N.A.T Automation — Web Platform & CMS Quản Trị Kỹ Thuật CNC

Hệ thống website của **Công Ty TNHH Tự Động Hóa N.A.T** (`tailieucnc.xyz`): sửa chữa, bảo dưỡng máy CNC; cung cấp linh kiện tự động hóa (Fanuc, Siemens, Mitsubishi, Yaskawa); bài viết kỹ thuật SEO và quản trị bằng điện thoại.

---

## Tech Stack

- **Framework**: Next.js 16.5 (App Router) + React 19.3 + TypeScript 5
- **Styling**: Tailwind CSS v4 + Lucide React + Be Vietnam Pro (`next/font/google`)
- **Database, Auth & Storage**: Supabase (PostgreSQL với RLS theo `public.is_admin()`)
- **AI Trợ lý kỹ thuật**: Groq (`openai/gpt-oss-120b`, timeout 15s) → Fallback Google Gemini (`@google/genai`, `gemini-3.5-flash-lite`)
- **Thanh toán**: VietQR (MB Bank, mã đơn ngẫu nhiên `NAT-XXXXXXXX`)
- **Trình quản lý gói**: **Bun** (chỉ giữ một file khóa `bun.lock`)

---

## Kiến trúc bảo mật thực tế

1. **Supabase Auth + bảng `public.admins`**:
   - Quyền admin xác định bằng `public.is_admin()` (kiểm tra `user_id = (select auth.uid())` trong `public.admins` với `is_active = true`), **không** cấp quyền cho `authenticated` tùy tiện.
   - Mọi trang `/admin/dashboard` và API `/api/admin/*` đều gọi `requireAdminPage()` / `requireAdminApi()` phía server. `proxy.ts` chỉ là lớp phụ.
   - Module dùng `SUPABASE_SERVICE_ROLE_KEY` có `import "server-only"`.
2. **Đặt hàng & trừ kho atomic (`/api/orders`)**:
   - Trình duyệt chỉ gửi `{ id, quantity }`, thông tin nhận hàng và `idempotencyKey`.
   - Server validate bằng Zod, gọi transaction PostgreSQL `create_order_atomic()` khóa dòng `FOR UPDATE`, tự tính giá VND từ DB, chống đơn trùng bằng `idempotency_key UNIQUE`, chặn sản phẩm "Liên hệ báo giá".
3. **Bảo vệ chung**:
   - Rate limit lưu bền trên PostgreSQL (`check_rate_limit`) cho đăng nhập, đặt hàng, yêu cầu sửa/báo giá, tra cứu, AI.
   - Lọc XSS bài viết bằng `sanitize-html`; mọi JSON-LD qua `safeJsonLd()`.
   - Kiểm tra magic-bytes và giới hạn dung lượng ảnh tải lên phía server.
   - Security headers: CSP (không dùng `unsafe-eval` trên production), HSTS, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, `frame-ancestors 'none'`.

---

## Cài đặt & chạy local

```bash
git clone https://github.com/sadboiznhatcoder/app.git
cd app
bun install
cp .env.example .env.local
bun run dev
```

Mở [http://localhost:3000](http://localhost:3000).

## Kiểm tra chất lượng & test

```bash
bun run lint
bun run typecheck
bun test
bun run build
bun audit
```

---

## Thiết lập cơ sở dữ liệu Supabase

Không chạy các file cũ trong `supabase/archive/`. Trên **Supabase Dashboard → SQL Editor**:

1. **Trước khi deploy code mới:** chạy `supabase/01_truoc_khi_deploy.sql` (chỉ thêm bảng/cột/hàm/index; code cũ vẫn chạy bình thường).
2. Tạo tài khoản admin trong **Authentication → Users → Add user**.
3. **Sau khi deploy & đăng nhập admin thành công:** chạy `supabase/02_sau_khi_deploy.sql` (bật RLS, gỡ toàn bộ policy cũ qua `pg_policies`, tạo policy chặt theo `public.is_admin()`).
4. Kiểm thử RLS bằng `supabase/migrations/003_rls_verification_test.sql`.

---

## Biến môi trường

| Tên biến | Bắt buộc | Phạm vi | Mô tả |
| :--- | :---: | :---: | :--- |
| `NEXT_PUBLIC_SITE_URL` | Có | Public | URL chính thức (VD: `https://tailieucnc.xyz`) |
| `NEXT_PUBLIC_SUPABASE_URL` | Có | Public | URL project Supabase |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Có | Public | Anon key (chỉ đọc dữ liệu công khai qua RLS) |
| `SUPABASE_SERVICE_ROLE_KEY` | Có | Server | Service role key (không dùng tiền tố `NEXT_PUBLIC_`) |
| `GROQ_API_KEY` | Khuyên dùng | Server | Khóa Groq cho AI chính |
| `GROQ_MODEL` | Không | Server | Mặc định: `openai/gpt-oss-120b` |
| `GEMINI_API_KEY` | Khuyên dùng | Server | Khóa Gemini cho AI dự phòng |
| `GEMINI_MODEL` | Không | Server | Mặc định: `gemini-3.5-flash-lite` |
| `TELEGRAM_BOT_TOKEN` / `TELEGRAM_CHAT_ID` | Không | Server | Thông báo đơn & yêu cầu sửa mới (không kèm PII) |
| `RESEND_API_KEY` / `RESEND_FROM_EMAIL` / `RESEND_TO_EMAIL` | Không | Server | Thông báo email dự phòng |

---

## Liên hệ

- **Công Ty TNHH Tự Động Hóa N.A.T**
- **Trụ sở**: 74 Đại Hưng, Lạc Thị, Ngọc Hồi, Thanh Trì, Hà Nội
- **Khu vực phục vụ**: Hà Nội, TP.HCM, Tây Ninh, Bình Dương, Đồng Nai, Long An
- **Hotline**: 0912.258.461
- **Website**: [tailieucnc.xyz](https://tailieucnc.xyz)
