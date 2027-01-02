import "server-only";
import { getSupabaseAdminClient } from "./supabase/server";
import {
  DEFAULT_ACCOUNTING_TAX_SETTINGS,
  normalizeAccountingTaxSettings,
} from "./tax-documents";
import type { AccountingTaxSettings, DocumentTypeKey } from "./types";

type AdminSupabase = NonNullable<ReturnType<typeof getSupabaseAdminClient>>;

export function isMissingMigration013Error(message: string | undefined): boolean {
  if (!message) return false;
  return (
    message.includes("document_sequences") ||
    message.includes("next_document_number") ||
    message.includes("vat_rate_pct") ||
    message.includes("document_no") ||
    message.includes("subtotal_vnd") ||
    message.includes("vat_amount_vnd") ||
    message.includes("price_includes_vat") ||
    message.includes("adjustment_doc_no") ||
    message.includes("does not exist") ||
    message.includes("column")
  );
}

export async function getAccountingTaxSettings(
  supabase: AdminSupabase
): Promise<{ settings: AccountingTaxSettings; migrationMissing: boolean }> {
  const { data, error } = await supabase
    .from("app_settings")
    .select("value_json")
    .eq("key", "accounting_tax_settings")
    .maybeSingle();

  if (error) {
    return {
      settings: { ...DEFAULT_ACCOUNTING_TAX_SETTINGS },
      migrationMissing: true,
    };
  }

  if (!data?.value_json) {
    return {
      settings: { ...DEFAULT_ACCOUNTING_TAX_SETTINGS },
      migrationMissing: false,
    };
  }

  return {
    settings: normalizeAccountingTaxSettings(data.value_json),
    migrationMissing: false,
  };
}

function getPrefixForDocType(docType: DocumentTypeKey, settings: AccountingTaxSettings): string {
  switch (docType) {
    case "order":
      return settings.orderDocPrefix;
    case "inventory_in":
      return settings.inventoryInDocPrefix;
    case "inventory_out":
      return settings.inventoryOutDocPrefix;
    case "return":
      return settings.returnDocPrefix;
    case "quote":
      return settings.quoteDocPrefix;
  }
}

/**
 * Atomically issue next sequential document code via SQL RPC next_document_number.
 * Returns null gracefully if migration 013 has not been applied yet.
 */
export async function issueSequentialDocumentNumber(
  supabase: AdminSupabase,
  docType: DocumentTypeKey,
  settings: AccountingTaxSettings
): Promise<string | null> {
  const prefix = getPrefixForDocType(docType, settings);
  const { data, error } = await supabase.rpc("next_document_number", {
    p_doc_type: docType,
    p_prefix: prefix,
    p_reset_period: settings.sequenceResetPeriod,
  });

  if (error || typeof data !== "string") {
    return null;
  }
  const code = data.trim();
  return code || null;
}
