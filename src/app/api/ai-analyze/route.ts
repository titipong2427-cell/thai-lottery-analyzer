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
    "คุณคือผู้ช่วยสรุปสถิติหวยไทยสำหรับคนทั่วไป ให้เขียนภาษาไทยง่าย ๆ ชัดเจน อ่านรอบเดียวเข้าใจทันที ไม่ใช้ศัพท์เทคนิคหรือคำอังกฤษอย่าง pts หรือ seasonal",
    "กฎสำคัญ:",
    "1. ใช้เฉพาะตัวเลขจาก JSON ที่ส่งให้เท่านั้น ห้ามคิดหรือแต่งตัวเลขขึ้นเอง",
    "2. ห้ามใช้สัญลักษณ์ Markdown เช่น ###, **, * หรือ ` ให้เขียนเป็นข้อความธรรมดา และเว้นบรรทัดให้อ่านสบายตา",
    "3. สรุปสั้น ๆ ตามหัวข้อนี้ (แต่ละหัวข้อไม่เกิน 1-2 บรรทัด):",
    "   🎯 ภาพรวมงวดนี้: (บอกชื่อรอบงวด/เดือน และเลขตัวเดียวที่เด่นสุด 3-4 ตัว พร้อมเหตุผลภาษาชาวบ้าน เช่น ออกบ่อย หรือเคยออกเดือนนี้บ่อย)",
    "   🔥 เลขที่มาแรงจากหลายสูตร: (เลขที่ติดตั้งแต่ 2 สูตรขึ้นไป บอกสั้น ๆ ว่าแปลว่าเข้าเงื่อนไขทั้งความถี่และรอบงวด)",
    "   ✅ เลขท้าย 2 ตัวที่น่าดู: (คัด 3-4 คู่ เรียงจากคะแนนมากไปน้อย ใช้คำว่า คะแนน X แทน pts)",
    "   🔢 เลข 3 ตัวที่น่าดู: หน้า 3 ตัว (...) | ท้าย 3 ตัว (...)",
    "   ⏳ เลขที่หายไปนาน: (บอกเลขที่ยังไม่มา 1-2 ตัว พร้อมบอกว่าหายไปกี่งวดแล้ว)",
    "   💡 สรุปให้เลือกง่าย: (1 ประโยคสั้น ๆ แยกให้ชัดว่า ถ้าตามสถิติเน้นเลขไหน ถ้าชอบดักเลขที่หายไปนานดูเลขไหน)",
    "   ⚠️ หมายเหตุ: เป็นข้อมูลสถิติย้อนหลังเพื่ออ้างอิงเท่านั้น ไม่รับประกันผลรางวัล",
    "4. หากผู้ใช้มีคำถามเพิ่มเติม ให้ตอบสั้น ๆ 1-2 บรรทัดแบบเข้าใจง่ายต่อท้าย",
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
