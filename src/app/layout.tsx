import type { Metadata, Viewport } from "next";
import { Noto_Sans_Thai } from "next/font/google";
import "./globals.css";

const notoSansThai = Noto_Sans_Thai({
  subsets: ["thai", "latin"],
  weight: ["300", "400", "500", "600", "700"],
  variable: "--font-noto-sans-thai",
});

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  themeColor: "#0b0f17",
};

export const metadata: Metadata = {
  title: "ระบบวิเคราะห์ลอตเตอรี่ไทย | Thai Lottery Analytics",
  description:
    "แดชบอร์ดวิเคราะห์สถิติสลากกินแบ่งรัฐบาลย้อนหลัง เลขเด่น เลขออกบ่อย เลขค้างนาน เครื่องมือสุ่มจัดชุดเลข และตรวจสลากออนไลน์",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "วิเคราะห์หวย",
  },
  icons: {
    icon: "/icon.svg",
    apple: "/icon.svg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="th" className={notoSansThai.variable}>
      <body className="font-sans antialiased bg-[#0b0f17] text-slate-100 min-h-screen overflow-x-hidden">
        {children}
      </body>
    </html>
  );
}
