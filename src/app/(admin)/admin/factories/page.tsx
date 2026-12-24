import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth/session";
import { FactoriesManager } from "@/components/admin/FactoriesManager";

export const dynamic = "force-dynamic";

export default async function AdminFactoriesPage() {
  const session = await getSession();
  if (!session || session.role !== "OWNER") {
    redirect("/admin");
  }
  return <FactoriesManager />;
}
