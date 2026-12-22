import { afterEach, describe, expect, it, vi } from "vitest";
import { parseSupplierSlipWithGemini } from "@/services/adapters/gemini-receipt.adapter";

describe("parseSupplierSlipWithGemini", () => {
  const originalKey = process.env.GEMINI_API_KEY;

  afterEach(() => {
    if (originalKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = originalKey;
  });

  it("returns NO_API_KEY gracefully when GEMINI_API_KEY is missing", async () => {
    delete process.env.GEMINI_API_KEY;
    const result = await parseSupplierSlipWithGemini({
      imageBase64: "data:image/jpeg;base64,/9j/4AAQSkZJRg==",
    });
    expect(result.status).toBe("NO_API_KEY");
    expect(result.data).toBeNull();
  });

  it("parses Ocha receipt JSON and computes missing unitPriceBaht", async () => {
    process.env.GEMINI_API_KEY = "test-key";
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        candidates: [
          {
            content: {
              parts: [
                {
                  text: JSON.stringify({
                    isReceipt: true,
                    receiptNo: "T02003",
                    printedAt: "03-12-2569 10:53",
                    customerName: "คุณแหม่ม",
                    customerPhone: "09xxxx6292",
                    subtotalBaht: 306,
                    discountLabel: "ลด10% (10%)",
                    discountBaht: 30.6,
                    grandTotalBaht: 275.4,
                    totalQty: 5,
                    items: [
                      { name: "ส.หมูนุ่มP หมักพริกไทยดำ(ราคาส่ง)", qty: 2, lineTotalBaht: 62 },
                      { name: "พอร์คชอปKPบาร์บีคิว(ราคาส่ง)", qty: 2, lineTotalBaht: 124 },
                      { name: "ลังโฟม+ค่าส่งถึงบ้าน(ราคา)", qty: 1, lineTotalBaht: 120 },
                    ],
                  }),
                },
              ],
            },
          },
        ],
      }),
    });

    const result = await parseSupplierSlipWithGemini({
      imageBase64: "data:image/jpeg;base64,AAAA",
      poItemNames: ["พอร์คชอป KP บาร์บีคิว"],
      fetchFn: mockFetch as unknown as typeof fetch,
    });

    expect(result.status).toBe("OK");
    expect(result.data?.receiptNo).toBe("T02003");
    expect(result.data?.customerName).toBe("คุณแหม่ม");
    expect(result.data?.customerPhone).toBe("09xxxx6292");
    expect(result.data?.discountBaht).toBe(30.6);
    expect(result.data?.items[0]?.unitPriceBaht).toBe(31);
    expect(result.data?.items[1]?.unitPriceBaht).toBe(62);
    expect(result.data?.items[2]?.unitPriceBaht).toBe(120);
  });

  it("returns NOT_RECEIPT when Gemini flags image as non-receipt", async () => {
    process.env.GEMINI_API_KEY = "test-key";
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        candidates: [
          { content: { parts: [{ text: JSON.stringify({ isReceipt: false }) }] } },
        ],
      }),
    });

    const result = await parseSupplierSlipWithGemini({
      imageBase64: "data:image/png;base64,AAAA",
      fetchFn: mockFetch as unknown as typeof fetch,
    });

    expect(result.status).toBe("NOT_RECEIPT");
    expect(result.data).toBeNull();
  });
});
