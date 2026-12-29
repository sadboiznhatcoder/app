import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Quản trị hệ thống",
  robots: { index: false, follow: false },
};

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return <div className="min-h-screen bg-[#F7F8FA]">{children}</div>;
}
