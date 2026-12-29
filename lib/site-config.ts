export const SITE_CONFIG = {
  companyName: "Công Ty TNHH Tự Động Hóa N.A.T",
  brandName: "N.A.T Automation",
  shortName: "N.A.T CNC",
  tagline: "Sửa chữa máy CNC, linh kiện tự động hóa và gia công cơ khí chính xác",
  siteUrl: process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/+$/, "") || "https://tailieucnc.xyz",
  phoneRaw: "0912258461",
  phoneDisplay: "0912.258.461",
  zaloUrl: "https://zalo.me/0912258461",
  facebookUrl: "https://www.facebook.com/vo.nhon.1?locale=vi_VN",
  email: "contact@tailieucnc.xyz",
  address: "74 Đại Hưng, Lạc Thị, Ngọc Hồi, Thanh Trì, Hà Nội",
  mapUrl: "https://maps.app.goo.gl/kHbAY7UMg4NFdYXC6",
  workingHours: "Thứ 2 – Thứ 7: 07:30 – 18:00",
  supportNote: "", // Để trống nếu chưa xác nhận trực 24/7 ở từng khu vực
  serviceAreas: [
    "Hà Nội",
    "TP.HCM",
    "Bình Dương",
    "Đồng Nai",
    "Tây Ninh",
    "Long An",
  ],
  // Thông tin VietQR giữ nguyên theo mã nguồn gốc (không tự thay đổi)
  vietQr: {
    bankCode: "MB",
    bankName: "MB Bank (Quân Đội)",
    accountNumber: "86886688686686",
    accountName: "N.A.T AUTOMATION",
  },
} as const;

export function buildVietQrUrl(amountVnd: number, transferContent: string): string {
  const safeAmount = Math.max(0, Math.round(amountVnd));
  const { bankCode, accountNumber, accountName } = SITE_CONFIG.vietQr;
  return `https://img.vietqr.io/image/${encodeURIComponent(bankCode)}-${encodeURIComponent(accountNumber)}-compact2.png?amount=${safeAmount}&addInfo=${encodeURIComponent(transferContent)}&accountName=${encodeURIComponent(accountName)}`;
}

export function buildZaloInquiryUrl(_productName?: string): string {
  void _productName;
  if (!SITE_CONFIG.zaloUrl) return "";
  return SITE_CONFIG.zaloUrl;
}

export function getMissingSiteConfigFields(): string[] {
  const missing: string[] = [];
  if (!SITE_CONFIG.supportNote) missing.push("supportNote (ghi chú giờ hỗ trợ ngoài giờ/lễ)");
  if (!SITE_CONFIG.email) missing.push("email");
  if (!SITE_CONFIG.workingHours) missing.push("workingHours");
  return missing;
}
