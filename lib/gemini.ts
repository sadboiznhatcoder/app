import "server-only";
import { GoogleGenAI } from "@google/genai";
import { getEnv } from "./env";

let sharedGeminiClient: GoogleGenAI | null = null;
let cachedKey: string | undefined;

export function getGeminiClient(): GoogleGenAI | null {
  const apiKey = getEnv("GEMINI_API_KEY");
  if (!apiKey) return null;

  if (!sharedGeminiClient || cachedKey !== apiKey) {
    sharedGeminiClient = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { "User-Agent": "aistudio-build" } },
    });
    cachedKey = apiKey;
  }

  return sharedGeminiClient;
}
