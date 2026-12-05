import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  Bus,
  CloudRain,
  Footprints,
  Mic,
  MicOff,
  Navigation,
  PhoneOff,
  Radio,
  RotateCcw,
  SlidersHorizontal,
  TrainFront,
  X,
} from "lucide-react";
import { useLiveAudio } from "./hooks/useLiveAudio";
import type {
  AlternativeRouteResult,
  BusArrivalsResult,
  BusLoadCode,
  ServerEvent,
  TrainDisruptionState,
  WeatherForecastResult,
} from "./types/events";

const MRT_LINES = ["NSL", "EWL", "NEL", "CCL", "DTL", "TEL"] as const;

function loadPillClasses(loadCode: BusLoadCode): string {
  switch (loadCode) {
    case "SEA":
      return "bg-emerald-500/15 text-emerald-300 border-emerald-500/30";
    case "SDA":
      return "bg-amber-500/15 text-amber-300 border-amber-500/30";
    case "LSD":
      return "bg-rose-500/15 text-rose-300 border-rose-500/30";
    default:
      return "bg-slate-700/40 text-slate-300 border-slate-600/40";
  }
}

function formatEta(minutes: number | null): string {
  if (minutes === null) return "—";
  if (minutes <= 0) return "Arr";
  return `${minutes} min`;
}

export function App() {
  const [disruptionState, setDisruptionState] =
    useState<TrainDisruptionState | null>(null);
  const [routeResult, setRouteResult] =
    useState<AlternativeRouteResult | null>(null);
  const [busArrivals, setBusArrivals] = useState<BusArrivalsResult | null>(null);
  const [weather, setWeather] = useState<WeatherForecastResult | null>(null);
  const [lastToolName, setLastToolName] = useState<string | null>(null);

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

  const handleServerEvent = useCallback((event: ServerEvent) => {
    if (event.type !== "ui_update") return;
    setLastToolName(event.tool);

    switch (event.tool) {
      case "check_train_disruptions":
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
    }
  }, []);

  const {
    isConnected,
    isConnecting,
    isMicOn,
    isSpeaking,
    isUserSpeaking,
    volumeLevel,
    error,
    disconnect,
    toggleMic,
    sendControl,
  } = useLiveAudio({ onServerEvent: handleServerEvent });

  // Fetch initial health/disruption state on mount
  useEffect(() => {
    fetch("/api/health")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.train_service) {
          setDisruptionState(data.train_service as TrainDisruptionState);
        }
      })
      .catch(() => {
        // Backend may not be running yet during static preview
      });
  }, []);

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
  const ringScale = isUserSpeaking
    ? 1 + Math.min(0.45, volumeLevel * 0.45)
    : isSpeaking
      ? 1.15
      : 1;

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      {/* Top Status Bar */}
      <header className="border-b border-slate-800/80 bg-slate-900/70 backdrop-blur-md sticky top-0 z-30">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="h-9 w-9 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
              <TrainFront className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-sm sm:text-base font-semibold tracking-tight text-white">
                SG Commute Concierge
              </h1>
              <p className="text-xs text-slate-400 hidden sm:block">
                Real-Time Voice &amp; Singapore Transit Control
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 sm:gap-3">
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
              {isConnected
                ? "Live Connected"
                : isConnecting
                  ? "Connecting..."
                  : "Offline"}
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
                  {MRT_LINES.map((line) => (
                    <option key={line} value={line}>
                      {line}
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
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-8 flex flex-col gap-8">
        {/* Error Banner */}
        {error && (
          <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-200 flex items-center gap-3">
            <AlertTriangle className="h-4 w-4 text-rose-400 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Disruption Alert Banner */}
        {isDisrupted && disruptionState && disruptionState.disruptions.length > 0 && (
          <section className="rounded-2xl border border-rose-500/40 bg-gradient-to-r from-rose-950/70 via-rose-900/30 to-slate-900 p-5 shadow-lg shadow-rose-950/20">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
              <div className="space-y-2">
                <div className="flex items-center gap-2.5">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-xs font-bold bg-rose-500 text-white">
                    <AlertTriangle className="h-3.5 w-3.5" />
                    SERVICE ALERT
                  </span>
                  {disruptionState.disruptions.map((d, idx) => (
                    <span
                      key={`${d.line_code}-${idx}`}
                      className="px-2.5 py-0.5 rounded-md text-xs font-semibold bg-rose-500/20 text-rose-200 border border-rose-500/30"
                    >
                      {d.line_code}
                    </span>
                  ))}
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

        {/* Center Voice Orb */}
        <section className="flex flex-col items-center justify-center py-6 sm:py-10">
          <div className="relative flex items-center justify-center">
            {/* Animated outer visualizer ring */}
            {(isMicOn || isSpeaking) && (
              <div
                style={{ transform: `scale(${ringScale})` }}
                className={`absolute h-44 w-44 rounded-full transition-transform duration-100 ${
                  isSpeaking
                    ? "bg-cyan-500/20 border border-cyan-400/40"
                    : isUserSpeaking
                      ? "bg-emerald-500/25 border border-emerald-400/50"
                      : "bg-slate-700/20 border border-slate-600/30"
                }`}
              />
            )}

            {isSpeaking && (
              <div className="absolute h-44 w-44 rounded-full border border-cyan-400/40 animate-pulse-ring" />
            )}

            {/* Main Push-to-Connect / Mute Mic Orb */}
            <button
              type="button"
              onClick={() => void toggleMic()}
              disabled={isConnecting}
              className={`relative z-10 h-32 w-32 rounded-full flex flex-col items-center justify-center gap-2 shadow-2xl transition-all duration-200 cursor-pointer border ${
                !isConnected
                  ? "bg-slate-900 hover:bg-slate-800 border-slate-700 text-slate-200 hover:border-emerald-500/50"
                  : isMicOn
                    ? isSpeaking
                      ? "bg-cyan-950/90 border-cyan-400/70 text-cyan-200 shadow-cyan-500/20"
                      : "bg-emerald-950/90 border-emerald-400/70 text-emerald-200 shadow-emerald-500/20"
                    : "bg-amber-950/80 border-amber-500/60 text-amber-200"
              }`}
            >
              {!isConnected ? (
                <Radio className="h-9 w-9 text-emerald-400" />
              ) : isMicOn ? (
                <Mic className="h-9 w-9" />
              ) : (
                <MicOff className="h-9 w-9" />
              )}
              <span className="text-xs font-semibold tracking-wide uppercase">
                {isConnecting
                  ? "Connecting"
                  : !isConnected
                    ? "Connect"
                    : isMicOn
                      ? isSpeaking
                        ? "Speaking"
                        : "Listening"
                      : "Muted"}
              </span>
            </button>
          </div>

          <div className="mt-6 flex items-center gap-3">
            <p className="text-xs sm:text-sm text-slate-400 text-center">
              {!isConnected
                ? "Click the orb to start a bidirectional Gemini Live voice session."
                : isSpeaking
                  ? "Gemini is responding — speak anytime to interrupt."
                  : isMicOn
                    ? "Microphone active (16kHz PCM16). Ask about MRT status, routes, or bus ETAs."
                    : "Microphone muted. Click orb to resume."}
            </p>
            {isConnected && (
              <button
                type="button"
                onClick={disconnect}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-800 hover:bg-rose-600/20 hover:text-rose-300 hover:border-rose-500/40 text-slate-300 border border-slate-700 transition-colors cursor-pointer"
              >
                <PhoneOff className="h-3.5 w-3.5" />
                Disconnect
              </button>
            )}
          </div>

          {/* Subtle Weather & Last Tool Pill */}
          {(weather || lastToolName) && (
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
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

        {/* Live Action Cards */}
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
                <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-cyan-500/15 text-cyan-300 border border-cyan-500/30">
                  {routeResult.recommended.duration_mins} min
                </span>
              )}
            </div>

            {!routeResult ? (
              <div className="flex-1 flex items-center justify-center py-10 text-xs text-slate-500 border border-dashed border-slate-800 rounded-xl">
                Ask for an alternative route to populate step-by-step legs here.
              </div>
            ) : routeResult.error ? (
              <div className="text-xs text-rose-300 bg-rose-500/10 border border-rose-500/30 rounded-xl p-3">
                {routeResult.error}
              </div>
            ) : routeResult.recommended ? (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-300 bg-slate-950/70 rounded-xl px-3.5 py-2.5 border border-slate-800">
                  <span className="truncate">
                    <strong className="text-white">{routeResult.origin}</strong>{" "}
                    →{" "}
                    <strong className="text-white">
                      {routeResult.destination}
                    </strong>
                  </span>
                  <span className="text-slate-400 shrink-0">
                    Walk {routeResult.recommended.walk_distance_m}m ·{" "}
                    {routeResult.recommended.transfers} transfer(s)
                  </span>
                </div>

                <ol className="space-y-2">
                  {routeResult.recommended.legs.map((leg, idx) => (
                    <li
                      key={idx}
                      className="flex items-start gap-3 rounded-xl bg-slate-950/50 border border-slate-800/80 px-3.5 py-2.5"
                    >
                      <div className="mt-0.5 text-slate-300">
                        {leg.mode === "WALK" ? (
                          <Footprints className="h-4 w-4 text-slate-400" />
                        ) : leg.mode === "BUS" ? (
                          <Bus className="h-4 w-4 text-emerald-400" />
                        ) : (
                          <TrainFront className="h-4 w-4 text-cyan-400" />
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-white">
                            {leg.mode}
                            {leg.route ? ` ${leg.route}` : ""}
                          </span>
                          <span className="text-xs text-slate-400">
                            {leg.duration_mins} min
                          </span>
                        </div>
                        <p className="text-xs text-slate-400 truncate">
                          {leg.from_name} → {leg.to_name}
                        </p>
                        {leg.stop_code && (
                          <span className="inline-block mt-1 px-2 py-0.5 rounded text-[11px] font-mono bg-slate-800 text-slate-200 border border-slate-700">
                            Stop {leg.stop_code}
                          </span>
                        )}
                      </div>
                    </li>
                  ))}
                </ol>
              </div>
            ) : (
              <div className="text-xs text-slate-400 py-6 text-center">
                No itineraries found.
              </div>
            )}
          </div>

          {/* Live Bus Arrival Board */}
          <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5 flex flex-col gap-4">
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
                <span className="px-2.5 py-1 rounded-md text-xs font-mono font-semibold bg-slate-800 text-emerald-300 border border-slate-700">
                  Stop {busArrivals.bus_stop_code}
                </span>
              )}
            </div>

            {!busArrivals ? (
              <div className="flex-1 flex items-center justify-center py-10 text-xs text-slate-500 border border-dashed border-slate-800 rounded-xl">
                Ask for bus arrival timings at a 5-digit stop code to populate
                this board.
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
              <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
                {busArrivals.services.map((svc) => (
                  <div
                    key={svc.service_no}
                    className="flex items-center justify-between gap-3 rounded-xl bg-slate-950/60 border border-slate-800/80 px-3.5 py-2.5"
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="min-w-12 text-center px-2.5 py-1 rounded-lg text-xs font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                        {svc.service_no}
                      </span>
                      <span className="text-[11px] text-slate-500">
                        {svc.operator}
                      </span>
                    </div>

                    <div className="flex items-center gap-2 flex-wrap justify-end">
                      {svc.arrivals.slice(0, 2).map((slot, idx) => (
                        <div
                          key={idx}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border ${loadPillClasses(
                            slot.load_code
                          )}`}
                          title={slot.load_label}
                        >
                          <span className="font-semibold">
                            {formatEta(slot.eta_minutes)}
                          </span>
                          <span className="text-[10px] opacity-80">
                            {slot.load_code || "—"}
                          </span>
                        </div>
                      ))}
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
