"use client";

import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { MessageSquare } from "lucide-react";

const LazyChatPanel = dynamic(() => import("./ChatPanel"), {
  ssr: false,
  loading: () => (
    <div className="fixed bottom-20 right-4 z-50 w-[340px] max-w-[calc(100vw-2rem)] bg-white border border-[#B8C2CE] rounded-md p-4 text-sm text-[#525C69]">
      Đang mở hộp thoại tư vấn...
    </div>
  ),
});

/**
 * Only loads ChatPanel JS when the user explicitly clicks to open it.
 * Keeps initial mobile JS bundle lightweight.
 */
export function ChatWidget() {
  const pathname = usePathname();
  const [opened, setOpened] = useState(false);

  if (pathname?.startsWith("/admin")) return null;

  return (
    <>
      {opened && <LazyChatPanel onClose={() => setOpened(false)} />}
      {!opened && (
        <button
          type="button"
          onClick={() => setOpened(true)}
          aria-label="Mở trợ lý tư vấn N.A.T"
          className="fixed bottom-4 right-4 z-40 min-h-[44px] px-4 rounded-md bg-[#0B4F8A] text-white text-sm font-semibold shadow-md hover:bg-[#083B67] inline-flex items-center gap-2 transition-colors cursor-pointer"
        >
          <MessageSquare size={18} aria-hidden="true" />
          <span>Hỏi kỹ thuật</span>
        </button>
      )}
    </>
  );
}
