import { z } from "zod";
import { normalizePhone } from "@/domain/order";

const STAFF_DEFAULT_DOMAIN = "steakboss.local";
const STAFF_USERNAME_RE = /^[a-z0-9._-]{2,64}$/;
const PHONE_CANDIDATE_RE = /^[+\d\s()-]{9,20}$/;

export interface NormalizedLoginIdentifier {
  kind: "email" | "phone";
  value: string;
}

export function normalizeStaffLoginIdentifier(raw: string): string {
  const cleaned = raw.trim().toLowerCase();
  if (!cleaned.includes("@") && STAFF_USERNAME_RE.test(cleaned)) {
    return `${cleaned}@${STAFF_DEFAULT_DOMAIN}`;
  }
  return cleaned;
}

export function normalizeLoginIdentifier(raw: string): NormalizedLoginIdentifier | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  if (PHONE_CANDIDATE_RE.test(trimmed)) {
    const phone = normalizePhone(trimmed);
    if (/^0\d{8,9}$/.test(phone)) {
      return { kind: "phone", value: phone };
    }
  }

  const email = normalizeStaffLoginIdentifier(trimmed);
  if (z.string().email().safeParse(email).success) {
    return { kind: "email", value: email };
  }
  return null;
}

export const loginRequestSchema = z
  .object({
    mode: z.enum(["staff", "customer"]).optional().default("staff"),
    identifier: z.string().trim().min(1).max(120).optional(),
    email: z.string().trim().min(1).max(120).optional(),
    password: z.string().min(4, "กรุณากรอกรหัสผ่าน"),
  })
  .transform((data) => {
    const rawIdentifier = (data.identifier ?? data.email ?? "").trim();
    const normalized = normalizeLoginIdentifier(rawIdentifier);
    return {
      mode: data.mode,
      rawIdentifier,
      email: normalized?.kind === "email" ? normalized.value : undefined,
      phone: normalized?.kind === "phone" ? normalized.value : undefined,
      normalized,
      password: data.password,
    };
  })
  .superRefine((data, ctx) => {
    if (!data.rawIdentifier) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["identifier"],
        message: "กรุณากรอกอีเมล เบอร์โทร หรือชื่อผู้ใช้",
      });
      return;
    }
    if (!data.normalized) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["identifier"],
        message: "รูปแบบอีเมล เบอร์โทร หรือชื่อผู้ใช้ไม่ถูกต้อง",
      });
    }
  });

export const registerCustomerSchema = z.object({
  name: z.string().trim().min(2, "กรุณากรอกชื่อ-นามสกุลอย่างน้อย 2 ตัวอักษร").max(120),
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
    .max(100, "รหัสผ่านยาวเกินไป"),
});

export type LoginRequestInput = z.infer<typeof loginRequestSchema>;
export type RegisterCustomerInput = z.infer<typeof registerCustomerSchema>;
