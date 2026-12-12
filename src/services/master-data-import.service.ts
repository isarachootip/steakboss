import type { PrismaClient } from "@prisma/client";
import { db } from "@/lib/db";
import { normalizePhone } from "@/domain/order";
import { replacePaymentAccountsInTx } from "./payment-account-store";
import {
  masterDataSnapshotSchema,
  type MasterDataSnapshot,
} from "@/schemas/master-data.schema";

export interface MasterDataImportResult {
  categories: number;
  products: number;
  bundleItems: number;
  users: number;
  addresses: number;
  coupons: number;
  cookingGuides: number;
  heroSlides: number;
}

export async function importMasterDataSnapshot(
  rawSnapshot: MasterDataSnapshot,
  options: { zeroStock?: boolean } = {},
  client: PrismaClient = db
): Promise<MasterDataImportResult> {
  const snapshot = masterDataSnapshotSchema.parse(rawSnapshot);
  const zeroStock = options.zeroStock ?? true;

  return client.$transaction(async (tx) => {
    const catIdBySlug = new Map<string, string>();
    for (const c of snapshot.categories) {
      const saved = await tx.category.upsert({
        where: { slug: c.slug },
        update: { name: c.name, sortOrder: c.sortOrder },
        create: { slug: c.slug, name: c.name, sortOrder: c.sortOrder },
      });
      catIdBySlug.set(saved.slug, saved.id);
    }

    const prodIdBySlug = new Map<string, string>();
    for (const p of snapshot.products) {
      const categoryId = catIdBySlug.get(p.categorySlug);
      if (!categoryId) continue;
      const { categorySlug: _, ...fields } = p;
      const data = { ...fields, categoryId, stockQty: zeroStock ? 0 : fields.stockQty };
      const existing =
        (await tx.product.findUnique({ where: { slug: p.slug } })) ??
        (await tx.product.findUnique({ where: { sku: p.sku } }));
      const saved = existing
        ? await tx.product.update({ where: { id: existing.id }, data })
        : await tx.product.create({ data });
      prodIdBySlug.set(saved.slug, saved.id);
    }

    let bundleCount = 0;
    for (const b of snapshot.bundleItems) {
      const parentProductId = prodIdBySlug.get(b.parentSlug);
      const childProductId = prodIdBySlug.get(b.childSlug);
      if (!parentProductId || !childProductId) continue;
      await tx.bundleItem.upsert({
        where: { parentProductId_childProductId: { parentProductId, childProductId } },
        update: { quantity: b.quantity },
        create: { parentProductId, childProductId, quantity: b.quantity },
      });
      bundleCount += 1;
    }

    const mappedUserId = new Map<string, string>();
    let userCount = 0;
    for (const u of snapshot.users) {
      const cleanPhone = u.phone ? normalizePhone(u.phone) || u.phone : null;
      const cleanEmail = u.email ? u.email.trim().toLowerCase() : null;
      const existing =
        (cleanEmail ? await tx.user.findUnique({ where: { email: cleanEmail } }) : null) ??
        (u.lineUserId ? await tx.user.findUnique({ where: { lineUserId: u.lineUserId } }) : null) ??
        (cleanPhone ? await tx.user.findUnique({ where: { phone: cleanPhone } }) : null);

      if (existing) {
        await tx.user.update({
          where: { id: existing.id },
          data: {
            name: u.name,
            isActive: u.isActive,
            linePictureUrl: u.linePictureUrl ?? existing.linePictureUrl,
            ...(u.passwordHash && !existing.passwordHash ? { passwordHash: u.passwordHash } : {}),
          },
        });
        mappedUserId.set(u.id, existing.id);
      } else {
        const created = await tx.user.create({
          data: {
            role: u.role,
            isActive: u.isActive,
            name: u.name,
            phone: cleanPhone,
            email: cleanEmail,
            lineUserId: u.lineUserId ?? null,
            linePictureUrl: u.linePictureUrl ?? null,
            passwordHash: u.passwordHash ?? null,
          },
        });
        mappedUserId.set(u.id, created.id);
      }
      userCount += 1;
    }

    let addressCount = 0;
    for (const a of snapshot.addresses) {
      const targetUserId = mappedUserId.get(a.userKey);
      if (!targetUserId) continue;
      const dup = await tx.address.findFirst({
        where: { userId: targetUserId, addressLine: a.addressLine, postalCode: a.postalCode },
      });
      if (!dup) {
        await tx.address.create({
          data: {
            userId: targetUserId,
            label: a.label,
            recipientName: a.recipientName,
            phone: a.phone,
            addressLine: a.addressLine,
            postalCode: a.postalCode,
            isDefault: a.isDefault,
          },
        });
        addressCount += 1;
      }
    }

    for (const c of snapshot.coupons) {
      const expiresAt = c.expiresAt ? new Date(c.expiresAt) : null;
      const couponData = {
        type: c.type,
        value: c.value,
        minSubtotal: c.minSubtotal,
        maxUses: c.maxUses ?? null,
        usedCount: zeroStock ? 0 : c.usedCount,
        expiresAt,
        isActive: c.isActive,
      };
      await tx.coupon.upsert({
        where: { code: c.code },
        update: couponData,
        create: { code: c.code, ...couponData },
      });
    }

    if (snapshot.storeSetting) {
      await tx.storeSetting.upsert({
        where: { id: "default" },
        update: snapshot.storeSetting,
        create: { id: "default", ...snapshot.storeSetting },
      });
    }
    await replacePaymentAccountsInTx(tx, snapshot.paymentAccounts);
    if (snapshot.landingContent) {
      await tx.landingContent.upsert({
        where: { id: "default" },
        update: snapshot.landingContent,
        create: { id: "default", ...snapshot.landingContent },
      });
    }
    for (const g of snapshot.cookingGuides) {
      await tx.cookingGuide.upsert({ where: { slug: g.slug }, update: g, create: g });
    }
    if (snapshot.heroSlides.length > 0) {
      await tx.heroSlide.deleteMany({});
      for (const h of snapshot.heroSlides) {
        await tx.heroSlide.create({
          data: {
            ...h,
            startsAt: h.startsAt ? new Date(h.startsAt) : null,
            endsAt: h.endsAt ? new Date(h.endsAt) : null,
          },
        });
      }
    }
    if (snapshot.eventPopup) {
      const popupData = {
        ...snapshot.eventPopup,
        startsAt: snapshot.eventPopup.startsAt ? new Date(snapshot.eventPopup.startsAt) : null,
        endsAt: snapshot.eventPopup.endsAt ? new Date(snapshot.eventPopup.endsAt) : null,
      };
      await tx.eventPopup.upsert({
        where: { id: "default" },
        update: popupData,
        create: { id: "default", ...popupData },
      });
    }

    return {
      categories: catIdBySlug.size,
      products: prodIdBySlug.size,
      bundleItems: bundleCount,
      users: userCount,
      addresses: addressCount,
      coupons: snapshot.coupons.length,
      cookingGuides: snapshot.cookingGuides.length,
      heroSlides: snapshot.heroSlides.length,
    };
  });
}
