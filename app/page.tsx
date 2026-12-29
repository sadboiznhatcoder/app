import NextImage from "next/image";
import Link from "next/link";
import { ArrowRight, Search, Wrench, ShieldCheck, BookOpen, MapPin } from "lucide-react";
import { getPublicPosts, getPublicProducts } from "@/lib/catalog";
import { SITE_CONFIG } from "@/lib/site-config";
import { formatDateVi } from "@/lib/format";
import { ProductCard } from "@/components/ui/ProductCard";
import { EmptyState } from "@/components/ui/Primitives";

export const revalidate = 300;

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
      {/* Hero section */}
      <section className="relative bg-[#14181D] text-white overflow-hidden">
        <NextImage
          src="/images/hero-cnc.jpg"
          alt="Xưởng gia công và sửa chữa máy CNC công nghiệp"
          fill
          priority
          sizes="100vw"
          className="object-cover opacity-40"
        />
        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 md:py-24">
          <div className="max-w-2xl space-y-5">
            <h1 className="text-3xl sm:text-4xl lg:text-5xl font-bold leading-tight tracking-tight">
              Máy CNC, linh kiện tự động hóa và dịch vụ sửa chữa kỹ thuật
            </h1>
            <p className="text-base sm:text-lg text-[#E5EAF0] leading-relaxed">
              Cung cấp máy phay, máy tiện CNC, servo, driver, spindle và hỗ trợ xử lý lỗi hệ điều khiển Fanuc, Siemens, Mitsubishi.
            </p>

            {/* Quick catalog search */}
            <form
              action="/linh-kien"
              method="GET"
              role="search"
              aria-label="Tìm nhanh sản phẩm và linh kiện"
              className="flex flex-col sm:flex-row gap-2 max-w-xl pt-1"
            >
              <div className="relative flex-1">
                <Search
                  size={18}
                  className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#525C69]"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  name="q"
                  placeholder="Tìm mã SKU, servo, driver, spindle..."
                  className="w-full min-h-[48px] pl-10 pr-3.5 bg-white text-[#14181D] text-sm rounded-md placeholder:text-[#525C69]"
                />
              </div>
              <button
                type="submit"
                className="min-h-[48px] px-6 bg-[#F2A900] hover:bg-[#D99700] text-[#14181D] text-sm font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Tìm kiếm
              </button>
            </form>

            <div className="flex flex-wrap gap-3 pt-2">
              <Link
                href="/mua-ban"
                className="min-h-[44px] inline-flex items-center gap-2 px-5 bg-[#0B4F8A] hover:bg-[#083B67] text-white text-sm font-semibold rounded-md transition-colors"
              >
                Xem máy CNC
                <ArrowRight size={16} aria-hidden="true" />
              </Link>
              <Link
                href="/bao-gia"
                className="min-h-[44px] inline-flex items-center gap-2 px-5 bg-white/10 hover:bg-white/20 text-white border border-white/30 text-sm font-semibold rounded-md transition-colors"
              >
                Yêu cầu báo giá
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Main categories — 2 core tracks */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <Link
            href="/mua-ban"
            className="group bg-white border border-[#D9DFE6] hover:border-[#0B4F8A] rounded-md p-6 flex flex-col justify-between gap-4 transition-colors"
          >
            <div className="space-y-2">
              <div className="text-xs font-semibold text-[#0B4F8A] uppercase tracking-wider">
                Danh mục 01
              </div>
              <h2 className="text-xl font-bold text-[#14181D] group-hover:text-[#0B4F8A] transition-colors">
                Mua bán máy CNC
              </h2>
              <p className="text-sm text-[#525C69] leading-relaxed">
                Máy phay CNC, máy tiện CNC và thiết bị cơ khí chính xác. Thông số kỹ thuật rõ ràng, tư vấn cấu hình phù hợp nhu cầu gia công.
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#0B4F8A]">
              Xem danh sách máy <ArrowRight size={16} aria-hidden="true" />
            </span>
          </Link>

          <Link
            href="/linh-kien"
            className="group bg-white border border-[#D9DFE6] hover:border-[#0B4F8A] rounded-md p-6 flex flex-col justify-between gap-4 transition-colors"
          >
            <div className="space-y-2">
              <div className="text-xs font-semibold text-[#0B4F8A] uppercase tracking-wider">
                Danh mục 02
              </div>
              <h2 className="text-xl font-bold text-[#14181D] group-hover:text-[#0B4F8A] transition-colors">
                Linh kiện tự động hóa CNC
              </h2>
              <p className="text-sm text-[#525C69] leading-relaxed">
                Servo motor, servo driver, spindle, encoder, board mạch và phụ kiện thay thế cho hệ Fanuc, Siemens, Mitsubishi.
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#0B4F8A]">
              Tìm linh kiện <ArrowRight size={16} aria-hidden="true" />
            </span>
          </Link>
        </div>
      </section>

      {/* Featured / Latest products */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-14">
        <div className="flex flex-wrap items-end justify-between gap-4 mb-6 pb-3 border-b border-[#D9DFE6]">
          <div>
            <h2 className="text-2xl font-bold text-[#14181D]">
              {featuredRes.items.length > 0 ? "Sản phẩm nổi bật" : "Sản phẩm mới cập nhật"}
            </h2>
            <p className="text-sm text-[#525C69] mt-1">
              Giá niêm yết hoặc liên hệ báo giá theo cấu hình thực tế.
            </p>
          </div>
          <div className="flex items-center gap-4 text-sm font-semibold">
            <Link href="/mua-ban" className="text-[#0B4F8A] hover:underline">
              Tất cả máy CNC
            </Link>
            <Link href="/linh-kien" className="text-[#0B4F8A] hover:underline">
              Tất cả linh kiện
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
            description="Danh mục sản phẩm đang được cập nhật. Bạn có thể gửi yêu cầu báo giá trực tiếp cho đội ngũ kỹ thuật."
            action={
              <Link
                href="/bao-gia"
                className="min-h-[44px] inline-flex items-center px-5 bg-[#0B4F8A] text-white text-sm font-semibold rounded-md hover:bg-[#083B67]"
              >
                Gửi yêu cầu báo giá
              </Link>
            }
          />
        )}
      </section>

      {/* Services section */}
      <section className="bg-white border-y border-[#D9DFE6]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-5">
              <div className="relative aspect-[4/3] rounded-md overflow-hidden border border-[#D9DFE6] bg-[#EFF2F6]">
                <NextImage
                  src="/images/servos-inspection.jpg"
                  alt="Kiểm tra kỹ thuật servo và bo mạch điều khiển CNC"
                  fill
                  sizes="(max-width: 1024px) 100vw, 42vw"
                  className="object-cover"
                />
              </div>
            </div>

            <div className="lg:col-span-7 space-y-6">
              <div className="space-y-2">
                <h2 className="text-2xl font-bold text-[#14181D]">
                  Dịch vụ kỹ thuật CNC cho xưởng sản xuất
                </h2>
                <p className="text-sm sm:text-base text-[#525C69] leading-relaxed">
                  Hỗ trợ kiểm tra, chẩn đoán lỗi, thay thế linh kiện và bảo dưỡng định kỳ máy phay, máy tiện CNC.
                </p>
              </div>

              <div className="spec-grid grid grid-cols-1 sm:grid-cols-2">
                <Link href="/sua-chua" className="spec-cell p-4 hover:bg-[#F7F8FA] transition-colors">
                  <div className="flex items-center gap-2 font-bold text-[#14181D] text-sm">
                    <Wrench size={16} className="text-[#0B4F8A]" aria-hidden="true" />
                    Sửa chữa máy CNC
                  </div>
                  <p className="text-xs text-[#525C69] mt-1.5 leading-relaxed">
                    Xử lý lỗi trục X/Y/Z, servo overload, spindle alarm trên Fanuc, Siemens, Mitsubishi.
                  </p>
                </Link>

                <Link href="/bao-duong" className="spec-cell p-4 hover:bg-[#F7F8FA] transition-colors">
                  <div className="flex items-center gap-2 font-bold text-[#14181D] text-sm">
                    <ShieldCheck size={16} className="text-[#0B4F8A]" aria-hidden="true" />
                    Bảo dưỡng định kỳ
                  </div>
                  <p className="text-xs text-[#525C69] mt-1.5 leading-relaxed">
                    Kiểm tra vít me, thanh trượt, dầu bôi trơn, cân chỉnh sai số và tủ điện điều khiển.
                  </p>
                </Link>

                <Link href="/bao-gia" className="spec-cell p-4 hover:bg-[#F7F8FA] transition-colors sm:col-span-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-[#0B4F8A] text-sm">
                      Gửi yêu cầu khảo sát & báo giá kỹ thuật
                    </span>
                    <ArrowRight size={16} className="text-[#0B4F8A] shrink-0" aria-hidden="true" />
                  </div>
                  <p className="text-xs text-[#525C69] mt-1">
                    Mô tả model máy, mã báo lỗi (alarm) hoặc bản vẽ để nhận phản hồi phù hợp.
                  </p>
                </Link>
              </div>

              <div className="space-y-2">
                <div className="text-xs font-semibold text-[#525C69] flex items-center gap-1.5">
                  <MapPin size={14} aria-hidden="true" />
                  Khu vực hỗ trợ kỹ thuật
                </div>
                <div className="flex flex-wrap gap-x-4 gap-y-2 text-sm">
                  <Link href="/dich-vu/sua-may-cnc-ha-noi" className="text-[#0B4F8A] hover:underline">
                    Hà Nội
                  </Link>
                  <Link href="/dich-vu/sua-may-cnc-tphcm" className="text-[#0B4F8A] hover:underline">
                    TP.HCM
                  </Link>
                  <Link href="/dich-vu/sua-may-cnc-binh-duong" className="text-[#0B4F8A] hover:underline">
                    Bình Dương
                  </Link>
                  <Link href="/dich-vu/sua-may-cnc-dong-nai" className="text-[#0B4F8A] hover:underline">
                    Đồng Nai
                  </Link>
                  <Link href="/dich-vu/sua-may-cnc-tay-ninh" className="text-[#0B4F8A] hover:underline">
                    Tây Ninh
                  </Link>
                  <Link href="/dich-vu/sua-may-cnc-long-an" className="text-[#0B4F8A] hover:underline">
                    Long An
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Latest knowledge articles */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
        <div className="flex flex-wrap items-end justify-between gap-4 mb-6 pb-3 border-b border-[#D9DFE6]">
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
                className="group bg-white border border-[#D9DFE6] hover:border-[#0B4F8A] rounded-md overflow-hidden flex flex-col transition-colors"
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
                  {(post.excerpt || post.meta_description) && (
                    <p className="text-xs text-[#525C69] line-clamp-2 leading-relaxed">
                      {post.excerpt || post.meta_description}
                    </p>
                  )}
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
      </section>

      {/* Contact strip */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-16">
        <div className="bg-white border border-[#D9DFE6] rounded-md p-6 sm:p-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div className="space-y-1.5">
            <h2 className="text-lg font-bold text-[#14181D]">
              Cần tra cứu mã lỗi hoặc kiểm tra tình trạng đơn hàng?
            </h2>
            <p className="text-sm text-[#525C69]">
              Liên hệ hotline{" "}
              <a href={`tel:${SITE_CONFIG.phoneRaw}`} className="font-semibold text-[#0B4F8A] hover:underline tabular-nums">
                {SITE_CONFIG.phoneDisplay}
              </a>{" "}
              hoặc tra cứu trực tiếp bằng mã đơn hàng và số điện thoại.
            </p>
          </div>
          <div className="flex flex-wrap gap-3 shrink-0">
            <Link
              href="/tra-cuu-don"
              className="min-h-[44px] inline-flex items-center px-4 bg-white border border-[#B8C2CE] hover:bg-[#F1F4F8] text-[#14181D] text-sm font-semibold rounded-md transition-colors"
            >
              Tra cứu đơn hàng
            </Link>
            <Link
              href="/lien-he"
              className="min-h-[44px] inline-flex items-center px-4 bg-[#0B4F8A] hover:bg-[#083B67] text-white text-sm font-semibold rounded-md transition-colors"
            >
              Liên hệ
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}