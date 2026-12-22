import { db } from "@/lib/db";
import {
  getMissingDraftFields,
  type SavedCustomerAddress,
} from "@/domain/jessy-order-draft";
import type { JessyOrderDraft } from "@/schemas/jessy-order.schema";
import {
  buildJessyOrderCreatedReply,
  buildJessyProgressReply,
  type JessyReplyResult,
} from "./jessy-order-replies";
import { upsertCustomerFromLineProfile } from "./line-login.service";
import { createOrder } from "./order.service";
import { quoteCart } from "./quote.service";

export async function loadSavedCustomerAddress(
  userId?: string,
  lineUserId?: string
): Promise<{ savedAddress: SavedCustomerAddress | null; userRole?: string }> {
  const user = userId
    ? await db.user.findUnique({
        where: { id: userId },
        include: { addresses: { orderBy: { isDefault: "desc" }, take: 1 } },
      })
    : lineUserId
      ? await db.user.findUnique({
          where: { lineUserId },
          include: { addresses: { orderBy: { isDefault: "desc" }, take: 1 } },
        })
      : null;

  const addr = user?.addresses[0];
  return {
    userRole: user?.role,
    savedAddress: addr
      ? {
          recipientName: addr.recipientName,
          phone: addr.phone,
          addressLine: addr.addressLine,
          postalCode: addr.postalCode,
        }
      : null,
  };
}

export async function saveThreadDraft(
  threadId: string,
  draft: JessyOrderDraft | null
): Promise<void> {
  await db.chatThread.update({
    where: { id: threadId },
    data: {
      orderDraftJson: draft ? JSON.stringify(draft) : null,
      orderDraftUpdatedAt: draft ? new Date() : null,
    },
  });
}

export async function quoteDraftSafe(draft: JessyOrderDraft, isWholesaleRole: boolean) {
  return quoteCart(
    {
      items: draft.items,
      deliveryMethod: draft.deliveryMethod ?? "FACTORY_PICKUP",
      postalCode: draft.deliveryMethod === "COLD_CHAIN" ? draft.postalCode || "" : "",
      paymentMethod: "PROMPTPAY",
      couponCode: draft.couponCode || "",
    },
    { isWholesaleRole }
  );
}

export async function confirmJessyOrderDraft(params: {
  threadId: string;
  lineUserId: string;
  customerName: string;
  draft: JessyOrderDraft;
}): Promise<JessyReplyResult> {
  const missing = getMissingDraftFields(params.draft);
  if (missing.length > 0 || !params.draft.deliveryMethod) {
    const { savedAddress, userRole } = await loadSavedCustomerAddress(undefined, params.lineUserId);
    const quoted = await quoteDraftSafe(params.draft, userRole === "WHOLESALE");
    return buildJessyProgressReply({ draft: params.draft, quoted, savedAddress });
  }

  const user = await upsertCustomerFromLineProfile({
    userId: params.lineUserId,
    displayName: params.draft.customerName || params.customerName || "ลูกค้า LINE",
  });
  await db.chatThread.update({
    where: { id: params.threadId },
    data: { userId: user.id },
  });

  const created = await createOrder(
    {
      items: params.draft.items,
      customerName: params.draft.customerName || user.name,
      customerPhone: params.draft.customerPhone || "",
      customerEmail: "",
      deliveryMethod: params.draft.deliveryMethod,
      postalCode: params.draft.deliveryMethod === "COLD_CHAIN" ? params.draft.postalCode || "" : "",
      addressText: params.draft.deliveryMethod === "COLD_CHAIN" ? params.draft.addressText || "" : "",
      paymentMethod: "PROMPTPAY",
      couponCode: params.draft.couponCode || "",
      note: params.draft.note || "สั่งผ่านน้อง Jessy LINE",
      channel: "LINE",
    },
    user.id,
    user.role
  );

  await saveThreadDraft(params.threadId, null);
  return buildJessyOrderCreatedReply({
    orderNo: created.orderNo,
    totalBaht: created.totalBaht,
    status: created.status,
    deliveryMethod: created.deliveryMethod,
  });
}
