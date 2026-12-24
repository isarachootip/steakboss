"use client";

export interface PoSelectOption {
  id: string;
  code: string;
  name: string;
}

export function PoFormMetaFields({
  isEdit,
  poNo,
  onPoNoChange,
  factoryId,
  onFactoryChange,
  dcId,
  onDcChange,
  supplierName,
  onSupplierNameChange,
  expectedDate,
  onExpectedDateChange,
  factories,
  dcs,
}: {
  isEdit: boolean;
  poNo: string;
  onPoNoChange: (v: string) => void;
  factoryId: string;
  onFactoryChange: (id: string, name?: string) => void;
  dcId: string;
  onDcChange: (id: string) => void;
  supplierName: string;
  onSupplierNameChange: (v: string) => void;
  expectedDate: string;
  onExpectedDateChange: (v: string) => void;
  factories: PoSelectOption[];
  dcs: PoSelectOption[];
}) {
  return (
    <div className="space-y-3 text-xs">
      {(factories.length > 0 || dcs.length > 0) && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {factories.length > 0 && (
            <label className="space-y-1 font-semibold">
              <span>สั่งผลิตจากโรงงาน (Factory)</span>
              <select
                value={factoryId}
                onChange={(e) => {
                  const found = factories.find((f) => f.id === e.target.value);
                  onFactoryChange(e.target.value, found?.name);
                }}
                className="sb-input text-sm"
              >
                {factories.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.code} · {f.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          {!isEdit && dcs.length > 0 && (
            <label className="space-y-1 font-semibold">
              <span>รับเข้าศูนย์กระจายสินค้า (DC)</span>
              <select
                value={dcId}
                onChange={(e) => onDcChange(e.target.value)}
                className="sb-input text-sm"
              >
                {dcs.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.code} · {d.name}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <label className="space-y-1 font-semibold">
          <span>เลขที่ PO {isEdit ? "" : "(เว้นว่างให้ระบบรันอัตโนมัติ)"}</span>
          <input
            disabled={isEdit}
            value={poNo}
            onChange={(e) => onPoNoChange(e.target.value)}
            placeholder="เช่น PO-202611-0001"
            className="sb-input text-sm font-mono uppercase disabled:opacity-60"
          />
        </label>
        <label className="space-y-1 font-semibold">
          <span>ผู้ขาย / โรงงาน *</span>
          <input
            required
            value={supplierName}
            onChange={(e) => onSupplierNameChange(e.target.value)}
            className="sb-input text-sm"
          />
        </label>
        <label className="space-y-1 font-semibold">
          <span>กำหนดส่งสินค้า *</span>
          <input
            required
            type="date"
            value={expectedDate}
            onChange={(e) => onExpectedDateChange(e.target.value)}
            className="sb-input text-sm"
          />
        </label>
      </div>
    </div>
  );
}
