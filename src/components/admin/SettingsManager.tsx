"use client";

import { useState } from "react";
import type { PaymentAccountInfo } from "@/domain/payment-account";
import type { SlipVerifyMode } from "@/domain/slip-verifier";
import type { AdminLineStatus } from "@/services/line-admin.service";
import type { SystemResetSummary } from "@/services/system-reset.service";
import { CouponsSettingsCard, type CouponItem } from "./CouponsSettingsCard";
import { LineIntegrationCard } from "./LineIntegrationCard";
import { MasterDataTransferCard } from "./MasterDataTransferCard";
import { PaymentAccountsCard } from "./PaymentAccountsCard";
import { SlipVerifySettingsCard, type SlipEngineStatusInfo } from "./SlipVerifySettingsCard";
import { SystemResetCard } from "./SystemResetCard";

interface SettingsData {
  bkkShipBaht: number;
  upcShipBaht: number;
  freeShipThreshold: number;
  codFeeBaht: number;
  wholesaleMinPacks: number;
  phone: string;
  lineId: string;
  lineOaUrl: string;
  promptpayId: string;
  promptpayName: string;
  facebookPage: string;
  unpaidExpireHours: number;
  slipVerifyMode: SlipVerifyMode;
}

export function SettingsManager({
  initialSettings,
  initialPaymentAccounts,
  initialCoupons,
  initialLineStatus,
  initialResetSummary,
  slipEngineInfo,
  legacySqlitePath,
  isOwner,
}: {
  initialSettings: SettingsData;
  initialPaymentAccounts: PaymentAccountInfo[];
  initialCoupons: CouponItem[];
  initialLineStatus: AdminLineStatus;
  initialResetSummary: SystemResetSummary | null;
  slipEngineInfo: SlipEngineStatusInfo;
  legacySqlitePath: string;
  isOwner: boolean;
}) {
  const [settings, setSettings] = useState(initialSettings);
  const [msg, setMsg] = useState<string | null>(null);

  async function saveSettings(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/admin/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(settings),
    });
    const data = (await res.json()) as { error?: string };
    setMsg(res.ok ? "บันทึกการตั้งค่าร้านและค่าส่งแล้ว" : data.error || "บันทึกไม่สำเร็จ");
  }

  async function updateSlipMode(nextMode: SlipVerifyMode) {
    const next = { ...settings, slipVerifyMode: nextMode };
    setSettings(next);
    const res = await fetch("/api/admin/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(next),
    });
    const data = (await res.json()) as { error?: string };
    setMsg(
      res.ok
        ? `เปลี่ยนโหมดตรวจสลิปเป็น ${nextMode === "AUTO" ? "อัตโนมัติ" : "รอแอดมินตรวจสอบ"} แล้ว`
        : data.error || "บันทึกไม่สำเร็จ"
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display font-extrabold text-3xl">ตั้งค่าค่าส่ง ข้อมูลร้าน & คูปอง</h1>
        {!isOwner && (
          <p className="text-xs text-sb-orange mt-1">
            สิทธิ์ของคุณดูได้อย่างเดียว (เฉพาะ OWNER เท่านั้นที่แก้ไขได้)
          </p>
        )}
      </div>

      {msg && (
        <div className="rounded-xl bg-sb-panel2 border border-sb-pink/40 px-4 py-2.5 text-sm text-sb-pink2">
          {msg}
        </div>
      )}

      <LineIntegrationCard
        initialStatus={initialLineStatus}
        isOwner={isOwner}
        onLineSettingsSynced={(lineId, lineOaUrl) =>
          setSettings((prev) => ({ ...prev, lineId, lineOaUrl }))
        }
      />

      <PaymentAccountsCard
        initialAccounts={initialPaymentAccounts}
        isOwner={isOwner}
        onActiveAccountChanged={(acc) =>
          setSettings((prev) => ({
            ...prev,
            promptpayId: acc.accountNumber,
            promptpayName: acc.accountName,
          }))
        }
      />

      <SlipVerifySettingsCard
        mode={settings.slipVerifyMode}
        engineInfo={slipEngineInfo}
        isOwner={isOwner}
        onChangeMode={updateSlipMode}
      />

      <form onSubmit={saveSettings} className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="sb-panel space-y-3">
          <h2 className="font-display font-bold text-lg">อัตราค่าจัดส่งรถเย็น (บาท)</h2>
          <label className="block text-sm">กทม. และปริมณฑล<input disabled={!isOwner} type="number" value={settings.bkkShipBaht} onChange={(e) => setSettings({ ...settings, bkkShipBaht: Number(e.target.value) })} className="sb-input mt-1" /></label>
          <label className="block text-sm">ต่างจังหวัด<input disabled={!isOwner} type="number" value={settings.upcShipBaht} onChange={(e) => setSettings({ ...settings, upcShipBaht: Number(e.target.value) })} className="sb-input mt-1" /></label>
          <label className="block text-sm">ส่งฟรีเมื่อครบ<input disabled={!isOwner} type="number" value={settings.freeShipThreshold} onChange={(e) => setSettings({ ...settings, freeShipThreshold: Number(e.target.value) })} className="sb-input mt-1" /></label>
          <label className="block text-sm">จำนวนแพ็คขั้นต่ำที่ได้ราคาส่งอัตโนมัติ (0 = เฉพาะสมาชิกขายส่ง)<input disabled={!isOwner} type="number" min={0} value={settings.wholesaleMinPacks} onChange={(e) => setSettings({ ...settings, wholesaleMinPacks: Number(e.target.value) })} className="sb-input mt-1" /></label>
          <label className="block text-sm">ยกเลิกอัตโนมัติหากไม่โอนภายใน (ชั่วโมง)<input disabled={!isOwner} type="number" value={settings.unpaidExpireHours} onChange={(e) => setSettings({ ...settings, unpaidExpireHours: Number(e.target.value) })} className="sb-input mt-1" /></label>
        </div>

        <div className="sb-panel space-y-3">
          <h2 className="font-display font-bold text-lg">ข้อมูลร้าน & LINE OA</h2>
          <label className="block text-sm">เบอร์โทรร้าน<input disabled={!isOwner} value={settings.phone} onChange={(e) => setSettings({ ...settings, phone: e.target.value })} className="sb-input mt-1" /></label>
          <label className="block text-sm">LINE ID<input disabled={!isOwner} value={settings.lineId} onChange={(e) => setSettings({ ...settings, lineId: e.target.value })} className="sb-input mt-1" /></label>
          <label className="block text-sm">ลิงก์ LINE OA<input disabled={!isOwner} value={settings.lineOaUrl} onChange={(e) => setSettings({ ...settings, lineOaUrl: e.target.value })} className="sb-input mt-1" /></label>
          <div className="rounded-xl bg-sb-panel2 border border-sb-line px-3.5 py-2.5 text-xs space-y-0.5">
            <p className="text-sb-mute">บัญชีรับเงินหลักที่ใช้งานอยู่ (ปรับเปลี่ยนได้ในการ์ดด้านบน)</p>
            <p className="font-semibold text-sb-ink">{settings.promptpayName} · <span className="font-mono">{settings.promptpayId}</span></p>
          </div>
          {isOwner && <button type="submit" className="sb-btn w-full mt-2">บันทึกการตั้งค่า</button>}
        </div>
      </form>

      <CouponsSettingsCard initialCoupons={initialCoupons} isOwner={isOwner} onMessage={setMsg} />

      {isOwner && <MasterDataTransferCard legacySqlitePath={legacySqlitePath} />}

      {isOwner && initialResetSummary && <SystemResetCard initialSummary={initialResetSummary} />}
    </div>
  );
}
