import type { PrismaClient } from "@prisma/client";
import { db } from "@/lib/db";
import {
  computeNextCycleWindow,
  evaluateAnnualQuota,
} from "@/domain/sales-agent";
import { computeAgentDeliveredCycleVolume } from "./sales-agent.service";
import { pushLineMessage } from "./adapters/line.adapter";

export interface SaCycleCheckSummary {
  checkedCount: number;
  renewedCount: number;
  expiredCount: number;
  remindedCount: number;
}

const REMINDER_COOLDOWN_MS = 6 * 86_400_000; // Avoid sending duplicate reminders within 6 days

/**
 * Evaluates all ACTIVE Sales Agents against their 2,000 THB / 365-day anniversary quota:
 * - >= 2,000 THB when cycle ends -> automatically renew +365 days
 * - < 2,000 THB when cycle ends -> mark EXPIRED, unbind customers back to DC, void PENDING commissions,
 *   while preserving ELIGIBLE commissions from orders DELIVERED before expiry!
 * - 30D / 7D before expiry if < quota -> push LINE reminder
 */
export async function processSalesAgentCycles(
  now: Date = new Date(),
  client: PrismaClient = db
): Promise<SaCycleCheckSummary> {
  const activeAgents = await client.salesAgent.findMany({
    where: { status: "ACTIVE" },
    include: {
      user: { select: { id: true, name: true, lineUserId: true } },
    },
  });

  let renewedCount = 0;
  let expiredCount = 0;
  let remindedCount = 0;

  for (const agent of activeAgents) {
    const deliveredVolume = await computeAgentDeliveredCycleVolume(agent, client);
    const evalRes = evaluateAnnualQuota({
      deliveredVolumeBaht: deliveredVolume,
      quotaBaht: agent.annualQuotaBaht,
      cycleEndsAt: agent.cycleEndsAt,
      now,
    });

    if (evalRes.shouldRenew) {
      const next = computeNextCycleWindow(agent.cycleEndsAt);
      await client.salesAgent.update({
        where: { id: agent.id },
        data: {
          cycleStartsAt: next.cycleStartsAt,
          cycleEndsAt: next.cycleEndsAt,
          lastReminderAt: null,
        },
      });
      renewedCount += 1;
      if (agent.user.lineUserId) {
        await pushLineMessage(agent.user.lineUserId, [
          {
            type: "text",
            text: `ยินดีด้วยครับ! สิทธิ์ตัวแทน SA (${agent.agentCode}) ต่ออายุรอบปีใหม่เรียบร้อยแล้ว (ยอดสะสม ${evalRes.deliveredVolumeBaht.toLocaleString("th-TH")} บาท)`,
          },
        ]);
      }
      continue;
    }

    if (evalRes.shouldExpire) {
      await client.$transaction(async (tx) => {
        await tx.salesAgent.update({
          where: { id: agent.id },
          data: { status: "EXPIRED", expiredAt: now },
        });
        // Release all customers under this SA back to direct DC customers
        await tx.user.updateMany({
          where: { referredByAgentId: agent.id },
          data: { referredByAgentId: null },
        });
        // Void ONLY un-delivered PENDING commissions; keep ELIGIBLE (already DELIVERED before expiry) payable
        await tx.commissionEntry.updateMany({
          where: { agentId: agent.id, status: "PENDING" },
          data: {
            status: "VOIDED",
            voidReason: "ตัวแทน SA หมดสมาชิกภาพก่อนออเดอร์จัดส่งสำเร็จ",
          },
        });
      });
      expiredCount += 1;
      if (agent.user.lineUserId) {
        await pushLineMessage(agent.user.lineUserId, [
          {
            type: "text",
            text: `แจ้งเตือน: บัญชีตัวแทน SA (${agent.agentCode}) หมดสมาชิกภาพเนื่องจากยอดสะสมรอบปี ${evalRes.deliveredVolumeBaht.toLocaleString("th-TH")} บาท ไม่ถึงเกณฑ์ ${evalRes.quotaBaht.toLocaleString("th-TH")} บาท สิทธิ์ค่าคอมมิชชันสำหรับออเดอร์ใหม่ถูกยกเลิก (ยอดที่จัดส่งสำเร็จก่อนหมดอายุจะยังคงโอนจ่ายให้ตามรอบปกติ)`,
          },
        ]);
      }
      continue;
    }

    if (evalRes.reminderStage && agent.user.lineUserId) {
      const recentlyReminded =
        agent.lastReminderAt &&
        now.getTime() - agent.lastReminderAt.getTime() < REMINDER_COOLDOWN_MS;
      if (!recentlyReminded) {
        await client.salesAgent.update({
          where: { id: agent.id },
          data: { lastReminderAt: now },
        });
        await pushLineMessage(agent.user.lineUserId, [
          {
            type: "text",
            text: `แจ้งเตือนรักษายอด SA (${agent.agentCode}): เหลือเวลาอีก ${evalRes.daysLeft} วัน ยอดสะสมปัจจุบัน ${evalRes.deliveredVolumeBaht.toLocaleString("th-TH")} / ${evalRes.quotaBaht.toLocaleString("th-TH")} บาท (ขาดอีก ${evalRes.remainingBaht.toLocaleString("th-TH")} บาท)`,
          },
        ]);
        remindedCount += 1;
      }
    }
  }

  return {
    checkedCount: activeAgents.length,
    renewedCount,
    expiredCount,
    remindedCount,
  };
}
