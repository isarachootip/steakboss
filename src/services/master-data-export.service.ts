import type { PrismaClient } from "@prisma/client";
import { db } from "@/lib/db";
import { normalizePhone } from "@/domain/order";
import {
  masterDataSnapshotSchema,
  type MasterDataSnapshot,
} from "@/schemas/master-data.schema";

export async function exportMasterDataSnapshot(
  client: PrismaClient = db
): Promise<MasterDataSnapshot> {
  const [
    users,
    addresses,
    categories,
    products,
    bundleItems,
    coupons,
    storeSetting,
    paymentAccounts,
    landingContent,
    cookingGuides,
    heroSlides,
    eventPopup,
    guestOrders,
  ] = await Promise.all([
    client.user.findMany({ orderBy: { createdAt: "asc" } }),
    client.address.findMany(),
    client.category.findMany({ orderBy: { sortOrder: "asc" } }),
    client.product.findMany({
      include: { category: { select: { slug: true } } },
      orderBy: { sortOrder: "asc" },
    }),
    client.bundleItem.findMany({
      include: {
        parent: { select: { slug: true } },
        child: { select: { slug: true } },
      },
    }),
    client.coupon.findMany({ orderBy: { createdAt: "asc" } }),
    client.storeSetting.findUnique({ where: { id: "default" } }),
    client.paymentAccount.findMany({ orderBy: [{ isActive: "desc" }, { sortOrder: "asc" }] }),
    client.landingContent.findUnique({ where: { id: "default" } }),
    client.cookingGuide.findMany({ orderBy: { sortOrder: "asc" } }),
    client.heroSlide.findMany({ orderBy: { sortOrder: "asc" } }),
    client.eventPopup.findUnique({ where: { id: "default" } }),
    client.order.findMany({
      select: {
        customerName: true,
        customerPhone: true,
        customerEmail: true,
        addressText: true,
        postalCode: true,
      },
      orderBy: { createdAt: "desc" },
    }),
  ]);

  const exportedUsers = users.map((u) => ({
    id: u.id,
    role: u.role,
    isActive: u.isActive,
    name: u.name,
    phone: u.phone,
    email: u.email,
    lineUserId: u.lineUserId,
    linePictureUrl: u.linePictureUrl,
    passwordHash: u.passwordHash,
  }));

  const exportedAddresses = addresses.map((a) => ({
    userKey: a.userId,
    label: a.label,
    recipientName: a.recipientName,
    phone: a.phone,
    addressLine: a.addressLine,
    postalCode: a.postalCode,
    isDefault: a.isDefault,
  }));

  const knownPhones = new Set(
    exportedUsers.filter((u) => u.phone).map((u) => normalizePhone(u.phone!))
  );
  const knownEmails = new Set(
    exportedUsers.filter((u) => u.email).map((u) => u.email!.toLowerCase())
  );

  for (const o of guestOrders) {
    const phone = normalizePhone(o.customerPhone);
    if (phone.length < 9 || knownPhones.has(phone)) continue;
    const guestId = `guest-${phone}`;
    const rawEmail = o.customerEmail.trim().toLowerCase();
    const safeEmail =
      rawEmail && rawEmail.includes("@") && !knownEmails.has(rawEmail) ? rawEmail : null;
    if (safeEmail) knownEmails.add(safeEmail);
    knownPhones.add(phone);
    exportedUsers.push({
      id: guestId,
      role: "CUSTOMER",
      isActive: true,
      name: o.customerName.trim() || `ลูกค้า ${phone}`,
      phone,
      email: safeEmail,
      lineUserId: null,
      linePictureUrl: null,
      passwordHash: null,
    });
    if (o.addressText.trim()) {
      exportedAddresses.push({
        userKey: guestId,
        label: "ที่อยู่หลัก",
        recipientName: o.customerName.trim() || "ลูกค้า",
        phone,
        addressLine: o.addressText.trim(),
        postalCode: o.postalCode.trim(),
        isDefault: true,
      });
    }
  }

  const toIso = (d: Date | null) => (d ? d.toISOString() : null);

  return masterDataSnapshotSchema.parse({
    version: 1,
    exportedAt: new Date().toISOString(),
    users: exportedUsers,
    addresses: exportedAddresses,
    categories,
    products: products.map(({ category, ...rest }) => ({
      ...rest,
      categorySlug: category.slug,
      stockQty: 0,
    })),
    bundleItems: bundleItems.map((b) => ({
      parentSlug: b.parent.slug,
      childSlug: b.child.slug,
      quantity: b.quantity,
    })),
    coupons: coupons.map((c) => ({
      ...c,
      usedCount: 0,
      expiresAt: toIso(c.expiresAt),
    })),
    storeSetting,
    paymentAccounts,
    landingContent,
    cookingGuides,
    heroSlides: heroSlides.map((h) => ({
      ...h,
      startsAt: toIso(h.startsAt),
      endsAt: toIso(h.endsAt),
    })),
    eventPopup: eventPopup
      ? {
          ...eventPopup,
          startsAt: toIso(eventPopup.startsAt),
          endsAt: toIso(eventPopup.endsAt),
        }
      : null,
  });
}
