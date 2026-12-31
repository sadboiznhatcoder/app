import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Tra cứu đơn hàng & yêu cầu sửa chữa",
  robots: { index: false, follow: false },
};

export default function TraCuuDonLayout({ children }: { children: React.ReactNode }) {
  return children;
}
