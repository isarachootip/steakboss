import { db } from "@/lib/db";
import {
  INCOME_CATEGORY_LABELS,
  isIncomeCategory,
  type IncomeCategory,
} from "@/domain/cashflow";
import { roundBaht } from "@/domain/money";
import type { CreateOperatingIncomeInput } from "@/schemas/income.schema";

export interface OperatingIncomeDto {
  id: string;
  incomeDate: string;
  category: IncomeCategory;
  categoryLabel: string;
  title: string;
  payerName: string;
  amountBaht: number;
  referenceNo: string;
  note: string;
  createdByName: string;
  createdAt: string;
}

export function mapOperatingIncome(row: {
  id: string;
  incomeDate: Date;
  category: string;
  title: string;
  payerName: string;
  amountBaht: number;
  referenceNo: string;
  note: string;
  createdByName: string;
  createdAt: Date;
}): OperatingIncomeDto {
  const category: IncomeCategory = isIncomeCategory(row.category)
    ? row.category
    : "OTHER";
  return {
    id: row.id,
    incomeDate: row.incomeDate.toISOString(),
    category,
    categoryLabel: INCOME_CATEGORY_LABELS[category],
    title: row.title,
    payerName: row.payerName,
    amountBaht: roundBaht(row.amountBaht),
    referenceNo: row.referenceNo,
    note: row.note,
    createdByName: row.createdByName,
    createdAt: row.createdAt.toISOString(),
  };
}

export async function createOperatingIncome(
  input: CreateOperatingIncomeInput,
  actor: { userId: string; name: string; dcId?: string | null }
): Promise<OperatingIncomeDto> {
  const created = await db.operatingIncome.create({
    data: {
      dcId: actor.dcId ?? null,
      incomeDate: input.incomeDate,
      category: input.category,
      title: input.title,
      payerName: input.payerName,
      amountBaht: input.amountBaht,
      referenceNo: input.referenceNo,
      note: input.note,
      createdById: actor.userId,
      createdByName: actor.name,
    },
  });
  return mapOperatingIncome(created);
}

export async function deleteOperatingIncome(id: string, dcScope?: string): Promise<void> {
  const existing = await db.operatingIncome.findUnique({ where: { id } });
  if (!existing) throw new Error("ไม่พบรายการรายรับนี้");
  if (dcScope && existing.dcId !== dcScope) {
    throw new Error("ไม่มีสิทธิ์ลบรายการรายรับของศูนย์กระจายสินค้าอื่น");
  }
  await db.operatingIncome.delete({ where: { id } });
}
