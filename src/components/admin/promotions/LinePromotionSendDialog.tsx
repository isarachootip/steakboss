"use client";

import { useState } from "react";
import { Send, X } from "lucide-react";
import type { PromotionDto } from "@/domain/promotion-types";
import type { LinePromotionFormat } from "@/domain/line-promotion-types";
import { LinePromotionPreview } from "./LinePromotionPreview";

interface LinePromotionSendDialogProps {
  open: boolean;
  onClose: () => void;
  selectedPromotions: readonly PromotionDto[];
  hasLineToken: boolean;
  onSent: (message: string) => void;
}

export function LinePromotionSendDialog({
  open,
  onClose,
  selectedPromotions,
  hasLineToken,
  onSent,
}: LinePromotionSendDialogProps) {
  const [format, setFormat] = useState<LinePromotionFormat>("image_carousel");
  const [mode, setMode] = useState<"push" | "broadcast">("push");
  const [testLineUserId, setTestLineUserId] = useState("");
  const [altText, setAltText] = useState("โปรโมชันพิเศษ SteakBoss สำหรับคุณ");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  async function handleSend() {
    setError(null);
    if (mode === "push" && !testLineUserId.trim()) {
      return setError("กรุณากรอก LINE User ID สำหรับส่งทดสอบ");
    }
    if (
      mode === "broadcast" &&
      !window.confirm(
        `ยืนยันส่ง Broadcast โปรโมชัน ${selectedPromotions.length} การ์ด ไปยังเพื่อน LINE OA ทุกคนใช่หรือไม่?`
      )
    ) {
      return;
    }

    try {
      setSending(true);
      const res = await fetch("/api/admin/promotions/line-send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          promotionIds: selectedPromotions.map((p) => p.id),
          format,
          mode,
          testLineUserId: mode === "push" ? testLineUserId.trim() : undefined,
          altText,
          publicBaseUrl: window.location.origin.startsWith("https://")
            ? window.location.origin
            : undefined,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string; channelName?: string };
      if (!res.ok) return setError(data.error || "ส่งข้อความไม่สำเร็จ");

      onSent(
        mode === "broadcast"
          ? `ส่ง Broadcast สำเร็จผ่าน ${data.channelName ?? "LINE OA"}`
          : `ส่งทดสอบสำเร็จผ่าน ${data.channelName ?? "LINE OA"}`
      );
      onClose();
    } catch {
      setError("เกิดข้อผิดพลาดในการเชื่อมต่อเซิร์ฟเวอร์");
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
      <div className="sb-panel w-full max-w-2xl max-h-[90vh] overflow-y-auto space-y-4">
        <div className="flex items-center justify-between border-b border-sb-line pb-3">
          <div>
            <h2 className="font-display text-lg font-bold">ส่งการ์ดโปรโมชันเข้า LINE OA</h2>
            <p className="text-xs text-sb-mute">
              เลือกไว้ {selectedPromotions.length} การ์ด ·{" "}
              {hasLineToken ? "เชื่อมต่อ LINE OA Token แล้ว ✓" : "ยังไม่ได้ตั้งค่า LINE_CHANNEL_ACCESS_TOKEN"}
            </p>
          </div>
          <button type="button" onClick={onClose} className="w-9 h-9 rounded-full bg-sb-panel2 grid place-items-center text-sb-mute hover:text-sb-ink">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {(["image_carousel", "flex_carousel"] as const).map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => setFormat(item)}
              className={`p-3 rounded-xl border text-left transition ${
                format === item
                  ? "border-[#06C755] bg-[#06C755]/15"
                  : "border-sb-line bg-sb-panel2/40 hover:bg-sb-panel2"
              }`}
            >
              <div className="text-sm font-bold">
                {item === "image_carousel" ? "Image Carousel" : "Flex Carousel"}
              </div>
              <div className="text-xs text-sb-mute">
                {item === "image_carousel"
                  ? "รูปเต็มใบ + ปุ่มด้านล่าง (สูงสุด 10 การ์ด)"
                  : "รูป + หัวข้อ + ปุ่มไม่ทับรูป (สูงสุด 12 การ์ด)"}
              </div>
            </button>
          ))}
        </div>

        <LinePromotionPreview promotions={selectedPromotions} format={format} />

        <div>
          <label className="block text-xs font-semibold text-sb-mute mb-1">ข้อความแจ้งเตือน (Alt Text)</label>
          <input type="text" className="sb-input text-sm" value={altText} onChange={(e) => setAltText(e.target.value)} />
        </div>

        <div className="space-y-2.5 rounded-xl bg-sb-panel2/50 p-3.5 border border-sb-line">
          <div className="flex flex-wrap gap-5">
            <label className="flex items-center gap-2 text-sm font-semibold cursor-pointer">
              <input type="radio" checked={mode === "push"} onChange={() => setMode("push")} className="accent-sb-gold" />
              ส่งทดสอบ (1 คน)
            </label>
            <label className="flex items-center gap-2 text-sm font-semibold text-sb-orange cursor-pointer">
              <input type="radio" checked={mode === "broadcast"} onChange={() => setMode("broadcast")} className="accent-sb-orange" />
              Broadcast ทุกคนใน LINE OA
            </label>
          </div>
          {mode === "push" && (
            <input
              type="text"
              className="sb-input text-sm"
              value={testLineUserId}
              onChange={(e) => setTestLineUserId(e.target.value)}
              placeholder="ระบุ LINE User ID เช่น U1234567890abcdef..."
            />
          )}
        </div>

        {error && (
          <p className="text-xs text-red-300 bg-red-950/60 border border-red-800/60 rounded-xl px-3.5 py-2">{error}</p>
        )}

        <div className="flex justify-end gap-2 pt-2 border-t border-sb-line">
          <button type="button" onClick={onClose} disabled={sending} className="sb-btn-ghost text-sm">ยกเลิก</button>
          <button
            type="button"
            onClick={handleSend}
            disabled={sending}
            className="inline-flex items-center gap-2 min-h-[44px] px-5 rounded-full bg-[#06C755] hover:bg-[#05b34c] text-white font-display font-bold text-sm disabled:opacity-50"
          >
            <Send className="w-4 h-4" />
            {sending ? "กำลังส่ง..." : mode === "broadcast" ? "ยืนยัน Broadcast" : "ส่งทดสอบเข้า LINE"}
          </button>
        </div>
      </div>
    </div>
  );
}
