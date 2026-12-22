import QRCode from "qrcode";
import { db } from "@/lib/db";
import { buildPromptPayPayload } from "@/domain/promptpay";
import {
  canCustomerSubmitPoSlip,
  type CustomerPaymentStatus,
  type CustomerType,
} from "@/domain/quick-po";
import type { PaymentAccountInfo } from "@/domain/payment-account";
import { normalizeSlipVerifyMode } from "@/domain/slip-verifier";
import type { CustomerSubmitPoSlipInput } from "@/schemas/quick-po.schema";
import {
  getActivePaymentAccount,
  getSlipVerificationReceivers,
} from "./payment-account.service";
import { getStoreSettings } from "./settings.service";
import { computeSlipHash, verifySlipWithAdapter } from "./adapters/slip.adapter";
import type { PortalActor } from "./quick-po-supplier-portal.service";

export interface CustomerPaymentPortalDto {
  poNo: string;
  status: string;
  expectedDate: string;
  customerName: string;
  customerPhone: string;
  customerType: CustomerType;
  taxCompanyName: string;
  taxId: string;
  taxAddress: string;
  vatRate: number;
  customerSubtotalBaht: number;
  customerShippingBaht: number;
  customerDiscountBaht: number;
  vatAmountBaht: number;
  customerTotalBaht: number;
  customerPaymentStatus: CustomerPaymentStatus;
  customerSlipUrl: string | null;
  customerSlipRejectReason: string | null;
  customerPaidAt: string | null;
  promptpayId: string;
  promptpayName: string;
  paymentAccount: PaymentAccountInfo;
  qrDataUrl: string | null;
  items: Array<{
    id: string;
    productNameSnapshot: string;
    unitLabel: string;
    itemNote: string;
    orderedQty: number;
    sellUnitPriceBaht: number;
    sellLineTotalBaht: number;
  }>;
}

export async function getCustomerPaymentPortalData(
  token: string
): Promise<CustomerPaymentPortalDto | null> {
  const [po, paymentAccount] = await Promise.all([
    db.purchaseOrder.findUnique({
      where: { customerPaymentToken: token },
      include: { items: { orderBy: { id: "asc" } } },
    }),
    getActivePaymentAccount(),
  ]);
  if (!po) return null;

  let qrDataUrl: string | null = null;
  if (
    canCustomerSubmitPoSlip(po.status, po.customerPaymentStatus) &&
    po.customerTotalBaht > 0
  ) {
    if (paymentAccount.type === "PROMPTPAY" && paymentAccount.accountNumber) {
      const payload = buildPromptPayPayload(paymentAccount.accountNumber, po.customerTotalBaht);
      qrDataUrl = await QRCode.toDataURL(payload, { width: 280, margin: 1 });
    } else if (paymentAccount.type === "BANK" && paymentAccount.qrImageUrl) {
      qrDataUrl = paymentAccount.qrImageUrl;
    }
  }

  return {
    poNo: po.poNo,
    status: po.status,
    expectedDate: po.expectedDate.toISOString(),
    customerName: po.customerName,
    customerPhone: po.customerPhone,
    customerType: po.customerType as CustomerType,
    taxCompanyName: po.taxCompanyName,
    taxId: po.taxId,
    taxAddress: po.taxAddress,
    vatRate: po.vatRate,
    customerSubtotalBaht: po.customerSubtotalBaht,
    customerShippingBaht: po.customerShippingBaht,
    customerDiscountBaht: po.customerDiscountBaht,
    vatAmountBaht: po.vatAmountBaht,
    customerTotalBaht: po.customerTotalBaht,
    customerPaymentStatus: po.customerPaymentStatus as CustomerPaymentStatus,
    customerSlipUrl: po.customerSlipUrl,
    customerSlipRejectReason: po.customerSlipRejectReason,
    customerPaidAt: po.customerPaidAt?.toISOString() ?? null,
    promptpayId: paymentAccount.accountNumber,
    promptpayName: paymentAccount.accountName,
    paymentAccount,
    qrDataUrl,
    items: po.items.map((item) => ({
      id: item.id,
      productNameSnapshot: item.productNameSnapshot,
      unitLabel: item.unitLabel,
      itemNote: item.itemNote,
      orderedQty: item.orderedQty,
      sellUnitPriceBaht: item.sellUnitPriceBaht,
      sellLineTotalBaht: item.sellLineTotalBaht,
    })),
  };
}

export async function submitCustomerPoSlipByToken(
  token: string,
  input: CustomerSubmitPoSlipInput,
  actor: PortalActor
) {
  const [po, activeAccount, receivers, settings] = await Promise.all([
    db.purchaseOrder.findUnique({ where: { customerPaymentToken: token } }),
    getActivePaymentAccount(),
    getSlipVerificationReceivers(),
    getStoreSettings(),
  ]);
  if (!po) throw new Error("ไม่พบลิงก์ชำระเงินนี้");
  if (!canCustomerSubmitPoSlip(po.status, po.customerPaymentStatus)) {
    throw new Error("รายการนี้ไม่อยู่ในสถานะรอชำระเงินแล้ว");
  }

  const slipHash = computeSlipHash(input.slipBase64);
  const [dupOrderPay, dupPoPay] = await Promise.all([
    db.payment.findUnique({ where: { slipHash } }),
    db.purchaseOrder.findUnique({ where: { customerSlipHash: slipHash } }),
  ]);
  if (dupOrderPay || (dupPoPay && dupPoPay.id !== po.id)) {
    throw new Error("สลิปนี้ถูกใช้งานในระบบไปแล้ว ไม่สามารถส่งซ้ำได้");
  }

  const result = await verifySlipWithAdapter({
    slipBase64: input.slipBase64,
    expectedAmountBaht: po.customerTotalBaht,
    expectedPromptPayId: activeAccount.accountNumber,
    expectedPromptPayName: activeAccount.accountName,
    expectedReceivers: receivers,
    orderCreatedAt: po.createdAt,
    slipVerifyMode: normalizeSlipVerifyMode(settings?.slipVerifyMode),
    transRef: input.transRef,
    usageCtx: { channel: "WEB", customerName: po.customerName || "ลูกค้า Quick PO", referenceLabel: po.poNo },
  });

  if (result.transRef) {
    const [dupOrderRef, dupPoRef] = await Promise.all([
      db.payment.findUnique({ where: { slipTransRef: result.transRef } }),
      db.purchaseOrder.findUnique({ where: { customerSlipTransRef: result.transRef } }),
    ]);
    if (dupOrderRef || (dupPoRef && dupPoRef.id !== po.id)) {
      throw new Error("เลขอ้างอิงสลิปนี้ถูกใช้งานในระบบไปแล้ว");
    }
  }

  const nextPaymentStatus: CustomerPaymentStatus =
    result.status === "VERIFIED"
      ? "VERIFIED"
      : result.status === "REJECTED"
        ? "REJECTED"
        : "SLIP_SUBMITTED";
  const nextPoStatus = nextPaymentStatus === "VERIFIED" ? "OPEN" : po.status;

  await db.purchaseOrder.update({
    where: { id: po.id },
    data: {
      status: nextPoStatus,
      customerPaymentStatus: nextPaymentStatus,
      customerSlipUrl: input.slipBase64,
      customerSlipHash: nextPaymentStatus === "REJECTED" ? null : result.slipHash,
      customerSlipTransRef: nextPaymentStatus === "REJECTED" ? null : result.transRef,
      customerSlipProvider: result.provider,
      customerSlipRejectReason: result.reason ?? null,
      customerPaidByUserId: actor.userId,
      customerPaidByName: actor.name,
      customerPaidAt: nextPaymentStatus === "VERIFIED" ? new Date() : null,
    },
  });

  const portal = await getCustomerPaymentPortalData(token);
  return {
    portal,
    paymentStatus: nextPaymentStatus,
    poStatus: nextPoStatus,
    reason: result.reason,
  };
}
