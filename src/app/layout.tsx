import type { Metadata } from "next";
import { Noto_Sans_Thai } from "next/font/google";
import "./globals.css";

const notoSansThai = Noto_Sans_Thai({
  subsets: ["thai", "latin"],
  weight: ["300", "400", "500", "600", "700"],
  variable: "--font-noto-sans-thai",
});

export const metadata: Metadata = {
  title: "ระบบวิเคราะห์ลอตเตอรี่ไทย | Thai Lottery Analytics",
  description:
    "แดชบอร์ดวิเคราะห์สถิติสลากกินแบ่งรัฐบาลย้อนหลัง เลขเด่น เลขออกบ่อย เลขค้างนาน เครื่องมือสุ่มจัดชุดเลข และตรวจสลากออนไลน์",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="th" className={notoSansThai.variable}>
      <body className="font-sans antialiased bg-slate-950 text-slate-100 min-h-screen">
        {children}
      </body>
    </html>
  );
}
