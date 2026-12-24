import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth/session";
import { processSalesAgentCycles } from "@/services/sa-expiry.service";

export async function POST(req: Request) {
  const cronSecret = process.env.CRON_SECRET?.trim();
  const authHeader = req.headers.get("authorization");
  const session = await getSession();

  const authorizedByCron =
    Boolean(cronSecret) && authHeader === `Bearer ${cronSecret}`;
  const authorizedByManager =
    session?.role === "OWNER" || session?.role === "ADMIN";

  if (!authorizedByCron && !authorizedByManager) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const summary = await processSalesAgentCycles();
  return NextResponse.json({ ok: true, ...summary });
}
