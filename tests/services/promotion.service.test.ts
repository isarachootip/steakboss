import { beforeEach, describe, expect, it, vi } from "vitest";
import { sendLinePromotionMessage } from "@/services/line-promotion.service";
import { reconcileProductPromoPrices } from "@/services/promotion-lifecycle.service";
import type { LinePromotionMessage } from "@/domain/line-promotion-types";

describe("promotion-lifecycle.service (reconcileProductPromoPrices)", () => {
  const now = new Date("2026-12-18T12:00:00.000Z");

  it("picks highest-priority ACTIVE/SCHEDULED campaign price and clears products without active campaigns", async () => {
    const productUpdates: Array<{ id: string; data: Record<string, unknown> }> = [];
    const mockTx = {
      promotionItem: {
        findMany: vi.fn().mockResolvedValue([
          {
            productId: "prod-expired",
            promoPriceBaht: 35,
            promotion: {
              isActive: true,
              archivedAt: null,
              startDate: new Date("2026-11-01T00:00:00Z"),
              endDate: new Date("2026-11-30T23:59:59Z"),
              sortOrder: 0,
              updatedAt: now,
            },
          },
          {
            productId: "prod-active",
            promoPriceBaht: 49,
            promotion: {
              isActive: true,
              archivedAt: null,
              startDate: new Date("2026-12-01T00:00:00Z"),
              endDate: new Date("2026-12-31T23:59:59Z"),
              sortOrder: 1,
              updatedAt: now,
            },
          },
          {
            productId: "prod-active",
            promoPriceBaht: 59,
            promotion: {
              isActive: true,
              archivedAt: null,
              startDate: null,
              endDate: null,
              sortOrder: 2,
              updatedAt: now,
            },
          },
        ]),
      },
      product: {
        update: vi.fn().mockImplementation(async (args: { where: { id: string }; data: Record<string, unknown> }) => {
          productUpdates.push({ id: args.where.id, data: args.data });
          return args;
        }),
      },
    };

    await reconcileProductPromoPrices(
      mockTx as unknown as Parameters<typeof reconcileProductPromoPrices>[0],
      ["prod-active", "prod-expired", "prod-none"],
      now
    );

    expect(productUpdates).toEqual([
      {
        id: "prod-active",
        data: {
          promotionPriceBaht: 49,
          promotionStart: new Date("2026-12-01T00:00:00Z"),
          promotionEnd: new Date("2026-12-31T23:59:59Z"),
        },
      },
      {
        id: "prod-expired",
        data: { promotionPriceBaht: null, promotionStart: null, promotionEnd: null },
      },
      {
        id: "prod-none",
        data: { promotionPriceBaht: null, promotionStart: null, promotionEnd: null },
      },
    ]);
  });
});

describe("line-promotion.service (sendLinePromotionMessage)", () => {
  const sampleMessage: LinePromotionMessage = {
    type: "template",
    altText: "โปรพิเศษ",
    template: {
      type: "image_carousel",
      columns: [
        {
          imageUrl: "https://steakboss.odmfood.online/uploads/p1.jpg",
          action: { type: "uri", label: "ดูโปร", uri: "https://steakboss.odmfood.online/promotions/1" },
        },
      ],
    },
  };

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("sends push message to a specific LINE userId", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response("{}", { status: 200 }));
    const res = await sendLinePromotionMessage({
      mode: "push",
      testLineUserId: "U1234567890",
      message: sampleMessage,
      token: "test-token",
      fetchFn: fetchMock as unknown as typeof fetch,
    });

    expect(res.ok).toBe(true);
    expect(fetchMock).toHaveBeenCalledWith(
      "https://api.line.me/v2/bot/message/push",
      expect.objectContaining({ method: "POST" })
    );
  });

  it("sends broadcast message to all LINE OA followers", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response("{}", { status: 200 }));
    const res = await sendLinePromotionMessage({
      mode: "broadcast",
      message: sampleMessage,
      token: "test-token",
      fetchFn: fetchMock as unknown as typeof fetch,
    });

    expect(res.ok).toBe(true);
    expect(fetchMock).toHaveBeenCalledWith(
      "https://api.line.me/v2/bot/message/broadcast",
      expect.objectContaining({ method: "POST" })
    );
  });

  it("returns error when token is missing or LINE API returns non-200", async () => {
    const missing = await sendLinePromotionMessage({
      mode: "broadcast",
      message: sampleMessage,
      token: "",
    });
    expect(missing.ok).toBe(false);

    const fetchFail = vi.fn().mockResolvedValue(new Response("Bad token", { status: 401 }));
    const failed = await sendLinePromotionMessage({
      mode: "broadcast",
      message: sampleMessage,
      token: "bad-token",
      fetchFn: fetchFail as unknown as typeof fetch,
    });
    expect(failed.ok).toBe(false);
    expect(failed.error).toContain("401");
  });
});
