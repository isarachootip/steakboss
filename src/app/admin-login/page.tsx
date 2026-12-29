"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { PasswordInput } from "@/components/ui/PasswordInput";
import { resolvePostLoginRedirect } from "@/domain/user-roles";

export default function AdminLoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "staff", email, password }),
      });
      const data = (await res.json()) as { error?: string; user?: { role?: string } };
      if (!res.ok) {
        setError(data.error || "เข้าสู่ระบบไม่สำเร็จ");
        setBusy(false);
        return;
      }
      const nextUrl = resolvePostLoginRedirect(data.user?.role ?? "ADMIN");
      router.push(nextUrl);
      router.refresh();
    } catch {
      setError("การเชื่อมต่อขัดข้อง");
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen grid place-items-center px-4 py-10">
      <div className="w-full max-w-md sb-panel space-y-6">
        <div className="text-center space-y-1">
          <div className="font-display font-extrabold text-3xl">
            STEAK<span className="text-sb-pink">BOSS</span> DC
          </div>
          <p className="text-sm text-sb-mute">เข้าสู่ระบบหลังบ้าน (Back-Office)</p>
        </div>

        <form onSubmit={onSubmit} className="space-y-4">
          <label className="block space-y-1.5 text-sm font-semibold">
            <span>อีเมล เบอร์โทร หรือชื่อผู้ใช้</span>
            <input
              type="text"
              required
              autoComplete="username"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="อีเมล เบอร์โทร หรือชื่อผู้ใช้ (เช่น owner, dc, agent, factory)"
              className="sb-input"
            />
          </label>
          <label className="block space-y-1.5 text-sm font-semibold">
            <span>รหัสผ่าน</span>
            <PasswordInput
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </label>
          {error && <p className="text-sm text-red-400">{error}</p>}
          <button type="submit" disabled={busy} className="sb-btn w-full">
            {busy ? "กำลังตรวจสอบ..." : "เข้าสู่ระบบหลังบ้าน"}
          </button>
        </form>

        <div className="text-center">
          <Link href="/" className="text-sm text-sb-pink2 hover:underline">
            ← กลับไปหน้าร้าน
          </Link>
        </div>
      </div>
    </div>
  );
}
