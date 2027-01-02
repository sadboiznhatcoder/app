# Báo cáo Khảo sát Kỹ thuật (AUDIT) — N.A.T Automation

Ngày khảo sát: 2026-12-28
Trạng thái workspace: **Không phải git repository** (không có thư mục `.git`), nên chưa thể kiểm tra lịch sử commit, tạo nhánh `nang-cap-toan-dien`, push hay mở Pull Request tự động từ môi trường này.

## 1. Tổng quan trang, API và component hiện tại

### Các trang (App Router)
| Đường dẫn | Loại hiện tại | Chức năng | Tình trạng khảo sát |
|---|---|---|---|
| `/` (`app/page.tsx`) | Client Component | Trang chủ, popup liên hệ sau 1s, ticker tỷ giá `CurrencyBar`, danh sách 6 bài viết | Tải chậm (client fetch, popup đột ngột, ticker API ngoài, ảnh `<img>` thô) |
| `/mua-ban` (`app/mua-ban/page.tsx`) | Client Component | Danh sách máy CNC (`category = 'mua-ban'`), popup xem chi tiết | **Lỗi nghiêm trọng**: tự bật nút Sửa/Xóa ADMIN MODE nếu còn cookie `admin_session` |
| `/linh-kien` (`app/linh-kien/page.tsx`) | Client Component | Danh sách linh kiện (`category = 'linh-kien'`), thêm giỏ hàng | **Lỗi nghiêm trọng**: tương tự `/mua-ban`, không phân trang/lọc/tìm kiếm |
| `/sua-chua` (`app/sua-chua/page.tsx`) | Client Component | Form yêu cầu sửa chữa gửi Formspree (đã gỡ, `<FORM_ENDPOINT_DA_AN>`) | Chưa lưu DB `quote_requests`, chưa honeypot/rate limit |
| `/bao-duong` (`app/bao-duong/page.tsx`) | Server Component | Trang dịch vụ bảo dưỡng máy CNC | Chạy tốt nhưng chưa đồng bộ design system |
| `/dich-vu/[slug]` (`app/dich-vu/[slug]/page.tsx`) | Server Component (ISR) | 6 trang local SEO khu vực (Tây Ninh, TP.HCM, Bình Dương, Đồng Nai, Hà Nội, Long An) | Chạy tốt; cần giữ nguyên URL cũ |
| `/kien-thuc` (`app/kien-thuc/page.tsx`) | Server Component (ISR) | Danh sách bài viết SEO | Không phân trang, dùng `<img>` thô |
| `/kien-thuc/[slug]` (`app/kien-thuc/[slug]/page.tsx`) | Server Component (ISR) | Chi tiết bài viết SEO | Render text thuần `whitespace-pre-line`, chưa lọc HTML an toàn khi mở rộng rich text |
| `/thanh-toan` (`app/thanh-toan/page.tsx`) | Client Component | Giỏ hàng + form đặt hàng + VietQR MB Bank | Chưa lưu nháp form khi rớt mạng, chưa có idempotency key, chưa kiểm tra tồn kho |
| `/admin` (`app/admin/page.tsx`) | Client Component | Đăng nhập admin bằng username/password tự chế | **Nghiêm trọng**: dùng mật khẩu mặc định hardcode và lưu `localStorage` |
| `/admin/dashboard` (`app/admin/dashboard/page.tsx`) | Client Component | CRUD sản phẩm, bài viết cũ, bài viết SEO | **Nghiêm trọng**: chỉ check `checkAuth()` ở client (`localStorage`), gọi thẳng `supabase` bằng anon key; thiếu quản lý đơn hàng, danh mục, báo giá |

### Các API route
| API | Phương thức | Vấn đề hiện tại |
|---|---|---|
| `/api/admin/login` | POST | So sánh mật khẩu hardcode fallback (`<MAT_KHAU_CU_DA_XOA>`), secret mặc định hardcode, cookie `SameSite=Strict` |
| `/api/admin/logout` | POST | Chỉ xóa cookie custom |
| `/api/admin/session` | GET | Xác minh HMAC cookie với fallback secret hardcode |
| `/api/orders` | POST | **Nghiêm trọng**: tin tưởng `price` từ client để tính `totalAmount`, không kiểm tra tồn kho, không transaction, không idempotency key, rate limit chỉ trong RAM |
| `/api/chat` | POST | **Cao**: fallback model Groq không hợp lệ (`openai/gpt-oss-120b`, `qwen/qwen3.8-27b`), dùng `generateContent` cũ thay vì Interactions API (`@google/genai`), rate limit chỉ trong RAM, truy vấn toàn bộ `products` và `posts` không giới hạn |

### Thành phần khác
- `app/ChatWidget.tsx`, `app/ChatWidgetLoader.tsx`: Widget chat AI tải động ở mọi trang (`ssr: false`).
- `app/components/CurrencyBar.tsx`: Gọi API ngoài `open.er-api.com` ngay khi tải trang chủ (làm chậm FCP/LCP).
- `app/components/CartFloatingButton.tsx`: Nút giỏ hàng nổi.
- `app/utils/CartContext.tsx`: Lưu giỏ hàng vào `localStorage` (`nat-cart`), có helper `parseVietnamesePrice` tự nhân 1.000 nếu giá < 100.000 (dễ gây sai giá khi migrate dữ liệu!).
- `proxy.ts`: Proxy Next.js 16 chặn `/admin/*` bằng HMAC cookie cũ (chỉ là lớp phụ).

## 2. Nguồn dữ liệu hiện tại
- **Firebase**: **Không tồn tại** trong repo (không có dependency, không có file config hay import Firebase nào). Toàn bộ dự án chỉ dùng **Supabase**.
- **Code cứng**: Không có danh sách sản phẩm code cứng. Chỉ có danh sách 6 khu vực local SEO (`serviceAreas`) trong `/dich-vu/[slug]`.
- **Supabase**:
  - `products`: đọc từ `/`, `/mua-ban`, `/linh-kien`, `/api/chat`, `/admin/dashboard`; ghi từ `/admin/dashboard` (bằng **anon key**!).
  - `posts`: đọc từ `/`, `/kien-thuc`, `/kien-thuc/[slug]`, `/sitemap.xml`, `/api/chat`, `/admin/dashboard`; ghi từ `/admin/dashboard` (bằng **anon key**!).
  - `orders`: ghi từ `/api/orders` (ưu tiên `service_role`, fallback nguy hiểm sang `anon`!).
  - Storage bucket `images`: đọc public, tải lên từ `/admin/dashboard` bằng **anon key**!

## 3. Nguyên nhân gốc của lỗi "tự sang chế độ admin"
1. `app/admin/page.tsx` gọi `/api/admin/login` (cấp cookie `admin_session`) **và** gọi `loginAdmin()` lưu `localStorage.isLoggedIn = "true"` + cookie thường `isLoggedIn=true`.
2. Trên hai trang công khai `/mua-ban` và `/linh-kien`, `useEffect` tự gọi `GET /api/admin/session` và bật badge `ADMIN MODE` + nút Sửa/Xóa ngay trên giao diện khách hàng khi cookie `admin_session` còn hiệu lực (24 giờ).
3. Trong `/admin/dashboard/page.tsx`, xác thực chỉ dựa trên `checkAuth()` đọc `localStorage` / cookie JS `isLoggedIn` mà **không kiểm tra phiên server** — bất kỳ ai tự đặt `localStorage.setItem("isLoggedIn", "true")` đều mở được giao diện dashboard (mọi thao tác ghi đều đi bằng anon key).
4. **Giải pháp**: Chuyển hoàn toàn sang **Supabase Auth + bảng `admins`**, kiểm tra ở server cho mọi trang `/admin/*` và API `/api/admin/*`. Gỡ bỏ toàn bộ `ADMIN MODE` khỏi `/mua-ban` và `/linh-kien`.

## 4. Thông tin VietQR đang sử dụng (KHÔNG THAY ĐỔI)
Trích xuất từ `app/thanh-toan/page.tsx`:
- Ngân hàng: **MB Bank (Quân Đội)** — mã `MB`
- Số tài khoản: **`86886688686686`**
- Chủ tài khoản: **`N.A.T AUTOMATION`**
- Mẫu URL VietQR: `https://img.vietqr.io/image/MB-86886688686686-compact2.png?amount={SO_TIEN_NGUYEN}&addInfo={MA_DON}&accountName=N.A.T%20AUTOMATION`

## 5. Biến môi trường & Khóa bí mật
- **Trong code có giá trị mặc định nhạy cảm (PHẢI XOÁ & ĐỔI)**:
  - `ADMIN_PASSWORD` fallback hardcode: `<MAT_KHAU_CU_DA_XOA>` (`app/utils/env.ts`, `app/api/admin/login/route.ts`).
  - `ADMIN_USERNAME` fallback hardcode: `<TEN_DANG_NHAP_CU_DA_XOA>`.
  - `ADMIN_SESSION_SECRET` fallback hardcode: `<SESSION_SECRET_CU_DA_XOA>` (`proxy.ts`, `/api/admin/login`, `/api/admin/session`).
- **Lịch sử git**: Chưa kiểm tra được (không có `.git` trong môi trường). Cần quét lại trên GitHub/máy cá nhân nếu repo từng commit `.env*` hoặc key.
- **Biến môi trường cần có sau nâng cấp**: Xem `.env.example`.

## 6. Phân loại lỗi theo mức độ
### Nghiêm trọng
1. `supabase-master-setup.sql` đặt `FOR ALL USING (true)` trên `products`, `posts`, và `storage.objects` (`images`) → ai có anon key cũng sửa/xóa được sản phẩm, bài viết và ảnh.
2. `orders-schema.sql` cho mọi `authenticated` đọc/cập nhật toàn bộ `orders`, và `anon` insert thẳng không qua server.
3. `/api/orders` nhận `price` từ client để tính `totalAmount`, không kiểm tra tồn kho, không transaction, không idempotency key.
4. Auth admin tự chế với mật khẩu mặc định `<MAT_KHAU_CU_DA_XOA>`, secret mặc định hardcode, dashboard kiểm tra bằng `localStorage`.
5. `app/admin/dashboard`, `/mua-ban`, `/linh-kien` thực hiện ghi/xóa Supabase trực tiếp từ client bằng anon key.

### Cao
6. `next` đang ở `16.1.4` (cần nâng lên `>= 16.5.2`) và React chưa bản vá mới nhất.
7. `/api/chat` cấu hình model Groq không hợp lệ và dùng API Gemini cũ (`generateContent`), dễ lỗi 404/400.
8. Rate limit chỉ lưu trong bộ nhớ (`Map`), mất hiệu lực khi server khởi động lại hoặc chạy đa instance.
9. Không có security headers (CSP, HSTS, X-Content-Type-Options, Referrer-Policy, Permissions-Policy).
10. Không có trang chi tiết sản phẩm (`/san-pham/[slug]`), trang tra cứu đơn, báo giá gia công, chính sách, 404/500 chuyên nghiệp.
11. Chưa lọc HTML chống XSS khi hiển thị nội dung bài viết và chưa chống CSV formula injection khi xuất file.

### Vừa
12. `framer-motion` thừa trong `package.json`.
13. Trang chủ là Client Component, có popup chặn ngay sau 1 giây, gọi API tỷ giá ngoài (`CurrencyBar`), dùng `<img>` thô.
14. Không phân trang sản phẩm/bài viết; thiếu index và cột `price_vnd`, `is_contact_price`, `specs`, `sku`, `slug`, `is_published`.
15. `CartContext` tự nhân 1.000 nếu giá < 100.000 (rủi ro sai lệch giá sản phẩm rẻ).
16. Thiếu trang quản trị đơn hàng, danh mục, báo giá và lịch sử đổi trạng thái đơn.

### Thấp
17. Cảnh báo ESLint: 22 warnings (`no-img-element`, thiếu `alt`, biến không dùng).
18. Thiếu `lib/site-config.ts` tập trung thông tin liên hệ.

## 7. Số đo ban đầu (trước nâng cấp)
- **Dung lượng JS từng trang**: Chưa đo được số gzip chi tiết từ production bundle của bản gốc trước khi nâng cấp.
- **Lighthouse mobile**: **Chưa kiểm tra** (môi trường container không có Chrome/Lighthouse CLI và không kết nối DB thật).
- **Build & Lint ban đầu (sau bước import migration)**: `npm run build` thành công, `npm run lint` 0 lỗi / 22 cảnh báo.
