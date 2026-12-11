import { multiplyBaht, roundBaht } from "./money";

export interface AutoPoOrderItemPriceInput {
  orderItemId: string;
  quantity: number;
  unitPriceBaht: number;
}

export interface AutoPoOrderPricingResult {
  items: Array<{
    orderItemId: string;
    quantity: number;
    unitPriceBaht: number;
    lineTotalBaht: number;
  }>;
  subtotalBaht: number;
  shippingBaht: number;
  discountBaht: number;
  codFeeBaht: number;
  totalBaht: number;
}

export function calculateAutoPoOrderPricing(params: {
  items: readonly AutoPoOrderItemPriceInput[];
  shippingBaht: number;
  discountBaht: number;
  codFeeBaht: number;
}): AutoPoOrderPricingResult {
  const shippingBaht = roundBaht(Math.max(0, params.shippingBaht));
  const discountBaht = roundBaht(Math.max(0, params.discountBaht));
  const codFeeBaht = roundBaht(Math.max(0, params.codFeeBaht));

  const items = params.items.map((item) => {
    const unitPriceBaht = roundBaht(Math.max(0, item.unitPriceBaht));
    const lineTotalBaht = multiplyBaht(unitPriceBaht, item.quantity);
    return {
      orderItemId: item.orderItemId,
      quantity: item.quantity,
      unitPriceBaht,
      lineTotalBaht,
    };
  });

  const subtotalBaht = roundBaht(
    items.reduce((sum, item) => sum + item.lineTotalBaht, 0)
  );
  const totalBaht = roundBaht(
    Math.max(0, subtotalBaht - discountBaht + shippingBaht + codFeeBaht)
  );

  return {
    items,
    subtotalBaht,
    shippingBaht,
    discountBaht,
    codFeeBaht,
    totalBaht,
  };
}
