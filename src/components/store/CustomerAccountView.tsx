"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { useCart } from "./CartProvider";
import { fetchActiveCatalogMap } from "@/lib/cart-sync";
import { getRoleDisplayLabel, resolvePostLoginRedirect } from "@/domain/user-roles";
import { CustomerAuthCard } from "./CustomerAuthCard";
import { CustomerProfileCard, type AccountUser } from "./CustomerProfileCard";
import { AccountOrderCard, type AccountOrderRow } from "./AccountOrderCard";
import { CUSTOMER_CANCEL_REASONS, CancelOrderModal } from "./CancelOrderModal";

export function CustomerAccountView() {
  const [user, setUser] = useState<AccountUser | null>(null);
  const [lineLoginEnabled, setLineLoginEnabled] = useState(true);
  const [nextPath, setNextPath] = useState<string | null>(null);
  const [orders, setOrders] = useState<AccountOrderRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);
  const [lineError, setLineError] = useState<string | null>(null);
  const [cancelTarget, setCancelTarget] = useState<AccountOrderRow | null>(null);
  const { addItem, setDrawerOpen } = useCart();

  async function loadAccount() {
    setLoading(true);
    try {
      const meRes = await fetch("/api/auth/me");
      const me = (await meRes.json()) as { user: AccountUser | null; lineLoginEnabled?: boolean };
      setUser(me.user);
      setLineLoginEnabled(me.lineLoginEnabled !== false);
      if (me.user) {
        const ordRes = await fetch("/api/store/orders");
        if (ordRes.ok) setOrders(((await ordRes.json()) as { orders: AccountOrderRow[] }).orders);
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const err = params.get("lineError");
    setNextPath(params.get("next"));
    if (err === "not_configured") {
      setLineError("ระบบยังไม่ได้ตั้งค่า LINE_LOGIN_CHANNEL_ID และ LINE_LOGIN_CHANNEL_SECRET ในเซิร์ฟเวอร์");
    } else if (err) {
      setLineError("ไม่สามารถเข้าสู่ระบบด้วย LINE ได้ กรุณาลองใหม่อีกครั้ง");
    }
    void loadAccount();
  }, []);

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    setUser(null);
    setOrders([]);
  }

  async function handleReorder(o: AccountOrderRow) {
    const activeMap = await fetchActiveCatalogMap();
    let added = 0;
    let skipped = 0;
    for (const it of o.items) {
      const live = activeMap?.get(it.productId);
      if (activeMap && !live) {
        skipped += 1;
        continue;
      }
      addItem(
        {
          productId: it.productId,
          slug: live?.slug ?? "",
          name: live?.name ?? it.productName,
          priceBaht: live?.priceBaht ?? it.unitPriceBaht,
          wholesalePriceBaht: live?.wholesalePriceBaht,
          bulkPriceBaht: live?.bulkPriceBaht,
          bulkMinQty: live?.bulkMinQty,
          packSize: live?.packSize,
          weightGrams: live?.weightGrams ?? 180,
          imgUrl: live?.platedImgUrl ?? "/images/products/kp-plated.jpg",
        },
        it.quantity
      );
      added += 1;
    }
    if (skipped > 0) {
      setNotice(
        added > 0
          ? `เพิ่มสินค้าที่ยังเปิดขายลงตะกร้าแล้ว ${added} รายการ (ข้ามสินค้าที่ปิดการขาย ${skipped} รายการ)`
          : "สินค้าในคำสั่งซื้อนี้ปิดการขายทั้งหมดแล้ว"
      );
    }
    if (added > 0) setDrawerOpen(true);
  }

  async function handleConfirmCancel(payload: { reason: string }) {
    if (!cancelTarget) return;
    const res = await fetch(`/api/store/orders/${encodeURIComponent(cancelTarget.orderNo)}/cancel`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reason: payload.reason }),
    });
    const data = (await res.json()) as { error?: string; message?: string };
    if (!res.ok) throw new Error(data.error || "ยกเลิกคำสั่งซื้อไม่สำเร็จ");
    setNotice(data.message || `ยกเลิกคำสั่งซื้อ ${cancelTarget.orderNo} เรียบร้อยแล้ว`);
    setCancelTarget(null);
    await loadAccount();
  }

  if (loading) {
    return <div className="sb-panel text-center text-sb-mute py-10">กำลังโหลดข้อมูลบัญชี...</div>;
  }

  if (!user) {
    return (
      <CustomerAuthCard
        lineLoginEnabled={lineLoginEnabled}
        lineError={lineError}
        nextPath={nextPath}
        onAuthenticated={loadAccount}
      />
    );
  }

  const portalHref = resolvePostLoginRedirect(user.role);
  const hasDedicatedPortal = portalHref !== "/account";

  return (
    <div className="space-y-6">
      {notice && (
        <div className="rounded-xl bg-emerald-950/50 border border-emerald-700/50 px-4 py-2.5 text-sm text-emerald-200">
          {notice}
        </div>
      )}

      {hasDedicatedPortal && (
        <div className="rounded-xl bg-sb-panel2 border border-sb-pink/40 px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-sm">
          <span>
            บัญชีของคุณมีสิทธิ์ <strong>{getRoleDisplayLabel(user.role)}</strong>
          </span>
          <Link href={portalHref} className="sb-btn min-h-[36px] px-4 text-xs">
            เข้าสู่หน้าพอร์ทัล {portalHref} <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      )}

      <CustomerProfileCard
        user={user}
        onLogout={handleLogout}
        onSaved={async (updated, msg) => {
          setUser(updated);
          setNotice(msg);
          await loadAccount();
        }}
      />

      <div className="space-y-3">
        <h2 className="font-display font-bold text-xl">ประวัติคำสั่งซื้อของคุณ ({orders.length})</h2>
        {orders.length === 0 ? (
          <div className="sb-panel text-center text-sb-mute py-10">
            ยังไม่มีประวัติคำสั่งซื้อ{" "}
            <Link href="/#menu" className="text-sb-pink2 underline">เลือกเมนูเลย</Link>
          </div>
        ) : (
          orders.map((o) => (
            <AccountOrderCard
              key={o.orderNo}
              order={o}
              onReorder={handleReorder}
              onCancel={setCancelTarget}
            />
          ))
        )}
      </div>

      {cancelTarget && (
        <CancelOrderModal
          orderNo={cancelTarget.orderNo}
          presetReasons={CUSTOMER_CANCEL_REASONS}
          requirePhoneLast4={false}
          onClose={() => setCancelTarget(null)}
          onConfirm={handleConfirmCancel}
        />
      )}
    </div>
  );
}
