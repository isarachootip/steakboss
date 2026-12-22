import type { PurchaseOrderDetailDto } from "@/services/purchase-order-mapper";
import type { ParseSlipForNewQuickPoResponseDto } from "@/services/quick-po-from-slip.service";
import type { ParseSupplierSlipResponseDto } from "@/services/supplier-slip-import.service";

export function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(new Error("ไม่สามารถอ่านไฟล์รูปภาพได้"));
    reader.readAsDataURL(file);
  });
}

export async function requestParseSupplierSlip(
  poId: string,
  imageBase64: string
): Promise<
  { ok: true; data: ParseSupplierSlipResponseDto } | { ok: false; error: string }
> {
  try {
    const res = await fetch(`/api/admin/purchase-orders/${poId}/parse-supplier-slip`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ imageBase64 }),
    });
    const data = (await res.json()) as ParseSupplierSlipResponseDto & { error?: string };
    if (!res.ok) {
      return { ok: false, error: data.error || "อัปโหลดและอ่านสลิป Order ไม่สำเร็จ" };
    }
    return { ok: true, data };
  } catch {
    return { ok: false, error: "เกิดข้อผิดพลาดในการเชื่อมต่อเพื่ออ่านรูปเอกสาร" };
  }
}

export async function requestImportSupplierSlip(
  poId: string,
  payload: Record<string, unknown>
): Promise<
  { ok: true; purchaseOrder: PurchaseOrderDetailDto } | { ok: false; error: string }
> {
  try {
    const res = await fetch(`/api/admin/purchase-orders/${poId}/import-supplier-slip`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = (await res.json()) as {
      purchaseOrder?: PurchaseOrderDetailDto;
      error?: string;
    };
    if (!res.ok || !data.purchaseOrder) {
      return { ok: false, error: data.error || "บันทึกข้อมูลจากสลิป Order ไม่สำเร็จ" };
    }
    return { ok: true, purchaseOrder: data.purchaseOrder };
  } catch {
    return { ok: false, error: "เชื่อมต่อเซิร์ฟเวอร์ไม่สำเร็จ กรุณาลองใหม่" };
  }
}

export async function requestParseSlipForNewQuickPo(
  imageBase64: string
): Promise<
  { ok: true; data: ParseSlipForNewQuickPoResponseDto } | { ok: false; error: string }
> {
  try {
    const res = await fetch("/api/admin/purchase-orders/quick/parse-slip", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ imageBase64 }),
    });
    const data = (await res.json()) as ParseSlipForNewQuickPoResponseDto & { error?: string };
    if (!res.ok) {
      return { ok: false, error: data.error || "อัปโหลดและอ่านใบ Order ไม่สำเร็จ" };
    }
    return { ok: true, data };
  } catch {
    return { ok: false, error: "เกิดข้อผิดพลาดในการเชื่อมต่อเพื่ออ่านรูปเอกสาร" };
  }
}

export async function requestCreateQuickPoFromSlip(
  payload: Record<string, unknown>
): Promise<
  { ok: true; purchaseOrder: PurchaseOrderDetailDto } | { ok: false; error: string }
> {
  try {
    const res = await fetch("/api/admin/purchase-orders/quick/from-slip", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = (await res.json()) as {
      purchaseOrder?: PurchaseOrderDetailDto;
      error?: string;
    };
    if (!res.ok || !data.purchaseOrder) {
      return { ok: false, error: data.error || "เปิด PO เข้าสต็อกจากใบ Order ไม่สำเร็จ" };
    }
    return { ok: true, purchaseOrder: data.purchaseOrder };
  } catch {
    return { ok: false, error: "เชื่อมต่อเซิร์ฟเวอร์ไม่สำเร็จ กรุณาลองใหม่" };
  }
}
