"use client";

export function TrackingSearchForm({
  orderNo,
  phoneLast4,
  busy,
  onOrderNoChange,
  onPhoneLast4Change,
  onSubmit,
}: {
  orderNo: string;
  phoneLast4: string;
  busy: boolean;
  onOrderNoChange: (value: string) => void;
  onPhoneLast4Change: (value: string) => void;
  onSubmit: (e: React.FormEvent) => void;
}) {
  return (
    <form
      onSubmit={onSubmit}
      className="sb-panel grid grid-cols-1 sm:grid-cols-[1.4fr_1fr_auto] gap-3 items-end"
    >
      <label className="space-y-1.5 text-sm font-semibold">
        <span>เลขคำสั่งซื้อ</span>
        <input
          required
          value={orderNo}
          onChange={(e) => onOrderNoChange(e.target.value.toUpperCase())}
          placeholder="SB261128-AB12"
          className="sb-input uppercase"
        />
      </label>
      <label className="space-y-1.5 text-sm font-semibold">
        <span>เบอร์โทร 4 ตัวท้าย</span>
        <input
          required
          maxLength={4}
          inputMode="numeric"
          value={phoneLast4}
          onChange={(e) => onPhoneLast4Change(e.target.value.replace(/\D/g, ""))}
          placeholder="1234"
          className="sb-input"
        />
      </label>
      <button type="submit" disabled={busy} className="sb-btn">
        {busy ? "กำลังค้นหา..." : "ติดตามพัสดุ"}
      </button>
    </form>
  );
}
