import { describe, expect, it } from "vitest";
import { searchAiCatalog } from "@/domain/ai-catalog-context";
import { formatSlimCatalogForLivePrompt } from "@/domain/jessy-live-catalog-prompt";
import {
  applyVoiceMaskToCatalog,
  generateDefaultVoiceMask,
  splitVoiceCatalogByScope,
  type VoiceMaskOverlay,
} from "@/domain/voice-menu-mask";
import type { LiveCatalogItem } from "@/schemas/live-voice.schema";

const RAW_ITEMS: LiveCatalogItem[] = [
  {
    id: "p-pork",
    slug: "pork-chop-premium",
    name: "สเต๊กหมูพอร์คชอป PREMIUM แถม เกรวี่ 320g",
    categoryName: "หมู",
    priceBaht: 144,
    wholesalePriceBaht: 115,
    weightGrams: 320,
    platedImgUrl: "/images/pork.jpg",
  },
  {
    id: "p-hidden",
    slug: "internal-packaging",
    name: "กล่องโฟมเสริมแพ็ก",
    categoryName: "อื่นๆ",
    priceBaht: 35,
    wholesalePriceBaht: 35,
    weightGrams: 0,
    platedImgUrl: "/images/box.jpg",
  },
  {
    id: "p-ribeye",
    slug: "beef-ribeye",
    name: "สเต๊กเนื้อริบอายออสเตรเลีย 250g",
    categoryName: "เนื้อวัว",
    priceBaht: 260,
    wholesalePriceBaht: 220,
    weightGrams: 250,
    platedImgUrl: "/images/ribeye.jpg",
  },
];

describe("voice-menu-mask domain logic", () => {
  it("auto-generates clean spoken voiceName and Thai/English phonetic aliases", () => {
    const generated = generateDefaultVoiceMask({
      name: "สเต๊กหมูพอร์คชอป PREMIUM 320g",
      subtitle: "เนื้อนุ่ม แถมซอสเกรวี่",
      categoryName: "หมู",
    });

    expect(generated.voiceName).not.toContain("320g");
    expect(generated.voiceName).toContain("พอร์คชอป");
    expect(generated.aliases).toContain("พ๊อคช๊อป");
    expect(generated.aliases).toContain("พร้อมช่อง");
    expect(generated.voiceNote).toContain("เนื้อนุ่ม");
  });

  it("filters hidden items and applies custom voiceName, aliases, voiceNote, and voicePinned", () => {
    const masks = new Map<string, VoiceMaskOverlay>([
      [
        "p-pork",
        {
          voiceName: "พอร์คชอปพรีเมียม",
          aliases: ["หมูติดกระดูก", "พ๊อคช๊อปใหญ่"],
          voiceNote: "ชิ้นใหญ่นุ่ม แถมเกรวี่",
          isVisible: true,
          isPinned: true,
          sortOrder: 1,
        },
      ],
      [
        "p-hidden",
        {
          voiceName: "",
          aliases: [],
          voiceNote: "",
          isVisible: false,
          isPinned: false,
          sortOrder: 99,
        },
      ],
    ]);

    const masked = applyVoiceMaskToCatalog(RAW_ITEMS, masks);
    expect(masked.map((m) => m.id)).toEqual(["p-pork", "p-ribeye"]);
    expect(masked[0]?.voiceName).toBe("พอร์คชอปพรีเมียม");
    expect(masked[0]?.voiceAliases).toEqual(["หมูติดกระดูก", "พ๊อคช๊อปใหญ่"]);
    expect(masked[0]?.voicePinned).toBe(true);

    // searchAiCatalog must match custom admin aliases
    const hits = searchAiCatalog(masked, "หมูติดกระดูก");
    expect(hits[0]?.productId).toBe("p-pork");
    expect(hits[0]?.voiceName).toBe("พอร์คชอปพรีเมียม");
  });

  it("prioritizes voicePinned items in Slim Prompt and displays spoken voiceName", () => {
    const largeCatalog: LiveCatalogItem[] = Array.from({ length: 30 }, (_, idx) => ({
      id: `p-${idx}`,
      slug: `item-${idx}`,
      name: `สเต๊กเมนูยาวมาก SKU-${idx} 200g`,
      categoryName: idx % 2 === 0 ? "หมู" : "เนื้อวัว",
      priceBaht: 100 + idx,
      wholesalePriceBaht: 80 + idx,
      weightGrams: 200,
      platedImgUrl: "/images/s.jpg",
      ...(idx === 25
        ? {
            voiceName: "ริบอายตัวท็อป",
            voiceNote: "นุ่มละลาย",
            voicePinned: true,
          }
        : {}),
    }));

    const slim = formatSlimCatalogForLivePrompt(largeCatalog, { maxHighlights: 6 });
    expect(slim).toContain("p-25 | ริบอายตัวท็อป");
    expect(slim).toContain("นุ่มละลาย");
  });

  it("splits primary (promo/masked) and non-hidden fallback catalogs while strictly excluding hidden items", () => {
    const masks = new Map<string, VoiceMaskOverlay>([
      [
        "p-pork",
        {
          voiceName: "พอร์คชอปพรีเมียม",
          aliases: [],
          voiceNote: "",
          isVisible: true,
          isPinned: false,
          sortOrder: 1,
        },
      ],
      [
        "p-hidden",
        {
          voiceName: "กล่องโฟม",
          aliases: [],
          voiceNote: "",
          isVisible: false,
          isPinned: false,
          sortOrder: 99,
        },
      ],
    ]);

    const { primaryCatalog, fallbackCatalog } = splitVoiceCatalogByScope(RAW_ITEMS, masks);
    expect(primaryCatalog.map((i) => i.id)).toEqual(["p-pork"]);
    expect(fallbackCatalog.map((i) => i.id)).toEqual(["p-ribeye"]);
  });

  it("guides Jessy to call search_catalog with store categories when primary catalog is empty but fallback exists", () => {
    const prompt = formatSlimCatalogForLivePrompt([], {
      fallbackCatalog: [RAW_ITEMS[0]!, RAW_ITEMS[2]!],
    });
    expect(prompt).toContain("search_catalog");
    expect(prompt).toContain("หมู");
    expect(prompt).toContain("เนื้อวัว");
  });
});
