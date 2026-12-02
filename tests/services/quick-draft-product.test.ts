import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockDb } = vi.hoisted(() => ({
  mockDb: {
    category: { findUnique: vi.fn() },
    product: { findMany: vi.fn(), findFirst: vi.fn(), create: vi.fn() },
  },
}));

vi.mock("@/lib/db", () => ({ db: mockDb }));

import {
  createQuickDraftProduct,
  DuplicateDraftProductError,
} from "@/services/quick-draft-product.service";

describe("quick-draft-product service", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("creates an inactive Draft product in Product Master with auto SKU and wholesale price", async () => {
    mockDb.category.findUnique.mockResolvedValue({
      id: "cat-beef",
      slug: "beef",
      name: "เนื้อวัว",
      sortOrder: 2,
    });
    mockDb.product.findMany.mockResolvedValue([]);
    mockDb.product.findFirst.mockResolvedValue(null);
    mockDb.product.create.mockImplementation(async ({ data }) => ({
      id: "prod-draft-1",
      sku: data.sku,
      name: data.name,
      stockQty: data.stockQty,
      packSize: data.packSize,
      costBaht: data.costBaht,
      wholesalePriceBaht: data.wholesalePriceBaht,
      isActive: data.isActive,
      tag: data.tag,
      category: { id: "cat-beef", name: "เนื้อวัว", sortOrder: 2 },
    }));

    const created = await createQuickDraftProduct({
      name: "ริบอายสูตรใหม่",
      categoryId: "cat-beef",
      wholesalePriceBaht: 145,
      packSize: 1,
    });

    expect(created.id).toBe("prod-draft-1");
    expect(created.sku).toMatch(/^SB-BF-[0-9A-F]{6}$/);
    expect(created.wholesalePriceBaht).toBe(145);
    expect(created.categoryName).toBe("เนื้อวัว");
    expect(mockDb.product.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          isActive: false,
          isBundle: false,
          tag: "DRAFT",
          priceBaht: 0,
          wholesalePriceBaht: 145,
        }),
      })
    );
  });

  it("throws DuplicateDraftProductError with existing product when name matches", async () => {
    mockDb.category.findUnique.mockResolvedValue({
      id: "cat-beef",
      slug: "beef",
      name: "เนื้อวัว",
      sortOrder: 2,
    });
    mockDb.product.findMany.mockResolvedValue([
      {
        id: "prod-existing",
        sku: "SB-BF-999999",
        name: "ริบอาย สูตรใหม่",
        stockQty: 12,
        packSize: 1,
        costBaht: 100,
        wholesalePriceBaht: 140,
        category: { id: "cat-beef", name: "เนื้อวัว", sortOrder: 2 },
      },
    ]);

    await expect(
      createQuickDraftProduct({
        name: "  ริบอาย   สูตรใหม่ ",
        categoryId: "cat-beef",
        wholesalePriceBaht: 150,
        packSize: 1,
      })
    ).rejects.toSatisfy((err: unknown) => {
      return (
        err instanceof DuplicateDraftProductError &&
        err.existingProduct.id === "prod-existing" &&
        err.existingProduct.sku === "SB-BF-999999"
      );
    });
    expect(mockDb.product.create).not.toHaveBeenCalled();
  });

  it("throws clear error when category does not exist", async () => {
    mockDb.category.findUnique.mockResolvedValue(null);

    await expect(
      createQuickDraftProduct({
        name: "สินค้าใหม่",
        categoryId: "cat-missing",
        wholesalePriceBaht: 0,
        packSize: 1,
      })
    ).rejects.toThrow(/ไม่พบหมวดหมู่/);
  });
});
