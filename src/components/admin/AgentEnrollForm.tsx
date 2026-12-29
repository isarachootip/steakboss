"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import { PasswordInput } from "@/components/ui/PasswordInput";

interface DcOption {
  id: string;
  code: string;
  name: string;
}

export function AgentEnrollForm({
  dcs,
  onEnrolled,
}: {
  dcs: DcOption[];
  onEnrolled: () => Promise<void>;
}) {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [dcId, setDcId] = useState(dcs[0]?.id ?? "");
  const [promptpayId, setPromptpayId] = useState("");
  const [canBuyWholesale, setCanBuyWholesale] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function enrollAgent(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      const res = await fetch("/api/admin/agents", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          phone,
          email: email.trim() || undefined,
          password: password || undefined,
          dcId: dcId || undefined,
          promptpayId,
          canBuyWholesale,
        }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(json.error || "เพิ่มตัวแทนไม่สำเร็จ");
        return;
      }
      setName("");
      setPhone("");
      setEmail("");
      setPassword("");
      setPromptpayId("");
      setCanBuyWholesale(false);
      await onEnrolled();
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={enrollAgent} className="sb-panel space-y-3">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 items-end">
        <input required placeholder="ชื่อตัวแทน SA *" value={name} onChange={(e) => setName(e.target.value)} className="sb-input text-sm" />
        <input required placeholder="เบอร์โทรศัพท์ *" value={phone} onChange={(e) => setPhone(e.target.value)} className="sb-input text-sm" />
        <input type="email" placeholder="อีเมลล็อกอินเว็บ (ไม่บังคับ)" value={email} onChange={(e) => setEmail(e.target.value)} className="sb-input text-sm" />
        <PasswordInput
          minLength={6}
          autoComplete="new-password"
          placeholder="รหัสผ่านเว็บ 6+ ตัว (ไม่บังคับ)"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="text-sm"
        />
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <input placeholder="พร้อมเพย์รับค่าคอมฯ" value={promptpayId} onChange={(e) => setPromptpayId(e.target.value)} className="sb-input text-sm max-w-[220px]" />
        <select value={dcId} onChange={(e) => setDcId(e.target.value)} className="sb-input text-sm max-w-[220px]">
          {dcs.map((d) => (
            <option key={d.id} value={d.id}>{d.name}</option>
          ))}
        </select>
        <label className="flex items-center gap-2 text-xs text-sb-ink px-2 py-2">
          <input type="checkbox" checked={canBuyWholesale} onChange={(e) => setCanBuyWholesale(e.target.checked)} />
          สิทธิ์ราคาส่ง (-20%)
        </label>
        <button type="submit" disabled={busy} className="sb-btn-pink text-xs ml-auto">
          <Plus className="w-4 h-4" /> เพิ่มตัวแทน SA
        </button>
      </div>
      {error && <p className="text-xs text-red-400">{error}</p>}
    </form>
  );
}
