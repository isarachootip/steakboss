import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import {
  MANAGER_ROLES,
  requireRole,
  resolveEffectiveDcId,
  STAFF_ROLES,
} from "@/lib/auth/rbac";
import { buildOrderPaymentShareMessage } from "@/domain/order";
import { adminCreateOrderSchema } from "@/schemas/order.schema";
import { createOrder } from "@/services/order.service";
import { assertSlipNotDuplicate, submitOrderSlip } from "@/services/payment.service";

export async function GET(req: Request) {
  const guard = await requireRole(STAFF_ROLES);
  if (!guard.ok) return guard.response;

  const { searchParams } = new URL(req.url);
  const status = searchParams.get("status") || "all";
  const q = (searchParams.get("q") || "").trim();
  const dcId = resolveEffectiveDcId(guard.session, searchParams.get("dcId"));

  const orders = await db.order.findMany({
    where: {
      ...(dcId ? { dcId } : {}),
      ...(status !== "all" ? { status } : {}),
      ...(q
        ? {
            OR: [
              { orderNo: { contains: q } },
              { customerName: { contains: q } },
              { customerPhone: { contains: q } },
            ],
          }
        : {}),
    },
    include: {
      items: true,
      events: { orderBy: { createdAt: "asc" } },
      payments: { orderBy: { createdAt: "desc" } },
      autoPurchaseOrder: { select: { id: true, poNo: true, status: true } },
      dc: { select: { id: true, code: true, name: true } },
      attributedAgent: { select: { id: true, agentCode: true } },
    },
    orderBy: { createdAt: "desc" },
    take: 200,
  });

  const isPacker = guard.session.role === "PACKER";
  const safeOrders = isPacker
    ? orders.map((o) => ({
        ...o,
        items: o.items.map(({ unitCostBaht: _, ...item }) => item),
      }))
    : orders;

  return NextResponse.json({
    orders: safeOrders,
    role: guard.session.role,
    dcId: dcId ?? null,
  });
}

export async function POST(req: Request) {
  const guard = await requireRole(MANAGER_ROLES);
  if (!guard.ok) return guard.response;

  const rawBody: unknown = await req.json().catch(() => null);
  const parsed = adminCreateOrderSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "ข้อมูลคำสั่งซื้อไม่ถูกต้อง" },
      { status: 400 }
    );
  }

  const effectiveDcId = resolveEffectiveDcId(guard.session, parsed.data.dcId);

  try {
    if (parsed.data.slipBase64) {
      await assertSlipNotDuplicate(parsed.data.slipBase64, parsed.data.slipTransRef);
    }

    const order = await createOrder(
      {
        items: parsed.data.items,
        deliveryMethod: parsed.data.deliveryMethod,
        postalCode: parsed.data.postalCode,
        paymentMethod: "PROMPTPAY",
        couponCode: parsed.data.couponCode,
        customerName: parsed.data.customerName,
        customerPhone: parsed.data.customerPhone,
        customerEmail: parsed.data.customerEmail,
        addressText: parsed.data.addressText,
        note: parsed.data.note,
        channel: parsed.data.channel,
      },
      undefined,
      undefined,
      {
        createdByAdminId: guard.session.userId,
        customerUserId: parsed.data.customerUserId ?? null,
        isWholesalePricing: parsed.data.isWholesalePricing,
        dcId: effectiveDcId,
      }
    );

    let orderStatus = order.status;
    let slipStatus: string | null = null;
    let slipReason: string | null = null;
    if (parsed.data.slipBase64) {
      const slipRes = await submitOrderSlip(
        order.orderNo,
        {
          slipBase64: parsed.data.slipBase64,
          transRef: parsed.data.slipTransRef,
          autoVerifyDemo: false,
        },
        { submittedByAdminId: guard.session.userId }
      );
      orderStatus = slipRes.orderStatus;
      slipStatus = slipRes.payment.status;
      slipReason = slipRes.reason ?? null;
    }

    const appUrl = (
      process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000"
    ).replace(/\/$/, "");
    const payPath = `/orders/${order.orderNo}/pay`;
    const payUrl = `${appUrl}${payPath}`;
    const shareMessage = buildOrderPaymentShareMessage(
      order.orderNo,
      order.totalBaht,
      payUrl
    );

    return NextResponse.json(
      {
        orderNo: order.orderNo,
        totalBaht: order.totalBaht,
        orderStatus,
        slipStatus,
        slipReason,
        payPath,
        payUrl,
        shareMessage,
      },
      { status: 201 }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "สร้างคำสั่งซื้อไม่สำเร็จ" },
      { status: 400 }
    );
  }
}
