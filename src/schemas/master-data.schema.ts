import { z } from "zod";

export const masterUserSchema = z.object({
  id: z.string().min(1),
  role: z.string().min(1),
  isActive: z.boolean().default(true),
  name: z.string().min(1),
  phone: z.string().nullable().optional(),
  email: z.string().nullable().optional(),
  lineUserId: z.string().nullable().optional(),
  linePictureUrl: z.string().nullable().optional(),
  passwordHash: z.string().nullable().optional(),
});

export const masterAddressSchema = z.object({
  userKey: z.string().min(1),
  label: z.string().default("บ้าน"),
  recipientName: z.string().min(1),
  phone: z.string().min(1),
  addressLine: z.string().min(1),
  postalCode: z.string().default(""),
  isDefault: z.boolean().default(false),
});

export const masterCategorySchema = z.object({
  slug: z.string().min(1),
  name: z.string().min(1),
  sortOrder: z.number().int().default(0),
});

export const masterProductSchema = z.object({
  slug: z.string().min(1),
  sku: z.string().min(1),
  name: z.string().min(1),
  subtitle: z.string().default(""),
  description: z.string().default(""),
  categorySlug: z.string().min(1),
  weightGrams: z.number().int().default(0),
  priceBaht: z.number(),
  wholesalePriceBaht: z.number().default(0),
  bulkPriceBaht: z.number().nullable().optional(),
  bulkMinQty: z.number().int().default(0),
  packSize: z.number().int().default(1),
  costBaht: z.number().default(0),
  stockQty: z.number().int().default(0),
  lowStockThreshold: z.number().int().default(10),
  isBundle: z.boolean().default(false),
  isNew: z.boolean().default(false),
  isActive: z.boolean().default(true),
  tag: z.string().default(""),
  platedImgUrl: z.string().default(""),
  packImgUrl: z.string().default(""),
  wideImgUrl: z.string().nullable().optional(),
  sortOrder: z.number().int().default(0),
});

export const masterBundleItemSchema = z.object({
  parentSlug: z.string().min(1),
  childSlug: z.string().min(1),
  quantity: z.number().int().min(1).default(1),
});

export const masterCouponSchema = z.object({
  code: z.string().min(1),
  type: z.string().min(1),
  value: z.number(),
  minSubtotal: z.number().default(0),
  maxUses: z.number().int().nullable().optional(),
  usedCount: z.number().int().default(0),
  expiresAt: z.string().nullable().optional(),
  isActive: z.boolean().default(true),
});

export const masterStoreSettingSchema = z.object({
  bkkShipBaht: z.number().int(),
  upcShipBaht: z.number().int(),
  freeShipThreshold: z.number().int(),
  codFeeBaht: z.number().int(),
  wholesaleMinPacks: z.number().int(),
  phone: z.string(),
  lineId: z.string(),
  lineOaUrl: z.string(),
  promptpayId: z.string(),
  promptpayName: z.string(),
  facebookPage: z.string(),
  unpaidExpireHours: z.number().int(),
});

export const masterPaymentAccountSchema = z.object({
  type: z.string().default("PROMPTPAY"),
  label: z.string().default(""),
  accountNumber: z.string().min(1),
  accountName: z.string().min(1),
  bankName: z.string().default(""),
  qrImageUrl: z.string().default(""),
  isActive: z.boolean().default(false),
  isEnabled: z.boolean().default(true),
  sortOrder: z.number().int().default(0),
});

export const masterLandingContentSchema = z.object({
  eyebrow: z.string(),
  headline: z.string(),
  subheadline: z.string(),
  heroImgUrl: z.string(),
  heroImgAlt: z.string(),
  packCardImgUrl: z.string(),
  packCardCaption: z.string(),
  badgesJson: z.string(),
  primaryCtaLabel: z.string(),
  primaryCtaHref: z.string(),
  secondaryCtaLabel: z.string(),
  secondaryCtaHref: z.string(),
});

export const masterCookingGuideSchema = z.object({
  slug: z.string().min(1),
  title: z.string().min(1),
  equipmentLabel: z.string(),
  summary: z.string(),
  tempLabel: z.string().default(""),
  durationLabel: z.string().default(""),
  coverImgUrl: z.string().default(""),
  videoUrl: z.string().default(""),
  stepsJson: z.string(),
  tipsJson: z.string(),
  sortOrder: z.number().int().default(0),
  isPublished: z.boolean().default(true),
});

export const masterHeroSlideSchema = z.object({
  mode: z.string().default("TEXT_OVERLAY"),
  title: z.string(),
  imageUrl: z.string(),
  eyebrow: z.string().default(""),
  headline: z.string().default(""),
  subheadline: z.string().default(""),
  packCardImgUrl: z.string().default(""),
  packCardCaption: z.string().default(""),
  badgesJson: z.string().default("[]"),
  primaryCtaLabel: z.string().default(""),
  primaryCtaHref: z.string().default(""),
  secondaryCtaLabel: z.string().default(""),
  secondaryCtaHref: z.string().default(""),
  linkHref: z.string().default(""),
  sortOrder: z.number().int().default(0),
  isActive: z.boolean().default(true),
  startsAt: z.string().nullable().optional(),
  endsAt: z.string().nullable().optional(),
});

export const masterEventPopupSchema = z.object({
  isActive: z.boolean().default(false),
  title: z.string().default(""),
  imageUrl: z.string().default(""),
  linkHref: z.string().default(""),
  startsAt: z.string().nullable().optional(),
  endsAt: z.string().nullable().optional(),
});

export const masterDataSnapshotSchema = z.object({
  version: z.literal(1).default(1),
  exportedAt: z.string().optional(),
  users: z.array(masterUserSchema).default([]),
  addresses: z.array(masterAddressSchema).default([]),
  categories: z.array(masterCategorySchema).default([]),
  products: z.array(masterProductSchema).default([]),
  bundleItems: z.array(masterBundleItemSchema).default([]),
  coupons: z.array(masterCouponSchema).default([]),
  storeSetting: masterStoreSettingSchema.nullable().optional(),
  paymentAccounts: z.array(masterPaymentAccountSchema).default([]),
  landingContent: masterLandingContentSchema.nullable().optional(),
  cookingGuides: z.array(masterCookingGuideSchema).default([]),
  heroSlides: z.array(masterHeroSlideSchema).default([]),
  eventPopup: masterEventPopupSchema.nullable().optional(),
});

export type MasterDataSnapshot = z.infer<typeof masterDataSnapshotSchema>;

export const masterDataImportRequestSchema = z.discriminatedUnion("mode", [
  z.object({
    mode: z.literal("json"),
    zeroStock: z.boolean().default(true),
    snapshot: masterDataSnapshotSchema,
  }),
  z.object({
    mode: z.literal("sqlite"),
    zeroStock: z.boolean().default(true),
  }),
]);
