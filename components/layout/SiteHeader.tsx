"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { Heart, Menu, Search, ShoppingCart, X } from "lucide-react";
import { SITE_CONFIG } from "@/lib/site-config";
import { useCart } from "@/app/utils/CartContext";
import { CUSTOMER_LISTS_EVENT, getCustomerListCounts } from "@/lib/customer-lists";
import { MobileMenuDrawer, type NavLinkItem } from "./MobileMenuDrawer";

const NAV_LINKS: readonly NavLinkItem[] = [
  { href: "/mua-ban", label: "Máy CNC" },
  { href: "/linh-kien", label: "Linh kiện" },
  { href: "/bao-gia", label: "Báo giá" },
  { href: "/tra-cuu-don", label: "Tra cứu đơn" },
  { href: "/kien-thuc", label: "Kiến thức" },
];

export function SiteHeader() {
  const pathname = usePathname();
  const router = useRouter();
  const { totalItems } = useCart();
  const [menuOpen, setMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [savedCounts, setSavedCounts] = useState({ favorites: 0, compare: 0 });

  useEffect(() => {
    const syncCounts = () => {
      const counts = getCustomerListCounts();
      setSavedCounts({ favorites: counts.favorites, compare: counts.compare });
    };
    syncCounts();
    window.addEventListener(CUSTOMER_LISTS_EVENT, syncCounts);
    window.addEventListener("storage", syncCounts);
    return () => {
      window.removeEventListener(CUSTOMER_LISTS_EVENT, syncCounts);
      window.removeEventListener("storage", syncCounts);
    };
  }, []);

  useEffect(() => {
    if (!searchOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setSearchOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [searchOpen]);

  const closeMenu = useCallback(() => setMenuOpen(false), []);

  // Admin portal renders its own dedicated workspace header
  if (pathname?.startsWith("/admin")) {
    return null;
  }

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = query.trim();
    setSearchOpen(false);
    setMenuOpen(false);
    router.push(trimmed ? `/linh-kien?q=${encodeURIComponent(trimmed)}` : "/linh-kien");
  };

  const savedTotal = savedCounts.favorites + savedCounts.compare;

  return (
    <header className="sticky top-0 z-40 bg-white border-b border-[#D9DFE6]">
      <div className="max-w-7xl mx-auto px-4 h-16 flex items-center justify-between gap-4 lg:gap-8">
        {/* Zone 1: Single-line brand wordmark */}
        <Link
          href="/"
          className="text-lg font-bold tracking-tight text-[#0B4F8A] whitespace-nowrap shrink-0 min-h-[44px] inline-flex items-center"
        >
          {SITE_CONFIG.brandName}
        </Link>

        {/* Zone 2: 5 concise single-line nav links */}
        <nav
          aria-label="Điều hướng chính"
          className="hidden lg:flex items-center gap-6 text-sm font-semibold text-[#14181D]"
        >
          {NAV_LINKS.map((link) => {
            const active = pathname === link.href || pathname?.startsWith(`${link.href}/`);
            return (
              <Link
                key={link.href}
                href={link.href}
                className={`whitespace-nowrap shrink-0 py-2 border-b-2 transition-colors ${
                  active
                    ? "border-[#0B4F8A] text-[#0B4F8A]"
                    : "border-transparent text-[#525C69] hover:text-[#14181D]"
                }`}
              >
                {link.label}
              </Link>
            );
          })}
        </nav>

        {/* Zone 3: Search + Saved + Cart + Mobile menu button */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              setMenuOpen(false);
              setSearchOpen((v) => !v);
            }}
            aria-label={searchOpen ? "Đóng tìm kiếm sản phẩm" : "Mở tìm kiếm sản phẩm"}
            aria-expanded={searchOpen}
            className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-md text-[#14181D] hover:bg-[#F1F4F8] transition-colors cursor-pointer"
          >
            {searchOpen ? <X size={20} aria-hidden="true" /> : <Search size={20} aria-hidden="true" />}
          </button>

          <Link
            href="/da-luu"
            aria-label={`Đã lưu và so sánh (${savedTotal} mục)`}
            className="hidden sm:inline-flex relative min-w-[44px] min-h-[44px] items-center justify-center rounded-md text-[#14181D] hover:bg-[#F1F4F8] transition-colors"
          >
            <Heart size={20} aria-hidden="true" />
            {savedTotal > 0 && (
              <span className="absolute top-1.5 right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#0B4F8A] text-white text-[10px] font-bold leading-[18px] text-center tabular-nums">
                {savedTotal}
              </span>
            )}
          </Link>

          <Link
            href="/thanh-toan"
            aria-label={`Giỏ hàng (${totalItems} sản phẩm)`}
            className="min-w-[44px] min-h-[44px] px-3 inline-flex items-center justify-center gap-1.5 rounded-md bg-[#F2A900] text-[#14181D] hover:bg-[#D99700] font-semibold text-sm whitespace-nowrap shrink-0 transition-colors"
          >
            <ShoppingCart size={18} aria-hidden="true" />
            <span className="tabular-nums">{totalItems}</span>
          </Link>

          <button
            type="button"
            onClick={() => {
              setSearchOpen(false);
              setMenuOpen((v) => !v);
            }}
            aria-label={menuOpen ? "Đóng menu" : "Mở menu"}
            aria-expanded={menuOpen}
            className="lg:hidden min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-md text-[#14181D] hover:bg-[#F1F4F8] cursor-pointer"
          >
            {menuOpen ? <X size={22} aria-hidden="true" /> : <Menu size={22} aria-hidden="true" />}
          </button>
        </div>
      </div>

      {/* Expandable search bar */}
      {searchOpen && (
        <div className="ui-panel-enter border-t border-[#D9DFE6] bg-[#F7F8FA]">
          <form onSubmit={handleSearch} className="max-w-3xl mx-auto px-4 py-3 flex gap-2">
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Tìm tên máy, servo, driver, mã SKU (không cần dấu)..."
              autoFocus
              className="flex-1 min-w-0 min-h-[44px] px-3.5 text-sm bg-white border border-[#B8C2CE] rounded-md text-[#14181D]"
            />
            <button
              type="submit"
              className="min-h-[44px] px-5 rounded-md bg-[#0B4F8A] text-white text-sm font-semibold hover:bg-[#083B67] whitespace-nowrap shrink-0 cursor-pointer transition-colors duration-150"
            >
              Tìm
            </button>
          </form>
        </div>
      )}

      {/* Slide-over mobile navigation drawer */}
      <MobileMenuDrawer
        open={menuOpen}
        onClose={closeMenu}
        navLinks={NAV_LINKS}
        favoriteCount={savedCounts.favorites}
        compareCount={savedCounts.compare}
      />
    </header>
  );
}
