import type { Prisma } from "@prisma/client";
import { normalizePhone } from "@/domain/order";

export async function backfillGuestCustomersInTx(
  tx: Prisma.TransactionClient
): Promise<number> {
  const orders = await tx.order.findMany({
    select: {
      customerName: true,
      customerPhone: true,
      customerEmail: true,
      addressText: true,
      postalCode: true,
    },
    orderBy: { createdAt: "desc" },
  });

  const existingUsers = await tx.user.findMany({
    select: {
      id: true,
      phone: true,
      email: true,
      _count: { select: { addresses: true } },
    },
  });

  const userByPhone = new Map<string, { id: string; hasAddress: boolean }>();
  const usedEmails = new Set<string>();
  for (const u of existingUsers) {
    if (u.phone) {
      userByPhone.set(normalizePhone(u.phone), {
        id: u.id,
        hasAddress: u._count.addresses > 0,
      });
    }
    if (u.email) usedEmails.add(u.email.toLowerCase());
  }

  let backfilled = 0;
  for (const o of orders) {
    const phone = normalizePhone(o.customerPhone);
    if (phone.length < 9) continue;

    const existing = userByPhone.get(phone);
    if (existing) {
      if (!existing.hasAddress && o.addressText.trim()) {
        await tx.address.create({
          data: {
            userId: existing.id,
            label: "ที่อยู่หลัก",
            recipientName: o.customerName.trim() || "ลูกค้า",
            phone,
            addressLine: o.addressText.trim(),
            postalCode: o.postalCode.trim(),
            isDefault: true,
          },
        });
        existing.hasAddress = true;
      }
      continue;
    }

    const cleanEmail = o.customerEmail.trim().toLowerCase();
    const safeEmail =
      cleanEmail && cleanEmail.includes("@") && !usedEmails.has(cleanEmail)
        ? cleanEmail
        : null;
    if (safeEmail) usedEmails.add(safeEmail);

    const created = await tx.user.create({
      data: {
        role: "CUSTOMER",
        name: o.customerName.trim() || `ลูกค้า ${phone}`,
        phone,
        email: safeEmail,
        ...(o.addressText.trim()
          ? {
              addresses: {
                create: {
                  label: "ที่อยู่หลัก",
                  recipientName: o.customerName.trim() || "ลูกค้า",
                  phone,
                  addressLine: o.addressText.trim(),
                  postalCode: o.postalCode.trim(),
                  isDefault: true,
                },
              },
            }
          : {}),
      },
      select: { id: true },
    });

    userByPhone.set(phone, {
      id: created.id,
      hasAddress: Boolean(o.addressText.trim()),
    });
    backfilled += 1;
  }

  return backfilled;
}
