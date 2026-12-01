import { z } from "zod";

const STAFF_DEFAULT_DOMAIN = "steakboss.local";
const STAFF_USERNAME_RE = /^[a-z0-9._-]{2,64}$/;

export function normalizeStaffLoginIdentifier(raw: string): string {
  const cleaned = raw.trim().toLowerCase();
  if (!cleaned.includes("@") && STAFF_USERNAME_RE.test(cleaned)) {
    return `${cleaned}@${STAFF_DEFAULT_DOMAIN}`;
  }
  return cleaned;
}

export const staffLoginSchema = z.object({
  mode: z.literal("staff", {
    errorMap: () => ({
      message: "ลูกค้ากรุณาเข้าสู่ระบบด้วย LINE Login ส่วนพนักงานใช้อีเมลและรหัสผ่าน",
    }),
  }),
  email: z
    .string()
    .transform(normalizeStaffLoginIdentifier)
    .pipe(z.string().email("รูปแบบอีเมลหรือชื่อผู้ใช้ไม่ถูกต้อง")),
  password: z.string().min(4, "กรุณากรอกรหัสผ่าน"),
});

export const loginRequestSchema = staffLoginSchema;
