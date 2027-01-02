# CHECKLIST BÀN GIAO & VẬN HÀNH — N.A.T Automation (`tailieucnc.xyz`)

Tài liệu tổng hợp sau lộ trình nâng cấp 10 phần. Mọi thao tác trên database thật **bắt buộc backup trước** và chạy thử trên bản sao (staging) nếu có.

---

## 1. Bảo mật & xoay vòng khóa (ưu tiên trước khi mở công khai)

Do lịch sử git cũ có thể vẫn giữ thông tin nhạy cảm, chủ hệ thống cần thực hiện:

- [ ] Đổi mật khẩu tài khoản admin Supabase Auth (không dùng lại mật khẩu cũ) và bật **MFA**.
- [ ] Xoay vòng các khóa nếu từng xuất hiện trong git hoặc `.env`: `SUPABASE_SERVICE_ROLE_KEY`, `GROQ_API_KEY`, `GEMINI_API_KEY`, `RESEND_API_KEY`, `TELEGRAM_BOT_TOKEN`.
- [ ] Thu hồi token GitHub/Vercel cũ (nếu có) và dọn lịch sử git nhạy cảm (chuyển repo sang private hoặc dùng `git filter-repo` / BFG).
- [ ] Tắt form Formspree cũ (nếu trước đây từng dùng).
- [ ] Rà lại thư mục dư `app/Nsb05zz-s-digital-marketing-web/` (chỉ có `README.md`) và tự xóa nếu không cần.

---

## 2. Cấu hình biến môi trường

Xem tên biến chuẩn tại `.env.example`.

### Bắt buộc để chạy đầy đủ web & quản trị
- `NEXT_PUBLIC_SITE_URL` *(ví dụ: `https://tailieucnc.xyz`)*
- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY` *(chỉ đặt ở server, không dùng tiền tố `NEXT_PUBLIC_`)*
- `ADMIN_EMAIL` *(nếu dùng ở script khởi tạo/đối chiếu)*

### AI tư vấn kỹ thuật (chỉ bật khi có khóa thật)
- `GROQ_API_KEY`, `GROQ_MODEL` *(chính)*
- `GEMINI_API_KEY`, `GEMINI_MODEL` *(dự phòng)*

### Tích hợp tùy chọn — ĐỂ TRỐNG nếu chưa dùng (không điền giá trị giả)
Web chạy bình thường khi bỏ trống; tính năng tương ứng tự tắt êm và trang Tổng quan Admin hiển thị **“Chưa cấu hình”**:
- Email thông báo (Resend): `RESEND_API_KEY`, `RESEND_FROM_EMAIL`, `RESEND_TO_EMAIL`
- Báo đơn Telegram: `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`
- Cổng API hóa đơn điện tử (HĐĐT): `EINVOICE_PROVIDER_WEBHOOK_URL`, `EINVOICE_PROVIDER_API_KEY` *(chỉ nhận URL `https://` công khai, tự chặn localhost/IP nội bộ)*

---

## 3. Thứ tự chạy SQL trên Supabase (sau khi đã backup)

Các file nằm trong `supabase/migrations/` (chạy lần lượt, giữ nguyên thứ tự; tất cả đều idempotent):

1. `001_schema_and_rpcs.sql` — bảng lõi và RPC đặt hàng cơ bản.
2. `002_rls_and_storage.sql` — RLS, Storage bucket và câu `INSERT`/`SELECT` kiểm tra bảng `admins` *(thay `REPLACE_WITH_ADMIN_EMAIL` ở câu `INSERT` trước khi chạy; câu `SELECT` cuối dùng cột `a.user_id`)*.
3. `003_rls_verification_test.sql` — kiểm thử quyền RLS (chạy trong `BEGIN ... ROLLBACK`).
4. `004_inventory_settings_and_returns.sql` — bảng `app_settings` (giữ tồn kho 45 phút, giới hạn 3 đơn/SĐT, 5/IP), cột hết hạn/hoàn kho và phiếu trả hàng.
5. `005_order_lifecycle_rpcs.sql` — `create_order_atomic_v2` chống âm kho & giới hạn đơn pending.
6. `006_order_lifecycle_and_cron.sql` — `transition_order_status_atomic`, hoàn kho đúng 1 lần và lịch `pg_cron` tự hủy đơn quá hạn.
7. `007_stock_return_receipt_rpc.sql` — `create_stock_return_atomic` cho đơn đã giao/hoàn tất.
8. `008_inventory_verification_test.sql` — kiểm thử giao dịch kho thật trong `BEGIN ... ROLLBACK`.
9. `009_search_unaccent_trgm_indexes.sql` — `unaccent` + `pg_trgm`, hàm `public.nat_unaccent` và index phân trang/tìm kiếm.
10. `010_admin_rbac_and_audit_logs.sql` — phân quyền 5 vai trò nhân sự, `admin_audit_logs` bất biến và cột đối soát chuyển khoản.
11. `011_inventory_ledger_and_customers.sql` — thẻ kho `stock_movements`, RPC `adjust_product_stock_atomic` và bảng `customers`.
12. `012_quotes_repair_workflow.sql` — quy trình báo giá/sửa chữa và bảng `quote_status_history`.
13. `013_document_sequences_and_tax.sql` — bộ đếm chứng từ nối tiếp (`BH`/`NK`/`XK`/`HT`/`BG`), `next_document_number` và cột thuế VAT (`sellerTaxCode` để trống chờ kế toán nhập).
14. `014_einvoices_and_accounting.sql` — bảng `einvoice_records` và 6 cột tóm tắt HĐĐT trên `orders`.

*Tùy chọn chỉ chạy trên DB thử nghiệm (không chạy trên DB thật)*: `supabase/benchmarks/seed_and_bench_5k_products_1k_posts.sql`.

---

## 4. Thiết lập kế toán & thông tin pháp lý sau deploy

- [ ] Đăng nhập `/admin` bằng tài khoản Chủ hệ thống, mở tab **Đơn hàng → Cấu hình chứng từ & thuế**.
- [ ] Nhập **Mã số thuế bên bán (`sellerTaxCode`)** thật (10 hoặc 10-3 số), chọn mặc định giá gồm/chưa VAT, thuế suất và kiểm tra ngưỡng `20.000.000 đ`.
- [ ] Tạo/phân quyền tài khoản nhân sự ở tab **Phân quyền & Nhật ký** (`owner`, `accountant`, `warehouse`, `sales`, `technician`).
- [ ] Kiểm tra lại thông tin VietQR hiển thị trên `/thanh-toan`, `/chinh-sach/dieu-khoan` và bản in phiếu (MB Bank, `86886688686686`, `N.A.T AUTOMATION`).
- [ ] Khi chưa dùng cổng API HĐĐT, kế toán đối soát tiền về → xuất HĐĐT trên phần mềm ngoài → nhập ký hiệu/số hóa đơn và link tra cứu `https://` trong chi tiết đơn hàng.

---

## 5. Checklist nghiệm thu thực tế (chưa kiểm tra được trong container)

- [ ] **Supabase thật**: đặt 2 đơn mua món cuối cùng đồng thời (chỉ 1 đơn thành công); hủy đơn đã thanh toán hai lần liên tiếp (chỉ hoàn kho 1 lần); kiểm tra `pg_cron` tự hủy đơn quá hạn.
- [ ] **Phân quyền 5 vai trò**: đăng nhập từng vai trò kiểm tra RLS trực tiếp trên DB và chặn thao tác trái quyền qua API.
- [ ] **Tải ảnh & `sharp`**: tải ảnh chụp điện thoại dọc có EXIF/GPS, xác nhận ảnh sau tải xoay đúng chiều, đã xóa EXIF và chuyển sang WebP.
- [ ] **Excel / CSV & in A4**: mở file CSV xuất từ 5 bảng và **Bảng kê GTGT** trên Microsoft Excel Windows/macOS (không lỗi dấu tiếng Việt, giữ số `0` đầu SĐT, trung hòa công thức `= + - @`); thử `In phiếu` khổ A4.
- [ ] **Điện thoại thật**: kiểm tra `MobileMenuDrawer`, bộ lọc mobile, thanh mua nhanh dính đáy (`safe-area-inset-bottom`), hoàn tác giỏ hàng và cảnh báo mất mạng.
- [ ] **Hiệu năng & SEO**: đo Lighthouse mobile / mạng 10 Mbps – 150 ms; gửi `https://tailieucnc.xyz/sitemap.xml` lên Google Search Console và xác nhận không có lỗi `/tra-cuu-don` bị `noindex`/`Disallow`; kiểm tra `/manifest.webmanifest`, `/robots.txt` và thẻ chia sẻ Zalo/Facebook (`og-image.png`).
