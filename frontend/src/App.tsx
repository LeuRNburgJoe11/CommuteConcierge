import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  Bus,
  Clock,
  CloudRain,
  Footprints,
  Languages,
  Mic,
  MicOff,
  Navigation,
  PhoneOff,
  Radio,
  RotateCcw,
  Send,
  SlidersHorizontal,
  Sparkles,
  TrainFront,
  Users,
  X,
} from "lucide-react";
import { MrtNetworkMap } from "./components/MrtNetworkMap";
import { useLiveAudio } from "./hooks/useLiveAudio";
import type {
  AlternativeRouteResult,
  BusArrivalsResult,
  BusLoadCode,
  LocalizedDelayReport,
  ServerEvent,
  TrainDisruptionState,
  WeatherForecastResult,
} from "./types/events";

interface MrtLineSpec {
  code: string;
  name: string;
  bg: string;
  text: string;
}

const MRT_LINE_SPECS: readonly MrtLineSpec[] = [
  { code: "NSL", name: "North-South", bg: "#D42E12", text: "#FFFFFF" },
  { code: "EWL", name: "East-West", bg: "#009645", text: "#FFFFFF" },
  { code: "NEL", name: "North East", bg: "#9900AA", text: "#FFFFFF" },
  { code: "CCL", name: "Circle", bg: "#FA9E0D", text: "#111827" },
  { code: "DTL", name: "Downtown", bg: "#005EC4", text: "#FFFFFF" },
  { code: "TEL", name: "Thomson-East Coast", bg: "#9D5B25", text: "#FFFFFF" },
] as const;

function resolveMrtLineColor(route: string): string {
  const upper = route.toUpperCase();
  if (upper.includes("NS")) return "#D42E12";
  if (upper.includes("EW") || upper.includes("CG")) return "#009645";
  if (upper.includes("NE")) return "#9900AA";
  if (upper.includes("CC") || upper.includes("CE")) return "#FA9E0D";
  if (upper.includes("DT")) return "#005EC4";
  if (upper.includes("TE")) return "#9D5B25";
  return "#06B6D4";
}

type DetectedLangId = "EN" | "ZH" | "MS" | "TA";

interface LanguagePillSpec {
  id: DetectedLangId;
  label: string;
  shortLabel: string;
}

const LANGUAGE_PILLS: readonly LanguagePillSpec[] = [
  { id: "EN", label: "English", shortLabel: "EN" },
  { id: "ZH", label: "中文", shortLabel: "中文" },
  { id: "MS", label: "Melayu", shortLabel: "MS" },
  { id: "TA", label: "தமிழ்", shortLabel: "தமிழ்" },
] as const;

const MALAY_KEYWORDS = new Set([
  "bas",
  "ke",
  "dari",
  "stesen",
  "kereta",
  "api",
  "melayu",
  "jalan",
  "mana",
  "berapa",
  "minit",
  "selamat",
  "terima",
  "kasih",
  "gangguan",
  "laluan",
  "perhentian",
  "saya",
  "nak",
  "boleh",
  "tolong",
  "tiba",
  "masa",
  "cuaca",
  "hujan",
]);

function detectLanguage(text: string): DetectedLangId {
  if (/[\u4e00-\u9fff]/.test(text)) return "ZH";
  if (/[\u0b80-\u0bff]/.test(text)) return "TA";
  const words = text.toLowerCase().match(/[a-z]+/g) ?? [];
  if (words.some((w) => MALAY_KEYWORDS.has(w))) return "MS";
  return "EN";
}

function langShortLabel(id: DetectedLangId): string {
  return LANGUAGE_PILLS.find((p) => p.id === id)?.shortLabel ?? id;
}

const REROUTE_STARTER_CHIPS: readonly string[] = [
  "NSL breakdown: Orchard → Marina Bay",
  "中文问路: 从乌节路去滨海湾",
];

const BUS_STARTER_CHIPS: readonly string[] = [
  "Check Bus Stop 09048",
  "Melayu: Bas ke Raffles Place",
];

function getLoadMeta(loadCode: BusLoadCode): {
  barColor: string;
  textColor: string;
  shortLabel: string;
} {
  switch (loadCode) {
    case "SEA":
      return {
        barColor: "#10B981",
        textColor: "text-emerald-400",
        shortLabel: "Seats Avail",
      };
    case "SDA":
      return {
        barColor: "#F59E0B",
        textColor: "text-amber-400",
        shortLabel: "Standing",
      };
    case "LSD":
      return {
        barColor: "#EF4444",
        textColor: "text-rose-400",
        shortLabel: "Limited",
      };
    default:
      return {
        barColor: "#475569",
        textColor: "text-slate-400",
        shortLabel: "N/A",
      };
  }
}

function formatBusEta(minutes: number | null): {
  text: string;
  isArriving: boolean;
} {
  if (minutes === null) return { text: "—", isArriving: false };
  if (minutes <= 0) return { text: "Arr", isArriving: true };
  return { text: `${minutes}m`, isArriving: false };
}

function appendTranscriptChunk(prev: string, chunk: string): string {
  if (!prev) return chunk;
  if (chunk.startsWith(prev)) return chunk;
  const needsSpace =
    !/\s$/.test(prev) &&
    !/^\s/.test(chunk) &&
    /[A-Za-z0-9]$/.test(prev) &&
    /^[A-Za-z0-9]/.test(chunk);
  return needsSpace ? `${prev} ${chunk}` : `${prev}${chunk}`;
}

function isRainyForecast(forecast: string | undefined): boolean {
  if (!forecast) return false;
  return /rain|shower|thunder/i.test(forecast);
}

export function App() {
  const [disruptionState, setDisruptionState] =
    useState<TrainDisruptionState | null>(null);
  const [routeResult, setRouteResult] =
    useState<AlternativeRouteResult | null>(null);
  const [busArrivals, setBusArrivals] = useState<BusArrivalsResult | null>(null);
  const [weather, setWeather] = useState<WeatherForecastResult | null>(null);
  const [crowdReports, setCrowdReports] = useState<LocalizedDelayReport[]>([]);
  const [lastToolName, setLastToolName] = useState<string | null>(null);

  // Crowdsourced Localized Delay (<= 30 min) form state
  const [crowdFormOpen, setCrowdFormOpen] = useState(false);
  const [crowdLine, setCrowdLine] = useState("NSL");
  const [crowdStation, setCrowdStation] = useState("Bishan");
  const [crowdDelayMins, setCrowdDelayMins] = useState(15);
  const [crowdNote, setCrowdNote] = useState("");
  const [crowdBusy, setCrowdBusy] = useState(false);

  // Multi-state orb telemetry
  const [isThinking, setIsThinking] = useState(false);
  const [activeToolName, setActiveToolName] = useState<string | null>(null);
  const [isInterrupted, setIsInterrupted] = useState(false);
  const interruptTimerRef = useRef<number | null>(null);

  // Bus board scroll & highlight ref
  const busCardRef = useRef<HTMLDivElement | null>(null);
  const [busCardHighlight, setBusCardHighlight] = useState(false);

  // Multilingual transcript state
  const [userTranscript, setUserTranscript] = useState<string>("");
  const [assistantTranscript, setAssistantTranscript] = useState<string>("");
  const [userLang, setUserLang] = useState<DetectedLangId>("EN");
  const [assistantLang, setAssistantLang] = useState<DetectedLangId>("EN");
  const [activeLang, setActiveLang] = useState<DetectedLangId>("EN");
  const lastTranscriptRoleRef = useRef<"user" | "assistant" | null>(null);
  const pendingChipPromptRef = useRef<string | null>(null);

  // Demo Control Drawer state
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [simLine, setSimLine] = useState<string>("NSL");
  const [simStations, setSimStations] = useState<string>(
    "Orchard, Somerset, Dhoby Ghaut"
  );
  const [simMessage, setSimMessage] = useState<string>(
    "Track fault between Orchard and Dhoby Ghaut. Free bridging bus available."
  );
  const [simBusy, setSimBusy] = useState(false);

  const sendControlRef = useRef<
    ((event: { type: "text"; text: string }) => void) | null
  >(null);

  const triggerInterruptFlash = useCallback(() => {
    setIsThinking(false);
    setActiveToolName(null);
    setIsInterrupted(true);
    if (interruptTimerRef.current !== null) {
      window.clearTimeout(interruptTimerRef.current);
    }
    interruptTimerRef.current = window.setTimeout(() => {
      setIsInterrupted(false);
      interruptTimerRef.current = null;
    }, 900);
  }, []);

  const handleServerEvent = useCallback(
    (event: ServerEvent) => {
      if (event.type === "session_ready") {
        if (pendingChipPromptRef.current && sendControlRef.current) {
          const prompt = pendingChipPromptRef.current;
          pendingChipPromptRef.current = null;
          setIsThinking(true);
          sendControlRef.current({ type: "text", text: prompt });
        }
        return;
      }

      if (event.type === "clear_audio") {
        triggerInterruptFlash();
        return;
      }

      if (event.type === "tool_start") {
        setIsThinking(true);
        setActiveToolName(event.tool);
        return;
      }

      if (event.type === "transcript") {
        const chunk = event.text;
        if (!chunk) return;

        if (event.role === "user") {
          const isNewTurn = lastTranscriptRoleRef.current !== "user";
          lastTranscriptRoleRef.current = "user";
          setUserTranscript((prev) => {
            const next = isNewTurn ? chunk : appendTranscriptChunk(prev, chunk);
            const detected = detectLanguage(next);
            setUserLang(detected);
            setActiveLang(detected);
            return next;
          });
        } else {
          setIsThinking(false);
          setActiveToolName(null);
          const isNewTurn = lastTranscriptRoleRef.current !== "assistant";
          lastTranscriptRoleRef.current = "assistant";
          setAssistantTranscript((prev) => {
            const next = isNewTurn ? chunk : appendTranscriptChunk(prev, chunk);
            const detected = detectLanguage(next);
            setAssistantLang(detected);
            setActiveLang(detected);
            return next;
          });
        }
        return;
      }

      if (event.type !== "ui_update") return;
      setLastToolName(event.tool);
      setActiveToolName(null);

      switch (event.tool) {
        case "check_train_disruptions":
          setDisruptionState(event.data);
          if (event.data.localized_delays) {
            setCrowdReports(event.data.localized_delays);
          }
          break;
        case "simulate_disruption":
        case "clear_disruption_simulation":
          setDisruptionState(event.data);
          break;
        case "get_alternative_route":
          setRouteResult(event.data);
          break;
        case "get_bus_arrivals":
          setBusArrivals(event.data);
          break;
        case "check_weather":
          setWeather(event.data);
          break;
        case "report_localized_delay":
        case "get_localized_delays":
          if (event.data.reports) {
            setCrowdReports(event.data.reports);
          }
          break;
      }
    },
    [triggerInterruptFlash]
  );

  const {
    isConnected,
    isConnecting,
    isMicOn,
    isSpeaking,
    isUserSpeaking,
    volumeLevel,
    error,
    connect,
    disconnect,
    toggleMic,
    sendControl,
  } = useLiveAudio({ onServerEvent: handleServerEvent });

  sendControlRef.current = sendControl;

  // Clear thinking indicator once Gemini starts speaking
  useEffect(() => {
    if (isSpeaking) {
      setIsThinking(false);
      setActiveToolName(null);
    }
  }, [isSpeaking]);

  // Clear interrupt timer on unmount
  useEffect(() => {
    return () => {
      if (interruptTimerRef.current !== null) {
        window.clearTimeout(interruptTimerRef.current);
      }
    };
  }, []);

  // Fetch initial health/disruption state and active crowd reports on mount
  useEffect(() => {
    fetch("/api/health")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.train_service) {
          const ts = data.train_service as TrainDisruptionState;
          setDisruptionState(ts);
          if (ts.localized_delays) {
            setCrowdReports(ts.localized_delays);
          }
        }
      })
      .catch(() => {
        // Backend may not be running yet during static preview
      });

    fetch("/api/crowd-reports")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.reports) {
          setCrowdReports(data.reports as LocalizedDelayReport[]);
        }
      })
      .catch(() => {});
  }, []);

  const dispatchTextPrompt = useCallback(
    (prompt: string) => {
      const detected = detectLanguage(prompt);
      lastTranscriptRoleRef.current = "user";
      setUserTranscript(prompt);
      setUserLang(detected);
      setActiveLang(detected);
      setIsThinking(true);

      if (isConnected) {
        sendControl({ type: "text", text: prompt });
      } else {
        pendingChipPromptRef.current = prompt;
        void connect();
      }
    },
    [connect, isConnected, sendControl]
  );

  const handleStopCodeEtaLookup = useCallback(
    (stopCode: string) => {
      dispatchTextPrompt(`Check bus arrivals at stop ${stopCode}`);
      busCardRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "nearest",
      });
      setBusCardHighlight(true);
      window.setTimeout(() => setBusCardHighlight(false), 1600);
    },
    [dispatchTextPrompt]
  );

  const submitCrowdReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!crowdStation.trim()) return;
    setCrowdBusy(true);
    try {
      const clampedMins = Math.min(30, Math.max(1, crowdDelayMins));
      const res = await fetch("/api/crowd-reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          line_code: crowdLine,
          station_name: crowdStation.trim(),
          delay_minutes: clampedMins,
          note: crowdNote.trim(),
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as { reports?: LocalizedDelayReport[] };
        if (data.reports) {
          setCrowdReports(data.reports);
        }
        setCrowdNote("");
        setCrowdFormOpen(false);
      }
    } finally {
      setCrowdBusy(false);
    }
  };

  const triggerSimulatedDisruption = async () => {
    const stations = simStations
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

    setSimBusy(true);
    try {
      if (isConnected) {
        sendControl({
          type: "simulate",
          line_code: simLine,
          affected_stations: stations,
          message: simMessage,
        });
      }
      const res = await fetch("/api/simulate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "simulate",
          line_code: simLine,
          affected_stations: stations,
          message: simMessage,
        }),
      });
      if (res.ok) {
        const updated = (await res.json()) as TrainDisruptionState;
        setDisruptionState(updated);
      }
    } finally {
      setSimBusy(false);
    }
  };

  const clearSimulatedDisruption = async () => {
    setSimBusy(true);
    try {
      if (isConnected) {
        sendControl({ type: "clear_simulation" });
      }
      const res = await fetch("/api/simulate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "clear" }),
      });
      if (res.ok) {
        const updated = (await res.json()) as TrainDisruptionState;
        setDisruptionState(updated);
      }
    } finally {
      setSimBusy(false);
    }
  };

  const isDisrupted = disruptionState?.status === "disrupted";
  const disruptedLines = new Set(
    (disruptionState?.disruptions ?? []).map((d) => d.line_code.toUpperCase())
  );
  const isCodeSwitching =
    Boolean(userTranscript && assistantTranscript) && userLang !== assistantLang;

  // Determine Orb Visual Mode
  const orbMode:
    | "offline"
    | "interrupted"
    | "speaking"
    | "thinking"
    | "listening"
    | "muted" = !isConnected
    ? "offline"
    : isInterrupted
      ? "interrupted"
      : isSpeaking
        ? "speaking"
        : isThinking
          ? "thinking"
          : isMicOn
            ? "listening"
            : "muted";

  const emeraldScale =
    orbMode === "listening"
      ? 1 + Math.min(0.42, volumeLevel * 0.42)
      : 1;
  const emeraldGlowPx =
    orbMode === "listening" ? Math.round(14 + volumeLevel * 38) : 0;

  const rainyAlert = isRainyForecast(weather?.forecast);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      {/* Top Status Bar */}
      <header className="border-b border-slate-800/80 bg-slate-900/75 backdrop-blur-md sticky top-0 z-30">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-3 flex flex-col gap-2.5">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <div className="h-9 w-9 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400 shrink-0">
                <TrainFront className="h-5 w-5" />
              </div>
              <div className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-3 min-w-0">
                <h1 className="text-base sm:text-lg font-bold tracking-tight text-white truncate">
                  NaviGem@SG
                </h1>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-mono font-semibold uppercase tracking-wider bg-slate-950/80 text-cyan-300 border border-slate-700/80 w-fit">
                  <Sparkles className="h-2.5 w-2.5 text-cyan-400" />
                  POWERED BY GEMINI LIVE API · CLOUD RUN
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
              {/* Connection Status Pill */}
              <div
                className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-medium border ${
                  isConnected
                    ? "bg-emerald-500/10 text-emerald-300 border-emerald-500/30"
                    : isConnecting
                      ? "bg-amber-500/10 text-amber-300 border-amber-500/30"
                      : "bg-slate-800 text-slate-400 border-slate-700"
                }`}
              >
                <span
                  className={`h-2 w-2 rounded-full ${
                    isConnected
                      ? "bg-emerald-400 animate-pulse"
                      : isConnecting
                        ? "bg-amber-400 animate-pulse"
                        : "bg-slate-500"
                  }`}
                />
                <span className="hidden sm:inline">
                  {isConnected
                    ? "Live Connected"
                    : isConnecting
                      ? "Connecting..."
                      : "Offline"}
                </span>
              </div>

              {/* Active MRT Line Status Indicator */}
              <div
                className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-medium border ${
                  isDisrupted
                    ? "bg-rose-500/15 text-rose-300 border-rose-500/40 animate-pulse"
                    : "bg-emerald-500/10 text-emerald-300 border-emerald-500/30"
                }`}
              >
                <span
                  className={`h-2 w-2 rounded-full ${
                    isDisrupted ? "bg-rose-500" : "bg-emerald-400"
                  }`}
                />
                <span>{isDisrupted ? "MRT Disrupted" : "MRT Normal"}</span>
              </div>

              {/* Demo Control Drawer Button */}
              <button
                type="button"
                onClick={() => setDrawerOpen((prev) => !prev)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition-colors cursor-pointer"
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Demo Control</span>
              </button>
            </div>
          </div>

          {/* Official LTA Singapore MRT Line Identity Badges */}
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 mr-1">
              MRT Network:
            </span>
            {MRT_LINE_SPECS.map((line) => {
              const lineAffected = disruptedLines.has(line.code);
              return (
                <span
                  key={line.code}
                  style={{ backgroundColor: line.bg, color: line.text }}
                  title={`${line.name} Line (${line.code})${
                    lineAffected ? " — Disrupted" : " — Normal"
                  }`}
                  className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold tracking-wide shadow-sm transition-all ${
                    lineAffected
                      ? "ring-2 ring-rose-400 ring-offset-2 ring-offset-slate-900 animate-pulse"
                      : "opacity-95"
                  }`}
                >
                  {line.code}
                  {lineAffected && (
                    <AlertTriangle className="h-3 w-3 shrink-0" />
                  )}
                </span>
              );
            })}
          </div>
        </div>
      </header>

      {/* Demo Control Drawer */}
      {drawerOpen && (
        <div className="border-b border-slate-800 bg-slate-900/95 backdrop-blur-md">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-4">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2 text-sm font-medium text-slate-200">
                <AlertTriangle className="h-4 w-4 text-amber-400" />
                <span>Stage Demo: Disruption Simulator</span>
              </div>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="text-slate-400 hover:text-slate-200 p-1 cursor-pointer"
                aria-label="Close demo drawer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-[11px] uppercase tracking-wider text-slate-400 mb-1">
                  Line
                </label>
                <select
                  value={simLine}
                  onChange={(e) => setSimLine(e.target.value)}
                  className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-slate-100 focus:outline-none focus:border-emerald-500"
                >
                  {MRT_LINE_SPECS.map((line) => (
                    <option key={line.code} value={line.code}>
                      {line.code}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-4">
                <label className="block text-[11px] uppercase tracking-wider text-slate-400 mb-1">
                  Affected Stations
                </label>
                <input
                  type="text"
                  value={simStations}
                  onChange={(e) => setSimStations(e.target.value)}
                  className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-slate-100 focus:outline-none focus:border-emerald-500"
                  placeholder="Orchard, Somerset, Dhoby Ghaut"
                />
              </div>

              <div className="sm:col-span-4">
                <label className="block text-[11px] uppercase tracking-wider text-slate-400 mb-1">
                  Alert Message
                </label>
                <input
                  type="text"
                  value={simMessage}
                  onChange={(e) => setSimMessage(e.target.value)}
                  className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-slate-100 focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div className="sm:col-span-2 flex items-end gap-2">
                <button
                  type="button"
                  disabled={simBusy}
                  onClick={() => void triggerSimulatedDisruption()}
                  className="flex-1 rounded-lg bg-rose-600 hover:bg-rose-500 disabled:opacity-50 px-3 py-2 text-xs font-semibold text-white transition-colors cursor-pointer"
                >
                  Trigger
                </button>
                <button
                  type="button"
                  disabled={simBusy}
                  onClick={() => void clearSimulatedDisruption()}
                  className="rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-50 p-2 text-slate-200 border border-slate-700 transition-colors cursor-pointer"
                  title="Clear simulated disruption"
                >
                  <RotateCcw className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8 flex flex-col gap-7">
        {/* Error Banner */}
        {error && (
          <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-200 flex items-center gap-3">
            <AlertTriangle className="h-4 w-4 text-rose-400 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Disruption Alert Banner */}
        {isDisrupted &&
          disruptionState &&
          disruptionState.disruptions.length > 0 && (
            <section className="rounded-2xl border border-rose-500/40 bg-gradient-to-r from-rose-950/70 via-rose-900/30 to-slate-900 p-5 shadow-lg shadow-rose-950/20">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                <div className="space-y-2">
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-xs font-bold bg-rose-500 text-white">
                      <AlertTriangle className="h-3.5 w-3.5" />
                      SERVICE ALERT
                    </span>
                    {disruptionState.disruptions.map((d, idx) => {
                      const lineSpec = MRT_LINE_SPECS.find(
                        (l) => l.code === d.line_code.toUpperCase()
                      );
                      return (
                        <span
                          key={`${d.line_code}-${idx}`}
                          style={
                            lineSpec
                              ? {
                                  backgroundColor: lineSpec.bg,
                                  color: lineSpec.text,
                                }
                              : undefined
                          }
                          className="px-2.5 py-0.5 rounded-full text-xs font-bold"
                        >
                          {d.line_code}
                        </span>
                      );
                    })}
                  </div>

                  {disruptionState.disruptions.map((d, idx) => (
                    <div key={idx} className="space-y-1">
                      <p className="text-sm sm:text-base font-medium text-rose-100">
                        {d.message}
                      </p>
                      {d.affected_stations.length > 0 && (
                        <p className="text-xs text-rose-200/80">
                          Affected stations:{" "}
                          <span className="font-medium text-white">
                            {d.affected_stations.join(" → ")}
                          </span>
                        </p>
                      )}
                      {(d.free_public_bus || d.free_mrt_shuttle) && (
                        <p className="text-xs text-amber-300">
                          Bridging / Free Bus:{" "}
                          {[d.free_public_bus, d.free_mrt_shuttle]
                            .filter(Boolean)
                            .join(" | ")}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </section>
          )}

        {/* Multi-State Voice Orb + Live Telemetry + Hero Multilingual Interface */}
        <section className="flex flex-col items-center justify-center py-4 sm:py-6">
          <div className="relative flex items-center justify-center h-48 w-48">
            {/* Listening State: Emerald (#10B981) reactive radial ring */}
            {orbMode === "listening" && (
              <>
                <div
                  style={{
                    transform: `scale(${emeraldScale})`,
                    boxShadow: `0 0 ${emeraldGlowPx}px rgba(16, 185, 129, ${
                      isUserSpeaking ? 0.55 : 0.25
                    })`,
                  }}
                  className="absolute h-40 w-40 rounded-full border-2 border-[#10B981]/60 bg-[#10B981]/10 transition-transform duration-75 will-change-transform"
                />
                <div
                  style={{
                    transform: `scale(${1 + Math.min(0.65, volumeLevel * 0.65)})`,
                  }}
                  className="absolute h-44 w-44 rounded-full border border-[#10B981]/25 transition-transform duration-100 will-change-transform"
                />
              </>
            )}

            {/* Thinking / Tool-Calling State: Rotating Conic Gradient (#F59E0B -> #8B5CF6) */}
            {orbMode === "thinking" && (
              <div
                style={{
                  background:
                    "conic-gradient(from 0deg, #F59E0B, #8B5CF6, #F59E0B)",
                }}
                className="absolute h-40 w-40 rounded-full p-[3px] animate-spin-slow shadow-lg shadow-violet-500/25"
              >
                <div className="h-full w-full rounded-full bg-slate-950" />
              </div>
            )}

            {/* Speaking State: Cyan (#06B6D4) pulse ring */}
            {orbMode === "speaking" && (
              <>
                <div className="absolute h-40 w-40 rounded-full border-2 border-[#06B6D4]/60 bg-[#06B6D4]/10 shadow-lg shadow-cyan-500/25" />
                <div className="absolute h-44 w-44 rounded-full border border-[#06B6D4]/40 animate-pulse-ring" />
              </>
            )}

            {/* Interrupted Flash State: Rose (#F43F5E) */}
            {orbMode === "interrupted" && (
              <div className="absolute h-40 w-40 rounded-full border-2 border-[#F43F5E] bg-[#F43F5E]/20 shadow-lg shadow-rose-500/40 animate-pulse" />
            )}

            {/* Main Center Orb Button */}
            <button
              type="button"
              onClick={() => void toggleMic()}
              disabled={isConnecting}
              className={`relative z-10 h-32 w-32 rounded-full flex flex-col items-center justify-center gap-2 shadow-2xl transition-all duration-200 cursor-pointer border ${
                orbMode === "offline"
                  ? "bg-slate-900 hover:bg-slate-800 border-slate-700 text-slate-200 hover:border-emerald-500/50"
                  : orbMode === "interrupted"
                    ? "bg-rose-950/90 border-[#F43F5E] text-rose-200"
                    : orbMode === "speaking"
                      ? "bg-cyan-950/90 border-[#06B6D4]/80 text-cyan-200"
                      : orbMode === "thinking"
                        ? "bg-slate-900 border-amber-400/50 text-amber-200"
                        : orbMode === "listening"
                          ? "bg-emerald-950/90 border-[#10B981]/80 text-emerald-200"
                          : "bg-amber-950/80 border-amber-500/60 text-amber-200"
              }`}
            >
              {orbMode === "offline" ? (
                <Radio className="h-9 w-9 text-emerald-400" />
              ) : orbMode === "speaking" ? (
                /* Animated Cyan Multi-Bar Voice Waveform */
                <div
                  className="flex items-center justify-center gap-1 h-9"
                  aria-hidden="true"
                >
                  {[0, 150, 300, 120, 240].map((delayMs, idx) => (
                    <span
                      key={idx}
                      style={{
                        animationDelay: `${delayMs}ms`,
                        backgroundColor: "#06B6D4",
                      }}
                      className="w-1.5 h-8 rounded-full animate-eq-bar"
                    />
                  ))}
                </div>
              ) : orbMode === "thinking" ? (
                <Sparkles className="h-9 w-9 text-amber-400 animate-pulse" />
              ) : orbMode === "muted" ? (
                <MicOff className="h-9 w-9" />
              ) : (
                <Mic className="h-9 w-9 text-[#10B981]" />
              )}

              <span
                className={`text-[11px] font-semibold tracking-wide uppercase ${
                  orbMode === "listening"
                    ? "text-[#10B981]"
                    : orbMode === "speaking"
                      ? "text-[#06B6D4]"
                      : orbMode === "thinking"
                        ? "text-amber-300"
                        : orbMode === "interrupted"
                          ? "text-rose-300"
                          : ""
                }`}
              >
                {isConnecting
                  ? "Connecting"
                  : orbMode === "offline"
                    ? "Connect"
                    : orbMode === "interrupted"
                      ? "Interrupted!"
                      : orbMode === "speaking"
                        ? "Speaking"
                        : orbMode === "thinking"
                          ? "Thinking..."
                          : orbMode === "listening"
                            ? "Listening..."
                            : "Muted"}
              </span>
            </button>
          </div>

          {/* Floating Live Telemetry / Barge-In / Status Strip */}
          <div className="mt-2 min-h-8 flex items-center justify-center gap-2.5 flex-wrap">
            {orbMode === "interrupted" && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-[#F43F5E]/20 text-rose-200 border border-[#F43F5E]/60 shadow-sm">
                <span className="h-2 w-2 rounded-full bg-[#F43F5E]" />
                Interrupted!
              </span>
            )}

            {orbMode === "thinking" && (
              <span className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full text-xs font-medium bg-gradient-to-r from-amber-500/15 to-violet-500/15 text-amber-200 border border-amber-400/40 shadow-sm">
                <span className="h-2 w-2 rounded-full bg-amber-400 animate-pulse" />
                <span>
                  Checking LTA DataMall &amp; OneMap...
                  {activeToolName ? ` (${activeToolName})` : ""}
                </span>
              </span>
            )}

            {orbMode === "speaking" && (
              <span className="text-xs font-medium text-cyan-300/90">
                Speak to interrupt
              </span>
            )}

            {orbMode === "listening" && (
              <span className="text-xs font-medium text-[#10B981]">
                Listening... speak in English, 中文, Melayu, or தமிழ்
              </span>
            )}

            {orbMode === "offline" && (
              <span className="text-xs sm:text-sm text-slate-400 text-center">
                Click the orb or any starter chip below to start a live Gemini
                session.
              </span>
            )}

            {orbMode === "muted" && (
              <span className="text-xs text-amber-300/90">
                Microphone muted. Click orb to resume.
              </span>
            )}

            {isConnected && (
              <button
                type="button"
                onClick={disconnect}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-medium bg-slate-800 hover:bg-rose-600/20 hover:text-rose-300 hover:border-rose-500/40 text-slate-300 border border-slate-700 transition-colors cursor-pointer"
              >
                <PhoneOff className="h-3.5 w-3.5" />
                Disconnect
              </button>
            )}
          </div>

          {/* 4 Dynamic Language Showcase Pills */}
          <div
            className="mt-4 flex items-center justify-center gap-2 flex-wrap"
            aria-label="Automatic multilingual detection indicators"
          >
            {LANGUAGE_PILLS.map((pill) => {
              const isHighlighted = activeLang === pill.id;
              return (
                <span
                  key={pill.id}
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium border transition-all duration-200 select-none ${
                    isHighlighted
                      ? "bg-cyan-500/20 text-cyan-200 border-cyan-400/60 shadow-sm shadow-cyan-500/20"
                      : "bg-slate-900/70 text-slate-500 border-slate-800"
                  }`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full transition-colors ${
                      isHighlighted ? "bg-cyan-400" : "bg-slate-700"
                    }`}
                  />
                  {pill.label}
                </span>
              );
            })}
          </div>

          {/* Live Multilingual Transcript & Code-Switch Strip */}
          <div className="mt-4 w-full max-w-3xl rounded-2xl border border-slate-800/90 bg-slate-900/75 backdrop-blur-sm p-4 shadow-lg">
            <div className="flex items-center justify-between gap-2 pb-2.5 mb-2.5 border-b border-slate-800/80">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-300">
                <Languages className="h-3.5 w-3.5 text-cyan-400" />
                <span>Live Multilingual Transcript</span>
              </div>
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-mono font-semibold uppercase tracking-wider border ${
                  isCodeSwitching
                    ? "bg-violet-500/15 text-violet-200 border-violet-400/40"
                    : "bg-cyan-500/10 text-cyan-300 border-cyan-500/30"
                }`}
              >
                {isCodeSwitching
                  ? `CODE-SWITCH: ${langShortLabel(userLang)} → ${langShortLabel(
                      assistantLang
                    )}`
                  : `AUTO-DETECT: ${langShortLabel(activeLang)}`}
              </span>
            </div>

            <div className="space-y-2 text-xs sm:text-sm">
              <div className="flex items-baseline gap-2.5">
                <span className="shrink-0 w-24 text-[11px] font-semibold uppercase tracking-wider text-emerald-400">
                  Commuter
                </span>
                <p
                  className={`flex-1 leading-relaxed ${
                    userTranscript ? "text-slate-100" : "text-slate-500 italic"
                  }`}
                >
                  {userTranscript ||
                    "Waiting for voice or quick-prompt input..."}
                </p>
              </div>
              <div className="flex items-baseline gap-2.5">
                <span className="shrink-0 w-24 text-[11px] font-semibold uppercase tracking-wider text-cyan-400">
                  NaviGem@SG
                </span>
                <p
                  className={`flex-1 leading-relaxed ${
                    assistantTranscript
                      ? "text-cyan-50"
                      : "text-slate-500 italic"
                  }`}
                >
                  {assistantTranscript ||
                    "Gemini Live response will stream here in real time."}
                </p>
              </div>
            </div>
          </div>

          {/* Subtle Weather & Last Tool Pill */}
          {(weather || lastToolName) && (
            <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
              {weather && (
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs bg-sky-500/10 text-sky-300 border border-sky-500/25">
                  <CloudRain className="h-3.5 w-3.5" />
                  <span>
                    {weather.planning_area}: {weather.forecast}
                  </span>
                </div>
              )}
              {lastToolName && (
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs bg-slate-900 text-slate-400 border border-slate-800">
                  <span>Last tool:</span>
                  <code className="text-slate-200">{lastToolName}</code>
                </div>
              )}
            </div>
          )}
        </section>

        {/* Interactive Singapore MRT Network Map */}
        <MrtNetworkMap
          disruptions={disruptionState?.disruptions ?? []}
          crowdReports={crowdReports}
          onRouteSelect={(origin, destination) => {
            void fetch(
              `/api/route?origin=${encodeURIComponent(
                origin
              )}&destination=${encodeURIComponent(destination)}&mode=transit`
            )
              .then((res) => (res.ok ? res.json() : null))
              .then((data) => {
                if (data) {
                  setRouteResult(data as AlternativeRouteResult);
                }
              })
              .catch(() => {});

            dispatchTextPrompt(
              `Estimate travel time and best transit route from ${origin} to ${destination}`
            );
          }}
          onReportDelayClick={(lineCode, stationName) => {
            setCrowdLine(lineCode);
            setCrowdStation(stationName);
            setCrowdFormOpen(true);
          }}
        />

        {/* Crowdsourced Localized Delays (<= 30 min) */}
        <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4 sm:p-5 flex flex-col gap-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="h-8 w-8 rounded-lg bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400">
                <Users className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-white">
                  Crowdsourced Localized Delays (≤ 30 min)
                </h2>
                <p className="text-xs text-slate-400">
                  Community-reported minor delays (auto-expire after ≤ 30 mins;
                  say &ldquo;Report a 15 min delay at Bishan&rdquo; or submit
                  below)
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setCrowdFormOpen((prev) => !prev)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/40 transition-colors cursor-pointer w-fit"
            >
              <Clock className="h-3.5 w-3.5" />
              {crowdFormOpen ? "Close Form" : "Report ≤30m Delay"}
            </button>
          </div>

          {crowdFormOpen && (
            <form
              onSubmit={(e) => void submitCrowdReport(e)}
              className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 rounded-xl bg-slate-950/80 border border-slate-800 p-3.5"
            >
              <div className="sm:col-span-2">
                <label className="block text-[10px] uppercase tracking-wider text-slate-400 mb-1">
                  Line
                </label>
                <select
                  value={crowdLine}
                  onChange={(e) => setCrowdLine(e.target.value)}
                  className="w-full rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-xs text-slate-100"
                >
                  {MRT_LINE_SPECS.map((line) => (
                    <option key={line.code} value={line.code}>
                      {line.code}
                    </option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-3">
                <label className="block text-[10px] uppercase tracking-wider text-slate-400 mb-1">
                  Station
                </label>
                <input
                  type="text"
                  required
                  value={crowdStation}
                  onChange={(e) => setCrowdStation(e.target.value)}
                  placeholder="e.g. Bishan"
                  className="w-full rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-xs text-slate-100"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[10px] uppercase tracking-wider text-slate-400 mb-1">
                  Delay (≤30m)
                </label>
                <select
                  value={crowdDelayMins}
                  onChange={(e) => setCrowdDelayMins(Number(e.target.value))}
                  className="w-full rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-xs text-slate-100"
                >
                  {[5, 10, 15, 20, 25, 30].map((m) => (
                    <option key={m} value={m}>
                      {m} mins
                    </option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-3">
                <label className="block text-[10px] uppercase tracking-wider text-slate-400 mb-1">
                  Note (optional)
                </label>
                <input
                  type="text"
                  value={crowdNote}
                  onChange={(e) => setCrowdNote(e.target.value)}
                  placeholder="Platform crowding / slow train"
                  className="w-full rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-xs text-slate-100"
                />
              </div>
              <div className="sm:col-span-2 flex items-end">
                <button
                  type="submit"
                  disabled={crowdBusy}
                  className="w-full rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-50 px-3 py-1.5 text-xs font-bold text-slate-950 transition-colors cursor-pointer"
                >
                  {crowdBusy ? "Saving..." : "Submit"}
                </button>
              </div>
            </form>
          )}

          {crowdReports.length === 0 ? (
            <div className="text-xs text-slate-500 py-2">
              No active crowdsourced localized delays reported in the last 30
              minutes.
            </div>
          ) : (
            <div className="flex flex-wrap gap-2">
              {crowdReports.map((r) => {
                const lineSpec = MRT_LINE_SPECS.find(
                  (l) => l.code === r.line_code.toUpperCase()
                );
                return (
                  <div
                    key={r.id}
                    className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs"
                  >
                    <span
                      style={
                        lineSpec
                          ? { backgroundColor: lineSpec.bg, color: lineSpec.text }
                          : undefined
                      }
                      className="px-2 py-0.5 rounded-full text-[10px] font-bold"
                    >
                      {r.line_code}
                    </span>
                    <span className="font-semibold text-white">
                      {r.station_name}
                    </span>
                    <span className="font-mono font-bold text-amber-300">
                      +{r.delay_minutes}m
                    </span>
                    <span className="text-slate-400 hidden sm:inline">
                      · {r.note}
                    </span>
                    <span className="text-[10px] text-amber-200/70">
                      ({r.remaining_minutes}m left)
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Visual Transit Journey: Reroute & Bus Arrival Cards */}
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Recommended Reroute Card */}
          <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5 flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="h-8 w-8 rounded-lg bg-cyan-500/15 border border-cyan-500/30 flex items-center justify-center text-cyan-400">
                  <Navigation className="h-4 w-4" />
                </div>
                <div>
                  <h2 className="text-sm font-semibold text-white">
                    Recommended Reroute
                  </h2>
                  <p className="text-xs text-slate-400">
                    OneMap Public Transport Routing
                  </p>
                </div>
              </div>
              {routeResult?.recommended && (
                <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-cyan-500/15 text-cyan-300 border border-cyan-500/30 tabular-nums">
                  {routeResult.recommended.duration_mins} mins
                </span>
              )}
            </div>

            {/* Weather-Aware Commute Banner */}
            {weather && rainyAlert && (
              <div className="rounded-xl border border-[#38BDF8]/40 bg-[#0284C7]/15 px-3.5 py-2.5 flex items-center gap-2.5 text-xs text-sky-100">
                <CloudRain className="h-4 w-4 text-[#38BDF8] shrink-0" />
                <span>
                  <strong className="text-[#38BDF8]">
                    {weather.forecast}
                  </strong>{" "}
                  at{" "}
                  <strong className="text-white">
                    {weather.planning_area}
                  </strong>{" "}
                  — sheltered bus routes prioritized
                </span>
              </div>
            )}

            {!routeResult ? (
              <div className="flex-1 flex flex-col justify-center gap-3 py-6 px-4 border border-dashed border-slate-800 rounded-xl bg-slate-950/40">
                <p className="text-xs text-slate-400 text-center">
                  Quick Prompt Starters — click to test live routing over{" "}
                  <code className="text-slate-300">/ws/live</code>:
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  {REROUTE_STARTER_CHIPS.map((chip) => (
                    <button
                      key={chip}
                      type="button"
                      onClick={() => dispatchTextPrompt(chip)}
                      className="inline-flex items-center gap-2 px-3.5 py-2 rounded-full text-xs font-medium bg-slate-900 hover:bg-cyan-500/15 text-slate-200 hover:text-cyan-200 border border-slate-700 hover:border-cyan-400/50 transition-all cursor-pointer shadow-sm"
                    >
                      <Send className="h-3 w-3 text-cyan-400 shrink-0" />
                      <span>{chip}</span>
                    </button>
                  ))}
                </div>
              </div>
            ) : routeResult.error ? (
              <div className="text-xs text-rose-300 bg-rose-500/10 border border-rose-500/30 rounded-xl p-3">
                {routeResult.error}
              </div>
            ) : routeResult.recommended ? (
              <div className="space-y-4">
                {/* Summary Header Bar */}
                <div className="grid grid-cols-3 gap-2 rounded-xl bg-slate-950/80 border border-slate-800 p-3 text-center">
                  <div>
                    <div className="text-[10px] uppercase tracking-wider text-slate-400">
                      Total Duration
                    </div>
                    <div className="text-sm font-bold text-white tabular-nums">
                      {routeResult.recommended.duration_mins} mins
                    </div>
                  </div>
                  <div className="border-x border-slate-800">
                    <div className="text-[10px] uppercase tracking-wider text-slate-400">
                      Walk Distance
                    </div>
                    <div className="text-sm font-bold text-slate-200 tabular-nums">
                      {routeResult.recommended.walk_distance_m} m
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] uppercase tracking-wider text-slate-400">
                      Transfers
                    </div>
                    <div className="text-sm font-bold text-cyan-300 tabular-nums">
                      {routeResult.recommended.transfers}
                    </div>
                  </div>
                </div>

                <div className="text-xs text-slate-300 px-1 truncate">
                  <strong className="text-white">{routeResult.origin}</strong> →{" "}
                  <strong className="text-white">
                    {routeResult.destination}
                  </strong>
                </div>

                {/* Connected Vertical Route Timeline */}
                <ol className="space-y-0 pl-2">
                  {routeResult.recommended.legs.map((leg, idx) => {
                    const isWalk = leg.mode === "WALK";
                    const isBus = leg.mode === "BUS";
                    const railColor = isWalk
                      ? "#64748B"
                      : isBus
                        ? "#10B981"
                        : resolveMrtLineColor(leg.route);

                    return (
                      <li
                        key={idx}
                        style={
                          isWalk
                            ? undefined
                            : { borderLeftColor: railColor }
                        }
                        className={`relative pl-6 pb-4 last:pb-1 border-l-[3px] ${
                          isWalk ? "border-dashed border-[#64748B]" : ""
                        }`}
                      >
                        {/* Timeline Node Dot */}
                        <span
                          style={{
                            backgroundColor: railColor,
                            boxShadow: `0 0 0 3px #0f172a`,
                          }}
                          className="absolute -left-[7.5px] top-1 h-3 w-3 rounded-full"
                        />

                        <div className="rounded-xl bg-slate-950/60 border border-slate-800/80 px-3.5 py-2.5">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              {isWalk ? (
                                <Footprints className="h-3.5 w-3.5 text-slate-400" />
                              ) : isBus ? (
                                <Bus className="h-3.5 w-3.5 text-[#10B981]" />
                              ) : (
                                <TrainFront
                                  className="h-3.5 w-3.5"
                                  style={{ color: railColor }}
                                />
                              )}
                              <span className="text-xs font-semibold text-white">
                                {leg.mode}
                                {leg.route ? ` ${leg.route}` : ""}
                              </span>
                            </div>
                            <span className="text-xs text-slate-400 tabular-nums">
                              {leg.duration_mins} min
                            </span>
                          </div>

                          <p className="mt-1 text-xs text-slate-400 truncate">
                            {leg.from_name} → {leg.to_name}
                          </p>

                          {leg.stop_code && (
                            <div className="mt-2 flex items-center gap-2 flex-wrap">
                              <span className="px-2 py-0.5 rounded text-[11px] font-mono bg-slate-800 text-slate-200 border border-slate-700">
                                Stop {leg.stop_code}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  handleStopCodeEtaLookup(leg.stop_code!)
                                }
                                className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/40 transition-colors cursor-pointer"
                              >
                                <Radio className="h-3 w-3 animate-pulse" />
                                Check Bus ETAs
                              </button>
                            </div>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ol>
              </div>
            ) : (
              <div className="text-xs text-slate-400 py-6 text-center">
                No itineraries found.
              </div>
            )}
          </div>

          {/* High-Contrast LTA Bus Arrival Board */}
          <div
            ref={busCardRef}
            className={`rounded-2xl border bg-[#0F172A] p-5 flex flex-col gap-4 transition-all duration-300 ${
              busCardHighlight
                ? "border-emerald-400 ring-2 ring-emerald-400/30"
                : "border-slate-800"
            }`}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="h-8 w-8 rounded-lg bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
                  <Bus className="h-4 w-4" />
                </div>
                <div>
                  <h2 className="text-sm font-semibold text-white">
                    Live Bus Arrival Board
                  </h2>
                  <p className="text-xs text-slate-400">
                    LTA DataMall v3 ETAs &amp; Crowd Load
                  </p>
                </div>
              </div>
              {busArrivals?.bus_stop_code && (
                <span className="px-2.5 py-1 rounded-md text-xs font-mono font-semibold bg-slate-950 text-emerald-300 border border-slate-700">
                  Stop {busArrivals.bus_stop_code}
                </span>
              )}
            </div>

            {!busArrivals ? (
              <div className="flex-1 flex flex-col justify-center gap-3 py-6 px-4 border border-dashed border-slate-800 rounded-xl bg-slate-950/50">
                <p className="text-xs text-slate-400 text-center">
                  Quick Prompt Starters — click to check live bus ETAs:
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  {BUS_STARTER_CHIPS.map((chip) => (
                    <button
                      key={chip}
                      type="button"
                      onClick={() => dispatchTextPrompt(chip)}
                      className="inline-flex items-center gap-2 px-3.5 py-2 rounded-full text-xs font-medium bg-slate-900 hover:bg-emerald-500/15 text-slate-200 hover:text-emerald-200 border border-slate-700 hover:border-emerald-400/50 transition-all cursor-pointer shadow-sm"
                    >
                      <Send className="h-3 w-3 text-emerald-400 shrink-0" />
                      <span>{chip}</span>
                    </button>
                  ))}
                </div>
              </div>
            ) : busArrivals.error ? (
              <div className="text-xs text-rose-300 bg-rose-500/10 border border-rose-500/30 rounded-xl p-3">
                {busArrivals.error}
              </div>
            ) : busArrivals.services.length === 0 ? (
              <div className="text-xs text-slate-400 py-8 text-center">
                No active bus services reported at stop{" "}
                {busArrivals.bus_stop_code}.
              </div>
            ) : (
              <div className="space-y-2.5 max-h-96 overflow-y-auto pr-1">
                {busArrivals.services.map((svc) => (
                  <div
                    key={svc.service_no}
                    className="grid grid-cols-12 items-stretch gap-2.5 rounded-xl bg-slate-950/85 border border-slate-800/90 p-2.5"
                  >
                    {/* Service Number Column */}
                    <div className="col-span-3 flex flex-col items-center justify-center rounded-lg bg-slate-900 border border-slate-800 px-2 py-2">
                      <span className="text-base font-extrabold tracking-tight text-white tabular-nums">
                        {svc.service_no}
                      </span>
                      <span className="text-[10px] font-medium text-slate-400">
                        {svc.operator || "BUS"}
                      </span>
                    </div>

                    {/* Side-by-Side Next Bus & 2nd Bus Tiles */}
                    <div className="col-span-9 grid grid-cols-2 gap-2">
                      {[0, 1].map((slotIdx) => {
                        const slot = svc.arrivals[slotIdx];
                        if (!slot) {
                          return (
                            <div
                              key={slotIdx}
                              className="rounded-lg bg-slate-900/40 border border-slate-800/60 flex items-center justify-center text-xs text-slate-600"
                            >
                              No Est.
                            </div>
                          );
                        }

                        const eta = formatBusEta(slot.eta_minutes);
                        const loadMeta = getLoadMeta(slot.load_code);

                        return (
                          <div
                            key={slotIdx}
                            className="relative overflow-hidden rounded-lg bg-slate-900/90 border border-slate-800 px-3 pt-2 pb-3 flex flex-col justify-between"
                          >
                            <div className="flex items-center justify-between gap-1">
                              <span className="text-[10px] uppercase tracking-wider text-slate-400">
                                {slotIdx === 0 ? "Next" : "2nd"}
                              </span>
                              {slot.type && (
                                <span className="px-1.5 py-0.5 rounded text-[10px] font-mono font-semibold bg-[#334155] text-[#CBD5E1]">
                                  {slot.type}
                                </span>
                              )}
                            </div>

                            <div className="mt-1 flex items-baseline justify-between gap-1">
                              <span
                                className={`text-xl font-extrabold tabular-nums leading-none ${
                                  eta.isArriving
                                    ? "text-[#10B981]"
                                    : "text-[#F8FAFC]"
                                }`}
                              >
                                {eta.text}
                              </span>
                              <span
                                className={`text-[10px] font-medium ${loadMeta.textColor}`}
                              >
                                {loadMeta.shortLabel}
                              </span>
                            </div>

                            {/* 4px Bottom Crowd Load Bar */}
                            <div
                              style={{ backgroundColor: loadMeta.barColor }}
                              className="absolute bottom-0 left-0 right-0 h-1"
                              title={slot.load_label}
                            />
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      </main>
    </div>
  );
}

export default App;
