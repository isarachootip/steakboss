import type { PrismaClient } from "@prisma/client";
import { db } from "@/lib/db";
import { normalizePhone } from "@/domain/order";

export {
  updateCrmCustomer,
  updateCrmCustomerSchema,
  type UpdateCrmCustomerInput,
} from "./customer-crm-update.service";
export {
  createCrmCustomer,
  createCrmCustomerSchema,
  type CreateCrmCustomerInput,
} from "./customer-crm-create.service";

export interface CrmCustomerAgentInfo {
  id: string;
  agentCode: string;
  name: string;
  dcCode: string;
}

export interface CrmCustomerRow {
  key: string;
  userId: string | null;
  role: string;
  canBuyWholesale: boolean;
  referredByAgentId: string | null;
  referredByAgent: CrmCustomerAgentInfo | null;
  phone: string;
  name: string;
  email: string;
  address: string;
  postalCode: string;
  hasLine: boolean;
  orderCount: number;
  totalSpentBaht: number;
  lastActivityAt: Date;
}

const CUSTOMER_ROLES = ["CUSTOMER", "WHOLESALE"];

export async function listCrmCustomers(
  client: PrismaClient = db,
  dcId?: string
): Promise<CrmCustomerRow[]> {
  const [users, orders] = await Promise.all([
    client.user.findMany({
      where: {
        role: { in: CUSTOMER_ROLES },
        ...(dcId
          ? {
              OR: [
                { dcId },
                { referredByAgent: { dcId } },
                { orders: { some: { dcId } } },
              ],
            }
          : {}),
      },
      include: {
        addresses: { orderBy: [{ isDefault: "desc" }, { id: "desc" }], take: 1 },
        referredByAgent: {
          select: {
            id: true,
            agentCode: true,
            user: { select: { name: true } },
            dc: { select: { code: true } },
          },
        },
      },
      orderBy: { createdAt: "desc" },
    }),
    client.order.findMany({
      where: dcId ? { dcId } : undefined,
      include: { user: { select: { lineUserId: true } } },
      orderBy: { createdAt: "desc" },
    }),
  ]);

  const byKey = new Map<string, CrmCustomerRow>();

  for (const u of users) {
    const phone = u.phone ? normalizePhone(u.phone) : "";
    const key = phone || `user:${u.id}`;
    const addr = u.addresses[0];
    byKey.set(key, {
      key,
      userId: u.id,
      role: u.role,
      canBuyWholesale: u.canBuyWholesale || u.role === "WHOLESALE",
      referredByAgentId: u.referredByAgentId ?? null,
      referredByAgent: u.referredByAgent
        ? {
            id: u.referredByAgent.id,
            agentCode: u.referredByAgent.agentCode,
            name: u.referredByAgent.user.name,
            dcCode: u.referredByAgent.dc.code,
          }
        : null,
      phone,
      name: u.name,
      email: u.email ?? "",
      address: addr ? `${addr.addressLine} ${addr.postalCode}`.trim() : "",
      postalCode: addr?.postalCode ?? "",
      hasLine: Boolean(u.lineUserId),
      orderCount: 0,
      totalSpentBaht: 0,
      lastActivityAt: u.createdAt,
    });
  }

  for (const o of orders) {
    const phone = normalizePhone(o.customerPhone);
    const key = phone || (o.userId ? `user:${o.userId}` : `order:${o.id}`);
    const isLive = o.status !== "CANCELLED";
    const orderAddr = o.addressText
      ? `${o.addressText} ${o.postalCode}`.trim()
      : "รับเองที่หน้าร้าน (รามอินทรา 57)";

    const existing = byKey.get(key);
    if (!existing) {
      byKey.set(key, {
        key,
        userId: o.userId,
        role: "CUSTOMER",
        canBuyWholesale: false,
        referredByAgentId: null,
        referredByAgent: null,
        phone,
        name: o.customerName,
        email: o.customerEmail,
        address: orderAddr,
        postalCode: o.postalCode,
        hasLine: Boolean(o.user?.lineUserId),
        orderCount: isLive ? 1 : 0,
        totalSpentBaht: isLive ? o.totalBaht : 0,
        lastActivityAt: o.createdAt,
      });
    } else {
      if (isLive) {
        existing.orderCount += 1;
        existing.totalSpentBaht += o.totalBaht;
      }
      if (o.user?.lineUserId) existing.hasLine = true;
      if (!existing.address && o.addressText) {
        existing.address = orderAddr;
        existing.postalCode = o.postalCode;
      }
      if (o.createdAt > existing.lastActivityAt) {
        existing.lastActivityAt = o.createdAt;
      }
    }
  }

  return Array.from(byKey.values()).sort(
    (a, b) =>
      b.totalSpentBaht - a.totalSpentBaht ||
      b.lastActivityAt.getTime() - a.lastActivityAt.getTime()
  );
}
