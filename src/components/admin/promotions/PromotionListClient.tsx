"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { partitionPromotionsByHistory } from "@/domain/promotion-rules";
import type { PromotionDto } from "@/domain/promotion-types";
import { LinePromotionSendDialog } from "./LinePromotionSendDialog";
import { PromotionListHeader, type PromotionTab } from "./PromotionListHeader";
import { PromotionTableRow } from "./PromotionTableRow";

interface PromotionListClientProps {
  promotions: readonly PromotionDto[];
  hasLineToken: boolean;
}

export function PromotionListClient({
  promotions,
  hasLineToken,
}: PromotionListClientProps) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<PromotionTab>("current");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [notice, setNotice] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  const { current, history } = useMemo(
    () => partitionPromotionsByHistory(promotions),
    [promotions]
  );

  const visibleList = activeTab === "current" ? current : history;
  const selectedPromotions = current.filter((p) => selectedIds.includes(p.id));

  const switchTab = (tab: PromotionTab) => {
    setActiveTab(tab);
    setSelectedIds([]);
  };

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const toggleSelectAll = () => {
    setSelectedIds(
      selectedIds.length === current.length ? [] : current.map((p) => p.id)
    );
  };

  const copyCampaignLink = async (id: string) => {
    const fullUrl = `${window.location.origin}/promotions/${id}`;
    try {
      await navigator.clipboard.writeText(fullUrl);
      setNotice({ kind: "ok", text: `คัดลอกลิงก์แคมเปญแล้ว: ${fullUrl}` });
    } catch {
      setNotice({ kind: "ok", text: fullUrl });
    }
  };

  const handleArchive = async (promo: PromotionDto) => {
    if (
      !window.confirm(
        `ยืนยันยกเลิกและย้าย "${promo.title}" ไปที่ประวัติโปรโมชัน? (สามารถกู้คืนได้ภายหลัง)`
      )
    ) {
      return;
    }
    try {
      setBusyId(promo.id);
      const res = await fetch(`/api/admin/promotions/${promo.id}`, {
        method: "DELETE",
      });
      if (!res.ok) throw new Error("Archive failed");
      setSelectedIds((prev) => prev.filter((id) => id !== promo.id));
      setNotice({
        kind: "ok",
        text: `ย้าย "${promo.title}" ไปประวัติและเคลียร์ราคา SKU เรียบร้อย`,
      });
      router.refresh();
    } catch {
      setNotice({ kind: "err", text: "ไม่สามารถย้ายแคมเปญไปประวัติได้" });
    } finally {
      setBusyId(null);
    }
  };

  const handleRestore = async (promo: PromotionDto) => {
    try {
      setBusyId(promo.id);
      const res = await fetch(`/api/admin/promotions/${promo.id}/restore`, {
        method: "POST",
      });
      if (!res.ok) throw new Error("Restore failed");
      const isExpired =
        promo.endDate !== null && new Date(promo.endDate).getTime() < Date.now();
      setNotice({
        kind: "ok",
        text: isExpired
          ? `กู้คืน "${promo.title}" แล้ว (วันสิ้นสุดผ่านมาแล้ว กรุณาอัปเดตวันที่เพื่อแสดงบนเว็บ)`
          : `กู้คืน "${promo.title}" กลับไปหน้าใช้งานเรียบร้อย`,
      });
      if (!isExpired) setActiveTab("current");
      router.refresh();
    } catch {
      setNotice({ kind: "err", text: "กู้คืนแคมเปญไม่สำเร็จ" });
    } finally {
      setBusyId(null);
    }
  };

  const colCount = activeTab === "current" ? 7 : 5;

  return (
    <div className="space-y-5">
      <PromotionListHeader
        activeTab={activeTab}
        currentCount={current.length}
        historyCount={history.length}
        selectedCount={selectedPromotions.length}
        onSwitchTab={switchTab}
        onOpenLineDialog={() => setDialogOpen(true)}
      />

      {notice && (
        <div
          className={`rounded-xl px-4 py-2.5 text-sm border ${
            notice.kind === "ok"
              ? "bg-sb-ok/15 border-sb-ok/40 text-sb-ok"
              : "bg-red-950/60 border-red-800/60 text-red-300"
          }`}
        >
          {notice.text}
        </div>
      )}

      <div className="bg-sb-panel rounded-2xl border border-sb-line overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="bg-sb-panel2/80 text-sb-mute border-b border-sb-line">
            <tr>
              {activeTab === "current" && (
                <th className="px-4 py-3 w-10">
                  <input
                    type="checkbox"
                    checked={
                      current.length > 0 && selectedIds.length === current.length
                    }
                    onChange={toggleSelectAll}
                    aria-label="เลือกทั้งหมด"
                    className="accent-sb-gold"
                  />
                </th>
              )}
              <th className="px-4 py-3">รูป</th>
              <th className="px-4 py-3">แคมเปญ &amp; เมนู (SKU)</th>
              {activeTab === "current" && <th className="px-4 py-3">ลิงก์แคมเปญ</th>}
              <th className="px-4 py-3">ช่วงเวลา</th>
              <th className="px-4 py-3">สถานะ</th>
              <th className="px-4 py-3 text-right">จัดการ</th>
            </tr>
          </thead>
          <tbody>
            {visibleList.length === 0 ? (
              <tr>
                <td colSpan={colCount} className="px-6 py-12 text-center text-sb-mute">
                  {activeTab === "current"
                    ? 'ยังไม่มีแคมเปญที่ใช้งานอยู่ กด "สร้างแคมเปญใหม่" เพื่อสร้างและผูก SKU ได้เลย'
                    : "ยังไม่มีประวัติแคมเปญที่ยกเลิก ปิดใช้งาน หรือหมดเขต"}
                </td>
              </tr>
            ) : (
              visibleList.map((promo) => (
                <PromotionTableRow
                  key={promo.id}
                  promo={promo}
                  mode={activeTab}
                  checked={selectedIds.includes(promo.id)}
                  busy={busyId === promo.id}
                  onToggleSelect={toggleSelect}
                  onCopyLink={copyCampaignLink}
                  onArchive={handleArchive}
                  onRestore={handleRestore}
                />
              ))
            )}
          </tbody>
        </table>
      </div>

      <LinePromotionSendDialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        selectedPromotions={selectedPromotions}
        hasLineToken={hasLineToken}
        onSent={(text) => setNotice({ kind: "ok", text })}
      />
    </div>
  );
}
