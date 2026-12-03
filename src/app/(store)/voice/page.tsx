import type { Metadata } from "next";
import { JessyVoiceRoom } from "@/components/voice/JessyVoiceRoom";

export const metadata: Metadata = {
  title: "คุยเสียงสดกับน้อง Jessy · STEAKBOSS DC",
  description:
    "สั่งซื้อสเต๊กแช่แข็งด้วยเสียงสดกับน้อง Jessy AI แบบ Real-time พร้อมคำนวณราคาส่งและค่าส่งรถเย็นทันที",
};

export default function VoiceOrderPage() {
  return <JessyVoiceRoom />;
}
