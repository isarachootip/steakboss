import type { PrismaClient } from "@prisma/client";
import { db } from "@/lib/db";
import { hashPassword } from "@/lib/auth/password";
import { normalizePhone } from "@/domain/order";
import type {
  CreateFactoryInput,
  CreateFactoryStaffInput,
  UpdateFactoryInput,
  UpdateFactoryStaffInput,
} from "@/schemas/dc-factory.schema";

export async function listFactories(client: PrismaClient = db) {
  return client.factory.findMany({
    include: {
      staff: {
        where: { role: "FACTORY" },
        select: { id: true, name: true, email: true, phone: true, isActive: true },
        orderBy: { createdAt: "asc" },
      },
      _count: { select: { purchaseOrders: true } },
    },
    orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }],
  });
}

export async function createFactory(
  input: CreateFactoryInput,
  client: PrismaClient = db
) {
  return client.$transaction(async (tx) => {
    const dup = await tx.factory.findUnique({
      where: { code: input.code },
      select: { id: true },
    });
    if (dup) throw new Error(`รหัสโรงงาน ${input.code} มีอยู่แล้ว`);

    if (input.isDefault) {
      await tx.factory.updateMany({
        where: { isDefault: true },
        data: { isDefault: false },
      });
    }
    return tx.factory.create({ data: input });
  });
}

export async function updateFactory(
  id: string,
  input: UpdateFactoryInput,
  client: PrismaClient = db
) {
  const existing = await client.factory.findUnique({ where: { id } });
  if (!existing) throw new Error("ไม่พบข้อมูลโรงงาน");

  return client.$transaction(async (tx) => {
    if (input.isDefault) {
      await tx.factory.updateMany({
        where: { isDefault: true, id: { not: id } },
        data: { isDefault: false },
      });
    }
    return tx.factory.update({ where: { id }, data: input });
  });
}

export async function createFactoryStaffAccount(
  input: CreateFactoryStaffInput,
  client: PrismaClient = db
) {
  const factory = await client.factory.findUnique({
    where: { id: input.factoryId },
    select: { id: true, name: true },
  });
  if (!factory) throw new Error("ไม่พบโรงงานที่เลือก");

  const email = input.email.trim().toLowerCase();
  const existingEmail = await client.user.findUnique({
    where: { email },
    select: { id: true },
  });
  if (existingEmail) throw new Error("อีเมลนี้ถูกใช้งานในระบบแล้ว");

  const phone = input.phone?.trim() ? normalizePhone(input.phone) : null;
  if (phone) {
    const existingPhone = await client.user.findUnique({
      where: { phone },
      select: { id: true },
    });
    if (existingPhone) throw new Error("เบอร์โทรศัพท์นี้ถูกใช้งานในระบบแล้ว");
  }

  return client.user.create({
    data: {
      name: input.name,
      email,
      phone,
      role: "FACTORY",
      factoryId: factory.id,
      isActive: true,
      passwordHash: hashPassword(input.password),
    },
    select: { id: true, name: true, email: true, phone: true, role: true, factoryId: true, isActive: true },
  });
}

export async function updateFactoryStaffAccount(
  staffId: string,
  input: UpdateFactoryStaffInput,
  client: PrismaClient = db
) {
  const existing = await client.user.findUnique({
    where: { id: staffId },
    select: { id: true, role: true, phone: true },
  });
  if (!existing || existing.role !== "FACTORY") {
    throw new Error("ไม่พบบัญชีพนักงานโรงงานนี้");
  }

  let normalizedPhone: string | null | undefined;
  if (input.phone !== undefined) {
    normalizedPhone = input.phone.trim() ? normalizePhone(input.phone) : null;
    if (normalizedPhone && normalizedPhone !== existing.phone) {
      const dupPhone = await client.user.findUnique({
        where: { phone: normalizedPhone },
        select: { id: true },
      });
      if (dupPhone && dupPhone.id !== staffId) {
        throw new Error("เบอร์โทรศัพท์นี้ถูกใช้งานโดยบัญชีอื่นแล้ว");
      }
    }
  }

  return client.user.update({
    where: { id: staffId },
    data: {
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(normalizedPhone !== undefined ? { phone: normalizedPhone } : {}),
      ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
      ...(input.password ? { passwordHash: hashPassword(input.password) } : {}),
    },
    select: { id: true, name: true, email: true, phone: true, role: true, factoryId: true, isActive: true },
  });
}
