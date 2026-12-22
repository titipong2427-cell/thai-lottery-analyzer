import { LotteryDraw } from "@/data/lotteryData";

export interface DigitStat {
  digit: string;
  back2Total: number;
  back2Tens: number;
  back2Ones: number;
  firstPrizeTotal: number;
  overdueDraws: number; // จำนวนงวดที่ไม่ออกในเลขท้าย 2 ตัว
  recentMomentum: number; // ความถี่ใน 6 งวดล่าสุด (เลขท้าย 2 ตัว)
  score: number; // คะแนนแนวโน้มรวม 0-100
}

export interface AnalyticsSummary {
  totalDraws: number;
  latestDraw: LotteryDraw | null;
  digitStats: DigitStat[];
  hotDigits: DigitStat[];
  coldDigits: DigitStat[];
  topRecommendedDigits: DigitStat[];
  oddCount: number;
  evenCount: number;
  highCount: number; // 5-9
  lowCount: number; // 0-4
  averageSum: number;
  sumDistribution: { range: string; count: number }[];
  back2Pairs: { num: string; count: number }[];
  doubleCount: number;
}

export interface CheckResult {
  ticket: string;
  matches: {
    drawLabel: string;
    date: string;
    prizes: string[];
  }[];
}

export function analyzeLotteryDraws(draws: LotteryDraw[]): AnalyticsSummary {
  const sorted = [...draws].sort((a, b) => b.date.localeCompare(a.date));
  const totalDraws = sorted.length;
  const latestDraw = sorted[0] ?? null;

  const back2Total = Array(10).fill(0);
  const back2Tens = Array(10).fill(0);
  const back2Ones = Array(10).fill(0);
  const firstPrizeTotal = Array(10).fill(0);
  const recentMomentum = Array(10).fill(0);
  const lastSeenIndex = Array(10).fill(totalDraws);

  let oddCount = 0;
  let evenCount = 0;
  let highCount = 0;
  let lowCount = 0;
  let totalSum = 0;
  let doubleCount = 0;

  const sumBuckets = [
    { range: "0–4", min: 0, max: 4, count: 0 },
    { range: "5–8", min: 5, max: 8, count: 0 },
    { range: "9–12", min: 9, max: 12, count: 0 },
    { range: "13–15", min: 13, max: 15, count: 0 },
    { range: "16–18", min: 16, max: 18, count: 0 },
  ];

  const pairMap = new Map<string, number>();

  sorted.forEach((draw, idx) => {
    const b2 = draw.back2.padStart(2, "0");
    const d1 = Number(b2[0]);
    const d2 = Number(b2[1]);

    back2Tens[d1]++;
    back2Ones[d2]++;
    back2Total[d1]++;
    back2Total[d2]++;

    if (lastSeenIndex[d1] === totalDraws) lastSeenIndex[d1] = idx;
    if (lastSeenIndex[d2] === totalDraws) lastSeenIndex[d2] = idx;

    if (idx < 6) {
      recentMomentum[d1]++;
      recentMomentum[d2]++;
    }

    if (d1 === d2) doubleCount++;

    [d1, d2].forEach((d) => {
      if (d % 2 === 0) evenCount++;
      else oddCount++;
      if (d >= 5) highCount++;
      else lowCount++;
    });

    const sum = d1 + d2;
    totalSum += sum;
    const bucket = sumBuckets.find((b) => sum >= b.min && sum <= b.max);
    if (bucket) bucket.count++;

    pairMap.set(b2, (pairMap.get(b2) ?? 0) + 1);

    for (const ch of draw.firstPrize) {
      const n = Number(ch);
      if (!Number.isNaN(n)) firstPrizeTotal[n]++;
    }
  });

  const maxBack2 = Math.max(...back2Total, 1);
  const maxOverdue = Math.max(...lastSeenIndex, 1);
  const maxMomentum = Math.max(...recentMomentum, 1);

  const digitStats: DigitStat[] = Array.from({ length: 10 }, (_, d) => {
    const freqNorm = back2Total[d] / maxBack2;
    const overdueNorm = lastSeenIndex[d] / maxOverdue;
    const momentumNorm = recentMomentum[d] / maxMomentum;

    // น้ำหนักคะแนน: ความถี่รวม 40% + ระยะค้างออก 35% + โมเมนตัมระยะสั้น 25%
    const score = Math.round((freqNorm * 0.4 + overdueNorm * 0.35 + momentumNorm * 0.25) * 100);

    return {
      digit: String(d),
      back2Total: back2Total[d],
      back2Tens: back2Tens[d],
      back2Ones: back2Ones[d],
      firstPrizeTotal: firstPrizeTotal[d],
      overdueDraws: lastSeenIndex[d],
      recentMomentum: recentMomentum[d],
      score,
    };
  });

  const hotDigits = [...digitStats].sort((a, b) => b.back2Total - a.back2Total || b.firstPrizeTotal - a.firstPrizeTotal).slice(0, 4);
  const coldDigits = [...digitStats].sort((a, b) => b.overdueDraws - a.overdueDraws || a.back2Total - b.back2Total).slice(0, 4);
  const topRecommendedDigits = [...digitStats].sort((a, b) => b.score - a.score).slice(0, 5);

  const back2Pairs = Array.from(pairMap.entries())
    .map(([num, count]) => ({ num, count }))
    .sort((a, b) => b.count - a.count || a.num.localeCompare(b.num))
    .slice(0, 8);

  return {
    totalDraws,
    latestDraw,
    digitStats,
    hotDigits,
    coldDigits,
    topRecommendedDigits,
    oddCount,
    evenCount,
    highCount,
    lowCount,
    averageSum: totalDraws > 0 ? Number((totalSum / totalDraws).toFixed(1)) : 0,
    sumDistribution: sumBuckets.map(({ range, count }) => ({ range, count })),
    back2Pairs,
    doubleCount,
  };
}

export function generateSmartNumbers(options: {
  count: number;
  digits: 2 | 3;
  favoriteDigits: string[];
  avoidDouble: boolean;
  parity: "any" | "mixed" | "odd" | "even";
}): string[] {
  const { count, digits, favoriteDigits, avoidDouble, parity } = options;
  const pool = favoriteDigits.length > 0 ? favoriteDigits : ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9"];
  const results = new Set<string>();
  let attempts = 0;

  while (results.size < count && attempts < 1000) {
    attempts++;
    let num = "";
    for (let i = 0; i < digits; i++) {
      // โอกาส 65% เลือกจากเลขเด่นที่ผู้ใช้สนใจ
      const useFav = favoriteDigits.length > 0 && Math.random() < 0.65;
      const source = useFav ? pool : ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9"];
      num += source[Math.floor(Math.random() * source.length)];
    }

    if (avoidDouble && new Set(num.split("")).size < num.length) {
      continue;
    }

    const oddCount = num.split("").filter((c) => Number(c) % 2 === 1).length;
    if (parity === "odd" && oddCount !== digits) continue;
    if (parity === "even" && oddCount !== 0) continue;
    if (parity === "mixed" && (oddCount === 0 || oddCount === digits)) continue;

    results.add(num);
  }

  return Array.from(results);
}

export function checkLotteryTicket(ticketRaw: string, draws: LotteryDraw[]): CheckResult {
  const ticket = ticketRaw.replace(/\D/g, "").slice(0, 6);
  if (ticket.length !== 6) {
    return { ticket, matches: [] };
  }

  const front3 = ticket.slice(0, 3);
  const back3 = ticket.slice(3, 6);
  const back2 = ticket.slice(4, 6);

  const matches: CheckResult["matches"] = [];

  for (const draw of draws) {
    const prizes: string[] = [];
    if (ticket === draw.firstPrize) prizes.push("รางวัลที่ 1 (6,000,000 บาท)");
    if (draw.front3.includes(front3)) prizes.push(`เลขหน้า 3 ตัว (${front3})`);
    if (draw.back3.includes(back3)) prizes.push(`เลขท้าย 3 ตัว (${back3})`);
    if (back2 === draw.back2) prizes.push(`เลขท้าย 2 ตัว (${back2})`);

    if (prizes.length > 0) {
      matches.push({
        drawLabel: draw.label,
        date: draw.date,
        prizes,
      });
    }
  }

  return { ticket, matches };
}
