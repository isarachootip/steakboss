export type PromotionStatus =
  | "ACTIVE"
  | "SCHEDULED"
  | "EXPIRED"
  | "INACTIVE"
  | "ARCHIVED";

export interface PromotionItemDto {
  id: string;
  productId: string;
  productSlug: string;
  productName: string;
  productImage: string;
  regularPriceBaht: number;
  promoPriceBaht: number;
  sortOrder: number;
}

export interface PromotionItemInput {
  productId: string;
  promoPriceBaht: number;
  sortOrder: number;
}

export interface PromotionDto {
  id: string;
  title: string;
  subtitle: string | null;
  badgeText: string | null;
  bannerTitle: string | null;
  description: string | null;
  footerText: string | null;
  lineOrderUrl: string | null;
  imageUrl: string;
  actionLabel: string;
  actionUrl: string | null;
  startDate: string | null;
  endDate: string | null;
  isActive: boolean;
  archivedAt: string | null;
  sortOrder: number;
  items: PromotionItemDto[];
  createdAt: string;
  updatedAt: string;
}

export interface ValidatedPromotionInput {
  title: string;
  subtitle: string | null;
  badgeText: string | null;
  bannerTitle: string | null;
  description: string | null;
  footerText: string | null;
  lineOrderUrl: string | null;
  imageUrl: string;
  actionLabel: string;
  actionUrl: string | null;
  startDate: Date | null;
  endDate: Date | null;
  isActive: boolean;
  sortOrder: number;
  items: PromotionItemInput[];
}
