import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth/session";
import { isLineLoginConfigured } from "@/services/line-login.service";

export async function GET() {
  const lineLoginEnabled = isLineLoginConfigured();
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ user: null, lineLoginEnabled });
  }

  const user = await db.user.findUnique({
    where: { id: session.userId },
    select: {
      id: true,
      name: true,
      role: true,
      isActive: true,
      canBuyWholesale: true,
      phone: true,
      email: true,
      lineUserId: true,
      linePictureUrl: true,
      salesAgentProfile: {
        select: {
          agentCode: true,
          status: true,
          dc: { select: { name: true } },
        },
      },
      referredByAgent: {
        select: {
          agentCode: true,
          user: { select: { name: true } },
          dc: { select: { name: true } },
        },
      },
      addresses: {
        orderBy: { isDefault: "desc" },
      },
    },
  });

  if (!user || !user.isActive) {
    return NextResponse.json({ user: null, lineLoginEnabled });
  }

  return NextResponse.json({ user, lineLoginEnabled });
}
