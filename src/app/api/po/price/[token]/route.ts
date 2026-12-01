import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth/session";
import { supplierSubmitPricingSchema } from "@/schemas/quick-po.schema";
import {
  getSupplierPricingPortalData,
  submitSupplierPricingByToken,
} from "@/services/quick-po-supplier-portal.service";

export async function GET(
  _req: Request,
  context: { params: Promise<{ token: string }> }
) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "กรุณาเข้าสู่ระบบด้วย LINE ก่อน" }, { status: 401 });
  }

  const { token } = await context.params;
  const portal = await getSupplierPricingPortalData(token);
  if (!portal) {
    return NextResponse.json({ error: "ไม่พบลิงก์ใบขอราคานี้" }, { status: 404 });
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
    const parsed = supplierSubmitPricingSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "ข้อมูลราคาไม่ถูกต้อง" },
        { status: 400 }
      );
    }

    const portal = await submitSupplierPricingByToken(token, parsed.data, {
      userId: session.userId,
      name: session.name,
    });
    return NextResponse.json({ portal });
  } catch (err) {
    const message = err instanceof Error ? err.message : "บันทึกราคาไม่สำเร็จ";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
