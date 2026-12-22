import type { CookingGuideDto } from "@/schemas/content.schema";
import type {
  LiveVoiceKmItem,
  UpsertVoiceKmEntryInput,
  VoiceKmCategory,
} from "@/schemas/voice-km.schema";

export const DEFAULT_VOICE_KM_STARTERS: readonly UpsertVoiceKmEntryInput[] = [
  {
    category: "STORAGE",
    question: "เก็บในช่องฟรีซได้นานแค่ไหน?",
    keywords: ["เก็บ", "ช่องฟรีซ", "ช่องแช่แข็ง", "อยู่ได้กี่วัน", "กี่เดือน", "หมดอายุ"],
    spokenAnswer:
      "สเต๊กแช่แข็งซีลสุญญากาศเก็บในช่องฟรีซอุณหภูมิ -18 องศา ได้นาน 6 เดือนถึง 1 ปีค่ะ แนะนำดูวันหมดอายุหน้าซองได้เลยค่ะ",
    isActive: true,
    sortOrder: 10,
  },
  {
    category: "COOKING",
    question: "ต้องละลายน้ำแข็งก่อนทอดไหม และทอดหม้อทอดไร้น้ำมันกี่นาที?",
    keywords: ["ละลาย", "หม้อทอด", "ไร้น้ำมัน", "air fryer", "กี่นาที", "กี่องศา", "วิธีทอด", "วิธีปรุง"],
    spokenAnswer:
      "แนะนำละลายในตู้เย็นช่องธรรมดาก่อน หรือแช่น้ำทั้งซอง 10–15 นาที แล้วทอดหม้อทอดไร้น้ำมัน 180 องศา ประมาณ 10–14 นาที พลิกกลับด้านครึ่งทางค่ะ",
    isActive: true,
    sortOrder: 20,
  },
  {
    category: "DELIVERY",
    question: "ส่งต่างจังหวัดน้ำแข็งจะละลายไหม ใช้เวลากี่วัน?",
    keywords: ["ต่างจังหวัด", "รถเย็น", "ละลาย", "ส่งกี่วัน", "จัดส่ง", "ส่งวันไหน"],
    spokenAnswer:
      "จัดส่งด้วยรถควบคุมอุณหภูมิแช่แข็ง -18 องศาทั่วประเทศ ไม่ละลายแน่นอนค่ะ ใช้เวลาจัดส่งไม่เกิน 3 วันทำการค่ะ",
    isActive: true,
    sortOrder: 30,
  },
  {
    category: "DELIVERY",
    question: "รับเองหน้าร้านได้ที่ไหน และเสียค่าส่งไหม?",
    keywords: ["รับเอง", "หน้าร้าน", "รามอินทรา", "พิกัด", "แผนที่", "รับสินค้า"],
    spokenAnswer:
      "รับเองหน้าร้านฟรีที่ซอยรามอินทรา 57 แยก 8 ค่ะ สั่งและชำระเงินแล้วเตรียมสินค้าพร้อมรับภายในไม่เกิน 3 วันค่ะ",
    isActive: true,
    sortOrder: 40,
  },
  {
    category: "PAYMENT",
    question: "มีเก็บเงินปลายทางไหม ชำระเงินยังไง?",
    keywords: ["ปลายทาง", "cod", "เก็บเงินปลายทาง", "โอน", "พร้อมเพย์", "qr", "จ่ายเงิน"],
    spokenAnswer:
      "ร้านรับชำระผ่าน QR พร้อมเพย์เท่านั้นค่ะ ยังไม่มีบริการเก็บเงินปลายทาง หลังยืนยันออเดอร์กดสแกน QR บนหน้าจอได้เลยค่ะ",
    isActive: true,
    sortOrder: 50,
  },
  {
    category: "PROMO",
    question: "สั่งกี่แพ็คได้ราคาส่ง และคละรสได้ไหม?",
    keywords: ["ราคาส่ง", "คละ", "กี่แพ็ค", "ส่งฟรี", "โปรโมชัน", "ส่วนลด"],
    spokenAnswer:
      "คละเมนูครบ 10 แพ็คขึ้นไป ระบบคิดราคาส่งให้อัตโนมัติทันทีค่ะ และยอดสั่งซื้อครบเกณฑ์ส่งฟรีจัดส่งรถเย็นฟรีค่ะ",
    isActive: true,
    sortOrder: 60,
  },
  {
    category: "GENERAL",
    question: "สินค้าปรุงรสมาแล้วหรือยัง มีซอสแถมไหม?",
    keywords: ["หมัก", "ปรุงรส", "ซอส", "เกรวี่", "พร้อมทอด", "ฮาลาล"],
    spokenAnswer:
      "สเต๊กหมักปรุงรสพร้อมทอดมาจากโรงงานแล้วทุกชิ้นค่ะ บางรุ่นพรีเมียมมีซอสเกรวี่แถมในแพ็ค สามารถถามเช็กเมนูที่สนใจได้เลยค่ะ",
    isActive: true,
    sortOrder: 70,
  },
];

export function buildVoiceKmFromCookingGuides(
  guides: CookingGuideDto[]
): LiveVoiceKmItem[] {
  return guides
    .filter((g) => g.isPublished)
    .map((g) => {
      const meta = [g.equipmentLabel, g.tempLabel, g.durationLabel]
        .map((s) => s.trim())
        .filter(Boolean)
        .join(" · ");
      const tip = g.tips[0]?.trim() ? ` เคล็ดลับ: ${g.tips[0].trim()}` : "";
      const spokenAnswer = `${g.title}${meta ? ` (${meta})` : ""}: ${g.summary.trim()}${tip}`.slice(0, 360);
      const keywords = Array.from(
        new Set(
          [g.title, g.equipmentLabel, g.tempLabel, g.durationLabel]
            .flatMap((s) => s.toLowerCase().split(/[\s,/+-]+/))
            .filter((t) => t.length >= 2)
        )
      ).slice(0, 15);
      return {
        id: `guide:${g.id}`,
        category: "COOKING" as const,
        question: g.title,
        keywords,
        spokenAnswer,
        source: "GUIDE" as const,
      };
    });
}

function normalizeKmText(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/สเต[๊็]ก/g, "สเต๊ก")
    .replace(/\s+/g, " ")
    .trim();
}

export function searchVoiceKm(
  entries: LiveVoiceKmItem[],
  query: string,
  category?: VoiceKmCategory,
  limit = 4
): LiveVoiceKmItem[] {
  const normQuery = normalizeKmText(query);
  const tokens = normQuery
    .split(/[\s,/?!+-]+/)
    .filter((t) => t.length >= 2 && !/^(ไหม|ครับ|ค่ะ|คะ|ได้|มี|ยังไง|อย่างไร|เท่าไหร่|กี่)$/.test(t));

  const scored: Array<{ item: LiveVoiceKmItem; score: number }> = [];
  for (const item of entries) {
    if (category && item.category !== category) continue;
    const kwText = normalizeKmText(item.keywords.join(" "));
    const qText = normalizeKmText(item.question);
    const aText = normalizeKmText(item.spokenAnswer);
    let score = 0;

    if (normQuery.length >= 2) {
      if (qText.includes(normQuery)) score += 12;
      if (kwText.includes(normQuery)) score += 10;
      if (aText.includes(normQuery)) score += 5;
    }
    for (const token of tokens) {
      if (kwText.includes(token)) score += 5;
      if (qText.includes(token)) score += 4;
      if (aText.includes(token)) score += 2;
    }
    for (const kw of item.keywords) {
      const normKw = normalizeKmText(kw);
      if (normKw.length >= 2 && normQuery.includes(normKw)) score += 6;
    }
    if (score > 0) scored.push({ item, score });
  }

  const sourceRank = (source: LiveVoiceKmItem["source"]): number =>
    source === "PROMO" ? 0 : source === "KM" ? 1 : 2;

  return scored
    .sort((a, b) => b.score - a.score || sourceRank(a.item.source) - sourceRank(b.item.source))
    .slice(0, Math.max(1, limit))
    .map((s) => s.item);
}
