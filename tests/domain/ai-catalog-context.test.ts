import { describe, expect, it, vi } from "vitest";
import { SEED_CATEGORIES, SEED_PRODUCTS } from "../../prisma/seed-catalog";
import { buildCatalogChatReply } from "@/domain/chatbot-catalog-reply";
import { executeJessyLiveToolCall } from "@/hooks/jessy-live-tools";
import { createInitialLiveOrderState } from "@/domain/jessy-live-config";
import {
  buildSttCatalogHints,
  formatCatalogForAiPrompt,
  normalizeAiCatalogQuery,
  pickPopularCatalogSamples,
  searchAiCatalog,
  type AiCatalogProduct,
} from "@/domain/ai-catalog-context";

const catNameBySlug = new Map(SEED_CATEGORIES.map((c) => [c.slug, c.name]));

const FULL_ACTIVE_CATALOG: AiCatalogProduct[] = SEED_PRODUCTS.filter((p) => p.isActive)
  .sort((a, b) => a.sortOrder - b.sortOrder)
  .map((p) => ({
    id: `prod-${p.slug}`,
    name: p.name,
    categoryName: catNameBySlug.get(p.catSlug) ?? p.catSlug,
    categorySlug: p.catSlug,
    weightGrams: p.weightGrams,
    priceBaht: p.priceBaht,
    wholesalePriceBaht: p.wholesalePriceBaht,
    bulkPriceBaht: p.bulkPriceBaht,
    bulkMinQty: p.bulkMinQty,
    availableStock: p.stockQty,
    tag: p.tag,
    isBundle: p.isBundle,
  }));

describe("AI catalog context domain helpers", () => {
  it("normalizes Thai misspellings, English terms, and ASR mishearings", () => {
    expect(normalizeAiCatalogQuery("พ๊อคช๊อป")).toContain("พอร์คชอป");
    expect(normalizeAiCatalogQuery("สเต็ก พร้อม ช่อง")).toContain("พอร์คชอป");
    expect(normalizeAiCatalogQuery("pork chop")).toContain("พอร์คชอป");
    expect(normalizeAiCatalogQuery("ริปอาย")).toContain("ริบอาย");
    expect(normalizeAiCatalogQuery("t-bone")).toContain("ทีโบน");
    expect(normalizeAiCatalogQuery("แซลม่อน")).toContain("แซลมอน");
  });

  it("formats all 87 active products grouped by category without dropping pork or pork chops", () => {
    expect(FULL_ACTIVE_CATALOG.length).toBeGreaterThan(60);

    const formatted = formatCatalogForAiPrompt(FULL_ACTIVE_CATALOG);
    const porkItems = FULL_ACTIVE_CATALOG.filter((p) => p.categorySlug === "pork");
    const porkChopItems = FULL_ACTIVE_CATALOG.filter((p) => p.name.includes("พอร์คชอป"));

    expect(porkItems.length).toBe(23);
    expect(porkChopItems.length).toBe(8);

    for (const item of porkItems) {
      expect(formatted).toContain(item.id);
      expect(formatted).toContain(item.name);
    }
    expect(formatted).toContain("[หมู]");
    expect(formatted).toContain("[เซ็ตคุ้ม]");
    expect(formatted).toContain("เซ็ตรวมฮิต 4 ซอง");
  });

  it("marks zero-stock items as preorder and omits marker when in stock", () => {
    const formatted = formatCatalogForAiPrompt([
      {
        id: "p-pre",
        name: "สเต๊กหมูพอร์คชอป PREMIUM แถม เกรวี่",
        categoryName: "หมู",
        weightGrams: 320,
        priceBaht: 143.75,
        wholesalePriceBaht: 115,
        bulkPriceBaht: 105,
        bulkMinQty: 10,
        availableStock: 0,
      },
      {
        id: "p-ready",
        name: "สเต๊กไก่จัมโบ้ แถม เกรวี่",
        categoryName: "ไก่",
        weightGrams: 240,
        priceBaht: 77.5,
        wholesalePriceBaht: 62,
        availableStock: 12,
      },
    ]);

    expect(formatted).toContain("[พรีออเดอร์]");
    expect(formatted).toContain("โปร10ชิ้น฿105");
    expect(formatted).toContain("ปลีก฿144/ส่ง฿115");
    expect(formatted).toContain("ปลีก฿78/ส่ง฿62");
    expect(formatted).not.toContain("143.75");
    expect(formatted).not.toContain("77.5");
    const readyLine = formatted.split("\n").find((l) => l.includes("p-ready")) ?? "";
    expect(readyLine).not.toContain("[พรีออเดอร์]");

    const hits = searchAiCatalog(
      [
        {
          id: "p-pre",
          name: "สเต๊กหมูพอร์คชอป PREMIUM แถม เกรวี่",
          categoryName: "หมู",
          weightGrams: 320,
          priceBaht: 143.75,
          wholesalePriceBaht: 115.4,
          bulkPriceBaht: 105.6,
          bulkMinQty: 10,
          activePromoPriceBaht: 99.4,
          availableStock: 0,
        },
      ],
      "พอร์คชอป"
    );
    expect(hits[0]?.priceBaht).toBe(144);
    expect(hits[0]?.wholesalePriceBaht).toBe(115);
    expect(hits[0]?.bulkPriceBaht).toBe(106);
    expect(hits[0]?.activePromoPriceBaht).toBe(99);
  });

  it("finds pork chops via standard Thai, misspelled Thai, English, and ASR mishearing", () => {
    for (const query of ["พอร์คชอป", "พ๊อคช๊อป", "pork chop", "สเต็ก พร้อม ช่อง"]) {
      const hits = searchAiCatalog(FULL_ACTIVE_CATALOG, query);
      expect(hits.length).toBeGreaterThanOrEqual(8);
      expect(hits.some((h) => h.name.includes("พอร์คชอป PREMIUM"))).toBe(true);
    }
  });

  it("finds Thai compound steak queries without spaces and normalizes typo หมุ to หมู", () => {
    const porkHits = searchAiCatalog(FULL_ACTIVE_CATALOG, "สเต๊กหมู", undefined, 30);
    expect(porkHits.length).toBeGreaterThanOrEqual(20);
    expect(porkHits.some((h) => h.name.includes("หมูนุ่ม BIG"))).toBe(true);
    expect(porkHits.some((h) => h.name.includes("สเต๊กหมู K"))).toBe(true);

    const typoHits = searchAiCatalog(
      [
        {
          id: "p-typo",
          name: "สเต๊กหมุK แถม เกรวี่",
          categoryName: "หมู",
          priceBaht: 68,
          wholesalePriceBaht: 54,
        },
      ],
      "สเต๊กหมู"
    );
    expect(typoHits).toHaveLength(1);
    expect(typoHits[0]?.productId).toBe("p-typo");

    const chickenHits = searchAiCatalog(FULL_ACTIVE_CATALOG, "สเต๊กไก่", undefined, 20);
    expect(chickenHits.length).toBeGreaterThanOrEqual(10);
    expect(chickenHits.some((h) => h.categoryName.includes("ไก่"))).toBe(true);

    const beefHits = searchAiCatalog(FULL_ACTIVE_CATALOG, "สเต๊กเนื้อ", undefined, 20);
    expect(beefHits.length).toBeGreaterThanOrEqual(10);
    expect(beefHits.some((h) => h.categoryName.includes("เนื้อวัว"))).toBe(true);

    const fishHits = searchAiCatalog(FULL_ACTIVE_CATALOG, "สเต๊กปลา", undefined, 20);
    expect(fishHits.length).toBeGreaterThanOrEqual(10);
    expect(fishHits.some((h) => h.categoryName.includes("ปลา"))).toBe(true);
  });

  it("picks bestseller steaks and bundles for popular samples instead of sauces", () => {
    const samples = pickPopularCatalogSamples(FULL_ACTIVE_CATALOG, 4);
    expect(samples).toHaveLength(4);
    expect(samples.every((s) => !s.name.startsWith("ซอส") && !s.name.startsWith("มันบด"))).toBe(true);
    expect(samples.some((s) => s.name.includes("พอร์คชอป") || (s.tag ?? "").includes("ขายดี"))).toBe(true);
  });

  it("builds balanced STT hints across all categories including pork chop and beef cuts", () => {
    const hints = buildSttCatalogHints(FULL_ACTIVE_CATALOG, 40);
    expect(hints.length).toBeLessThanOrEqual(40);
    expect(hints.some((h) => h.includes("พอร์คชอป"))).toBe(true);
    expect(hints.some((h) => h.includes("ริบอาย") || h.includes("ทีโบน"))).toBe(true);
    expect(hints.some((h) => h.includes("แซลมอน") || h.includes("ซาบะ"))).toBe(true);
    expect(hints.some((h) => h.includes("ไก่"))).toBe(true);
  });

  it("matches misspelled Thai pork chop in rule-based chat catalog reply", () => {
    const reply = buildCatalogChatReply(
      "มีพ๊อคช๊อปไหม",
      FULL_ACTIVE_CATALOG.map((p) => ({
        name: p.name,
        categorySlug: p.categorySlug ?? "pork",
        weightGrams: p.weightGrams ?? 0,
        priceBaht: p.priceBaht,
        wholesalePriceBaht: p.wholesalePriceBaht,
        bulkPriceBaht: p.bulkPriceBaht ?? null,
        tag: p.tag ?? "",
        isBundle: Boolean(p.isBundle),
      })),
      10
    );
    expect(reply).not.toBeNull();
    expect(reply).toContain("พอร์คชอป");
  });

  it("executes Live Voice search_catalog tool and returns matching pork chop items", async () => {
    const res = await executeJessyLiveToolCall({
      call: { id: "call-1", name: "search_catalog", args: { query: "พ๊อคช๊อป" } },
      sessionMeta: {
        token: "tok",
        model: "gemini-live",
        voiceName: "Aoede",
        apiVersion: "v1alpha",
        talkMode: "PTT",
        maxDurationSec: 300,
        silenceTimeoutSec: 60,
        channel: "WEB",
        customerName: null,
        customerPhone: null,
        savedAddress: null,
        wholesaleMinPacks: 10,
        bkkShipBaht: 60,
        upcShipBaht: 120,
        freeShipThreshold: 990,
        catalog: FULL_ACTIVE_CATALOG.map((p) => ({
          id: p.id,
          slug: p.id,
          name: p.name,
          categoryName: p.categoryName,
          priceBaht: p.priceBaht,
          wholesalePriceBaht: p.wholesalePriceBaht,
          bulkPriceBaht: p.bulkPriceBaht ?? null,
          bulkMinQty: p.bulkMinQty ?? 0,
          weightGrams: p.weightGrams ?? 0,
          availableStock: p.availableStock ?? 0,
          tag: p.tag ?? "",
          isBundle: Boolean(p.isBundle),
          platedImgUrl: "/images/pork.jpg",
        })),
        systemInstruction: "test",
      },
      currentState: createInitialLiveOrderState({
        customerName: null,
        customerPhone: null,
        savedAddress: null,
      }),
      onStateChange: vi.fn(),
      onOrderCreated: vi.fn(),
    });

    expect(res.ok).toBe(true);
    expect(Number(res.totalMatches)).toBeGreaterThanOrEqual(8);
  });
});
