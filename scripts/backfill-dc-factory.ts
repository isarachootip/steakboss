import { PrismaClient } from "@prisma/client";

export const DEFAULT_DC_CODE = "DC-HQ";
export const DEFAULT_DC_NAME = "SteakBoss DC หลัก";
export const DEFAULT_FACTORY_CODE = "FAC-ANGTHONG";
export const DEFAULT_FACTORY_NAME = "โรงงานอ่างทอง";

export interface BackfillSummary {
  defaultDcId: string;
  defaultFactoryId: string;
  dcStocksCreated: number;
  paymentAccountsLinked: number;
  ordersLinked: number;
  purchaseOrdersLinked: number;
  staffLinked: number;
  expensesLinked: number;
  incomesLinked: number;
}

export async function backfillDcAndFactory(
  prisma: PrismaClient
): Promise<BackfillSummary> {
  const defaultDc = await prisma.distributionCenter.upsert({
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

  const defaultFactory = await prisma.factory.upsert({
    where: { code: DEFAULT_FACTORY_CODE },
    update: { isDefault: true, isActive: true },
    create: {
      code: DEFAULT_FACTORY_CODE,
      name: DEFAULT_FACTORY_NAME,
      isActive: true,
      isDefault: true,
    },
  });

  const products = await prisma.product.findMany({
    select: { id: true, stockQty: true, lowStockThreshold: true },
  });

  let dcStocksCreated = 0;
  for (const prod of products) {
    const existing = await prisma.dcProductStock.findUnique({
      where: { dcId_productId: { dcId: defaultDc.id, productId: prod.id } },
      select: { id: true },
    });
    if (!existing) {
      await prisma.dcProductStock.create({
        data: {
          dcId: defaultDc.id,
          productId: prod.id,
          stockQty: prod.stockQty,
          lowStockThreshold: prod.lowStockThreshold,
        },
      });
      dcStocksCreated += 1;
    }
  }

  const [pa, orders, pos, poFac, staff, movements, expenses, incomes] =
    await Promise.all([
      prisma.paymentAccount.updateMany({
        where: { dcId: null },
        data: { dcId: defaultDc.id },
      }),
      prisma.order.updateMany({
        where: { dcId: null },
        data: { dcId: defaultDc.id },
      }),
      prisma.purchaseOrder.updateMany({
        where: { dcId: null },
        data: { dcId: defaultDc.id },
      }),
      prisma.purchaseOrder.updateMany({
        where: { factoryId: null },
        data: { factoryId: defaultFactory.id },
      }),
      prisma.user.updateMany({
        where: { dcId: null, role: { in: ["ADMIN", "PACKER"] } },
        data: { dcId: defaultDc.id },
      }),
      prisma.stockMovement.updateMany({
        where: { dcId: null },
        data: { dcId: defaultDc.id },
      }),
      prisma.operatingExpense.updateMany({
        where: { dcId: null },
        data: { dcId: defaultDc.id },
      }),
      prisma.operatingIncome.updateMany({
        where: { dcId: null },
        data: { dcId: defaultDc.id },
      }),
    ]);

  void movements;
  void poFac;

  return {
    defaultDcId: defaultDc.id,
    defaultFactoryId: defaultFactory.id,
    dcStocksCreated,
    paymentAccountsLinked: pa.count,
    ordersLinked: orders.count,
    purchaseOrdersLinked: pos.count,
    staffLinked: staff.count,
    expensesLinked: expenses.count,
    incomesLinked: incomes.count,
  };
}

const isDirectRun =
  typeof process !== "undefined" &&
  process.argv[1]?.replace(/\\/g, "/").endsWith("scripts/backfill-dc-factory.ts");

if (isDirectRun) {
  const prisma = new PrismaClient();
  backfillDcAndFactory(prisma)
    .then((summary) => {
      console.log("Backfill DC & Factory complete:", summary);
    })
    .catch((err) => {
      console.error(err);
      process.exit(1);
    })
    .finally(() => prisma.$disconnect());
}
