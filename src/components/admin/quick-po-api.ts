import type { PurchaseOrderDetailDto } from "@/services/purchase-order-mapper";
import type { PoProductOption } from "./po-ui-helpers";

export type QuickDraftApiResult =
  | { ok: true; product: PoProductOption }
  | { ok: false; duplicate: PoProductOption; error: string }
  | { ok: false; duplicate?: undefined; error: string };

export async function requestCreateQuickDraftProduct(payload: {
  name: string;
  categoryId: string;
  wholesalePriceBaht: number;
}): Promise<QuickDraftApiResult> {
  try {
    const res = await fetch("/api/admin/products/quick-draft", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = (await res.json()) as {
      product?: PoProductOption;
      existingProduct?: PoProductOption;
      error?: string;
    };
    if (res.status === 409 && data.existingProduct) {
      return {
        ok: false,
        duplicate: data.existingProduct,
        error: data.error || "มีสินค้าชื่อนี้อยู่ในระบบแล้ว",
      };
    }
    if (!res.ok || !data.product) {
      return { ok: false, error: data.error || "บันทึกสินค้า Draft ไม่สำเร็จ" };
    }
    return { ok: true, product: data.product };
  } catch {
    return { ok: false, error: "เชื่อมต่อเซิร์ฟเวอร์ไม่สำเร็จ กรุณาลองใหม่" };
  }
}

export async function requestCreateQuickPo(
  payload: Record<string, unknown>
): Promise<{ ok: true; purchaseOrder: PurchaseOrderDetailDto } | { ok: false; error: string }> {
  try {
    const res = await fetch("/api/admin/purchase-orders/quick", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = (await res.json()) as {
      purchaseOrder?: PurchaseOrderDetailDto;
      error?: string;
    };
    if (!res.ok || !data.purchaseOrder) {
      return { ok: false, error: data.error || "สร้าง Quick PO ไม่สำเร็จ" };
    }
    return { ok: true, purchaseOrder: data.purchaseOrder };
  } catch {
    return { ok: false, error: "เชื่อมต่อเซิร์ฟเวอร์ไม่สำเร็จ กรุณาลองใหม่" };
  }
}
