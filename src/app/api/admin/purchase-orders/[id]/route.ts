import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import {
  assertDcAccess,
  MANAGER_ROLES,
  requireRole,
  STAFF_ROLES,
} from "@/lib/auth/rbac";
import { patchPurchaseOrderSchema } from "@/schemas/purchase-order.schema";
import {
  approvePurchaseOrder,
  cancelPurchaseOrder,
  getPurchaseOrderById,
  rejectPurchaseOrder,
  shortClosePurchaseOrder,
  updatePurchaseOrder,
} from "@/services/purchase-order.service";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await requireRole(STAFF_ROLES);
  if (!guard.ok) return guard.response;

  const { id } = await context.params;
  const poMeta = await db.purchaseOrder.findUnique({
    where: { id },
    select: { dcId: true },
  });
  if (!poMeta) {
    return NextResponse.json({ error: "ไม่พบใบสั่งซื้อนี้" }, { status: 404 });
  }
  if (!assertDcAccess(guard.session, poMeta.dcId)) {
    return NextResponse.json(
      { error: "ไม่มีสิทธิ์เข้าถึงใบสั่งซื้อของศูนย์กระจายสินค้าอื่น" },
      { status: 403 }
    );
  }

  const includeCost = guard.session.role !== "PACKER";
  const purchaseOrder = await getPurchaseOrderById(id, includeCost);
  return NextResponse.json({ purchaseOrder });
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await requireRole(MANAGER_ROLES);
  if (!guard.ok) return guard.response;

  try {
    const { id } = await context.params;
    const poMeta = await db.purchaseOrder.findUnique({
      where: { id },
      select: { dcId: true },
    });
    if (poMeta && !assertDcAccess(guard.session, poMeta.dcId)) {
      return NextResponse.json(
        { error: "ไม่มีสิทธิ์แก้ไขใบสั่งซื้อของศูนย์กระจายสินค้าอื่น" },
        { status: 403 }
      );
    }

    const body: unknown = await req.json();
    const parsed = patchPurchaseOrderSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "ข้อมูลอัปเดตใบสั่งซื้อไม่ถูกต้อง" },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const purchaseOrder =
      data.action === "UPDATE"
        ? await updatePurchaseOrder(id, {
            factoryId: data.factoryId,
            supplierName: data.supplierName,
            expectedDate: data.expectedDate,
            note: data.note,
            items: data.items,
          })
        : data.action === "APPROVE"
          ? await approvePurchaseOrder(id, guard.session.userId, data.pricing)
          : data.action === "REJECT"
            ? await rejectPurchaseOrder(id, data.reason, guard.session.userId)
            : data.action === "SHORT_CLOSE"
              ? await shortClosePurchaseOrder(id, data.reason)
              : await cancelPurchaseOrder(id, data.reason);

    return NextResponse.json({ purchaseOrder });
  } catch (err) {
    const message = err instanceof Error ? err.message : "อัปเดตใบสั่งซื้อไม่สำเร็จ";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
