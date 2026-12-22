import { extractGeminiUsageMetadata } from "@/domain/ai-token-pricing";
import { roundBaht } from "@/domain/money";
import type { ParsedSupplierSlipData } from "@/domain/supplier-slip-matcher";
import { geminiReceiptRawSchema } from "@/schemas/supplier-slip-import.schema";
import {
  recordServerAiUsage,
  type ServerAiUsageContext,
} from "../ai-usage-recorder.service";

export type ReceiptOcrStatus = "OK" | "NO_API_KEY" | "NOT_RECEIPT" | "FAILED";

export interface ReceiptOcrResult {
  status: ReceiptOcrStatus;
  message: string;
  data: ParsedSupplierSlipData | null;
}

function splitDataUrl(dataUrl: string): { mimeType: string; base64: string } {
  const match = dataUrl.match(/^data:(image\/[a-z0-9.+-]+);base64,(.+)$/i);
  if (match) return { mimeType: match[1]!, base64: match[2]! };
  return { mimeType: "image/jpeg", base64: dataUrl };
}

function buildReceiptPrompt(poItemNames: ReadonlyArray<string>): string {
  const hintBlock =
    poItemNames.length > 0
      ? `\nReference PO item names (use to disambiguate blurry Thai spelling if needed, but keep exact quantities & prices from the receipt):\n- ${poItemNames.slice(0, 40).join("\n- ")}`
      : "";

  return `You are an OCR engine for Thai thermal POS receipts / factory order slips (such as Ocha / Steak Boss bills).
Read every line carefully. Notice that long Thai item names often wrap onto 2 lines while Qty and Line Total appear on the first line of that item.
Return ONLY valid raw JSON (no markdown fences) with this exact schema:
{
  "isReceipt": boolean,
  "receiptNo": "string (e.g. T02003, or empty string)",
  "printedAt": "string (date/time shown on receipt, or empty string)",
  "customerName": "string (member/customer name from สมาชิก line without phone, e.g. คุณแหม่ม, or empty string)",
  "customerPhone": "string (phone number shown in สมาชิก line if any, e.g. 09xxxx6292, or empty string)",
  "subtotalBaht": number,
  "discountLabel": "string (e.g. ลด10% (10%), or empty string)",
  "discountBaht": number (positive number, e.g. 186.30, NOT negative),
  "grandTotalBaht": number,
  "totalQty": number,
  "items": [
    {
      "name": "full merged item name without line breaks",
      "qty": number,
      "unitPriceBaht": number,
      "lineTotalBaht": number
    }
  ]
}
Rules:
- Include ALL line items on the receipt, including freebies/0.00-baht items (e.g. น้ำซอสข้าวผัดสเต็ก30g 0.00) and foam box / shipping lines (e.g. ลังโฟม+ค่าส่งถึงบ้าน).
- If unit price is not printed, compute unitPriceBaht = lineTotalBaht / qty.
- discountBaht must be a positive number (e.g. if receipt shows "- 186.30", return 186.3).
- If the image is clearly not an order slip / receipt / invoice, set isReceipt to false.${hintBlock}`;
}

export async function parseSupplierSlipWithGemini(params: {
  imageBase64: string;
  poItemNames?: ReadonlyArray<string>;
  fetchFn?: typeof fetch;
  usageCtx?: ServerAiUsageContext;
}): Promise<ReceiptOcrResult> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return {
      status: "NO_API_KEY",
      message:
        "ระบบยังไม่ได้ตั้งค่า GEMINI_API_KEY — เก็บรูปเอกสารไว้ให้แล้ว สามารถตรวจดูรูปและกรอกราคาด้านล่างได้ทันที",
      data: null,
    };
  }

  const model = process.env.GEMINI_MODEL?.trim() || "gemini-flash-latest";
  const { mimeType, base64 } = splitDataUrl(params.imageBase64);
  const fetchFn = params.fetchFn ?? fetch;
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const startedMs = Date.now();
  try {
    const res = await fetchFn(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [
          {
            parts: [
              { text: buildReceiptPrompt(params.poItemNames ?? []) },
              { inlineData: { mimeType, data: base64 } },
            ],
          },
        ],
        generationConfig: {
          temperature: 0.1,
          maxOutputTokens: 2048,
          responseMimeType: "application/json",
        },
      }),
    });

    if (!res.ok) {
      return {
        status: "FAILED",
        message: "ระบบ AI อ่านบิลขัดข้องชั่วคราว — สามารถดูรูปเอกสารแล้วกรอกราคาด้วยตนเองได้",
        data: null,
      };
    }

    const body = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      usageMetadata?: unknown;
    };
    const counts = extractGeminiUsageMetadata(body.usageMetadata);
    if (counts) {
      await recordServerAiUsage({
        category: "RECEIPT_OCR",
        feature: "RECEIPT_OCR",
        channel: params.usageCtx?.channel ?? "ADMIN",
        model,
        counts,
        userId: params.usageCtx?.userId,
        customerName: params.usageCtx?.customerName,
        referenceLabel: params.usageCtx?.referenceLabel,
        latencyMs: Date.now() - startedMs,
      });
    }
    const rawText = body.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
    const jsonStr = rawText.replace(/```json|```/gi, "").trim();
    const rawJson: unknown = JSON.parse(jsonStr);
    const parsed = geminiReceiptRawSchema.safeParse(rawJson);

    if (!parsed.success) {
      return {
        status: "FAILED",
        message: "รูปแบบข้อมูลที่ AI อ่านได้ไม่สมบูรณ์ — กรุณาตรวจสอบและกรอกราคาด้วยตนเอง",
        data: null,
      };
    }

    if (!parsed.data.isReceipt) {
      return {
        status: "NOT_RECEIPT",
        message: "ภาพที่ส่งมาไม่เหมือนเอกสารบิล/สลิป Order กรุณาตรวจสอบรูปอีกครั้ง",
        data: null,
      };
    }

    const normalizedItems = parsed.data.items.map((item) => {
      const qty = Math.max(1, Math.round(item.qty));
      const lineTotalBaht = roundBaht(Math.max(0, item.lineTotalBaht));
      const computedUnit =
        item.unitPriceBaht && item.unitPriceBaht > 0
          ? roundBaht(item.unitPriceBaht)
          : roundBaht(lineTotalBaht / qty);
      return {
        name: item.name,
        qty,
        unitPriceBaht: computedUnit,
        lineTotalBaht,
      };
    });

    return {
      status: "OK",
      message: `อ่านเอกสารบิลสำเร็จ (${normalizedItems.length} รายการ)`,
      data: {
        receiptNo: parsed.data.receiptNo,
        printedAt: parsed.data.printedAt,
        customerName: parsed.data.customerName,
        customerPhone: parsed.data.customerPhone,
        subtotalBaht: roundBaht(parsed.data.subtotalBaht),
        discountLabel: parsed.data.discountLabel,
        discountBaht: roundBaht(Math.abs(parsed.data.discountBaht)),
        grandTotalBaht: roundBaht(parsed.data.grandTotalBaht),
        totalQty: Math.round(parsed.data.totalQty),
        items: normalizedItems,
      },
    };
  } catch {
    return {
      status: "FAILED",
      message: "ไม่สามารถอ่านบิลอัตโนมัติได้ — เก็บรูปไว้ให้แล้ว สามารถกรอกราคาเองได้ทันที",
      data: null,
    };
  }
}
