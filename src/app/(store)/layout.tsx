import type { ReactNode } from "react";
import { getSession } from "@/lib/auth/session";
import { getStoreSettings } from "@/services/settings.service";
import { CartProvider } from "@/components/store/CartProvider";
import { StoreHeader } from "@/components/store/StoreHeader";
import { CartDrawer } from "@/components/store/CartDrawer";
import { StoreFooter } from "@/components/store/StoreFooter";
import { VoiceAssistantProvider } from "@/components/voice/VoiceAssistantProvider";
import { AssistantWidget } from "@/components/assistant/AssistantWidget";

export const dynamic = "force-dynamic";

export default async function StoreLayout({
  children,
}: {
  children: ReactNode;
}) {
  const [settings, session] = await Promise.all([
    getStoreSettings(),
    getSession(),
  ]);

  return (
    <CartProvider
      wholesaleMinPacks={settings.wholesaleMinPacks}
      isWholesaleRole={session?.role === "WHOLESALE"}
    >
      <VoiceAssistantProvider>
        <StoreHeader />
        <main className="min-h-[75dvh] w-full max-w-full overflow-x-clip">{children}</main>
        <StoreFooter
          phone={settings.phone}
          lineId={settings.lineId}
          lineOaUrl={settings.lineOaUrl}
          facebookPage={settings.facebookPage}
        />
        <CartDrawer freeShipThreshold={settings.freeShipThreshold} />
        <AssistantWidget lineOaUrl={settings.lineOaUrl} />
      </VoiceAssistantProvider>
    </CartProvider>
  );
}
