import { db } from "@/lib/db";
import {
  buildStockMovementLedger,
  type EnrichedStockMovementRow,
  type StockDirectionFilter,
  type StockMovementSummary,
  type StockSourceFilter,
} from "@/domain/stock-movement";

export interface ProductStockMovementResponse {
  product: {
    id: string;
    sku: string;
    name: string;
    stockQty: number;
    lowStockThreshold: number;
    isBundle: boolean;
  };
  summary: StockMovementSummary;
  movements: EnrichedStockMovementRow[];
}

export async function getProductStockMovements(params: {
  productId: string;
  direction?: StockDirectionFilter;
  source?: StockSourceFilter;
  limit?: number;
}): Promise<ProductStockMovementResponse> {
  const product = await db.product.findUnique({
    where: { id: params.productId },
    select: {
      id: true,
      sku: true,
      name: true,
      stockQty: true,
      lowStockThreshold: true,
      isBundle: true,
    },
  });
  if (!product) {
    throw new Error("ไม่พบสินค้านี้");
  }

  const rawRows = await db.stockMovement.findMany({
    where: { productId: product.id },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: params.limit ?? 200,
  });

  const actorIds = Array.from(
    new Set(rawRows.map((r) => r.actorId).filter((v): v is string => Boolean(v)))
  );
  const poNos = Array.from(
    new Set(
      rawRows.map((r) => r.purchaseOrderNo).filter((v): v is string => Boolean(v))
    )
  );

  const [actors, pos] = await Promise.all([
    actorIds.length > 0
      ? db.user.findMany({
          where: { id: { in: actorIds } },
          select: { id: true, name: true },
        })
      : Promise.resolve([]),
    poNos.length > 0
      ? db.purchaseOrder.findMany({
          where: { poNo: { in: poNos } },
          select: { id: true, poNo: true },
        })
      : Promise.resolve([]),
  ]);

  const actorMap = new Map(actors.map((a) => [a.id, a.name]));
  const poMap = new Map(pos.map((p) => [p.poNo, p.id]));

  const ledger = buildStockMovementLedger(
    product.stockQty,
    rawRows.map((r) => ({
      id: r.id,
      deltaQty: r.deltaQty,
      type: r.type,
      reason: r.reason,
      orderNo: r.orderNo,
      purchaseOrderNo: r.purchaseOrderNo,
      goodsReceiptNo: r.goodsReceiptNo,
      actorName: r.actorId ? actorMap.get(r.actorId) ?? null : null,
      poId: r.purchaseOrderNo ? poMap.get(r.purchaseOrderNo) ?? null : null,
      createdAt: r.createdAt,
    }))
  );

  const direction = params.direction ?? "ALL";
  const source = params.source ?? "ALL";
  const filtered = ledger.rows.filter((row) => {
    if (direction !== "ALL" && row.direction !== direction) return false;
    if (source !== "ALL" && row.sourceCategory !== source) return false;
    return true;
  });

  return {
    product,
    summary: ledger.summary,
    movements: filtered,
  };
}
