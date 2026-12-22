import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "ระบบวิเคราะห์ลอตเตอรี่ไทย | Thai Lottery Analytics",
    short_name: "วิเคราะห์หวย",
    description:
      "แดชบอร์ดวิเคราะห์สถิติสลากกินแบ่งรัฐบาลย้อนหลัง เลขเด่น รอบงวด รายเดือน แพทเทิร์น และ Watchlist",
    start_url: "/",
    display: "standalone",
    background_color: "#0b0f17",
    theme_color: "#0b0f17",
    orientation: "portrait",
    icons: [
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
        purpose: "any",
      },
    ],
  };
}
