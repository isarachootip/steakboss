import { NextResponse } from "next/server";
import QRCode from "qrcode";
import { db } from "@/lib/db";
import { requireAgentSession } from "@/lib/auth/rbac";
import { buildSaReferralUrl } from "@/services/sales-agent-portal.service";

export async function GET(req: Request) {
  const guard = await requireAgentSession();
  if (!guard.ok) return guard.response;

  const agent = await db.salesAgent.findUnique({
    where: { userId: guard.session.userId },
    select: { agentCode: true },
  });
  if (!agent) {
    return NextResponse.json({ error: "ไม่พบข้อมูลตัวแทน SA" }, { status: 404 });
  }

  const referralUrl = buildSaReferralUrl(agent.agentCode);
  const pngBuffer = await QRCode.toBuffer(referralUrl, {
    type: "png",
    width: 320,
    margin: 2,
    color: { dark: "#111111", light: "#FFFFFF" },
  });

  const { searchParams } = new URL(req.url);
  const isDownload = searchParams.get("download") === "1";

  return new NextResponse(new Uint8Array(pngBuffer), {
    status: 200,
    headers: {
      "Content-Type": "image/png",
      "Cache-Control": "private, max-age=300",
      ...(isDownload
        ? { "Content-Disposition": `attachment; filename="${agent.agentCode}-qr.png"` }
        : {}),
    },
  });
}
