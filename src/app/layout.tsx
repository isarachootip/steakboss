import type { Metadata, Viewport } from "next";
import "@fontsource/kanit/500.css";
import "@fontsource/kanit/700.css";
import "@fontsource/kanit/800.css";
import "@fontsource/sarabun/400.css";
import "@fontsource/sarabun/600.css";
import "@fontsource/sarabun/700.css";
import "./globals.css";

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#0b0a09",
};

export const metadata: Metadata = {
  title: {
    default: "Steakboss สเต็กปรุงสำเร็จ — ส่งรถเย็นถึงบ้าน",
    template: "%s | Steakboss",
  },
  description:
    "สเต็กหมักปรุงสำเร็จแช่แข็ง -18°C หมู ไก่ อกไก่คลีน หมักพริกไทยดำสูตรต้นตำรับ ศูนย์จัดส่งทั่วประเทศ (DC-HUB) ภายใต้ Brand SteakBoss (208 ถนนรามอินทรา ซอยรามอินทรา 57 แยก 8 ท่าแร้ง บางเขน กรุงเทพมหานคร) ส่งรถเย็นทั่วประเทศ",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="th">
      <body className="font-sans antialiased min-h-[100dvh]">{children}</body>
    </html>
  );
}
