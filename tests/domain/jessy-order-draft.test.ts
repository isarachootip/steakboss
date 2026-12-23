import { describe, expect, it } from "vitest";
import {
  applyDecisionToDraft,
  applyItemOpsToDraft,
  createEmptyJessyDraft,
  extractDeterministicDecision,
  getMissingDraftFields,
  isExplicitOrderIntentText,
  parseJessyDraft,
  type CatalogMatchItem,
} from "@/domain/jessy-order-draft";

const SAMPLE_CATALOG: CatalogMatchItem[] = [
  { id: "p-pork", name: "พอร์คชอป KP", categoryName: "หมู" },
  { id: "p-chicken", name: "สเต๊กไก่สไปซี่", categoryName: "ไก่" },
  { id: "p-saba", name: "ปลาซาบะยาว KB", categoryName: "ปลา" },
  { id: "p-blackpepper", name: "สเต๊กหมูพริกไทยดำ", categoryName: "หมู" },
];

describe("Jessy order draft domain logic", () => {
  it("parses valid draft JSON and expires drafts older than 2 hours", () => {
    const now = new Date("2026-12-03T12:00:00.000Z");
    const fresh = createEmptyJessyDraft(new Date("2026-12-03T11:30:00.000Z"));
    fresh.items = [{ productId: "p-pork", quantity: 2 }];
    fresh.stage = "COLLECTING_INFO";

    const parsedFresh = parseJessyDraft(JSON.stringify(fresh), now);
    expect(parsedFresh?.items).toEqual([{ productId: "p-pork", quantity: 2 }]);

    const stale = createEmptyJessyDraft(new Date("2026-12-03T09:00:00.000Z"));
    stale.items = [{ productId: "p-pork", quantity: 1 }];
    expect(parseJessyDraft(JSON.stringify(stale), now)).toBeNull();
    expect(parseJessyDraft("not-json", now)).toBeNull();
  });

  it("merges ADD, SET, REMOVE item operations and ignores unknown product IDs", () => {
    const valid = new Set(SAMPLE_CATALOG.map((p) => p.id));
    const step1 = applyItemOpsToDraft(
      [],
      [
        { action: "ADD", productId: "p-pork", quantity: 2 },
        { action: "ADD", productId: "unknown-id", quantity: 5 },
      ],
      valid
    );
    expect(step1).toEqual([{ productId: "p-pork", quantity: 2 }]);

    const step2 = applyItemOpsToDraft(
      step1,
      [
        { action: "ADD", productId: "p-pork", quantity: 1 },
        { action: "SET", productId: "p-chicken", quantity: 4 },
      ],
      valid
    );
    expect(step2).toEqual([
      { productId: "p-pork", quantity: 3 },
      { productId: "p-chicken", quantity: 4 },
    ]);

    const step3 = applyItemOpsToDraft(
      step2,
      [{ action: "REMOVE", productId: "p-pork", quantity: 0 }],
      valid
    );
    expect(step3).toEqual([{ productId: "p-chicken", quantity: 4 }]);
  });

  it("computes missing fields accurately for COLD_CHAIN vs FACTORY_PICKUP", () => {
    const coldDraft = createEmptyJessyDraft();
    coldDraft.items = [{ productId: "p-pork", quantity: 2 }];
    coldDraft.deliveryMethod = "COLD_CHAIN";
    coldDraft.customerName = "คุณสมชาย";
    coldDraft.customerPhone = "0812345678";
    expect(getMissingDraftFields(coldDraft)).toEqual(["ADDRESS", "POSTAL_CODE"]);

    coldDraft.addressText = "99/1 ถ.ลาดพร้าว กทม.";
    coldDraft.postalCode = "10230";
    expect(getMissingDraftFields(coldDraft)).toEqual([]);

    const pickupDraft = createEmptyJessyDraft();
    pickupDraft.items = [{ productId: "p-pork", quantity: 2 }];
    pickupDraft.deliveryMethod = "FACTORY_PICKUP";
    pickupDraft.customerName = "คุณสมหญิง";
    pickupDraft.customerPhone = "0891112222";
    expect(getMissingDraftFields(pickupDraft)).toEqual([]);
  });

  it("applies saved address automatically and transitions draft to AWAITING_CONFIRM", () => {
    const base = createEmptyJessyDraft();
    const updated = applyDecisionToDraft(
      base,
      {
        intent: "ORDER_UPDATE",
        itemOps: [{ action: "ADD", productId: "p-pork", quantity: 3 }],
        useSavedAddress: true,
      },
      {
        validProductIds: new Set(SAMPLE_CATALOG.map((p) => p.id)),
        savedAddress: {
          recipientName: "คุณวิชัย",
          phone: "0898765432",
          addressLine: "123 รามอินทรา กทม.",
          postalCode: "10230",
        },
      }
    );

    expect(updated.deliveryMethod).toBe("COLD_CHAIN");
    expect(updated.customerName).toBe("คุณวิชัย");
    expect(updated.customerPhone).toBe("0898765432");
    expect(updated.postalCode).toBe("10230");
    expect(updated.stage).toBe("AWAITING_CONFIRM");
  });

  it("detects explicit Thai ordering phrases without hijacking info questions", () => {
    expect(isExplicitOrderIntentText("ขอสั่งซื้อ steak")).toBe(true);
    expect(isExplicitOrderIntentText("สั่งซื้อพอร์คชอป 2 ซอง")).toBe(true);
    expect(isExplicitOrderIntentText("ขอสั่งพอร์คชอป 2 ซอง")).toBe(true);
    expect(isExplicitOrderIntentText("เอาสเต๊กไก่สไปซี่สามแพ็ค")).toBe(true);

    expect(isExplicitOrderIntentText("ดูเมนู")).toBe(false);
    expect(isExplicitOrderIntentText("สั่งซื้อ")).toBe(false);
    expect(isExplicitOrderIntentText("สั่งสินค้า")).toBe(false);
    expect(isExplicitOrderIntentText("แนะนำ")).toBe(false);
    expect(isExplicitOrderIntentText("เมนูแนะนำ")).toBe(false);
    expect(isExplicitOrderIntentText("ค่าส่งรหัส 10110 เท่าไหร่")).toBe(false);
    expect(isExplicitOrderIntentText("ติดตามสถานะ")).toBe(false);
    expect(isExplicitOrderIntentText("โปรโมชั่น")).toBe(false);
  });

  it("extracts items, spoken Thai quantities, phone, postcode, confirm & cancel deterministically", () => {
    const orderDecision = extractDeterministicDecision({
      text: "ขอสั่งพอร์คชอป สอง ซอง กับสเต๊กไก่สไปซี่ 3 แพ็ค รับเองครับ เบอร์ 081-234-5678",
      draft: null,
      catalog: SAMPLE_CATALOG,
    });
    expect(orderDecision?.intent).toBe("ORDER_UPDATE");
    expect(orderDecision?.itemOps).toEqual(
      expect.arrayContaining([
        { action: "ADD", productId: "p-pork", quantity: 2 },
        { action: "ADD", productId: "p-chicken", quantity: 3 },
      ])
    );
    expect(orderDecision?.deliveryMethod).toBe("FACTORY_PICKUP");
    expect(orderDecision?.customerPhone).toBe("0812345678");

    const readyDraft = createEmptyJessyDraft();
    readyDraft.stage = "AWAITING_CONFIRM";
    readyDraft.items = [{ productId: "p-pork", quantity: 2 }];
    readyDraft.deliveryMethod = "FACTORY_PICKUP";
    readyDraft.customerName = "คุณเอ";
    readyDraft.customerPhone = "0812345678";

    expect(
      extractDeterministicDecision({
        text: "ยืนยันสั่งซื้อเลยค่ะ",
        draft: readyDraft,
        catalog: SAMPLE_CATALOG,
      })?.intent
    ).toBe("CONFIRM_ORDER");

    expect(
      extractDeterministicDecision({
        text: "ยกเลิกออเดอร์ก่อน",
        draft: readyDraft,
        catalog: SAMPLE_CATALOG,
      })?.intent
    ).toBe("CANCEL_DRAFT");
  });
});
