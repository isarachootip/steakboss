"use client";

import { useState } from "react";
import { Database, Download, Upload } from "lucide-react";
import type { MasterDataImportResult } from "@/services/master-data-import.service";

interface MasterDataTransferCardProps {
  legacySqlitePath: string;
}

export function MasterDataTransferCard({
  legacySqlitePath,
}: MasterDataTransferCardProps) {
  const [zeroStock, setZeroStock] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<MasterDataImportResult | null>(null);

  async function runImport(payload: Record<string, unknown>) {
    setLoading(true);
    setError(null);
    setResult(null);
    try {
      const res = await fetch("/api/admin/system/master-data", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as {
        error?: string;
        result?: MasterDataImportResult;
      };
      if (!res.ok || !data.result) {
        setError(data.error || "นำเข้าข้อมูลไม่สำเร็จ");
        return;
      }
      setResult(data.result);
    } catch {
      setError("ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้");
    } finally {
      setLoading(false);
    }
  }

  async function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const text = await file.text();
      const snapshot: unknown = JSON.parse(text);
      await runImport({ mode: "json", zeroStock, snapshot });
    } catch {
      setError("ไฟล์ JSON ไม่ถูกต้อง กรุณาใช้ไฟล์ที่ได้จากปุ่ม Export");
    }
  }

  return (
    <div className="sb-panel border border-sky-500/35 bg-sky-950/15 space-y-4">
      <div className="flex items-start gap-3">
        <Database className="w-5 h-5 text-sky-400 shrink-0 mt-0.5" />
        <div>
          <h2 className="font-display font-bold text-lg text-sky-200">
            สำรอง / ย้ายข้อมูลหลัก (ลูกค้า + Product Master + ตั้งค่าร้าน)
          </h2>
          <p className="text-xs text-sb-mute mt-0.5">
            ใช้สำหรับสำรองข้อมูลเป็นไฟล์ JSON หรือย้ายลูกค้าและสินค้าจากฐานข้อมูล SQLite เดิมบน VPS เข้าสู่ PostgreSQL
            โดยไม่นำ Test Transaction มาด้วย
          </p>
        </div>
      </div>

      <label className="flex items-center gap-2 text-xs text-sb-mute cursor-pointer">
        <input
          type="checkbox"
          checked={zeroStock}
          onChange={(e) => setZeroStock(e.target.checked)}
          className="w-4 h-4 accent-sky-400"
        />
        <span>ตั้งสต็อกสินค้าทั้งหมดเป็น 0 และรีเซ็ตยอดใช้คูปองเป็น 0 ระหว่างนำเข้า (แนะนำสำหรับ Go-Live)</span>
      </label>

      {error && (
        <div className="rounded-xl bg-red-950/50 border border-red-500/50 px-3 py-2 text-sm text-red-300">
          {error}
        </div>
      )}

      {result && (
        <div className="rounded-xl bg-emerald-950/40 border border-emerald-600/50 px-3.5 py-2.5 text-xs text-emerald-200 space-y-1">
          <p className="font-bold text-sm text-sb-ok">นำเข้าข้อมูลหลักสำเร็จ</p>
          <p>
            หมวดหมู่ {result.categories} · สินค้า {result.products} รายการ · เซ็ต {result.bundleItems} ·
            ลูกค้า/ผู้ใช้ {result.users} คน · ที่อยู่ {result.addresses} · คูปอง {result.coupons} ·
            สไลด์ {result.heroSlides} · คู่มือ {result.cookingGuides}
          </p>
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        <a
          href="/api/admin/system/master-data"
          className="inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold bg-sb-panel2 border border-sb-line hover:border-sky-400 transition"
        >
          <Download className="w-4 h-4" />
          Export ข้อมูลหลัก (JSON)
        </a>

        <label className="inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold bg-sky-600 text-white hover:bg-sky-500 cursor-pointer transition">
          <Upload className="w-4 h-4" />
          {loading ? "กำลังนำเข้า..." : "Import จากไฟล์ JSON"}
          <input
            type="file"
            accept="application/json,.json"
            disabled={loading}
            onChange={handleFileSelect}
            className="hidden"
          />
        </label>

        {legacySqlitePath && (
          <button
            type="button"
            disabled={loading}
            onClick={() => runImport({ mode: "sqlite", zeroStock })}
            className="inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold bg-amber-600 text-white hover:bg-amber-500 disabled:opacity-40 transition"
          >
            <Database className="w-4 h-4" />
            {loading ? "กำลังย้ายข้อมูล..." : `ย้ายจาก SQLite เดิม (${legacySqlitePath})`}
          </button>
        )}
      </div>
    </div>
  );
}
