"use client";

import { CheckCircle2, ClockAlert } from "lucide-react";

export function BackorderNotice({
  mode,
  orderNo,
  hasLineLinked = false,
  lineLoginEnabled = false,
  lineOaUrl,
}: {
  mode: "checkout" | "payment";
  orderNo?: string;
  hasLineLinked?: boolean;
  lineLoginEnabled?: boolean;
  lineOaUrl?: string;
}) {
  const lineConnectHref = orderNo
    ? `/api/auth/line?next=${encodeURIComponent(`/orders/${orderNo}/pay`)}&claimOrderNo=${encodeURIComponent(orderNo)}`
    : "/api/auth/line";

  return (
    <div className="rounded-xl bg-fuchsia-950/35 border border-fuchsia-600/50 p-4 space-y-3 text-sm">
      <div className="flex items-start gap-3">
        <ClockAlert className="w-5 h-5 text-fuchsia-300 shrink-0 mt-0.5" />
        <div className="space-y-1">
          {mode === "checkout" ? (
            <>
              <p className="font-bold text-fuchsia-100">
                มีรายการสินค้าพรีออเดอร์ / สั่งผลิตตามออเดอร์
              </p>
              <p className="text-xs text-sb-mute">
                ระบบจะส่งคำสั่งซื้อให้แอดมินสรุปใบ PO และราคาล่าสุดจากโรงงานก่อน — คุณยังไม่จำเป็นต้องโอนเงินตอนนี้ เมื่อสรุปราคาเรียบร้อยแล้วระบบจะแจ้งยอดจริงพร้อมเปิด QR ชำระเงินให้ทันทีครับ
              </p>
            </>
          ) : (
            <>
              <p className="font-bold text-fuchsia-100">
                อยู่ระหว่างรอสรุปใบ PO และราคาล่าสุดจากโรงงาน
              </p>
              <p className="text-xs text-sb-mute">
                คำสั่งซื้อนี้มีรายการสินค้าสั่งผลิตตามออเดอร์ กรุณารอแอดมินสรุปราคาจากโรงงานและอนุมัติก่อนโอนเงิน เมื่อสรุปยอดเรียบร้อยแล้วระบบจะแจ้งราคาจริงพร้อมเปิด QR พร้อมเพย์ในหน้านี้และทาง LINE โดยอัตโนมัติครับ
              </p>
            </>
          )}
        </div>
      </div>

      {mode === "payment" && hasLineLinked && (
        <div className="flex items-center gap-2 rounded-lg bg-emerald-950/40 border border-emerald-700/50 px-3 py-2 text-xs text-emerald-200">
          <CheckCircle2 className="w-4 h-4 text-sb-ok shrink-0" />
          <span>เชื่อมต่อบัญชี LINE แล้ว — ระบบจะส่งแจ้งเตือนและ QR พร้อมเพย์เข้าแชท LINE ทันทีที่แอดมินอนุมัติ</span>
        </div>
      )}

      {mode === "payment" && !hasLineLinked && (lineLoginEnabled || lineOaUrl) && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-sb-panel2 border border-sb-line px-3 py-2.5 text-xs">
          <span className="text-sb-ink/90">
            ยังไม่ได้เชื่อมต่อ LINE — เชื่อมบัญชีเพื่อรับแจ้งเตือนและ QR ชำระเงินทันทีที่แอดมินอนุมัติ
          </span>
          {lineLoginEnabled ? (
            <a
              href={lineConnectHref}
              className="rounded-full bg-[#06C755] hover:bg-[#05b34c] text-white font-display font-bold px-4 py-1.5 text-xs transition whitespace-nowrap"
            >
              เชื่อม LINE รับแจ้งเตือน & QR
            </a>
          ) : (
            <a
              href={lineOaUrl}
              target="_blank"
              rel="noreferrer"
              className="rounded-full bg-[#06C755] hover:bg-[#05b34c] text-white font-display font-bold px-4 py-1.5 text-xs transition whitespace-nowrap"
            >
              เพิ่มเพื่อน LINE OA
            </a>
          )}
        </div>
      )}
    </div>
  );
}
