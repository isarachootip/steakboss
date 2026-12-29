import type { PrismaClient } from "@prisma/client";
import { z } from "zod";
import { db } from "@/lib/db";
import { hashPassword } from "@/lib/auth/password";
import { normalizePhone } from "@/domain/order";

export const createCrmCustomerSchema = z.object({
  name: z.string().trim().min(2, "กรุณากรอกชื่อลูกค้าอย่างน้อย 2 ตัวอักษร").max(120),
  phone: z
    .string()
    .trim()
    .transform((v) => normalizePhone(v))
    .refine((v) => /^0\d{8,9}$/.test(v), "กรุณากรอกเบอร์โทรศัพท์ไทย 9-10 หลัก"),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .optional()
    .or(z.literal(""))
    .refine((v) => !v || z.string().email().safeParse(v).success, "รูปแบบอีเมลไม่ถูกต้อง")
    .transform((v) => (v ? v : undefined)),
  password: z
    .string()
    .min(6, "รหัสผ่านต้องมีอย่างน้อย 6 ตัวอักษร")
    .max(100)
    .optional()
    .or(z.literal(""))
    .transform((v) => (v ? v : undefined)),
  canBuyWholesale: z.boolean().optional().default(false),
  referredByAgentId: z
    .string()
    .trim()
    .optional()
    .nullable()
    .transform((v) => (v && v.length > 0 ? v : null)),
  addressLine: z.string().trim().max(300).optional().default(""),
  postalCode: z.string().trim().max(10).optional().default(""),
});

export type CreateCrmCustomerInput = z.infer<typeof createCrmCustomerSchema>;

export async function createCrmCustomer(
  input: CreateCrmCustomerInput,
  dcScope?: string,
  client: PrismaClient = db
) {
  const dupPhone = await client.user.findUnique({
    where: { phone: input.phone },
    select: { id: true },
  });
  if (dupPhone) {
    throw new Error(`เบอร์โทร ${input.phone} มีบัญชีผู้ใช้งานในระบบแล้ว`);
  }

  if (input.email) {
    const dupEmail = await client.user.findUnique({
      where: { email: input.email },
      select: { id: true },
    });
    if (dupEmail) {
      throw new Error(`อีเมล ${input.email} ถูกใช้งานโดยบัญชีอื่นแล้ว`);
    }
  }

  let agentDcId: string | null = null;
  if (input.referredByAgentId) {
    const agent = await client.salesAgent.findUnique({
      where: { id: input.referredByAgentId },
      select: { id: true, dcId: true, status: true },
    });
    if (!agent || agent.status !== "ACTIVE") {
      throw new Error("ไม่พบตัวแทน SA ที่ใช้งานอยู่");
    }
    if (dcScope && agent.dcId !== dcScope) {
      throw new Error("ไม่สามารถผูกตัวแทน SA ของศูนย์กระจายสินค้าอื่นได้");
    }
    agentDcId = agent.dcId;
  }

  const now = new Date();
  const hasAddress = Boolean(input.addressLine.trim());

  const created = await client.user.create({
    data: {
      name: input.name,
      phone: input.phone,
      email: input.email ?? null,
      role: "CUSTOMER",
      isActive: true,
      canBuyWholesale: Boolean(input.canBuyWholesale),
      dcId: dcScope ?? agentDcId ?? null,
      referredByAgentId: input.referredByAgentId ?? null,
      referredAt: input.referredByAgentId ? now : null,
      passwordHash: input.password ? hashPassword(input.password) : null,
      ...(hasAddress
        ? {
            addresses: {
              create: {
                label: "ที่อยู่หลัก",
                recipientName: input.name,
                phone: input.phone,
                addressLine: input.addressLine.trim(),
                postalCode: input.postalCode.trim(),
                isDefault: true,
              },
            },
          }
        : {}),
    },
    include: {
      referredByAgent: {
        select: {
          id: true,
          agentCode: true,
          user: { select: { name: true } },
          dc: { select: { code: true } },
        },
      },
    },
  });

  const addrText = hasAddress
    ? `${input.addressLine.trim()} ${input.postalCode.trim()}`.trim()
    : "";

  return {
    key: input.phone,
    userId: created.id,
    role: created.role,
    canBuyWholesale: created.canBuyWholesale,
    referredByAgentId: created.referredByAgentId ?? null,
    referredByAgent: created.referredByAgent
      ? {
          id: created.referredByAgent.id,
          agentCode: created.referredByAgent.agentCode,
          name: created.referredByAgent.user.name,
          dcCode: created.referredByAgent.dc.code,
        }
      : null,
    phone: input.phone,
    name: created.name,
    email: created.email ?? "",
    address: addrText,
    postalCode: input.postalCode.trim(),
    hasLine: false,
    orderCount: 0,
    totalSpentBaht: 0,
    lastActivityAt: created.createdAt.toISOString(),
  };
}
