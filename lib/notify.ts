import "server-only";
import { getEnv } from "./env";
import { formatVnd } from "./format";

interface OrderNotifyPayload {
  orderCode: string;
  totalAmount: number;
  itemCount: number;
  hasCompanyInvoice: boolean;
}

interface QuoteNotifyPayload {
  requestCode: string;
  serviceType: string;
}

export function getNotificationIntegrationStatus(): {
  resendConfigured: boolean;
  telegramConfigured: boolean;
} {
  return {
    resendConfigured: Boolean(
      getEnv("RESEND_API_KEY") &&
        getEnv("RESEND_FROM_EMAIL") &&
        getEnv("RESEND_TO_EMAIL")
    ),
    telegramConfigured: Boolean(
      getEnv("TELEGRAM_BOT_TOKEN") && getEnv("TELEGRAM_CHAT_ID")
    ),
  };
}

async function sendTelegramMessage(text: string): Promise<void> {
  const token = getEnv("TELEGRAM_BOT_TOKEN");
  const chatId = getEnv("TELEGRAM_CHAT_ID");
  if (!token || !chatId) return;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: chatId,
        text,
        disable_web_page_preview: true,
      }),
      signal: controller.signal,
    });
  } catch {
    // Notification errors must never break order or quote creation
  } finally {
    clearTimeout(timer);
  }
}

async function sendResendEmail(subject: string, text: string): Promise<void> {
  const apiKey = getEnv("RESEND_API_KEY");
  const from = getEnv("RESEND_FROM_EMAIL");
  const to = getEnv("RESEND_TO_EMAIL");
  if (!apiKey || !from || !to) return;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ from, to: [to], subject, text }),
      signal: controller.signal,
    });
  } catch {
    // Notification errors must never break order or quote creation
  } finally {
    clearTimeout(timer);
  }
}

export async function notifyNewOrder(payload: OrderNotifyPayload): Promise<void> {
  const lines = [
    `Đơn hàng mới: ${payload.orderCode}`,
    `Số mặt hàng: ${payload.itemCount}`,
    `Tổng tiền: ${formatVnd(payload.totalAmount)}`,
    payload.hasCompanyInvoice ? "Yêu cầu hóa đơn VAT: Có" : "Yêu cầu hóa đơn VAT: Không",
    "Xem chi tiết khách hàng trong trang quản trị /admin/dashboard.",
  ];
  const text = lines.join("\n");
  await Promise.allSettled([
    sendTelegramMessage(text),
    sendResendEmail(`[N.A.T CNC] Đơn hàng mới ${payload.orderCode}`, text),
  ]);
}

export async function notifyNewQuote(payload: QuoteNotifyPayload): Promise<void> {
  const lines = [
    `Yêu cầu báo giá mới: ${payload.requestCode}`,
    `Loại dịch vụ: ${payload.serviceType}`,
    "Xem chi tiết trong trang quản trị /admin/dashboard.",
  ];
  const text = lines.join("\n");
  await Promise.allSettled([
    sendTelegramMessage(text),
    sendResendEmail(`[N.A.T CNC] Báo giá mới ${payload.requestCode}`, text),
  ]);
}
