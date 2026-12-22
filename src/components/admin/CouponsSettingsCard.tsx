"use client";

import { useState } from "react";

export interface CouponItem {
  id: string;
  code: string;
  type: string;
  value: number;
  minSubtotal: number;
  usedCount: number;
  isActive: boolean;
}

export function CouponsSettingsCard({
  initialCoupons,
  isOwner,
  onMessage,
}: {
  initialCoupons: CouponItem[];
  isOwner: boolean;
  onMessage: (msg: string) => void;
}) {
  const [coupons, setCoupons] = useState(initialCoupons);
  const [newCode, setNewCode] = useState("");
  const [newType, setNewType] = useState<"FIXED" | "PERCENT" | "FREE_SHIP">("FIXED");
  const [newVal, setNewVal] = useState(50);
  const [newMin, setNewMin] = useState(300);

  async function createCoupon(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/admin/coupons", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code: newCode, type: newType, value: newVal, minSubtotal: newMin }),
    });
    const data = (await res.json()) as { coupon?: CouponItem; error?: string };
    if (res.ok && data.coupon) {
      setCoupons((prev) => [data.coupon!, ...prev]);
      setNewCode("");
      onMessage(`สร้างคูปอง ${data.coupon.code} สำเร็จ`);
    } else {
      onMessage(data.error || "สร้างคูปองไม่สำเร็จ");
    }
  }

  async function toggleCoupon(id: string, isActive: boolean) {
    const res = await fetch("/api/admin/coupons", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, isActive }),
    });
    if (res.ok) {
      setCoupons((prev) => prev.map((c) => (c.id === id ? { ...c, isActive } : c)));
    }
  }

  return (
    <div className="sb-panel space-y-4">
      <h2 className="font-display font-bold text-lg">จัดการคูปองส่วนลด</h2>
      {isOwner && (
        <form onSubmit={createCoupon} className="grid grid-cols-1 sm:grid-cols-5 gap-2">
          <input required placeholder="โค้ด เช่น STEAK100" value={newCode} onChange={(e) => setNewCode(e.target.value.toUpperCase())} className="sb-input text-sm uppercase" />
          <select value={newType} onChange={(e) => setNewType(e.target.value as "FIXED" | "PERCENT" | "FREE_SHIP")} className="sb-input text-sm">
            <option value="FIXED">ลดเป็นบาท</option>
            <option value="PERCENT">ลดเป็น %</option>
            <option value="FREE_SHIP">ส่งฟรี</option>
          </select>
          <input type="number" placeholder="มูลค่า" value={newVal} onChange={(e) => setNewVal(Number(e.target.value))} className="sb-input text-sm" />
          <input type="number" placeholder="ขั้นต่ำ (บาท)" value={newMin} onChange={(e) => setNewMin(Number(e.target.value))} className="sb-input text-sm" />
          <button type="submit" className="sb-btn text-sm">สร้างคูปอง</button>
        </form>
      )}
      <div className="divide-y divide-sb-line text-sm">
        {coupons.map((c) => (
          <div key={c.id} className="py-2.5 flex items-center justify-between gap-2">
            <div>
              <span className="font-display font-bold text-sb-pink2">{c.code}</span>
              <span className="text-xs text-sb-mute ml-2">
                {c.type} ({c.value}) · ขั้นต่ำ ฿{c.minSubtotal} · ใช้แล้ว {c.usedCount} ครั้ง
              </span>
            </div>
            <input
              type="checkbox"
              disabled={!isOwner}
              checked={c.isActive}
              onChange={(e) => toggleCoupon(c.id, e.target.checked)}
              className="w-5 h-5 accent-sb-pink"
            />
          </div>
        ))}
      </div>
    </div>
  );
}
