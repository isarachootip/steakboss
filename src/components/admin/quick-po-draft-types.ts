import { DEFAULT_QUICK_PO_SUPPLIER } from "@/domain/quick-po";
import type { QuickPoCustomerForm } from "@/domain/quick-po-draft";
import { toDateInputValue } from "./po-ui-helpers";

export {
  adjustCatalogDraftQty,
  buildKeyedProductMap,
  buildQuickPoPayload,
  computeDraftSummaryAndTotals,
  createCustomDraftRow,
  resolveEffectivePoCategory,
  switchCatalogDraftUnit,
  upsertCatalogDraftRow,
  type KeyedSummaryBadge,
  type QuickOrderDraftRow,
  type QuickPoCustomerForm,
} from "@/domain/quick-po-draft";

export function createInitialQuickPoForm(): QuickPoCustomerForm {
  return {
    customerName: "",
    customerPhone: "",
    supplierName: DEFAULT_QUICK_PO_SUPPLIER,
    expectedDate: toDateInputValue(),
    customerType: "INDIVIDUAL",
    taxCompanyName: "",
    taxId: "",
    taxAddress: "",
    note: "",
  };
}
