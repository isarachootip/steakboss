import { PrismaClient } from "@prisma/client";
import { hashPassword } from "../src/lib/auth/password";
import {
  DEFAULT_COOKING_GUIDES,
  DEFAULT_LANDING_CONTENT,
} from "../src/domain/content-defaults";
import {
  SEED_CATEGORIES,
  SEED_PRODUCTS,
  SEED_RETAIL_ROUNDING_TARGETS,
} from "./seed-catalog";
import { planWholeBahtRetailPriceUpdates } from "../src/domain/price-sheet-sync";
import { backfillDcAndFactory } from "../scripts/backfill-dc-factory";
import { seedRoleUseCaseAccounts } from "./seed-demo-users";

const prisma = new PrismaClient();

const LEGACY_DEMO_PRODUCT_SLUGS = ["chicken-steak-premium"];
const LEGACY_DEMO_CATEGORY_SLUGS = ["clean", "premium"];

async function syncLegacyFractionalRetailPrices() {
  const existingRows = await prisma.product.findMany({
    select: { id: true, slug: true, priceBaht: true, wholesalePriceBaht: true },
  });
  const updates = planWholeBahtRetailPriceUpdates(
    existingRows,
    SEED_RETAIL_ROUNDING_TARGETS
  );
  if (updates.length === 0) return;

  await prisma.$transaction(
    updates.map((u) =>
      prisma.product.update({
        where: { id: u.id },
        data: { priceBaht: u.newPriceBaht },
      })
    )
  );
  console.log(
    `Synced ${updates.length} legacy fractional retail prices to whole-baht Excel prices.`
  );
}

async function roundAllRemainingFractionalPrices() {
  const products = await prisma.product.findMany({
    select: {
      id: true,
      priceBaht: true,
      wholesalePriceBaht: true,
      bulkPriceBaht: true,
      promotionPriceBaht: true,
    },
  });
  const productUpdates = products.flatMap((p) => {
    const nextPrice = Math.round(p.priceBaht);
    const nextWholesale = Math.round(p.wholesalePriceBaht);
    const nextBulk = p.bulkPriceBaht !== null ? Math.round(p.bulkPriceBaht) : null;
    const nextPromo =
      p.promotionPriceBaht !== null ? Math.round(p.promotionPriceBaht) : null;
    if (
      nextPrice === p.priceBaht &&
      nextWholesale === p.wholesalePriceBaht &&
      nextBulk === p.bulkPriceBaht &&
      nextPromo === p.promotionPriceBaht
    ) {
      return [];
    }
    return [
      prisma.product.update({
        where: { id: p.id },
        data: {
          priceBaht: nextPrice,
          wholesalePriceBaht: nextWholesale,
          bulkPriceBaht: nextBulk,
          promotionPriceBaht: nextPromo,
        },
      }),
    ];
  });

  const promoItems = await prisma.promotionItem.findMany({
    select: { id: true, promoPriceBaht: true },
  });
  const promoItemUpdates = promoItems.flatMap((item) => {
    const rounded = Math.round(item.promoPriceBaht);
    if (rounded === item.promoPriceBaht) return [];
    return [
      prisma.promotionItem.update({
        where: { id: item.id },
        data: { promoPriceBaht: rounded },
      }),
    ];
  });

  const allUpdates = [...productUpdates, ...promoItemUpdates];
  if (allUpdates.length === 0) return;
  await prisma.$transaction(allUpdates);
  console.log(
    `Rounded ${productUpdates.length} products and ${promoItemUpdates.length} promotion items to whole-baht integers.`
  );
}

async function seedCatalogIfNeeded() {
  const existingProductCount = await prisma.product.count();
  const forceReseed = process.env.FORCE_RESEED_CATALOG === "true";

  if (existingProductCount > 0 && !forceReseed) {
    await syncLegacyFractionalRetailPrices();
    await roundAllRemainingFractionalPrices();
    console.log(
      `Catalog already initialized (${existingProductCount} products) — skipping product master sync to preserve admin edits.`
    );
    return;
  }

  for (const cat of SEED_CATEGORIES) {
    await prisma.category.upsert({
      where: { slug: cat.slug },
      update: forceReseed ? { name: cat.name, sortOrder: cat.sortOrder } : {},
      create: cat,
    });
  }

  const catMap = new Map(
    (await prisma.category.findMany()).map((c) => [c.slug, c.id])
  );

  const existingImagesBySlug = new Map(
    (
      await prisma.product.findMany({
        select: { slug: true, platedImgUrl: true, packImgUrl: true, wideImgUrl: true },
      })
    ).map((row) => [row.slug, row])
  );
  const isCustomImage = (url: string | null | undefined): boolean =>
    Boolean(url && !url.startsWith("/images/products/"));

  for (const p of SEED_PRODUCTS) {
    const categoryId = catMap.get(p.catSlug)!;
    const { catSlug: _, stockQty, costBaht, ...restData } = p;
    const prev = existingImagesBySlug.get(p.slug);
    const updateData = forceReseed
      ? {
          ...restData,
          categoryId,
          platedImgUrl: isCustomImage(prev?.platedImgUrl)
            ? prev!.platedImgUrl
            : restData.platedImgUrl,
          packImgUrl: isCustomImage(prev?.packImgUrl)
            ? prev!.packImgUrl
            : restData.packImgUrl,
          wideImgUrl: isCustomImage(prev?.wideImgUrl)
            ? prev!.wideImgUrl
            : restData.wideImgUrl,
        }
      : {};
    await prisma.product.upsert({
      where: { slug: p.slug },
      update: updateData,
      create: { ...restData, stockQty, costBaht, categoryId },
    });
  }

  // Safely retire legacy demo SKU without touching admin-created items or breaking order history
  for (const legacySlug of LEGACY_DEMO_PRODUCT_SLUGS) {
    const legacy = await prisma.product.findUnique({
      where: { slug: legacySlug },
      include: { _count: { select: { orderItems: true } } },
    });
    if (!legacy) continue;
    if (legacy._count.orderItems === 0) {
      await prisma.product.delete({ where: { id: legacy.id } });
    } else {
      await prisma.product.update({
        where: { id: legacy.id },
        data: { isActive: false },
      });
    }
  }

  await prisma.category.deleteMany({
    where: {
      slug: { in: LEGACY_DEMO_CATEGORY_SLUGS },
      products: { none: {} },
    },
  });

  const setProd = await prisma.product.findUnique({
    where: { slug: "best-seller-set-4" },
  });
  if (!setProd) return;

  const childSlugs = [
    "pork-chop-kp",
    "tender-pork-big",
    "chicken-steak-big",
    "easy-clean-chicken-p",
  ];
  for (const slug of childSlugs) {
    const child = await prisma.product.findUnique({ where: { slug } });
    if (!child) continue;
    await prisma.bundleItem.upsert({
      where: {
        parentProductId_childProductId: {
          parentProductId: setProd.id,
          childProductId: child.id,
        },
      },
      update: {},
      create: {
        parentProductId: setProd.id,
        childProductId: child.id,
        quantity: 1,
      },
    });
  }
}

async function main() {
  await seedCatalogIfNeeded();

  const existingSetting = await prisma.storeSetting.findUnique({
    where: { id: "default" },
  });
  const existingAccountCount = await prisma.paymentAccount.count();
  const settingUpdate: Record<string, string> = {};
  if (existingSetting?.lineId === "@steakboss") {
    settingUpdate.lineId = "@831uzirg";
    settingUpdate.lineOaUrl = "https://line.me/R/ti/p/@831uzirg";
  }
  if (existingAccountCount === 0) {
    settingUpdate.promptpayId = "0636395619";
    settingUpdate.promptpayName = "อิศระ ชูทิพย์";
  }
  await prisma.storeSetting.upsert({
    where: { id: "default" },
    update: settingUpdate,
    create: {
      id: "default",
      wholesaleMinPacks: 10,
      lineId: "@831uzirg",
      lineOaUrl: "https://line.me/R/ti/p/@831uzirg",
      promptpayId: "0636395619",
      promptpayName: "อิศระ ชูทิพย์",
    },
  });

  if (existingAccountCount === 0) {
    const seedAccounts = [
      {
        type: "PROMPTPAY",
        label: "พร้อมเพย์ อิศระ ชูทิพย์",
        accountNumber: "0636395619",
        accountName: "อิศระ ชูทิพย์",
        bankName: "",
        qrImageUrl: "",
        isActive: true,
        isEnabled: true,
        sortOrder: 0,
      },
      {
        type: "PROMPTPAY",
        label: "พร้อมเพย์ วรัป เจริญโพธิ์",
        accountNumber: "0932896292",
        accountName: "วรัป เจริญโพธิ์",
        bankName: "",
        qrImageUrl: "",
        isActive: false,
        isEnabled: true,
        sortOrder: 1,
      },
    ];
    const customId = existingSetting?.promptpayId?.trim() ?? "";
    const customName = existingSetting?.promptpayName?.trim() ?? "";
    if (
      customId &&
      !["0812345678", "0932896292", "0636395619"].includes(customId)
    ) {
      seedAccounts.push({
        type: "PROMPTPAY",
        label: customName ? `พร้อมเพย์ ${customName}` : "พร้อมเพย์เดิม",
        accountNumber: customId,
        accountName: customName || "บัญชีพร้อมเพย์",
        bankName: "",
        qrImageUrl: "",
        isActive: false,
        isEnabled: true,
        sortOrder: 2,
      });
    }
    for (const acc of seedAccounts) {
      await prisma.paymentAccount.create({ data: acc });
    }
  }

  const { badges, ...landingRest } = DEFAULT_LANDING_CONTENT;
  await prisma.landingContent.upsert({
    where: { id: "default" },
    update: {},
    create: {
      id: "default",
      ...landingRest,
      badgesJson: JSON.stringify(badges),
    },
  });

  const existingSlideCount = await prisma.heroSlide.count();
  if (existingSlideCount === 0) {
    await prisma.heroSlide.create({
      data: {
        mode: "TEXT_OVERLAY",
        title: DEFAULT_LANDING_CONTENT.heroImgAlt,
        imageUrl: DEFAULT_LANDING_CONTENT.heroImgUrl,
        eyebrow: DEFAULT_LANDING_CONTENT.eyebrow,
        headline: DEFAULT_LANDING_CONTENT.headline,
        subheadline: DEFAULT_LANDING_CONTENT.subheadline,
        packCardImgUrl: DEFAULT_LANDING_CONTENT.packCardImgUrl,
        packCardCaption: DEFAULT_LANDING_CONTENT.packCardCaption,
        badgesJson: JSON.stringify(badges),
        primaryCtaLabel: DEFAULT_LANDING_CONTENT.primaryCtaLabel,
        primaryCtaHref: DEFAULT_LANDING_CONTENT.primaryCtaHref,
        secondaryCtaLabel: DEFAULT_LANDING_CONTENT.secondaryCtaLabel,
        secondaryCtaHref: DEFAULT_LANDING_CONTENT.secondaryCtaHref,
        linkHref: "",
        sortOrder: 0,
        isActive: true,
      },
    });
  }

  await prisma.eventPopup.upsert({
    where: { id: "default" },
    update: {},
    create: {
      id: "default",
      isActive: false,
      title: "",
      imageUrl: "",
      linkHref: "",
    },
  });

  for (const guide of DEFAULT_COOKING_GUIDES) {
    const { steps, tips, ...guideRest } = guide;
    await prisma.cookingGuide.upsert({
      where: { slug: guide.slug },
      update: {},
      create: {
        ...guideRest,
        stepsJson: JSON.stringify(steps),
        tipsJson: JSON.stringify(tips),
      },
    });
  }

  await prisma.coupon.upsert({
    where: { code: "BOSS50" },
    update: {},
    create: {
      code: "BOSS50",
      type: "FIXED",
      value: 50,
      minSubtotal: 300,
      isActive: true,
    },
  });

  const accounts = [
    {
      email: "sysadmin@steakboss.local",
      name: "ผู้ดูแลระบบ (Sysadmin)",
      role: "OWNER",
      pass: process.env.SYSADMIN_PASSWORD?.trim() || "Oil10041969*",
    },
    {
      email: "isarachootip@gmail.com",
      name: "ผู้ดูแลระบบ (Sysadmin - Isara)",
      role: "OWNER",
      pass: process.env.ISARA_SYSADMIN_PASSWORD?.trim() || "Aom17102544*",
    },
    {
      email: "owner@steakboss.local",
      name: "เจ้าของร้าน Steakboss",
      role: "OWNER",
      pass: "boss1234",
    },
    {
      email: "admin@steakboss.local",
      name: "แอดมินตอบแชท",
      role: "ADMIN",
      pass: "admin1234",
    },
    {
      email: "packer@steakboss.local",
      name: "ทีมแพ็คห้องเย็น",
      role: "PACKER",
      pass: "pack1234",
    },
    {
      email: "wholesale@steakboss.local",
      name: "ตัวแทนขายส่ง Steakboss",
      role: "WHOLESALE",
      pass: "whole1234",
    },
  ];
  const PROTECTED_SYSADMIN_EMAILS = new Set([
    "sysadmin@steakboss.local",
    "isarachootip@gmail.com",
  ]);
  for (const s of accounts) {
    const existing = await prisma.user.findUnique({
      where: { email: s.email },
      select: { id: true, passwordHash: true, role: true, isActive: true, dcId: true },
    });
    if (!existing) {
      await prisma.user.create({
        data: {
          email: s.email,
          name: s.name,
          role: s.role,
          passwordHash: hashPassword(s.pass),
        },
      });
    } else if (!existing.passwordHash) {
      await prisma.user.update({
        where: { id: existing.id },
        data: {
          name: s.name,
          role: s.role,
          ...(s.role === "OWNER" ? { dcId: null } : {}),
          isActive: true,
          passwordHash: hashPassword(s.pass),
        },
      });
    } else if (
      PROTECTED_SYSADMIN_EMAILS.has(s.email) &&
      (existing.role !== "OWNER" || !existing.isActive || existing.dcId !== null)
    ) {
      await prisma.user.update({
        where: { id: existing.id },
        data: {
          role: "OWNER",
          dcId: null,
          isActive: true,
        },
      });
    }
  }

  const backfill = await backfillDcAndFactory(prisma);
  await seedRoleUseCaseAccounts(prisma, {
    defaultDcId: backfill.defaultDcId,
    defaultFactoryId: backfill.defaultFactoryId,
  });
  console.log(
    `Seed completed: ${SEED_PRODUCTS.length} products across ${SEED_CATEGORIES.length} categories. Default DC=${backfill.defaultDcId}, Factory=${backfill.defaultFactoryId}.`
  );
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
