"use client";

/* eslint-disable react-hooks/set-state-in-effect -- โหลดค่าจาก localStorage/นาฬิกาเครื่องเมื่อ mount เท่านั้น (หลีกเลี่ยง hydration mismatch) */

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  AlertTriangle,
  BarChart3,
  CalendarDays,
  CheckCircle2,
  Copy,
  Download,
  Flame,
  GitBranch,
  History,
  LayoutDashboard,
  Plus,
  RefreshCw,
  Search,
  Sliders,
  Snowflake,
  Sparkles,
  Ticket,
  Trash2,
  TrendingUp,
  Upload,
} from "lucide-react";
import { INITIAL_LOTTERY_DRAWS, LotteryDraw } from "@/data/lotteryData";
import {
  analyzeLotteryDraws,
  analyzeMultiModelConsensus,
  analyzeNextDrawForecast,
  analyzeStatisticalLab,
  analyzeThreeDigitForecast,
  checkLotteryTicket,
  DEFAULT_WEIGHTS,
  generateSmartNumbers,
  runBacktest,
  ScoringWeights,
  THAI_MONTHS,
} from "@/lib/analytics";

type TabKey =
  | "overview"
  | "seasonal"
  | "patterns"
  | "analytics"
  | "generator"
  | "history";

const STORAGE_KEY = "thai_lottery_draws_v3_glo";

export default function LotteryDashboard() {
  const [draws, setDraws] = useState<LotteryDraw[]>(INITIAL_LOTTERY_DRAWS);
  const [activeTab, setActiveTab] = useState<TabKey>("overview");
  const [hydrated, setHydrated] = useState(false);

  // Scoring weights & seasonal target month
  const [weights, setWeights] = useState<ScoringWeights>(DEFAULT_WEIGHTS);
  const [targetMonth, setTargetMonth] = useState<number>(0);
  const [targetCycle, setTargetCycle] = useState<"early" | "mid">("early");
  const [autoDrawInfo, setAutoDrawInfo] = useState<{
    todayText: string;
    nextDrawText: string;
    nextCycle: "early" | "mid";
    nextMonth: number;
    daysLeft: number;
  } | null>(null);
  const [backtestWindow, setBacktestWindow] = useState<number>(12);
  const [selectedTransitionDigit, setSelectedTransitionDigit] = useState<number>(5);

  // Generator states
  const [genDigits, setGenDigits] = useState<2 | 3>(2);
  const [genCount, setGenCount] = useState(6);
  const [favDigits, setFavDigits] = useState<string[]>([]);
  const [avoidDouble, setAvoidDouble] = useState(true);
  const [parity, setParity] = useState<"any" | "mixed" | "odd" | "even">("mixed");
  const [generatedNumbers, setGeneratedNumbers] = useState<string[]>([]);
  const [copied, setCopied] = useState(false);
  const [toastMsg, setToastMsg] = useState("");
  const [watchlist, setWatchlist] = useState<string[]>([]);
  const [watchInput, setWatchInput] = useState("");
  const [syncing, setSyncing] = useState(false);
  const [budgetEntries, setBudgetEntries] = useState<{ id: string; label: string; spent: number; won: number }[]>([]);
  const [budgetSpent, setBudgetSpent] = useState("");
  const [budgetWon, setBudgetWon] = useState("");

  // Checker & history states
  const [ticketInput, setTicketInput] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [importMessage, setImportMessage] = useState("");
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Add draw form
  const [showAddForm, setShowAddForm] = useState(false);
  const [newLabel, setNewLabel] = useState("");
  const [newDate, setNewDate] = useState("");
  const [newFirst, setNewFirst] = useState("");
  const [newBack2, setNewBack2] = useState("");
  const [newFront3, setNewFront3] = useState("");
  const [newBack3, setNewBack3] = useState("");
  const [formError, setFormError] = useState("");

  // AI Analysis (Gemini) states
  const [aiQuestion, setAiQuestion] = useState("");
  const [aiLoading, setAiLoading] = useState(false);
  const [aiResult, setAiResult] = useState("");
  const [aiError, setAiError] = useState("");

  const computeUpcomingDraw = (now: Date) => {
    const day = now.getDate();
    const month = now.getMonth();
    const year = now.getFullYear();

    let nextDay: number;
    let nextMonth: number;
    let nextYear: number;
    let nextCycle: "early" | "mid";

    if (day === 1) {
      nextDay = 1;
      nextMonth = month;
      nextYear = year;
      nextCycle = "early";
    } else if (day <= 16) {
      nextDay = 16;
      nextMonth = month;
      nextYear = year;
      nextCycle = "mid";
    } else {
      nextDay = 1;
      nextMonth = (month + 1) % 12;
      nextYear = month === 11 ? year + 1 : year;
      nextCycle = "early";
    }

    const startOfToday = new Date(year, month, day);
    const targetDate = new Date(nextYear, nextMonth, nextDay);
    const daysLeft = Math.max(
      0,
      Math.round((targetDate.getTime() - startOfToday.getTime()) / (1000 * 60 * 60 * 24))
    );

    return {
      todayText: `${day} ${THAI_MONTHS[month]} ${year + 543}`,
      nextDrawText: `${nextDay} ${THAI_MONTHS[nextMonth]} ${nextYear + 543}`,
      nextCycle,
      nextMonth,
      daysLeft,
    };
  };

  useEffect(() => {
    const info = computeUpcomingDraw(new Date());
    setAutoDrawInfo(info);
    setTargetCycle(info.nextCycle);
    setTargetMonth(info.nextMonth);
    try {
      const savedWatch = localStorage.getItem("thai_lottery_watchlist_v1");
      if (savedWatch) {
        const parsedW = JSON.parse(savedWatch) as string[];
        if (Array.isArray(parsedW)) setWatchlist(parsedW);
      }
      const savedBudget = localStorage.getItem("thai_lottery_budget_v1");
      if (savedBudget) {
        const parsedB = JSON.parse(savedBudget) as { id: string; label: string; spent: number; won: number }[];
        if (Array.isArray(parsedB)) setBudgetEntries(parsedB);
      }
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as LotteryDraw[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          setDraws(parsed);
        }
      }
    } catch {
      // ignore invalid storage
    } finally {
      setHydrated(true);
    }
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(draws));
      localStorage.setItem("thai_lottery_watchlist_v1", JSON.stringify(watchlist));
      localStorage.setItem("thai_lottery_budget_v1", JSON.stringify(budgetEntries));
    } catch {
      // ignore storage quota errors
    }
  }, [draws, watchlist, budgetEntries, hydrated]);

  const summary = useMemo(
    () => analyzeLotteryDraws(draws, weights, targetMonth),
    [draws, weights, targetMonth]
  );

  const handleAiAnalyze = async () => {
    setAiLoading(true);
    setAiError("");
    try {
      const payload = {
        stats: {
          totalDraws: summary.totalDraws,
          latestDraw: summary.latestDraw
            ? {
                label: summary.latestDraw.label,
                firstPrize: summary.latestDraw.firstPrize,
                back2: summary.latestDraw.back2,
                front3: summary.latestDraw.front3,
                back3: summary.latestDraw.back3,
              }
            : null,
          targetMonth: THAI_MONTHS[targetMonth],
          targetCycle: targetCycle === "early" ? "งวดวันที่ 1 (ต้นเดือน)" : "งวดวันที่ 16 (กลางเดือน)",
          nextDrawForecast: forecast,
          multiModelConsensus: consensus,
          threeDigitForecast: threeDigitForecast,
          hotDigits: summary.hotDigits.slice(0, 5).map((d) => ({
            digit: d.digit,
            back2Total: d.back2Total,
            overdueDraws: d.overdueDraws,
            recentMomentum: d.recentMomentum,
            seasonalCount: d.seasonalCount,
            score: Number(d.score.toFixed(1)),
          })),
          coldDigits: summary.coldDigits.slice(0, 5).map((d) => ({
            digit: d.digit,
            back2Total: d.back2Total,
            overdueDraws: d.overdueDraws,
          })),
          topRecommendedDigits: summary.topRecommendedDigits.slice(0, 5).map((d) => ({
            digit: d.digit,
            score: Number(d.score.toFixed(1)),
            overdueDraws: d.overdueDraws,
            seasonalCount: d.seasonalCount,
          })),
          topBack2Pairs: summary.back2Pairs.slice(0, 8),
          averageSum: Number(summary.averageSum.toFixed(2)),
          oddCount: summary.oddCount,
          evenCount: summary.evenCount,
          doubleCount: summary.doubleCount,
        },
        question: aiQuestion.trim(),
      };
      const res = await fetch("/api/ai-analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setAiError(json.error || "ไม่สามารถวิเคราะห์ด้วย AI ได้");
      } else {
        setAiResult(json.analysis);
      }
    } catch {
      setAiError("เกิดข้อผิดพลาดในการเชื่อมต่อเซิร์ฟเวอร์");
    } finally {
      setAiLoading(false);
    }
  };

  const backtest = useMemo(
    () => runBacktest(draws, weights, 4, backtestWindow),
    [draws, weights, backtestWindow]
  );

  const forecast = useMemo(
    () => analyzeNextDrawForecast(draws, targetMonth, targetCycle, weights),
    [draws, targetMonth, targetCycle, weights]
  );

  const consensus = useMemo(
    () => analyzeMultiModelConsensus(draws, targetMonth, targetCycle),
    [draws, targetMonth, targetCycle]
  );

  const threeDigitForecast = useMemo(
    () => analyzeThreeDigitForecast(draws),
    [draws]
  );

  const statLab = useMemo(
    () => analyzeStatisticalLab(draws),
    [draws]
  );

  useEffect(() => {
    if (generatedNumbers.length === 0 && summary.topRecommendedDigits.length > 0) {
      const top3 = summary.topRecommendedDigits.slice(0, 3).map((d) => d.digit);
      setFavDigits(top3);
      setGeneratedNumbers(
        generateSmartNumbers({
          count: 6,
          digits: 2,
          favoriteDigits: top3,
          avoidDouble: true,
          parity: "mixed",
        })
      );
    }
  }, [summary.topRecommendedDigits, generatedNumbers.length]);

  const checkResult = useMemo(() => {
    if (ticketInput.replace(/\D/g, "").length !== 6) return null;
    return checkLotteryTicket(ticketInput, draws);
  }, [ticketInput, draws]);

  const filteredDraws = useMemo(() => {
    const q = searchQuery.trim();
    if (!q) return [...draws].sort((a, b) => b.date.localeCompare(a.date));
    return [...draws]
      .sort((a, b) => b.date.localeCompare(a.date))
      .filter(
        (d) =>
          d.label.includes(q) ||
          d.firstPrize.includes(q) ||
          d.back2.includes(q) ||
          d.front3.some((x) => x.includes(q)) ||
          d.back3.some((x) => x.includes(q))
      );
  }, [draws, searchQuery]);

  const transitionData = useMemo(() => {
    const row = summary.transitionMatrix[selectedTransitionDigit] ?? Array(10).fill(0);
    return row.map((count, digit) => ({
      digit: String(digit),
      count,
    }));
  }, [summary.transitionMatrix, selectedTransitionDigit]);

  const maxHeatmapValue = useMemo(() => {
    let maxVal = 1;
    for (const row of summary.monthlyHeatmap) {
      for (const c of row.counts) {
        if (c > maxVal) maxVal = c;
      }
    }
    return maxVal;
  }, [summary.monthlyHeatmap]);

  const toggleFavDigit = (digit: string) => {
    setFavDigits((prev) =>
      prev.includes(digit) ? prev.filter((d) => d !== digit) : [...prev, digit]
    );
  };

  const handleGenerate = () => {
    const list = generateSmartNumbers({
      count: genCount,
      digits: genDigits,
      favoriteDigits: favDigits,
      avoidDouble,
      parity,
    });
    setGeneratedNumbers(list);
    setCopied(false);
  };

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(""), 2400);
  };

  const handleCopyText = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      showToast(label);
    } catch {
      showToast("ไม่สามารถคัดลอกอัตโนมัติได้");
    }
  };

  const handleDownloadSummaryPng = () => {
    const canvas = document.createElement("canvas");
    canvas.width = 1080;
    canvas.height = 1080;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    // Background Obsidian gradient
    const grad = ctx.createLinearGradient(0, 0, 1080, 1080);
    grad.addColorStop(0, "#0b0f17");
    grad.addColorStop(1, "#131c2e");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1080, 1080);

    // Gold border frame
    ctx.strokeStyle = "rgba(212, 175, 55, 0.45)";
    ctx.lineWidth = 6;
    ctx.strokeRect(42, 42, 996, 996);

    // Header
    ctx.fillStyle = "#d4af37";
    ctx.font = "bold 36px sans-serif";
    ctx.fillText("THAI LOTTERY ANALYTICS STUDIO", 90, 125);

    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 54px sans-serif";
    ctx.fillText(`${forecast.cycleLabel} • เดือน ${forecast.targetMonthLabel}`, 90, 200);

    ctx.fillStyle = "#94a3b8";
    ctx.font = "26px sans-serif";
    ctx.fillText(`ฐานข้อมูลสถิติ ${summary.totalDraws} งวดย้อนหลัง`, 90, 250);

    // Divider
    ctx.strokeStyle = "rgba(255,255,255,0.12)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(90, 290);
    ctx.lineTo(990, 290);
    ctx.stroke();

    // Top 4 digits
    ctx.fillStyle = "#94a3b8";
    ctx.font = "bold 28px sans-serif";
    ctx.fillText("เลขเด่นประจำงวด (Top 4)", 90, 355);

    forecast.topDigits.forEach((d, idx) => {
      const x = 90 + idx * 230;
      ctx.fillStyle = "rgba(212, 175, 55, 0.14)";
      ctx.fillRect(x, 385, 200, 145);
      ctx.strokeStyle = "rgba(212, 175, 55, 0.5)";
      ctx.strokeRect(x, 385, 200, 145);

      ctx.fillStyle = "#e5c158";
      ctx.font = "bold 76px sans-serif";
      ctx.fillText(d.digit, x + 78, 472);

      ctx.fillStyle = "#34d399";
      ctx.font = "22px sans-serif";
      ctx.fillText(`${d.score} pts`, x + 64, 512);
    });

    // Suggested 2D pairs
    ctx.fillStyle = "#94a3b8";
    ctx.font = "bold 28px sans-serif";
    ctx.fillText("ชุดเลขท้าย 2 ตัวแนะนำ", 90, 610);

    forecast.suggestedPairs2D.forEach((p, idx) => {
      const col = idx % 3;
      const row = Math.floor(idx / 3);
      const x = 90 + col * 310;
      const y = 640 + row * 115;
      ctx.fillStyle = "rgba(16, 185, 129, 0.1)";
      ctx.fillRect(x, y, 280, 92);
      ctx.strokeStyle = "rgba(16, 185, 129, 0.45)";
      ctx.strokeRect(x, y, 280, 92);

      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 48px sans-serif";
      ctx.fillText(p.num, x + 102, y + 63);
    });

    // Consensus footer
    const consensusText =
      consensus.consensusDigits.length > 0
        ? `เลขชน (≥2 สูตร): ${consensus.consensusDigits.map((c) => c.digit).join(", ")}`
        : "ไม่มีเลขชนในรอบนี้";
    ctx.fillStyle = "#e5c158";
    ctx.font = "bold 28px sans-serif";
    ctx.fillText(consensusText, 90, 920);

    ctx.fillStyle = "#64748b";
    ctx.font = "22px sans-serif";
    ctx.fillText("*เพื่อการศึกษาและวิเคราะห์ทางสถิติเท่านั้น ไม่รับประกันผลการออกรางวัล", 90, 985);

    const link = document.createElement("a");
    link.download = `lottery-summary-${forecast.targetMonthLabel}-${forecast.cycle}.png`;
    link.href = canvas.toDataURL("image/png");
    link.click();
    showToast("ดาวน์โหลดภาพสรุป PNG สำเร็จ");
  };

  const handleCopyForecastSummary = () => {
    const topStr = forecast.topDigits.map((d) => d.digit).join(" - ");
    const pairsStr = forecast.suggestedPairs2D.map((p) => p.num).join(", ");
    const text = `📊 สรุปวิเคราะห์ลอตเตอรี่ไทย\nงวดเป้าหมาย: ${forecast.cycleLabel} เดือน ${forecast.targetMonthLabel}${
      autoDrawInfo && targetCycle === autoDrawInfo.nextCycle && targetMonth === autoDrawInfo.nextMonth
        ? ` (${autoDrawInfo.nextDrawText})`
        : ""
    }\n✨ เลขเด่น Top 4: ${topStr}\n🎯 คู่ 2 ตัวแนะนำ: ${pairsStr}\n*ข้อมูลเพื่อการศึกษาทางสถิติ ไม่รับประกันผลรางวัล`;
    handleCopyText(text, "คัดลอกสรุปแนวทางสำหรับแชร์แล้ว");
  };

  const handleAddWatch = (num: string) => {
    const clean = num.replace(/\D/g, "").slice(0, 6);
    if (!clean) return;
    setWatchlist((prev) => (prev.includes(clean) ? prev : [clean, ...prev]));
    showToast(`บันทึกเลข ${clean} เข้า Watchlist แล้ว`);
  };

  const handleRemoveWatch = (num: string) => {
    setWatchlist((prev) => prev.filter((x) => x !== num));
  };

  const handleSyncLatest = async () => {
    setSyncing(true);
    try {
      const res = await fetch("/api/sync-latest");
      const data = await res.json();
      if (data?.ok && data?.draw) {
        const fetched = data.draw as LotteryDraw;
        setDraws((prev) => (prev.some((d) => d.id === fetched.id) ? prev : [fetched, ...prev]));
        setImportMessage(data.message);
        showToast(`ซิงก์งวด ${fetched.label} จาก GLO สำเร็จ`);
      } else if (data?.message) {
        setImportMessage(data.message);
        showToast("ไม่พบงวดใหม่จาก API");
      }
    } catch {
      showToast("ไม่สามารถเชื่อมต่อ API ซิงก์ได้");
    } finally {
      setSyncing(false);
    }
  };

  const handleCopyAll = async () => {
    if (generatedNumbers.length === 0) return;
    try {
      await navigator.clipboard.writeText(generatedNumbers.join(", "));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // clipboard unavailable
    }
  };

  const handleAddDraw = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError("");
    const f1 = newFirst.replace(/\D/g, "");
    const b2 = newBack2.replace(/\D/g, "");
    const f3Parts = newFront3
      .split(",")
      .map((s) => s.replace(/\D/g, ""))
      .filter((s) => s.length === 3);
    const b3Parts = newBack3
      .split(",")
      .map((s) => s.replace(/\D/g, ""))
      .filter((s) => s.length === 3);

    if (!newDate || !newLabel.trim()) {
      setFormError("กรุณากรอกวันที่และชื่อเรียกงวด");
      return;
    }
    if (f1.length !== 6) {
      setFormError("รางวัลที่ 1 ต้องเป็นตัวเลข 6 หลัก");
      return;
    }
    if (b2.length !== 2) {
      setFormError("เลขท้าย 2 ตัว ต้องเป็นตัวเลข 2 หลัก");
      return;
    }
    if (f3Parts.length !== 2 || b3Parts.length !== 2) {
      setFormError("กรุณากรอกเลขหน้า 3 ตัว และเลขท้าย 3 ตัว อย่างละ 2 ชุด คั่นด้วยเครื่องหมายจุลภาค (,)");
      return;
    }

    const draw: LotteryDraw = {
      id: `${newDate}-${Date.now()}`,
      date: newDate,
      label: newLabel.trim(),
      firstPrize: f1,
      back2: b2,
      front3: [f3Parts[0], f3Parts[1]],
      back3: [b3Parts[0], b3Parts[1]],
    };

    setDraws((prev) => [draw, ...prev]);
    setNewLabel("");
    setNewDate("");
    setNewFirst("");
    setNewBack2("");
    setNewFront3("");
    setNewBack3("");
    setShowAddForm(false);
  };

  const handleDeleteDraw = (id: string) => {
    setDraws((prev) => prev.filter((d) => d.id !== id));
  };

  const handleResetData = () => {
    setDraws(INITIAL_LOTTERY_DRAWS);
    setImportMessage("รีเซ็ตกลับเป็นชุดข้อมูลตัวอย่างเริ่มต้นแล้ว");
  };

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify(draws, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `thai-lottery-data-${draws.length}-draws.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as LotteryDraw[];
        const isTriple = (v: unknown) =>
          Array.isArray(v) && v.length === 2 && v.every((x) => /^\d{3}$/.test(String(x)));
        const isValid =
          Array.isArray(parsed) &&
          parsed.length > 0 &&
          parsed.every(
            (d) =>
              d &&
              typeof d.id === "string" &&
              typeof d.label === "string" &&
              /^\d{4}-\d{2}-\d{2}$/.test(String(d.date)) &&
              /^\d{6}$/.test(String(d.firstPrize)) &&
              /^\d{2}$/.test(String(d.back2)) &&
              isTriple(d.front3) &&
              isTriple(d.back3)
          );
        if (!isValid) {
          setImportMessage("ไฟล์ JSON ไม่ถูกต้อง ต้องมี id, label, date (YYYY-MM-DD), firstPrize 6 หลัก, back2 2 หลัก, front3/back3 อย่างละ 2 ชุด (3 หลัก) ครบทุกงวด");
          return;
        }
        setDraws(parsed);
        setImportMessage(`นำเข้าข้อมูลสำเร็จทั้งหมด ${parsed.length} งวด`);
      } catch {
        setImportMessage("ไม่สามารถอ่านไฟล์ JSON ได้ กรุณาตรวจสอบไฟล์อีกครั้ง");
      }
    };
    reader.readAsText(file);
    e.target.value = "";
  };

  const isSampleData =
    draws.length === INITIAL_LOTTERY_DRAWS.length &&
    draws.every((d, i) => d.id === INITIAL_LOTTERY_DRAWS[i]?.id);
  const totalDigitsAnalyzed = summary.oddCount + summary.evenCount || 1;
  const oddPct = Math.round((summary.oddCount / totalDigitsAnalyzed) * 100);
  const evenPct = 100 - oddPct;
  const highPct = Math.round((summary.highCount / totalDigitsAnalyzed) * 100);
  const lowPct = 100 - highPct;

  const tabs: { key: TabKey; label: string; icon: React.ReactNode }[] = [
    { key: "overview", label: "ภาพรวมสถิติ", icon: <LayoutDashboard className="w-4 h-4" /> },
    { key: "seasonal", label: "รอบงวด & รายเดือน", icon: <CalendarDays className="w-4 h-4" /> },
    { key: "patterns", label: "แพทเทิร์น & 3 ตัว", icon: <GitBranch className="w-4 h-4" /> },
    { key: "analytics", label: "วิเคราะห์เจาะลึก", icon: <BarChart3 className="w-4 h-4" /> },
    { key: "generator", label: "เลขเด่น & จัดชุด", icon: <Sparkles className="w-4 h-4" /> },
    { key: "history", label: "ตรวจสลาก & ประวัติ", icon: <History className="w-4 h-4" /> },
  ];

  const getHeatColor = (count: number) => {
    const ratio = count / maxHeatmapValue;
    if (count === 0) return "bg-slate-900/60 text-slate-600";
    if (ratio < 0.35) return "bg-emerald-950/80 text-emerald-300";
    if (ratio < 0.65) return "bg-emerald-700/70 text-emerald-50";
    if (ratio < 0.85) return "bg-amber-600/80 text-amber-50";
    return "bg-amber-400 text-slate-950 font-semibold";
  };

  return (
    <div className="min-h-screen">
      {/* Floating Toast Notification */}
      {toastMsg && (
        <div className="fixed bottom-5 right-5 z-50 flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-500 text-slate-950 font-semibold text-sm shadow-2xl shadow-emerald-500/30 animate-pulse">
          <CheckCircle2 className="w-4 h-4" />
          {toastMsg}
        </div>
      )}

      {/* Sticky Top Analysis Bar */}
      <div className="sticky top-0 z-40 bg-[#0b0f17]/85 backdrop-blur-xl border-b border-white/[0.07]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#e5c158] to-[#b89228] flex items-center justify-center shadow-lg shadow-[#d4af37]/15">
                <TrendingUp className="w-4.5 h-4.5 text-[#0b0f17]" />
              </div>
              <div>
                <p className="text-sm font-semibold text-white tracking-tight leading-tight">Thai Lottery Analytics</p>
                <p className="text-[11px] text-slate-400 leading-tight">Executive Studio • {summary.totalDraws} งวด</p>
              </div>
            </div>

            <button
              onClick={() => {
                if (autoDrawInfo) {
                  setTargetCycle(autoDrawInfo.nextCycle);
                  setTargetMonth(autoDrawInfo.nextMonth);
                }
                setActiveTab("overview");
                showToast("อัปเดตวิเคราะห์งวดถัดไปล่าสุดแล้ว");
              }}
              className="lg:hidden inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#d4af37] hover:bg-[#e5c158] text-[#0b0f17] text-xs font-semibold cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              วิเคราะห์งวดนี้
            </button>
          </div>

          <nav className="flex items-center gap-1 overflow-x-auto pb-1 lg:pb-0">
            {tabs.map((tab) => {
              const active = activeTab === tab.key;
              return (
                <button
                  key={tab.key}
                  onClick={() => setActiveTab(tab.key)}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs sm:text-sm font-medium whitespace-nowrap transition-all cursor-pointer ${
                    active
                      ? "bg-white/10 text-white border border-white/15 shadow-sm"
                      : "text-slate-400 hover:text-slate-100 hover:bg-white/[0.04] border border-transparent"
                  }`}
                >
                  {tab.icon}
                  {tab.label}
                </button>
              );
            })}
          </nav>

          <button
            onClick={() => {
              if (autoDrawInfo) {
                setTargetCycle(autoDrawInfo.nextCycle);
                setTargetMonth(autoDrawInfo.nextMonth);
              }
              setActiveTab("overview");
              showToast("อัปเดตวิเคราะห์งวดถัดไปล่าสุดแล้ว");
            }}
            className="hidden lg:inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#d4af37] hover:bg-[#e5c158] text-[#0b0f17] text-sm font-semibold whitespace-nowrap cursor-pointer shadow-md shadow-[#d4af37]/15 transition-colors"
          >
            <Sparkles className="w-4 h-4" />
            วิเคราะห์งวดนี้
          </button>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
        {/* Compact Executive Hero */}
        <header className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 bg-[#111827]/75 border border-white/[0.08] rounded-2xl p-5 sm:p-6 backdrop-blur">
          <div className="space-y-1.5">
            <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-white">
              ระบบวิเคราะห์ลอตเตอรี่ไทย
            </h1>
            <p className="text-sm text-slate-400">
              วิเคราะห์จากข้อมูล {summary.totalDraws} งวดในระบบ ครบทั้งรอบงวด รายเดือน แพทเทิร์นเลขตาม สถิติ 3 ตัว และ Backtest
            </p>
          </div>

          {summary.latestDraw && (
            <div className="flex flex-wrap items-center gap-5 bg-[#0b0f17]/80 border border-white/[0.08] rounded-xl px-5 py-3">
              <div>
                <p className="text-[11px] uppercase tracking-wider text-slate-400">งวดล่าสุด • {summary.latestDraw.label}</p>
                <p className="text-xl sm:text-2xl font-semibold tracking-[0.2em] text-[#e5c158] tabular-nums">
                  {summary.latestDraw.firstPrize}
                </p>
              </div>
              <div className="h-9 w-px bg-white/10 hidden sm:block" />
              <div>
                <p className="text-[11px] uppercase tracking-wider text-slate-400">เลขท้าย 2 ตัว</p>
                <p className="text-xl sm:text-2xl font-semibold tracking-widest text-emerald-400 tabular-nums">
                  {summary.latestDraw.back2}
                </p>
              </div>
            </div>
          )}
        </header>

        {isSampleData && (
          <div className="flex items-center gap-2.5 bg-emerald-500/10 border border-emerald-500/25 rounded-xl px-4 py-2.5 text-xs text-emerald-300">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
            <p>
              <strong>ข้อมูลจริงจากสำนักงานสลากกินแบ่งรัฐบาล (www.glo.or.th)</strong> — โหลดครบ {summary.totalDraws} งวด (ม.ค. 2567 – ธ.ค. 2569)
            </p>
          </div>
        )}

      {/* TAB 1: OVERVIEW */}
      {activeTab === "overview" && (
        <div className="space-y-6">
          {/* AI Analysis Card (Gemini) */}
          <div className="bg-gradient-to-br from-slate-900 via-slate-900/95 to-indigo-950/40 border border-indigo-500/30 rounded-2xl p-5 sm:p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-base sm:text-lg font-bold text-indigo-300 flex items-center gap-2">
                  <Sparkles className="w-5 h-5 text-indigo-400" />
                  วิเคราะห์สถิติด้วย AI (Gemini)
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  ส่งผลคำนวณสถิติจากระบบให้ Gemini ช่วยสรุปเป็นภาษาไทย (ห้ามใช้ AI คิดเลขเอง)
                </p>
              </div>
              <button
                type="button"
                onClick={handleAiAnalyze}
                disabled={aiLoading}
                className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 text-white text-sm font-medium transition cursor-pointer shrink-0"
              >
                {aiLoading ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    กำลังวิเคราะห์...
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" />
                    ให้ AI ช่วยวิเคราะห์
                  </>
                )}
              </button>
            </div>

            <input
              type="text"
              value={aiQuestion}
              onChange={(e) => setAiQuestion(e.target.value)}
              placeholder="คำถามเพิ่มเติม (ไม่บังคับ) เช่น เทียบเลข 2 กับ 6 หรือเน้นเลขค้างออก"
              className="w-full rounded-xl bg-slate-950/70 border border-slate-700/70 px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-indigo-400"
            />

            {aiError && (
              <div className="rounded-xl bg-rose-950/50 border border-rose-500/40 px-4 py-3 text-sm text-rose-200 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0 text-rose-400" />
                <span>{aiError}</span>
              </div>
            )}

            {aiResult && (
              <div className="rounded-xl bg-slate-950/70 border border-indigo-500/20 p-5 text-base sm:text-lg text-slate-100 whitespace-pre-wrap leading-relaxed">
                {aiResult}
              </div>
            )}
          </div>

          {/* Next Draw Forecast Card */}
          <div className="bg-gradient-to-br from-slate-900 via-slate-900/95 to-emerald-950/40 border border-amber-500/30 rounded-2xl p-5 sm:p-6 space-y-5">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-300 text-xs font-medium mb-1.5">
                  <Sparkles className="w-3.5 h-3.5" />
                  วิเคราะห์แนวทางงวดที่จะออกถัดไป (แยกตามรอบ &amp; เดือน)
                </div>
                <h2 className="text-xl font-semibold text-white">
                  {forecast.cycleLabel} • เดือน {forecast.targetMonthLabel}
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  อ้างอิงสถิติตรงเดือน+รอบงวด {forecast.sampleDrawsCount} งวด รวมกับฐานข้อมูลทั้งหมด {summary.totalDraws} งวด (เพื่อการศึกษาทางสถิติ ไม่รับประกันผล)
                </p>
                {autoDrawInfo && (
                  <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-950/80 border border-slate-700 text-slate-300">
                      <CalendarDays className="w-3.5 h-3.5 text-emerald-400" />
                      วันนี้: <strong className="text-white">{autoDrawInfo.todayText}</strong>
                    </span>
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-300">
                      งวดถัดไปอัตโนมัติ: <strong>{autoDrawInfo.nextDrawText}</strong>{" "}
                      ({autoDrawInfo.daysLeft === 0 ? "ออกวันนี้" : `อีก ${autoDrawInfo.daysLeft} วัน`})
                    </span>
                    {(targetCycle !== autoDrawInfo.nextCycle || targetMonth !== autoDrawInfo.nextMonth) && (
                      <button
                        onClick={() => {
                          setTargetCycle(autoDrawInfo.nextCycle);
                          setTargetMonth(autoDrawInfo.nextMonth);
                        }}
                        className="px-2.5 py-1 rounded-lg bg-amber-500/20 border border-amber-500/40 text-amber-300 hover:bg-amber-500/30 cursor-pointer"
                      >
                        กลับไปงวดถัดไปอัตโนมัติ
                      </button>
                    )}
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="flex bg-slate-950 border border-slate-800 rounded-xl p-1">
                  <button
                    onClick={() => setTargetCycle("early")}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition-colors ${targetCycle === "early"
                      ? "bg-emerald-500 text-slate-950"
                      : "text-slate-300 hover:text-white"
                      }`}
                  >
                    งวดวันที่ 1
                  </button>
                  <button
                    onClick={() => setTargetCycle("mid")}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition-colors ${targetCycle === "mid"
                      ? "bg-emerald-500 text-slate-950"
                      : "text-slate-300 hover:text-white"
                      }`}
                  >
                    งวดวันที่ 16
                  </button>
                </div>

                <select
                  value={targetMonth}
                  onChange={(e) => setTargetMonth(Number(e.target.value))}
                  className="bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-500"
                >
                  {THAI_MONTHS.map((m, idx) => (
                    <option key={m} value={idx}>
                      เดือน {m}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              {/* Top 4 Digits */}
              <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-4">
                <p className="text-xs text-slate-400 mb-3">เลขเด่นประจำงวด (Top 4 ตัว)</p>
                <div className="grid grid-cols-4 gap-2">
                  {forecast.topDigits.map((d, i) => (
                    <div
                      key={d.digit}
                      className={`rounded-xl p-2.5 text-center border ${i === 0
                        ? "bg-amber-500/20 border-amber-400/50"
                        : "bg-slate-900 border-slate-800"
                        }`}
                    >
                      <p className="text-2xl font-bold text-amber-300">{d.digit}</p>
                      <p className="text-[11px] text-emerald-300 font-medium">{d.score} pts</p>
                      <p className="text-[10px] text-slate-500 mt-0.5">รอบนี้ {d.cycleCount}x</p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Suggested 2-digit Pairs */}
              <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-4">
                <div className="flex items-center justify-between gap-2 mb-3">
                  <p className="text-xs text-slate-400">ชุดเลขท้าย 2 ตัวแนะนำ (คลิกคัดลอก)</p>
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={handleDownloadSummaryPng}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#d4af37]/20 hover:bg-[#d4af37]/30 border border-[#d4af37]/40 text-[11px] text-[#e5c158] cursor-pointer"
                    >
                      <Download className="w-3 h-3" />
                      ภาพ PNG
                    </button>
                    <button
                      onClick={handleCopyForecastSummary}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-[11px] text-emerald-300 cursor-pointer"
                    >
                      <Copy className="w-3 h-3" />
                      คัดลอกสรุป
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {forecast.suggestedPairs2D.map((pair) => (
                    <button
                      key={pair.num}
                      title={`${pair.reason} (คลิกเพื่อคัดลอก)`}
                      onClick={() => handleCopyText(pair.num, `คัดลอกเลข ${pair.num} แล้ว`)}
                      className="bg-slate-900 hover:bg-emerald-500/15 border border-emerald-500/30 hover:border-emerald-400 rounded-xl py-2.5 text-center transition-all cursor-pointer"
                    >
                      <p className="text-xl font-semibold tracking-widest text-white">{pair.num}</p>
                      <p className="text-[10px] text-emerald-400">{pair.score} pts</p>
                    </button>
                  ))}
                </div>
              </div>

              {/* Historical draws in same month & cycle */}
              <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-4">
                <p className="text-xs text-slate-400 mb-3">
                  สถิติออกจริง ({forecast.cycleLabel} เดือน {forecast.targetMonthLabel})
                </p>
                {forecast.historicalBack2InMonthCycle.length > 0 ? (
                  <div className="flex flex-wrap gap-2">
                    {forecast.historicalBack2InMonthCycle.map((item) => (
                      <div
                        key={item.label}
                        className="bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs"
                      >
                        <span className="text-slate-400">{item.label}: </span>
                        <span className="font-semibold text-amber-300">{item.back2}</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-slate-500">ยังไม่มีข้อมูลงวดตรงรอบ+เดือนนี้ในฐานข้อมูล</p>
                )}
              </div>
            </div>
          </div>

          {/* NEW: Multi-Model Consensus + 3-Digit Forecast + Watchlist */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Multi-Model Consensus */}
            <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5 space-y-4">
              <div>
                <h3 className="text-base font-semibold text-white">เทียบ 3 สูตร &amp; หาเลขชน</h3>
                <p className="text-xs text-slate-400">เลขที่ติด Top 4 จากหลายสูตรพร้อมกัน</p>
              </div>
              <div className="grid grid-cols-3 gap-2 text-center text-xs">
                <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-2">
                  <p className="text-amber-300 font-medium mb-1">ความถี่</p>
                  <p className="font-semibold text-white">{consensus.hotTop.map((x) => x.digit).join(" ")}</p>
                </div>
                <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-2">
                  <p className="text-sky-300 font-medium mb-1">ค้างออก</p>
                  <p className="font-semibold text-white">{consensus.coldTop.map((x) => x.digit).join(" ")}</p>
                </div>
                <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-2">
                  <p className="text-emerald-300 font-medium mb-1">รอบ/เดือน</p>
                  <p className="font-semibold text-white">{consensus.seasonalTop.map((x) => x.digit).join(" ")}</p>
                </div>
              </div>
              <div>
                <p className="text-xs text-slate-400 mb-2">เลขชน (ติด ≥ 2 สูตร)</p>
                <div className="flex flex-wrap gap-2">
                  {consensus.consensusDigits.length > 0 ? (
                    consensus.consensusDigits.map((c) => (
                      <span
                        key={c.digit}
                        className="px-2.5 py-1 rounded-lg bg-amber-500/20 border border-amber-400/40 text-amber-200 text-xs font-semibold"
                      >
                        เลข {c.digit} ({c.votes}/3 สูตร)
                      </span>
                    ))
                  ) : (
                    <span className="text-xs text-slate-500">ไม่มีเลขชนในรอบนี้</span>
                  )}
                </div>
              </div>
            </div>

            {/* 3-Digit Positional Forecast */}
            <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5 space-y-4">
              <div>
                <h3 className="text-base font-semibold text-white">วิเคราะห์เลข 3 ตัวเด่น</h3>
                <p className="text-xs text-slate-400">แยกตามหลักร้อย / สิบ / หน่วย (จากสถิติย้อนหลัง)</p>
              </div>
              <div className="space-y-3 text-xs">
                <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-3">
                  <p className="text-sky-300 font-medium mb-1.5">
                    เลขหน้า 3 ตัว (ร้อย:{threeDigitForecast.front3Top.hundreds.join(",")} • สิบ:{threeDigitForecast.front3Top.tens.join(",")} • หน่วย:{threeDigitForecast.front3Top.ones.join(",")})
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {threeDigitForecast.suggestedFront3.map((n) => (
                      <button
                        key={n}
                        onClick={() => handleAddWatch(n)}
                        className="px-2.5 py-1 rounded-lg bg-slate-900 border border-sky-500/30 hover:border-sky-400 text-white font-semibold tracking-wider cursor-pointer"
                      >
                        {n} +
                      </button>
                    ))}
                  </div>
                </div>
                <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-3">
                  <p className="text-purple-300 font-medium mb-1.5">
                    เลขท้าย 3 ตัว (ร้อย:{threeDigitForecast.back3Top.hundreds.join(",")} • สิบ:{threeDigitForecast.back3Top.tens.join(",")} • หน่วย:{threeDigitForecast.back3Top.ones.join(",")})
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {threeDigitForecast.suggestedBack3.map((n) => (
                      <button
                        key={n}
                        onClick={() => handleAddWatch(n)}
                        className="px-2.5 py-1 rounded-lg bg-slate-900 border border-purple-500/30 hover:border-purple-400 text-white font-semibold tracking-wider cursor-pointer"
                      >
                        {n} +
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Watchlist */}
            <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5 space-y-3">
              <div>
                <h3 className="text-base font-semibold text-white">Watchlist (เลขที่บันทึกไว้)</h3>
                <p className="text-xs text-slate-400">บันทึกเลขเก็บไว้เทียบกับงวดล่าสุดอัตโนมัติ</p>
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  maxLength={6}
                  placeholder="เพิ่มเลข 2–6 หลัก..."
                  value={watchInput}
                  onChange={(e) => setWatchInput(e.target.value.replace(/\D/g, "").slice(0, 6))}
                  className="flex-1 bg-slate-950 border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-white focus:outline-none focus:border-emerald-500"
                />
                <button
                  onClick={() => {
                    handleAddWatch(watchInput);
                    setWatchInput("");
                  }}
                  className="px-3 py-1.5 rounded-lg bg-emerald-500 text-slate-950 text-xs font-semibold cursor-pointer"
                >
                  บันทึก
                </button>
              </div>
              <div className="flex flex-wrap gap-2 max-h-28 overflow-y-auto">
                {watchlist.length === 0 ? (
                  <p className="text-xs text-slate-500">ยังไม่มีเลขใน Watchlist (คลิกเลข 3 ตัวหรือพิมพ์เพิ่มได้)</p>
                ) : (
                  watchlist.map((num) => {
                    const matchedLatest =
                      summary.latestDraw &&
                      (summary.latestDraw.back2 === num ||
                        summary.latestDraw.front3.includes(num) ||
                        summary.latestDraw.back3.includes(num) ||
                        summary.latestDraw.firstPrize === num);
                    return (
                      <span
                        key={num}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold border ${
                          matchedLatest
                            ? "bg-emerald-500/20 border-emerald-400 text-emerald-300"
                            : "bg-slate-950 border-slate-700 text-slate-200"
                        }`}
                      >
                        {num}
                        {matchedLatest && <span className="text-[10px]">✓</span>}
                        <button
                          onClick={() => handleRemoveWatch(num)}
                          className="text-slate-500 hover:text-rose-400 cursor-pointer"
                        >
                          ×
                        </button>
                      </span>
                    );
                  })
                )}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5">
              <p className="text-xs text-slate-400">จำนวนงวดที่วิเคราะห์</p>
              <p className="mt-2 text-3xl font-semibold text-white">{summary.totalDraws}</p>
              <p className="mt-1 text-xs text-emerald-400">ข้อมูลตัวอย่าง (นำเข้าข้อมูลจริงได้)</p>
            </div>

            <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5">
              <p className="text-xs text-slate-400 flex items-center gap-1.5">
                <Flame className="w-3.5 h-3.5 text-amber-400" />
                เลขออกบ่อยที่สุด (ท้าย 2 ตัว)
              </p>
              <div className="mt-2 flex items-center gap-2">
                {summary.hotDigits.slice(0, 3).map((d) => (
                  <span
                    key={d.digit}
                    className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-300 font-semibold text-lg flex items-center justify-center"
                  >
                    {d.digit}
                  </span>
                ))}
              </div>
              <p className="mt-2 text-xs text-slate-400">
                อันดับ 1 ออกซ้ำ {summary.hotDigits[0]?.back2Total ?? 0} ครั้ง
              </p>
            </div>

            <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5">
              <p className="text-xs text-slate-400 flex items-center gap-1.5">
                <Snowflake className="w-3.5 h-3.5 text-sky-400" />
                เลขค้างออกนานที่สุด
              </p>
              <div className="mt-2 flex items-center gap-2">
                {summary.coldDigits.slice(0, 3).map((d) => (
                  <span
                    key={d.digit}
                    className="w-10 h-10 rounded-xl bg-sky-500/15 border border-sky-500/30 text-sky-300 font-semibold text-lg flex items-center justify-center"
                  >
                    {d.digit}
                  </span>
                ))}
              </div>
              <p className="mt-2 text-xs text-slate-400">
                เลข {summary.coldDigits[0]?.digit} ห่างหาย {summary.coldDigits[0]?.overdueDraws ?? 0} งวด
              </p>
            </div>

            <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5">
              <p className="text-xs text-slate-400">Backtest Top-4 ({backtest.testedDraws} งวด)</p>
              <p className="mt-2 text-3xl font-semibold text-emerald-400">{backtest.hitAnyRatePct}%</p>
              <p className="mt-1 text-xs text-slate-400">
                เข้าอย่างน้อย 1 ตัว ({backtest.hitAnyDigitCount}/{backtest.testedDraws} งวด)
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 bg-slate-900/80 border border-slate-800 rounded-2xl p-5 sm:p-6">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h2 className="text-lg font-semibold text-white">ความถี่เลขเดี่ยว 0–9 (เลขท้าย 2 ตัว)</h2>
                  <p className="text-xs text-slate-400">แสดงจำนวนครั้งที่แต่ละตัวเลขปรากฏในเลขท้าย 2 ตัว</p>
                </div>
              </div>
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={summary.digitStats} margin={{ top: 10, right: 10, left: -16, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                    <XAxis dataKey="digit" stroke="#94a3b8" />
                    <YAxis stroke="#94a3b8" allowDecimals={false} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "#0f172a",
                        borderColor: "#334155",
                        borderRadius: "12px",
                        color: "#f8fafc",
                      }}
                    />
                    <Bar dataKey="back2Total" name="จำนวนครั้ง" radius={[8, 8, 0, 0]}>
                      {summary.digitStats.map((entry) => (
                        <Cell
                          key={`cell-${entry.digit}`}
                          fill={
                            summary.hotDigits.some((h) => h.digit === entry.digit)
                              ? "#f59e0b"
                              : "#10b981"
                          }
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5 sm:p-6 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-lg font-semibold text-white flex items-center gap-2">
                    <Sparkles className="w-5 h-5 text-amber-400" />
                    5 อันดับเลขเด่น
                  </h2>
                  <span className="text-xs px-2 py-0.5 rounded-full bg-slate-800 text-amber-300">
                    เดือน {THAI_MONTHS[targetMonth]}
                  </span>
                </div>
                <p className="text-xs text-slate-400 mt-1">
                  ความถี่ {weights.frequency}% • ค้าง {weights.overdue}% • โมเมนตัม {weights.momentum}% • รายเดือน {weights.seasonal}%
                </p>

                <div className="mt-4 space-y-2.5">
                  {summary.topRecommendedDigits.map((d, idx) => (
                    <div
                      key={d.digit}
                      className="flex items-center justify-between bg-slate-950/60 border border-slate-800 rounded-xl px-3.5 py-2.5"
                    >
                      <div className="flex items-center gap-3">
                        <span className="text-xs font-medium text-slate-500 w-5">#{idx + 1}</span>
                        <span className="w-9 h-9 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 font-semibold text-base flex items-center justify-center">
                          {d.digit}
                        </span>
                        <div>
                          <p className="text-sm font-medium text-white">ออก {d.back2Total} ครั้ง</p>
                          <p className="text-xs text-slate-400">
                            ค้าง {d.overdueDraws} • เดือนนี้ {d.seasonalCount}
                          </p>
                        </div>
                      </div>
                      <span className="text-sm font-semibold text-amber-300">{d.score} pts</span>
                    </div>
                  ))}
                </div>
              </div>

              <button
                onClick={() => setActiveTab("generator")}
                className="mt-5 w-full py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-medium text-sm transition-colors cursor-pointer"
              >
                ปรับน้ำหนักคะแนน / จัดชุดเลข
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: SEASONAL & CYCLE */}
      {activeTab === "seasonal" && (
        <div className="space-y-6">
          {/* Cycle Comparison */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="bg-slate-900/80 border border-emerald-500/25 rounded-2xl p-5 sm:p-6">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-semibold text-white">งวดต้นเดือน (วันที่ 1–2)</h2>
                <span className="text-xs px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-300">
                  {summary.cycleComparison.earlyMonth.count} งวด
                </span>
              </div>
              <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
                <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-3">
                  <p className="text-xs text-slate-400">ผลรวมเฉลี่ย</p>
                  <p className="text-2xl font-semibold text-emerald-400 mt-1">
                    {summary.cycleComparison.earlyMonth.avgSum}
                  </p>
                </div>
                <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-3">
                  <p className="text-xs text-slate-400">สัดส่วนเลขคี่</p>
                  <p className="text-2xl font-semibold text-amber-300 mt-1">
                    {summary.cycleComparison.earlyMonth.oddPct}%
                  </p>
                </div>
              </div>
              <div className="mt-4">
                <p className="text-xs text-slate-400 mb-2">เลขออกบ่อยในงวดต้นเดือน</p>
                <div className="flex gap-2">
                  {summary.cycleComparison.earlyMonth.topDigits.map((d) => (
                    <div
                      key={d.digit}
                      className="flex-1 bg-slate-950/70 border border-slate-800 rounded-xl py-2 text-center"
                    >
                      <p className="text-lg font-semibold text-white">{d.digit}</p>
                      <p className="text-[11px] text-slate-400">{d.count} ครั้ง</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="bg-slate-900/80 border border-amber-500/25 rounded-2xl p-5 sm:p-6">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-semibold text-white">งวดกลางเดือน (วันที่ 16–17)</h2>
                <span className="text-xs px-2.5 py-1 rounded-full bg-amber-500/15 text-amber-300">
                  {summary.cycleComparison.midMonth.count} งวด
                </span>
              </div>
              <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
                <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-3">
                  <p className="text-xs text-slate-400">ผลรวมเฉลี่ย</p>
                  <p className="text-2xl font-semibold text-emerald-400 mt-1">
                    {summary.cycleComparison.midMonth.avgSum}
                  </p>
                </div>
                <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-3">
                  <p className="text-xs text-slate-400">สัดส่วนเลขคี่</p>
                  <p className="text-2xl font-semibold text-amber-300 mt-1">
                    {summary.cycleComparison.midMonth.oddPct}%
                  </p>
                </div>
              </div>
              <div className="mt-4">
                <p className="text-xs text-slate-400 mb-2">เลขออกบ่อยในงวดกลางเดือน</p>
                <div className="flex gap-2">
                  {summary.cycleComparison.midMonth.topDigits.map((d) => (
                    <div
                      key={d.digit}
                      className="flex-1 bg-slate-950/70 border border-slate-800 rounded-xl py-2 text-center"
                    >
                      <p className="text-lg font-semibold text-white">{d.digit}</p>
                      <p className="text-[11px] text-slate-400">{d.count} ครั้ง</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Monthly Heatmap */}
          <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5 sm:p-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
              <div>
                <h2 className="text-lg font-semibold text-white">Heatmap รายเดือน (ม.ค.–ธ.ค. × เลข 0–9)</h2>
                <p className="text-xs text-slate-400">คลิกชื่อเดือนเพื่อตั้งเป็น &ldquo;เดือนเป้าหมาย&rdquo; สำหรับคำนวณคะแนนเลขเด่น</p>
              </div>
              <span className="text-xs text-amber-300">
                เดือนเป้าหมายปัจจุบัน: <strong>{THAI_MONTHS[targetMonth]}</strong>
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs text-center border-separate border-spacing-1">
                <thead>
                  <tr className="text-slate-400">
                    <th className="text-left px-2 py-1">เดือน (งวด)</th>
                    {["0", "1", "2", "3", "4", "5", "6", "7", "8", "9"].map((d) => (
                      <th key={d} className="py-1 font-medium">
                        {d}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {summary.monthlyHeatmap.map((row) => {
                    const isTarget = row.monthIndex === targetMonth;
                    return (
                      <tr key={row.monthIndex}>
                        <td className="text-left pr-2">
                          <button
                            onClick={() => setTargetMonth(row.monthIndex)}
                            className={`px-2 py-1.5 rounded-lg w-full text-left transition-colors cursor-pointer whitespace-nowrap ${isTarget
                              ? "bg-amber-500/20 text-amber-300 border border-amber-500/40 font-semibold"
                              : "hover:bg-slate-800 text-slate-300"
                              }`}
                          >
                            {row.monthLabel} <span className="text-slate-500">({row.drawCount})</span>
                          </button>
                        </td>
                        {row.counts.map((c, digitIdx) => (
                          <td
                            key={digitIdx}
                            className={`rounded-lg py-2 px-1 transition-colors ${getHeatColor(c)}`}
                          >
                            {c}
                          </td>
                        ))}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Day of Week */}
          <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5 sm:p-6">
            <h2 className="text-lg font-semibold text-white">สถิติตามวันในสัปดาห์ที่ออกรางวัล</h2>
            <p className="text-xs text-slate-400 mt-1 mb-4">จำนวนงวดและผลรวมเฉลี่ยแยกตามวันอาทิตย์–เสาร์</p>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={summary.dayOfWeekStats} margin={{ top: 10, right: 10, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                  <XAxis dataKey="dayLabel" stroke="#94a3b8" />
                  <YAxis stroke="#94a3b8" allowDecimals={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#0f172a",
                      borderColor: "#334155",
                      borderRadius: "12px",
                    }}
                  />
                  <Legend />
                  <Bar dataKey="count" name="จำนวนงวด" fill="#38bdf8" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="avgSum" name="ผลรวมเฉลี่ย" fill="#f59e0b" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: PATTERNS & 3-DIGIT */}
      {activeTab === "patterns" && (
        <div className="space-y-6">
          {/* Transition Matrix */}
          <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5 sm:p-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
              <div>
                <h2 className="text-lg font-semibold text-white">ตารางเลขตาม / เลขไหล (Transition Analysis)</h2>
                <p className="text-xs text-slate-400">
                  เมื่องวดก่อนหน้ามีเลขท้าย 2 ตัวที่เลือก งวดถัดไปตัวเลขใดมักจะตามมามากที่สุด
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {Array.from({ length: 10 }, (_, d) => (
                  <button
                    key={d}
                    onClick={() => setSelectedTransitionDigit(d)}
                    className={`w-8 h-8 rounded-lg text-sm font-semibold cursor-pointer ${selectedTransitionDigit === d
                      ? "bg-amber-500 text-slate-950"
                      : "bg-slate-950 border border-slate-800 text-slate-300 hover:border-slate-600"
                      }`}
                  >
                    {d}
                  </button>
                ))}
              </div>
            </div>

            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={transitionData} margin={{ top: 10, right: 10, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                  <XAxis dataKey="digit" stroke="#94a3b8" />
                  <YAxis stroke="#94a3b8" allowDecimals={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#0f172a",
                      borderColor: "#334155",
                      borderRadius: "12px",
                    }}
                  />
                  <Bar
                    dataKey="count"
                    name={`จำนวนครั้งที่ตามหลังเลข ${selectedTransitionDigit}`}
                    fill="#10b981"
                    radius={[8, 8, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* 3-digit Front vs Back */}
          <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5 sm:p-6">
            <h2 className="text-lg font-semibold text-white">ความถี่เลขหน้า 3 ตัว vs เลขท้าย 3 ตัว</h2>
            <p className="text-xs text-slate-400 mt-1 mb-4">เปรียบเทียบการออกของเลข 0–9 ในกลุ่มรางวัล 3 ตัว</p>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={summary.digitStats} margin={{ top: 10, right: 10, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                  <XAxis dataKey="digit" stroke="#94a3b8" />
                  <YAxis stroke="#94a3b8" allowDecimals={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#0f172a",
                      borderColor: "#334155",
                      borderRadius: "12px",
                    }}
                  />
                  <Legend />
                  <Bar dataKey="front3Total" name="เลขหน้า 3 ตัว" fill="#38bdf8" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="back3Total" name="เลขท้าย 3 ตัว" fill="#a78bfa" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Patterns + Average Gap Table */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5 sm:p-6 space-y-4">
              <h3 className="text-base font-semibold text-white">แพทเทิร์นเลขท้าย 2 ตัว</h3>

              <div>
                <p className="text-xs text-slate-400 mb-2">เลขเบิ้ลล่าสุด ({summary.doubleCount} งวดทั้งหมด)</p>
                <div className="flex flex-wrap gap-2">
                  {summary.patterns.doubleDraws.map((item, i) => (
                    <span
                      key={`${item.label}-${i}`}
                      className="px-2.5 py-1 rounded-lg bg-amber-500/15 border border-amber-500/30 text-amber-300 text-xs font-medium"
                    >
                      {item.back2} ({item.label})
                    </span>
                  ))}
                </div>
              </div>

              <div>
                <p className="text-xs text-slate-400 mb-2">เลขเรียง / พี่น้องล่าสุด</p>
                <div className="flex flex-wrap gap-2">
                  {summary.patterns.sequentialDraws.map((item, i) => (
                    <span
                      key={`${item.label}-${i}`}
                      className="px-2.5 py-1 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs font-medium"
                    >
                      {item.back2} ({item.label})
                    </span>
                  ))}
                </div>
              </div>

              <div>
                <p className="text-xs text-slate-400 mb-2">คู่เลขกลับที่ออกบ่อยสุด</p>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {summary.patterns.reversedPairs.map((rp) => (
                    <div
                      key={rp.pair}
                      className="bg-slate-950/70 border border-slate-800 rounded-xl p-2.5 text-center"
                    >
                      <p className="text-xs font-semibold text-white">{rp.pair}</p>
                      <p className="text-[11px] text-slate-400">{rp.count} ครั้ง</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5 sm:p-6">
              <h3 className="text-base font-semibold text-white mb-1">ระยะห่างเฉลี่ย vs ค้างปัจจุบัน</h3>
              <p className="text-xs text-slate-400 mb-3">ค่า Ratio &gt; 1.0 หมายถึงค้างออกเกินค่าเฉลี่ยของตัวเอง</p>
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="text-slate-400 border-b border-slate-800">
                    <tr>
                      <th className="py-2">เลข</th>
                      <th className="py-2">เฉลี่ย (งวด/ครั้ง)</th>
                      <th className="py-2">ค้างล่าสุด</th>
                      <th className="py-2 text-right">อัตราส่วน (Ratio)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {summary.digitStats
                      .slice()
                      .sort((a, b) => b.gapRatio - a.gapRatio)
                      .map((d) => (
                        <tr key={d.digit}>
                          <td className="py-2 font-semibold text-white">{d.digit}</td>
                          <td className="py-2 text-slate-300">{d.averageGap} งวด</td>
                          <td className="py-2 text-slate-300">{d.overdueDraws} งวด</td>
                          <td className="py-2 text-right">
                            <span
                              className={`px-2 py-0.5 rounded-full font-medium ${d.gapRatio >= 1.2
                                ? "bg-amber-500/20 text-amber-300"
                                : d.gapRatio >= 1.0
                                  ? "bg-emerald-500/20 text-emerald-300"
                                  : "bg-slate-800 text-slate-400"
                                }`}
                            >
                              {d.gapRatio}x
                            </span>
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: DEEP ANALYTICS */}
      {activeTab === "analytics" && (
        <div className="space-y-6">
          {/* Statistical Lab: Trend Line + Chi-Square / Z-Score */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-[#111827]/80 border border-white/[0.08] rounded-2xl p-5 sm:p-6">
              <h2 className="text-lg font-semibold text-white">กราฟแนวโน้มผลรวม 12 งวดล่าสุด</h2>
              <p className="text-xs text-slate-400 mt-1 mb-4">ดูการสวิงของผลรวมเลขท้าย 2 ตัว (หลักสิบ + หลักหน่วย)</p>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={statLab.trend12Draws} margin={{ top: 10, right: 12, left: -16, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                    <XAxis dataKey="label" stroke="#94a3b8" fontSize={11} />
                    <YAxis stroke="#94a3b8" domain={[0, 18]} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "#0b0f17",
                        borderColor: "rgba(255,255,255,0.12)",
                        borderRadius: "12px",
                      }}
                    />
                    <Line
                      type="monotone"
                      dataKey="sum"
                      name="ผลรวม 2 ตัว"
                      stroke="#e5c158"
                      strokeWidth={3}
                      dot={{ r: 4, fill: "#10b981" }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="bg-[#111827]/80 border border-white/[0.08] rounded-2xl p-5 sm:p-6 space-y-4">
              <div>
                <h2 className="text-lg font-semibold text-white">Statistical Lab (Chi-Square &amp; Z-Score)</h2>
                <p className="text-xs text-slate-400 mt-1">
                  ค่า Chi-Square: <strong className="text-[#e5c158]">{statLab.chiSquare}</strong> (ค่าคาดหวัง {statLab.expectedPerDigit} ครั้ง/เลข)
                </p>
                <p className="text-xs text-emerald-300 mt-1">{statLab.interpretation}</p>
              </div>
              <div className="grid grid-cols-5 gap-2 text-center text-xs">
                {statLab.zScores.map((z) => (
                  <div
                    key={z.digit}
                    className={`rounded-xl p-2 border ${
                      z.status === "high"
                        ? "bg-[#d4af37]/15 border-[#d4af37]/40 text-[#e5c158]"
                        : z.status === "low"
                        ? "bg-sky-500/10 border-sky-500/30 text-sky-300"
                        : "bg-[#0b0f17]/70 border-white/[0.07] text-slate-300"
                    }`}
                  >
                    <p className="text-base font-bold">{z.digit}</p>
                    <p className="text-[10px]">z: {z.zScore > 0 ? `+${z.zScore}` : z.zScore}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5 sm:p-6">
              <h2 className="text-lg font-semibold text-white">เปรียบเทียบหลักสิบ vs หลักหน่วย (ท้าย 2 ตัว)</h2>
              <p className="text-xs text-slate-400 mt-1 mb-4">ดูว่าแต่ละตัวเลขชอบออกในตำแหน่งหลักสิบหรือหลักหน่วยมากกว่ากัน</p>
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={summary.digitStats} margin={{ top: 10, right: 10, left: -16, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                    <XAxis dataKey="digit" stroke="#94a3b8" />
                    <YAxis stroke="#94a3b8" allowDecimals={false} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "#0f172a",
                        borderColor: "#334155",
                        borderRadius: "12px",
                      }}
                    />
                    <Legend />
                    <Bar dataKey="back2Tens" name="หลักสิบ" fill="#10b981" radius={[6, 6, 0, 0]} />
                    <Bar dataKey="back2Ones" name="หลักหน่วย" fill="#f59e0b" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5 sm:p-6">
              <h2 className="text-lg font-semibold text-white">การกระจายผลรวมเลขท้าย 2 ตัว</h2>
              <p className="text-xs text-slate-400 mt-1 mb-4">ช่วงผลรวมของหลักสิบ + หลักหน่วยที่ออกบ่อยที่สุด</p>
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={summary.sumDistribution} margin={{ top: 10, right: 10, left: -16, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                    <XAxis dataKey="range" stroke="#94a3b8" />
                    <YAxis stroke="#94a3b8" allowDecimals={false} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "#0f172a",
                        borderColor: "#334155",
                        borderRadius: "12px",
                      }}
                    />
                    <Bar dataKey="count" name="จำนวนงวด" fill="#38bdf8" radius={[8, 8, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5 sm:p-6 space-y-5">
              <h3 className="text-base font-semibold text-white">สัดส่วนคู่–คี่ & สูง–ต่ำ</h3>

              <div className="space-y-2">
                <div className="flex justify-between text-xs text-slate-300">
                  <span>เลขคี่ (1,3,5,7,9): {oddPct}%</span>
                  <span>เลขคู่ (0,2,4,6,8): {evenPct}%</span>
                </div>
                <div className="h-3 rounded-full bg-slate-800 overflow-hidden flex">
                  <div className="bg-amber-400 h-full" style={{ width: `${oddPct}%` }} />
                  <div className="bg-emerald-500 h-full" style={{ width: `${evenPct}%` }} />
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex justify-between text-xs text-slate-300">
                  <span>เลขสูง (5–9): {highPct}%</span>
                  <span>เลขต่ำ (0–4): {lowPct}%</span>
                </div>
                <div className="h-3 rounded-full bg-slate-800 overflow-hidden flex">
                  <div className="bg-sky-400 h-full" style={{ width: `${highPct}%` }} />
                  <div className="bg-indigo-400 h-full" style={{ width: `${lowPct}%` }} />
                </div>
              </div>
            </div>

            <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5 sm:p-6">
              <h3 className="text-base font-semibold text-white mb-4">เลขท้าย 2 ตัวที่ออกซ้ำบ่อย</h3>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {summary.back2Pairs.map((pair) => (
                  <div
                    key={pair.num}
                    className="bg-slate-950/70 border border-slate-800 rounded-xl p-3 text-center"
                  >
                    <p className="text-xl font-semibold text-amber-300">{pair.num}</p>
                    <p className="text-xs text-slate-400 mt-0.5">{pair.count} ครั้ง</p>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5 sm:p-6">
              <h3 className="text-base font-semibold text-white mb-3">ความถี่ในรางวัลที่ 1 (ครบ 6 หลัก)</h3>
              <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                {[...summary.digitStats]
                  .sort((a, b) => b.firstPrizeTotal - a.firstPrizeTotal)
                  .map((d) => (
                    <div key={d.digit} className="flex items-center justify-between text-sm">
                      <span className="font-medium text-slate-200">เลข {d.digit}</span>
                      <div className="flex items-center gap-3 w-2/3">
                        <div className="flex-1 h-2 bg-slate-800 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-emerald-400 rounded-full"
                            style={{
                              width: `${Math.min(
                                100,
                                Math.round(
                                  (d.firstPrizeTotal /
                                    Math.max(...summary.digitStats.map((x) => x.firstPrizeTotal), 1)) *
                                  100
                                )
                              )}%`,
                            }}
                          />
                        </div>
                        <span className="text-xs text-slate-400 w-12 text-right">{d.firstPrizeTotal} ครั้ง</span>
                      </div>
                    </div>
                  ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: GENERATOR, CUSTOM WEIGHTS & BACKTEST */}
      {activeTab === "generator" && (
        <div className="space-y-6">
          {/* Custom Weights + Backtest */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-semibold text-white flex items-center gap-2">
                  <Sliders className="w-5 h-5 text-emerald-400" />
                  ปรับน้ำหนักสูตรคะแนนเอง
                </h2>
                <button
                  onClick={() => setWeights(DEFAULT_WEIGHTS)}
                  className="text-xs text-slate-400 hover:text-white cursor-pointer"
                >
                  คืนค่าเริ่มต้น
                </button>
              </div>

              {(
                [
                  { key: "frequency", label: "ความถี่รวมย้อนหลัง", color: "accent-emerald-500" },
                  { key: "overdue", label: "ระยะค้างออก (Overdue)", color: "accent-sky-400" },
                  { key: "momentum", label: "โมเมนตัม 6 งวดล่าสุด", color: "accent-amber-400" },
                  { key: "seasonal", label: `สถิติประจำเดือน (${THAI_MONTHS[targetMonth]})`, color: "accent-purple-400" },
                ] as const
              ).map((item) => (
                <div key={item.key} className="space-y-1">
                  <div className="flex justify-between text-xs text-slate-300">
                    <span>{item.label}</span>
                    <span className="font-semibold text-white">{weights[item.key]}</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={weights[item.key]}
                    onChange={(e) =>
                      setWeights((prev) => ({ ...prev, [item.key]: Number(e.target.value) }))
                    }
                    className={`w-full ${item.color}`}
                  />
                </div>
              ))}
            </div>

            <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-lg font-semibold text-white">ทดสอบย้อนหลัง (Backtest Top-4)</h2>
                <select
                  value={backtestWindow}
                  onChange={(e) => setBacktestWindow(Number(e.target.value))}
                  className="bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1 text-xs text-white"
                >
                  <option value={12}>12 งวดล่าสุด</option>
                  <option value={24}>24 งวดล่าสุด</option>
                  <option value={36}>36 งวดล่าสุด</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-3">
                  <p className="text-xs text-slate-400">เข้าอย่างน้อย 1 ตัว</p>
                  <p className="text-2xl font-semibold text-emerald-400 mt-1">{backtest.hitAnyRatePct}%</p>
                  <p className="text-[11px] text-slate-500">
                    {backtest.hitAnyDigitCount}/{backtest.testedDraws} งวด
                  </p>
                </div>
                <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-3">
                  <p className="text-xs text-slate-400">เข้าครบทั้ง 2 ตัว</p>
                  <p className="text-2xl font-semibold text-amber-300 mt-1">{backtest.hitBothRatePct}%</p>
                  <p className="text-[11px] text-slate-500">
                    {backtest.hitBothDigitsCount}/{backtest.testedDraws} งวด
                  </p>
                </div>
              </div>

              <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
                {backtest.recentLogs.map((log) => (
                  <div
                    key={log.label}
                    className="flex items-center justify-between text-xs bg-slate-950/60 border border-slate-800/80 rounded-lg px-3 py-1.5"
                  >
                    <span className="text-slate-300">{log.label}</span>
                    <span className="text-slate-400">
                      เด่น [{log.predicted.join(",")}] • ออก <strong className="text-white">{log.actual}</strong>
                    </span>
                    <span className={log.hits > 0 ? "text-emerald-400 font-medium" : "text-slate-500"}>
                      {log.hits > 0 ? `เข้า ${log.hits} ตัว` : "ไม่เข้า"}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Generator */}
          <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
            <div className="lg:col-span-2 bg-slate-900/80 border border-slate-800 rounded-2xl p-5 sm:p-6 space-y-5">
              <div>
                <h2 className="text-lg font-semibold text-white">ตั้งค่าเงื่อนไขการจัดชุดเลข</h2>
                <p className="text-xs text-slate-400 mt-1">เลือกเลขเด่นที่สนใจ ระบบจะเพิ่มน้ำหนักการสุ่มให้เหมาะกับแนวทางของคุณ</p>
              </div>

              <div>
                <label className="text-xs text-slate-400 block mb-2">ประเภทชุดตัวเลข</label>
                <div className="grid grid-cols-2 gap-2">
                  {([2, 3] as const).map((d) => (
                    <button
                      key={d}
                      onClick={() => setGenDigits(d)}
                      className={`py-2 rounded-xl text-sm font-medium border cursor-pointer ${genDigits === d
                        ? "bg-emerald-500/20 border-emerald-500 text-emerald-300"
                        : "bg-slate-950/60 border-slate-800 text-slate-400 hover:text-white"
                        }`}
                    >
                      {d} ตัว
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="text-xs text-slate-400 block mb-2">จำนวนชุดที่ต้องการ: {genCount} ชุด</label>
                <input
                  type="range"
                  min={3}
                  max={12}
                  value={genCount}
                  onChange={(e) => setGenCount(Number(e.target.value))}
                  className="w-full accent-emerald-500"
                />
              </div>

              <div>
                <label className="text-xs text-slate-400 block mb-2">เลือกเลขเด่นบังคับน้ำหนัก (0–9)</label>
                <div className="grid grid-cols-5 gap-2">
                  {["0", "1", "2", "3", "4", "5", "6", "7", "8", "9"].map((d) => {
                    const selected = favDigits.includes(d);
                    return (
                      <button
                        key={d}
                        onClick={() => toggleFavDigit(d)}
                        className={`h-10 rounded-xl font-semibold text-sm border transition-all cursor-pointer ${selected
                          ? "bg-amber-500 text-slate-950 border-amber-400"
                          : "bg-slate-950/60 text-slate-300 border-slate-800 hover:border-slate-600"
                          }`}
                      >
                        {d}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="text-xs text-slate-400 block mb-2">เงื่อนไขคู่–คี่</label>
                <select
                  value={parity}
                  onChange={(e) => setParity(e.target.value as "any" | "mixed" | "odd" | "even")}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2.5 text-sm text-white focus:outline-none focus:border-emerald-500"
                >
                  <option value="mixed">ผสมคู่และคี่ (สมดุล)</option>
                  <option value="any">ไม่จำกัด</option>
                  <option value="odd">คี่ล้วน</option>
                  <option value="even">คู่ล้วน</option>
                </select>
              </div>

              <label className="flex items-center gap-2.5 text-sm text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={avoidDouble}
                  onChange={(e) => setAvoidDouble(e.target.checked)}
                  className="w-4 h-4 accent-emerald-500 rounded"
                />
                ไม่เอาเลขซ้ำ / เลขเบิ้ล
              </label>

              <button
                onClick={handleGenerate}
                className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-sm transition-colors cursor-pointer"
              >
                <RefreshCw className="w-4 h-4" />
                สร้างชุดตัวเลขใหม่
              </button>
            </div>

            <div className="lg:col-span-3 bg-slate-900/80 border border-slate-800 rounded-2xl p-5 sm:p-6 flex flex-col">
              <div className="flex items-center justify-between gap-3 mb-5">
                <div>
                  <h2 className="text-lg font-semibold text-white">ชุดตัวเลขแนวทาง ({genDigits} ตัว)</h2>
                  <p className="text-xs text-slate-400">
                    ใช้เลขเด่น: {favDigits.length > 0 ? favDigits.join(", ") : "ทุกตัวเลขเท่ากัน"}
                  </p>
                </div>
                <button
                  onClick={handleCopyAll}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium cursor-pointer"
                >
                  {copied ? <CheckCircle2 className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                  {copied ? "คัดลอกแล้ว" : "คัดลอกทั้งหมด"}
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 flex-1 content-start">
                {generatedNumbers.map((num, i) => (
                  <div
                    key={`${num}-${i}`}
                    className="bg-gradient-to-br from-slate-950 to-slate-900 border border-amber-500/30 rounded-2xl p-5 text-center shadow-inner"
                  >
                    <p className="text-xs text-slate-500 mb-1">ชุดที่ {i + 1}</p>
                    <p className="text-3xl font-semibold tracking-[0.2em] text-amber-300">{num}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 6: HISTORY & CHECKER */}
      {activeTab === "history" && (
        <div className="space-y-6">
          {/* Budget Tracker */}
          <div className="bg-[#111827]/80 border border-white/[0.08] rounded-2xl p-5 sm:p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="text-lg font-semibold text-white">บันทึกงบประมาณ &amp; สรุปผล (Budget Tracker)</h2>
                <p className="text-xs text-slate-400">คุมวินัยการซื้อต่อรอบ เก็บข้อมูลไว้ในเครื่องอัตโนมัติ</p>
              </div>
              <div className="flex gap-3 text-xs">
                <span className="px-3 py-1.5 rounded-lg bg-[#0b0f17] border border-white/[0.08] text-slate-300">
                  ซื้อรวม: <strong className="text-white">{budgetEntries.reduce((s, x) => s + x.spent, 0).toLocaleString()} ฿</strong>
                </span>
                <span className="px-3 py-1.5 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-300">
                  รับรางวัลรวม: <strong>{budgetEntries.reduce((s, x) => s + x.won, 0).toLocaleString()} ฿</strong>
                </span>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="number"
                placeholder="ยอดซื้อ (บาท)"
                value={budgetSpent}
                onChange={(e) => setBudgetSpent(e.target.value)}
                className="flex-1 bg-[#0b0f17] border border-white/[0.1] rounded-xl px-3 py-2 text-sm text-white"
              />
              <input
                type="number"
                placeholder="ยอดถูกรางวัล (บาท)"
                value={budgetWon}
                onChange={(e) => setBudgetWon(e.target.value)}
                className="flex-1 bg-[#0b0f17] border border-white/[0.1] rounded-xl px-3 py-2 text-sm text-white"
              />
              <button
                onClick={() => {
                  const s = Number(budgetSpent) || 0;
                  const w = Number(budgetWon) || 0;
                  if (s <= 0 && w <= 0) return;
                  const entry = {
                    id: String(Date.now()),
                    label: summary.latestDraw?.label ?? "งวดนี้",
                    spent: s,
                    won: w,
                  };
                  setBudgetEntries((prev) => [entry, ...prev]);
                  setBudgetSpent("");
                  setBudgetWon("");
                  showToast("บันทึกงบประมาณเรียบร้อย");
                }}
                className="px-4 py-2 rounded-xl bg-[#d4af37] hover:bg-[#e5c158] text-[#0b0f17] text-sm font-semibold cursor-pointer"
              >
                บันทึก
              </button>
            </div>
          </div>

          <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5 sm:p-6">
            <h2 className="text-lg font-semibold text-white flex items-center gap-2">
              <Ticket className="w-5 h-5 text-emerald-400" />
              ตรวจสลากกินแบ่งรัฐบาล (6 หลัก)
            </h2>
            <p className="text-xs text-slate-400 mt-1">
              กรอกเลขสลาก 6 หลักเพื่อตรวจสอบว่าเคยถูกรางวัลที่ 1, เลขหน้า 3 ตัว, เลขท้าย 3 ตัว หรือเลขท้าย 2 ตัว ใน {summary.totalDraws} งวดล่าสุดหรือไม่
            </p>

            <div className="mt-4 flex flex-col sm:flex-row gap-3">
              <input
                type="text"
                maxLength={6}
                placeholder="เช่น 356757"
                value={ticketInput}
                onChange={(e) => setTicketInput(e.target.value.replace(/\D/g, "").slice(0, 6))}
                className="flex-1 bg-slate-950 border border-slate-700 rounded-xl px-4 py-3 text-xl tracking-[0.25em] text-white placeholder:text-slate-600 focus:outline-none focus:border-emerald-500"
              />
            </div>

            {checkResult && (
              <div className="mt-4">
                {checkResult.matches.length > 0 ? (
                  <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-xl p-4 space-y-2">
                    <p className="text-sm font-semibold text-emerald-300 flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4" />
                      พบประวัติถูกรางวัล {checkResult.matches.length} งวด!
                    </p>
                    {checkResult.matches.map((m) => (
                      <div key={m.date} className="text-sm text-slate-200 pl-6">
                        • งวด {m.drawLabel}: <span className="text-amber-300 font-medium">{m.prizes.join(", ")}</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-4 text-sm text-slate-400">
                    หมายเลข <span className="text-white font-medium tracking-widest">{checkResult.ticket}</span>{" "}
                    ยังไม่พบประวัติถูกรางวัลใน {summary.totalDraws} งวดล่าสุด
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5 sm:p-6 space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="relative flex-1 max-w-sm">
                <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="ค้นหางวด หรือตัวเลข..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-9 pr-3 py-2 text-sm text-white focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  onClick={() => setShowAddForm((v) => !v)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs sm:text-sm font-medium cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  เพิ่มงวดใหม่
                </button>
                <button
                  onClick={handleSyncLatest}
                  disabled={syncing}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-amber-300 text-xs font-medium cursor-pointer disabled:opacity-60"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${syncing ? "animate-spin" : ""}`} />
                  {syncing ? "กำลังซิงก์..." : "ซิงก์ผลล่าสุด"}
                </button>
                <button
                  onClick={handleExportJson}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  Export JSON
                </button>
                <button
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  Import JSON
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="application/json"
                  onChange={handleImportJson}
                  className="hidden"
                />
                <button
                  onClick={handleResetData}
                  className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-medium cursor-pointer"
                >
                  รีเซ็ตข้อมูลตัวอย่าง
                </button>
              </div>
            </div>

            {importMessage && (
              <p className="text-xs text-emerald-300 bg-emerald-500/10 border border-emerald-500/20 rounded-lg px-3 py-2">
                {importMessage}
              </p>
            )}

            {showAddForm && (
              <form
                onSubmit={handleAddDraw}
                className="bg-slate-950/80 border border-slate-800 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3"
              >
                <input
                  type="date"
                  value={newDate}
                  onChange={(e) => setNewDate(e.target.value)}
                  className="bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white"
                  required
                />
                <input
                  type="text"
                  placeholder="ชื่อเรียกงวด (เช่น 1 ม.ค. 2570)"
                  value={newLabel}
                  onChange={(e) => setNewLabel(e.target.value)}
                  className="bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white"
                  required
                />
                <input
                  type="text"
                  placeholder="รางวัลที่ 1 (6 หลัก)"
                  maxLength={6}
                  value={newFirst}
                  onChange={(e) => setNewFirst(e.target.value)}
                  className="bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white"
                  required
                />
                <input
                  type="text"
                  placeholder="เลขหน้า 3 ตัว (เช่น 123,456)"
                  value={newFront3}
                  onChange={(e) => setNewFront3(e.target.value)}
                  className="bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white"
                  required
                />
                <input
                  type="text"
                  placeholder="เลขท้าย 3 ตัว (เช่น 789,012)"
                  value={newBack3}
                  onChange={(e) => setNewBack3(e.target.value)}
                  className="bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white"
                  required
                />
                <input
                  type="text"
                  placeholder="เลขท้าย 2 ตัว (2 หลัก)"
                  maxLength={2}
                  value={newBack2}
                  onChange={(e) => setNewBack2(e.target.value)}
                  className="bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white"
                  required
                />
                {formError && <p className="text-xs text-rose-400 sm:col-span-2 lg:col-span-3">{formError}</p>}
                <div className="sm:col-span-2 lg:col-span-3 flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowAddForm(false)}
                    className="px-4 py-2 rounded-lg bg-slate-800 text-slate-300 text-xs cursor-pointer"
                  >
                    ยกเลิก
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-lg bg-emerald-500 text-slate-950 font-medium text-xs cursor-pointer"
                  >
                    บันทึกงวด
                  </button>
                </div>
              </form>
            )}

            <div className="overflow-x-auto max-h-[520px] overflow-y-auto">
              <table className="w-full text-sm text-left">
                <thead className="text-xs text-slate-400 border-b border-slate-800 sticky top-0 bg-slate-900">
                  <tr>
                    <th className="py-3 px-3">งวดวันที่</th>
                    <th className="py-3 px-3">รางวัลที่ 1</th>
                    <th className="py-3 px-3">เลขหน้า 3 ตัว</th>
                    <th className="py-3 px-3">เลขท้าย 3 ตัว</th>
                    <th className="py-3 px-3 text-center">เลขท้าย 2 ตัว</th>
                    <th className="py-3 px-3 text-right">จัดการ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {filteredDraws.map((d) => (
                    <tr key={d.id} className="hover:bg-slate-800/30 transition-colors">
                      <td className="py-3 px-3 text-slate-200 whitespace-nowrap">{d.label}</td>
                      <td className="py-3 px-3 font-semibold tracking-widest text-amber-300">{d.firstPrize}</td>
                      <td className="py-3 px-3 text-slate-300">{d.front3.join("  •  ")}</td>
                      <td className="py-3 px-3 text-slate-300">{d.back3.join("  •  ")}</td>
                      <td className="py-3 px-3 text-center">
                        <span className="inline-flex px-2.5 py-1 rounded-lg bg-emerald-500/15 text-emerald-300 font-semibold tracking-wider">
                          {d.back2}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-right">
                        <button
                          onClick={() => handleDeleteDraw(d.id)}
                          title="ลบงวดนี้"
                          className="p-1.5 rounded-lg text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Disclaimer Footer */}
      <footer className="bg-slate-900/50 border border-slate-800/80 rounded-2xl p-4 flex items-start gap-3 text-xs text-slate-400">
        <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
        <p>
          <span className="text-slate-200 font-medium">หมายเหตุ:</span> ระบบนี้จัดทำขึ้นเพื่อการศึกษาและวิเคราะห์ข้อมูลสถิติเท่านั้น
          ข้อมูลเริ่มต้นดึงจาก API ทางการของสำนักงานสลากกินแบ่งรัฐบาล (www.glo.or.th) ผู้ใช้สามารถนำเข้า/ส่งออกไฟล์ JSON หรือเพิ่มงวดจริงได้จากแท็บตรวจสลาก &amp; ประวัติ
          ผลการออกรางวัลสลากกินแบ่งรัฐบาลเป็นเหตุการณ์สุ่ม ไม่สามารถรับประกันผลลัพธ์ในอนาคตได้ โปรดใช้วิจารณญาณในการตัดสินใจ
        </p>
      </footer>
      </div>
    </div>
  );
}
