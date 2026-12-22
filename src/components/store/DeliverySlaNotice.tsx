"use client";

import { Store, Truck } from "lucide-react";
import { getDeliverySlaNote } from "@/domain/shipping";

export function DeliverySlaNotice({
  deliveryMethod,
  compact = false,
}: {
  deliveryMethod?: string | null;
  compact?: boolean;
}) {
  const isPickup = deliveryMethod === "FACTORY_PICKUP";
  const note = getDeliverySlaNote(deliveryMethod);
  const Icon = isPickup ? Store : Truck;

  if (compact) {
    return (
      <div className="flex items-start gap-2 rounded-lg bg-amber-950/30 border border-amber-600/40 px-3 py-2 text-xs text-amber-100">
        <Icon className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
        <span>
          <b className="text-amber-200">หมายเหตุ:</b> {note}
        </span>
      </div>
    );
  }

  return (
    <div className="rounded-xl bg-amber-950/30 border border-amber-600/45 p-3.5 flex items-start gap-3 text-sm">
      <Icon className="w-5 h-5 text-amber-300 shrink-0 mt-0.5" />
      <div className="space-y-0.5">
        <p className="font-bold text-amber-100">หมายเหตุระยะเวลาจัดส่ง</p>
        <p className="text-xs text-amber-200/90">{note}</p>
      </div>
    </div>
  );
}
