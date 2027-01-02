import type { Metadata } from "next";
import Link from "next/link";
import { SITE_CONFIG } from "@/lib/site-config";
import { buildPageMetadata } from "@/lib/seo";

export const metadata: Metadata = buildPageMetadata({
  title: "Điều khoản giao dịch & thanh toán",
  description: `Quy định đặt hàng, giữ tồn kho, thanh toán chuyển khoản, thuế GTGT và hóa đơn điện tử tại ${SITE_CONFIG.brandName}.`,
  pathname: "/chinh-sach/dieu-khoan",
});

export default function DieuKhoanPolicyPage() {
  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-10 space-y-6">
      <nav aria-label="Đường dẫn" className="text-xs text-[#525C69] flex items-center gap-1.5">
        <Link href="/" className="hover:text-[#0B4F8A]">Trang chủ</Link>
        <span aria-hidden="true">/</span>
        <span className="text-[#14181D] font-semibold">Điều khoản giao dịch</span>
      </nav>

      <h1 className="text-2xl sm:text-3xl font-bold text-[#14181D] pb-4 border-b border-[#D9DFE6]">
        Điều khoản giao dịch &amp; thanh toán
      </h1>

      <article className="bg-white border border-[#D9DFE6] rounded-md p-6 sm:p-8 space-y-5 text-sm sm:text-base text-[#14181D] leading-relaxed">
        <section className="space-y-2">
          <h2 className="text-lg font-bold">1. Đơn vị cung cấp</h2>
          <p className="text-[#525C69]">
            Website <strong>{SITE_CONFIG.brandName}</strong> do <strong>{SITE_CONFIG.companyName}</strong> vận hành.
            Địa chỉ: {SITE_CONFIG.address}. Điện thoại:{" "}
            <a href={`tel:${SITE_CONFIG.phoneRaw}`} className="font-semibold text-[#0B4F8A] hover:underline tabular-nums">
              {SITE_CONFIG.phoneDisplay}
            </a>{" "}
            · Email:{" "}
            <a href={`mailto:${SITE_CONFIG.email}`} className="font-semibold text-[#0B4F8A] hover:underline">
              {SITE_CONFIG.email}
            </a>.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-lg font-bold">2. Đặt hàng &amp; giữ tồn kho tạm thời</h2>
          <ul className="list-disc pl-5 space-y-1.5 text-[#525C69]">
            <li>Sản phẩm hiển thị giá bán bằng đồng Việt Nam (VND) được đặt trực tuyến và trừ giữ tồn kho ngay khi tạo đơn.</li>
            <li>Sản phẩm ghi <strong>Giá liên hệ</strong> hoặc máy CNC theo cấu hình riêng sẽ được kỹ thuật báo giá trực tiếp trước khi lập đơn.</li>
            <li>Đơn chờ chuyển khoản có thời hạn giữ kho hiển thị ngay trên trang xác nhận đơn và trang <Link href="/tra-cuu-don" className="text-[#0B4F8A] hover:underline">Tra cứu đơn hàng</Link>. Quá thời hạn chưa nhận được thanh toán, hệ thống tự động hủy đơn và trả lại tồn kho.</li>
          </ul>
        </section>

        <section className="space-y-2">
          <h2 className="text-lg font-bold">3. Phương thức thanh toán</h2>
          <p className="text-[#525C69]">
            Khách hàng thanh toán qua chuyển khoản ngân hàng đúng số tiền và nội dung chuyển khoản hiển thị theo từng mã đơn:
          </p>
          <div className="bg-[#F7F8FA] border border-[#D9DFE6] rounded-md p-4 text-sm space-y-1 text-[#14181D]">
            <div>Ngân hàng: <strong>{SITE_CONFIG.vietQr.bankName}</strong></div>
            <div>Số tài khoản: <strong className="tabular-nums">{SITE_CONFIG.vietQr.accountNumber}</strong></div>
            <div>Chủ tài khoản: <strong>{SITE_CONFIG.vietQr.accountName}</strong></div>
          </div>
          <p className="text-xs text-[#525C69]">
            Trường hợp chuyển khoản nhầm nội dung hoặc trễ sau thời hạn giữ hàng, vui lòng gửi mã giao dịch cho bộ phận hỗ trợ để kế toán đối soát và xử lý thủ công.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-lg font-bold">4. Thuế GTGT &amp; hóa đơn điện tử</h2>
          <ul className="list-disc pl-5 space-y-1.5 text-[#525C69]">
            <li>Chi tiết tiền trước thuế, thuế suất GTGT và tổng thanh toán được hiển thị rõ ở bước thanh toán và tra cứu đơn hàng.</li>
            <li>Với đơn hàng giá trị từ ngưỡng kiểm soát theo quy định (mặc định <strong>20.000.000 đ</strong>), vui lòng cung cấp đầy đủ tên công ty, mã số thuế và thực hiện chuyển khoản từ tài khoản công ty để thuận tiện đối soát hóa đơn.</li>
            <li>Hóa đơn điện tử được bộ phận kế toán xác nhận đối soát và phát hành sau khi ghi nhận đủ tiền; khi hoàn tất, ký hiệu/số hóa đơn và liên kết tra cứu (nếu có) sẽ hiển thị tại trang <Link href="/tra-cuu-don" className="text-[#0B4F8A] hover:underline">Tra cứu đơn hàng</Link>.</li>
          </ul>
        </section>

        <section className="space-y-2">
          <h2 className="text-lg font-bold">5. Hủy đơn, hoàn tiền &amp; chính sách liên quan</h2>
          <p className="text-[#525C69]">
            Đơn đã thanh toán khi hủy sẽ được kế toán ghi nhận lý do hoàn tiền và xử lý hoàn khoản theo thỏa thuận hai bên. Xem thêm:
          </p>
          <ul className="list-disc pl-5 space-y-1 text-[#0B4F8A]">
            <li><Link href="/chinh-sach/bao-hanh" className="hover:underline">Chính sách bảo hành</Link></li>
            <li><Link href="/chinh-sach/doi-tra" className="hover:underline">Chính sách đổi trả</Link></li>
            <li><Link href="/chinh-sach/van-chuyen" className="hover:underline">Chính sách vận chuyển</Link></li>
            <li><Link href="/chinh-sach/quyen-rieng-tu" className="hover:underline">Chính sách quyền riêng tư</Link></li>
          </ul>
        </section>

        <section className="space-y-2 pt-2 border-t border-[#ECEFF3]">
          <p className="text-sm text-[#525C69]">
            Giờ làm việc: {SITE_CONFIG.workingHours}. Hỗ trợ trực tiếp qua hotline{" "}
            <a href={`tel:${SITE_CONFIG.phoneRaw}`} className="font-semibold text-[#0B4F8A] hover:underline tabular-nums">
              {SITE_CONFIG.phoneDisplay}
            </a>.
          </p>
        </section>
      </article>
    </div>
  );
}
