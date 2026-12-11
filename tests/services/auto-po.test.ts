import { describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { createOrder, updateOrderByAdmin } from "@/services/order.service";
import {
  approvePurchaseOrder,
  getPurchaseOrderById,
  rejectPurchaseOrder,
  updatePurchaseOrder,
} from "@/services/purchase-order.service";
import { receivePurchaseOrder } from "@/services/goods-receipt.service";
import {
  getOrderPaymentDetail,
  reviewOrderSlip,
  submitOrderSlip,
} from "@/services/payment.service";

describe("auto-PO generation, admin approval, non-negative stock & packing guard", () => {
  it("generates Auto-PO for shortage only, unlocks payment on approve, blocks packing until GRN, and deducts cleanly", async () => {
    const kp = await db.product.findUniqueOrThrow({ where: { slug: "pork-chop-kp" } });
    const origStock = kp.stockQty;
    const origCost = kp.costBaht;
    const createdOrderIds: string[] = [];
    const createdOrderNos: string[] = [];
    const createdPoIds: string[] = [];
    const createdPoNos: string[] = [];

    try {
      await db.product.update({ where: { id: kp.id }, data: { stockQty: 2 } });

      // Customer orders 5 while stock = 2 -> shortage = 3
      const order = await createOrder({
        items: [{ productId: kp.id, quantity: 5 }],
        customerName: "สมชาย ใจดี",
        customerPhone: "0812345678",
        customerEmail: "",
        deliveryMethod: "FACTORY_PICKUP",
        postalCode: "",
        addressText: "",
        paymentMethod: "PROMPTPAY",
        couponCode: "",
        note: "",
        channel: "WEB",
      });
      createdOrderIds.push(order.id);
      createdOrderNos.push(order.orderNo);

      expect(order.status).toBe("PENDING_APPROVAL");
      expect(order.expiresAt).toBeNull();
      expect(order.autoPurchaseOrder).not.toBeNull();

      const poId = order.autoPurchaseOrder!.id;
      const poNo = order.autoPurchaseOrder!.poNo;
      createdPoIds.push(poId);
      createdPoNos.push(poNo);

      // Partial stock (2) must NOT be locked/reserved while waiting approval
      const stockWhilePending = (await db.product.findUniqueOrThrow({ where: { id: kp.id } })).stockQty;
      expect(stockWhilePending).toBe(2);

      // Auto-PO details: PENDING_APPROVAL, shortage = 3, customer name in note
      const poDetail = await getPurchaseOrderById(poId, true);
      expect(poDetail?.status).toBe("PENDING_APPROVAL");
      expect(poDetail?.note).toContain("สมชาย ใจดี");
      expect(poDetail?.note).toContain(order.orderNo);
      expect(poDetail?.sourceOrder?.orderNo).toBe(order.orderNo);
      expect(poDetail?.items[0]?.orderedQty).toBe(3);

      // Payment QR hidden & slip submission blocked while PENDING_APPROVAL
      const payBeforeApprove = await getOrderPaymentDetail(order.orderNo);
      expect(payBeforeApprove?.qrDataUrl).toBeNull();
      await expect(
        submitOrderSlip(order.orderNo, {
          slipBase64: `data:image/png;base64,EARLY-SLIP-${order.orderNo}`,
          autoVerifyDemo: false,
        })
      ).rejects.toThrow(/อนุมัติ/);

      // Receiving GRN blocked while PENDING_APPROVAL
      await expect(
        receivePurchaseOrder({
          purchaseOrderId: poId,
          input: {
            deliveryNoteNo: "",
            note: "",
            items: [{ purchaseOrderItemId: poDetail!.items[0]!.id, receivedQty: 1 }],
          },
          actorId: "test-admin",
          includeCost: true,
        })
      ).rejects.toThrow();

      // Admin edits PO before approval (e.g., orders 4 instead of 3)
      const editedPo = await updatePurchaseOrder(poId, {
        supplierName: "โรงงานอ่างทอง",
        expectedDate: new Date(Date.now() + 4 * 86_400_000),
        note: poDetail!.note,
        items: [{ productId: kp.id, orderedQty: 4, unitCostBaht: origCost }],
      });
      expect(editedPo.status).toBe("PENDING_APPROVAL");
      expect(editedPo.items[0]?.orderedQty).toBe(4);

      // Admin approves PO with finalized factory-adjusted selling price -> PO becomes OPEN, Order updates totalBaht & becomes PENDING_PAYMENT
      const firstOrderItem = poDetail?.sourceOrder?.items?.[0];
      expect(firstOrderItem).toBeDefined();
      const approvedPo = await approvePurchaseOrder(poId, "test-admin", {
        items: [{ orderItemId: firstOrderItem!.id, unitPriceBaht: 150 }],
        shippingBaht: 80,
        discountBaht: 30,
      });
      expect(approvedPo.status).toBe("OPEN");
      expect(approvedPo.approvedById).toBe("test-admin");
      expect(approvedPo.approvedAt).not.toBeNull();

      const orderAfterApprove = await db.order.findUniqueOrThrow({
        where: { id: order.id },
        include: { items: true },
      });
      expect(orderAfterApprove.status).toBe("PENDING_PAYMENT");
      expect(orderAfterApprove.expiresAt).not.toBeNull();
      // 5 * 150 = 750 subtotal + 80 shipping - 30 discount = 800
      expect(orderAfterApprove.subtotalBaht).toBe(750);
      expect(orderAfterApprove.shippingBaht).toBe(80);
      expect(orderAfterApprove.discountBaht).toBe(30);
      expect(orderAfterApprove.totalBaht).toBe(800);
      expect(orderAfterApprove.items[0]?.unitPriceBaht).toBe(150);
      expect(orderAfterApprove.items[0]?.lineTotalBaht).toBe(750);

      // Now payment QR is generated and customer submits slip + admin approves slip -> PAID
      const payAfterApprove = await getOrderPaymentDetail(order.orderNo);
      expect(payAfterApprove?.qrDataUrl).toMatch(/^data:image\/png;base64,/);

      const slip = await submitOrderSlip(order.orderNo, {
        slipBase64: `data:image/png;base64,VALID-SLIP-${order.orderNo}`,
        autoVerifyDemo: false,
      });
      await reviewOrderSlip(
        order.orderNo,
        { paymentId: slip.payment.id, decision: "APPROVE", rejectReason: "" },
        "test-admin"
      );

      // Stock deducted only what was available (2 -> 0, never negative), stockDeducted still false
      const stockAfterPaid = (await db.product.findUniqueOrThrow({ where: { id: kp.id } })).stockQty;
      expect(stockAfterPaid).toBe(0);
      const orderAfterPaid = await db.order.findUniqueOrThrow({ where: { id: order.id } });
      expect(orderAfterPaid.status).toBe("PAID");
      expect(orderAfterPaid.stockDeducted).toBe(false);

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
          items: [{ purchaseOrderItemId: approvedPo.items[0]!.id, receivedQty: 4 }],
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

  it("handles bundle shortages, reject PO -> cancel order, and order cancel -> PO sync", async () => {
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

      // 1) Bundle out-of-stock -> Auto-PO for child SKU only, then Admin rejects PO
      const o1 = await createOrder({
        items: [{ productId: bundle.id, quantity: 2 }],
        customerName: "ทดสอบ ปฏิเสธ",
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
      createdPoIds.push(o1.autoPurchaseOrder!.id);

      const po1 = await getPurchaseOrderById(o1.autoPurchaseOrder!.id, true);
      expect(po1?.items.some((i) => i.productId === firstChildId && i.orderedQty === 2)).toBe(true);

      const rejected = await rejectPurchaseOrder(po1!.id, "วัตถุดิบหมดชั่วคราว", "test-admin");
      expect(rejected.status).toBe("CANCELLED");
      expect(rejected.note).toContain("วัตถุดิบหมดชั่วคราว");
      const o1After = await db.order.findUniqueOrThrow({ where: { id: o1.id } });
      expect(o1After.status).toBe("CANCELLED");

      // 2) Cancel order while PO is PENDING_APPROVAL -> PO auto-cancelled
      const o2 = await createOrder({
        items: [{ productId: bundle.id, quantity: 1 }],
        customerName: "ทดสอบ ยกเลิกก่อนอนุมัติ",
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
      createdOrderIds.push(o2.id);
      createdOrderNos.push(o2.orderNo);
      createdPoIds.push(o2.autoPurchaseOrder!.id);

      const res2 = await updateOrderByAdmin(o2.orderNo, { status: "CANCELLED", note: "ลูกค้าเปลี่ยนใจ" }, "test-admin");
      expect(res2.warning).toBeNull();
      const po2After = await db.purchaseOrder.findUniqueOrThrow({ where: { id: o2.autoPurchaseOrder!.id } });
      expect(po2After.status).toBe("CANCELLED");

      // 3) Cancel order AFTER PO is OPEN -> PO stays OPEN + returns warning
      const o3 = await createOrder({
        items: [{ productId: bundle.id, quantity: 1 }],
        customerName: "ทดสอบ ยกเลิกหลังอนุมัติ",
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
      createdOrderIds.push(o3.id);
      createdOrderNos.push(o3.orderNo);
      createdPoIds.push(o3.autoPurchaseOrder!.id);

      await approvePurchaseOrder(o3.autoPurchaseOrder!.id, "test-admin");
      const res3 = await updateOrderByAdmin(o3.orderNo, { status: "CANCELLED" }, "test-admin");
      expect(res3.warning).toContain(o3.autoPurchaseOrder!.poNo);
      const po3After = await db.purchaseOrder.findUniqueOrThrow({ where: { id: o3.autoPurchaseOrder!.id } });
      expect(po3After.status).toBe("OPEN");
    } finally {
      await db.purchaseOrder.deleteMany({ where: { id: { in: createdPoIds } } });
      await db.order.deleteMany({ where: { id: { in: createdOrderIds } } });
      await db.stockMovement.deleteMany({ where: { orderNo: { in: createdOrderNos } } });
      await db.product.update({ where: { id: firstChildId }, data: { stockQty: origChildStock } });
    }
  });
});
