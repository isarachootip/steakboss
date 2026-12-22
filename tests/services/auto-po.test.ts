import { describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { createOrder, updateOrderByAdmin } from "@/services/order.service";
import { createAutoPurchaseOrderInTx } from "@/services/purchase-order-auto.service";
import {
  approvePurchaseOrder,
  getPurchaseOrderById,
  rejectPurchaseOrder,
} from "@/services/purchase-order.service";
import { receivePurchaseOrder } from "@/services/goods-receipt.service";
import {
  getOrderPaymentDetail,
  reviewOrderSlip,
  submitOrderSlip,
} from "@/services/payment.service";

describe("immediate QR payment, post-payment OPEN Auto-PO & legacy PENDING_APPROVAL compatibility", () => {
  it("opens PENDING_PAYMENT + QR immediately on shortage, creates OPEN Auto-PO only after PAID, blocks packing until GRN, and deducts cleanly", async () => {
    const kp = await db.product.findUniqueOrThrow({ where: { slug: "pork-chop-kp" } });
    const origStock = kp.stockQty;
    const origCost = kp.costBaht;
    const createdOrderIds: string[] = [];
    const createdOrderNos: string[] = [];
    const createdPoIds: string[] = [];
    const createdPoNos: string[] = [];

    try {
      await db.product.update({ where: { id: kp.id }, data: { stockQty: 2 } });

      // Customer orders 5 while stock = 2 -> shortage = 3, but order opens PENDING_PAYMENT immediately
      const order = await createOrder({
        items: [{ productId: kp.id, quantity: 5 }],
        customerName: "สมชาย ใจดี",
        customerPhone: "0812345678",
        customerEmail: "",
        deliveryMethod: "COLD_CHAIN",
        postalCode: "10110",
        addressText: "99 รามอินทรา กทม.",
        paymentMethod: "PROMPTPAY",
        couponCode: "",
        note: "",
        channel: "WEB",
      });
      createdOrderIds.push(order.id);
      createdOrderNos.push(order.orderNo);

      expect(order.status).toBe("PENDING_PAYMENT");
      expect(order.expiresAt).not.toBeNull();
      expect(order.autoPurchaseOrder).toBeNull();

      // No Auto-PO should exist yet before payment
      const poBeforePaid = await db.purchaseOrder.findUnique({ where: { sourceOrderId: order.id } });
      expect(poBeforePaid).toBeNull();

      // Partial stock (2) must NOT be deducted before payment
      expect((await db.product.findUniqueOrThrow({ where: { id: kp.id } })).stockQty).toBe(2);

      // QR PromptPay is generated immediately with latest catalog price
      const payDetail = await getOrderPaymentDetail(order.orderNo);
      expect(payDetail?.qrDataUrl).toMatch(/^data:image\/png;base64,/);

      // Customer submits slip & admin approves slip -> PAID + deducts available 2 + creates OPEN Auto-PO for shortage 3
      const slip = await submitOrderSlip(order.orderNo, {
        slipBase64: `data:image/png;base64,VALID-SLIP-${order.orderNo}`,
        autoVerifyDemo: false,
      });
      const approved = await reviewOrderSlip(
        order.orderNo,
        { paymentId: slip.payment.id, decision: "APPROVE", rejectReason: "" },
        "test-admin"
      );
      expect(approved.orderStatus).toBe("PAID");
      expect(approved.autoPurchaseOrder).not.toBeNull();

      const poId = approved.autoPurchaseOrder!.id;
      const poNo = approved.autoPurchaseOrder!.poNo;
      createdPoIds.push(poId);
      createdPoNos.push(poNo);

      // Stock deducted only what was available (2 -> 0, never negative), stockDeducted still false
      expect((await db.product.findUniqueOrThrow({ where: { id: kp.id } })).stockQty).toBe(0);
      const orderAfterPaid = await db.order.findUniqueOrThrow({ where: { id: order.id } });
      expect(orderAfterPaid.status).toBe("PAID");
      expect(orderAfterPaid.stockDeducted).toBe(false);

      // Post-payment Auto-PO is immediately OPEN for exact shortage (3 packs)
      const poDetail = await getPurchaseOrderById(poId, true);
      expect(poDetail?.status).toBe("OPEN");
      expect(poDetail?.approvedById).toBe("test-admin");
      expect(poDetail?.approvedAt).not.toBeNull();
      expect(poDetail?.note).toContain("สมชาย ใจดี");
      expect(poDetail?.note).toContain(order.orderNo);
      expect(poDetail?.items[0]?.orderedQty).toBe(3);

      // Re-approving slip is idempotent (must NOT duplicate Auto-PO or fail unique constraint)
      const reApproved = await reviewOrderSlip(
        order.orderNo,
        { paymentId: slip.payment.id, decision: "APPROVE", rejectReason: "" },
        "test-admin"
      );
      expect(reApproved.autoPurchaseOrder).toBeNull();

      // Packing MUST be blocked until GRN supplies the remaining 3 packs
      await expect(
        updateOrderByAdmin(order.orderNo, { status: "PACKING" }, "test-admin")
      ).rejects.toThrow(/GRN|สต็อกยังไม่เพียงพอ/);

      // Receive GRN for 4 packs -> stock becomes 4
      await receivePurchaseOrder({
        purchaseOrderId: poId,
        input: {
          deliveryNoteNo: "DO-AUTO-1",
          note: "รับเข้าครบ",
          items: [{ purchaseOrderItemId: poDetail!.items[0]!.id, receivedQty: 4 }],
        },
        actorId: "test-admin",
        includeCost: true,
      });
      expect((await db.product.findUniqueOrThrow({ where: { id: kp.id } })).stockQty).toBe(4);

      // Now PACKING succeeds and deducts exact remaining 3 packs (4 -> 1)
      const packed = await updateOrderByAdmin(order.orderNo, { status: "PACKING" }, "test-admin");
      expect(packed.status).toBe("PACKING");
      expect(packed.stockDeducted).toBe(true);
      expect((await db.product.findUniqueOrThrow({ where: { id: kp.id } })).stockQty).toBe(1);
    } finally {
      await db.purchaseOrder.deleteMany({ where: { id: { in: createdPoIds } } });
      await db.order.deleteMany({ where: { id: { in: createdOrderIds } } });
      await db.stockMovement.deleteMany({
        where: {
          OR: [
            { orderNo: { in: createdOrderNos } },
            { purchaseOrderNo: { in: createdPoNos } },
          ],
        },
      });
      await db.product.update({
        where: { id: kp.id },
        data: { stockQty: origStock, costBaht: origCost },
      });
    }
  });

  it("creates post-payment OPEN Auto-PO for bundle shortages, warns on cancel after OPEN PO, and preserves legacy PENDING_APPROVAL compatibility", async () => {
    const bundle = await db.product.findUniqueOrThrow({
      where: { slug: "best-seller-set-4" },
      include: { bundleComponents: true },
    });
    const firstChildId = bundle.bundleComponents[0]!.childProductId;
    const origChildStock = (await db.product.findUniqueOrThrow({ where: { id: firstChildId } })).stockQty;
    const createdOrderIds: string[] = [];
    const createdOrderNos: string[] = [];
    const createdPoIds: string[] = [];

    try {
      await db.product.update({ where: { id: firstChildId }, data: { stockQty: 0 } });

      // 1) Bundle out-of-stock -> order pays immediately -> OPEN Auto-PO created for child SKU -> cancel returns warning
      const o1 = await createOrder({
        items: [{ productId: bundle.id, quantity: 2 }],
        customerName: "ทดสอบ บันเดิลจ่ายเลย",
        customerPhone: "0891110001",
        customerEmail: "",
        deliveryMethod: "FACTORY_PICKUP",
        postalCode: "",
        addressText: "",
        paymentMethod: "PROMPTPAY",
        couponCode: "",
        note: "",
        channel: "LINE",
      });
      createdOrderIds.push(o1.id);
      createdOrderNos.push(o1.orderNo);
      expect(o1.status).toBe("PENDING_PAYMENT");

      const slip1 = await submitOrderSlip(o1.orderNo, {
        slipBase64: `data:image/png;base64,BUNDLE-SLIP-${o1.orderNo}`,
        autoVerifyDemo: false,
      });
      const paid1 = await reviewOrderSlip(
        o1.orderNo,
        { paymentId: slip1.payment.id, decision: "APPROVE", rejectReason: "" },
        "test-admin"
      );
      expect(paid1.autoPurchaseOrder).not.toBeNull();
      createdPoIds.push(paid1.autoPurchaseOrder!.id);

      const po1 = await getPurchaseOrderById(paid1.autoPurchaseOrder!.id, true);
      expect(po1?.status).toBe("OPEN");
      expect(po1?.items.some((i) => i.productId === firstChildId && i.orderedQty === 2)).toBe(true);

      const cancelRes = await updateOrderByAdmin(o1.orderNo, { status: "CANCELLED" }, "test-admin");
      expect(cancelRes.warning).toContain(paid1.autoPurchaseOrder!.poNo);
      const po1After = await db.purchaseOrder.findUniqueOrThrow({ where: { id: po1!.id } });
      expect(po1After.status).toBe("OPEN");

      // 2) Backward compatibility: legacy PENDING_APPROVAL order + Auto-PO can still be approved or rejected
      const legacyOrder = await createOrder({
        items: [{ productId: bundle.id, quantity: 1 }],
        customerName: "ทดสอบ ออเดอร์เก่า",
        customerPhone: "0891110002",
        customerEmail: "",
        deliveryMethod: "FACTORY_PICKUP",
        postalCode: "",
        addressText: "",
        paymentMethod: "PROMPTPAY",
        couponCode: "",
        note: "",
        channel: "WEB",
      });
      createdOrderIds.push(legacyOrder.id);
      createdOrderNos.push(legacyOrder.orderNo);

      await db.order.update({
        where: { id: legacyOrder.id },
        data: { status: "PENDING_APPROVAL", expiresAt: null },
      });
      const legacyPo = await db.$transaction((tx) =>
        createAutoPurchaseOrderInTx(tx, {
          orderId: legacyOrder.id,
          orderNo: legacyOrder.orderNo,
          customerName: legacyOrder.customerName,
          customerPhone: legacyOrder.customerPhone,
          actorId: "SYSTEM",
          shortages: [{ productId: firstChildId, neededQty: 1, availableQty: 0, shortageQty: 1 }],
          initialStatus: "PENDING_APPROVAL",
        })
      );
      createdPoIds.push(legacyPo.id);

      const legacyPayBefore = await getOrderPaymentDetail(legacyOrder.orderNo);
      expect(legacyPayBefore?.qrDataUrl).toBeNull();

      const approvedLegacy = await approvePurchaseOrder(legacyPo.id, "test-admin");
      expect(approvedLegacy.status).toBe("OPEN");
      const legacyAfter = await db.order.findUniqueOrThrow({ where: { id: legacyOrder.id } });
      expect(legacyAfter.status).toBe("PENDING_PAYMENT");

      // 3) Legacy reject flow
      const legacyOrder2 = await createOrder({
        items: [{ productId: bundle.id, quantity: 1 }],
        customerName: "ทดสอบ ปฏิเสธเก่า",
        customerPhone: "0891110003",
        customerEmail: "",
        deliveryMethod: "FACTORY_PICKUP",
        postalCode: "",
        addressText: "",
        paymentMethod: "PROMPTPAY",
        couponCode: "",
        note: "",
        channel: "WEB",
      });
      createdOrderIds.push(legacyOrder2.id);
      createdOrderNos.push(legacyOrder2.orderNo);
      await db.order.update({
        where: { id: legacyOrder2.id },
        data: { status: "PENDING_APPROVAL", expiresAt: null },
      });
      const legacyPo2 = await db.$transaction((tx) =>
        createAutoPurchaseOrderInTx(tx, {
          orderId: legacyOrder2.id,
          orderNo: legacyOrder2.orderNo,
          customerName: legacyOrder2.customerName,
          customerPhone: legacyOrder2.customerPhone,
          actorId: "SYSTEM",
          shortages: [{ productId: firstChildId, neededQty: 1, availableQty: 0, shortageQty: 1 }],
          initialStatus: "PENDING_APPROVAL",
        })
      );
      createdPoIds.push(legacyPo2.id);

      const rejected = await rejectPurchaseOrder(legacyPo2.id, "วัตถุดิบหมดชั่วคราว", "test-admin");
      expect(rejected.status).toBe("CANCELLED");
      expect((await db.order.findUniqueOrThrow({ where: { id: legacyOrder2.id } })).status).toBe("CANCELLED");
    } finally {
      await db.purchaseOrder.deleteMany({ where: { id: { in: createdPoIds } } });
      await db.order.deleteMany({ where: { id: { in: createdOrderIds } } });
      await db.stockMovement.deleteMany({ where: { orderNo: { in: createdOrderNos } } });
      await db.product.update({ where: { id: firstChildId }, data: { stockQty: origChildStock } });
    }
  });
});
