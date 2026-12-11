import {
  getMissingDraftFields,
  type SavedCustomerAddress,
} from "@/domain/jessy-order-draft";
import { formatBaht } from "@/lib/format";
import type { JessyOrderDraft } from "@/schemas/jessy-order.schema";
import { buildSteakbossQuickReply, type LineMessagePayload } from "./adapters/line-flex";
import {
  buildJessyOrderSummaryFlex,
  buildJessyStepQuickReply,
} from "./adapters/line-jessy-flex";
import { resolvePublicHttpsBaseUrl } from "./line-payment-reply.service";
import type { quoteCart } from "./quote.service";

type QuotedCartResult = Awaited<ReturnType<typeof quoteCart>>;

export interface JessyReplyResult {
  text: string;
  flexMessages?: LineMessagePayload[];
  createdOrderNo?: string;
}

export function buildJessyBrowsingReply(params: {
  assistantMessage?: string;
  popularSamples: Array<{ name: string; priceBaht: number }>;
}): JessyReplyResult {
  const sampleLines = params.popularSamples
    .slice(0, 4)
    .map((p) => `• ${p.name} (${formatBaht(p.priceBaht)})`)
    .join("\n");

  const text =
    params.assistantMessage?.trim() ||
    `น้อง Jessy ยินดีรับออเดอร์ค่ะ 🥩\nวันนี้รับสเต๊กเมนูไหนดีคะ? แจ้งชื่อเมนูและจำนวนซองด้วยเสียงหรือพิมพ์ได้เลยค่ะ เช่น "เอาพอร์คชอป 2 ซอง กับสเต๊กไก่สไปซี่ 2 ซอง"\n\nเมนูยอดนิยม:\n${sampleLines}`;

  const quickReply = buildJessyStepQuickReply({
    missingFields: ["ITEMS"],
    hasSavedAddress: false,
  });
  return { text, flexMessages: [{ type: "text", text, quickReply }] };
}

export function buildJessyProgressReply(params: {
  draft: JessyOrderDraft;
  quoted: QuotedCartResult;
  savedAddress: SavedCustomerAddress | null;
}): JessyReplyResult {
  const { draft, quoted, savedAddress } = params;
  const missing = getMissingDraftFields(draft);

  if (missing.length === 0 && draft.deliveryMethod && quoted.shippingBaht !== null && quoted.totalBaht !== null) {
    const summaryFlex = buildJessyOrderSummaryFlex({
      lines: quoted.resolvedLines.map((l) => ({
        productName: l.product.name,
        quantity: l.quantity,
        unitPriceBaht: l.unitPriceBaht,
        lineTotalBaht: l.lineTotal,
      })),
      pricingTier: quoted.pricingTier,
      subtotalBaht: quoted.subtotalBaht,
      discountBaht: quoted.discountBaht,
      shippingBaht: quoted.shippingBaht,
      totalBaht: quoted.totalBaht,
      deliveryMethod: draft.deliveryMethod,
      customerName: draft.customerName || "ลูกค้า LINE",
      customerPhone: draft.customerPhone || "",
      addressText: draft.addressText || "",
      postalCode: draft.postalCode || "",
      hasBackorder: quoted.hasBackorder,
    });
    const itemText = quoted.resolvedLines
      .map((l) =>
        quoted.hasBackorder
          ? `• ${l.product.name} x${l.quantity}`
          : `• ${l.product.name} x${l.quantity} = ${formatBaht(l.lineTotal)}`
      )
      .join("\n");
    const priceLine = quoted.hasBackorder
      ? "ราคา: รอสรุปใบ PO จากโรงงานก่อนแจ้งยอดชำระค่ะ"
      : `ยอดรวมสุทธิ ${formatBaht(quoted.totalBaht)}`;
    const text = `น้อง Jessy สรุปรายการสั่งซื้อให้แล้วนะคะ:\n${itemText}\n${priceLine}\nกดปุ่ม "✅ ยืนยันสั่งซื้อ" หรือพูด/พิมพ์ "ยืนยัน" ได้เลยค่ะ`;
    return { text, flexMessages: [summaryFlex] };
  }

  const cartLines = quoted.resolvedLines
    .map((l) =>
      quoted.hasBackorder
        ? `• ${l.product.name} x${l.quantity}`
        : `• ${l.product.name} x${l.quantity} (${formatBaht(l.lineTotal)})`
    )
    .join("\n");
  const wholesaleHint = quoted.hasBackorder
    ? "\n(สินค้าบางรายการต้องรอสรุปราคาจากโรงงาน แอดมินจะแจ้งยอดชำระหลังยืนยันใบ PO ค่ะ)"
    : quoted.packsToWholesale > 0
      ? `\n(เพิ่มอีก ${quoted.packsToWholesale} แพ็ค รับเรทราคาส่งอัตโนมัติค่ะ)`
      : `\n(ได้เรทราคาส่งแล้วนะคะ 🎉)`;

  let nextPrompt = "";
  if (missing.includes("DELIVERY_METHOD")) {
    nextPrompt = savedAddress
      ? `ต้องการจัดส่งรถเย็นที่อยู่เดิม (${savedAddress.addressLine} ${savedAddress.postalCode}) หรือรับเองหน้าร้านดีคะ?`
      : "ต้องการให้จัดส่งรถเย็น -18°C หรือมารับเองที่หน้าร้าน (ซ.รามอินทรา 57 แยก 8) ดีคะ?";
  } else if (missing.includes("CUSTOMER_NAME") && missing.includes("CUSTOMER_PHONE")) {
    nextPrompt = "ขอชื่อผู้รับและเบอร์โทรศัพท์สำหรับติดต่อด้วยนะคะ (พูดหรือพิมพ์ได้เลยค่ะ)";
  } else if (missing.includes("CUSTOMER_NAME")) {
    nextPrompt = "ขอชื่อผู้รับสินค้าด้วยนะคะ";
  } else if (missing.includes("CUSTOMER_PHONE")) {
    nextPrompt = "ขอเบอร์โทรศัพท์ 10 หลักสำหรับติดต่อรับสินค้าด้วยนะคะ";
  } else if (missing.includes("ADDRESS") || missing.includes("POSTAL_CODE")) {
    nextPrompt = savedAddress
      ? `ขอที่อยู่จัดส่งพร้อมรหัสไปรษณีย์ 5 หลัก หรือกดปุ่ม "📍 ใช้ที่อยู่เดิม" ได้เลยนะคะ`
      : "ขอที่อยู่จัดส่งพร้อมรหัสไปรษณีย์ 5 หลักด้วยนะคะ (เพื่อคำนวณค่าส่งรถเย็นค่ะ)";
  }

  const subtotalLine = quoted.hasBackorder
    ? "ราคา: รอสรุปจากโรงงาน"
    : `ค่าสินค้า ${formatBaht(quoted.subtotalBaht)}`;
  const text = `น้อง Jessy บันทึกรายการให้แล้วค่ะ:\n${cartLines}\n${subtotalLine}${wholesaleHint}\n\n${nextPrompt}`;
  const quickReply = buildJessyStepQuickReply({
    missingFields: missing,
    hasSavedAddress: Boolean(savedAddress),
  });
  return { text, flexMessages: [{ type: "text", text, quickReply }] };
}

export function buildJessyOrderCreatedReply(params: {
  orderNo: string;
  totalBaht: number;
  status: string;
}): JessyReplyResult {
  const baseUrl = resolvePublicHttpsBaseUrl();
  const quickReply = buildSteakbossQuickReply(baseUrl);

  const text =
    params.status === "PENDING_APPROVAL"
      ? `น้อง Jessy รับออเดอร์ ${params.orderNo} เรียบร้อยแล้วค่ะ 🥩\nเนื่องจากสินค้าบางรายการต้องรอสรุปใบ PO และราคาล่าสุดจากโรงงาน แอดมินกำลังตรวจสอบและจะแจ้งยอดชำระพร้อมส่งการ์ด QR พร้อมเพย์ให้ทางแชทนี้หลังสรุปราคานะคะ`
      : `น้อง Jessy ยืนยันเปิดออเดอร์ ${params.orderNo} (ยอด ${formatBaht(params.totalBaht)}) เรียบร้อยแล้วค่ะ 🥩\nน้อง Jessy ส่งการ์ด QR พร้อมเพย์ให้แล้วนะคะ สแกนชำระเงินแล้วส่งรูปสลิปเข้ามาในแชทนี้ได้เลยค่ะ`;

  return {
    text,
    flexMessages: [{ type: "text", text, quickReply }],
    createdOrderNo: params.orderNo,
  };
}
