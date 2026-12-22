"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { PromotionDto } from "@/domain/promotion-types";
import { ImageUploadField } from "../ImageUploadField";
import { PromotionBasicFields } from "./PromotionBasicFields";
import { PromotionScheduleFields } from "./PromotionScheduleFields";
import {
  PromotionSkuEditor,
  type CampaignSkuRow,
  type SkuProductOption,
} from "./PromotionSkuEditor";

interface PromotionFormProps {
  initialData?: PromotionDto | null;
  products: readonly SkuProductOption[];
  defaultLineUrl: string;
}

function toDateInputValue(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : d.toISOString().slice(0, 10);
}

export function PromotionForm({
  initialData = null,
  products,
  defaultLineUrl,
}: PromotionFormProps) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [skuItems, setSkuItems] = useState<CampaignSkuRow[]>(
    () =>
      initialData?.items?.map((i) => ({
        productId: i.productId,
        promoPriceBaht: Math.round(i.promoPriceBaht),
      })) ?? []
  );

  const [form, setForm] = useState({
    title: initialData?.title ?? "",
    subtitle: initialData?.subtitle ?? "",
    badgeText: initialData?.badgeText ?? "โปรโมชันพิเศษ!",
    bannerTitle: initialData?.bannerTitle ?? "สั่งสเต๊กแช่แข็งราคาพิเศษ",
    description: initialData?.description ?? "",
    footerText:
      initialData?.footerText ?? "ส่งรถควบคุมอุณหภูมิ -18°C ทั่วประเทศ สั่งเลย!",
    lineOrderUrl: initialData?.lineOrderUrl ?? defaultLineUrl,
    imageUrl: initialData?.imageUrl ?? "",
    actionLabel: initialData?.actionLabel ?? "ดูโปรโมชัน",
    actionUrl: initialData?.actionUrl ?? "",
    startDate: toDateInputValue(initialData?.startDate),
    endDate: toDateInputValue(initialData?.endDate),
    isActive: initialData?.isActive ?? true,
    sortOrder: initialData?.sortOrder ?? 0,
  });

  const patchForm = (patch: Partial<typeof form>) =>
    setForm((prev) => ({ ...prev, ...patch }));

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!form.title.trim()) return setError("กรุณาระบุชื่อแคมเปญ");
    if (!form.imageUrl.trim()) return setError("กรุณาอัปโหลดหรือระบุรูปภาพแคมเปญ");

    try {
      setLoading(true);
      const url = initialData
        ? `/api/admin/promotions/${initialData.id}`
        : "/api/admin/promotions";
      const res = await fetch(url, {
        method: initialData ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          startDate: form.startDate ? `${form.startDate}T00:00:00.000Z` : null,
          endDate: form.endDate ? `${form.endDate}T23:59:59.000Z` : null,
          items: skuItems.map((item, idx) => ({
            productId: item.productId,
            promoPriceBaht: Math.round(item.promoPriceBaht),
            sortOrder: idx,
          })),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(data.error || "บันทึกแคมเปญไม่สำเร็จ");
        setLoading(false);
        return;
      }
      router.push("/admin/promotions");
      router.refresh();
    } catch {
      setError("เกิดข้อผิดพลาดในการเชื่อมต่อเซิร์ฟเวอร์");
      setLoading(false);
    }
  }

  async function handleArchiveOrRestore() {
    if (!initialData) return;
    const isArchived = Boolean(initialData.archivedAt);
    if (
      !isArchived &&
      !window.confirm(
        "ยืนยันยกเลิกและย้ายแคมเปญนี้ไปที่ประวัติโปรโมชัน? (สามารถกู้คืนได้ภายหลัง)"
      )
    ) {
      return;
    }
    try {
      setLoading(true);
      const res = await fetch(
        isArchived
          ? `/api/admin/promotions/${initialData.id}/restore`
          : `/api/admin/promotions/${initialData.id}`,
        { method: isArchived ? "POST" : "DELETE" }
      );
      if (!res.ok) throw new Error("Action failed");
      router.push("/admin/promotions");
      router.refresh();
    } catch {
      setError(isArchived ? "กู้คืนแคมเปญไม่สำเร็จ" : "ย้ายแคมเปญไปประวัติไม่สำเร็จ");
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="sb-panel max-w-3xl space-y-5">
      <ImageUploadField
        label="รูปภาพปกแคมเปญ (แนะนำ 1:1 สำหรับ LINE Carousel) *"
        value={form.imageUrl}
        onChange={(url) => patchForm({ imageUrl: url })}
        placeholder="/api/uploads/... หรือ https://..."
        preset="banner"
      />

      <PromotionBasicFields values={form} onPatch={patchForm} />

      <PromotionSkuEditor
        products={products}
        items={skuItems}
        onChange={setSkuItems}
      />

      <PromotionScheduleFields
        values={form}
        defaultLineUrl={defaultLineUrl}
        onPatch={patchForm}
      />

      {error && (
        <p className="text-xs text-red-300 bg-red-950/60 border border-red-800/60 rounded-xl px-3.5 py-2">
          {error}
        </p>
      )}

      <div className="flex flex-wrap justify-between gap-2 pt-4 border-t border-sb-line">
        {initialData ? (
          <button
            type="button"
            onClick={handleArchiveOrRestore}
            disabled={loading}
            className={
              initialData.archivedAt
                ? "px-4 py-2 rounded-full border border-sb-ok/40 text-sb-ok bg-sb-ok/10 hover:bg-sb-ok/20 text-xs font-semibold"
                : "px-4 py-2 rounded-full border border-red-500/40 text-red-300 bg-red-500/10 hover:bg-red-500/20 text-xs font-semibold"
            }
          >
            {initialData.archivedAt ? "กู้คืนจากประวัติ" : "ยกเลิก / ย้ายไปประวัติ"}
          </button>
        ) : (
          <div />
        )}
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => router.push("/admin/promotions")}
            className="sb-btn-ghost text-sm"
          >
            ยกเลิก
          </button>
          <button type="submit" disabled={loading} className="sb-btn text-sm">
            {loading ? "กำลังบันทึก..." : "บันทึกแคมเปญ"}
          </button>
        </div>
      </div>
    </form>
  );
}
