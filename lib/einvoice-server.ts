import "server-only";
import { getEnv } from "./env";
import { getNotificationIntegrationStatus } from "./notify";
import {
  buildOrderEinvoiceSnapshot,
  normalizeInvoiceNumber,
  normalizeInvoiceSeries,
  sanitizeEinvoiceLookupUrl,
  validateSafeProviderWebhookUrl,
} from "./einvoice";
import type { EinvoiceProvider, Order } from "./types";

export function isMissingMigration014Error(message: string | undefined): boolean {
  if (!message) return false;
  return (
    message.includes("einvoice_records") ||
    message.includes("einvoice_status") ||
    message.includes("einvoice_series") ||
    message.includes("einvoice_number") ||
    message.includes("einvoice_lookup_code") ||
    message.includes("einvoice_lookup_url") ||
    message.includes("einvoice_issued_at") ||
    message.includes("does not exist") ||
    message.includes("column")
  );
}

export function getEinvoiceProviderConfig(): {
  configured: boolean;
  webhookUrl: string | null;
} {
  const rawUrl = getEnv("EINVOICE_PROVIDER_WEBHOOK_URL");
  const safeUrl = validateSafeProviderWebhookUrl(rawUrl);
  return {
    configured: Boolean(safeUrl),
    webhookUrl: safeUrl,
  };
}

export function getOptionalIntegrationsStatus(): {
  resendConfigured: boolean;
  telegramConfigured: boolean;
  einvoiceProviderConfigured: boolean;
} {
  const notifyStatus = getNotificationIntegrationStatus();
  const einvoiceConfig = getEinvoiceProviderConfig();
  return {
    resendConfigured: notifyStatus.resendConfigured,
    telegramConfigured: notifyStatus.telegramConfigured,
    einvoiceProviderConfigured: einvoiceConfig.configured,
  };
}

export interface ProviderDispatchResult {
  ok: boolean;
  configured: boolean;
  invoiceSeries: string;
  invoiceNumber: string;
  lookupCode: string;
  lookupUrl: string;
  externalId: string;
  issuedAt: string | null;
  error?: string;
}

/**
 * Forward an e-invoice issuance payload to an administrator-configured HTTPS provider gateway.
 * Returns configured=false cleanly if EINVOICE_PROVIDER_WEBHOOK_URL is unset; never fabricates data.
 */
export async function dispatchEinvoiceToProvider(params: {
  provider: Exclude<EinvoiceProvider, "manual">;
  order: Order;
  sellerTaxCode: string;
}): Promise<ProviderDispatchResult> {
  const { configured, webhookUrl } = getEinvoiceProviderConfig();
  if (!configured || !webhookUrl) {
    return {
      ok: false,
      configured: false,
      invoiceSeries: "",
      invoiceNumber: "",
      lookupCode: "",
      lookupUrl: "",
      externalId: "",
      issuedAt: null,
      error: "Chưa cấu hình cổng hóa đơn điện tử (EINVOICE_PROVIDER_WEBHOOK_URL).",
    };
  }

  const snapshot = buildOrderEinvoiceSnapshot(params.order);
  const apiKey = getEnv("EINVOICE_PROVIDER_API_KEY");
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);

  try {
    const res = await fetch(webhookUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}),
      },
      body: JSON.stringify({
        provider: params.provider,
        sellerTaxCode: params.sellerTaxCode,
        orderCode: params.order.order_code,
        documentNo: params.order.document_no || null,
        buyer: {
          companyName: snapshot.buyerCompanyName,
          taxCode: snapshot.buyerTaxCode,
          address: snapshot.buyerAddress,
          email: snapshot.buyerEmail,
        },
        amounts: {
          subtotalVnd: snapshot.subtotalVnd,
          vatRatePct: snapshot.vatRatePct,
          vatAmountVnd: snapshot.vatAmountVnd,
          totalVnd: snapshot.totalVnd,
        },
        items: Array.isArray(params.order.items) ? params.order.items : [],
      }),
      signal: controller.signal,
    });

    const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (!res.ok) {
      return {
        ok: false,
        configured: true,
        invoiceSeries: "",
        invoiceNumber: "",
        lookupCode: "",
        lookupUrl: "",
        externalId: "",
        issuedAt: null,
        error:
          typeof body.error === "string" && body.error.trim()
            ? body.error.trim()
            : `Cổng hóa đơn điện tử phản hồi mã ${res.status}.`,
      };
    }

    return {
      ok: true,
      configured: true,
      invoiceSeries: normalizeInvoiceSeries(String(body.invoiceSeries ?? "")),
      invoiceNumber: normalizeInvoiceNumber(String(body.invoiceNumber ?? "")),
      lookupCode: String(body.lookupCode ?? "").trim().slice(0, 80),
      lookupUrl: sanitizeEinvoiceLookupUrl(String(body.lookupUrl ?? "")),
      externalId: String(body.externalId ?? "").trim().slice(0, 100),
      issuedAt: typeof body.issuedAt === "string" ? body.issuedAt : new Date().toISOString(),
    };
  } catch {
    return {
      ok: false,
      configured: true,
      invoiceSeries: "",
      invoiceNumber: "",
      lookupCode: "",
      lookupUrl: "",
      externalId: "",
      issuedAt: null,
      error: "Không kết nối được cổng hóa đơn điện tử.",
    };
  } finally {
    clearTimeout(timer);
  }
}
