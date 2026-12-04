import { describe, expect, it } from "vitest";
import { buildLiveOrderResumePrompt } from "@/domain/jessy-live-recovery";
import type { LiveVoiceOrderState } from "@/domain/jessy-live-config";
import type { LiveCatalogItem } from "@/schemas/live-voice.schema";

const CATALOG: LiveCatalogItem[] = [
  {
    id: "p-tbone",
    slug: "beef-tbone",
    name: "สเต๊กเนื้อทีโบน",
    categoryName: "เนื้อวัว",
    priceBaht: 250,
    wholesalePriceBaht: 210,
    weightGrams: 300,
    platedImgUrl: "/images/tbone.jpg",
  },
];

describe("Jessy live session recovery resume prompt", () => {
  it("summarizes existing cart items and delivery details for seamless reconnect", () => {
    const state: LiveVoiceOrderState = {
      items: [{ productId: "p-tbone", quantity: 2 }],
      deliveryMethod: "COLD_CHAIN",
      customerName: "คุณต้น",
      customerPhone: "0812345678",
      addressText: "88/9 ถ.รามอินทรา",
      postalCode: "10230",
      couponCode: "",
      note: "",
    };

    const prompt = buildLiveOrderResumePrompt(state, CATALOG);
    expect(prompt).toContain("สเต๊กเนื้อทีโบน");
    expect(prompt).toContain("2 แพ็ค");
    expect(prompt).toContain("ส่งรถเย็น");
    expect(prompt).toContain("คุณต้น");
    expect(prompt).toContain("10230");
  });

  it("produces a clean reconnect instruction when cart is still empty", () => {
    const state: LiveVoiceOrderState = {
      items: [],
      deliveryMethod: null,
      customerName: "",
      customerPhone: "",
      addressText: "",
      postalCode: "",
      couponCode: "",
      note: "",
    };

    const prompt = buildLiveOrderResumePrompt(state, CATALOG);
    expect(prompt).toContain("เชื่อมต่อสายใหม่");
    expect(prompt).toContain("ยังไม่มีสินค้าในตะกร้า");
  });
});
