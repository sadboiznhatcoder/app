"use client";

import { useEffect, useRef, useState } from "react";
import { Send, X } from "lucide-react";
import { SITE_CONFIG } from "@/lib/site-config";

interface ChatMessage {
  role: "user" | "assistant";
  content: string;
  isError?: boolean;
}

export default function ChatPanel({ onClose }: { onClose: () => void }) {
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      role: "assistant",
      content: `Chào anh/chị. Em hỗ trợ tra cứu sản phẩm, tồn kho và gợi ý kiểm tra kỹ thuật cơ bản từ dữ liệu ${SITE_CONFIG.brandName}. Anh/chị cần tìm gì ạ?`,
    },
  ]);
  const [lastFailed, setLastFailed] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  const send = async (text: string) => {
    const clean = text.trim();
    if (!clean || loading) return;

    setInput("");
    setLastFailed(null);
    const history = messages.filter((m) => !m.isError).slice(-10);
    setMessages((prev) => [...prev, { role: "user", content: clean }]);
    setLoading(true);

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 16000);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: clean,
          messages: history.map((m) => ({ role: m.role, content: m.content })),
        }),
        signal: controller.signal,
      });
      const data = (await res.json().catch(() => null)) as { text?: string; error?: boolean } | null;

      if (!res.ok || data?.error) {
        setLastFailed(clean);
        setMessages((prev) => [
          ...prev,
          {
            role: "assistant",
            content:
              data?.text ||
              `Hiện chưa kết nối được trợ lý tự động. Anh/chị gọi ${SITE_CONFIG.phoneDisplay} để trao đổi trực tiếp với kỹ thuật viên.`,
            isError: true,
          },
        ]);
      } else {
        setMessages((prev) => [
          ...prev,
          { role: "assistant", content: data?.text || "Anh/chị có thể hỏi rõ hơn về mã linh kiện hoặc lỗi máy." },
        ]);
      }
    } catch {
      setLastFailed(clean);
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content: `Mạng chậm hoặc mất kết nối. Anh/chị thử lại hoặc gọi ${SITE_CONFIG.phoneDisplay}.`,
          isError: true,
        },
      ]);
    } finally {
      clearTimeout(timer);
      setLoading(false);
    }
  };

  return (
    <section
      aria-label="Hộp thoại tư vấn kỹ thuật"
      className="fixed bottom-4 right-4 z-50 w-[350px] max-w-[calc(100vw-2rem)] h-[460px] max-h-[calc(100vh-5rem)] bg-white border border-[#B8C2CE] rounded-md shadow-xl flex flex-col overflow-hidden"
    >
      <div className="bg-[#0B4F8A] text-white px-4 py-3 flex items-center justify-between gap-2">
        <div>
          <p className="text-sm font-bold leading-tight">Tư vấn kỹ thuật</p>
          <p className="text-xs text-white/80">Dựa trên dữ liệu {SITE_CONFIG.brandName}</p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Đóng hộp thoại tư vấn"
          className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center hover:bg-white/10 rounded-md cursor-pointer"
        >
          <X size={18} />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-3.5 space-y-3 bg-[#F7F8FA]">
        {messages.map((m, idx) => (
          <div key={idx} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
            <div
              className={`max-w-[85%] px-3 py-2 text-sm leading-relaxed rounded-md whitespace-pre-line ${
                m.role === "user"
                  ? "bg-[#0B4F8A] text-white"
                  : m.isError
                    ? "bg-white text-[#991B1B] border border-[#FCA5A5]"
                    : "bg-white text-[#14181D] border border-[#D9DFE6]"
              }`}
            >
              {m.content}
            </div>
          </div>
        ))}
        {loading && <p className="text-xs text-[#525C69]">Đang trả lời...</p>}
        {lastFailed && !loading && (
          <div className="flex items-center gap-3 text-xs">
            <button
              type="button"
              onClick={() => {
                setMessages((prev) => prev.slice(0, -1));
                void send(lastFailed);
              }}
              className="text-[#0B4F8A] font-semibold hover:underline cursor-pointer"
            >
              Thử lại
            </button>
            {SITE_CONFIG.zaloUrl && (
              <a
                href={SITE_CONFIG.zaloUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-[#525C69] hover:underline"
              >
                Nhắn Zalo kỹ thuật
              </a>
            )}
          </div>
        )}
        <div ref={endRef} />
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void send(input);
        }}
        className="p-2.5 bg-white border-t border-[#D9DFE6] flex gap-2"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Nhập mã linh kiện hoặc câu hỏi..."
          maxLength={1000}
          className="flex-1 min-w-0 min-h-[44px] px-3 text-sm border border-[#B8C2CE] rounded-md text-[#14181D]"
        />
        <button
          type="submit"
          disabled={loading || !input.trim()}
          aria-label="Gửi câu hỏi"
          className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-md bg-[#0B4F8A] text-white hover:bg-[#083B67] disabled:opacity-50 cursor-pointer"
        >
          <Send size={16} />
        </button>
      </form>
    </section>
  );
}
