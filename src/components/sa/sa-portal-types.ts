export interface SaProductOption {
  id: string;
  sku: string;
  name: string;
  priceBaht: number;
  wholesalePriceBaht: number;
}

export interface SaDashboardDto {
  agent: {
    id: string;
    agentCode: string;
    status: string;
    bankName: string;
    bankAccountNo: string;
    bankAccountName: string;
    promptpayId: string;
    cycleStartsAt: string;
    cycleEndsAt: string;
    expiredAt: string | null;
    user: { id: string; name: string; phone: string | null; canBuyWholesale: boolean };
    dc: { id: string; code: string; name: string; phone: string; lineOaUrl: string };
  };
  referralUrl: string;
  customerCount: number;
  quota: {
    deliveredVolumeBaht: number;
    quotaBaht: number;
    progressPct: number;
    remainingBaht: number;
    daysLeft: number;
    isMet: boolean;
  };
  summary: {
    pendingBaht: number;
    pendingCount: number;
    eligibleBaht: number;
    eligibleCount: number;
    paidBaht: number;
    paidCount: number;
  };
  recentEntries: Array<{
    id: string;
    orderNo: string;
    customerName: string;
    orderStatus: string;
    sourceType: string;
    ratePct: number;
    baseAmountBaht: number;
    commissionBaht: number;
    status: string;
    createdAt: string;
  }>;
  payouts: Array<{
    id: string;
    payoutNo: string;
    periodLabel: string;
    entryCount: number;
    totalAmountBaht: number;
    status: string;
    slipUrl: string | null;
    transferRef: string;
    paidAt: string | null;
  }>;
}

export interface SaCustomerRowDto {
  id: string;
  name: string;
  phone: string;
  hasLine: boolean;
  referredAt: string | null;
  orderCount: number;
  deliveredSpentBaht: number;
  lastOrderAt: string | null;
}
