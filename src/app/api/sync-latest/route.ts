import { NextResponse } from "next/server";

const THAI_MONTHS = [
  "ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.",
  "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค.",
];

async function fetchGloDraw(day: number, month: number, year: number) {
  const res = await fetch("https://www.glo.or.th/api/checking/getLotteryResult", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      date: String(day).padStart(2, "0"),
      month: String(month).padStart(2, "0"),
      year: String(year),
    }),
    cache: "no-store",
  });
  if (!res.ok) return null;
  const json = await res.json();
  const r = json?.response?.result;
  if (!r?.data?.first?.number?.[0]?.value) return null;
  const dStr: string = r.date;
  const [y, m, d] = dStr.split("-").map(Number);
  return {
    id: dStr,
    date: dStr,
    label: `${d} ${THAI_MONTHS[m - 1]} ${y + 543}`,
    firstPrize: r.data.first.number[0].value as string,
    front3: r.data.last3f.number.map((x: { value: string }) => x.value).slice(0, 2) as [string, string],
    back3: r.data.last3b.number.map((x: { value: string }) => x.value).slice(0, 2) as [string, string],
    back2: r.data.last2.number[0].value as string,
  };
}

export async function GET() {
  try {
    const now = new Date();
    const year = now.getFullYear();
    const month = now.getMonth() + 1;
    const candidates = [
      { day: 17, month, year },
      { day: 16, month, year },
      { day: 2, month, year },
      { day: 1, month, year },
      { day: 30, month: month === 1 ? 12 : month - 1, year: month === 1 ? year - 1 : year },
      { day: 17, month: month === 1 ? 12 : month - 1, year: month === 1 ? year - 1 : year },
      { day: 16, month: month === 1 ? 12 : month - 1, year: month === 1 ? year - 1 : year },
    ];

    for (const c of candidates) {
      const draw = await fetchGloDraw(c.day, c.month, c.year);
      if (draw) {
        return NextResponse.json({
          ok: true,
          connected: true,
          source: "www.glo.or.th",
          checkedAt: new Date().toISOString(),
          draw,
          message: `ซิงก์ผลสลากจริงล่าสุดจากสำนักงานสลากฯ สำเร็จ: งวด ${draw.label} (รางวัลที่ 1: ${draw.firstPrize}, ท้าย 2 ตัว: ${draw.back2})`,
        });
      }
    }

    return NextResponse.json({
      ok: false,
      connected: true,
      checkedAt: new Date().toISOString(),
      message: "ยังไม่พบผลรางวัลงวดใหม่จากสำนักงานสลากฯ",
    });
  } catch {
    return NextResponse.json(
      {
        ok: false,
        connected: false,
        checkedAt: new Date().toISOString(),
        message: "ไม่สามารถเชื่อมต่อ API สำนักงานสลากฯ ได้ชั่วคราว กรุณาลองใหม่อีกครั้ง",
      },
      { status: 502 }
    );
  }
}
