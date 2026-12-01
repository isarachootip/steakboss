import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth/session";
import { customerSubmitPoSlipSchema } from "@/schemas/quick-po.schema";
import {
  getCustomerPaymentPortalData,
  submitCustomerPoSlipByToken,
} from "@/services/quick-po-customer-portal.service";

export async function GET(
  _req: Request,
  context: { params: Promise<{ token: string }> }
) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "กรุณาเข้าสู่ระบบด้วย LINE ก่อน" }, { status: 401 });
  }

  const { token } = await context.params;
  const portal = await getCustomerPaymentPortalData(token);
  if (!portal) {
    return NextResponse.json({ error: "ไม่พบลิงก์ชำระเงินนี้" }, { status: 404 });
  }
  return NextResponse.json({ portal });
}

export async function POST(
  req: Request,
  context: { params: Promise<{ token: string }> }
) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "กรุณาเข้าสู่ระบบด้วย LINE ก่อน" }, { status: 401 });
  }

  try {
    const { token } = await context.params;
    const body: unknown = await req.json();
    const parsed = customerSubmitPoSlipSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "ข้อมูลสลิปไม่ถูกต้อง" },
        { status: 400 }
      );
    }

    const result = await submitCustomerPoSlipByToken(token, parsed.data, {
      userId: session.userId,
      name: session.name,
    });
    return NextResponse.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : "ส่งสลิปชำระเงินไม่สำเร็จ";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
