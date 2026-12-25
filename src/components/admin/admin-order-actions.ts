export async function uploadAdminOrderSlipApi(
  orderNo: string,
  slipBase64: string
): Promise<{ message: string }> {
  const res = await fetch(`/api/admin/orders/${encodeURIComponent(orderNo)}/slip`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ slipBase64 }),
  });
  const data = (await res.json().catch(() => ({}))) as {
    error?: string;
    orderStatus?: string;
    reason?: string;
  };
  if (!res.ok) {
    throw new Error(data.error || "แนบสลิปไม่สำเร็จ");
  }
  if (data.orderStatus === "PAID") {
    return { message: `แนบและตรวจสลิป ${orderNo} ผ่านแล้ว (ชำระเงินแล้ว)` };
  }
  return {
    message: `แนบสลิป ${orderNo} แล้ว · รอกดยืนยันรับยอด${data.reason ? ` (${data.reason})` : ""}`,
  };
}

export async function reviewAdminOrderSlipApi(
  orderNo: string,
  paymentId: string,
  decision: "APPROVE" | "REJECT"
): Promise<{ ok: boolean; message: string }> {
  const res = await fetch(`/api/admin/orders/${encodeURIComponent(orderNo)}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      paymentId,
      decision,
      rejectReason: decision === "REJECT" ? "สลิปไม่ชัดเจนหรือยอดไม่ตรง" : "",
    }),
  });
  const data = (await res.json().catch(() => ({}))) as { error?: string };
  if (!res.ok) {
    return { ok: false, message: data.error || "ตรวจสอบสลิปไม่สำเร็จ" };
  }
  return {
    ok: true,
    message: decision === "APPROVE" ? `อนุมัติสลิป ${orderNo} แล้ว` : `ปฏิเสธสลิป ${orderNo} แล้ว`,
  };
}
