import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Đặt hàng & Thanh toán",
  robots: { index: false, follow: false },
};

export default function ThanhToanLayout({ children }: { children: React.ReactNode }) {
  return children;
}
