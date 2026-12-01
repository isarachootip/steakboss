import Link from "next/link";

export function LineLoginGateCard({
  title,
  description,
  nextPath,
  lineError,
}: {
  title: string;
  description: string;
  nextPath: string;
  lineError?: string;
}) {
  const loginHref = `/api/auth/line?next=${encodeURIComponent(nextPath)}`;

  return (
    <main className="min-h-screen bg-sb-bg text-sb-ink grid place-items-center p-4">
      <div className="sb-panel max-w-md w-full space-y-5 text-center">
        <div className="space-y-2">
          <p className="text-xs font-bold uppercase tracking-widest text-sb-pink2">
            SteakBoss Quick PO Portal
          </p>
          <h1 className="font-display font-extrabold text-2xl">{title}</h1>
          <p className="text-sm text-sb-mute">{description}</p>
        </div>

        {lineError && (
          <div className="rounded-xl bg-red-950/50 border border-sb-orange/50 px-3 py-2 text-xs text-sb-orange">
            เข้าสู่ระบบด้วย LINE ไม่สำเร็จ ({lineError}) กรุณาลองใหม่อีกครั้ง
          </div>
        )}

        <Link
          href={loginHref}
          className="w-full inline-flex items-center justify-center gap-2 rounded-xl px-5 py-3 font-bold text-white bg-[#06C755] hover:bg-[#05b34c] transition"
        >
          เข้าสู่ระบบด้วย LINE เพื่อดำเนินการต่อ
        </Link>

        <p className="text-xs text-sb-mute">
          ระบบใช้บัญชี LINE เพื่อยืนยันตัวตนและบันทึกประวัติการทำรายการ
        </p>
      </div>
    </main>
  );
}
