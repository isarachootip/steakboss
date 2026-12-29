"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Truck } from "lucide-react";
import { PasswordInput } from "@/components/ui/PasswordInput";
import { resolvePostLoginRedirect } from "@/domain/user-roles";

interface CustomerAuthCardProps {
  lineLoginEnabled: boolean;
  lineError: string | null;
  nextPath: string | null;
  onAuthenticated: () => Promise<void>;
}

export function CustomerAuthCard({
  lineLoginEnabled,
  lineError,
  nextPath,
  onAuthenticated,
}: CustomerAuthCardProps) {
  const router = useRouter();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [identifier, setIdentifier] = useState("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const lineHref = `/api/auth/line?next=${encodeURIComponent(nextPath || "/account")}`;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const endpoint = mode === "login" ? "/api/auth/login" : "/api/auth/register";
      const payload =
        mode === "login"
          ? { mode: "customer", identifier, password }
          : { name, phone, email, password };

      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as {
        error?: string;
        user?: { role?: string };
      };
      if (!res.ok) {
        setError(data.error || "ดำเนินการไม่สำเร็จ");
        setBusy(false);
        return;
      }

      const target = resolvePostLoginRedirect(data.user?.role ?? "CUSTOMER", nextPath);
      if (target !== "/account") {
        router.push(target);
        router.refresh();
        return;
      }
      await onAuthenticated();
    } catch {
      setError("การเชื่อมต่อเซิร์ฟเวอร์ขัดข้อง");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="sb-panel max-w-md mx-auto space-y-5">
      <div className="space-y-1.5 text-center">
        <h1 className="font-display font-extrabold text-2xl">เข้าสู่ระบบ SteakBoss</h1>
        <p className="text-xs text-sb-mute">
          รองรับทั้ง LINE Login และบัญชีอีเมล/เบอร์โทรศัพท์ สำหรับลูกค้า ตัวแทนขาย (SA) และลูกค้าขายส่ง
        </p>
      </div>

      {lineError && (
        <p className="text-xs text-sb-orange bg-red-950/40 border border-sb-orange/40 rounded-xl p-3 text-center">
          {lineError}
        </p>
      )}

      <a
        href={lineHref}
        className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-[#06C755] hover:bg-[#05b34c] text-white font-display font-bold py-3 px-6 text-sm transition"
      >
        เข้าสู่ระบบด้วย LINE
      </a>

      {!lineLoginEnabled && (
        <p className="text-[11px] text-sb-mute text-center">
          (LINE Login ยังไม่ได้ตั้งค่าในเซิร์ฟเวอร์ — สามารถเข้าสู่ระบบหรือสมัครด้วยเบอร์โทร/อีเมลด้านล่างได้ทันที)
        </p>
      )}

      <div className="flex items-center gap-3 text-[11px] text-sb-mute">
        <div className="h-px flex-1 bg-sb-line" />
        <span>หรือใช้อีเมล / เบอร์โทรศัพท์</span>
        <div className="h-px flex-1 bg-sb-line" />
      </div>

      <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-sb-panel2 border border-sb-line text-xs font-bold">
        {(["login", "register"] as const).map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => {
              setMode(tab);
              setError(null);
            }}
            className={`py-2 rounded-lg transition ${mode === tab ? "bg-sb-ink text-sb-bg" : "text-sb-mute"}`}
          >
            {tab === "login" ? "เข้าสู่ระบบ" : "สมัครสมาชิกใหม่"}
          </button>
        ))}
      </div>

      <form onSubmit={handleSubmit} className="space-y-3 text-left">
        {mode === "register" ? (
          <>
            <input
              required
              placeholder="ชื่อ-นามสกุล *"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="sb-input text-sm"
            />
            <input
              required
              type="tel"
              placeholder="เบอร์โทรศัพท์ (เช่น 0891234567) *"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="sb-input text-sm"
            />
            <input
              type="email"
              placeholder="อีเมล (ไม่บังคับ)"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="sb-input text-sm"
            />
          </>
        ) : (
          <input
            required
            type="text"
            autoComplete="username"
            placeholder="อีเมล หรือ เบอร์โทรศัพท์"
            value={identifier}
            onChange={(e) => setIdentifier(e.target.value)}
            className="sb-input text-sm"
          />
        )}

        <PasswordInput
          required
          minLength={mode === "register" ? 6 : 4}
          autoComplete={mode === "register" ? "new-password" : "current-password"}
          placeholder={mode === "register" ? "รหัสผ่าน (อย่างน้อย 6 ตัวอักษร) *" : "รหัสผ่าน"}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />

        {error && <p className="text-xs text-red-400">{error}</p>}

        <button type="submit" disabled={busy} className="sb-btn w-full text-sm">
          {busy ? "กำลังดำเนินการ..." : mode === "login" ? "เข้าสู่ระบบ" : "สมัครสมาชิก"}
        </button>
      </form>

      <div className="pt-3 border-t border-sb-line space-y-2 text-xs text-sb-mute text-center">
        <p>สั่งซื้อแบบไม่ได้ล็อกอิน? เช็กสถานะด้วยเลขคำสั่งซื้อและเบอร์โทร 4 ตัวท้ายได้</p>
        <div className="flex flex-wrap justify-center gap-2">
          <Link href="/track" className="sb-btn-dark inline-flex items-center gap-1.5 text-xs">
            <Truck className="w-3.5 h-3.5" /> ติดตามพัสดุ (Guest)
          </Link>
          <Link href="/admin-login" className="sb-btn-dark inline-flex items-center gap-1.5 text-xs">
            เข้าสู่ระบบพนักงาน / โรงงาน
          </Link>
        </div>
      </div>
    </div>
  );
}
