"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Plus, X } from "lucide-react";
import { shouldNavigateToMenuOnContinueShopping } from "@/domain/cart-upsell";
import { formatBaht } from "@/lib/format";
import { CartItemRow } from "./CartItemRow";
import { useCart } from "./CartProvider";
import { CartQuickAddSection } from "./CartQuickAddSection";

export function CartDrawer({ freeShipThreshold }: { freeShipThreshold: number }) {
  const pathname = usePathname();
  const router = useRouter();
  const {
    items,
    subtotalBaht,
    tierSavingsBaht,
    qualifiesWholesale,
    packsToWholesale,
    wholesaleMinPacks,
    resolvedLines,
    drawerOpen,
    setDrawerOpen,
    addItem,
    setQty,
  } = useCart();

  if (!drawerOpen) return null;

  const remaining = Math.max(0, freeShipThreshold - subtotalBaht);
  const qualifiesRetail10 =
    !qualifiesWholesale && wholesaleMinPacks > 0 && packsToWholesale === 0;

  function handleContinueShopping() {
    setDrawerOpen(false);
    if (shouldNavigateToMenuOnContinueShopping(pathname)) {
      router.push("/#menu");
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        className="fixed inset-0 bg-black/65"
        onClick={() => setDrawerOpen(false)}
      />
      <aside className="relative z-10 w-full max-w-md bg-sb-panel border-l border-sb-line flex flex-col h-[100dvh]">
        <div className="flex items-center justify-between px-5 py-4 border-b border-sb-line">
          <div className="flex items-center gap-2">
            <h3 className="font-display font-bold text-xl">ตะกร้าของคุณ</h3>
            {qualifiesWholesale && (
              <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-sb-ok/20 text-sb-ok border border-sb-ok/40">
                เรตราคาส่ง
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={() => setDrawerOpen(false)}
            className="w-10 h-10 rounded-full bg-sb-panel2 grid place-items-center"
            aria-label="ปิดตะกร้า"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {items.length === 0 ? (
            <div className="p-8 text-center text-sb-mute border border-dashed border-sb-line rounded-2xl">
              <p>ตะกร้ายังว่างอยู่</p>
              <button
                type="button"
                onClick={handleContinueShopping}
                className="inline-block mt-3 text-sb-pink2 underline"
              >
                ไปเลือกเมนูสเต็กเลย
              </button>
            </div>
          ) : (
            <>
              <div className="space-y-4">
                {items.map((item) => (
                  <CartItemRow
                    key={item.productId}
                    item={item}
                    resolvedLine={resolvedLines[item.productId]}
                    onSetQty={setQty}
                  />
                ))}
              </div>

              <CartQuickAddSection
                items={items}
                qualifiesWholesale={qualifiesWholesale}
                qualifiesRetail10={qualifiesRetail10}
                packsToWholesale={packsToWholesale}
                remainingFreeShipBaht={remaining}
                onQuickAdd={(input) => addItem(input, 1)}
              />
            </>
          )}
        </div>

        {items.length > 0 && (
          <div className="p-4 sm:p-5 pb-safe border-t border-sb-line space-y-2.5">
            {wholesaleMinPacks > 0 && (
              <div className="rounded-xl bg-sb-panel2 border border-sb-line px-3.5 py-2 text-xs">
                {packsToWholesale > 0 ? (
                  <span>
                    หยิบเพิ่มอีก <b className="text-sb-pink2">{packsToWholesale} ชิ้น</b> (คละได้) รับ <b>ส่วนลด 10%</b> ทั้งตะกร้า!
                  </span>
                ) : (
                  <span className="text-sb-ok font-semibold">
                    {qualifiesWholesale
                      ? `ใช้สิทธิ์ราคาส่งทั้งตะกร้าแล้ว · ประหยัด ${formatBaht(tierSavingsBaht)}`
                      : `ปลดล็อกส่วนลด 10% (10+ ชิ้น) แล้ว · ประหยัด ${formatBaht(tierSavingsBaht)}`}
                  </span>
                )}
              </div>
            )}
            <div className="rounded-xl bg-sb-panel2 px-3.5 py-2 text-xs">
              {remaining > 0 ? (
                <span>
                  ซื้อเพิ่มอีก <b className="text-sb-pink2">{formatBaht(remaining)}</b> รับส่งรถเย็นฟรี!
                </span>
              ) : (
                <span className="text-sb-ok font-semibold">
                  ยอดนี้ได้รับสิทธิ์ส่งรถเย็นฟรี
                </span>
              )}
            </div>
            <div className="flex justify-between items-baseline pt-1">
              <span className="text-sb-mute text-sm">ยอดสินค้าสุทธิ</span>
              <span className="font-display font-bold text-xl">
                {formatBaht(subtotalBaht)}
              </span>
            </div>
            <div className="space-y-2 pt-0.5">
              <Link
                href="/checkout"
                onClick={() => setDrawerOpen(false)}
                className="sb-btn w-full"
              >
                ดำเนินการชำระเงิน
              </Link>
              <button
                type="button"
                onClick={handleContinueShopping}
                className="sb-btn-ghost w-full min-h-[42px] text-sm"
              >
                <Plus className="w-4 h-4" />
                <span>เลือกซื้อสินค้าเพิ่ม</span>
              </button>
            </div>
          </div>
        )}
      </aside>
    </div>
  );
}
