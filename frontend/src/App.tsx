import { useCallback, useEffect, useRef, useState } from "react";
import {
  Accessibility,
  AlertTriangle,
  Bus,
  ChevronDown,
  ChevronUp,
  Clock,
  CloudRain,
  Eye,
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
  ThumbsUp,
  TrainFront,
  Users,
  Volume2,
  X,
} from "lucide-react";
import { MrtNetworkMap } from "./components/MrtNetworkMap";
import { useLiveAudio } from "./hooks/useLiveAudio";
import { UI_COPY } from "./i18n/uiCopy";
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

const SPEECH_LANG_MAP: Record<DetectedLangId, string> = {
  EN: "en-SG",
  ZH: "zh-CN",
  MS: "ms-MY",
  TA: "ta-IN",
};

function speakOnDemand(text: string, lang: DetectedLangId, slow = false): void {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = SPEECH_LANG_MAP[lang];
  utterance.rate = slow ? 0.85 : 1.0;
  window.speechSynthesis.speak(utterance);
}

const PINNED_BUS_STOPS: readonly { code: string; label: string }[] = [
  { code: "09048", label: "09048 Orchard Stn" },
  { code: "03218", label: "03218 Marina Bay" },
  { code: "83139", label: "83139 Paya Lebar" },
];

interface TranscriptTurn {
  id: string;
  role: "user" | "assistant";
  text: string;
  time: string;
  lang: DetectedLangId;
}

function formatShortTime(): string {
  return new Date().toLocaleTimeString("en-SG", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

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
  if (!prev) return chunk.trim();
  if (chunk.startsWith(prev)) return chunk;
  const trimmedChunk = chunk.trimStart();
  const needsSpace =
    !/\s$/.test(prev) &&
    !/^[.,!?;:)\]]/.test(trimmedChunk) &&
    (/[A-Za-z0-9.,!?;:]$/.test(prev) && /^[A-Za-z0-9]/.test(trimmedChunk));
  return needsSpace ? `${prev} ${trimmedChunk}` : `${prev}${chunk}`;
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

  // Multi-state orb telemetry
  const [isThinking, setIsThinking] = useState(false);
  const [activeToolName, setActiveToolName] = useState<string | null>(null);
  const [isInterrupted, setIsInterrupted] = useState(false);
  const interruptTimerRef = useRef<number | null>(null);

  // Bus board scroll & highlight ref
  const busCardRef = useRef<HTMLDivElement | null>(null);
  const [busCardHighlight, setBusCardHighlight] = useState(false);

  // Alternative route selection & mobile tab state
  const [selectedItineraryIdx, setSelectedItineraryIdx] = useState(0);
  const [mobileTab, setMobileTab] = useState<"map" | "route" | "buses">("map");

  // Multilingual transcript state (turn-by-turn bubbles + text input fallback)
  const [turns, setTurns] = useState<TranscriptTurn[]>([]);
  const [transcriptCollapsed, setTranscriptCollapsed] = useState(false);
  const [textQuery, setTextQuery] = useState("");
  const [userLang, setUserLang] = useState<DetectedLangId>("EN");
  const [assistantLang, setAssistantLang] = useState<DetectedLangId>("EN");
  const [activeLang, setActiveLang] = useState<DetectedLangId>("EN");
  const lastTranscriptRoleRef = useRef<"user" | "assistant" | null>(null);
  const pendingChipPromptRef = useRef<string | null>(null);
  const transcriptEndRef = useRef<HTMLDivElement | null>(null);

  // Crowdsourced Localized Delay (<= 30 min) form state
  const [crowdFormOpen, setCrowdFormOpen] = useState(false);
  const [crowdLine, setCrowdLine] = useState("NSL");
  const [crowdStation, setCrowdStation] = useState("Bishan");
  const [crowdDelayMins, setCrowdDelayMins] = useState(15);
  const [crowdNote, setCrowdNote] = useState("");
  const [crowdBusy, setCrowdBusy] = useState(false);

  // Elderly & Visually Impaired (High-Contrast Large-Print) Mode
  const [seniorMode, setSeniorMode] = useState(false);
  const [stepGuidanceOpen, setStepGuidanceOpen] = useState(false);

  // Bus Stop Search Input (5-digit code or official bus stop name)
  const [busStopInput, setBusStopInput] = useState("");
  const [busStopLoading, setBusStopLoading] = useState(false);

  // Demo Control Drawer state (collapsed by default)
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

  const pushTranscriptTurn = useCallback(
    (role: "user" | "assistant", chunk: string, forceNewTurn = false) => {
      const trimmed = chunk.trim();
      if (!trimmed) return;

      const isNewTurn = forceNewTurn || lastTranscriptRoleRef.current !== role;
      lastTranscriptRoleRef.current = role;

      setTurns((prev) => {
        if (!isNewTurn && prev.length > 0 && prev[prev.length - 1].role === role) {
          const last = prev[prev.length - 1];
          const updatedText = appendTranscriptChunk(last.text, chunk);
          const detected = detectLanguage(updatedText);
          if (role === "user") setUserLang(detected);
          else setAssistantLang(detected);
          setActiveLang(detected);
          return [
            ...prev.slice(0, -1),
            { ...last, text: updatedText, lang: detected },
          ];
        }

        const detected = detectLanguage(trimmed);
        if (role === "user") setUserLang(detected);
        else setAssistantLang(detected);
        setActiveLang(detected);
        return [
          ...prev.slice(-11),
          {
            id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            role,
            text: trimmed,
            time: formatShortTime(),
            lang: detected,
          },
        ];
      });
    },
    []
  );

  const handleServerEvent = useCallback(
    (event: ServerEvent) => {
      if (event.type === "session_ready") {
        setTranscriptCollapsed(false);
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
        if (event.role === "assistant") {
          setIsThinking(false);
          setActiveToolName(null);
        }
        pushTranscriptTurn(event.role, event.text);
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
          setSelectedItineraryIdx(0);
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
    [pushTranscriptTurn, triggerInterruptFlash]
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

  useEffect(() => {
    if (isSpeaking) {
      setIsThinking(false);
      setActiveToolName(null);
    }
  }, [isSpeaking]);

  useEffect(() => {
    transcriptEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [turns]);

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
      .catch(() => {});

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
      setTranscriptCollapsed(false);
      pushTranscriptTurn("user", prompt, true);
      setIsThinking(true);

      if (isConnected) {
        sendControl({ type: "text", text: prompt });
      } else {
        pendingChipPromptRef.current = prompt;
        void connect();
      }
    },
    [connect, isConnected, pushTranscriptTurn, sendControl]
  );

  const handleTextFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = textQuery.trim();
    if (!trimmed) return;
    setTextQuery("");
    dispatchTextPrompt(trimmed);
  };

  const fetchBusStopDirect = useCallback((stopQuery: string) => {
    const trimmed = stopQuery.trim();
    if (!trimmed) return;
    setBusStopLoading(true);
    void fetch(`/api/bus-arrivals?bus_stop_code=${encodeURIComponent(trimmed)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data) {
          setBusArrivals(data as BusArrivalsResult);
        }
      })
      .catch(() => {})
      .finally(() => setBusStopLoading(false));
  }, []);

  const handleStopCodeEtaLookup = useCallback(
    (stopCode: string) => {
      fetchBusStopDirect(stopCode);
      dispatchTextPrompt(`Check bus arrivals at stop ${stopCode}`);
      busCardRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "nearest",
      });
      setBusCardHighlight(true);
      window.setTimeout(() => setBusCardHighlight(false), 1600);
    },
    [dispatchTextPrompt, fetchBusStopDirect]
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

  const confirmCrowdReport = async (reportId: string) => {
    const res = await fetch(`/api/crowd-reports/${reportId}/confirm`, {
      method: "POST",
    });
    if (res.ok) {
      const data = (await res.json()) as { reports?: LocalizedDelayReport[] };
      if (data.reports) {
        setCrowdReports(data.reports);
      }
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

  const ui = UI_COPY[activeLang];
  const isDisrupted = disruptionState?.status === "disrupted";
  const disruptedLines = new Set(
    (disruptionState?.disruptions ?? []).map((d) => d.line_code.toUpperCase())
  );
  const isCodeSwitching = turns.length >= 2 && userLang !== assistantLang;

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
    orbMode === "listening" ? 1 + Math.min(0.35, volumeLevel * 0.35) : 1;
  const emeraldGlowPx =
    orbMode === "listening" ? Math.round(12 + volumeLevel * 32) : 0;

  const rainyAlert = isRainyForecast(weather?.forecast);

  const activeItinerary =
    routeResult?.itineraries?.[selectedItineraryIdx] ??
    routeResult?.recommended ??
    null;

  return (
    <div
      className={`min-h-screen bg-[#060911] text-slate-100 flex flex-col pb-20 lg:pb-0 ${
        seniorMode ? "senior-mode" : ""
      }`}
    >
      {/* Screen-reader live region for visually impaired commuters */}
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {turns.length > 0 && turns[turns.length - 1].role === "assistant"
          ? turns[turns.length - 1].text
          : ""}
      </div>
      {/* Top Status Bar (Responsive flex-wrap prevents right-side clipping) */}
      <header className="border-b border-slate-800/80 bg-slate-900/80 backdrop-blur-md sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-2.5 flex flex-col gap-2">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="h-8 w-8 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400 shrink-0">
                <TrainFront className="h-4 w-4" />
              </div>
              <div className="flex flex-wrap items-center gap-2 min-w-0">
                <h1 className="text-base sm:text-lg font-bold tracking-tight text-white">
                  NaviGem@SG
                </h1>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold uppercase tracking-wider bg-slate-950/80 text-cyan-300 border border-slate-700/80">
                  <Sparkles className="h-2.5 w-2.5 text-cyan-400" />
                  POWERED BY GEMINI LIVE API · CLOUD RUN
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {/* Connection Status Pill */}
              <div
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border ${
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
                <span>
                  {isConnected
                    ? ui.liveConnected
                    : isConnecting
                      ? ui.connecting
                      : turns.length > 0
                        ? ui.sessionEnded
                        : ui.offline}
                </span>
              </div>

              {/* Active MRT Line Status Indicator */}
              <div
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border ${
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
                <span>{isDisrupted ? ui.mrtDisrupted : ui.mrtNormal}</span>
              </div>

              {/* Elderly & Visually Impaired Mode Toggle */}
              <button
                type="button"
                aria-pressed={seniorMode}
                onClick={() => {
                  const next = !seniorMode;
                  setSeniorMode(next);
                  if (next) {
                    setStepGuidanceOpen(true);
                  }
                  if (next && isConnected) {
                    sendControl({
                      type: "text",
                      text: "Accessibility mode enabled: please speak slightly slower, use clear step-by-step directions, and read bus numbers and arrival times clearly.",
                    });
                  }
                }}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                  seniorMode
                    ? "bg-amber-400 text-slate-950 border-amber-300 font-bold"
                    : "bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700"
                }`}
                title="Toggle High-Contrast Large-Print & Voice-Guided Accessibility Mode"
              >
                <Eye className="h-3.5 w-3.5" />
                <span>{ui.seniorMode}</span>
              </button>

              {/* Demo Controls Toggle */}
              <button
                type="button"
                onClick={() => setDrawerOpen((prev) => !prev)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition-colors cursor-pointer"
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
                <span>{ui.demoControls}</span>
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
                  title={`${line.name} Line (${line.code})`}
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold tracking-wide shadow-sm ${
                    lineAffected
                      ? "ring-2 ring-rose-400 ring-offset-1 ring-offset-slate-900 animate-pulse"
                      : "opacity-95"
                  }`}
                >
                  {line.code}
                  {lineAffected && <AlertTriangle className="h-2.5 w-2.5" />}
                </span>
              );
            })}
          </div>
        </div>
      </header>

      {/* Collapsed-by-Default Stage Demo Drawer */}
      {drawerOpen && (
        <div className="border-b border-slate-800 bg-slate-900/95 backdrop-blur-md">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3.5">
            <div className="flex items-center justify-between mb-2.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-200">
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

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
              <div className="sm:col-span-2">
                <select
                  value={simLine}
                  onChange={(e) => setSimLine(e.target.value)}
                  className="w-full rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-1.5 text-xs text-slate-100"
                >
                  {MRT_LINE_SPECS.map((line) => (
                    <option key={line.code} value={line.code}>
                      {line.code}
                    </option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-4">
                <input
                  type="text"
                  value={simStations}
                  onChange={(e) => setSimStations(e.target.value)}
                  className="w-full rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-1.5 text-xs text-slate-100"
                  placeholder="Orchard, Somerset, Dhoby Ghaut"
                />
              </div>
              <div className="sm:col-span-4">
                <input
                  type="text"
                  value={simMessage}
                  onChange={(e) => setSimMessage(e.target.value)}
                  className="w-full rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-1.5 text-xs text-slate-100"
                />
              </div>
              <div className="sm:col-span-2 flex items-center gap-2">
                <button
                  type="button"
                  disabled={simBusy}
                  onClick={() => void triggerSimulatedDisruption()}
                  className="flex-1 rounded-lg bg-rose-600 hover:bg-rose-500 disabled:opacity-50 px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
                >
                  Trigger
                </button>
                <button
                  type="button"
                  disabled={simBusy}
                  onClick={() => void clearSimulatedDisruption()}
                  className="rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-50 p-1.5 text-slate-200 border border-slate-700 cursor-pointer"
                  title="Clear simulated disruption"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Main Above-the-Fold 2-Column Split Dashboard */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-4 flex flex-col gap-4">
        {error && (
          <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-200 flex items-center gap-2.5">
            <AlertTriangle className="h-4 w-4 text-rose-400 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {isDisrupted &&
          disruptionState &&
          disruptionState.disruptions.length > 0 && (
            <section className="rounded-xl border border-rose-500/40 bg-gradient-to-r from-rose-950/70 via-rose-900/30 to-slate-900 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-bold bg-rose-500 text-white">
                  <AlertTriangle className="h-3 w-3" />
                  SERVICE ALERT
                </span>
                {disruptionState.disruptions.map((d, idx) => (
                  <span key={idx} className="text-xs text-rose-100">
                    <strong>{d.line_code}:</strong> {d.message}
                    {d.affected_stations.length > 0 && (
                      <span className="text-rose-200/80">
                        {" "}
                        ({d.affected_stations.join(" → ")})
                      </span>
                    )}
                  </span>
                ))}
              </div>
            </section>
          )}

        {/* Mobile-First Segmented Tab Bar */}
        <div className="lg:hidden grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-slate-900/90 border border-slate-800">
          {(
            [
              { id: "map", label: ui.tabMap },
              { id: "route", label: ui.tabRoute },
              { id: "buses", label: ui.tabBuses },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setMobileTab(tab.id)}
              className={`py-2 px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                mobileTab === tab.id
                  ? "bg-cyan-500/20 text-cyan-200 border border-cyan-400/40"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* LEFT COLUMN (~58%): Voice Orb Bar + Interactive MRT Map + Crowdsourced Delays */}
          <div
            className={`lg:col-span-7 flex-col gap-4 ${
              mobileTab === "map" ? "flex" : "hidden lg:flex"
            }`}
          >
            {/* Compact Voice Orb + Language Pills Control Card with Ambient Glow */}
            <section className="relative overflow-hidden rounded-2xl border border-slate-800 border-t-white/10 bg-slate-900/75 px-4 py-3.5 flex flex-col sm:flex-row items-center justify-between gap-4 shadow-lg">
              <div
                aria-hidden="true"
                className={`pointer-events-none absolute -left-10 -top-10 h-44 w-44 rounded-full blur-3xl transition-colors duration-500 ${
                  orbMode === "listening"
                    ? "bg-emerald-500/20"
                    : orbMode === "thinking"
                      ? "bg-violet-500/25"
                      : orbMode === "speaking"
                        ? "bg-cyan-500/25"
                        : orbMode === "interrupted"
                          ? "bg-rose-500/25"
                          : "bg-slate-700/10"
                }`}
              />
              <div className="flex items-center gap-4">
                <div className="relative flex items-center justify-center h-24 w-24 shrink-0">
                  {orbMode === "listening" && (
                    <div
                      style={{
                        transform: `scale(${emeraldScale})`,
                        boxShadow: `0 0 ${emeraldGlowPx}px rgba(16, 185, 129, ${
                          isUserSpeaking ? 0.55 : 0.25
                        })`,
                      }}
                      className="absolute h-20 w-20 rounded-full border-2 border-[#10B981]/60 bg-[#10B981]/10 transition-transform duration-75"
                    />
                  )}
                  {orbMode === "thinking" && (
                    <div
                      style={{
                        background:
                          "conic-gradient(from 0deg, #F59E0B, #8B5CF6, #F59E0B)",
                      }}
                      className="absolute h-20 w-20 rounded-full p-[3px] animate-spin-slow"
                    >
                      <div className="h-full w-full rounded-full bg-slate-950" />
                    </div>
                  )}
                  {orbMode === "speaking" && (
                    <div className="absolute h-20 w-20 rounded-full border-2 border-[#06B6D4]/60 bg-[#06B6D4]/10 animate-pulse" />
                  )}
                  {orbMode === "interrupted" && (
                    <div className="absolute h-20 w-20 rounded-full border-2 border-[#F43F5E] bg-[#F43F5E]/20 animate-pulse" />
                  )}

                  <button
                    type="button"
                    onClick={() => void toggleMic()}
                    disabled={isConnecting}
                    className={`relative z-10 h-16 w-16 rounded-full flex items-center justify-center shadow-xl transition-all cursor-pointer border ${
                      orbMode === "offline"
                        ? "bg-slate-950 hover:bg-slate-800 border-slate-700 text-emerald-400"
                        : orbMode === "interrupted"
                          ? "bg-rose-950 border-[#F43F5E] text-rose-200"
                          : orbMode === "speaking"
                            ? "bg-cyan-950 border-[#06B6D4]/80 text-cyan-200"
                            : orbMode === "thinking"
                              ? "bg-slate-900 border-amber-400/60 text-amber-300"
                              : orbMode === "listening"
                                ? "bg-emerald-950 border-[#10B981]/80 text-[#10B981]"
                                : "bg-amber-950 border-amber-500/60 text-amber-200"
                    }`}
                    title={isConnected ? "Toggle mic" : "Connect voice session"}
                  >
                    {orbMode === "offline" ? (
                      <Radio className="h-6 w-6" />
                    ) : orbMode === "speaking" ? (
                      <div className="flex items-center gap-0.5 h-6">
                        {[0, 140, 280, 100].map((delay, idx) => (
                          <span
                            key={idx}
                            style={{
                              animationDelay: `${delay}ms`,
                              backgroundColor: "#06B6D4",
                            }}
                            className="w-1 h-5 rounded-full animate-eq-bar"
                          />
                        ))}
                      </div>
                    ) : orbMode === "thinking" ? (
                      <Sparkles className="h-6 w-6 animate-pulse" />
                    ) : orbMode === "muted" ? (
                      <MicOff className="h-6 w-6" />
                    ) : (
                      <Mic className="h-6 w-6" />
                    )}
                  </button>
                </div>

                <div className="flex flex-col gap-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span
                      className={`text-xs font-bold uppercase tracking-wider ${
                        orbMode === "listening"
                          ? "text-[#10B981]"
                          : orbMode === "speaking"
                            ? "text-[#06B6D4]"
                            : orbMode === "thinking"
                              ? "text-amber-300"
                              : orbMode === "interrupted"
                                ? "text-rose-400"
                                : "text-slate-200"
                      }`}
                    >
                      {isConnecting
                        ? ui.connecting
                        : orbMode === "offline"
                          ? ui.tapOrbToStart
                          : orbMode === "interrupted"
                            ? ui.interrupted
                            : orbMode === "thinking"
                              ? `${ui.checkingApis}${
                                  activeToolName ? ` (${activeToolName})` : "..."
                                }`
                              : orbMode === "speaking"
                                ? ui.speakingHint
                                : orbMode === "listening"
                                  ? ui.listening
                                  : ui.micMuted}
                    </span>

                    {isConnected && (
                      <button
                        type="button"
                        onClick={disconnect}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] bg-slate-800 hover:bg-rose-600/20 text-slate-300 hover:text-rose-300 border border-slate-700 cursor-pointer"
                      >
                        <PhoneOff className="h-3 w-3" />
                        {ui.endCall}
                      </button>
                    )}
                  </div>

                  {/* 4 Clickable Language Switcher Pills */}
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {LANGUAGE_PILLS.map((pill) => {
                      const highlighted = activeLang === pill.id;
                      const langInstructions: Record<DetectedLangId, string> = {
                        EN: "Please respond in English from now on.",
                        ZH: "请从现在开始用中文（华语）回答我的问题。",
                        MS: "Sila jawab dalam Bahasa Melayu mulai sekarang.",
                        TA: "இனிமேல் தமிழில் பதிலளிக்கவும்.",
                      };
                      return (
                        <button
                          key={pill.id}
                          type="button"
                          onClick={() => {
                            setActiveLang(pill.id);
                            dispatchTextPrompt(langInstructions[pill.id]);
                          }}
                          title={`Switch conversation to ${pill.label}`}
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium border transition-all cursor-pointer ${
                            highlighted
                              ? "bg-cyan-500/20 text-cyan-200 border-cyan-400/60 shadow-sm shadow-cyan-500/20"
                              : "bg-slate-950/70 hover:bg-slate-800 text-slate-400 hover:text-slate-200 border-slate-800 hover:border-slate-600"
                          }`}
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${
                              highlighted ? "bg-cyan-400" : "bg-slate-700"
                            }`}
                          />
                          {pill.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {weather && (
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs bg-sky-500/10 text-sky-300 border border-sky-500/25 shrink-0">
                  <CloudRain className="h-3.5 w-3.5" />
                  <span>
                    {weather.planning_area}: {weather.forecast}
                  </span>
                </div>
              )}
            </section>

            {/* Interactive Singapore MRT Network Map */}
            <MrtNetworkMap
              disruptions={disruptionState?.disruptions ?? []}
              crowdReports={crowdReports}
              title={ui.mapTitle}
              subtitle={ui.mapSubtitle}
              onRouteSelect={(origin, destination) => {
                void fetch(
                  `/api/route?origin=${encodeURIComponent(
                    origin
                  )}&destination=${encodeURIComponent(
                    destination
                  )}&mode=transit`
                )
                  .then((res) => (res.ok ? res.json() : null))
                  .then((data) => {
                    if (data) {
                      setRouteResult(data as AlternativeRouteResult);
                      setSelectedItineraryIdx(0);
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

            {/* Compact Crowdsourced Localized Delays (<= 30 min) */}
            <section className="rounded-2xl border border-slate-800 bg-slate-900/60 px-4 py-3 flex flex-col gap-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs">
                  <Users className="h-4 w-4 text-amber-400 shrink-0" />
                  <span className="font-semibold text-white">
                    {ui.crowdTitle}
                  </span>
                  {crowdReports.length === 0 && (
                    <span className="text-slate-400">
                      · {ui.crowdAllSmooth}
                    </span>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => setCrowdFormOpen((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/40 cursor-pointer"
                >
                  <Clock className="h-3 w-3" />
                  {crowdFormOpen ? ui.closeBtn : ui.reportDelayBtn}
                </button>
              </div>

              {crowdFormOpen && (
                <form
                  onSubmit={(e) => void submitCrowdReport(e)}
                  className="grid grid-cols-1 sm:grid-cols-12 gap-2 rounded-xl bg-slate-950/80 border border-slate-800 p-3"
                >
                  <div className="sm:col-span-2">
                    <select
                      value={crowdLine}
                      onChange={(e) => setCrowdLine(e.target.value)}
                      className="w-full rounded-lg bg-slate-900 border border-slate-700 px-2 py-1.5 text-xs text-slate-100"
                    >
                      {MRT_LINE_SPECS.map((line) => (
                        <option key={line.code} value={line.code}>
                          {line.code}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="sm:col-span-3">
                    <input
                      type="text"
                      required
                      value={crowdStation}
                      onChange={(e) => setCrowdStation(e.target.value)}
                      placeholder="Station (e.g. Bishan)"
                      className="w-full rounded-lg bg-slate-900 border border-slate-700 px-2 py-1.5 text-xs text-slate-100"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <select
                      value={crowdDelayMins}
                      onChange={(e) => setCrowdDelayMins(Number(e.target.value))}
                      className="w-full rounded-lg bg-slate-900 border border-slate-700 px-2 py-1.5 text-xs text-slate-100"
                    >
                      {[5, 10, 15, 20, 25, 30].map((m) => (
                        <option key={m} value={m}>
                          {m} min
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="sm:col-span-3">
                    <input
                      type="text"
                      value={crowdNote}
                      onChange={(e) => setCrowdNote(e.target.value)}
                      placeholder="Note (optional)"
                      className="w-full rounded-lg bg-slate-900 border border-slate-700 px-2 py-1.5 text-xs text-slate-100"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <button
                      type="submit"
                      disabled={crowdBusy}
                      className="w-full rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-50 px-3 py-1.5 text-xs font-bold text-slate-950 cursor-pointer"
                    >
                      {crowdBusy ? "..." : ui.submitBtn}
                    </button>
                  </div>
                </form>
              )}

              {crowdReports.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {crowdReports.map((r) => {
                    const lineSpec = MRT_LINE_SPECS.find(
                      (l) => l.code === r.line_code.toUpperCase()
                    );
                    const count = r.confirm_count ?? 1;
                    return (
                      <div
                        key={r.id}
                        className="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs"
                      >
                        <span
                          style={
                            lineSpec
                              ? {
                                  backgroundColor: lineSpec.bg,
                                  color: lineSpec.text,
                                }
                              : undefined
                          }
                          className="px-2 py-0.5 rounded-full text-[10px] font-bold"
                        >
                          {r.line_code}
                        </span>
                        <span className="font-semibold text-white">
                          {r.station_name}
                        </span>
                        <span className="text-slate-400">•</span>
                        <span className="font-mono font-bold text-amber-300">
                          +{r.delay_minutes}m
                        </span>
                        <span className="text-slate-400 hidden sm:inline">
                          • {ui.verifiedBy} {count}{" "}
                          {count === 1 ? ui.commuterUnit : ui.commutersUnit}
                        </span>
                        <span className="text-[10px] text-amber-200/80">
                          • {ui.expiresIn} {r.remaining_minutes}m
                        </span>
                        <button
                          type="button"
                          onClick={() => void confirmCrowdReport(r.id)}
                          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-500/20 hover:bg-amber-500/35 text-amber-200 text-[10px] font-semibold cursor-pointer"
                          title={ui.confirmBtn}
                        >
                          <ThumbsUp className="h-2.5 w-2.5" />
                          {ui.confirmBtn}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>

          {/* RIGHT COLUMN (~42%): Live Transcript + Recommended Reroute + Live Bus Arrival Board */}
          <div
            className={`lg:col-span-5 flex-col gap-4 ${
              mobileTab === "route" || mobileTab === "buses"
                ? "flex"
                : "hidden lg:flex"
            }`}
          >
            {/* Live Multilingual Transcript Card with Turn Bubbles & Text Fallback */}
            <section
              className={`rounded-2xl border border-slate-800 border-t-white/10 bg-slate-900/75 p-4 flex-col gap-3 shadow-lg ${
                mobileTab === "buses" ? "hidden lg:flex" : "flex"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-200">
                  <Languages className="h-4 w-4 text-cyan-400" />
                  <span>
                    {!isConnected && turns.length > 0
                      ? ui.prevTranscriptTitle
                      : ui.transcriptTitle}
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold uppercase border ${
                      !isConnected && turns.length > 0
                        ? "bg-slate-800 text-slate-300 border-slate-700"
                        : isCodeSwitching
                          ? "bg-violet-500/15 text-violet-200 border-violet-400/40"
                          : "bg-cyan-500/10 text-cyan-300 border-cyan-500/30"
                    }`}
                  >
                    {!isConnected && turns.length > 0
                      ? "SESSION ENDED"
                      : isCodeSwitching
                        ? `CODE-SWITCH: ${langShortLabel(userLang)} → ${langShortLabel(
                            assistantLang
                          )}`
                        : `AUTO-DETECT: ${langShortLabel(activeLang)}`}
                  </span>
                  {!isConnected && turns.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setTranscriptCollapsed((c) => !c)}
                      className="p-1 rounded hover:bg-slate-800 text-slate-400 cursor-pointer"
                      aria-label="Toggle transcript"
                    >
                      {transcriptCollapsed ? (
                        <ChevronDown className="h-3.5 w-3.5" />
                      ) : (
                        <ChevronUp className="h-3.5 w-3.5" />
                      )}
                    </button>
                  )}
                </div>
              </div>

              {!transcriptCollapsed && (
                <>
                  <div className="max-h-44 overflow-y-auto space-y-2 pr-1 text-xs">
                    {turns.length === 0 ? (
                      <p className="text-slate-500 italic py-3 text-center">
                        {ui.waitingInput}
                      </p>
                    ) : (
                      turns.map((turn) => (
                        <div
                          key={turn.id}
                          className={`rounded-xl px-3 py-2 border ${
                            turn.role === "user"
                              ? "bg-emerald-950/35 border-emerald-500/20 text-slate-100"
                              : "bg-cyan-950/30 border-cyan-500/20 text-cyan-50"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 mb-0.5">
                            <span
                              className={`text-[10px] font-bold uppercase tracking-wider ${
                                turn.role === "user"
                                  ? "text-emerald-400"
                                  : "text-cyan-400"
                              }`}
                            >
                              {turn.role === "user"
                                ? ui.commuterLabel
                                : ui.assistantLabel}
                            </span>
                            <span className="text-[10px] text-slate-500 font-mono">
                              {turn.time}
                            </span>
                          </div>
                          <p className="leading-relaxed">{turn.text}</p>
                        </div>
                      ))
                    )}
                    <div ref={transcriptEndRef} />
                  </div>

                  {/* Text Input Fallback for Noisy Trains / Libraries */}
                  <form
                    onSubmit={handleTextFormSubmit}
                    className="flex items-center gap-2 pt-1 border-t border-slate-800/80"
                  >
                    <input
                      type="text"
                      value={textQuery}
                      onChange={(e) => setTextQuery(e.target.value)}
                      placeholder={ui.typePlaceholder}
                      className="flex-1 rounded-lg bg-slate-950 border border-slate-700/80 px-3 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
                    />
                    <button
                      type="submit"
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-200 border border-cyan-500/40 cursor-pointer"
                    >
                      <Send className="h-3.5 w-3.5" />
                      {ui.sendBtn}
                    </button>
                  </form>
                </>
              )}
            </section>

            {/* Recommended Reroute Card */}
            <section
              className={`rounded-2xl border border-slate-800 border-t-white/10 bg-slate-900/70 p-4 flex-col gap-3 shadow-lg ${
                mobileTab === "buses" ? "hidden lg:flex" : "flex"
              }`}
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="h-7 w-7 rounded-lg bg-cyan-500/15 border border-cyan-500/30 flex items-center justify-center text-cyan-400">
                    <Navigation className="h-3.5 w-3.5" />
                  </div>
                  <div>
                    <h2 className="text-sm font-semibold text-white">
                      {ui.rerouteTitle}
                    </h2>
                    <p className="text-[11px] text-slate-400">
                      {ui.rerouteSubtitle}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  {activeItinerary && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          const legSummary = activeItinerary.legs
                            .map((l) =>
                              l.mode === "WALK"
                                ? `${ui.walkLabel} ${l.duration_mins} min ${ui.toLabel} ${l.to_name}`
                                : `${ui.boardLabel} ${l.mode} ${l.route} ${ui.atLabel} ${l.from_name}, ${ui.alightAtLabel} ${l.to_name}`
                            )
                            .join(". ");
                          speakOnDemand(
                            `${routeResult?.origin ?? ""} → ${routeResult?.destination ?? ""}, ${activeItinerary.duration_mins} min, ${activeItinerary.transfers} ${ui.transfers}. ${legSummary}`,
                            activeLang,
                            seniorMode
                          );
                        }}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-500/15 hover:bg-amber-500/25 text-amber-200 border border-amber-400/40 cursor-pointer"
                        title={ui.readRoute}
                      >
                        <Volume2 className="h-3 w-3" />
                        <span>{ui.readRoute}</span>
                      </button>
                      <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-cyan-500/15 text-cyan-300 border border-cyan-500/30 tabular-nums">
                        {activeItinerary.duration_mins}m
                      </span>
                    </>
                  )}
                </div>
              </div>

              {weather && rainyAlert && (
                <div className="rounded-xl border border-[#38BDF8]/40 bg-[#0284C7]/15 px-3 py-2 flex items-center gap-2 text-xs text-sky-100">
                  <CloudRain className="h-4 w-4 text-[#38BDF8] shrink-0" />
                  <span>
                    <strong className="text-[#38BDF8]">{weather.forecast}</strong>{" "}
                    at <strong>{weather.planning_area}</strong> — sheltered bus
                    routes prioritized
                  </span>
                </div>
              )}

              {orbMode === "thinking" && !routeResult ? (
                <div className="space-y-2.5 animate-pulse py-2">
                  <div className="h-12 rounded-xl bg-slate-800/70" />
                  <div className="h-14 rounded-xl bg-slate-800/50" />
                  <div className="h-14 rounded-xl bg-slate-800/40" />
                </div>
              ) : !routeResult ? (
                <div className="flex flex-col gap-3 py-3 px-3 border border-dashed border-slate-800 rounded-xl bg-slate-950/40">
                  <div className="grid grid-cols-3 gap-2 rounded-lg bg-slate-900/70 border border-slate-800/80 p-2 text-center opacity-80">
                    <div>
                      <div className="text-[10px] text-slate-500">
                        {ui.estTime}
                      </div>
                      <div className="text-xs font-semibold text-slate-300">
                        ~22 min
                      </div>
                    </div>
                    <div className="border-x border-slate-800">
                      <div className="text-[10px] text-slate-500">
                        {ui.transfers}
                      </div>
                      <div className="text-xs font-semibold text-slate-300">
                        1
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-500">
                        {ui.estFare}
                      </div>
                      <div className="text-xs font-semibold text-slate-300">
                        ~$1.85
                      </div>
                    </div>
                  </div>
                  <p className="text-[11px] text-slate-400 text-center">
                    {ui.tapScenario}
                  </p>
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    {ui.rerouteChips.map((chip) => (
                      <button
                        key={chip}
                        type="button"
                        onClick={() => dispatchTextPrompt(chip)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium bg-slate-900 hover:bg-cyan-500/15 text-slate-200 hover:text-cyan-200 border border-slate-700 hover:border-cyan-400/50 cursor-pointer"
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
              ) : activeItinerary ? (
                <div className="space-y-3">
                  {/* Alternative Route Option Pills (shown naturally when OneMap returns >=2 itineraries) */}
                  {routeResult.itineraries &&
                    routeResult.itineraries.length > 1 && (
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {routeResult.itineraries.map((itin, idx) => {
                          const isSelected = selectedItineraryIdx === idx;
                          return (
                            <button
                              key={idx}
                              type="button"
                              onClick={() => setSelectedItineraryIdx(idx)}
                              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer tabular-nums ${
                                isSelected
                                  ? "bg-cyan-500/20 text-cyan-200 border-cyan-400/60"
                                  : "bg-slate-950/70 hover:bg-slate-800 text-slate-400 hover:text-slate-200 border-slate-800"
                              }`}
                            >
                              <span>
                                {ui.optionLabel} {idx + 1}
                                {idx === 0 ? ` (${ui.fastestLabel})` : ""}
                              </span>
                              <span className="font-mono text-[10px] opacity-80">
                                {itin.duration_mins}m
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    )}

                  <div className="grid grid-cols-3 gap-2 rounded-xl bg-slate-950/80 border border-slate-800 p-2.5 text-center">
                    <div>
                      <div className="text-[10px] uppercase tracking-wider text-slate-400">
                        {ui.duration}
                      </div>
                      <div className="text-sm font-bold text-white tabular-nums">
                        {activeItinerary.duration_mins}m
                      </div>
                    </div>
                    <div className="border-x border-slate-800">
                      <div className="text-[10px] uppercase tracking-wider text-slate-400">
                        {ui.walk}
                      </div>
                      <div className="text-sm font-bold text-slate-200 tabular-nums">
                        {activeItinerary.walk_distance_m} m
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] uppercase tracking-wider text-slate-400">
                        {ui.transfers}
                      </div>
                      <div className="text-sm font-bold text-cyan-300 tabular-nums">
                        {activeItinerary.transfers}
                      </div>
                    </div>
                  </div>

                  {/* Expandable Step-by-Step Guidance Drawer (Auto-open in Senior Mode) */}
                  <div className="rounded-xl border border-slate-800 bg-slate-950/70 overflow-hidden">
                    <button
                      type="button"
                      onClick={() => setStepGuidanceOpen((o) => !o)}
                      className="w-full px-3 py-2 flex items-center justify-between text-xs font-semibold text-amber-200 hover:bg-slate-900/80 cursor-pointer"
                    >
                      <span className="inline-flex items-center gap-1.5">
                        <Accessibility className="h-3.5 w-3.5 text-amber-400" />
                        {ui.stepByStepBtn}
                      </span>
                      {stepGuidanceOpen ? (
                        <ChevronUp className="h-3.5 w-3.5" />
                      ) : (
                        <ChevronDown className="h-3.5 w-3.5" />
                      )}
                    </button>

                    {stepGuidanceOpen && (
                      <div className="px-3 pb-3 pt-1 space-y-2 border-t border-slate-800/80">
                        {activeItinerary.legs.map((leg, i) => (
                          <div
                            key={i}
                            className="rounded-lg bg-slate-900/90 border border-slate-700/80 px-3 py-2 text-xs text-white"
                          >
                            <div className="font-bold text-amber-300">
                              {ui.stepLabel} {i + 1}:{" "}
                              {leg.mode === "WALK"
                                ? `${ui.walkLabel} (${leg.duration_mins}m) ${ui.toLabel} ${leg.to_name}`
                                : `${ui.boardLabel} ${leg.mode} ${leg.route} ${ui.atLabel} ${leg.from_name} → ${ui.alightAtLabel} ${leg.to_name}`}
                            </div>
                            <div className="mt-0.5 text-[11px] text-emerald-300">
                              ♿ {ui.liftHint}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <ol className="space-y-0 pl-2 max-h-64 overflow-y-auto pr-1">
                    {activeItinerary.legs.map((leg, idx) => {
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
                            isWalk ? undefined : { borderLeftColor: railColor }
                          }
                          className={`relative pl-5 pb-3 last:pb-1 border-l-[3px] ${
                            isWalk ? "border-dashed border-[#64748B]" : ""
                          }`}
                        >
                          <span
                            style={{
                              backgroundColor: railColor,
                              boxShadow: "0 0 0 3px #0f172a",
                            }}
                            className="absolute -left-[7px] top-1 h-2.5 w-2.5 rounded-full"
                          />

                          <div className="rounded-xl bg-slate-950/60 border border-slate-800/80 px-3 py-2">
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-1.5">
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
                                {leg.duration_mins}m
                              </span>
                            </div>

                            <p className="mt-0.5 text-[11px] text-slate-400 truncate">
                              {leg.from_name} → {leg.to_name}
                            </p>

                            {leg.stop_code && (
                              <div className="mt-1.5 flex items-center gap-2 flex-wrap">
                                <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-slate-800 text-slate-200 border border-slate-700">
                                  {ui.stopLabel} {leg.stop_code}
                                </span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleStopCodeEtaLookup(leg.stop_code!)
                                  }
                                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/40 cursor-pointer"
                                >
                                  <Radio className="h-2.5 w-2.5 animate-pulse" />
                                  {ui.checkBusEtas}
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
                <div className="text-xs text-slate-400 py-4 text-center">
                  {ui.noItineraries}
                </div>
              )}
            </section>

            {/* High-Contrast LTA Bus Arrival Board */}
            <section
              ref={busCardRef}
              className={`rounded-2xl border border-t-white/10 bg-[#0F172A] p-4 flex-col gap-3 transition-all duration-300 shadow-lg ${
                mobileTab === "route" ? "hidden lg:flex" : "flex"
              } ${
                busCardHighlight
                  ? "border-emerald-400 ring-2 ring-emerald-400/30"
                  : "border-slate-800"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div className="h-7 w-7 rounded-lg bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
                    <Bus className="h-3.5 w-3.5" />
                  </div>
                  <div>
                    <h2 className="text-sm font-semibold text-white">
                      {ui.busBoardTitle}
                    </h2>
                    <p className="text-[11px] text-slate-400">
                      {ui.busBoardSubtitle}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  {busArrivals && busArrivals.services.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        const summary = busArrivals.services
                          .slice(0, 4)
                          .map((svc) => {
                            const next = svc.arrivals[0]?.eta_minutes;
                            const load = svc.arrivals[0]?.load_label ?? "";
                            const etaStr =
                              next === null || next === undefined
                                ? "no estimate"
                                : next <= 0
                                  ? "arriving now"
                                  : `${next} minutes`;
                            return `Bus ${svc.service_no} in ${etaStr}, ${load}`;
                          })
                          .join(". ");
                        speakOnDemand(
                          `Bus stop ${busArrivals.bus_stop_code}. ${summary}`,
                          activeLang,
                          seniorMode
                        );
                      }}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-500/15 hover:bg-amber-500/25 text-amber-200 border border-amber-400/40 cursor-pointer"
                      title="Read bus arrivals aloud"
                    >
                      <Volume2 className="h-3 w-3" />
                      <span>{ui.readBuses}</span>
                    </button>
                  )}
                  {busArrivals?.bus_stop_code && (
                    <span className="px-2 py-0.5 rounded text-xs font-mono font-semibold bg-slate-950 text-emerald-300 border border-slate-700">
                      Stop {busArrivals.bus_stop_code}
                      {busArrivals.resolved_from
                        ? ` (${busArrivals.resolved_from})`
                        : ""}
                    </span>
                  )}
                </div>
              </div>

              {/* Manual Bus Stop Code or Official Name Input */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  fetchBusStopDirect(busStopInput);
                }}
                className="flex items-center gap-2"
              >
                <input
                  type="text"
                  value={busStopInput}
                  onChange={(e) => setBusStopInput(e.target.value)}
                  placeholder={ui.enterStopPlaceholder}
                  className="flex-1 rounded-lg bg-slate-950 border border-slate-700 px-3 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-emerald-400"
                />
                <button
                  type="submit"
                  disabled={busStopLoading || !busStopInput.trim()}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-500/20 hover:bg-emerald-500/30 disabled:opacity-50 text-emerald-200 border border-emerald-500/40 cursor-pointer"
                >
                  {busStopLoading ? "..." : ui.checkBtn}
                </button>
              </form>

              {/* Pinned Quick Bus Stops */}
              <div className="flex flex-wrap items-center gap-1.5">
                {PINNED_BUS_STOPS.map((stop) => (
                  <button
                    key={stop.code}
                    type="button"
                    onClick={() => fetchBusStopDirect(stop.code)}
                    className="px-2 py-1 rounded-lg text-[11px] font-medium bg-slate-900 hover:bg-emerald-500/15 text-slate-300 hover:text-emerald-200 border border-slate-800 hover:border-emerald-500/40 cursor-pointer"
                  >
                    {stop.label}
                  </button>
                ))}
              </div>

              {busStopLoading || (orbMode === "thinking" && !busArrivals) ? (
                <div className="space-y-2 animate-pulse py-2">
                  <div className="h-14 rounded-xl bg-slate-800/70" />
                  <div className="h-14 rounded-xl bg-slate-800/50" />
                </div>
              ) : !busArrivals ? (
                <div className="flex flex-col gap-2.5 py-3 px-3 border border-dashed border-slate-700 rounded-xl bg-slate-950/60">
                  <div className="flex items-center justify-between">
                    <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase bg-amber-500/20 text-amber-300 border border-amber-400/40">
                      {ui.samplePreview}
                    </span>
                    <span className="text-[11px] text-slate-300">
                      {ui.stopLabel} 09048 (Orchard Stn)
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 relative overflow-hidden">
                      <div className="text-[11px] font-semibold text-slate-200">
                        Bus 14 · {ui.nextBus}
                      </div>
                      <div className="flex items-baseline justify-between mt-0.5">
                        <span className="text-base font-bold text-white tabular-nums">
                          3m
                        </span>
                        <span className="text-[10px] font-semibold text-emerald-400">
                          {ui.seatsAvail}
                        </span>
                      </div>
                      <div className="absolute bottom-0 left-0 right-0 h-1 bg-[#10B981]" />
                    </div>
                    <div className="rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 relative overflow-hidden">
                      <div className="text-[11px] font-semibold text-slate-200">
                        Bus 190 · {ui.secondBus}
                      </div>
                      <div className="flex items-baseline justify-between mt-0.5">
                        <span className="text-base font-bold text-white tabular-nums">
                          11m
                        </span>
                        <span className="text-[10px] font-semibold text-amber-400">
                          {ui.standing}
                        </span>
                      </div>
                      <div className="absolute bottom-0 left-0 right-0 h-1 bg-[#F59E0B]" />
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                    {ui.busChips.map((chip) => (
                      <button
                        key={chip}
                        type="button"
                        onClick={() => dispatchTextPrompt(chip)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium bg-slate-900 hover:bg-emerald-500/15 text-slate-200 hover:text-emerald-200 border border-slate-700 hover:border-emerald-400/50 cursor-pointer"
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
                <div className="text-xs text-slate-400 py-6 text-center">
                  No active bus services reported at stop{" "}
                  {busArrivals.bus_stop_code}.
                </div>
              ) : (
                <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                  {busArrivals.services.map((svc) => (
                    <div
                      key={svc.service_no}
                      className="grid grid-cols-12 items-stretch gap-2 rounded-xl bg-slate-950/85 border border-slate-800/90 p-2"
                    >
                      <div className="col-span-3 flex flex-col items-center justify-center rounded-lg bg-slate-900 border border-slate-800 px-1.5 py-1.5">
                        <span className="text-sm font-extrabold text-white tabular-nums">
                          {svc.service_no}
                        </span>
                        <span className="text-[10px] text-slate-400">
                          {svc.operator || "BUS"}
                        </span>
                      </div>

                      <div className="col-span-9 grid grid-cols-2 gap-2">
                        {[0, 1].map((slotIdx) => {
                          const slot = svc.arrivals[slotIdx];
                          if (!slot) {
                            return (
                              <div
                                key={slotIdx}
                                className="rounded-lg bg-slate-900/40 border border-slate-800/60 flex items-center justify-center text-[11px] text-slate-600"
                              >
                                {ui.noEst}
                              </div>
                            );
                          }

                          const eta = formatBusEta(slot.eta_minutes);
                          const loadMeta = getLoadMeta(slot.load_code);
                          const localizedLoad =
                            slot.load_code === "SEA"
                              ? ui.seatsAvail
                              : slot.load_code === "SDA"
                                ? ui.standing
                                : slot.load_code === "LSD"
                                  ? ui.limited
                                  : ui.naLoad;

                          return (
                            <div
                              key={slotIdx}
                              className="relative overflow-hidden rounded-lg bg-slate-900/90 border border-slate-800 px-2.5 pt-1.5 pb-2.5 flex flex-col justify-between"
                            >
                              <div className="flex items-center justify-between gap-1">
                                <span className="text-[10px] uppercase tracking-wider text-slate-400">
                                  {slotIdx === 0 ? ui.nextBus : ui.secondBus}
                                </span>
                                {slot.type && (
                                  <span className="px-1.5 py-0.5 rounded text-[9px] font-mono font-semibold bg-[#334155] text-[#CBD5E1]">
                                    {slot.type}
                                  </span>
                                )}
                              </div>

                              <div className="mt-1 flex items-baseline justify-between gap-1">
                                <span
                                  className={`text-lg font-extrabold tabular-nums leading-none ${
                                    eta.isArriving
                                      ? "text-[#10B981]"
                                      : "text-[#F8FAFC]"
                                  }`}
                                >
                                  {eta.isArriving ? ui.arrivingNow : eta.text}
                                </span>
                                <span
                                  className={`text-[10px] font-medium ${loadMeta.textColor}`}
                                >
                                  {localizedLoad}
                                </span>
                              </div>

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
            </section>
          </div>
        </div>

        {lastToolName && (
          <div className="text-[11px] text-slate-500 text-right">
            Last live tool: <code className="text-slate-400">{lastToolName}</code>
          </div>
        )}
      </main>

      {/* Mobile Sticky Bottom Voice Dock */}
      <div className="lg:hidden fixed bottom-3 inset-x-3 z-40 rounded-2xl border border-slate-700/80 bg-slate-900/95 backdrop-blur-md px-3.5 py-2.5 shadow-2xl flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => void toggleMic()}
          disabled={isConnecting}
          className={`h-11 w-11 rounded-full flex items-center justify-center shrink-0 border cursor-pointer ${
            orbMode === "listening"
              ? "bg-emerald-950 border-[#10B981] text-[#10B981]"
              : orbMode === "speaking"
                ? "bg-cyan-950 border-[#06B6D4] text-cyan-200"
                : orbMode === "thinking"
                  ? "bg-slate-900 border-amber-400 text-amber-300"
                  : "bg-slate-950 border-slate-700 text-emerald-400"
          }`}
          aria-label={isConnected ? "Toggle microphone" : "Connect voice"}
        >
          {orbMode === "offline" ? (
            <Radio className="h-5 w-5" />
          ) : orbMode === "muted" ? (
            <MicOff className="h-5 w-5" />
          ) : (
            <Mic className="h-5 w-5" />
          )}
        </button>

        <div className="flex-1 min-w-0">
          <div className="text-xs font-bold text-white truncate">
            {isConnecting
              ? ui.connecting
              : orbMode === "offline"
                ? ui.tapOrbToStart
                : orbMode === "thinking"
                  ? ui.checkingApis
                  : orbMode === "speaking"
                    ? ui.speakingHint
                    : orbMode === "listening"
                      ? ui.listening
                      : ui.micMuted}
          </div>
          <div className="text-[10px] text-slate-400">
            {LANGUAGE_PILLS.find((p) => p.id === activeLang)?.label}
          </div>
        </div>

        {isConnected && (
          <button
            type="button"
            onClick={disconnect}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-rose-500/15 text-rose-300 border border-rose-500/40 cursor-pointer"
          >
            <PhoneOff className="h-3.5 w-3.5" />
            {ui.endCall}
          </button>
        )}
      </div>
    </div>
  );
}

export default App;
