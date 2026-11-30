import fs from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { normalizePhone } from "@/domain/order";
import {
  masterDataSnapshotSchema,
  type MasterDataSnapshot,
} from "@/schemas/master-data.schema";
import {
  asBool,
  asIso,
  asNum,
  asOptStr,
  asStr,
  type SqlRow,
} from "./sqlite-row-coercion";

function queryRows(sqlite: DatabaseSync, table: string): SqlRow[] {
  const exists = sqlite
    .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name=?")
    .get(table);
  if (!exists) return [];
  return sqlite.prepare(`SELECT * FROM "${table}"`).all() as SqlRow[];
}

export function resolveLegacySqlitePath(): string {
  const candidates = [
    process.env.LEGACY_SQLITE_PATH?.trim(),
    "/app/data/steakboss.db",
    "prisma/dev.db",
  ].filter((p): p is string => Boolean(p));

  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  return "";
}

function readUsersAndAddresses(sqlite: DatabaseSync) {
  const users = queryRows(sqlite, "User").map((u) => ({
    id: asStr(u.id),
    role: asStr(u.role, "CUSTOMER"),
    isActive: asBool(u.isActive),
    name: asStr(u.name, "ลูกค้า"),
    phone: asOptStr(u.phone) ? normalizePhone(asStr(u.phone)) || asOptStr(u.phone) : null,
    email: asOptStr(u.email)?.toLowerCase() ?? null,
    lineUserId: asOptStr(u.lineUserId),
    linePictureUrl: asOptStr(u.linePictureUrl),
    passwordHash: asOptStr(u.passwordHash),
  }));

  const userIds = new Set(users.map((u) => u.id));
  const knownPhones = new Set(users.filter((u) => u.phone).map((u) => normalizePhone(u.phone!)));
  const knownEmails = new Set(users.filter((u) => u.email).map((u) => u.email!.toLowerCase()));

  const addresses = queryRows(sqlite, "Address")
    .filter((a) => userIds.has(asStr(a.userId)))
    .map((a) => ({
      userKey: asStr(a.userId),
      label: asStr(a.label, "บ้าน"),
      recipientName: asStr(a.recipientName, "ลูกค้า"),
      phone: normalizePhone(asStr(a.phone)) || asStr(a.phone),
      addressLine: asStr(a.addressLine),
      postalCode: asStr(a.postalCode),
      isDefault: asBool(a.isDefault),
    }))
    .filter((a) => a.addressLine);

  // Backfill guest customers from legacy SQLite orders before discarding transactions
  for (const o of queryRows(sqlite, "Order")) {
    const phone = normalizePhone(asStr(o.customerPhone));
    if (phone.length < 9 || knownPhones.has(phone)) continue;
    const guestId = `guest-${phone}`;
    const rawEmail = asOptStr(o.customerEmail)?.trim().toLowerCase() ?? null;
    const safeEmail = rawEmail && rawEmail.includes("@") && !knownEmails.has(rawEmail) ? rawEmail : null;
    if (safeEmail) knownEmails.add(safeEmail);
    knownPhones.add(phone);
    users.push({
      id: guestId,
      role: "CUSTOMER",
      isActive: true,
      name: asStr(o.customerName).trim() || `ลูกค้า ${phone}`,
      phone,
      email: safeEmail,
      lineUserId: null,
      linePictureUrl: null,
      passwordHash: null,
    });
    const addrLine = asStr(o.addressText).trim();
    if (addrLine) {
      addresses.push({
        userKey: guestId,
        label: "ที่อยู่หลัก",
        recipientName: asStr(o.customerName).trim() || "ลูกค้า",
        phone,
        addressLine: addrLine,
        postalCode: asStr(o.postalCode).trim(),
        isDefault: true,
      });
    }
  }
  return { users, addresses };
}

export function readMasterSnapshotFromSqliteFile(sqlitePath: string): MasterDataSnapshot {
  if (!fs.existsSync(sqlitePath)) {
    throw new Error(`ไม่พบไฟล์ SQLite ที่ ${sqlitePath}`);
  }

  const sqlite = new DatabaseSync(sqlitePath, { readOnly: true });
  try {
    const catSlugById = new Map<string, string>();
    const categories = queryRows(sqlite, "Category").map((c) => {
      const slug = asStr(c.slug);
      catSlugById.set(asStr(c.id), slug);
      return { slug, name: asStr(c.name), sortOrder: Math.trunc(asNum(c.sortOrder)) };
    });

    const prodSlugById = new Map<string, string>();
    const products = queryRows(sqlite, "Product")
      .filter((p) => catSlugById.has(asStr(p.categoryId)))
      .map((p) => {
        const slug = asStr(p.slug);
        prodSlugById.set(asStr(p.id), slug);
        return {
          slug,
          sku: asStr(p.sku),
          name: asStr(p.name),
          subtitle: asStr(p.subtitle),
          description: asStr(p.description),
          categorySlug: catSlugById.get(asStr(p.categoryId))!,
          weightGrams: Math.trunc(asNum(p.weightGrams)),
          priceBaht: asNum(p.priceBaht),
          wholesalePriceBaht: asNum(p.wholesalePriceBaht),
          bulkPriceBaht: p.bulkPriceBaht == null ? null : asNum(p.bulkPriceBaht),
          bulkMinQty: Math.trunc(asNum(p.bulkMinQty)),
          packSize: Math.trunc(asNum(p.packSize, 1)),
          costBaht: asNum(p.costBaht),
          stockQty: 0,
          lowStockThreshold: Math.trunc(asNum(p.lowStockThreshold, 10)),
          isBundle: asBool(p.isBundle),
          isNew: asBool(p.isNew),
          isActive: asBool(p.isActive),
          tag: asStr(p.tag),
          platedImgUrl: asStr(p.platedImgUrl),
          packImgUrl: asStr(p.packImgUrl),
          wideImgUrl: asOptStr(p.wideImgUrl),
          sortOrder: Math.trunc(asNum(p.sortOrder)),
        };
      });

    const bundleItems = queryRows(sqlite, "BundleItem")
      .map((b) => ({
        parentSlug: prodSlugById.get(asStr(b.parentProductId)) ?? "",
        childSlug: prodSlugById.get(asStr(b.childProductId)) ?? "",
        quantity: Math.max(1, Math.trunc(asNum(b.quantity, 1))),
      }))
      .filter((b) => b.parentSlug && b.childSlug);

    const { users, addresses } = readUsersAndAddresses(sqlite);
    const sRow = queryRows(sqlite, "StoreSetting")[0];
    const lRow = queryRows(sqlite, "LandingContent")[0];
    const pRow = queryRows(sqlite, "EventPopup")[0];

    return masterDataSnapshotSchema.parse({
      version: 1,
      exportedAt: new Date().toISOString(),
      users,
      addresses,
      categories,
      products,
      bundleItems,
      coupons: queryRows(sqlite, "Coupon").map((c) => ({
        code: asStr(c.code),
        type: asStr(c.type),
        value: asNum(c.value),
        minSubtotal: asNum(c.minSubtotal),
        maxUses: c.maxUses == null ? null : Math.trunc(asNum(c.maxUses)),
        usedCount: 0,
        expiresAt: asIso(c.expiresAt),
        isActive: asBool(c.isActive),
      })),
      storeSetting: sRow ? { bkkShipBaht: Math.trunc(asNum(sRow.bkkShipBaht, 60)), upcShipBaht: Math.trunc(asNum(sRow.upcShipBaht, 120)), freeShipThreshold: Math.trunc(asNum(sRow.freeShipThreshold, 990)), codFeeBaht: Math.trunc(asNum(sRow.codFeeBaht, 20)), wholesaleMinPacks: Math.trunc(asNum(sRow.wholesaleMinPacks, 10)), phone: asStr(sRow.phone), lineId: asStr(sRow.lineId), lineOaUrl: asStr(sRow.lineOaUrl), promptpayId: asStr(sRow.promptpayId), promptpayName: asStr(sRow.promptpayName), facebookPage: asStr(sRow.facebookPage), unpaidExpireHours: Math.trunc(asNum(sRow.unpaidExpireHours, 24)) } : null,
      landingContent: lRow ? { eyebrow: asStr(lRow.eyebrow), headline: asStr(lRow.headline), subheadline: asStr(lRow.subheadline), heroImgUrl: asStr(lRow.heroImgUrl), heroImgAlt: asStr(lRow.heroImgAlt), packCardImgUrl: asStr(lRow.packCardImgUrl), packCardCaption: asStr(lRow.packCardCaption), badgesJson: asStr(lRow.badgesJson, "[]"), primaryCtaLabel: asStr(lRow.primaryCtaLabel), primaryCtaHref: asStr(lRow.primaryCtaHref), secondaryCtaLabel: asStr(lRow.secondaryCtaLabel), secondaryCtaHref: asStr(lRow.secondaryCtaHref) } : null,
      cookingGuides: queryRows(sqlite, "CookingGuide").map((g) => ({ slug: asStr(g.slug), title: asStr(g.title), equipmentLabel: asStr(g.equipmentLabel), summary: asStr(g.summary), tempLabel: asStr(g.tempLabel), durationLabel: asStr(g.durationLabel), coverImgUrl: asStr(g.coverImgUrl), videoUrl: asStr(g.videoUrl), stepsJson: asStr(g.stepsJson, "[]"), tipsJson: asStr(g.tipsJson, "[]"), sortOrder: Math.trunc(asNum(g.sortOrder)), isPublished: asBool(g.isPublished) })),
      heroSlides: queryRows(sqlite, "HeroSlide").map((h) => ({ mode: asStr(h.mode, "TEXT_OVERLAY"), title: asStr(h.title), imageUrl: asStr(h.imageUrl), eyebrow: asStr(h.eyebrow), headline: asStr(h.headline), subheadline: asStr(h.subheadline), packCardImgUrl: asStr(h.packCardImgUrl), packCardCaption: asStr(h.packCardCaption), badgesJson: asStr(h.badgesJson, "[]"), primaryCtaLabel: asStr(h.primaryCtaLabel), primaryCtaHref: asStr(h.primaryCtaHref), secondaryCtaLabel: asStr(h.secondaryCtaLabel), secondaryCtaHref: asStr(h.secondaryCtaHref), linkHref: asStr(h.linkHref), sortOrder: Math.trunc(asNum(h.sortOrder)), isActive: asBool(h.isActive), startsAt: asIso(h.startsAt), endsAt: asIso(h.endsAt) })),
      eventPopup: pRow ? { isActive: asBool(pRow.isActive), title: asStr(pRow.title), imageUrl: asStr(pRow.imageUrl), linkHref: asStr(pRow.linkHref), startsAt: asIso(pRow.startsAt), endsAt: asIso(pRow.endsAt) } : null,
    });
  } finally {
    sqlite.close();
  }
}
