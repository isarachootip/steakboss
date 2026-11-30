import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { OWNER_ROLES, requireRole } from "@/lib/auth/rbac";
import { masterDataImportRequestSchema } from "@/schemas/master-data.schema";
import { exportMasterDataSnapshot } from "@/services/master-data-export.service";
import { importMasterDataSnapshot } from "@/services/master-data-import.service";
import {
  readMasterSnapshotFromSqliteFile,
  resolveLegacySqlitePath,
} from "@/services/sqlite-snapshot-reader.service";

const PATHS_TO_REVALIDATE = [
  "/",
  "/admin",
  "/admin/products",
  "/admin/customers",
  "/admin/content",
  "/admin/settings",
];

export async function GET() {
  const guard = await requireRole(OWNER_ROLES);
  if (!guard.ok) return guard.response;

  const snapshot = await exportMasterDataSnapshot();
  const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  return new NextResponse(JSON.stringify(snapshot, null, 2), {
    status: 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="steakboss-master-${stamp}.json"`,
    },
  });
}

export async function POST(req: Request) {
  const guard = await requireRole(OWNER_ROLES);
  if (!guard.ok) return guard.response;

  const body: unknown = await req.json().catch(() => null);
  const parsed = masterDataImportRequestSchema.safeParse(body);
  if (!parsed.success) {
    const msg = parsed.error.issues[0]?.message ?? "รูปแบบไฟล์ข้อมูลไม่ถูกต้อง";
    return NextResponse.json({ error: msg }, { status: 400 });
  }

  try {
    const snapshot =
      parsed.data.mode === "sqlite"
        ? (() => {
            const legacyPath = resolveLegacySqlitePath();
            if (!legacyPath) {
              throw new Error("ไม่พบไฟล์ SQLite เดิมบนเซิร์ฟเวอร์ (/app/data/steakboss.db)");
            }
            return readMasterSnapshotFromSqliteFile(legacyPath);
          })()
        : parsed.data.snapshot;

    const result = await importMasterDataSnapshot(snapshot, {
      zeroStock: parsed.data.zeroStock,
    });

    for (const p of PATHS_TO_REVALIDATE) {
      revalidatePath(p);
    }

    return NextResponse.json({ ok: true, result });
  } catch (err) {
    const message = err instanceof Error ? err.message : "นำเข้าข้อมูลไม่สำเร็จ";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
