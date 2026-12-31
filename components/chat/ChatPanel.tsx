"use client";

import { useEffect, useRef, useState } from "react";
import { MessageCircle, Phone, Send, X } from "lucide-react";
import { SITE_CONFIG } from "@/lib/site-config";

interface ChatMessage {
  role: "user" | "assistant";
  content: string;
  isError?: boolean;
  showContactButtons?: boolean;
}

const MAX_USER_TURNS = 10;

export default function ChatPanel({ onClose }: { onClose: () => void }) {
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      role: "assistant",
      content: `Chào anh/chị. Em hỗ trợ tra cứu linh kiện, thông tin dịch vụ và gợi ý an toàn cơ bản từ dữ liệu ${SITE_CONFIG.brandName}. Anh/chị cần hỏi gì ạ?`,
    },
  ]);
  const [lastFailed, setLastFailed] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);

  const userTurns = messages.filter((m) => m.role === "user").length;
  const reachedTurnLimit = userTurns >= MAX_USER_TURNS;

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  const send = async (text: string) => {
    const clean = text.trim();
    if (!clean || loading || reachedTurnLimit) return;

    setInput("");
    setLastFailed(null);
    const history = messages.filter((m) => !m.isError).slice(-8);
    setMessages((prev) => [...prev, { role: "user", content: clean }]);
    setLoading(true);

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 32000);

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
      const data = (await res.json().catch(() => null)) as {
        text?: string;
        error?: boolean;
        showContactButtons?: boolean;
      } | null;

      if (!res.ok || data?.error) {
        setLastFailed(clean);
        setMessages((prev) => [
          ...prev,
          {
            role: "assistant",
            content:
              data?.text ||
              `Hiện chưa kết nối được trợ lý tự động. Anh/chị gọi ${SITE_CONFIG.phoneDisplay} hoặc nhắn Zalo để trao đổi trực tiếp với kỹ thuật viên.`,
            isError: true,
            showContactButtons: true,
          },
        ]);
      } else {
        setMessages((prev) => [
          ...prev,
          {
            role: "assistant",
            content: data?.text || "Anh/chị có thể mô tả rõ hơn mã linh kiện hoặc hiện tượng máy ạ.",
          },
        ]);
      }
    } catch {
      setLastFailed(clean);
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content: `Mạng chậm hoặc quá thời gian chờ. Anh/chị thử lại hoặc gọi/nhắn Zalo kỹ thuật viên ${SITE_CONFIG.phoneDisplay}.`,
          isError: true,
          showContactButtons: true,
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
      className="fixed bottom-4 right-4 z-50 w-[360px] max-w-[calc(100vw-2rem)] h-[480px] max-h-[calc(100vh-5rem)] bg-white border border-[#B8C2CE] rounded-md shadow-xl flex flex-col overflow-hidden"
    >
      <div className="bg-[#0B4F8A] text-white px-4 py-3 flex items-center justify-between gap-2">
        <div>
          <p className="text-sm font-bold leading-tight">Tư vấn kỹ thuật</p>
          <p className="text-xs text-white/80">
            Còn {Math.max(0, MAX_USER_TURNS - userTurns)} lượt hỏi trong phiên
          </p>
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
          <div key={idx} className={`flex flex-col ${m.role === "user" ? "items-end" : "items-start"} gap-2`}>
            <div
              className={`max-w-[88%] px-3 py-2 text-sm leading-relaxed rounded-md whitespace-pre-line ${
                m.role === "user"
                  ? "bg-[#0B4F8A] text-white"
                  : m.isError
                    ? "bg-white text-[#991B1B] border border-[#FCA5A5]"
                    : "bg-white text-[#14181D] border border-[#D9DFE6]"
              }`}
            >
              {m.content}
            </div>
            {m.showContactButtons && (
              <div className="flex flex-wrap gap-2">
                <a
                  href={`tel:${SITE_CONFIG.phoneRaw}`}
                  className="min-h-[40px] px-3 inline-flex items-center gap-1.5 bg-[#F2A900] text-[#14181D] text-xs font-semibold rounded-md hover:bg-[#D99700] tabular-nums"
                >
                  <Phone size={14} aria-hidden="true" />
                  Gọi {SITE_CONFIG.phoneDisplay}
                </a>
                {SITE_CONFIG.zaloUrl && (
                  <a
                    href={SITE_CONFIG.zaloUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[40px] px-3 inline-flex items-center gap-1.5 bg-[#0B4F8A] text-white text-xs font-semibold rounded-md hover:bg-[#083B67]"
                  >
                    <MessageCircle size={14} aria-hidden="true" />
                    Chat Zalo
                  </a>
                )}
              </div>
            )}
          </div>
        ))}
        {loading && <p className="text-xs text-[#525C69]">Đang xử lý câu hỏi...</p>}
        {lastFailed && !loading && !reachedTurnLimit && (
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
          </div>
        )}
        <div ref={endRef} />
      </div>

      <div className="p-2.5 bg-white border-t border-[#D9DFE6]">
        {reachedTurnLimit ? (
          <div className="text-xs text-[#525C69] space-y-2 text-center py-1">
            <p>Đã hết {MAX_USER_TURNS} lượt hỏi. Liên hệ trực tiếp kỹ thuật viên để được kiểm tra kỹ hơn.</p>
            <div className="flex justify-center gap-2">
              <a
                href={`tel:${SITE_CONFIG.phoneRaw}`}
                className="min-h-[40px] px-3 inline-flex items-center gap-1.5 bg-[#F2A900] text-[#14181D] text-xs font-semibold rounded-md tabular-nums"
              >
                <Phone size={14} aria-hidden="true" />
                Gọi ngay
              </a>
              <a
                href={SITE_CONFIG.zaloUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[40px] px-3 inline-flex items-center gap-1.5 bg-[#0B4F8A] text-white text-xs font-semibold rounded-md"
              >
                <MessageCircle size={14} aria-hidden="true" />
                Zalo
              </a>
            </div>
          </div>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void send(input);
            }}
            className="flex gap-2"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Nhập mã linh kiện hoặc lỗi máy..."
              maxLength={800}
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
        )}
      </div>
    </section>
  );
}
