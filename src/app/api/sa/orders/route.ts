import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireAgentSession } from "@/lib/auth/rbac";
import { saAssistedOrderSchema } from "@/schemas/sales-agent.schema";
import { createOrder } from "@/services/order.service";

export async function POST(req: Request) {
  const guard = await requireAgentSession();
  if (!guard.ok) return guard.response;

  const agent = await db.salesAgent.findUnique({
    where: { userId: guard.session.userId },
    select: { id: true, dcId: true, agentCode: true, status: true },
  });
  if (!agent || agent.status !== "ACTIVE") {
    return NextResponse.json(
      { error: "บัญชีตัวแทนขาย (SA) ของคุณไม่ได้อยู่ในสถานะใช้งาน" },
      { status: 403 }
    );
  }

  const body = await req.json().catch(() => null);
  const parsed = saAssistedOrderSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "ข้อมูลออเดอร์ไม่ถูกต้อง" },
      { status: 400 }
    );
  }

  try {
    const order = await createOrder(
      {
        ...parsed.data,
        channel: "LINE",
        paymentMethod: "PROMPTPAY",
      },
      guard.session.userId,
      "CUSTOMER",
      { orderedByAgentId: agent.id, dcId: agent.dcId }
    );

    const appUrl = (process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000").replace(/\/$/, "");
    const payPath = `/orders/${order.orderNo}/pay`;
    const payUrl = `${appUrl}${payPath}`;
    const shareMessage = `สรุปคำสั่งซื้อ SteakBoss เลขที่ ${order.orderNo}\nยอดชำระ ${order.totalBaht.toLocaleString("th-TH", { minimumFractionDigits: 2 })} บาท\nชำระผ่าน QR พร้อมเพย์และแนบสลิปได้ที่ลิงก์นี้ครับ:\n${payUrl}`;

    return NextResponse.json(
      {
        orderNo: order.orderNo,
        totalBaht: order.totalBaht,
        commissionRatePct: order.commissionRatePct,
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
