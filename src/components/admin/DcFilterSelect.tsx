"use client";

import { useEffect, useState } from "react";

export interface DcFilterOption {
  id: string;
  code: string;
  name: string;
}

export function DcFilterSelect({
  enabled,
  value,
  onChange,
  allLabel = "ทุกศูนย์กระจายสินค้า (DC)",
  className = "sb-input max-w-[230px] text-sm",
}: {
  enabled: boolean;
  value: string;
  onChange: (nextDcId: string) => void;
  allLabel?: string;
  className?: string;
}) {
  const [dcs, setDcs] = useState<DcFilterOption[]>([]);

  useEffect(() => {
    if (!enabled) return;
    fetch("/api/admin/dcs")
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { dcs?: DcFilterOption[] } | null) => {
        if (data?.dcs) setDcs(data.dcs);
      })
      .catch(() => {});
  }, [enabled]);

  if (!enabled || dcs.length <= 1) return null;

  return (
    <select
      aria-label="เลือกศูนย์กระจายสินค้า"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className={className}
    >
      <option value="">{allLabel}</option>
      {dcs.map((dc) => (
        <option key={dc.id} value={dc.id}>
          {dc.code} · {dc.name}
        </option>
      ))}
    </select>
  );
}
