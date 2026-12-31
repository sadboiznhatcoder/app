import NextImage from "next/image";
import Link from "next/link";
import { ArrowRight, BookOpen, MapPin, MessageCircle, Phone, Wrench } from "lucide-react";
import { getPublicPosts, getPublicProducts } from "@/lib/catalog";
import { SITE_CONFIG } from "@/lib/site-config";
import { formatDateVi } from "@/lib/format";
import { ProductCard } from "@/components/ui/ProductCard";
import { EmptyState } from "@/components/ui/Primitives";

export const revalidate = 300;

const COMMON_FAULTS = [
  { code: "01", title: "Mất trục X / Y / Z", desc: "Lỗi driver, encoder, kẹt vít me hoặc sai lệch định vị." },
  { code: "02", title: "Servo Overload", desc: "Quá tải cơ khí, motor nóng, cáp tín hiệu hoặc tham số lỗi." },
  { code: "03", title: "Spindle Alarm", desc: "Lỗi biến tần trục chính, bạc đạn, encoder hoặc cảm biến." },
  { code: "04", title: "Lỗi nguồn & PLC", desc: "Sụt áp bo nguồn, lỗi module I/O, mất chương trình PLC." },
];

const CONTROLLERS = ["Fanuc", "Siemens", "Mitsubishi", "Yaskawa"];

const PROCESS_STEPS = [
  { step: "01", title: "Tiếp nhận mã lỗi", desc: "Gọi, nhắn Zalo hoặc gửi form kèm hệ điều khiển và ảnh màn hình alarm." },
  { step: "02", title: "Kiểm tra & chẩn đoán", desc: "Đánh giá nguyên nhân phần điện, bo mạch hoặc cơ khí tại xưởng/trực tiếp." },
  { step: "03", title: "Báo phương án & chi phí", desc: "Thông báo rõ hạng mục sửa, linh kiện thay thế để khách duyệt trước." },
  { step: "04", title: "Sửa chữa & chạy thử", desc: "Thực hiện thay thế/hiệu chỉnh và kiểm tra vận hành ổn định sau sửa." },
  { step: "05", title: "Bàn giao & hỗ trợ", desc: "Bàn giao thiết bị, ghi chú lưu ý vận hành và theo dõi trạng thái trên web." },
];

export default async function HomePage() {
  const [featuredRes, latestProductsRes, posts] = await Promise.all([
    getPublicProducts({ featuredOnly: true, pageSize: 8 }),
    getPublicProducts({ pageSize: 8, sort: "newest" }),
    getPublicPosts(4),
  ]);

  const productsToShow =
    featuredRes.items.length > 0 ? featuredRes.items : latestProductsRes.items;

  return (
    <div>
      {/* 1. Hero — Priority #1: Sửa chữa máy CNC trong 30 giây */}
      <section className="relative bg-[#14181D] text-white overflow-hidden">
        <NextImage
          src="/images/hero-cnc.jpg"
          alt="Xưởng sửa chữa máy CNC và kiểm tra thiết bị tự động hóa"
          fill
          priority
          sizes="100vw"
          className="object-cover opacity-35"
        />
        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 md:py-20">
          <div className="max-w-2xl space-y-5">
            <h1 className="text-3xl sm:text-4xl lg:text-5xl font-bold leading-tight tracking-tight">
              Sửa chữa máy CNC & linh kiện tự động hóa
            </h1>
            <p className="text-base sm:text-lg text-[#E5EAF0] leading-relaxed">
              Kiểm tra, sửa chữa máy phay/tiện CNC, servo, driver, spindle và cung cấp linh kiện thay thế. Khu vực phục vụ: {SITE_CONFIG.serviceAreas.join(", ")}.
            </p>

            {/* Plain HTML links work immediately even before JS hydrates */}
            <div className="flex flex-wrap gap-3 pt-1">
              <a
                href={`tel:${SITE_CONFIG.phoneRaw}`}
                className="min-h-[48px] inline-flex items-center gap-2 px-5 bg-[#F2A900] hover:bg-[#D99700] text-[#14181D] text-sm sm:text-base font-bold rounded-md transition-colors tabular-nums"
              >
                <Phone size={18} aria-hidden="true" />
                Gọi {SITE_CONFIG.phoneDisplay}
              </a>
              <a
                href={SITE_CONFIG.zaloUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[48px] inline-flex items-center gap-2 px-5 bg-[#0B4F8A] hover:bg-[#083B67] text-white text-sm sm:text-base font-semibold rounded-md transition-colors"
              >
                <MessageCircle size={18} aria-hidden="true" />
                Chat Zalo
              </a>
              <Link
                href="/bao-gia"
                className="min-h-[48px] inline-flex items-center gap-2 px-5 bg-white/10 hover:bg-white/20 text-white border border-white/30 text-sm sm:text-base font-semibold rounded-md transition-colors"
              >
                <Wrench size={18} aria-hidden="true" />
                Gửi yêu cầu sửa
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Lỗi thường nhận xử lý & Hệ điều khiển (title-block motif) */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-8">
        <div className="space-y-4">
          <h2 className="text-2xl font-bold text-[#14181D]">Lỗi thường nhận xử lý</h2>
          <div className="spec-grid grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4">
            {COMMON_FAULTS.map((f) => (
              <div key={f.code} className="spec-cell p-5 space-y-1.5">
                <div className="text-xs font-semibold text-[#0B4F8A] tabular-nums">{f.code}</div>
                <h3 className="text-base font-bold text-[#14181D]">{f.title}</h3>
                <p className="text-sm text-[#525C69] leading-relaxed">{f.desc}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white border border-[#D9DFE6] rounded-md p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-bold text-[#14181D]">Hệ điều khiển hỗ trợ</h2>
            <p className="text-sm text-[#525C69]">
              Kiểm tra, sửa chữa và cung cấp linh kiện thay thế tương thích.
            </p>
          </div>
          <div className="flex flex-wrap gap-3 text-sm font-bold text-[#14181D]">
            {CONTROLLERS.map((name) => (
              <span
                key={name}
                className="px-4 py-2 border border-[#B8C2CE] bg-[#F7F8FA] rounded-md"
              >
                {name}
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* 3. Quy trình 5 bước */}
      <section className="bg-white border-y border-[#D9DFE6]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <h2 className="text-2xl font-bold text-[#14181D]">Quy trình tiếp nhận & sửa chữa</h2>
            <Link href="/sua-chua" className="text-sm font-semibold text-[#0B4F8A] hover:underline inline-flex items-center gap-1">
              Xem chi tiết dịch vụ <ArrowRight size={15} aria-hidden="true" />
            </Link>
          </div>
          <div className="spec-grid grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5">
            {PROCESS_STEPS.map((item) => (
              <div key={item.step} className="spec-cell p-4 space-y-1.5">
                <div className="text-xs font-bold text-[#0B4F8A] tabular-nums">Bước {item.step}</div>
                <h3 className="text-sm font-bold text-[#14181D]">{item.title}</h3>
                <p className="text-xs text-[#525C69] leading-relaxed">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 4. Linh kiện & máy CNC */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4 pb-3 border-b border-[#D9DFE6]">
          <div>
            <h2 className="text-2xl font-bold text-[#14181D]">Linh kiện & máy CNC</h2>
            <p className="text-sm text-[#525C69] mt-1">
              Tìm theo mã vật tư SKU hoặc tên không dấu.
            </p>
          </div>
          <div className="flex items-center gap-4 text-sm font-semibold">
            <Link href="/linh-kien" className="text-[#0B4F8A] hover:underline">
              Tất cả linh kiện
            </Link>
            <Link href="/mua-ban" className="text-[#0B4F8A] hover:underline">
              Tất cả máy CNC
            </Link>
          </div>
        </div>

        {productsToShow.length > 0 ? (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
            {productsToShow.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        ) : (
          <EmptyState
            title="Chưa có sản phẩm hiển thị"
            description="Danh mục linh kiện và máy CNC đang được cập nhật. Gửi mã vật tư qua trang báo giá để kiểm tra tồn kho."
            action={
              <Link
                href="/bao-gia"
                className="min-h-[44px] inline-flex items-center px-5 bg-[#0B4F8A] text-white text-sm font-semibold rounded-md hover:bg-[#083B67]"
              >
                Gửi mã cần báo giá
              </Link>
            }
          />
        )}
      </section>

      {/* 5. Bài viết kỹ thuật */}
      <section className="bg-white border-y border-[#D9DFE6]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 space-y-6">
          <div className="flex flex-wrap items-end justify-between gap-4 pb-3 border-b border-[#D9DFE6]">
            <div className="flex items-center gap-2">
              <BookOpen size={20} className="text-[#0B4F8A]" aria-hidden="true" />
              <h2 className="text-2xl font-bold text-[#14181D]">Kiến thức & tài liệu CNC</h2>
            </div>
            <Link href="/kien-thuc" className="text-sm font-semibold text-[#0B4F8A] hover:underline">
              Xem tất cả bài viết
            </Link>
          </div>

          {posts.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {posts.map((post) => (
                <Link
                  key={post.id}
                  href={`/kien-thuc/${post.slug}`}
                  className="group bg-[#F7F8FA] border border-[#D9DFE6] hover:border-[#0B4F8A] rounded-md overflow-hidden flex flex-col transition-colors"
                >
                  {post.image ? (
                    <div className="relative aspect-[16/10] bg-[#EFF2F6] overflow-hidden">
                      <NextImage
                        src={post.image}
                        alt={post.title}
                        fill
                        sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw"
                        className="object-cover"
                      />
                    </div>
                  ) : (
                    <div className="aspect-[16/10] bg-[#EFF2F6] flex items-center justify-center text-[#7A8694]">
                      <BookOpen size={24} aria-hidden="true" />
                    </div>
                  )}
                  <div className="p-4 flex flex-col flex-1 gap-2">
                    <div className="text-xs text-[#525C69] tabular-nums">
                      {formatDateVi(post.created_at)}
                    </div>
                    <h3 className="text-sm font-bold text-[#14181D] line-clamp-2 group-hover:text-[#0B4F8A] transition-colors">
                      {post.title}
                    </h3>
                  </div>
                </Link>
              ))}
            </div>
          ) : (
            <EmptyState
              title="Chưa có bài viết mới"
              description="Kho tài liệu và hướng dẫn xử lý lỗi CNC sẽ được cập nhật thường xuyên."
            />
          )}
        </div>
      </section>

      {/* 6. Địa chỉ & liên hệ */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
        <div className="bg-white border border-[#D9DFE6] rounded-md p-6 sm:p-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div className="space-y-2">
            <h2 className="text-lg font-bold text-[#14181D] flex items-center gap-2">
              <MapPin size={18} className="text-[#0B4F8A]" aria-hidden="true" />
              {SITE_CONFIG.companyName}
            </h2>
            <p className="text-sm text-[#525C69]">{SITE_CONFIG.address}</p>
            <p className="text-sm text-[#525C69]">
              Giờ làm việc: {SITE_CONFIG.workingHours} · Hotline:{" "}
              <a href={`tel:${SITE_CONFIG.phoneRaw}`} className="font-semibold text-[#0B4F8A] hover:underline tabular-nums">
                {SITE_CONFIG.phoneDisplay}
              </a>
            </p>
          </div>
          <div className="flex flex-wrap gap-3 shrink-0">
            <Link
              href="/tra-cuu-don"
              className="min-h-[44px] inline-flex items-center px-4 bg-white border border-[#B8C2CE] hover:bg-[#F1F4F8] text-[#14181D] text-sm font-semibold rounded-md"
            >
              Tra cứu đơn / sửa chữa
            </Link>
            <Link
              href="/lien-he"
              className="min-h-[44px] inline-flex items-center px-4 bg-[#0B4F8A] hover:bg-[#083B67] text-white text-sm font-semibold rounded-md"
            >
              Liên hệ
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}