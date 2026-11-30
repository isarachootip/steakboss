import { execFileSync } from "node:child_process";
import { PrismaClient } from "@prisma/client";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { listCrmCustomers } from "@/services/customer-crm.service";
import { exportMasterDataSnapshot } from "@/services/master-data-export.service";
import { importMasterDataSnapshot } from "@/services/master-data-import.service";
import {
  getSystemResetSummary,
  resetTestTransactionsAndZeroStock,
} from "@/services/system-reset.service";

function buildIsolatedPostgresUrl(baseUrl: string, schemaName: string): string {
  const url = new URL(baseUrl);
  url.searchParams.set("schema", schemaName);
  return url.toString();
}

describe("system reset (zero stock + delete test transactions, preserve customers)", () => {
  const schemaName = `test_reset_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const baseUrl =
    process.env.DATABASE_URL ??
    "postgresql://steakboss:steakboss_dev_password@localhost:5432/steakboss_ecommerce?schema=public";
  const dbUrl = buildIsolatedPostgresUrl(baseUrl, schemaName);
  let prisma: PrismaClient;

  beforeAll(() => {
    const npxBin = process.platform === "win32" ? "npx.cmd" : "npx";
    execFileSync(npxBin, ["prisma", "db", "push", "--skip-generate", "--accept-data-loss"], {
      cwd: process.cwd(),
      env: { ...process.env, DATABASE_URL: dbUrl },
      stdio: "pipe",
      shell: process.platform === "win32",
    });
    prisma = new PrismaClient({ datasources: { db: { url: dbUrl } } });
  });

  afterAll(async () => {
    if (prisma) {
      await prisma.$executeRawUnsafe(`DROP SCHEMA IF EXISTS "${schemaName}" CASCADE`);
      await prisma.$disconnect();
    }
  });

  it("zeros all product stock, deletes all test transactions & chats, backfills guest customers, and keeps all customers visible in CRM", async () => {
    const cat = await prisma.category.create({
      data: { slug: "pork", name: "หมู", sortOrder: 1 },
    });
    const prod = await prisma.product.create({
      data: {
        slug: "pork-chop-kp",
        sku: "SB-KP",
        name: "พอร์คชอป KP",
        subtitle: "หมักพริกไทยดำ",
        description: "อร่อย",
        categoryId: cat.id,
        weightGrams: 180,
        priceBaht: 65,
        wholesalePriceBaht: 52,
        costBaht: 39,
        stockQty: 50,
        platedImgUrl: "/images/a.jpg",
        packImgUrl: "/images/b.jpg",
      },
    });
    const coupon = await prisma.coupon.create({
      data: {
        code: "BOSS50",
        type: "FIXED",
        value: 50,
        minSubtotal: 300,
        usedCount: 7,
        isActive: true,
      },
    });
    const owner = await prisma.user.create({
      data: { email: "owner@test.local", name: "เจ้าของร้าน", role: "OWNER" },
    });
    const registeredCustomer = await prisma.user.create({
      data: {
        name: "คุณลูกค้า LINE",
        phone: "0811111111",
        lineUserId: "U_LINE_123",
        role: "CUSTOMER",
        addresses: {
          create: {
            recipientName: "คุณลูกค้า LINE",
            phone: "0811111111",
            addressLine: "100 สุขุมวิท",
            postalCode: "10110",
            isDefault: true,
          },
        },
      },
    });
    const wholesaleCustomer = await prisma.user.create({
      data: {
        name: "ร้านขายส่ง ABC",
        phone: "0822222222",
        email: "whole@test.local",
        role: "WHOLESALE",
      },
    });

    // Order from registered customer + Payment + Event + StockMovement
    const order1 = await prisma.order.create({
      data: {
        orderNo: "SB-TEST-001",
        userId: registeredCustomer.id,
        channel: "LINE",
        status: "PAID",
        customerName: registeredCustomer.name,
        customerPhone: "0811111111",
        addressText: "100 สุขุมวิท",
        postalCode: "10110",
        subtotalBaht: 130,
        totalBaht: 190,
        couponCode: coupon.code,
        items: {
          create: {
            productId: prod.id,
            productName: prod.name,
            unitPriceBaht: 65,
            quantity: 2,
            lineTotalBaht: 130,
          },
        },
        events: { create: { status: "PAID", note: "test paid" } },
        payments: {
          create: {
            method: "PROMPTPAY",
            status: "VERIFIED",
            amountBaht: 190,
            slipHash: "hash-test-1",
          },
        },
      },
    });

    // Guest order (userId = null) -> should be backfilled as User + Address!
    await prisma.order.create({
      data: {
        orderNo: "SB-TEST-002",
        userId: null,
        channel: "WEB",
        status: "PENDING_PAYMENT",
        customerName: "ลูกค้า Guest ทดสอบ",
        customerPhone: "089-999-8888",
        customerEmail: "guest@test.local",
        deliveryMethod: "COLD_CHAIN",
        addressText: "55 รามอินทรา",
        postalCode: "10220",
        subtotalBaht: 65,
        totalBaht: 125,
        items: {
          create: {
            productId: prod.id,
            productName: prod.name,
            unitPriceBaht: 65,
            quantity: 1,
            lineTotalBaht: 65,
          },
        },
      },
    });

    // PO + GRN + StockMovement + ChatThread/ChatMessage
    const po = await prisma.purchaseOrder.create({
      data: {
        poNo: "PO-TEST-001",
        status: "RECEIVED",
        expectedDate: new Date(),
        createdById: owner.id,
        sourceOrderId: order1.id,
        items: {
          create: {
            productId: prod.id,
            skuSnapshot: prod.sku,
            productNameSnapshot: prod.name,
            orderedQty: 10,
            receivedQty: 10,
            unitCostBaht: 39,
            lineTotalBaht: 390,
          },
        },
      },
      include: { items: true },
    });
    await prisma.goodsReceipt.create({
      data: {
        receiptNo: "GRN-TEST-001",
        purchaseOrderId: po.id,
        receivedById: owner.id,
        items: {
          create: {
            purchaseOrderItemId: po.items[0]!.id,
            productId: prod.id,
            skuSnapshot: prod.sku,
            receivedQty: 10,
            unitCostBaht: 39,
          },
        },
      },
    });
    await prisma.stockMovement.create({
      data: {
        productId: prod.id,
        deltaQty: 10,
        type: "RESTOCK",
        reason: "test receipt",
        purchaseOrderNo: po.poNo,
      },
    });
    await prisma.chatThread.create({
      data: {
        channel: "LINE",
        externalId: "U_LINE_123",
        customerName: registeredCustomer.name,
        userId: registeredCustomer.id,
        messages: {
          create: [{ sender: "CUSTOMER", content: "สวัสดีครับ" }],
        },
      },
    });

    const summaryBefore = await getSystemResetSummary(prisma);
    expect(summaryBefore.orders).toBe(2);
    expect(summaryBefore.purchaseOrders).toBe(1);
    expect(summaryBefore.goodsReceipts).toBe(1);
    expect(summaryBefore.stockMovements).toBe(1);
    expect(summaryBefore.chatThreads).toBe(1);
    expect(summaryBefore.productsWithStock).toBe(1);
    expect(summaryBefore.customers).toBe(2);

    const result = await resetTestTransactionsAndZeroStock({ includeChats: true }, prisma);

    expect(result.backfilledCustomers).toBe(1);
    expect(result.zeroedProducts).toBe(1);
    expect(result.deletedOrders).toBe(2);
    expect(result.deletedPayments).toBe(1);
    expect(result.deletedPurchaseOrders).toBe(1);
    expect(result.deletedGoodsReceipts).toBe(1);
    expect(result.deletedStockMovements).toBe(1);
    expect(result.deletedChatThreads).toBe(1);
    expect(result.deletedChatMessages).toBe(1);
    expect(result.preservedCustomers).toBe(3);

    // Verify stock is 0 and coupon usedCount is 0
    const updatedProd = await prisma.product.findUniqueOrThrow({ where: { id: prod.id } });
    expect(updatedProd.stockQty).toBe(0);
    const updatedCoupon = await prisma.coupon.findUniqueOrThrow({ where: { id: coupon.id } });
    expect(updatedCoupon.usedCount).toBe(0);

    // Verify all transaction tables are empty
    expect(await prisma.order.count()).toBe(0);
    expect(await prisma.orderItem.count()).toBe(0);
    expect(await prisma.orderEvent.count()).toBe(0);
    expect(await prisma.payment.count()).toBe(0);
    expect(await prisma.purchaseOrder.count()).toBe(0);
    expect(await prisma.purchaseOrderItem.count()).toBe(0);
    expect(await prisma.goodsReceipt.count()).toBe(0);
    expect(await prisma.goodsReceiptItem.count()).toBe(0);
    expect(await prisma.stockMovement.count()).toBe(0);
    expect(await prisma.chatThread.count()).toBe(0);
    expect(await prisma.chatMessage.count()).toBe(0);

    // Verify staff + all 3 customers (LINE, WHOLESALE, backfilled Guest) remain intact
    expect(await prisma.user.findUnique({ where: { id: owner.id } })).not.toBeNull();
    expect(await prisma.user.findUnique({ where: { id: registeredCustomer.id } })).not.toBeNull();
    expect(await prisma.user.findUnique({ where: { id: wholesaleCustomer.id } })).not.toBeNull();
    const guestUser = await prisma.user.findUnique({
      where: { phone: "0899998888" },
      include: { addresses: true },
    });
    expect(guestUser).not.toBeNull();
    expect(guestUser?.name).toBe("ลูกค้า Guest ทดสอบ");
    expect(guestUser?.addresses).toHaveLength(1);
    expect(guestUser?.addresses[0]?.addressLine).toBe("55 รามอินทรา");

    // Verify CRM list still shows all 3 customers even with 0 orders
    const crm = await listCrmCustomers(prisma);
    expect(crm).toHaveLength(3);
    expect(crm.map((c) => c.phone).sort()).toEqual(["0811111111", "0822222222", "0899998888"]);
    const lineCrm = crm.find((c) => c.phone === "0811111111");
    expect(lineCrm?.hasLine).toBe(true);
    expect(lineCrm?.orderCount).toBe(0);
    expect(lineCrm?.totalSpentBaht).toBe(0);

    // Verify Master Data export & idempotent import round-trip
    const snapshot = await exportMasterDataSnapshot(prisma);
    expect(snapshot.products).toHaveLength(1);
    expect(snapshot.users).toHaveLength(4); // 1 owner + 3 customers
    const imported = await importMasterDataSnapshot(snapshot, { zeroStock: true }, prisma);
    expect(imported.products).toBe(1);
    expect(imported.users).toBe(4);
    expect(await prisma.user.count()).toBe(4);
  });
});
