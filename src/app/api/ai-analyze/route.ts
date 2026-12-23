import { NextResponse } from "next/server";

interface AiAnalyzeBody {
  stats?: Record<string, unknown>;
  question?: string;
}

export async function POST(req: Request) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      { ok: false, error: "ยังไม่ได้ตั้งค่า GEMINI_API_KEY ในไฟล์ .env.local" },
      { status: 500 }
    );
  }

  let body: AiAnalyzeBody;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { ok: false, error: "ข้อมูลที่ส่งมาไม่ถูกต้อง" },
      { status: 400 }
    );
  }

  const stats = body?.stats ?? {};
  const question = typeof body?.question === "string" ? body.question.trim() : "";

  const systemPrompt = [
    "คุณคือผู้ช่วยสรุปสถิติสลากกินแบ่งรัฐบาลไทย หน้าที่คือสรุปให้สั้น กระชับ อ่านจบได้ใน 10 วินาที",
    "กฎสำคัญ:",
    "1. ใช้เฉพาะตัวเลขสถิติจาก JSON ที่ส่งให้เท่านั้น ห้ามคำนวณหรือแต่งตัวเลขเอง",
    "2. ห้ามใช้สัญลักษณ์ Markdown เช่น ###, **, * หรือ ` ให้เขียนเป็นข้อความธรรมดาอ่านง่าย ใช้ emoji หัวข้อสั้น ๆ ได้",
    "3. สรุปไม่เกิน 8-10 บรรทัด ตามโครงสร้างนี้:",
    "   🎯 เลขเด่นงวดนี้: (3-4 ตัว + เหตุผลสั้น ๆ)",
    "   🔥 เลขชน 3 สูตร: (เลขที่ติด ≥ 2 สูตร)",
    "   ✅ 2 ตัวเด่น: (คัด 3-4 คู่ พร้อมคะแนน pts)",
    "   🔢 3 ตัวน่าจับตา: หน้า 3 ตัว (2-3 ชุด) | ท้าย 3 ตัว (2-3 ชุด)",
    "   ⏳ สายดักค้างออก: (เลขที่ค้างออกนานสุด 1-2 ตัว)",
    "   💡 หมายเหตุ: สถิติใช้เพื่ออ้างอิงเท่านั้น ไม่รับประกันผลรางวัล",
    "4. หากผู้ใช้มีคำถามเพิ่มเติม ให้ตอบสั้น ๆ 1-2 บรรทัดต่อท้าย",
  ].join("\n");

  const userPrompt = question
    ? `ข้อมูลสถิติที่คำนวณไว้:\n${JSON.stringify(stats, null, 2)}\n\nคำถามเพิ่มเติมจากผู้ใช้: ${question}`
    : `ข้อมูลสถิติที่คำนวณไว้:\n${JSON.stringify(stats, null, 2)}\n\nช่วยสรุปบทวิเคราะห์เชิงสถิติสำหรับงวดถัดไปให้หน่อย`;

  try {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${encodeURIComponent(apiKey)}`;
    const res = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: systemPrompt }],
        },
        contents: [
          {
            role: "user",
            parts: [{ text: userPrompt }],
          },
        ],
        generationConfig: {
          temperature: 0.3,
          maxOutputTokens: 600,
        },
      }),
      cache: "no-store",
    });

    const data = await res.json();
    if (!res.ok) {
      const msg = data?.error?.message || `Gemini API ตอบกลับด้วยรหัส ${res.status}`;
      return NextResponse.json({ ok: false, error: msg }, { status: res.status });
    }

    const text =
      data?.candidates?.[0]?.content?.parts
        ?.map((p: { text?: string }) => p.text ?? "")
        .join("")
        .trim() || "";

    if (!text) {
      return NextResponse.json(
        { ok: false, error: "AI ไม่ส่งข้อความกลับมา กรุณาลองใหม่อีกครั้ง" },
        { status: 502 }
      );
    }

    return NextResponse.json({
      ok: true,
      model: "gemini-3.5-flash-lite",
      analysis: text,
      generatedAt: new Date().toISOString(),
    });
  } catch {
    return NextResponse.json(
      { ok: false, error: "ไม่สามารถเชื่อมต่อ Gemini API ได้ชั่วคราว" },
      { status: 502 }
    );
  }
}
