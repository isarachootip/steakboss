"use client";

import { useState } from "react";

export function BulkTrackingForm({
  onDone,
}: {
  onDone: (message: string) => void;
}) {
  const [bulkCsv, setBulkCsv] = useState("");
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const rows = bulkCsv
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean)
      .map((line) => {
        const [orderNo, carrier, trackingNo] = line.split(",").map((s) => s.trim());
        return {
          orderNo: orderNo || "",
          carrier: carrier || "รถเย็น",
          trackingNo: trackingNo || "",
        };
      })
      .filter((r) => r.orderNo && r.trackingNo);

    if (rows.length === 0) return;
    setSaving(true);
    const res = await fetch("/api/admin/orders/bulk-tracking", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ rows }),
    });
    const data = (await res.json()) as {
      updated?: number;
      failed?: number;
      error?: string;
    };
    setSaving(false);
    setBulkCsv("");
    onDone(
      res.ok
        ? `อัปเดตเลขพัสดุสำเร็จ ${data.updated} รายการ (ผิดพลาด ${data.failed})`
        : data.error || "นำเข้าไม่สำเร็จ"
    );
  }

  return (
    <form onSubmit={handleSubmit} className="sb-panel space-y-3">
      <p className="font-display font-bold text-sm">
        นำเข้าเลขพัสดุหลายรายการ (รูปแบบ: เลขออเดอร์,ขนส่ง,เลขพัสดุ ต่อ 1 บรรทัด)
      </p>
      <textarea
        rows={4}
        value={bulkCsv}
        onChange={(e) => setBulkCsv(e.target.value)}
        placeholder="SB261121-AB12,Inter Express,IE123456789"
        className="sb-input font-mono text-xs"
      />
      <button type="submit" disabled={saving} className="sb-btn text-sm">
        {saving ? "กำลังนำเข้า..." : "อัปเดตและส่งแจ้งเตือนลูกค้า"}
      </button>
    </form>
  );
}
