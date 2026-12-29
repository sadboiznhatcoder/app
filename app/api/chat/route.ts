export const runtime = "nodejs";
export const maxDuration = 30;

import { NextResponse } from "next/server";
import { z } from "zod";
import { getEnv } from "@/lib/env";
import { getGeminiClient } from "@/lib/gemini";
import { getSupabasePublicClient } from "@/lib/supabase/server";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { SITE_CONFIG } from "@/lib/site-config";
import { formatVnd } from "@/lib/format";

const messageSchema = z.object({
  role: z.enum(["user", "assistant"]),
  content: z.string().max(1500),
});

const chatBodySchema = z.object({
  message: z.string().trim().min(1, "Vui lòng nhập câu hỏi").max(1000, "Câu hỏi tối đa 1.000 ký tự"),
  messages: z.array(messageSchema).max(16).optional(),
});

async function buildShopContext(): Promise<string> {
  const supabase = getSupabasePublicClient();
  if (!supabase) {
    return "Dữ liệu kho trực tuyến hiện chưa kết nối.";
  }

  try {
    const [{ data: products }, { data: posts }] = await Promise.all([
      supabase
        .from("products")
        .select("name, sku, category, price_vnd, is_contact_price, quantity, description")
        .eq("is_published", true)
        .order("created_at", { ascending: false })
        .limit(40),
      supabase
        .from("posts")
        .select("title, slug, meta_description")
        .eq("is_published", true)
        .order("created_at", { ascending: false })
        .limit(15),
    ]);

    const lines: string[] = [];

    if (products && products.length > 0) {
      lines.push("DANH SÁCH SẢN PHẨM HIỆN CÓ:");
      for (const p of products) {
        const priceLabel =
          p.is_contact_price || typeof p.price_vnd !== "number" || p.price_vnd <= 0
            ? "Liên hệ báo giá"
            : formatVnd(p.price_vnd);
        const skuText = p.sku ? ` | Mã: ${p.sku}` : "";
        lines.push(
          `- ${p.name}${skuText} | Nhóm: ${p.category} | Giá: ${priceLabel} | Tồn kho: ${p.quantity}`
        );
      }
    } else {
      lines.push("Hiện chưa có sản phẩm công khai trong cơ sở dữ liệu.");
    }

    if (posts && posts.length > 0) {
      lines.push("\nBÀI VIẾT KỸ THUẬT:");
      for (const post of posts) {
        lines.push(`- ${post.title} (/kien-thuc/${post.slug}): ${post.meta_description || ""}`);
      }
    }

    return lines.join("\n");
  } catch {
    return "Không tải được dữ liệu kho lúc này.";
  }
}

function buildSystemInstruction(context: string): string {
  const contactLine = SITE_CONFIG.phoneDisplay
    ? `Số điện thoại / Zalo: ${SITE_CONFIG.phoneDisplay}`
    : "Khách vui lòng xem mục Liên hệ trên website";

  return [
    `Bạn là trợ lý kỹ thuật và tư vấn bán hàng của ${SITE_CONFIG.companyName}.`,
    `Địa chỉ: ${SITE_CONFIG.address}. ${contactLine}.`,
    "",
    "NGUYÊN TẮC BẮT BUỘC:",
    "- Chỉ trả lời thông tin sản phẩm, giá, tồn kho dựa trên dữ liệu shop bên dưới.",
    "- Tuyệt đối KHÔNG tự bịa giá, KHÔNG tự hứa khuyến mãi, KHÔNG bịa thời gian giao hàng hoặc cam kết bảo hành chưa có trong dữ liệu.",
    "- Nếu sản phẩm không có trong danh sách hoặc ghi 'Liên hệ báo giá', mời khách gọi hoặc nhắn Zalo cho kỹ thuật viên.",
    "- Nếu khách hỏi lỗi máy CNC phức tạp, chỉ gợi ý bước kiểm tra an toàn (ngắt nguồn khi mở tủ điện) và mời liên hệ kỹ thuật viên.",
    "- Trả lời ngắn gọn, lịch sự, xưng 'Em' - 'Anh/Chị'.",
    "",
    context,
  ].join("\n");
}

async function callGemini(
  systemInstruction: string,
  history: Array<{ role: "user" | "assistant"; content: string }>,
  latestMessage: string
): Promise<string | null> {
  const ai = getGeminiClient();
  if (!ai) return null;

  const model = getEnv("GEMINI_MODEL") || "gemini-helium";
  const transcript = history
    .slice(-8)
    .map((m) => `${m.role === "user" ? "Khách" : "Trợ lý"}: ${m.content}`)
    .join("\n");

  const prompt = transcript ? `${transcript}\nKhách: ${latestMessage}` : latestMessage;

  const interaction = await ai.interactions.create({
    model,
    input: prompt,
    system_instruction: systemInstruction,
    store: false,
  });

  const text = interaction.output_text?.trim();
  return text || null;
}

async function callGroqFallback(
  systemInstruction: string,
  history: Array<{ role: "user" | "assistant"; content: string }>,
  latestMessage: string
): Promise<string | null> {
  const apiKey = getEnv("GROQ_API_KEY");
  if (!apiKey) return null;

  const Groq = (await import("groq-sdk")).default;
  const groq = new Groq({ apiKey });
  const model = getEnv("GROQ_MODEL") || "llama-3.3-70b-versatile";

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);
  try {
    const completion = await groq.chat.completions.create(
      {
        model,
        messages: [
          { role: "system", content: systemInstruction },
          ...history.slice(-8).map((m) => ({ role: m.role, content: m.content })),
          { role: "user", content: latestMessage },
        ],
        temperature: 0.4,
        max_tokens: 450,
      },
      { signal: controller.signal }
    );
    return completion.choices[0]?.message?.content?.trim() || null;
  } finally {
    clearTimeout(timeout);
  }
}

export async function POST(request: Request) {
  const fallbackContact = SITE_CONFIG.phoneDisplay
    ? `Trợ lý tự động đang bận. Anh/chị vui lòng liên hệ kỹ thuật viên qua số ${SITE_CONFIG.phoneDisplay} hoặc Zalo để được hỗ trợ trực tiếp.`
    : "Trợ lý tự động đang bận. Anh/chị vui lòng xem trang Liên hệ để trao đổi trực tiếp với kỹ thuật viên.";

  try {
    const ip = getClientIp(request);
    const allowed = await checkRateLimit("chat", ip, 15, 60);
    if (!allowed) {
      return NextResponse.json(
        { text: "Anh/chị gửi hơi nhanh. Vui lòng đợi một lát rồi hỏi tiếp ạ.", error: true },
        { status: 429 }
      );
    }

    let rawBody: unknown;
    try {
      rawBody = await request.json();
    } catch {
      return NextResponse.json({ text: "Vui lòng nhập câu hỏi.", error: true }, { status: 400 });
    }

    const parsed = chatBodySchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { text: parsed.error.issues[0]?.message || "Câu hỏi chưa hợp lệ.", error: true },
        { status: 400 }
      );
    }

    const hasGemini = Boolean(getEnv("GEMINI_API_KEY"));
    const hasGroq = Boolean(getEnv("GROQ_API_KEY"));
    if (!hasGemini && !hasGroq) {
      return NextResponse.json({ text: fallbackContact, error: true }, { status: 503 });
    }

    const context = await buildShopContext();
    const systemInstruction = buildSystemInstruction(context);
    const history = parsed.data.messages ?? [];

    if (hasGemini) {
      try {
        const reply = await callGemini(systemInstruction, history, parsed.data.message);
        if (reply) {
          return NextResponse.json({ text: reply });
        }
      } catch {
        // Fall through to Groq fallback
      }
    }

    if (hasGroq) {
      try {
        const reply = await callGroqFallback(systemInstruction, history, parsed.data.message);
        if (reply) {
          return NextResponse.json({ text: reply });
        }
      } catch {
        // Fall through to human handoff
      }
    }

    return NextResponse.json({ text: fallbackContact, error: true }, { status: 502 });
  } catch {
    return NextResponse.json({ text: fallbackContact, error: true }, { status: 500 });
  }
}
