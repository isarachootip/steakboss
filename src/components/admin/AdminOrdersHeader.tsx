"use client";

import { Clock, Plus, Trash2, Upload } from "lucide-react";

export function AdminOrdersHeader({
  userRole,
  onOpenCreateOrder,
  onToggleBulk,
  onCancelExpired,
  onOpenClear,
}: {
  userRole: string;
  onOpenCreateOrder: () => void;
  onToggleBulk: () => void;
  onCancelExpired: () => void;
  onOpenClear: () => void;
}) {
  const isManager = userRole === "OWNER" || userRole === "ADMIN";

  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h1 className="font-display font-extrabold text-3xl">
          จัดการคำสั่งซื้อ & จัดส่งรถเย็น
        </h1>
        <p className="text-sm text-sb-mute">
          คีย์ออเดอร์แทนลูกค้า ตรวจสลิป อัปเดตสถานะ พิมพ์ใบปะหน้า และแจ้งเลขพัสดุผ่าน LINE OA
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        {isManager && (
          <button
            type="button"
            onClick={onOpenCreateOrder}
            className="sb-btn min-h-[40px] px-4 text-xs"
          >
            <Plus className="w-4 h-4" /> คีย์ออเดอร์แทนลูกค้า
          </button>
        )}
        <button type="button" onClick={onToggleBulk} className="sb-btn-dark text-xs">
          <Upload className="w-4 h-4" /> นำเข้าเลขพัสดุ CSV
        </button>
        {isManager && (
          <button
            type="button"
            onClick={onCancelExpired}
            className="sb-btn-ghost min-h-[40px] px-4 text-xs"
          >
            <Clock className="w-4 h-4" /> ล้างออเดอร์ค้างโอน 24 ชม.
          </button>
        )}
        {userRole === "OWNER" && (
          <button
            type="button"
            onClick={onOpenClear}
            className="inline-flex items-center gap-1.5 rounded-xl border border-red-500/50 bg-red-950/30 px-3.5 py-2 text-xs font-bold text-red-300 hover:bg-red-900/40"
          >
            <Trash2 className="w-4 h-4" /> ล้างออเดอร์เก่าทั้งหมด
          </button>
        )}
      </div>
    </div>
  );
}
