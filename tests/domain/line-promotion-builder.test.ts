import { describe, expect, it } from "vitest";
import {
  buildLineFlexCarouselMessage,
  buildLineImageCarouselMessage,
  LINE_FLEX_CAROUSEL_MAX,
  LINE_IMAGE_CAROUSEL_MAX,
} from "@/domain/line-promotion-builder";
import type { LinePromotionCardInput } from "@/domain/line-promotion-types";

const samplePromo: LinePromotionCardInput = {
  id: "promo-1",
  title: "โปรสเต๊กสุดคุ้ม 49 บาท",
  subtitle: "เฉพาะสัปดาห์นี้",
  badgeText: "HOT DEAL",
  description: "ลดพิเศษจาก 79 บาท",
  imageUrl: "/uploads/promo-1.jpg",
  actionLabel: "กดดูโปรโมชันสุดคุ้มเลย",
  actionUrl: null,
  startDate: "2026-12-18T00:00:00.000Z",
  endDate: "2026-12-25T23:59:59.000Z",
};

describe("line-promotion-builder", () => {
  it("builds Image Carousel with truncated 12-char label and https URLs", () => {
    const res = buildLineImageCarouselMessage(
      [samplePromo],
      "https://steakboss.odmfood.online"
    );
    expect(res.ok).toBe(true);
    if (res.ok && res.message.type === "template") {
      const col = res.message.template.columns[0]!;
      expect(col.imageUrl).toBe("https://steakboss.odmfood.online/uploads/promo-1.jpg");
      expect(col.action.uri).toBe("https://steakboss.odmfood.online/promotions/promo-1");
      expect(Array.from(col.action.label).length).toBeLessThanOrEqual(12);
    }
  });

  it("builds Flex Carousel and appends promotionId for /products/... action URLs", () => {
    const res = buildLineFlexCarouselMessage(
      [{ ...samplePromo, actionUrl: "/products/kurobuta-pork" }],
      "https://steakboss.odmfood.online"
    );
    expect(res.ok).toBe(true);
    if (res.ok && res.message.type === "flex") {
      const bubble = res.message.contents.contents[0]!;
      expect(bubble.hero.action.uri).toBe(
        "https://steakboss.odmfood.online/products/kurobuta-pork?promotionId=promo-1"
      );
      expect(bubble.body.contents.length).toBeGreaterThanOrEqual(4);
    }
  });

  it("rejects http-only baseUrl and exceeding max carousel cards", () => {
    const httpRes = buildLineImageCarouselMessage([samplePromo], "http://localhost:3000");
    expect(httpRes.ok).toBe(false);

    const tooManyImg = Array.from({ length: LINE_IMAGE_CAROUSEL_MAX + 1 }, (_, i) => ({
      ...samplePromo,
      id: `p-${i}`,
    }));
    expect(buildLineImageCarouselMessage(tooManyImg, "https://steakboss.odmfood.online").ok).toBe(false);

    const tooManyFlex = Array.from({ length: LINE_FLEX_CAROUSEL_MAX + 1 }, (_, i) => ({
      ...samplePromo,
      id: `p-${i}`,
    }));
    expect(buildLineFlexCarouselMessage(tooManyFlex, "https://steakboss.odmfood.online").ok).toBe(false);
  });
});
