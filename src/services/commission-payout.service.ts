import type { Prisma, PrismaClient } from "@prisma/client";
import { db } from "@/lib/db";
import { roundBaht } from "@/domain/money";
import { extractNextSequence, getYearMonthStamp } from "@/domain/purchase-order";
import { formatPayoutNo } from "@/domain/sales-agent";
import type {
  CreatePayoutBatchInput,
  MarkPayoutPaidInput,
} from "@/schemas/sales-agent.schema";
import { pushLineMessage } from "./adapters/line.adapter";

type DbOrTx = PrismaClient | Prisma.TransactionClient;

async function generateNextPayoutNo(tx: DbOrTx): Promise<string> {
  const ym = getYearMonthStamp();
  const prefix = `PAY-${ym}-`;
  const latest = await tx.commissionPayout.findFirst({
    where: { payoutNo: { startsWith: prefix } },
    orderBy: { payoutNo: "desc" },
    select: { payoutNo: true },
  });
  const seq = extractNextSequence(latest?.payoutNo, prefix);
  return formatPayoutNo(ym, seq);
}

export async function createPayoutBatches(
  input: CreatePayoutBatchInput & { dcId: string },
  client: PrismaClient = db
) {
  return client.$transaction(async (tx) => {
    const eligibleEntries = await tx.commissionEntry.findMany({
      where: {
        dcId: input.dcId,
        status: "ELIGIBLE",
        payoutId: null,
        ...(input.agentId ? { agentId: input.agentId } : {}),
      },
      orderBy: { deliveredAt: "asc" },
    });
    if (eligibleEntries.length === 0) {
      throw new Error("ไม่มีรายการค่าคอมมิชชันที่พร้อมตัดรอบจ่ายใน DC นี้");
    }

    const byAgent = new Map<string, typeof eligibleEntries>();
    for (const entry of eligibleEntries) {
      const list = byAgent.get(entry.agentId) ?? [];
      list.push(entry);
      byAgent.set(entry.agentId, list);
    }

    const createdPayouts = [];
    for (const [agentId, entries] of byAgent.entries()) {
      const payoutNo = await generateNextPayoutNo(tx);
      const totalAmountBaht = roundBaht(
        entries.reduce((sum, e) => sum + e.commissionBaht, 0)
      );
      const payout = await tx.commissionPayout.create({
        data: {
          payoutNo,
          dcId: input.dcId,
          agentId,
          periodLabel: input.periodLabel,
          entryCount: entries.length,
          totalAmountBaht,
          status: "DRAFT",
          note: input.note,
        },
      });
      await tx.commissionEntry.updateMany({
        where: { id: { in: entries.map((e) => e.id) } },
        data: { payoutId: payout.id },
      });
      createdPayouts.push(payout);
    }
    return createdPayouts;
  });
}

export async function markPayoutPaid(
  payoutId: string,
  input: MarkPayoutPaidInput,
  actor: { userId: string; name: string },
  client: PrismaClient = db
) {
  const paidResult = await client.$transaction(async (tx) => {
    const payout = await tx.commissionPayout.findUnique({
      where: { id: payoutId },
      include: {
        agent: { include: { user: { select: { name: true, lineUserId: true } } } },
        dc: { select: { name: true } },
      },
    });
    if (!payout) throw new Error("ไม่พบรอบจ่ายค่าคอมมิชชันนี้");
    if (payout.status === "PAID") throw new Error("รอบจ่ายนี้ถูกยืนยันการโอนเงินไปแล้ว");
    if (payout.status === "CANCELLED") throw new Error("ไม่สามารถยืนยันรอบจ่ายที่ถูกยกเลิกแล้ว");

    const now = new Date();
    const expense = await tx.operatingExpense.create({
      data: {
        dcId: payout.dcId,
        expenseDate: now,
        category: "COMMISSION",
        title: `ค่าคอมมิชชัน SA ${payout.agent.agentCode} (${payout.periodLabel})`,
        vendorName: payout.agent.user.name,
        amountBaht: payout.totalAmountBaht,
        receiptNo: payout.payoutNo,
        note: input.transferRef ? `Ref: ${input.transferRef}` : input.note ?? payout.note,
        createdById: actor.userId,
        createdByName: actor.name,
      },
    });

    await tx.commissionEntry.updateMany({
      where: { payoutId: payout.id, status: "ELIGIBLE" },
      data: { status: "PAID" },
    });

    const updated = await tx.commissionPayout.update({
      where: { id: payout.id },
      data: {
        status: "PAID",
        slipUrl: input.slipUrl,
        transferRef: input.transferRef,
        ...(input.note !== undefined ? { note: input.note } : {}),
        paidById: actor.userId,
        paidAt: now,
        expenseId: expense.id,
      },
    });

    return {
      payout: updated,
      expenseId: expense.id,
      lineUserId: payout.agent.user.lineUserId,
      agentCode: payout.agent.agentCode,
      dcName: payout.dc.name,
    };
  });

  if (paidResult.lineUserId) {
    await pushLineMessage(paidResult.lineUserId, [
      {
        type: "text",
        text: `โอนค่าคอมมิชชันเรียบร้อยแล้ว! (${paidResult.payout.payoutNo})\nรอบ: ${paidResult.payout.periodLabel}\nจำนวนเงิน: ${paidResult.payout.totalAmountBaht.toLocaleString("th-TH", { minimumFractionDigits: 2 })} บาท\nจาก: ${paidResult.dcName}`,
      },
    ]);
  }
  return paidResult;
}

export async function listPayoutsForAdmin(dcId?: string, client: PrismaClient = db) {
  return client.commissionPayout.findMany({
    where: dcId ? { dcId } : undefined,
    include: {
      dc: { select: { id: true, code: true, name: true } },
      agent: {
        select: {
          id: true,
          agentCode: true,
          bankName: true,
          bankAccountNo: true,
          bankAccountName: true,
          promptpayId: true,
          user: { select: { name: true, phone: true } },
        },
      },
    },
    orderBy: [{ status: "asc" }, { createdAt: "desc" }],
    take: 100,
  });
}
