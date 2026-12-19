import { redirect } from "next/navigation";
import { ASSISTANT_VOICE_ROUTE } from "@/domain/assistant-widget-policy";

export default function VoiceOrderPage() {
  redirect(ASSISTANT_VOICE_ROUTE);
}
