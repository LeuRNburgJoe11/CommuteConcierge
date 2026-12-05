import { useState } from "react";
import { AlertTriangle, Clock, MapPin, Navigation, RotateCcw } from "lucide-react";
import type {
  LocalizedDelayReport,
  TrainDisruption,
} from "../types/events";

interface StationNode {
  name: string;
  x: number;
  y: number;
  lines: string[];
  labelPos?: "top" | "bottom" | "left" | "right";
}

interface LinePath {
  code: string;
  color: string;
  points: string[];
}

const STATIONS: readonly StationNode[] = [
  { name: "Choa Chu Kang", x: 115, y: 115, lines: ["NSL"], labelPos: "left" },
  { name: "Woodlands", x: 255, y: 55, lines: ["NSL", "TEL"], labelPos: "top" },
  { name: "Bright Hill", x: 385, y: 105, lines: ["TEL"], labelPos: "top" },
  { name: "Bishan", x: 435, y: 155, lines: ["NSL", "CCL"], labelPos: "right" },
  { name: "Punggol", x: 660, y: 55, lines: ["NEL"], labelPos: "right" },
  { name: "Sengkang", x: 605, y: 95, lines: ["NEL"], labelPos: "right" },
  { name: "Serangoon", x: 540, y: 145, lines: ["NEL", "CCL"], labelPos: "right" },

  { name: "Jurong East", x: 95, y: 215, lines: ["NSL", "EWL"], labelPos: "left" },
  { name: "Buona Vista", x: 205, y: 245, lines: ["EWL", "CCL"], labelPos: "bottom" },
  { name: "Botanic Gardens", x: 270, y: 185, lines: ["CCL", "DTL"], labelPos: "left" },
  { name: "Newton", x: 390, y: 195, lines: ["NSL", "DTL"], labelPos: "left" },
  { name: "Little India", x: 470, y: 205, lines: ["NEL", "DTL"], labelPos: "right" },

  { name: "Orchard", x: 345, y: 240, lines: ["NSL", "TEL"], labelPos: "left" },
  { name: "Somerset", x: 385, y: 255, lines: ["NSL"], labelPos: "top" },
  { name: "Dhoby Ghaut", x: 435, y: 265, lines: ["NSL", "NEL", "CCL"], labelPos: "right" },
  { name: "Bugis", x: 525, y: 250, lines: ["EWL", "DTL"], labelPos: "top" },
  { name: "Paya Lebar", x: 625, y: 225, lines: ["EWL", "CCL"], labelPos: "top" },
  { name: "Tampines", x: 725, y: 195, lines: ["EWL", "DTL"], labelPos: "top" },
  { name: "Changi Airport", x: 810, y: 235, lines: ["EWL"], labelPos: "bottom" },

  { name: "Labrador Park", x: 220, y: 315, lines: ["CCL"], labelPos: "left" },
  { name: "HarbourFront", x: 295, y: 350, lines: ["NEL", "CCL"], labelPos: "bottom" },
  { name: "Outram Park", x: 365, y: 325, lines: ["EWL", "NEL", "TEL"], labelPos: "left" },
  { name: "City Hall", x: 470, y: 295, lines: ["NSL", "EWL"], labelPos: "right" },
  { name: "Raffles Place", x: 465, y: 335, lines: ["NSL", "EWL"], labelPos: "left" },
  { name: "Marina Bay", x: 515, y: 365, lines: ["NSL", "CCL", "DTL", "TEL"], labelPos: "bottom" },
];

const STATION_MAP = new Map(STATIONS.map((s) => [s.name, s]));

const LINE_PATHS: readonly LinePath[] = [
  {
    code: "NSL",
    color: "#D42E12",
    points: [
      "Jurong East",
      "Choa Chu Kang",
      "Woodlands",
      "Bishan",
      "Newton",
      "Orchard",
      "Somerset",
      "Dhoby Ghaut",
      "City Hall",
      "Raffles Place",
      "Marina Bay",
    ],
  },
  {
    code: "EWL",
    color: "#009645",
    points: [
      "Jurong East",
      "Buona Vista",
      "Outram Park",
      "Raffles Place",
      "City Hall",
      "Bugis",
      "Paya Lebar",
      "Tampines",
      "Changi Airport",
    ],
  },
  {
    code: "NEL",
    color: "#9900AA",
    points: [
      "HarbourFront",
      "Outram Park",
      "Dhoby Ghaut",
      "Little India",
      "Serangoon",
      "Sengkang",
      "Punggol",
    ],
  },
  {
    code: "CCL",
    color: "#FA9E0D",
    points: [
      "HarbourFront",
      "Labrador Park",
      "Buona Vista",
      "Botanic Gardens",
      "Bishan",
      "Serangoon",
      "Paya Lebar",
      "Marina Bay",
      "Dhoby Ghaut",
    ],
  },
  {
    code: "DTL",
    color: "#005EC4",
    points: [
      "Botanic Gardens",
      "Newton",
      "Little India",
      "Bugis",
      "Marina Bay",
      "Tampines",
    ],
  },
  {
    code: "TEL",
    color: "#9D5B25",
    points: [
      "Woodlands",
      "Bright Hill",
      "Orchard",
      "Outram Park",
      "Marina Bay",
    ],
  },
];

export interface MrtNetworkMapProps {
  disruptions: TrainDisruption[];
  crowdReports: LocalizedDelayReport[];
  onRouteSelect: (origin: string, destination: string) => void;
  onReportDelayClick: (lineCode: string, stationName: string) => void;
}

export function MrtNetworkMap({
  disruptions,
  crowdReports,
  onRouteSelect,
  onReportDelayClick,
}: MrtNetworkMapProps) {
  const [origin, setOrigin] = useState<string | null>(null);
  const [destination, setDestination] = useState<string | null>(null);
  const [inspectedStation, setInspectedStation] = useState<string | null>(null);

  const disruptedLines = new Set(
    disruptions.map((d) => d.line_code.toUpperCase())
  );
  const disruptedStations = new Set(
    disruptions.flatMap((d) =>
      d.affected_stations.map((s) => s.trim().toLowerCase())
    )
  );

  const crowdByStation = new Map<string, LocalizedDelayReport>();
  for (const r of crowdReports) {
    const key = r.station_name.trim().toLowerCase();
    if (!crowdByStation.has(key)) {
      crowdByStation.set(key, r);
    }
  }

  const handleStationClick = (station: StationNode) => {
    setInspectedStation(station.name);

    if (!origin || (origin && destination)) {
      setOrigin(station.name);
      setDestination(null);
      return;
    }

    if (origin === station.name) {
      setOrigin(null);
      return;
    }

    setDestination(station.name);
    onRouteSelect(origin, station.name);
  };

  const resetSelection = () => {
    setOrigin(null);
    setDestination(null);
    setInspectedStation(null);
  };

  const inspectedNode = inspectedStation
    ? STATION_MAP.get(inspectedStation) ?? null
    : null;
  const inspectedCrowd = inspectedStation
    ? crowdByStation.get(inspectedStation.toLowerCase()) ?? null
    : null;

  return (
    <section className="rounded-2xl border border-slate-800 bg-slate-900/65 p-4 sm:p-5 flex flex-col gap-3">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="h-8 w-8 rounded-lg bg-slate-800 border border-slate-700 flex items-center justify-center text-cyan-400">
            <MapPin className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-white">
              Interactive Singapore MRT Network Map
            </h2>
            <p className="text-xs text-slate-400">
              Click any 2 stations to route via Gemini Live · Amber = Localized
              Delay (≤30m) · Red = Service Alert
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {origin && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
              <Navigation className="h-3 w-3" />
              {origin}
              {destination ? ` → ${destination}` : " → (pick destination)"}
            </span>
          )}
          {(origin || inspectedStation) && (
            <button
              type="button"
              onClick={resetSelection}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 cursor-pointer"
            >
              <RotateCcw className="h-3 w-3" />
              Reset
            </button>
          )}
        </div>
      </div>

      {/* Schematic SVG Map */}
      <div className="relative rounded-xl bg-slate-950/90 border border-slate-800/90 overflow-hidden">
        <svg
          viewBox="0 0 860 400"
          className="w-full h-auto min-h-[240px] select-none"
          role="img"
          aria-label="Interactive Singapore MRT Network Map"
        >
          {/* Subtle grid backdrop */}
          <defs>
            <pattern
              id="mrt-grid"
              width="40"
              height="40"
              patternUnits="userSpaceOnUse"
            >
              <path
                d="M 40 0 L 0 0 0 40"
                fill="none"
                stroke="#1e293b"
                strokeWidth="0.6"
                opacity="0.45"
              />
            </pattern>
          </defs>
          <rect width="860" height="400" fill="url(#mrt-grid)" />

          {/* MRT Line Polylines */}
          {LINE_PATHS.map((line) => {
            const coords = line.points
              .map((name) => STATION_MAP.get(name))
              .filter((s): s is StationNode => Boolean(s))
              .map((s) => `${s.x},${s.y}`)
              .join(" ");
            const lineDisrupted = disruptedLines.has(line.code);

            return (
              <g key={line.code}>
                {lineDisrupted && (
                  <polyline
                    points={coords}
                    fill="none"
                    stroke="#EF4444"
                    strokeWidth="9"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    opacity="0.35"
                  />
                )}
                <polyline
                  points={coords}
                  fill="none"
                  stroke={line.color}
                  strokeWidth="4.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  opacity={lineDisrupted ? 0.95 : 0.85}
                />
              </g>
            );
          })}

          {/* Station Nodes */}
          {STATIONS.map((station) => {
            const lower = station.name.toLowerCase();
            const isDisruptedNode = disruptedStations.has(lower);
            const crowdReport = crowdByStation.get(lower);
            const isOrigin = origin === station.name;
            const isDest = destination === station.name;
            const isInterchange = station.lines.length > 1;

            const labelDx =
              station.labelPos === "left"
                ? -11
                : station.labelPos === "right"
                  ? 11
                  : 0;
            const labelDy =
              station.labelPos === "top"
                ? -12
                : station.labelPos === "bottom"
                  ? 18
                  : 4;
            const textAnchor =
              station.labelPos === "left"
                ? "end"
                : station.labelPos === "right"
                  ? "start"
                  : "middle";

            return (
              <g
                key={station.name}
                transform={`translate(${station.x}, ${station.y})`}
                onClick={() => handleStationClick(station)}
                className="cursor-pointer group"
              >
                {/* Disruption or Crowdsourced Delay Halo */}
                {isDisruptedNode && (
                  <circle
                    r="13"
                    fill="#EF4444"
                    opacity="0.3"
                    className="animate-ping"
                  />
                )}
                {!isDisruptedNode && crowdReport && (
                  <circle
                    r="12"
                    fill="#F59E0B"
                    opacity="0.32"
                    className="animate-pulse"
                  />
                )}

                {/* Origin / Destination Selection Ring */}
                {(isOrigin || isDest) && (
                  <circle
                    r="11"
                    fill="none"
                    stroke={isOrigin ? "#10B981" : "#06B6D4"}
                    strokeWidth="2.5"
                  />
                )}

                {/* Station Circle */}
                <circle
                  r={isInterchange ? 6.5 : 5}
                  fill={
                    isDisruptedNode
                      ? "#EF4444"
                      : crowdReport
                        ? "#F59E0B"
                        : "#0F172A"
                  }
                  stroke={
                    isDisruptedNode
                      ? "#FCA5A5"
                      : crowdReport
                        ? "#FDE68A"
                        : "#F8FAFC"
                  }
                  strokeWidth="2.2"
                  className="transition-transform group-hover:scale-125"
                />

                {/* Station Label */}
                <text
                  x={labelDx}
                  y={labelDy}
                  textAnchor={textAnchor}
                  fill={
                    isOrigin
                      ? "#34D399"
                      : isDest
                        ? "#22D3EE"
                        : isDisruptedNode
                          ? "#FCA5A5"
                          : crowdReport
                            ? "#FCD34D"
                            : "#CBD5E1"
                  }
                  fontSize="10.5"
                  fontWeight={isInterchange || isOrigin || isDest ? "700" : "500"}
                  className="pointer-events-none"
                >
                  {station.name}
                  {crowdReport ? ` (+${crowdReport.delay_minutes}m)` : ""}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Selected Station Action / Delay Inspector */}
      {inspectedNode && (
        <div className="rounded-xl bg-slate-950/80 border border-slate-800 px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-semibold text-white">
              {inspectedNode.name}
            </span>
            <span className="text-slate-400">
              ({inspectedNode.lines.join(" · ")})
            </span>
            {inspectedCrowd && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30">
                <Clock className="h-3 w-3" />
                +{inspectedCrowd.delay_minutes}m delay ({inspectedCrowd.remaining_minutes}m left):{" "}
                {inspectedCrowd.note}
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={() =>
              onReportDelayClick(inspectedNode.lines[0], inspectedNode.name)
            }
            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-medium bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/35 transition-colors cursor-pointer w-fit"
          >
            <AlertTriangle className="h-3.5 w-3.5" />
            Report ≤30m Delay at {inspectedNode.name}
          </button>
        </div>
      )}
    </section>
  );
}
