export const DEFAULT_GROQ_MODEL = "openai/gpt-oss-120b";
export const DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite";

/**
 * Remove internal reasoning / chain-of-thought blocks (e.g. <think>...</think>)
 * so internal reasoning is never shown to end users.
 */
export function stripReasoningBlocks(text: string): string {
  if (!text) return "";
  return text
    .replace(/<think>[\s\S]*?<\/think>/gi, "")
    .replace(/<reasoning>[\s\S]*?<\/reasoning>/gi, "")
    .replace(/<thought>[\s\S]*?<\/thought>/gi, "")
    .replace(/<think>[\s\S]*$/gi, "")
    .trim();
}

/**
 * Redact personal contact data (Vietnamese phone numbers & email addresses)
 * before sending user prompts to external AI providers.
 */
export function redactPiiForAi(text: string): string {
  if (!text) return "";
  return text
    .replace(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g, "[email-đã-ẩn]")
    .replace(/(?:\+?84|0)(?:[\s.-]*\d){9,10}\b/g, "[sđt-đã-ẩn]");
}
