import { NextResponse } from "next/server";

/**
 * ยังไม่ได้เชื่อมต่อแหล่งข้อมูลผลสลากทางการ
 * Endpoint นี้ตอบสถานะตามจริงเพื่อไม่ให้ผู้ใช้เข้าใจผิดว่าข้อมูลถูกซิงก์แล้ว
 * หากต้องการซิงก์อัตโนมัติ ให้ต่อแหล่งข้อมูลที่เชื่อถือได้ที่นี่
 */
export async function GET() {
  return NextResponse.json({
    ok: false,
    connected: false,
    checkedAt: new Date().toISOString(),
    message:
      "ยังไม่ได้เชื่อมต่อแหล่งข้อมูลผลสลากทางการ กรุณาเพิ่มงวดล่าสุดเองในแท็บตรวจสลาก & ประวัติ หรือนำเข้าไฟล์ JSON",
  });
}
