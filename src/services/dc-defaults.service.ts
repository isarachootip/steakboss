import type { Prisma, PrismaClient } from "@prisma/client";
import { db } from "@/lib/db";

type DbOrTx = PrismaClient | Prisma.TransactionClient;

export const DEFAULT_DC_CODE = "DC-HQ";
export const DEFAULT_DC_NAME = "SteakBoss DC หลัก";
export const DEFAULT_FACTORY_CODE = "FAC-ANGTHONG";
export const DEFAULT_FACTORY_NAME = "โรงงานอ่างทอง";

export async function getOrEnsureDefaultDc(client: DbOrTx = db) {
  const existing = await client.distributionCenter.findFirst({
    where: { isActive: true },
    orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }],
  });
  if (existing) return existing;

  return client.distributionCenter.upsert({
    where: { code: DEFAULT_DC_CODE },
    update: { isDefault: true, isActive: true },
    create: {
      code: DEFAULT_DC_CODE,
      name: DEFAULT_DC_NAME,
      address: "รามอินทรา 57 กรุงเทพฯ",
      isActive: true,
      isDefault: true,
    },
  });
}

export async function getOrEnsureDefaultFactory(client: DbOrTx = db) {
  const existing = await client.factory.findFirst({
    where: { isActive: true },
    orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }],
  });
  if (existing) return existing;

  return client.factory.upsert({
    where: { code: DEFAULT_FACTORY_CODE },
    update: { isDefault: true, isActive: true },
    create: {
      code: DEFAULT_FACTORY_CODE,
      name: DEFAULT_FACTORY_NAME,
      isActive: true,
      isDefault: true,
    },
  });
}
