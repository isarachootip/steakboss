import { NextResponse } from "next/server";
import { listCatalogProducts } from "@/services/product.service";
import { getStoreSettings, listCategories } from "@/services/settings.service";
import { getActivePaymentAccount } from "@/services/payment-account.service";

export async function GET() {
  const [products, categories, settings, activeAccount] = await Promise.all([
    listCatalogProducts(),
    listCategories(),
    getStoreSettings(),
    getActivePaymentAccount(),
  ]);

  return NextResponse.json({
    products,
    categories,
    settings: {
      bkkShipBaht: settings.bkkShipBaht,
      upcShipBaht: settings.upcShipBaht,
      freeShipThreshold: settings.freeShipThreshold,
      codFeeBaht: settings.codFeeBaht,
      phone: settings.phone,
      lineId: settings.lineId,
      lineOaUrl: settings.lineOaUrl,
      promptpayId: activeAccount.accountNumber,
      promptpayName: activeAccount.accountName,
      paymentAccount: activeAccount,
      facebookPage: settings.facebookPage,
    },
  });
}
