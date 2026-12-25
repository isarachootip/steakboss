"use client";

import { useMemo, useState } from "react";
import { Search, UserCheck, X } from "lucide-react";

export interface CrmCustomerOption {
  key: string;
  userId: string | null;
  name: string;
  phone: string;
  email: string;
  address: string;
  postalCode: string;
  canBuyWholesale: boolean;
}

export interface AdminOrderCustomerDraft {
  customerUserId: string | null;
  customerName: string;
  customerPhone: string;
  customerEmail: string;
  deliveryMethod: "COLD_CHAIN" | "FACTORY_PICKUP";
  addressText: string;
  postalCode: string;
  channel: "LINE" | "WEB";
  isWholesalePricing: boolean;
}

export function AdminOrderCustomerPicker({
  customers,
  value,
  onChange,
}: {
  customers: readonly CrmCustomerOption[];
  value: AdminOrderCustomerDraft;
  onChange: (patch: Partial<AdminOrderCustomerDraft>) => void;
}) {
  const [search, setSearch] = useState("");
  const [selectedLabel, setSelectedLabel] = useState<string | null>(null);

  const matches = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return [];
    return customers
      .filter((c) => c.name.toLowerCase().includes(q) || c.phone.toLowerCase().includes(q))
      .slice(0, 6);
  }, [customers, search]);

  function selectCustomer(c: CrmCustomerOption) {
    onChange({
      customerUserId: c.userId,
      customerName: c.name,
      customerPhone: c.phone,
      customerEmail: c.email || "",
      addressText: c.address || value.addressText,
      postalCode: c.postalCode || value.postalCode,
      isWholesalePricing: c.canBuyWholesale,
    });
    setSelectedLabel(`${c.name} (${c.phone})`);
    setSearch("");
  }

  return (
    <div className="space-y-3 rounded-2xl bg-sb-panel2/60 border border-sb-line p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-display font-bold text-sb-pink2">
          1. ข้อมูลลูกค้า & การจัดส่ง
        </p>
        {selectedLabel && (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-950/60 border border-emerald-700/50 text-[11px] text-emerald-200">
            <UserCheck className="w-3 h-3" /> {selectedLabel}
            <button
              type="button"
              onClick={() => {
                setSelectedLabel(null);
                onChange({ customerUserId: null });
              }}
              aria-label="ล้างลูกค้าที่เลือก"
            >
              <X className="w-3 h-3 ml-0.5" />
            </button>
          </span>
        )}
      </div>

      <div className="relative">
        <Search className="w-4 h-4 text-sb-mute absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="ค้นหาลูกค้าเดิมจาก CRM (พิมพ์ชื่อ หรือ เบอร์โทร)..."
          className="sb-input min-h-[38px] pl-9 text-xs"
        />
        {matches.length > 0 && (
          <div className="mt-1 rounded-xl border border-sb-line bg-sb-panel divide-y divide-sb-line max-h-44 overflow-y-auto">
            {matches.map((c) => (
              <button
                key={c.key}
                type="button"
                onClick={() => selectCustomer(c)}
                className="w-full px-3 py-2 text-left hover:bg-sb-panel2 transition text-xs flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <p className="font-semibold text-sb-ink truncate">{c.name}</p>
                  <p className="text-[11px] text-sb-mute truncate">
                    {c.phone} {c.postalCode ? `· ${c.postalCode}` : ""}
                  </p>
                </div>
                {c.canBuyWholesale && (
                  <span className="shrink-0 px-2 py-0.5 rounded-full bg-sb-ok/20 text-sb-ok text-[10px] font-bold">
                    ราคาส่ง
                  </span>
                )}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="grid gap-2.5 sm:grid-cols-2">
        <input
          required
          value={value.customerName}
          onChange={(e) => onChange({ customerName: e.target.value })}
          placeholder="ชื่อ-นามสกุลลูกค้า *"
          className="sb-input min-h-[38px] text-xs"
        />
        <input
          required
          value={value.customerPhone}
          onChange={(e) => onChange({ customerPhone: e.target.value })}
          placeholder="เบอร์โทรลูกค้า (เช่น 0812345678) *"
          className="sb-input min-h-[38px] text-xs"
        />
      </div>

      <div className="flex flex-wrap items-center gap-2 text-xs">
        {(
          [
            ["COLD_CHAIN", "ส่งรถเย็น"],
            ["FACTORY_PICKUP", "รับเองที่ DC"],
          ] as const
        ).map(([method, label]) => (
          <button
            key={method}
            type="button"
            onClick={() => onChange({ deliveryMethod: method })}
            className={`px-3 py-1.5 rounded-full border font-semibold ${
              value.deliveryMethod === method
                ? "bg-sb-pink text-[#1a1205] border-sb-pink"
                : "border-sb-line text-sb-mute"
            }`}
          >
            {label}
          </button>
        ))}
        <select
          value={value.channel}
          onChange={(e) => onChange({ channel: e.target.value as "LINE" | "WEB" })}
          className="sb-input min-h-[34px] py-1 w-auto text-xs ml-auto"
          aria-label="ช่องทางการสั่งซื้อ"
        >
          <option value="LINE">ช่องทาง: LINE / แชท</option>
          <option value="WEB">ช่องทาง: โทร / หน้าเว็บ</option>
        </select>
      </div>

      {value.deliveryMethod === "COLD_CHAIN" && (
        <div className="grid gap-2.5 sm:grid-cols-[1fr_130px]">
          <input required value={value.addressText} onChange={(e) => onChange({ addressText: e.target.value })} placeholder="ที่อยู่จัดส่ง *" className="sb-input min-h-[38px] text-xs" />
          <input required maxLength={5} value={value.postalCode} onChange={(e) => onChange({ postalCode: e.target.value.replace(/\D/g, "").slice(0, 5) })} placeholder="รหัสไปรษณีย์ *" className="sb-input min-h-[38px] text-xs font-mono" />
        </div>
      )}

      <label className="inline-flex items-center gap-2 text-xs text-sb-ink cursor-pointer">
        <input
          type="checkbox"
          checked={value.isWholesalePricing}
          onChange={(e) => onChange({ isWholesalePricing: e.target.checked })}
          className="accent-sb-pink"
        />
        <span>ใช้เรตราคาส่ง (Wholesale) สำหรับคำสั่งซื้อนี้</span>
      </label>
    </div>
  );
}
