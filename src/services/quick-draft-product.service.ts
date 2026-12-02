import crypto from "node:crypto";
import { db } from "@/lib/db";
import {
  buildQuickDraftProductIds,
  findDuplicateProductByName,
  resolveDraftProductImages,
} from "@/domain/quick-draft-product";
import type { CreateQuickDraftProductInput } from "@/schemas/product.schema";
import type { PoProductOption } from "@/components/admin/po-ui-helpers";

export class DuplicateDraftProductError extends Error {
  readonly existingProduct: PoProductOption;

  constructor(existingProduct: PoProductOption) {
    super(
      `มีสินค้าชื่อ "${existingProduct.name}" อยู่ในระบบแล้ว (${existingProduct.sku})`
    );
    this.name = "DuplicateDraftProductError";
    this.existingProduct = existingProduct;
  }
}

function mapProductToPoOption(row: {
  id: string;
  sku: string;
  name: string;
  stockQty: number;
  packSize: number;
  costBaht: number;
  wholesalePriceBaht: number;
  category: { id: string; name: string; sortOrder: number };
}): PoProductOption {
  return {
    id: row.id,
    sku: row.sku,
    name: row.name,
    stockQty: row.stockQty,
    packSize: row.packSize,
    costBaht: row.costBaht,
    wholesalePriceBaht: row.wholesalePriceBaht,
    categoryId: row.category.id,
    categoryName: row.category.name,
    categorySortOrder: row.category.sortOrder,
  };
}

export async function createQuickDraftProduct(
  input: CreateQuickDraftProductInput
): Promise<PoProductOption> {
  const category = await db.category.findUnique({
    where: { id: input.categoryId },
    select: { id: true, slug: true, name: true, sortOrder: true },
  });
  if (!category) {
    throw new Error("ไม่พบหมวดหมู่สินค้าที่เลือก");
  }

  const existingRows = await db.product.findMany({
    where: { isBundle: false },
    select: {
      id: true,
      sku: true,
      name: true,
      stockQty: true,
      packSize: true,
      costBaht: true,
      wholesalePriceBaht: true,
      category: { select: { id: true, name: true, sortOrder: true } },
    },
  });

  const duplicate = findDuplicateProductByName(existingRows, input.name);
  if (duplicate) {
    throw new DuplicateDraftProductError(mapProductToPoOption(duplicate));
  }

  let ids = buildQuickDraftProductIds(
    category.slug,
    crypto.randomBytes(3).toString("hex")
  );
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const clash = await db.product.findFirst({
      where: { OR: [{ sku: ids.sku }, { slug: ids.slug }] },
      select: { id: true },
    });
    if (!clash) break;
    ids = buildQuickDraftProductIds(
      category.slug,
      crypto.randomBytes(3).toString("hex")
    );
  }

  const imgs = resolveDraftProductImages(category.slug, input.name);
  const created = await db.product.create({
    data: {
      slug: ids.slug,
      sku: ids.sku,
      name: input.name,
      subtitle: "Draft จาก Quick PO (รอตั้งค่าราคาปลีกและรูปภาพ)",
      description: "",
      categoryId: category.id,
      weightGrams: 180,
      priceBaht: 0,
      wholesalePriceBaht: input.wholesalePriceBaht,
      bulkPriceBaht: null,
      bulkMinQty: 0,
      packSize: input.packSize,
      costBaht: 0,
      stockQty: 0,
      lowStockThreshold: 10,
      isBundle: false,
      isNew: false,
      isActive: false,
      tag: "DRAFT",
      platedImgUrl: imgs.platedImgUrl,
      packImgUrl: imgs.packImgUrl,
      wideImgUrl: imgs.wideImgUrl,
      sortOrder: 99,
    },
    select: {
      id: true,
      sku: true,
      name: true,
      stockQty: true,
      packSize: true,
      costBaht: true,
      wholesalePriceBaht: true,
      category: { select: { id: true, name: true, sortOrder: true } },
    },
  });

  return mapProductToPoOption(created);
}
