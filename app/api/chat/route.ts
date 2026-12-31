export const runtime = "nodejs";
export const maxDuration = 35;

import { NextResponse } from "next/server";
import { z } from "zod";
import { getEnv } from "@/lib/env";
import { getGeminiClient } from "@/lib/gemini";
import { getSupabasePublicClient } from "@/lib/supabase/server";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { SITE_CONFIG } from "@/lib/site-config";
import { formatVnd } from "@/lib/format";
import {
  DEFAULT_GEMINI_MODEL,
  DEFAULT_GROQ_MODEL,
  redactPiiForAi,
  stripReasoningBlocks,
} from "@/lib/ai-utils";

const messageSchema = z.object({
  role: z.enum(["user", "assistant"]),
  content: z.string().max(1000),
});

const chatBodySchema = z.object({
  message: z.string().trim().min(1, "Vui lòng nhập câu hỏi").max(800, "Câu hỏi tối đa 800 ký tự"),
  messages: z.array(messageSchema).max(12).optional(),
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
        .select("name, sku, category, price_vnd, is_contact_price, quantity")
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
    `Địa chỉ: ${SITE_CONFIG.address}. Khu vực phục vụ: ${SITE_CONFIG.serviceAreas.join(", ")}. ${contactLine}.`,
    "",
    "NGUYÊN TẮC AN TOÀN ĐIỆN CÔNG NGHIỆP (TUYỆT ĐỐI TUÂN THỦ):",
    "- KHÔNG BAO GIỜ hướng dẫn người dùng thao tác, đo kiểm, chạm tay hoặc tháo lắp trên mạch đang có điện (đặc biệt điện 3 pha 380V, tụ DC bus servo/biến tần).",
    "- KHÔNG BAO GIỜ hướng dẫn bỏ qua (bypass) công tắc cửa an toàn, E-Stop, relay nhiệt hoặc liên động an toàn.",
    "- Với mọi lỗi phần cứng, tủ điện, servo, spindle: luôn khuyên ngắt nguồn hoàn toàn, chờ xả tụ và gọi kỹ thuật viên chuyên môn.",
    "",
    "NGUYÊN TẮC TRẢ LỜI:",
    "- Chỉ trả lời thông tin sản phẩm, giá, tồn kho dựa trên dữ liệu shop bên dưới.",
    "- Không bịa giá, không bịa ý nghĩa mã lỗi nếu không chắc chắn, không tự cam kết thời gian sửa hay bảo hành.",
    "- Không hiển thị suy luận nội bộ. Trả lời ngắn gọn, rõ ràng, xưng 'Em' - 'Anh/Chị'.",
    "- Nếu cần kiểm tra trực tiếp hoặc sản phẩm ghi 'Liên hệ báo giá', mời anh/chị gọi hoặc nhắn Zalo cho kỹ thuật viên.",
    "",
    context,
  ].join("\n");
}

async function callGroqPrimary(
  systemInstruction: string,
  history: Array<{ role: "user" | "assistant"; content: string }>,
  latestMessage: string
): Promise<string | null> {
  const apiKey = getEnv("GROQ_API_KEY");
  if (!apiKey) return null;

  const Groq = (await import("groq-sdk")).default;
  const groq = new Groq({ apiKey });
  const model = getEnv("GROQ_MODEL") || DEFAULT_GROQ_MODEL;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);
  try {
    const completion = await groq.chat.completions.create(
      {
        model,
        messages: [
          { role: "system", content: systemInstruction },
          ...history.slice(-8).map((m) => ({
            role: m.role,
            content: redactPiiForAi(m.content),
          })),
          { role: "user", content: redactPiiForAi(latestMessage) },
        ],
        temperature: 0.3,
        max_tokens: 450,
      },
      { signal: controller.signal }
    );
    const cleaned = stripReasoningBlocks(completion.choices[0]?.message?.content || "");
    return cleaned || null;
  } finally {
    clearTimeout(timeout);
  }
}

async function callGeminiFallback(
  systemInstruction: string,
  history: Array<{ role: "user" | "assistant"; content: string }>,
  latestMessage: string
): Promise<string | null> {
  const ai = getGeminiClient();
  if (!ai) return null;

  const model = getEnv("GEMINI_MODEL") || DEFAULT_GEMINI_MODEL;
  const transcript = history
    .slice(-8)
    .map((m) => `${m.role === "user" ? "Khách" : "Trợ lý"}: ${redactPiiForAi(m.content)}`)
    .join("\n");

  const prompt = transcript
    ? `${transcript}\nKhách: ${redactPiiForAi(latestMessage)}`
    : redactPiiForAi(latestMessage);

  const timeoutPromise = new Promise<null>((resolve) => {
    setTimeout(() => resolve(null), 15000);
  });

  const apiPromise = ai.interactions
    .create({
      model,
      input: prompt,
      system_instruction: systemInstruction,
      store: false,
    })
    .then((interaction) => stripReasoningBlocks(interaction.output_text || "") || null);

  return Promise.race([apiPromise, timeoutPromise]);
}

export async function POST(request: Request) {
  const fallbackContact = SITE_CONFIG.phoneDisplay
    ? `Trợ lý tự động đang bận hoặc chưa kết nối được. Anh/chị vui lòng gọi ${SITE_CONFIG.phoneDisplay} hoặc nhắn Zalo để được kỹ thuật viên hỗ trợ trực tiếp.`
    : "Trợ lý tự động đang bận. Anh/chị vui lòng liên hệ trực tiếp qua mục Liên hệ.";

  try {
    const ip = getClientIp(request);
    const allowed = await checkRateLimit("chat", ip, 12, 60);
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

    const hasGroq = Boolean(getEnv("GROQ_API_KEY"));
    const hasGemini = Boolean(getEnv("GEMINI_API_KEY"));
    if (!hasGroq && !hasGemini) {
      return NextResponse.json(
        { text: fallbackContact, error: true, showContactButtons: true },
        { status: 503 }
      );
    }

    const context = await buildShopContext();
    const systemInstruction = buildSystemInstruction(context);
    const history = parsed.data.messages ?? [];

    // Primary: Groq (openai/gpt-oss-120b, 15s timeout)
    if (hasGroq) {
      try {
        const reply = await callGroqPrimary(systemInstruction, history, parsed.data.message);
        if (reply) {
          return NextResponse.json({ text: reply, provider: "groq" });
        }
      } catch {
        // Fall through to Gemini fallback
      }
    }

    // Fallback: Google Gemini (gemini-3.5-flash-lite, 15s timeout)
    if (hasGemini) {
      try {
        const reply = await callGeminiFallback(systemInstruction, history, parsed.data.message);
        if (reply) {
          return NextResponse.json({ text: reply, provider: "gemini" });
        }
      } catch {
        // Fall through to direct contact buttons
      }
    }

    return NextResponse.json(
      { text: fallbackContact, error: true, showContactButtons: true },
      { status: 502 }
    );
  } catch {
    return NextResponse.json(
      { text: fallbackContact, error: true, showContactButtons: true },
      { status: 500 }
    );
  }
}
