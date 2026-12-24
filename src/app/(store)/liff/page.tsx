import { sanitizeNextPath } from "@/services/line-login.service";
import { LiffEntryView } from "@/components/store/LiffEntryView";

export const dynamic = "force-dynamic";

export default async function LiffEntryPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; ref?: string }>;
}) {
  const { next, ref } = await searchParams;
  const safeNext = next ? sanitizeNextPath(next) : "/";
  const liffId = process.env.NEXT_PUBLIC_LINE_LIFF_ID?.trim() ?? "";
  const refCode = ref?.trim() ?? "";

  return <LiffEntryView liffId={liffId} nextPath={safeNext} refCode={refCode} />;
}
