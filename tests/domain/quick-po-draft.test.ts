import { describe, expect, it } from "vitest";
import {
  adjustCatalogDraftQty,
  buildQuickPoPayload,
  createCustomDraftRow,
  resolveEffectivePoCategory,
  switchCatalogDraftUnit,
  upsertCatalogDraftRow,
  type QuickOrderDraftRow,
} from "@/domain/quick-po-draft";
import { createQuickPoSchema } from "@/schemas/quick-po.schema";

const SAMPLE_PRODUCT = {
  id: "prod-kp",
  sku: "SB-PK-001",
  name: "พอร์คชอป KP",
  stockQty: 20,
  packSize: 5,
  wholesalePriceBaht: 52.5,
};

const UNPRICED_PRODUCT = {
  id: "prod-new",
  sku: "SB-BF-002",
  name: "ริบอายสูตรใหม่",
  stockQty: 5,
  packSize: 1,
  wholesalePriceBaht: 0,
};

describe("quick-po-draft pure helpers", () => {
  it("resolves effective category so typing search auto-selects ALL", () => {
    expect(resolveEffectivePoCategory("", "")).toBe("");
    expect(resolveEffectivePoCategory("", "   ")).toBe("");
    expect(resolveEffectivePoCategory("", "ริบอาย")).toBe("ALL");
    expect(resolveEffectivePoCategory("cat-pork", "")).toBe("cat-pork");
    expect(resolveEffectivePoCategory("cat-pork", "พอร์ค")).toBe("cat-pork");
    expect(resolveEffectivePoCategory("ALL", "")).toBe("ALL");
  });

  it("upserts catalog rows with wholesale reference price and increments on repeat add", () => {
    let rows: QuickOrderDraftRow[] = [];
    rows = upsertCatalogDraftRow(rows, SAMPLE_PRODUCT, "ชิ้น");
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      productId: "prod-kp",
      qtyText: "1",
      unitLabel: "ชิ้น",
      unitPriceText: "52.5",
      hasCatalogRefPrice: true,
    });

    rows = upsertCatalogDraftRow(rows, SAMPLE_PRODUCT, "แพ็ค");
    expect(rows).toHaveLength(1);
    expect(rows[0]?.qtyText).toBe("2");
    expect(rows[0]?.unitLabel).toBe("แพ็ค");

    rows = upsertCatalogDraftRow(rows, UNPRICED_PRODUCT, "ชิ้น");
    expect(rows).toHaveLength(2);
    expect(rows[1]).toMatchObject({
      productId: "prod-new",
      unitPriceText: "",
      hasCatalogRefPrice: false,
    });
  });

  it("adjusts catalog qty inline and removes row when decremented to zero", () => {
    let rows = upsertCatalogDraftRow([], SAMPLE_PRODUCT, "ชิ้น");
    rows = adjustCatalogDraftQty(rows, "prod-kp", 2);
    expect(rows[0]?.qtyText).toBe("3");

    rows = adjustCatalogDraftQty(rows, "prod-kp", -1);
    expect(rows[0]?.qtyText).toBe("2");

    rows = adjustCatalogDraftQty(rows, "prod-kp", -1);
    expect(rows[0]?.qtyText).toBe("1");

    rows = adjustCatalogDraftQty(rows, "prod-kp", -1);
    expect(rows).toHaveLength(0);

    // Unknown productId leaves list unchanged
    const seeded = upsertCatalogDraftRow([], UNPRICED_PRODUCT, "ชิ้น");
    expect(adjustCatalogDraftQty(seeded, "missing-id", -1)).toEqual(seeded);
  });

  it("switches catalog unit without losing edited price, qty, or note", () => {
    let rows = upsertCatalogDraftRow([], SAMPLE_PRODUCT, "ชิ้น");
    rows = [
      {
        ...rows[0]!,
        qtyText: "10",
        unitPriceText: "49.5",
        itemNote: "แพ็คแยกถุง",
      },
    ];
    const switched = switchCatalogDraftUnit(rows, "prod-kp", "แพ็ค");
    expect(switched[0]).toMatchObject({
      qtyText: "10",
      unitLabel: "แพ็ค",
      unitPriceText: "49.5",
      itemNote: "แพ็คแยกถุง",
    });
  });

  it("builds valid createQuickPoSchema payload for catalog and custom items", () => {
    const rows = [
      ...upsertCatalogDraftRow([], SAMPLE_PRODUCT, "แพ็ค"),
      createCustomDraftRow("เนื้อตัดพิเศษ", 3, "ชิ้น", 120),
    ];
    const payload = buildQuickPoPayload(
      {
        customerName: "ร้านสเต๊กทดสอบ",
        customerPhone: "0891112222",
        supplierName: "บริษัท SteakBoss",
        expectedDate: "2026-12-20",
        customerType: "INDIVIDUAL",
        taxCompanyName: "",
        taxId: "",
        taxAddress: "",
        note: "ส่งเช้า",
      },
      rows
    );
    const parsed = createQuickPoSchema.safeParse(payload);
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.items[0]?.unitCostBaht).toBe(52.5);
      expect(parsed.data.items[1]?.customName).toBe("เนื้อตัดพิเศษ");
      expect(parsed.data.items[1]?.unitCostBaht).toBe(120);
    }
  });
});
