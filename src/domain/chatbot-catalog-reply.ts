import { formatBaht } from "@/lib/format";
import {
  buildPromotionPromptSummary,
  formatPromotionChatSection,
} from "./promotion-recommendation";
import type { PromotionDto } from "./promotion-types";

export interface ChatCatalogItem {
  name: string;
  categorySlug: string;
  weightGrams: number;
  priceBaht: number;
  wholesalePriceBaht: number;
  bulkPriceBaht: number | null;
  activePromoPriceBaht?: number | null;
  tag: string;
  isBundle: boolean;
}

function formatProductLine(p: ChatCatalogItem): string {
  const promoText =
    p.activePromoPriceBaht != null
      ? ` 🔥โปร ${formatBaht(Math.round(p.activePromoPriceBaht))} (ปกติ ${formatBaht(Math.round(p.priceBaht))})`
      : ` ปลีก ${formatBaht(Math.round(p.priceBaht))}`;
  const wholesaleText =
    p.wholesalePriceBaht > 0
      ? ` · ส่ง ${formatBaht(Math.round(p.wholesalePriceBaht))}`
      : "";
  return `• ${p.name} ${p.weightGrams}g${promoText}${wholesaleText}`;
}

function matchCategoryFilter(text: string): string | null {
  if (/ปลา|ซาบะ|แซลม[่็]?อน|salmon|saba/i.test(text)) return "fish";
  if (/เนื้อ|วัว|ริ[บป]อาย|ทีโบน|สตริปลอย|เซอร์ลอย|เป็ด|rib\s*eye|t[\s-]*bone/i.test(text)) return "beef";
  if (/สปาเก็ตตี้|สปาเกตตี|มันบด|สลัด|ซอส|พร้อมทาน|ตุ๋น/.test(text)) return "ready-meal";
  if (/ไก่|chicken/i.test(text)) return "chicken";
  if (/หมู|พ[๊็]?อ[ร์ค]?ค\s*ช[๊็]?อป|พอก\s*ชอป|pork\s*chop/i.test(text)) return "pork";
  return null;
}

export function buildCatalogChatReply(
  lowerText: string,
  products: ChatCatalogItem[],
  wholesaleMinPacks: number,
  activePromotions: readonly PromotionDto[] = []
): string | null {
  const promoSection = formatPromotionChatSection(activePromotions);

  if (/โปรโมชั่น|โปรโมชัน|ส่วนลด|ลดราคา|ราคาพิเศษ|แคมเปญ|promo/.test(lowerText)) {
    const discounted = products.filter((p) => p.activePromoPriceBaht != null).slice(0, 6);
    if (promoSection) {
      return `${promoSection}\n\n• สั่งคละครบ ${wholesaleMinPacks} แพ็ค รับราคาส่งอัตโนมัติครับ`;
    }
    if (discounted.length > 0) {
      return `🎁 สินค้าราคาโปรโมชันตอนนี้:\n${discounted.map(formatProductLine).join("\n")}\n\n• สั่งคละครบ ${wholesaleMinPacks} แพ็ค รับราคาส่งอัตโนมัติครับ`;
    }
  }

  if (/ขายส่ง|ราคาส่ง|ตัวแทน|ยกลัง/.test(lowerText)) {
    const featured = products.filter((p) => p.tag || p.bulkPriceBaht !== null).slice(0, 5);
    return `สั่งคละครบ ${wholesaleMinPacks} แพ็คขึ้นไป ระบบคิด "ราคาส่ง" ให้อัตโนมัติทั้งตะกร้าครับ! (และมีเรตโปรยกลัง 5–10 ชิ้นขึ้นไป)\nตัวอย่างสินค้าขายดี:\n${featured.map(formatProductLine).join("\n")}`;
  }
  if (/คลีน|ลดน้ำหนัก|โปรตีน|ไดเอท|diet/.test(lowerText)) {
    const clean = products.filter((p) => p.name.includes("คลีน")).slice(0, 4);
    if (clean.length > 0) {
      return `เมนูสายคลีนพร้อมย่างครับ:\n${clean.map(formatProductLine).join("\n")}`;
    }
  }
  const catFilter = matchCategoryFilter(lowerText);
  if (catFilter || /แนะนำ|เมนู|ขายดี|มีอะไร|ราคา/.test(lowerText)) {
    const subset = catFilter
      ? products.filter((p) => p.categorySlug === catFilter).slice(0, 8)
      : products
          .slice()
          .sort((a, b) => Number(b.activePromoPriceBaht != null) - Number(a.activePromoPriceBaht != null))
          .filter((p) => p.activePromoPriceBaht != null || p.tag || p.isBundle)
          .slice(0, 8);
    const list = (subset.length > 0 ? subset : products.slice(0, 8)).map(formatProductLine);
    const menuBlock = `เมนูสเต๊กบอสส์ (รวม ${products.length} รายการ สั่งคละ ${wholesaleMinPacks} แพ็คได้ราคาส่งอัตโนมัติครับ):\n${list.join("\n")}`;
    return !catFilter && promoSection ? `${promoSection}\n\n${menuBlock}` : menuBlock;
  }
  return null;
}

export function buildChatbotAiSystemPrompt(params: {
  channel: "WEB" | "LINE";
  wholesaleMinPacks: number;
  bkkShipBaht: number;
  upcShipBaht: number;
  freeShipThreshold: number;
  catalogSummary: string;
  activePromotions: readonly PromotionDto[];
}): string {
  const isLine = params.channel === "LINE";
  const personaIntro = isLine
    ? `คุณคือ "น้อง Jessy" ผู้ช่วยรับออเดอร์ร้าน STEAKBOSS DC ภายใต้ Brand SteakBoss (ซ.รามอินทรา 57 แยก 8 ท่าแร้ง บางเขน กทม.) พูดภาษาไทยสุภาพ น่ารัก ลงท้ายค่ะ/นะคะ สั้นไม่เกิน 5 บรรทัด`
    : `คุณคือ "บอสบอท" ผู้ช่วยร้าน STEAKBOSS DC ภายใต้ Brand SteakBoss (ซ.รามอินทรา 57 แยก 8 ท่าแร้ง บางเขน กทม.) ตอบภาษาไทยสุภาพ ลงท้ายครับ สั้นไม่เกิน 5 บรรทัด`;
  const promoSummary = buildPromotionPromptSummary(params.activePromotions);
  const promoBlock = promoSummary
    ? `\nแคมเปญโปรโมชันที่กำลังใช้งานตอนนี้ (ลำดับความสำคัญสูงสุด — แนะนำลูกค้าก่อนเป็นลำดับแรกเมื่อลูกค้าถามเมนูแนะนำหรือโปรโมชัน):\n${promoSummary}\n`
    : "\n";
  return `${personaIntro}\nสั่งคละครบ ${params.wholesaleMinPacks} แพ็คได้ราคาส่งอัตโนมัติ\nค่าส่งรถเย็น: กทม. ฿${params.bkkShipBaht}, ตจว. ฿${params.upcShipBaht}, ส่งฟรีเมื่อครบ ฿${params.freeShipThreshold}${promoBlock}รายการสินค้าทั้งหมด:\n${params.catalogSummary}`;
}
