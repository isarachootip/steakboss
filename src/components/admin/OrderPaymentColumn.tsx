"use client";

export interface OrderPaymentRow {
  id: string;
  status: string;
  slipUrl: string | null;
  provider: string;
  rejectReason: string | null;
}

export function OrderPaymentColumn({
  orderNo,
  paymentMethod,
  payments,
  userRole,
  onReviewSlip,
}: {
  orderNo: string;
  paymentMethod: string;
  payments: OrderPaymentRow[];
  userRole: string;
  onReviewSlip: (orderNo: string, paymentId: string, decision: "APPROVE" | "REJECT") => Promise<void>;
}) {
  const verifiedSlip = payments.find((p) => p.status === "VERIFIED");
  const pendingSlip = !verifiedSlip ? payments.find((p) => p.status === "PENDING") : undefined;

  return (
    <div className="space-y-2">
      <p className="font-display font-bold">การชำระเงิน ({paymentMethod})</p>
      {pendingSlip && userRole !== "PACKER" ? (
        <div className="space-y-2 bg-sb-panel2 rounded-xl p-3">
          <p className="text-xs text-amber-300 font-bold">มีสลิปรอแอดมินตรวจสอบ</p>
          {pendingSlip.rejectReason && (
            <p className="text-[11px] text-sb-mute">{pendingSlip.rejectReason}</p>
          )}
          {pendingSlip.slipUrl && (
            <img src={pendingSlip.slipUrl} alt="สลิป" className="max-h-40 rounded-lg" />
          )}
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => onReviewSlip(orderNo, pendingSlip.id, "APPROVE")}
              className="sb-btn min-h-[34px] px-3 text-xs flex-1"
            >
              อนุมัติ
            </button>
            <button
              type="button"
              onClick={() => onReviewSlip(orderNo, pendingSlip.id, "REJECT")}
              className="sb-btn-ghost min-h-[34px] px-3 text-xs flex-1"
            >
              ปฏิเสธ
            </button>
          </div>
        </div>
      ) : verifiedSlip ? (
        <div className="space-y-1.5 bg-sb-panel2 rounded-xl p-3">
          <p className="text-xs text-emerald-300 font-bold">
            ยืนยันสลิปแล้ว ({verifiedSlip.provider})
          </p>
          {verifiedSlip.slipUrl && (
            <img src={verifiedSlip.slipUrl} alt="สลิปยืนยันแล้ว" className="max-h-36 rounded-lg" />
          )}
        </div>
      ) : (
        <p className="text-xs text-sb-mute">
          {payments.length > 0
            ? `สถานะสลิปล่าสุด: ${payments[0]!.status}${payments[0]!.rejectReason ? ` (${payments[0]!.rejectReason})` : ""}`
            : "ยังไม่มีการแนบสลิป"}
        </p>
      )}
    </div>
  );
}
