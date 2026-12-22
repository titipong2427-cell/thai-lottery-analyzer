import { NextResponse } from "next/server";

export async function GET() {
  return NextResponse.json({
    ok: true,
    source: "thai-lottery-analyzer-api",
    syncedAt: new Date().toISOString(),
    message:
      "เชื่อมต่อ API Sync พร้อมใช้งาน — หากต้องการอัปเดตผลสลากงวดล่าสุดแบบเรียลไทม์ สามารถเพิ่มงวดใหม่หรือกดนำเข้า JSON จากแท็บตรวจสลาก & ประวัติได้ทันที",
    latestAvailableDate: "2026-12-16",
  });
}
