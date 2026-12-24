import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth/session";
import { DcManager } from "@/components/admin/DcManager";

export const dynamic = "force-dynamic";

export default async function AdminDcsPage() {
  const session = await getSession();
  if (!session || session.role !== "OWNER") {
    redirect("/admin");
  }
  return <DcManager />;
}
