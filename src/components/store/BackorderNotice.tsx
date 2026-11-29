"use client";

import { ClockAlert } from "lucide-react";

export function BackorderNotice({ mode }: { mode: "checkout" | "payment" }) {
  return (
    <div className="rounded-xl bg-fuchsia-950/35 border border-fuchsia-600/50 p-4 flex items-start gap-3 text-sm">
      <ClockAlert className="w-5 h-5 text-fuchsia-300 shrink-0 mt-0.5" />
      <div className="space-y-1">
        {mode === "checkout" ? (
          <>
            <p className="font-bold text-fuchsia-100">
              มีรายการสินค้าพรีออเดอร์ / สั่งผลิตตามออเดอร์
            </p>
            <p className="text-xs text-sb-mute">
              ระบบจะส่งคำสั่งซื้อให้แอดมินตรวจสอบสต็อกและยืนยันใบสั่งผลิตก่อน — คุณยังไม่จำเป็นต้องโอนเงินตอนนี้ เมื่อแอดมินอนุมัติแล้วระบบจะเปิด QR ชำระเงินและแจ้งเตือนให้ทันทีครับ
            </p>
          </>
        ) : (
          <>
            <p className="font-bold text-fuchsia-100">
              อยู่ระหว่างรอแอดมินยืนยันคำสั่งซื้อและสต็อกสินค้า
            </p>
            <p className="text-xs text-sb-mute">
              คำสั่งซื้อนี้มีรายการสินค้าสั่งผลิตตามออเดอร์ กรุณารอแอดมินตรวจสอบและอนุมัติก่อนโอนเงิน เมื่อแอดมินอนุมัติแล้ว QR พร้อมเพย์จะปรากฏในหน้านี้และส่งแจ้งทาง LINE โดยอัตโนมัติครับ
            </p>
          </>
        )}
      </div>
    </div>
  );
}
