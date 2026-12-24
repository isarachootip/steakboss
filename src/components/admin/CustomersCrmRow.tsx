"use client";

import { formatBaht, formatDateTimeTH } from "@/lib/format";
import type { AgentOption, SerializedCrmCustomer } from "./CustomersCrmManager";

export function CustomersCrmRow({
  customer: c,
  agents,
  isBusy,
  onPatch,
}: {
  customer: SerializedCrmCustomer;
  agents: AgentOption[];
  isBusy: boolean;
  onPatch: (
    userId: string,
    payload: { canBuyWholesale?: boolean; referredByAgentId?: string | null },
    okMessage: string
  ) => void;
}) {
  return (
    <tr>
      <td className="py-3 pr-3">
        <p className="font-bold">{c.name}</p>
        <div className="flex flex-wrap gap-1 mt-0.5">
          {c.hasLine && (
            <span className="inline-block text-[11px] px-2 py-0.5 rounded-full bg-[#06C755]/20 text-[#06C755] font-bold">
              LINE Connected
            </span>
          )}
          {c.address && (
            <span className="text-[11px] text-sb-mute truncate max-w-[200px]">{c.address}</span>
          )}
        </div>
      </td>
      <td className="py-3 whitespace-nowrap">{c.phone || "—"}</td>
      <td className="py-3 pr-2">
        {c.userId ? (
          <select
            disabled={isBusy}
            value={c.referredByAgentId ?? ""}
            onChange={(e) =>
              onPatch(
                c.userId!,
                { referredByAgentId: e.target.value || null },
                `อัปเดตตัวแทน SA ของ "${c.name}" แล้ว`
              )
            }
            className="sb-input text-xs py-1.5 min-w-[165px]"
          >
            <option value="">— ลูกค้าตรง DC —</option>
            {agents.map((a) => (
              <option key={a.id} value={a.id}>
                {a.agentCode} · {a.name} ({a.dcCode})
              </option>
            ))}
          </select>
        ) : (
          <span className="text-xs text-sb-mute">Guest</span>
        )}
      </td>
      <td className="py-3 pr-2">
        {c.userId ? (
          <button
            type="button"
            disabled={isBusy || c.role === "WHOLESALE"}
            onClick={() =>
              onPatch(
                c.userId!,
                { canBuyWholesale: !c.canBuyWholesale },
                !c.canBuyWholesale
                  ? `อนุมัติสิทธิ์ราคาส่ง -20% ให้ "${c.name}" แล้ว`
                  : `ยกเลิกสิทธิ์ราคาส่งของ "${c.name}" แล้ว`
              )
            }
            className={`text-xs font-bold px-2.5 py-1 rounded-full border transition ${
              c.canBuyWholesale
                ? "border-sb-pink/60 bg-sb-pink/20 text-sb-pink2"
                : "border-sb-line bg-sb-panel2 text-sb-mute hover:border-sb-pink/40"
            }`}
          >
            {c.canBuyWholesale ? "✓ ราคาส่ง -20%" : "ราคาปลีก"}
          </button>
        ) : (
          <span className="text-xs text-sb-mute">—</span>
        )}
      </td>
      <td className="py-3 text-right font-bold">{c.orderCount}</td>
      <td className="py-3 text-right font-bold text-sb-pink2">{formatBaht(c.totalSpentBaht)}</td>
      <td className="py-3 text-right text-xs text-sb-mute whitespace-nowrap">
        {formatDateTimeTH(c.lastActivityAt)}
      </td>
    </tr>
  );
}
