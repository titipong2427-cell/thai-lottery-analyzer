import { LotteryDraw } from "@/data/lotteryData";

/** แปลง YYYY-MM-DD เป็นเวลาท้องถิ่น (กัน timezone เลื่อนวัน/เดือน) */
export function parseLocalDate(dateStr: string): Date {
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export interface ScoringWeights {
  frequency: number; // % ความถี่รวม
  overdue: number; // % ระยะค้างออก
  momentum: number; // % โมเมนตัมระยะสั้น (6 งวดล่าสุด)
  seasonal: number; // % สถิติประจำเดือนที่กำลังวิเคราะห์
}

export const DEFAULT_WEIGHTS: ScoringWeights = {
  frequency: 35,
  overdue: 25,
  momentum: 20,
  seasonal: 20,
};

export interface DigitStat {
  digit: string;
  back2Total: number;
  back2Tens: number;
  back2Ones: number;
  firstPrizeTotal: number;
  front3Total: number;
  back3Total: number;
  overdueDraws: number;
  averageGap: number; // ค่าเฉลี่ยจำนวนงวดต่อการออก 1 ครั้ง
  gapRatio: number; // ค้างปัจจุบัน / ค่าเฉลี่ย (>1.0 = เกินค่าเฉลี่ย)
  recentMomentum: number;
  seasonalCount: number;
  score: number;
}

export interface CycleComparison {
  earlyMonth: {
    count: number;
    avgSum: number;
    oddPct: number;
    topDigits: { digit: string; count: number }[];
  };
  midMonth: {
    count: number;
    avgSum: number;
    oddPct: number;
    topDigits: { digit: string; count: number }[];
  };
}

export interface MonthlyHeatmapRow {
  monthIndex: number; // 0..11
  monthLabel: string;
  drawCount: number;
  counts: number[]; // length 10 (digits 0-9)
}

export interface DayOfWeekStat {
  dayIndex: number;
  dayLabel: string;
  count: number;
  avgSum: number;
}

export interface PatternSummary {
  doubleDraws: { label: string; back2: string }[];
  sequentialDraws: { label: string; back2: string }[];
  reversedPairs: { pair: string; count: number }[];
}

export interface BacktestResult {
  testedDraws: number;
  topK: number;
  hitAnyDigitCount: number; // มีเลขเด่นอย่างน้อย 1 ตัวในเลขท้าย 2 ตัว
  hitBothDigitsCount: number; // เลขท้าย 2 ตัวทั้งคู่มาจากเลขเด่น
  hitAnyRatePct: number;
  hitBothRatePct: number;
  recentLogs: {
    label: string;
    actual: string;
    predicted: string[];
    hits: number;
  }[];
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
  highCount: number;
  lowCount: number;
  averageSum: number;
  sumDistribution: { range: string; count: number }[];
  back2Pairs: { num: string; count: number }[];
  doubleCount: number;
  cycleComparison: CycleComparison;
  monthlyHeatmap: MonthlyHeatmapRow[];
  dayOfWeekStats: DayOfWeekStat[];
  transitionMatrix: number[][]; // [prevDigit][nextDigit]
  patterns: PatternSummary;
}

export interface CheckResult {
  ticket: string;
  matches: {
    drawLabel: string;
    date: string;
    prizes: string[];
  }[];
}

export const THAI_MONTHS = [
  "ม.ค.",
  "ก.พ.",
  "มี.ค.",
  "เม.ย.",
  "พ.ค.",
  "มิ.ย.",
  "ก.ค.",
  "ส.ค.",
  "ก.ย.",
  "ต.ค.",
  "พ.ย.",
  "ธ.ค.",
];

export const THAI_DAYS = ["อา.", "จ.", "อ.", "พ.", "พฤ.", "ศ.", "ส."];

function computeScore(
  freqNorm: number,
  overdueNorm: number,
  momentumNorm: number,
  seasonalNorm: number,
  weights: ScoringWeights
): number {
  const totalW = weights.frequency + weights.overdue + weights.momentum + weights.seasonal || 1;
  const raw =
    (freqNorm * weights.frequency +
      overdueNorm * weights.overdue +
      momentumNorm * weights.momentum +
      seasonalNorm * weights.seasonal) /
    totalW;
  return Math.round(raw * 100);
}

export function analyzeLotteryDraws(
  draws: LotteryDraw[],
  weights: ScoringWeights = DEFAULT_WEIGHTS,
  targetMonthIndex?: number
): AnalyticsSummary {
  const sorted = [...draws].sort((a, b) => b.date.localeCompare(a.date));
  const totalDraws = sorted.length;
  const latestDraw = sorted[0] ?? null;

  const activeMonth =
    targetMonthIndex !== undefined
      ? targetMonthIndex
      : latestDraw
      ? parseLocalDate(latestDraw.date).getMonth()
      : new Date().getMonth();

  const back2Total = Array(10).fill(0);
  const back2Tens = Array(10).fill(0);
  const back2Ones = Array(10).fill(0);
  const firstPrizeTotal = Array(10).fill(0);
  const front3Total = Array(10).fill(0);
  const back3Total = Array(10).fill(0);
  const recentMomentum = Array(10).fill(0);
  const lastSeenIndex = Array(10).fill(totalDraws);
  const seasonalCounts = Array(10).fill(0);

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

  // Cycle tracking (1-10 = ต้นเดือน, 11-31 = กลางเดือน)
  const earlyDigits = Array(10).fill(0);
  const midDigits = Array(10).fill(0);
  let earlyCount = 0;
  let earlySum = 0;
  let earlyOdd = 0;
  let midCount = 0;
  let midSum = 0;
  let midOdd = 0;

  // Monthly heatmap
  const monthlyHeatmap: MonthlyHeatmapRow[] = THAI_MONTHS.map((label, idx) => ({
    monthIndex: idx,
    monthLabel: label,
    drawCount: 0,
    counts: Array(10).fill(0),
  }));

  // Day of week
  const dowCounts = Array(7).fill(0);
  const dowSums = Array(7).fill(0);

  // Patterns
  const doubleDraws: { label: string; back2: string }[] = [];
  const sequentialDraws: { label: string; back2: string }[] = [];
  const reversedPairMap = new Map<string, number>();

  sorted.forEach((draw, idx) => {
    const dt = parseLocalDate(draw.date);
    const dayOfMonth = dt.getDate();
    const monthIdx = dt.getMonth();
    const dowIdx = dt.getDay();

    const b2 = draw.back2.padStart(2, "0");
    const d1 = Number(b2[0]);
    const d2 = Number(b2[1]);
    const sum = d1 + d2;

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

    if (monthIdx === activeMonth) {
      seasonalCounts[d1]++;
      seasonalCounts[d2]++;
    }

    monthlyHeatmap[monthIdx].drawCount++;
    monthlyHeatmap[monthIdx].counts[d1]++;
    monthlyHeatmap[monthIdx].counts[d2]++;

    dowCounts[dowIdx]++;
    dowSums[dowIdx] += sum;

    if (dayOfMonth <= 10) {
      earlyCount++;
      earlySum += sum;
      earlyDigits[d1]++;
      earlyDigits[d2]++;
      if (d1 % 2 === 1) earlyOdd++;
      if (d2 % 2 === 1) earlyOdd++;
    } else {
      midCount++;
      midSum += sum;
      midDigits[d1]++;
      midDigits[d2]++;
      if (d1 % 2 === 1) midOdd++;
      if (d2 % 2 === 1) midOdd++;
    }

    if (d1 === d2) {
      doubleCount++;
      doubleDraws.push({ label: draw.label, back2: b2 });
    }
    if (Math.abs(d1 - d2) === 1) {
      sequentialDraws.push({ label: draw.label, back2: b2 });
    }
    if (d1 !== d2) {
      const canonical = d1 < d2 ? `${d1}${d2}` : `${d2}${d1}`;
      reversedPairMap.set(canonical, (reversedPairMap.get(canonical) ?? 0) + 1);
    }

    [d1, d2].forEach((d) => {
      if (d % 2 === 0) evenCount++;
      else oddCount++;
      if (d >= 5) highCount++;
      else lowCount++;
    });

    totalSum += sum;
    const bucket = sumBuckets.find((b) => sum >= b.min && sum <= b.max);
    if (bucket) bucket.count++;

    pairMap.set(b2, (pairMap.get(b2) ?? 0) + 1);

    for (const ch of draw.firstPrize) {
      const n = Number(ch);
      if (!Number.isNaN(n)) firstPrizeTotal[n]++;
    }
    for (const f3 of draw.front3) {
      for (const ch of f3) {
        const n = Number(ch);
        if (!Number.isNaN(n)) front3Total[n]++;
      }
    }
    for (const b3 of draw.back3) {
      for (const ch of b3) {
        const n = Number(ch);
        if (!Number.isNaN(n)) back3Total[n]++;
      }
    }
  });

  // Transition matrix (chronological order: old -> new)
  const chrono = [...sorted].reverse();
  const transitionMatrix: number[][] = Array.from({ length: 10 }, () => Array(10).fill(0));
  for (let i = 0; i < chrono.length - 1; i++) {
    const prevDigits = Array.from(new Set(chrono[i].back2.padStart(2, "0").split("").map(Number)));
    const nextDigits = chrono[i + 1].back2.padStart(2, "0").split("").map(Number);
    for (const p of prevDigits) {
      for (const n of nextDigits) {
        transitionMatrix[p][n]++;
      }
    }
  }

  // Average gaps per digit
  const avgGaps = Array.from({ length: 10 }, (_, digit) => {
    const indices: number[] = [];
    sorted.forEach((d, idx) => {
      if (d.back2.padStart(2, "0").includes(String(digit))) {
        indices.push(idx);
      }
    });
    if (indices.length < 2) return totalDraws > 0 ? Number((totalDraws / Math.max(indices.length, 1)).toFixed(1)) : 0;
    let gapSum = 0;
    for (let i = 0; i < indices.length - 1; i++) {
      gapSum += indices[i + 1] - indices[i];
    }
    return Number((gapSum / (indices.length - 1)).toFixed(1));
  });

  const maxBack2 = Math.max(...back2Total, 1);
  const maxOverdue = Math.max(...lastSeenIndex, 1);
  const maxMomentum = Math.max(...recentMomentum, 1);
  const maxSeasonal = Math.max(...seasonalCounts, 1);

  const digitStats: DigitStat[] = Array.from({ length: 10 }, (_, d) => {
    const freqNorm = back2Total[d] / maxBack2;
    const overdueNorm = lastSeenIndex[d] / maxOverdue;
    const momentumNorm = recentMomentum[d] / maxMomentum;
    const seasonalNorm = seasonalCounts[d] / maxSeasonal;

    const score = computeScore(freqNorm, overdueNorm, momentumNorm, seasonalNorm, weights);
    const averageGap = avgGaps[d] || 1;
    const gapRatio = Number((lastSeenIndex[d] / averageGap).toFixed(2));

    return {
      digit: String(d),
      back2Total: back2Total[d],
      back2Tens: back2Tens[d],
      back2Ones: back2Ones[d],
      firstPrizeTotal: firstPrizeTotal[d],
      front3Total: front3Total[d],
      back3Total: back3Total[d],
      overdueDraws: lastSeenIndex[d],
      averageGap,
      gapRatio,
      recentMomentum: recentMomentum[d],
      seasonalCount: seasonalCounts[d],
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

  const reversedPairs = Array.from(reversedPairMap.entries())
    .map(([pair, count]) => ({ pair: `${pair[0]}${pair[1]} / ${pair[1]}${pair[0]}`, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 8);

  const cycleComparison: CycleComparison = {
    earlyMonth: {
      count: earlyCount,
      avgSum: earlyCount > 0 ? Number((earlySum / earlyCount).toFixed(1)) : 0,
      oddPct: earlyCount > 0 ? Math.round((earlyOdd / (earlyCount * 2)) * 100) : 50,
      topDigits: earlyDigits
        .map((count, d) => ({ digit: String(d), count }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 4),
    },
    midMonth: {
      count: midCount,
      avgSum: midCount > 0 ? Number((midSum / midCount).toFixed(1)) : 0,
      oddPct: midCount > 0 ? Math.round((midOdd / (midCount * 2)) * 100) : 50,
      topDigits: midDigits
        .map((count, d) => ({ digit: String(d), count }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 4),
    },
  };

  const dayOfWeekStats: DayOfWeekStat[] = THAI_DAYS.map((dayLabel, dayIndex) => ({
    dayIndex,
    dayLabel,
    count: dowCounts[dayIndex],
    avgSum: dowCounts[dayIndex] > 0 ? Number((dowSums[dayIndex] / dowCounts[dayIndex]).toFixed(1)) : 0,
  }));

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
    cycleComparison,
    monthlyHeatmap,
    dayOfWeekStats,
    transitionMatrix,
    patterns: {
      doubleDraws: doubleDraws.slice(0, 8),
      sequentialDraws: sequentialDraws.slice(0, 8),
      reversedPairs,
    },
  };
}

export function runBacktest(
  draws: LotteryDraw[],
  weights: ScoringWeights,
  topK: number = 4,
  testWindow: number = 12
): BacktestResult {
  const sorted = [...draws].sort((a, b) => b.date.localeCompare(a.date));
  const limit = Math.min(testWindow, Math.max(0, sorted.length - 12));

  let hitAnyDigitCount = 0;
  let hitBothDigitsCount = 0;
  const recentLogs: BacktestResult["recentLogs"] = [];

  for (let i = 0; i < limit; i++) {
    const target = sorted[i];
    const history = sorted.slice(i + 1);
    const targetMonth = parseLocalDate(target.date).getMonth();
    const res = analyzeLotteryDraws(history, weights, targetMonth);
    const predicted = res.digitStats
      .slice()
      .sort((a, b) => b.score - a.score)
      .slice(0, topK)
      .map((d) => d.digit);

    const b2 = target.back2.padStart(2, "0");
    const hits = b2.split("").filter((ch) => predicted.includes(ch)).length;
    if (hits >= 1) hitAnyDigitCount++;
    if (hits === 2) hitBothDigitsCount++;

    if (recentLogs.length < 8) {
      recentLogs.push({
        label: target.label,
        actual: b2,
        predicted,
        hits,
      });
    }
  }

  return {
    testedDraws: limit,
    topK,
    hitAnyDigitCount,
    hitBothDigitsCount,
    hitAnyRatePct: limit > 0 ? Math.round((hitAnyDigitCount / limit) * 100) : 0,
    hitBothRatePct: limit > 0 ? Math.round((hitBothDigitsCount / limit) * 100) : 0,
    recentLogs,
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

export interface NextDrawForecast {
  targetMonthIndex: number;
  targetMonthLabel: string;
  cycle: "early" | "mid";
  cycleLabel: string;
  sampleDrawsCount: number;
  topDigits: {
    digit: string;
    score: number;
    monthCount: number;
    cycleCount: number;
    totalCount: number;
  }[];
  suggestedPairs2D: {
    num: string;
    score: number;
    reason: string;
  }[];
  historicalBack2InMonthCycle: {
    label: string;
    back2: string;
  }[];
}

export function analyzeNextDrawForecast(
  draws: LotteryDraw[],
  targetMonthIndex: number,
  cycle: "early" | "mid",
  weights: ScoringWeights = DEFAULT_WEIGHTS
): NextDrawForecast {
  const base = analyzeLotteryDraws(draws, weights, targetMonthIndex);
  const matchingMonthCycle = draws
    .filter((d) => {
      const dt = parseLocalDate(d.date);
      const isMonth = dt.getMonth() === targetMonthIndex;
      const isEarly = dt.getDate() <= 10;
      return isMonth && (cycle === "early" ? isEarly : !isEarly);
    })
    .sort((a, b) => b.date.localeCompare(a.date));

  const monthCycleCounts = Array(10).fill(0);
  matchingMonthCycle.forEach((d) => {
    const b2 = d.back2.padStart(2, "0");
    monthCycleCounts[Number(b2[0])]++;
    monthCycleCounts[Number(b2[1])]++;
  });

  const maxMC = Math.max(...monthCycleCounts, 1);
  const cycleTopMap = new Map<string, number>();
  const cycleList =
    cycle === "early" ? base.cycleComparison.earlyMonth.topDigits : base.cycleComparison.midMonth.topDigits;
  cycleList.forEach((x) => cycleTopMap.set(x.digit, x.count));

  const scoredDigits = base.digitStats
    .map((stat) => {
      const d = Number(stat.digit);
      const mcNorm = monthCycleCounts[d] / maxMC;
      const cycleBonus = cycleTopMap.has(stat.digit) ? 15 : 0;
      // รวมคะแนนฐาน (70%) + สถิติตรงเดือน+รอบงวด (30%) + โบนัสเลขเด่นประจำรอบ
      const combinedScore = Math.min(
        99,
        Math.round(stat.score * 0.65 + mcNorm * 35 + cycleBonus * 0.5)
      );
      return {
        digit: stat.digit,
        score: combinedScore,
        monthCount: stat.seasonalCount,
        cycleCount: monthCycleCounts[d],
        totalCount: stat.back2Total,
      };
    })
    .sort((a, b) => b.score - a.score);

  const topDigits = scoredDigits.slice(0, 4);
  const pairCandidates: { num: string; score: number; reason: string }[] = [];

  for (let i = 0; i < topDigits.length; i++) {
    for (let j = i + 1; j < topDigits.length; j++) {
      const a = topDigits[i];
      const b = topDigits[j];
      const avg = Math.round((a.score + b.score) / 2);
      const num1 = `${a.digit}${b.digit}`;
      const num2 = `${b.digit}${a.digit}`;
      pairCandidates.push({
        num: num1,
        score: avg,
        reason: `จับคู่เลขเด่น #${i + 1} (${a.digit}) + #${j + 1} (${b.digit})`,
      });
      if (pairCandidates.length < 6) {
        pairCandidates.push({
          num: num2,
          score: Math.max(1, avg - 2),
          reason: `เลขกลับคู่เด่น (${b.digit}${a.digit})`,
        });
      }
    }
  }

  return {
    targetMonthIndex,
    targetMonthLabel: THAI_MONTHS[targetMonthIndex],
    cycle,
    cycleLabel: cycle === "early" ? "งวดวันที่ 1 (ต้นเดือน)" : "งวดวันที่ 16 (กลางเดือน)",
    sampleDrawsCount: matchingMonthCycle.length,
    topDigits,
    suggestedPairs2D: pairCandidates.sort((a, b) => b.score - a.score).slice(0, 6),
    historicalBack2InMonthCycle: matchingMonthCycle.slice(0, 6).map((d) => ({
      label: d.label,
      back2: d.back2,
    })),
  };
}

export interface MultiModelConsensus {
  hotTop: { digit: string; value: number }[];
  coldTop: { digit: string; value: number }[];
  seasonalTop: { digit: string; value: number }[];
  consensusDigits: { digit: string; votes: number; sources: string[] }[];
}

export interface ThreeDigitForecast {
  front3Top: { hundreds: string[]; tens: string[]; ones: string[] };
  back3Top: { hundreds: string[]; tens: string[]; ones: string[] };
  suggestedFront3: string[];
  suggestedBack3: string[];
}

export function analyzeMultiModelConsensus(
  draws: LotteryDraw[],
  targetMonthIndex: number,
  cycle: "early" | "mid"
): MultiModelConsensus {
  const base = analyzeLotteryDraws(draws, DEFAULT_WEIGHTS, targetMonthIndex);
  const hotTop = base.digitStats
    .slice()
    .sort((a, b) => b.back2Total - a.back2Total)
    .slice(0, 4)
    .map((d) => ({ digit: d.digit, value: d.back2Total }));

  const coldTop = base.digitStats
    .slice()
    .sort((a, b) => b.overdueDraws - a.overdueDraws)
    .slice(0, 4)
    .map((d) => ({ digit: d.digit, value: d.overdueDraws }));

  const forecast = analyzeNextDrawForecast(draws, targetMonthIndex, cycle, {
    frequency: 15,
    overdue: 10,
    momentum: 25,
    seasonal: 50,
  });
  const seasonalTop = forecast.topDigits.map((d) => ({ digit: d.digit, value: d.score }));

  const voteMap = new Map<string, string[]>();
  const addVotes = (list: { digit: string }[], label: string) => {
    list.forEach((item) => {
      const existing = voteMap.get(item.digit) ?? [];
      voteMap.set(item.digit, [...existing, label]);
    });
  };
  addVotes(hotTop, "ความถี่");
  addVotes(coldTop, "ค้างออก");
  addVotes(seasonalTop, "รอบ/เดือน");

  const consensusDigits = Array.from(voteMap.entries())
    .map(([digit, sources]) => ({ digit, votes: sources.length, sources }))
    .filter((x) => x.votes >= 2)
    .sort((a, b) => b.votes - a.votes || a.digit.localeCompare(b.digit));

  return { hotTop, coldTop, seasonalTop, consensusDigits };
}

export function analyzeThreeDigitForecast(draws: LotteryDraw[]): ThreeDigitForecast {
  const countPositions = (getter: (d: LotteryDraw) => [string, string]) => {
    const h = Array(10).fill(0);
    const t = Array(10).fill(0);
    const o = Array(10).fill(0);
    draws.forEach((draw) => {
      getter(draw).forEach((s) => {
        const padded = s.padStart(3, "0");
        h[Number(padded[0])]++;
        t[Number(padded[1])]++;
        o[Number(padded[2])]++;
      });
    });
    const top2 = (arr: number[]) =>
      arr
        .map((c, idx) => ({ digit: String(idx), c }))
        .sort((a, b) => b.c - a.c)
        .slice(0, 2)
        .map((x) => x.digit);
    return { hundreds: top2(h), tens: top2(t), ones: top2(o) };
  };

  const front3Top = countPositions((d) => d.front3);
  const back3Top = countPositions((d) => d.back3);

  const buildCombos = (pos: { hundreds: string[]; tens: string[]; ones: string[] }) => {
    const out: string[] = [];
    for (const h of pos.hundreds) {
      for (const t of pos.tens) {
        if (out.length < 4) out.push(`${h}${t}${pos.ones[0]}`);
      }
    }
    return out;
  };

  return {
    front3Top,
    back3Top,
    suggestedFront3: buildCombos(front3Top),
    suggestedBack3: buildCombos(back3Top),
  };
}

export interface StatisticalLabResult {
  expectedPerDigit: number;
  chiSquare: number;
  interpretation: string;
  zScores: { digit: string; count: number; zScore: number; status: "high" | "normal" | "low" }[];
  trend12Draws: { label: string; back2: string; sum: number }[];
}

export function analyzeStatisticalLab(draws: LotteryDraw[]): StatisticalLabResult {
  const sorted = [...draws].sort((a, b) => b.date.localeCompare(a.date));
  const counts = Array(10).fill(0);
  sorted.forEach((d) => {
    const b2 = d.back2.padStart(2, "0");
    counts[Number(b2[0])]++;
    counts[Number(b2[1])]++;
  });

  const totalObserved = sorted.length * 2;
  const expected = totalObserved / 10 || 1;
  let chiSquare = 0;
  const zScores = counts.map((count, idx) => {
    const diff = count - expected;
    chiSquare += (diff * diff) / expected;
    const z = Number((diff / Math.sqrt(expected)).toFixed(2));
    const status: "high" | "normal" | "low" = z >= 1.5 ? "high" : z <= -1.5 ? "low" : "normal";
    return { digit: String(idx), count, zScore: z, status };
  });

  const chiRounded = Number(chiSquare.toFixed(2));
  // Critical value df=9, alpha=0.05 ≈ 16.92
  const interpretation =
    chiRounded > 16.92
      ? "มีความเบี่ยงเบนจากความสุ่มอย่างมีนัยสำคัญ (p < 0.05) ในกลุ่มตัวอย่างชุดนี้"
      : "การกระจายตัวยังอยู่ในเกณฑ์ความผันผวนแบบสุ่มปกติ (Uniform Randomness)";

  const trend12Draws = sorted
    .slice(0, 12)
    .reverse()
    .map((d) => {
      const b2 = d.back2.padStart(2, "0");
      return {
        label: d.label.replace(/ 25\d\d/, ""),
        back2: b2,
        sum: Number(b2[0]) + Number(b2[1]),
      };
    });

  return {
    expectedPerDigit: Number(expected.toFixed(1)),
    chiSquare: chiRounded,
    interpretation,
    zScores: zScores.sort((a, b) => b.zScore - a.zScore),
    trend12Draws,
  };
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
