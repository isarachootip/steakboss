import type { PrismaClient } from "@prisma/client";
import { db } from "@/lib/db";
import { hashPassword } from "@/lib/auth/password";
import type {
  NormalizedLoginIdentifier,
  RegisterCustomerInput,
} from "@/schemas/auth.schema";

export async function findUserByLoginIdentifier(
  normalized: NormalizedLoginIdentifier,
  client: PrismaClient = db
) {
  if (normalized.kind === "phone") {
    return client.user.findUnique({ where: { phone: normalized.value } });
  }
  return client.user.findUnique({ where: { email: normalized.value } });
}

export async function registerCustomerAccount(
  input: RegisterCustomerInput,
  client: PrismaClient = db
) {
  const existingPhone = await client.user.findUnique({
    where: { phone: input.phone },
    select: { id: true, passwordHash: true, isActive: true },
  });
  if (existingPhone) {
    throw new Error(
      existingPhone.passwordHash
        ? "เบอร์โทรศัพท์นี้มีบัญชีผู้ใช้งานแล้ว กรุณาเข้าสู่ระบบ"
        : "เบอร์โทรศัพท์นี้เคยผูกกับบัญชี LINE แล้ว กรุณาเข้าสู่ระบบด้วย LINE"
    );
  }

  if (input.email) {
    const existingEmail = await client.user.findUnique({
      where: { email: input.email },
      select: { id: true },
    });
    if (existingEmail) {
      throw new Error("อีเมลนี้ถูกใช้งานในระบบแล้ว กรุณาเข้าสู่ระบบ");
    }
  }

  return client.user.create({
    data: {
      name: input.name,
      phone: input.phone,
      email: input.email ?? null,
      role: "CUSTOMER",
      isActive: true,
      passwordHash: hashPassword(input.password),
    },
    select: {
      id: true,
      name: true,
      role: true,
      email: true,
      phone: true,
      dcId: true,
      factoryId: true,
    },
  });
}
