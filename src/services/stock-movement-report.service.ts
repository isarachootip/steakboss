import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import {
  buildStockMovementReportSummary,
  resolveStockReportDateWindow,
  type ProductStockMovementSummaryRow,
  type ProductStockSummaryInput,
  type StockMovementReportTotals,
  type StockReportRange,
} from "@/domain/stock-movement-report";

export interface StockMovementReportCategoryOption {
  id: string;
  name: string;
}

export interface StockMovementReportDto {
  range: StockReportRange;
  from: string | null;
  to: string | null;
  fromDateIso: string | null;
  toDateIso: string | null;
  dcId: string | null;
  categories: StockMovementReportCategoryOption[];
  totals: StockMovementReportTotals;
  rows: ProductStockMovementSummaryRow[];
}

export async function getStockMovementReport(params: {
  range: StockReportRange;
  from?: string;
  to?: string;
  dcId?: string;
  categoryId?: string;
  search?: string;
  onlyMoved?: boolean;
}): Promise<StockMovementReportDto> {
  const window = resolveStockReportDateWindow({
    range: params.range,
    from: params.from,
    to: params.to,
  });

  const productWhere: Prisma.ProductWhereInput = {
    isBundle: false,
    ...(params.categoryId ? { categoryId: params.categoryId } : {}),
    ...(params.search
      ? {
          OR: [
            { name: { contains: params.search, mode: "insensitive" } },
            { sku: { contains: params.search, mode: "insensitive" } },
          ],
        }
      : {}),
  };

  const [categories, products] = await Promise.all([
    db.category.findMany({
      select: { id: true, name: true },
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    }),
    db.product.findMany({
      where: productWhere,
      select: {
        id: true,
        sku: true,
        name: true,
        stockQty: true,
        lowStockThreshold: true,
        isActive: true,
        categoryId: true,
        category: { select: { name: true } },
      },
      orderBy: [{ category: { sortOrder: "asc" } }, { sortOrder: "asc" }, { sku: "asc" }],
    }),
  ]);

  const productIds = products.map((p) => p.id);
  const dcStockMap = new Map<string, { stockQty: number; lowStockThreshold: number }>();

  if (params.dcId && productIds.length > 0) {
    const dcRows = await db.dcProductStock.findMany({
      where: { dcId: params.dcId, productId: { in: productIds } },
      select: { productId: true, stockQty: true, lowStockThreshold: true },
    });
    for (const r of dcRows) {
      dcStockMap.set(r.productId, {
        stockQty: r.stockQty,
        lowStockThreshold: r.lowStockThreshold,
      });
    }
  }

  const productInputs: ProductStockSummaryInput[] = products.map((p) => {
    const dcStock = params.dcId ? dcStockMap.get(p.id) : undefined;
    return {
      id: p.id,
      sku: p.sku,
      name: p.name,
      categoryId: p.categoryId,
      categoryName: p.category.name,
      currentStock: params.dcId ? (dcStock?.stockQty ?? 0) : p.stockQty,
      lowStockThreshold: params.dcId
        ? (dcStock?.lowStockThreshold ?? p.lowStockThreshold)
        : p.lowStockThreshold,
      isActive: p.isActive,
    };
  });

  if (productIds.length === 0) {
    const empty = buildStockMovementReportSummary({
      products: [],
      inWindowMovements: [],
      afterWindowNetDeltaByProduct: new Map(),
      onlyMoved: params.onlyMoved,
    });
    return {
      range: window.range,
      from: window.from,
      to: window.to,
      fromDateIso: window.fromDate?.toISOString() ?? null,
      toDateIso: window.toDate?.toISOString() ?? null,
      dcId: params.dcId ?? null,
      categories,
      ...empty,
    };
  }

  const baseMovementWhere: Prisma.StockMovementWhereInput = {
    productId: { in: productIds },
    ...(params.dcId ? { dcId: params.dcId } : {}),
  };

  const createdAtFilter: Prisma.DateTimeFilter = {};
  if (window.fromDate) createdAtFilter.gte = window.fromDate;
  if (window.toDate) createdAtFilter.lte = window.toDate;

  const [inWindowMovements, afterGrouped] = await Promise.all([
    db.stockMovement.findMany({
      where: {
        ...baseMovementWhere,
        ...(Object.keys(createdAtFilter).length > 0 ? { createdAt: createdAtFilter } : {}),
      },
      select: {
        productId: true,
        deltaQty: true,
        type: true,
        purchaseOrderNo: true,
        goodsReceiptNo: true,
        orderNo: true,
      },
    }),
    window.toDate
      ? db.stockMovement.groupBy({
          by: ["productId"],
          where: {
            ...baseMovementWhere,
            createdAt: { gt: window.toDate },
          },
          _sum: { deltaQty: true },
        })
      : Promise.resolve([]),
  ]);

  const afterDeltaMap = new Map<string, number>();
  for (const row of afterGrouped) {
    afterDeltaMap.set(row.productId, row._sum.deltaQty ?? 0);
  }

  const summary = buildStockMovementReportSummary({
    products: productInputs,
    inWindowMovements,
    afterWindowNetDeltaByProduct: afterDeltaMap,
    onlyMoved: params.onlyMoved,
  });

  return {
    range: window.range,
    from: window.from,
    to: window.to,
    fromDateIso: window.fromDate?.toISOString() ?? null,
    toDateIso: window.toDate?.toISOString() ?? null,
    dcId: params.dcId ?? null,
    categories,
    ...summary,
  };
}
