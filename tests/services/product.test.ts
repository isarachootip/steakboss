import { describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import {
  adjustProductStock,
  createProduct,
  deleteProduct,
  getProductBySlug,
  listAdminProducts,
  listCatalogProducts,
  updateProduct,
} from "@/services/product.service";
import { quoteCart } from "@/services/quote.service";
import { createProductSchema } from "@/schemas/product.schema";

describe("product_backend service", () => {
  it("computes bundle stock dynamically from child SKUs, exposes wholesale/bulk tiers, and respects cost visibility", async () => {
    const bundleRecord = await db.product.findUniqueOrThrow({
      where: { slug: "best-seller-set-4" },
      include: { bundleComponents: { include: { child: true } } },
    });
    const origChildStocks = new Map(
      bundleRecord.bundleComponents.map((c) => [c.childProductId, c.child.stockQty])
    );

    try {
      for (const c of bundleRecord.bundleComponents) {
        if (c.child.stockQty < 12) {
          await db.product.update({
            where: { id: c.childProductId },
            data: { stockQty: 12 },
          });
        }
      }

      const withoutCost = await listAdminProducts(false);
      expect(withoutCost.length).toBe(89);

      const setProd = withoutCost.find((p) => p.slug === "best-seller-set-4");
      expect(setProd).toBeDefined();
      expect(setProd?.isBundle).toBe(true);
      expect(setProd?.availableStock).toBeGreaterThan(0);
      // Child retail sum: 65 + 45 + 45 + 36.25 = 191.25; set retail: 179 -> savings 12.25
      expect(setProd?.bundleSavingsBaht).toBe(12.25);
      expect(setProd?.costBaht).toBeUndefined();

      const withCost = await listAdminProducts(true);
      const kp = withCost.find((p) => p.slug === "pork-chop-kp");
      expect(kp?.priceBaht).toBe(65);
      expect(kp?.wholesalePriceBaht).toBe(52);
      expect(kp?.bulkPriceBaht).toBe(50);
      expect(kp?.bulkMinQty).toBe(10);
      expect(kp?.costBaht).toBe(39);
    } finally {
      for (const [childId, origQty] of origChildStocks) {
        await db.product.update({
          where: { id: childId },
          data: { stockQty: origQty },
        });
      }
    }
  });

  it("supports ADJUST_IN (+) and ADJUST_OUT (-) stock adjustments while guarding sign mismatch and negative stock", async () => {
    const kp = await db.product.findUniqueOrThrow({ where: { slug: "pork-chop-kp" } });
    const before = kp.stockQty;

    await expect(
      adjustProductStock({
        productId: kp.id,
        deltaQty: -5,
        type: "ADJUST_IN",
        reason: "invalid sign for adjust in",
        actorId: "test-actor",
      })
    ).rejects.toThrow();

    try {
      await adjustProductStock({
        productId: kp.id,
        deltaQty: 5,
        type: "ADJUST_IN",
        reason: "test adjust in",
        actorId: "test-actor",
      });
      const afterUp = await db.product.findUniqueOrThrow({ where: { id: kp.id } });
      expect(afterUp.stockQty).toBe(before + 5);

      await adjustProductStock({
        productId: kp.id,
        deltaQty: -3,
        type: "ADJUST_OUT",
        reason: "test damage write-off",
        actorId: "test-actor",
      });
      const afterDown = await db.product.findUniqueOrThrow({ where: { id: kp.id } });
      expect(afterDown.stockQty).toBe(before + 2);
    } finally {
      await db.product.update({ where: { id: kp.id }, data: { stockQty: before } });
      await db.stockMovement.deleteMany({
        where: { productId: kp.id, actorId: "test-actor" },
      });
    }
  });

  it("creates, updates images, deletes unused products, and blocks deleting bundle child SKUs", async () => {
    const category = await db.category.findFirstOrThrow();
    const stamp = Date.now();
    const slug = `test-crud-steak-${stamp}`;

    const unsafe = createProductSchema.safeParse({
      slug,
      sku: `SKU-${stamp}`,
      name: "Unsafe Test",
      categoryId: category.id,
      weightGrams: 180,
      priceBaht: 65,
      platedImgUrl: "javascript:alert(1)",
      packImgUrl: "/images/products/kp-pack.jpg",
    });
    expect(unsafe.success).toBe(false);

    const parsed = createProductSchema.parse({
      slug,
      sku: `SKU-${stamp}`,
      name: "สเต็กทดสอบ CRUD",
      subtitle: "หมักสูตรพิเศษ",
      description: "รายละเอียดทดสอบ",
      categoryId: category.id,
      weightGrams: 200,
      priceBaht: 79,
      wholesalePriceBaht: 60,
      platedImgUrl: "/api/uploads/test-plated.jpg",
      packImgUrl: "/api/uploads/test-pack.jpg",
      wideImgUrl: "",
      isNew: true,
    });
    expect(parsed.wideImgUrl).toBeNull();

    const created = await createProduct(parsed);
    try {
      expect(created.platedImgUrl).toBe("/api/uploads/test-plated.jpg");
      expect(created.isNew).toBe(true);

      const updated = await updateProduct(created.id, {
        platedImgUrl: "/api/uploads/test-plated-v2.jpg",
        wideImgUrl: "/api/uploads/test-wide.jpg",
      });
      expect(updated.platedImgUrl).toBe("/api/uploads/test-plated-v2.jpg");
      expect(updated.wideImgUrl).toBe("/api/uploads/test-wide.jpg");

      // Turning isActive=false must hide the product from customer catalog, detail page, and checkout quote
      await updateProduct(created.id, { isActive: false });
      const activeCatalog = await listCatalogProducts();
      expect(activeCatalog.some((p) => p.id === created.id)).toBe(false);
      expect(await getProductBySlug(created.slug)).toBeNull();
      await expect(
        quoteCart({
          items: [{ productId: created.id, quantity: 1 }],
          deliveryMethod: "FACTORY_PICKUP",
          postalCode: "",
          paymentMethod: "PROMPTPAY",
          couponCode: "",
        })
      ).rejects.toThrow("ไม่พร้อมจำหน่าย");

      await deleteProduct(created.id);
      const gone = await db.product.findUnique({ where: { id: created.id } });
      expect(gone).toBeNull();

      // Bundle component SKU must not be deletable
      const kp = await db.product.findUniqueOrThrow({ where: { slug: "pork-chop-kp" } });
      await expect(deleteProduct(kp.id)).rejects.toThrow(/เซ็ต|สั่งซื้อ/);
    } finally {
      await db.product.deleteMany({ where: { slug } });
    }
  });
});
