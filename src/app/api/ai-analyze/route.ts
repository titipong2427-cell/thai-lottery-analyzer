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
    "คุณคือผู้ช่วยวิเคราะห์สถิติสลากกินแบ่งรัฐบาลไทยด้วยภาษาไทยที่กระชับ อ่านง่าย และเป็นกลาง",
    "กฎสำคัญ:",
    "1. ใช้เฉพาะตัวเลขสถิติจาก JSON ที่ส่งให้เท่านั้น ห้ามคำนวณหรือแต่งตัวเลขขึ้นมาใหม่",
    "2. สรุปประเด็นเด่นเป็นหัวข้อสั้น ๆ: ภาพรวมล่าสุด, เลขร้อน/ความถี่สูง, เลขค้างออกนาน, แนวโน้มเดือนที่วิเคราะห์, และคู่เลขที่น่าสนใจเชิงสถิติ",
    "3. หากผู้ใช้มีคำถามเฉพาะเจาะจง ให้ตอบคำถามนั้นโดยตรงจากข้อมูลที่มี",
    "4. ปิดท้ายด้วยหมายเหตุสั้น ๆ ว่าการออกสลากเป็นเหตุการณ์สุ่มอิสระ สถิติใช้เพื่อการวิเคราะห์และอ้างอิงเท่านั้น",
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
          temperature: 0.4,
          maxOutputTokens: 1024,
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
