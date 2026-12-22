import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import {
  buildAutoPoGrnReadyFlexMessage,
  buildAutoPoStaffFlexMessage,
} from "@/services/adapters/line-staff-flex";
import {
  claimPendingApprovalOrderForUser,
  sanitizeClaimOrderNo,
  upsertCustomerFromLineProfile,
} from "@/services/line-login.service";
import { handleIncomingLineImage } from "@/services/line-slip.service";
import { createOrder } from "@/services/order.service";
import { getOrderPaymentDetail } from "@/services/payment.service";

describe("LINE Auto-PO staff Flex cards, pending-approval slip guard, and guest order LINE claim", () => {
  it("builds staff Flex cards for Auto-PO approval and GRN ready-to-pack notifications", () => {
    const staffFlex = buildAutoPoStaffFlexMessage({
      poNo: "PO-202611-0099",
      orderNo: "SB261129-ABCD",
      customerName: "สมหญิง ใจดี",
      customerPhone: "0812345678",
      totalBaht: 540,
      items: [
        { sku: "SB-KP", name: "หมูพอร์คชอป", qty: 3 },
        { sku: "SB-CHK", name: "อกไก่คลีน", qty: 5 },
      ],
      approveUrl: "https://steakboss.odmfood.online/admin/purchase-orders/po-1",
      ordersUrl: "https://steakboss.odmfood.online/admin/orders?q=SB261129-ABCD",
    });
    const rawStaff = JSON.stringify(staffFlex);
    expect(staffFlex.type).toBe("flex");
    expect(rawStaff).toContain("PO-202611-0099");
    expect(rawStaff).toContain("SB261129-ABCD");
    expect(rawStaff).toContain("สมหญิง ใจดี");
    expect(rawStaff).toContain("SB-KP");
    expect(rawStaff).toContain("ขาด 3");
    expect(rawStaff).toContain("/admin/purchase-orders/po-1");

    const staffPaidFlex = buildAutoPoStaffFlexMessage({
      poNo: "PO-202611-0100",
      orderNo: "SB261129-PAID",
      customerName: "สมหญิง ใจดี",
      customerPhone: "0812345678",
      totalBaht: 540,
      items: [{ sku: "SB-KP", name: "หมูพอร์คชอป", qty: 3 }],
      approveUrl: "https://steakboss.odmfood.online/admin/purchase-orders/po-2",
      ordersUrl: "https://steakboss.odmfood.online/admin/orders?q=SB261129-PAID",
      mode: "OPEN_AFTER_PAID",
    });
    const rawPaidStaff = JSON.stringify(staffPaidFlex);
    expect(rawPaidStaff).toContain("AUTO-PO สั่งผลิต (ลูกค้าชำระเงินแล้ว)");
    expect(rawPaidStaff).toContain("เปิดใบ PO เพื่อสั่งโรงงาน / รับเข้า");

    const grnFlex = buildAutoPoGrnReadyFlexMessage({
      receiptNo: "GRN-202611-0010",
      poNo: "PO-202611-0099",
      orderNo: "SB261129-ABCD",
      customerName: "สมหญิง ใจดี",
      orderStatusLabel: "ชำระเงินแล้ว",
      isPaid: true,
      ordersUrl: "https://steakboss.odmfood.online/admin/orders?q=SB261129-ABCD",
    });
    const rawGrn = JSON.stringify(grnFlex);
    expect(grnFlex.type).toBe("flex");
    expect(rawGrn).toContain("GRN-202611-0010");
    expect(rawGrn).toContain("พร้อมแพ็คจัดส่งทันที");
    expect(rawGrn).toContain("/admin/orders?q=SB261129-ABCD");
  });

  it("warns LINE customer sending image during PENDING_APPROVAL and safely claims guest PENDING_APPROVAL order on LINE login", async () => {
    const stamp = Date.now();
    const kp = await db.product.findUniqueOrThrow({ where: { slug: "pork-chop-kp" } });
    const origStock = kp.stockQty;
    const tmpUploadDir = await fs.mkdtemp(path.join(os.tmpdir(), "sb-line-autopo-"));
    const lineId1 = `U_AUTOPO_1_${stamp}`;
    const lineId2 = `U_AUTOPO_2_${stamp}`;
    const userIds: string[] = [];
    const orderIds: string[] = [];
    const poIds: string[] = [];

    try {
      await db.product.update({ where: { id: kp.id }, data: { stockQty: 0 } });

      const user1 = await upsertCustomerFromLineProfile({
        userId: lineId1,
        displayName: "ลูกค้าพรีออเดอร์ 1",
      });
      const user2 = await upsertCustomerFromLineProfile({
        userId: lineId2,
        displayName: "ลูกค้าพรีออเดอร์ 2",
      });
      userIds.push(user1.id, user2.id);

      // 1) Seed legacy guest PENDING_APPROVAL order to verify backward-compatible claim & slip guard
      const guestOrder = await createOrder({
        items: [{ productId: kp.id, quantity: 2 }],
        customerName: "ลูกค้าเว็บ เกสต์",
        customerPhone: `08${String(stamp).slice(-8)}`,
        customerEmail: "",
        deliveryMethod: "FACTORY_PICKUP",
        postalCode: "",
        addressText: "",
        paymentMethod: "PROMPTPAY",
        couponCode: "",
        note: "",
        channel: "WEB",
      });
      orderIds.push(guestOrder.id);
      expect(guestOrder.status).toBe("PENDING_PAYMENT");
      await db.order.update({
        where: { id: guestOrder.id },
        data: { status: "PENDING_APPROVAL", expiresAt: null },
      });

      const payBefore = await getOrderPaymentDetail(guestOrder.orderNo);
      expect(payBefore?.hasLineLinked).toBe(false);

      // Sanitizer rejects invalid orderNo formats
      expect(sanitizeClaimOrderNo("INVALID")).toBeNull();
      expect(sanitizeClaimOrderNo(guestOrder.orderNo)).toBe(guestOrder.orderNo);

      // Claim guest PENDING_APPROVAL order for user1 succeeds
      const claimed = await claimPendingApprovalOrderForUser(guestOrder.orderNo, user1.id);
      expect(claimed).toBe(true);

      const payAfter = await getOrderPaymentDetail(guestOrder.orderNo);
      expect(payAfter?.hasLineLinked).toBe(true);

      // Hijack attempt by user2 on already-claimed order MUST fail
      const hijack = await claimPendingApprovalOrderForUser(guestOrder.orderNo, user2.id);
      expect(hijack).toBe(false);

      // 2) Customer sends an image in LINE chat while order is still PENDING_APPROVAL
      const sampleImg = await sharp({
        create: { width: 200, height: 200, channels: 3, background: { r: 230, g: 230, b: 230 } },
      })
        .jpeg({ quality: 80 })
        .toBuffer();

      const imgRes = await handleIncomingLineImage({
        lineUserId: lineId1,
        customerName: user1.name,
        userId: user1.id,
        messageId: `msg-pend-${stamp}`,
        downloadFn: async () => ({ buffer: sampleImg, contentType: "image/jpeg" }),
        uploadDir: tmpUploadDir,
      });
      expect(imgRes.orderNo).toBe(guestOrder.orderNo);
      expect(imgRes.orderStatus).toBe("PENDING_APPROVAL");
      expect(imgRes.reply).toContain("ยังไม่ต้องโอนเงิน");
      expect(imgRes.reply).toContain(guestOrder.orderNo);
    } finally {
      await fs.rm(tmpUploadDir, { recursive: true, force: true });
      await db.purchaseOrder.deleteMany({ where: { id: { in: poIds } } });
      await db.order.deleteMany({ where: { id: { in: orderIds } } });
      await db.chatThread.deleteMany({ where: { externalId: { in: [lineId1, lineId2] } } });
      await db.user.deleteMany({ where: { id: { in: userIds } } });
      await db.product.update({ where: { id: kp.id }, data: { stockQty: origStock } });
    }
  });
});
