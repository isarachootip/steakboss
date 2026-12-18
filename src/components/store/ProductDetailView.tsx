"use client";

import { useState } from "react";
import Link from "next/link";
import { Minus, Plus, Snowflake, ShieldCheck } from "lucide-react";
import type { AppliedPromotionSummary } from "@/domain/campaign-pricing";
import type { EnrichedProduct } from "@/services/product.service";
import { useCart } from "./CartProvider";
import { formatBaht } from "@/lib/format";
import { multiplyBaht } from "@/domain/money";
import { ProductGallery } from "./ProductGallery";
import { ProductRelatedSection } from "./ProductRelatedSection";
import { PromotionPriceBadge } from "./promotions/PromotionPriceBadge";

export function ProductDetailView({
  product,
  related,
  promoPriceBaht = null,
  appliedPromotion = null,
}: {
  product: EnrichedProduct;
  related: EnrichedProduct[];
  promoPriceBaht?: number | null;
  appliedPromotion?: AppliedPromotionSummary | null;
}) {
  const gallery = [
    { label: "จานปรุงสุก", src: product.platedImgUrl },
    { label: "แพ็คเกจซอง", src: product.packImgUrl },
    ...(product.wideImgUrl ? [{ label: "ภาพเต็มจาน", src: product.wideImgUrl }] : []),
  ];
  const [qty, setQty] = useState(1);
  const { addItem, setDrawerOpen, qualifiesWholesale, wholesaleMinPacks } = useCart();
  const soldOut = product.availableStock <= 0;
  const effectivePromo = promoPriceBaht ?? product.activePromoPriceBaht;

  let previewUnit = product.priceBaht;
  if (effectivePromo !== null && effectivePromo >= 0 && effectivePromo < previewUnit) {
    previewUnit = effectivePromo;
  }
  if ((qualifiesWholesale || (wholesaleMinPacks > 0 && qty >= wholesaleMinPacks)) && product.wholesalePriceBaht > 0) {
    previewUnit = Math.min(previewUnit, product.wholesalePriceBaht);
  }
  if (product.bulkPriceBaht !== null && product.bulkMinQty > 0 && qty >= product.bulkMinQty) {
    previewUnit = Math.min(previewUnit, product.bulkPriceBaht);
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-14">
      <nav className="text-sm text-sb-mute flex flex-wrap gap-2">
        <Link href="/" className="hover:text-sb-ink">หน้าแรก</Link>
        <span>/</span>
        <Link href="/#menu" className="hover:text-sb-ink">{product.categoryName}</Link>
        <span>/</span>
        <span className="text-sb-ink break-words">{product.name}</span>
      </nav>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-10 items-start">
        <ProductGallery name={product.name} images={gallery} />

        <div className="min-w-0 space-y-5">
          <div className="flex flex-wrap gap-2">
            {product.isNew && (
              <span className="px-3 py-1 rounded-full text-xs font-display font-bold bg-sb-pink text-[#1a1205]">
                สินค้าใหม่
              </span>
            )}
            {product.tag && (
              <span className="px-3 py-1 rounded-full text-xs font-display font-bold bg-sb-orange text-[#2b1000]">
                {product.tag}
              </span>
            )}
            <span className="px-3 py-1 rounded-full text-xs font-semibold bg-sb-panel2 text-sb-ink">
              {product.categoryName} · SKU {product.sku}
            </span>
          </div>

          <div>
            {appliedPromotion && (
              <div className="mb-2">
                <PromotionPriceBadge title={appliedPromotion.title} status={appliedPromotion.status} />
              </div>
            )}
            <h1 className="font-display font-extrabold text-3xl sm:text-4xl">{product.name}</h1>
            <p className="text-sb-mute mt-1">
              {product.subtitle} · น้ำหนักรวม {product.weightGrams} กรัม · แช่แข็ง -18°C
            </p>
          </div>

          <p className="leading-relaxed text-sb-ink/90">{product.description}</p>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-sm">
            <div className="rounded-xl border border-sb-line bg-sb-panel p-3">
              <p className="text-xs text-sb-mute">ราคาปลีกแช่แข็ง</p>
              <p className="font-display font-extrabold text-xl mt-0.5">{formatBaht(product.priceBaht)}</p>
            </div>
            {product.wholesalePriceBaht > 0 && (
              <div className="rounded-xl border border-sb-pink/40 bg-sb-panel2 p-3">
                <p className="text-xs text-sb-pink2">ราคาส่ง ({wholesaleMinPacks}+ แพ็คคละได้)</p>
                <p className="font-display font-extrabold text-xl text-sb-pink2 mt-0.5">
                  {formatBaht(product.wholesalePriceBaht)}
                </p>
              </div>
            )}
            {product.bulkPriceBaht !== null && product.bulkMinQty > 0 && (
              <div className="rounded-xl border border-sb-ok/40 bg-sb-ok/10 p-3">
                <p className="text-xs text-sb-ok">โปรยกลัง ({product.bulkMinQty}+ แพ็ค)</p>
                <p className="font-display font-extrabold text-xl text-sb-ok mt-0.5">
                  {formatBaht(product.bulkPriceBaht)}
                </p>
              </div>
            )}
          </div>

          {product.isBundle && product.components.length > 0 && (
            <div className="sb-panel space-y-2">
              <p className="font-display font-bold text-sm text-sb-pink2">
                สินค้าในเซ็ตนี้ (ตัดสต็อกจริงอัตโนมัติ)
              </p>
              <ul className="space-y-1 text-sm">
                {product.components.map((c) => (
                  <li key={c.childProductId} className="flex justify-between">
                    <Link href={`/products/${c.childSlug}`} className="hover:underline">
                      • {c.childName} × {c.quantity}
                    </Link>
                    <span className="text-sb-mute">{formatBaht(c.childPriceBaht)}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="flex items-baseline gap-3">
            <span className="font-display font-extrabold text-4xl text-sb-ink">
              {formatBaht(previewUnit)}
            </span>
            {previewUnit < product.priceBaht && (
              <span className="text-lg text-sb-mute line-through">{formatBaht(product.priceBaht)}</span>
            )}
            <span className={`text-sm ${soldOut || qty > product.availableStock ? "text-fuchsia-300 font-semibold" : "text-sb-mute"}`}>
              {soldOut
                ? "พรีออเดอร์ / สั่งผลิตตามออเดอร์ (รอแอดมินยืนยัน)"
                : qty > product.availableStock
                  ? `พร้อมส่ง ${product.availableStock} แพ็ค (ส่วนที่เกินสั่งผลิตตามออเดอร์)`
                  : `พร้อมส่ง ${product.availableStock} แพ็ค`}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="inline-flex items-center border border-sb-line rounded-full">
              <button type="button" onClick={() => setQty((q) => Math.max(1, q - 1))} className="w-11 h-11 grid place-items-center" aria-label="ลดจำนวน">
                <Minus className="w-4 h-4" />
              </button>
              <span className="min-w-[36px] text-center font-bold">{qty}</span>
              <button type="button" onClick={() => setQty((q) => Math.min(100, q + 1))} className="w-11 h-11 grid place-items-center" aria-label="เพิ่มจำนวน">
                <Plus className="w-4 h-4" />
              </button>
            </div>
            <button
              type="button"
              onClick={() => {
                addItem(
                  {
                    productId: product.id,
                    slug: product.slug,
                    name: product.name,
                    priceBaht: product.priceBaht,
                    promoPriceBaht: effectivePromo,
                    promotionId: appliedPromotion?.id,
                    wholesalePriceBaht: product.wholesalePriceBaht,
                    bulkPriceBaht: product.bulkPriceBaht,
                    bulkMinQty: product.bulkMinQty,
                    packSize: product.packSize,
                    weightGrams: product.weightGrams,
                    imgUrl: product.platedImgUrl,
                  },
                  qty
                );
                setDrawerOpen(true);
              }}
              className="sb-btn flex-1 min-w-0"
            >
              {soldOut || qty > product.availableStock
                ? `สั่งพรีออเดอร์ (${formatBaht(multiplyBaht(previewUnit, qty))})`
                : `ใส่ตะกร้า (${formatBaht(multiplyBaht(previewUnit, qty))})`}
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 text-sm text-sb-mute">
            <div className="flex items-center gap-2 bg-sb-panel rounded-xl p-3 border border-sb-line">
              <Snowflake className="w-4 h-4 text-sb-pink shrink-0" />
              <span>ส่งรถควบคุมอุณหภูมิ -18°C</span>
            </div>
            <div className="flex items-center gap-2 bg-sb-panel rounded-xl p-3 border border-sb-line">
              <ShieldCheck className="w-4 h-4 text-sb-ok shrink-0" />
              <span>ศูนย์จัดส่งทั่วประเทศ (DC-HUB) ภายใต้ Brand SteakBoss</span>
            </div>
          </div>
        </div>
      </div>

      <ProductRelatedSection related={related} />
    </div>
  );
}
