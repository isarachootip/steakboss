import { describe, expect, it } from "vitest";
import {
  buildVoiceKmFromCookingGuides,
  DEFAULT_VOICE_KM_STARTERS,
  searchVoiceKm,
} from "@/domain/voice-km-search";
import type { CookingGuideDto } from "@/schemas/content.schema";
import type { LiveVoiceKmItem } from "@/schemas/voice-km.schema";

describe("voice-km-search domain logic", () => {
  it("converts published cooking guides into concise spoken LiveVoiceKmItems", () => {
    const guides: CookingGuideDto[] = [
      {
        id: "g-airfryer",
        slug: "air-fryer-steak",
        title: "ทอดสเต๊กด้วยหม้อทอดไร้น้ำมัน",
        equipmentLabel: "หม้อทอดไร้น้ำมัน",
        summary: "ไม่ต้อล้งละลายน้ำแข็ง ทอด 180 องศา ด้านละ 7 นาที",
        tempLabel: "180°C",
        durationLabel: "12-14 นาที",
        coverImgUrl: "/images/guide.jpg",
        videoUrl: "",
        steps: [],
        tips: ["พลิกกลับด้านครึ่งทาง"],
        sortOrder: 0,
        isPublished: true,
        updatedAt: "2026-12-01T00:00:00.000Z",
      },
      {
        id: "g-draft",
        slug: "draft-guide",
        title: "ร่างยังไม่เผยแพร่",
        equipmentLabel: "เตาถ่าน",
        summary: "draft",
        tempLabel: "",
        durationLabel: "",
        coverImgUrl: "",
        videoUrl: "",
        steps: [],
        tips: [],
        sortOrder: 1,
        isPublished: false,
        updatedAt: "2026-12-01T00:00:00.000Z",
      },
    ];

    const kmItems = buildVoiceKmFromCookingGuides(guides);
    expect(kmItems).toHaveLength(1);
    expect(kmItems[0]?.category).toBe("COOKING");
    expect(kmItems[0]?.source).toBe("GUIDE");
    expect(kmItems[0]?.spokenAnswer).toContain("180°C");
    expect(kmItems[0]?.spokenAnswer).toContain("12-14 นาที");
  });

  it("ranks matching Voice KM entries accurately by keywords, question, and category", () => {
    const entries: LiveVoiceKmItem[] = [
      ...DEFAULT_VOICE_KM_STARTERS.map((s, idx) => ({
        id: `starter-${idx}`,
        category: s.category,
        question: s.question,
        keywords: s.keywords,
        spokenAnswer: s.spokenAnswer,
        source: "KM" as const,
      })),
    ];

    const storageHits = searchVoiceKm(entries, "เก็บในช่องฟรีซได้กี่เดือน");
    expect(storageHits.length).toBeGreaterThan(0);
    expect(storageHits[0]?.category).toBe("STORAGE");

    const codHits = searchVoiceKm(entries, "เก็บเงินปลายทางได้ไหม");
    expect(codHits.length).toBeGreaterThan(0);
    expect(codHits[0]?.category).toBe("PAYMENT");

    const cookingFiltered = searchVoiceKm(entries, "หม้อทอด", "COOKING");
    expect(cookingFiltered.every((h) => h.category === "COOKING")).toBe(true);
  });
});
