import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth/session";
import { customerCancelOrderSchema } from "@/schemas/order.schema";
import {
  cancelOrderByCustomer,
  CustomerCancelError,
} from "@/services/order-cancel.service";

export async function POST(
  req: Request,
  context: { params: Promise<{ orderNo: string }> }
) {
  try {
    const { orderNo } = await context.params;
    const rawBody: unknown = await req.json().catch(() => ({}));
    const parsed = customerCancelOrderSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "ข้อมูลการยกเลิกไม่ถูกต้อง" },
        { status: 400 }
      );
    }

    const session = await getSession();
    const result = await cancelOrderByCustomer(
      orderNo,
      parsed.data,
      session?.userId ?? null
    );

    return NextResponse.json({
      order: { orderNo: result.orderNo, status: result.status },
      message: `ยกเลิกคำสั่งซื้อ ${result.orderNo} เรียบร้อยแล้ว`,
    });
  } catch (err) {
    if (err instanceof CustomerCancelError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    const message = err instanceof Error ? err.message : "ยกเลิกคำสั่งซื้อไม่สำเร็จ";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
