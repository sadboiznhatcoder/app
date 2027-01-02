"use client";

import { useEffect, useState } from "react";
import { WifiOff, Wifi } from "lucide-react";

export function NetworkStatusBanner() {
  const [status, setStatus] = useState<"online" | "offline" | "reconnected">("online");

  useEffect(() => {
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      setStatus("offline");
    }

    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;

    const handleOffline = () => {
      if (reconnectTimer) clearTimeout(reconnectTimer);
      setStatus("offline");
    };

    const handleOnline = () => {
      setStatus((prev) => {
        if (prev === "offline") {
          reconnectTimer = setTimeout(() => setStatus("online"), 3000);
          return "reconnected";
        }
        return "online";
      });
    };

    window.addEventListener("offline", handleOffline);
    window.addEventListener("online", handleOnline);
    return () => {
      if (reconnectTimer) clearTimeout(reconnectTimer);
      window.removeEventListener("offline", handleOffline);
      window.removeEventListener("online", handleOnline);
    };
  }, []);

  if (status === "online") return null;

  if (status === "reconnected") {
    return (
      <div
        role="status"
        aria-live="polite"
        className="bg-[#F0FDF4] border-b border-[#86EFAC] text-[#166534] text-xs sm:text-sm px-4 py-2"
      >
        <div className="max-w-7xl mx-auto flex items-center justify-center gap-2 font-medium">
          <Wifi size={15} aria-hidden="true" className="shrink-0" />
          <span>Đã kết nối lại mạng.</span>
        </div>
      </div>
    );
  }

  return (
    <div
      role="alert"
      aria-live="assertive"
      className="bg-[#FEF2F2] border-b border-[#FCA5A5] text-[#991B1B] text-xs sm:text-sm px-4 py-2.5"
    >
      <div className="max-w-7xl mx-auto flex items-center justify-center gap-2 font-medium text-center">
        <WifiOff size={16} aria-hidden="true" className="shrink-0" />
        <span>
          Mất kết nối mạng. Dữ liệu bạn đã nhập vẫn được giữ trên máy để gửi lại khi có mạng.
        </span>
      </div>
    </div>
  );
}
