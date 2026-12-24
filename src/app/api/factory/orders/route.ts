import { NextResponse } from "next/server";
import { requireFactorySession } from "@/lib/auth/rbac";
import { listFactoryPurchaseOrders } from "@/services/factory-portal.service";

export async function GET() {
  const guard = await requireFactorySession();
  if (!guard.ok) return guard.response;

  const orders = await listFactoryPurchaseOrders(guard.session.factoryId!);
  return NextResponse.json({ orders });
}
