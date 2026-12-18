"use client";

import Link from "next/link";
import { Archive, Copy, Edit, ExternalLink, RotateCcw } from "lucide-react";
import { getPromotionStatus } from "@/domain/promotion-rules";
import type { PromotionDto, PromotionStatus } from "@/domain/promotion-types";
import { formatBaht } from "@/lib/format";

const STATUS_BADGE: Record<PromotionStatus, { label: string; className: string }> = {
  ACTIVE: {
    label: "กำลังแสดง",
    className: "bg-sb-ok/20 text-sb-ok border border-sb-ok/40",
  },
  SCHEDULED: {
    label: "รอเริ่ม (แสดงบนเว็บแล้ว)",
    className: "bg-sky-500/20 text-sky-300 border border-sky-400/40",
  },
  EXPIRED: {
    label: "หมดเขต",
    className: "bg-amber-500/20 text-amber-300 border border-amber-400/40",
  },
  INACTIVE: {
    label: "ปิดใช้งาน",
    className: "bg-sb-panel2 text-sb-mute border border-sb-line",
  },
  ARCHIVED: {
    label: "ยกเลิก / เก็บเข้าประวัติ",
    className: "bg-red-500/20 text-red-300 border border-red-400/40",
  },
};

function formatDate(iso: string | null): string {
  if (!iso) return "-";
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? "-"
    : d.toLocaleDateString("th-TH", {
        day: "numeric",
        month: "short",
        year: "2-digit",
      });
}

interface PromotionTableRowProps {
  promo: PromotionDto;
  mode: "current" | "history";
  checked: boolean;
  busy: boolean;
  onToggleSelect: (id: string) => void;
  onCopyLink: (id: string) => void;
  onArchive: (promo: PromotionDto) => void;
  onRestore: (promo: PromotionDto) => void;
}

export function PromotionTableRow({
  promo,
  mode,
  checked,
  busy,
  onToggleSelect,
  onCopyLink,
  onArchive,
  onRestore,
}: PromotionTableRowProps) {
  const status = getPromotionStatus(promo);
  const badge = STATUS_BADGE[status];

  return (
    <tr
      className={`border-b border-sb-line/70 hover:bg-sb-panel2/40 ${
        checked ? "bg-sb-gold/10" : ""
      }`}
    >
      {mode === "current" && (
        <td className="px-4 py-3">
          <input
            type="checkbox"
            checked={checked}
            onChange={() => onToggleSelect(promo.id)}
            aria-label={`เลือก ${promo.title}`}
            className="accent-sb-gold"
          />
        </td>
      )}
      <td className="px-4 py-3">
        <img
          src={promo.imageUrl}
          alt={promo.title}
          className="w-14 h-14 rounded-lg object-cover border border-sb-line bg-black"
        />
      </td>
      <td className="px-4 py-3 space-y-1">
        <div className="font-semibold text-sb-ink">{promo.title}</div>
        {promo.badgeText && (
          <span className="inline-block text-[11px] font-bold text-red-200 bg-red-600/30 border border-red-500/40 px-2 py-0.5 rounded-full">
            {promo.badgeText}
          </span>
        )}
        {promo.items.length > 0 && (
          <div className="flex flex-wrap gap-1 pt-0.5">
            {promo.items.map((item, i) => (
              <span
                key={item.id}
                className="text-[11px] bg-sb-orange/15 text-sb-orange border border-sb-orange/35 px-2 py-0.5 rounded-md font-medium"
              >
                {i + 1}. {item.productName} {formatBaht(item.promoPriceBaht)}
              </span>
            ))}
          </div>
        )}
      </td>
      {mode === "current" && (
        <td className="px-4 py-3">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onCopyLink(promo.id)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-sb-panel2 hover:bg-sb-line text-xs font-medium text-sb-ink"
            >
              <Copy className="w-3.5 h-3.5" /> คัดลอกลิงก์
            </button>
            <Link
              href={`/promotions/${promo.id}`}
              target="_blank"
              className="p-1.5 rounded-lg text-sb-gold2 hover:bg-sb-panel2"
              title="เปิดดูหน้าแคมเปญ"
            >
              <ExternalLink className="w-4 h-4" />
            </Link>
          </div>
        </td>
      )}
      <td className="px-4 py-3 text-xs text-sb-mute whitespace-nowrap">
        {formatDate(promo.startDate)} – {formatDate(promo.endDate)}
      </td>
      <td className="px-4 py-3 space-y-1">
        <span
          className={`inline-block px-2.5 py-1 rounded-full text-xs font-semibold whitespace-nowrap ${badge.className}`}
        >
          {badge.label}
        </span>
        {promo.archivedAt && (
          <div className="text-[11px] text-sb-mute whitespace-nowrap">
            ย้ายเข้าประวัติ: {formatDate(promo.archivedAt)}
          </div>
        )}
      </td>
      <td className="px-4 py-3 text-right">
        <div className="inline-flex items-center justify-end gap-1">
          {mode === "history" && (
            <button
              type="button"
              disabled={busy}
              onClick={() => onRestore(promo)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-sb-ok/40 text-sb-ok hover:bg-sb-ok/15 text-xs font-semibold disabled:opacity-40"
            >
              <RotateCcw className="w-3.5 h-3.5" /> กู้คืน
            </button>
          )}
          <Link
            href={`/admin/promotions/${promo.id}`}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-sb-gold2 hover:bg-sb-panel2 text-xs font-semibold"
          >
            <Edit className="w-3.5 h-3.5" /> แก้ไข / SKU
          </Link>
          {mode === "current" && (
            <button
              type="button"
              disabled={busy}
              onClick={() => onArchive(promo)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-red-400 hover:bg-red-500/15 text-xs font-semibold disabled:opacity-40"
              title="ยกเลิกและย้ายไปประวัติ"
            >
              <Archive className="w-3.5 h-3.5" /> ยกเลิก
            </button>
          )}
        </div>
      </td>
    </tr>
  );
}
