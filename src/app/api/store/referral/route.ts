import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth/session";
import { bindReferralSchema } from "@/schemas/sales-agent.schema";
import { bindCustomerToAgentByCode } from "@/services/sales-agent.service";

export async function POST(req: Request) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "กรุณาเข้าสู่ระบบก่อน" }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  const parsed = bindReferralSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "รหัสตัวแทนขายไม่ถูกต้อง" },
      { status: 400 }
    );
  }

  try {
    const result = await bindCustomerToAgentByCode(session.userId, parsed.data.agentCode);
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "ไม่สามารถผูกสังกัดตัวแทนขายได้" },
      { status: 400 }
    );
  }
}
