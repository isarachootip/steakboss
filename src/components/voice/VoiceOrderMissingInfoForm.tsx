"use client";

import { useState, type FormEvent } from "react";
import { CheckCircle2, Loader2 } from "lucide-react";
import type { LiveMissingField, LiveVoiceOrderState } from "@/domain/jessy-live-config";
import type { LiveDeliveryArgs } from "@/schemas/live-voice.schema";

export function VoiceOrderMissingInfoForm(props: {
  orderState: LiveVoiceOrderState;
  missingFields: readonly LiveMissingField[];
  onSubmit: (patch: LiveDeliveryArgs) => Promise<void>;
}) {
  const [deliveryMethod, setDeliveryMethod] = useState<"COLD_CHAIN" | "FACTORY_PICKUP">(
    props.orderState.deliveryMethod ?? "FACTORY_PICKUP"
  );
  const [customerName, setCustomerName] = useState(props.orderState.customerName);
  const [customerPhone, setCustomerPhone] = useState(props.orderState.customerPhone);
  const [addressText, setAddressText] = useState(props.orderState.addressText);
  const [postalCode, setPostalCode] = useState(props.orderState.postalCode);
  const [saving, setSaving] = useState(false);

  const missingSet = new Set(props.missingFields);
  const needMethod = missingSet.has("DELIVERY_METHOD");
  const needName = missingSet.has("CUSTOMER_NAME");
  const needPhone = missingSet.has("CUSTOMER_PHONE");
  const needAddress =
    deliveryMethod === "COLD_CHAIN" &&
    (missingSet.has("ADDRESS") || !addressText.trim());
  const needPostal =
    deliveryMethod === "COLD_CHAIN" &&
    (missingSet.has("POSTAL_CODE") || !/^\d{5}$/.test(postalCode.trim()));

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    try {
      await props.onSubmit({
        deliveryMethod,
        customerName: customerName.trim() || undefined,
        customerPhone: customerPhone.trim() || undefined,
        addressText: deliveryMethod === "COLD_CHAIN" ? addressText.trim() || undefined : undefined,
        postalCode: deliveryMethod === "COLD_CHAIN" ? postalCode.trim() || undefined : undefined,
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={(e) => void handleSubmit(e)} className="space-y-2 pt-1">
      {needMethod && (
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() => setDeliveryMethod("FACTORY_PICKUP")}
            className={`py-1.5 px-2 rounded-lg border text-[11px] font-semibold ${
              deliveryMethod === "FACTORY_PICKUP"
                ? "bg-sb-pink/20 border-sb-pink text-sb-pink2"
                : "bg-sb-panel border-sb-line text-sb-mute"
            }`}
          >
            รับเองหน้าร้าน (ฟรี)
          </button>
          <button
            type="button"
            onClick={() => setDeliveryMethod("COLD_CHAIN")}
            className={`py-1.5 px-2 rounded-lg border text-[11px] font-semibold ${
              deliveryMethod === "COLD_CHAIN"
                ? "bg-sb-pink/20 border-sb-pink text-sb-pink2"
                : "bg-sb-panel border-sb-line text-sb-mute"
            }`}
          >
            ส่งรถเย็น -18°C
          </button>
        </div>
      )}

      {needName && (
        <input
          type="text"
          required
          value={customerName}
          onChange={(e) => setCustomerName(e.target.value)}
          placeholder="ชื่อผู้รับสินค้า"
          className="sb-input w-full py-1.5 text-xs"
        />
      )}

      {needPhone && (
        <input
          type="tel"
          required
          inputMode="numeric"
          value={customerPhone}
          onChange={(e) => setCustomerPhone(e.target.value)}
          placeholder="เบอร์โทร 10 หลัก (เช่น 0812345678)"
          className="sb-input w-full py-1.5 text-xs"
        />
      )}

      {needAddress && (
        <input
          type="text"
          required
          value={addressText}
          onChange={(e) => setAddressText(e.target.value)}
          placeholder="ที่อยู่จัดส่งรถเย็น"
          className="sb-input w-full py-1.5 text-xs"
        />
      )}

      {needPostal && (
        <input
          type="text"
          required
          inputMode="numeric"
          maxLength={5}
          value={postalCode}
          onChange={(e) => setPostalCode(e.target.value.replace(/\D/g, "").slice(0, 5))}
          placeholder="รหัสไปรษณีย์ 5 หลัก"
          className="sb-input w-full py-1.5 text-xs"
        />
      )}

      <button
        type="submit"
        disabled={saving}
        className="w-full sb-btn justify-center py-2 text-xs font-bold disabled:opacity-60"
      >
        {saving ? (
          <Loader2 className="w-3.5 h-3.5 animate-spin" />
        ) : (
          <CheckCircle2 className="w-3.5 h-3.5" />
        )}
        <span>{saving ? "กำลังสร้างออเดอร์..." : "บันทึกและสร้างออเดอร์เลย"}</span>
      </button>
    </form>
  );
}
