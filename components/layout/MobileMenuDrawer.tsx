"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { GitCompareArrows, Heart, Phone, X } from "lucide-react";
import { SITE_CONFIG } from "@/lib/site-config";

export interface NavLinkItem {
  href: string;
  label: string;
}

interface MobileMenuDrawerProps {
  open: boolean;
  onClose: () => void;
  navLinks: readonly NavLinkItem[];
  favoriteCount: number;
  compareCount: number;
}

const SECONDARY_LINKS: readonly NavLinkItem[] = [
  { href: "/sua-chua", label: "Sửa chữa máy CNC" },
  { href: "/bao-duong", label: "Bảo dưỡng định kỳ" },
  { href: "/gioi-thieu", label: "Giới thiệu" },
  { href: "/lien-he", label: "Liên hệ" },
];

export function MobileMenuDrawer({
  open,
  onClose,
  navLinks,
  favoriteCount,
  compareCount,
}: MobileMenuDrawerProps) {
  const pathname = usePathname();
  const drawerRef = useRef<HTMLDivElement | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  const prevPathRef = useRef(pathname);

  // Close drawer automatically on route change
  useEffect(() => {
    if (prevPathRef.current !== pathname) {
      prevPathRef.current = pathname;
      if (open) onClose();
    }
  }, [pathname, open, onClose]);

  // Body scroll lock, initial focus, Escape handler, and minimal focus trap
  useEffect(() => {
    if (!open) return;

    const prevOverflow = document.body.style.overflow;
    const prevActive = document.activeElement as HTMLElement | null;
    document.body.style.overflow = "hidden";
    closeButtonRef.current?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
        return;
      }

      if (event.key === "Tab" && drawerRef.current) {
        const focusable = drawerRef.current.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])'
        );
        if (focusable.length === 0) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", handleKeyDown);
      prevActive?.focus?.();
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 lg:hidden flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label="Menu điều hướng di động"
    >
      <button
        type="button"
        aria-label="Đóng menu"
        onClick={onClose}
        className="fixed inset-0 bg-[#14181D]/45 cursor-pointer"
      />

      <div
        ref={drawerRef}
        className="ui-drawer-enter relative z-10 w-[min(86vw,340px)] h-full bg-white border-l border-[#D9DFE6] shadow-xl flex flex-col"
      >
        <div className="h-16 px-4 border-b border-[#D9DFE6] flex items-center justify-between gap-2 shrink-0">
          <span className="text-base font-bold text-[#0B4F8A] truncate">
            {SITE_CONFIG.brandName}
          </span>
          <button
            ref={closeButtonRef}
            type="button"
            onClick={onClose}
            aria-label="Đóng menu"
            className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-md text-[#14181D] hover:bg-[#F1F4F8] cursor-pointer"
          >
            <X size={22} aria-hidden="true" />
          </button>
        </div>

        <nav
          aria-label="Danh mục chính di động"
          className="flex-1 overflow-y-auto px-4 py-3 space-y-5"
        >
          <ul className="space-y-0.5">
            {navLinks.map((link) => {
              const active = pathname === link.href || pathname?.startsWith(`${link.href}/`);
              return (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    onClick={onClose}
                    className={`flex items-center min-h-[46px] px-3 rounded-md text-sm font-semibold transition-colors ${
                      active
                        ? "bg-[#E8F1F8] text-[#0B4F8A]"
                        : "text-[#14181D] hover:bg-[#F1F4F8]"
                    }`}
                  >
                    {link.label}
                  </Link>
                </li>
              );
            })}
          </ul>

          <div className="pt-3 border-t border-[#ECEFF3] space-y-1.5">
            <div className="px-3 text-xs font-semibold text-[#525C69]">
              Trên thiết bị của bạn
            </div>
            <Link
              href="/da-luu?tab=yeu-thich"
              onClick={onClose}
              className="flex items-center justify-between min-h-[44px] px-3 rounded-md text-sm font-semibold text-[#14181D] hover:bg-[#F1F4F8]"
            >
              <span className="inline-flex items-center gap-2">
                <Heart size={16} aria-hidden="true" className="text-[#0B4F8A]" />
                Yêu thích &amp; đã xem
              </span>
              {favoriteCount > 0 && (
                <span className="text-xs font-bold tabular-nums text-[#0B4F8A] bg-[#E8F1F8] px-2 py-0.5 rounded">
                  {favoriteCount}
                </span>
              )}
            </Link>
            <Link
              href="/da-luu?tab=so-sanh"
              onClick={onClose}
              className="flex items-center justify-between min-h-[44px] px-3 rounded-md text-sm font-semibold text-[#14181D] hover:bg-[#F1F4F8]"
            >
              <span className="inline-flex items-center gap-2">
                <GitCompareArrows size={16} aria-hidden="true" className="text-[#0B4F8A]" />
                So sánh thông số
              </span>
              {compareCount > 0 && (
                <span className="text-xs font-bold tabular-nums text-[#0B4F8A] bg-[#E8F1F8] px-2 py-0.5 rounded">
                  {compareCount}
                </span>
              )}
            </Link>
          </div>

          <div className="pt-3 border-t border-[#ECEFF3] space-y-0.5">
            <div className="px-3 text-xs font-semibold text-[#525C69] mb-1">
              Dịch vụ &amp; thông tin
            </div>
            {SECONDARY_LINKS.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                onClick={onClose}
                className="flex items-center min-h-[44px] px-3 rounded-md text-sm text-[#525C69] hover:text-[#14181D] hover:bg-[#F1F4F8]"
              >
                {link.label}
              </Link>
            ))}
          </div>
        </nav>

        <div className="p-4 border-t border-[#D9DFE6] bg-[#F7F8FA] shrink-0 space-y-2">
          <a
            href={`tel:${SITE_CONFIG.phoneRaw}`}
            className="w-full min-h-[46px] px-4 rounded-md bg-[#0B4F8A] hover:bg-[#083B67] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 tabular-nums transition-colors"
          >
            <Phone size={16} aria-hidden="true" />
            Gọi kỹ thuật {SITE_CONFIG.phoneDisplay}
          </a>
          <p className="text-xs text-[#525C69] text-center">{SITE_CONFIG.workingHours}</p>
        </div>
      </div>
    </div>
  );
}
