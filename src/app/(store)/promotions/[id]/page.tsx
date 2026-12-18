import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getPromotionById } from "@/services/promotion.service";
import { getStoreSettings } from "@/services/settings.service";
import { CampaignLandingView } from "@/components/store/promotions/CampaignLandingView";

export const dynamic = "force-dynamic";

interface CampaignPageProps {
  params: Promise<{ id: string }>;
}

export async function generateMetadata({
  params,
}: CampaignPageProps): Promise<Metadata> {
  const { id } = await params;
  const promotion = await getPromotionById(id);
  if (!promotion) return { title: "ไม่พบแคมเปญโปรโมชัน" };
  return {
    title: `${promotion.title} — โปรโมชัน SteakBoss`,
    description: promotion.subtitle || promotion.description || promotion.title,
    openGraph: {
      title: promotion.title,
      description: promotion.subtitle || promotion.description || promotion.title,
      images: [promotion.imageUrl],
    },
  };
}

export default async function CampaignDetailPage({ params }: CampaignPageProps) {
  const { id } = await params;
  const [promotion, settings] = await Promise.all([
    getPromotionById(id),
    getStoreSettings(),
  ]);

  if (!promotion || !promotion.isActive || promotion.archivedAt) {
    notFound();
  }

  return (
    <CampaignLandingView
      promotion={promotion}
      defaultLineUrl={settings.lineOaUrl}
    />
  );
}
