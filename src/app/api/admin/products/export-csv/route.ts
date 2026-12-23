import { NextResponse } from "next/server";
import { requireRole, MANAGER_ROLES } from "@/lib/auth/rbac";
import { listAdminProducts } from "@/services/product.service";
import { exportProductsCsvQuerySchema } from "@/schemas/product.schema";
import {
  buildProductsPriceCsv,
  filterProductsForExport,
} from "@/domain/product-csv-export";

export async function GET(req: Request) {
  const guard = await requireRole(MANAGER_ROLES);
  if (!guard.ok) return guard.response;

  const url = new URL(req.url);
  const parsed = exportProductsCsvQuerySchema.safeParse({
    category: url.searchParams.get("category") ?? undefined,
    q: url.searchParams.get("q") ?? undefined,
    stock: url.searchParams.get("stock") ?? undefined,
  });

  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "พารามิเตอร์ค้นหาไม่ถูกต้อง" },
      { status: 400 }
    );
  }

  const includeCost = guard.session.role === "OWNER";
  const products = await listAdminProducts(includeCost);
  const filtered = filterProductsForExport(products, parsed.data);
  const csv = buildProductsPriceCsv(filtered, { includeCost });
  const dateStamp = new Date().toISOString().slice(0, 10);

  return new NextResponse(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="steakboss-products-${dateStamp}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
