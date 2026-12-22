import { describe, expect, it } from "vitest";
import {
  filterActivePromotions,
  filterPublicPromotions,
  getPromotionStatus,
  partitionPromotionsByHistory,
  resolvePublicUrl,
} from "@/domain/promotion-rules";
import {
  applyBulkPromoPriceSchema,
  upsertPromotionSchema,
} from "@/schemas/promotion.schema";

describe("promotion-rules & promotion.schema", () => {
  const now = new Date("2026-12-18T12:00:00.000Z");

  it("classifies ACTIVE, SCHEDULED, EXPIRED, INACTIVE, ARCHIVED correctly", () => {
    expect(
      getPromotionStatus(
        { isActive: true, archivedAt: null, startDate: "2026-12-01T00:00:00Z", endDate: "2026-12-31T23:59:59Z" },
        now
      )
    ).toBe("ACTIVE");
    expect(
      getPromotionStatus(
        { isActive: true, archivedAt: null, startDate: "2026-12-20T00:00:00Z", endDate: null },
        now
      )
    ).toBe("SCHEDULED");
    expect(
      getPromotionStatus(
        { isActive: true, archivedAt: null, startDate: null, endDate: "2026-12-10T23:59:59Z" },
        now
      )
    ).toBe("EXPIRED");
    expect(
      getPromotionStatus(
        { isActive: false, archivedAt: null, startDate: null, endDate: null },
        now
      )
    ).toBe("INACTIVE");
    expect(
      getPromotionStatus(
        { isActive: true, archivedAt: "2026-12-15T00:00:00Z", startDate: null, endDate: null },
        now
      )
    ).toBe("ARCHIVED");
  });

  it("orders public promotions with ACTIVE before SCHEDULED and partitions history", () => {
    const promos = [
      { id: "sched", isActive: true, archivedAt: null, startDate: "2026-12-25T00:00:00Z", endDate: null, sortOrder: 0, updatedAt: "2026-12-10T00:00:00Z" },
      { id: "active", isActive: true, archivedAt: null, startDate: null, endDate: null, sortOrder: 2, updatedAt: "2026-12-11T00:00:00Z" },
      { id: "expired", isActive: true, archivedAt: null, startDate: null, endDate: "2026-12-01T00:00:00Z", sortOrder: 1, updatedAt: "2026-12-12T00:00:00Z" },
      { id: "archived", isActive: false, archivedAt: "2026-12-17T00:00:00Z", startDate: null, endDate: null, sortOrder: 0, updatedAt: "2026-12-17T00:00:00Z" },
    ];

    expect(filterActivePromotions(promos, now).map((p) => p.id)).toEqual(["active"]);
    expect(filterPublicPromotions(promos, now).map((p) => p.id)).toEqual(["active", "sched"]);

    const { current, history } = partitionPromotionsByHistory(promos, now);
    expect(current.map((p) => p.id)).toEqual(["active", "sched"]);
    expect(history.map((p) => p.id)).toEqual(["archived", "expired"]);
  });

  it("validates upsertPromotionSchema and deduplicates SKU items", () => {
    const ok = upsertPromotionSchema.safeParse({
      title: "โปรเปิดเตาสเต๊ก",
      imageUrl: "/uploads/promo.jpg",
      startDate: "2026-12-18",
      endDate: "2026-12-25",
      items: [
        { productId: "p1", promoPriceBaht: 49, sortOrder: 0 },
        { productId: "p1", promoPriceBaht: 39, sortOrder: 1 },
        { productId: "p2", promoPriceBaht: 59, sortOrder: 2 },
      ],
    });
    expect(ok.success).toBe(true);
    if (ok.success) {
      expect(ok.data.items).toHaveLength(2);
      expect(ok.data.actionLabel).toBe("คลิก");
    }

    const badDate = upsertPromotionSchema.safeParse({
      title: "โปรวันที่ผิด",
      imageUrl: "/uploads/promo.jpg",
      startDate: "2026-12-25",
      endDate: "2026-12-20",
    });
    expect(badDate.success).toBe(false);

    const clearBulk = applyBulkPromoPriceSchema.safeParse({
      productIds: ["p1", "p1"],
      promotionPriceBaht: null,
      promotionStart: "2026-12-18",
      promotionEnd: "2026-12-25",
    });
    expect(clearBulk.success).toBe(true);
    if (clearBulk.success) {
      expect(clearBulk.data.productIds).toEqual(["p1"]);
      expect(clearBulk.data.promotionPriceBaht).toBeNull();
      expect(clearBulk.data.promotionStart).toBeNull();
    }
  });

  it("rejects decimal promo prices and enforces whole-baht integers", () => {
    const decimalCampaign = upsertPromotionSchema.safeParse({
      title: "โปรทศนิยม",
      imageUrl: "/uploads/promo.jpg",
      items: [{ productId: "p1", promoPriceBaht: 49.5, sortOrder: 0 }],
    });
    expect(decimalCampaign.success).toBe(false);

    const decimalBulk = applyBulkPromoPriceSchema.safeParse({
      productIds: ["p1"],
      promotionPriceBaht: 49.25,
    });
    expect(decimalBulk.success).toBe(false);

    const intBulk = applyBulkPromoPriceSchema.safeParse({
      productIds: ["p1"],
      promotionPriceBaht: 49,
    });
    expect(intBulk.success).toBe(true);
    if (intBulk.success) {
      expect(intBulk.data.promotionPriceBaht).toBe(49);
    }
  });

  it("resolves public URLs cleanly", () => {
    expect(resolvePublicUrl("/promotions/1", "https://steakboss.odmfood.online/")).toBe(
      "https://steakboss.odmfood.online/promotions/1"
    );
    expect(resolvePublicUrl("https://cdn.example.com/a.jpg", "https://steakboss.odmfood.online")).toBe(
      "https://cdn.example.com/a.jpg"
    );
  });
});
