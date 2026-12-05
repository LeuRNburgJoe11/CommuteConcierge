import { useState } from "react";
import {
  AlertTriangle,
  Clock,
  MapPin,
  Navigation,
  RotateCcw,
} from "lucide-react";
import type {
  LocalizedDelayReport,
  TrainDisruption,
} from "../types/events";

interface StationNode {
  name: string;
  x: number;
  y: number;
  lines: string[];
  label?: boolean;
  labelPos?: "top" | "bottom" | "left" | "right";
}

interface LinePath {
  code: string;
  color: string;
  points: string[];
}

/**
 * Coordinates & topology aligned to the 2026 LTA Singapore MRT System Map (SM-26-01-EN).
 */
const STATIONS: readonly StationNode[] = [
  // North / NSL & TEL North
  { name: "Woodlands North", x: 255, y: 45, lines: ["TEL"], label: true, labelPos: "right" },
  { name: "Woodlands", x: 275, y: 80, lines: ["NSL", "TEL"], label: true, labelPos: "top" },
  { name: "Marsiling", x: 225, y: 100, lines: ["NSL"], label: false },
  { name: "Kranji", x: 195, y: 135, lines: ["NSL"], label: false },
  { name: "Yew Tee", x: 195, y: 175, lines: ["NSL"], label: false },
  { name: "Choa Chu Kang", x: 195, y: 215, lines: ["NSL"], label: true, labelPos: "left" },
  { name: "Bukit Gombak", x: 195, y: 260, lines: ["NSL"], label: false },
  { name: "Bukit Batok", x: 195, y: 300, lines: ["NSL"], label: false },

  { name: "Admiralty", x: 330, y: 80, lines: ["NSL"], label: false },
  { name: "Sembawang", x: 385, y: 80, lines: ["NSL"], label: false },
  { name: "Canberra", x: 435, y: 80, lines: ["NSL"], label: false },
  { name: "Yishun", x: 475, y: 108, lines: ["NSL"], label: true, labelPos: "right" },
  { name: "Khatib", x: 485, y: 140, lines: ["NSL"], label: false },
  { name: "Yio Chu Kang", x: 485, y: 172, lines: ["NSL"], label: false },
  { name: "Ang Mo Kio", x: 485, y: 204, lines: ["NSL"], label: true, labelPos: "right" },
  { name: "Bishan", x: 485, y: 238, lines: ["NSL", "CCL"], label: true, labelPos: "right" },
  { name: "Braddell", x: 485, y: 266, lines: ["NSL"], label: false },
  { name: "Toa Payoh", x: 485, y: 292, lines: ["NSL"], label: true, labelPos: "right" },
  { name: "Novena", x: 485, y: 318, lines: ["NSL"], label: false },

  // TEL Spine
  { name: "Woodlands South", x: 308, y: 108, lines: ["TEL"], label: false },
  { name: "Springleaf", x: 342, y: 130, lines: ["TEL"], label: false },
  { name: "Lentor", x: 372, y: 150, lines: ["TEL"], label: false },
  { name: "Mayflower", x: 392, y: 175, lines: ["TEL"], label: false },
  { name: "Bright Hill", x: 400, y: 198, lines: ["TEL"], label: true, labelPos: "left" },
  { name: "Upper Thomson", x: 400, y: 218, lines: ["TEL"], label: false },
  { name: "Caldecott", x: 400, y: 238, lines: ["CCL", "TEL"], label: true, labelPos: "left" },
  { name: "Stevens", x: 400, y: 320, lines: ["DTL", "TEL"], label: true, labelPos: "left" },
  { name: "Napier", x: 395, y: 345, lines: ["TEL"], label: false },
  { name: "Orchard Boulevard", x: 412, y: 358, lines: ["TEL"], label: false },
  { name: "Orchard", x: 435, y: 365, lines: ["NSL", "TEL"], label: true, labelPos: "left" },
  { name: "Great World", x: 435, y: 396, lines: ["TEL"], label: false },
  { name: "Havelock", x: 440, y: 425, lines: ["TEL"], label: false },

  // West EWL
  { name: "Tuas Link", x: 58, y: 235, lines: ["EWL"], label: true, labelPos: "right" },
  { name: "Tuas West Road", x: 58, y: 265, lines: ["EWL"], label: false },
  { name: "Tuas Crescent", x: 58, y: 295, lines: ["EWL"], label: false },
  { name: "Gul Circle", x: 58, y: 325, lines: ["EWL"], label: false },
  { name: "Joo Koon", x: 58, y: 352, lines: ["EWL"], label: false },
  { name: "Pioneer", x: 58, y: 376, lines: ["EWL"], label: false },
  { name: "Boon Lay", x: 96, y: 376, lines: ["EWL"], label: true, labelPos: "bottom" },
  { name: "Lakeside", x: 128, y: 376, lines: ["EWL"], label: false },
  { name: "Chinese Garden", x: 160, y: 376, lines: ["EWL"], label: false },
  { name: "Jurong East", x: 195, y: 360, lines: ["NSL", "EWL"], label: true, labelPos: "bottom" },
  { name: "Clementi", x: 236, y: 376, lines: ["EWL"], label: false },
  { name: "Dover", x: 272, y: 376, lines: ["EWL"], label: false },
  { name: "Buona Vista", x: 308, y: 376, lines: ["EWL", "CCL"], label: true, labelPos: "top" },
  { name: "Commonwealth", x: 342, y: 394, lines: ["EWL"], label: false },
  { name: "Queenstown", x: 368, y: 408, lines: ["EWL"], label: false },
  { name: "Redhill", x: 394, y: 424, lines: ["EWL"], label: false },
  { name: "Tiong Bahru", x: 418, y: 438, lines: ["EWL"], label: false },
  { name: "Outram Park", x: 445, y: 455, lines: ["EWL", "NEL", "TEL"], label: true, labelPos: "left" },
  { name: "Tanjong Pagar", x: 492, y: 472, lines: ["EWL"], label: false },

  // DTL Bukit Panjang -> Central
  { name: "Bukit Panjang", x: 255, y: 195, lines: ["DTL"], label: true, labelPos: "right" },
  { name: "Cashew", x: 265, y: 218, lines: ["DTL"], label: false },
  { name: "Hillview", x: 275, y: 240, lines: ["DTL"], label: false },
  { name: "Beauty World", x: 285, y: 260, lines: ["DTL"], label: false },
  { name: "King Albert Park", x: 295, y: 278, lines: ["DTL"], label: false },
  { name: "Sixth Avenue", x: 310, y: 290, lines: ["DTL"], label: false },
  { name: "Tan Kah Kee", x: 325, y: 295, lines: ["DTL"], label: false },
  { name: "Botanic Gardens", x: 342, y: 298, lines: ["CCL", "DTL"], label: true, labelPos: "top" },
  { name: "Newton", x: 465, y: 340, lines: ["NSL", "DTL"], label: true, labelPos: "right" },

  // Central / City Core
  { name: "Somerset", x: 455, y: 388, lines: ["NSL"], label: false },
  { name: "Dhoby Ghaut", x: 495, y: 402, lines: ["NSL", "NEL", "CCL"], label: true, labelPos: "right" },
  { name: "Little India", x: 516, y: 362, lines: ["NEL", "DTL"], label: true, labelPos: "left" },
  { name: "Rochor", x: 545, y: 378, lines: ["DTL"], label: false },
  { name: "Bugis", x: 595, y: 392, lines: ["EWL", "DTL"], label: true, labelPos: "top" },
  { name: "Bras Basah", x: 542, y: 404, lines: ["CCL"], label: false },
  { name: "Bencoolen", x: 525, y: 392, lines: ["DTL"], label: false },
  { name: "Fort Canning", x: 472, y: 416, lines: ["DTL"], label: false },
  { name: "Clarke Quay", x: 490, y: 420, lines: ["NEL"], label: false },
  { name: "Chinatown", x: 475, y: 435, lines: ["NEL", "DTL"], label: true, labelPos: "left" },
  { name: "City Hall", x: 545, y: 425, lines: ["NSL", "EWL"], label: true, labelPos: "right" },
  { name: "Esplanade", x: 582, y: 425, lines: ["CCL"], label: false },
  { name: "Promenade", x: 626, y: 435, lines: ["CCL", "DTL"], label: true, labelPos: "right" },
  { name: "Raffles Place", x: 545, y: 460, lines: ["NSL", "EWL"], label: true, labelPos: "left" },
  { name: "Telok Ayer", x: 520, y: 465, lines: ["DTL"], label: false },
  { name: "Maxwell", x: 475, y: 468, lines: ["TEL"], label: false },
  { name: "Shenton Way", x: 520, y: 488, lines: ["TEL"], label: false },
  { name: "Downtown", x: 584, y: 480, lines: ["DTL"], label: false },
  { name: "Bayfront", x: 606, y: 464, lines: ["CCL", "DTL"], label: true, labelPos: "right" },
  { name: "Marina Bay", x: 565, y: 495, lines: ["NSL", "CCL", "DTL", "TEL"], label: true, labelPos: "bottom" },
  { name: "Marina South Pier", x: 586, y: 522, lines: ["NSL"], label: false },
  { name: "Gardens by the Bay", x: 645, y: 480, lines: ["TEL"], label: true, labelPos: "bottom" },

  // CCL West/South Loop -> HarbourFront
  { name: "Marymount", x: 440, y: 238, lines: ["CCL"], label: false },
  { name: "Farrer Road", x: 325, y: 326, lines: ["CCL"], label: false },
  { name: "Holland Village", x: 315, y: 350, lines: ["CCL"], label: false },
  { name: "one-north", x: 315, y: 400, lines: ["CCL"], label: false },
  { name: "Kent Ridge", x: 325, y: 425, lines: ["CCL"], label: false },
  { name: "Haw Par Villa", x: 340, y: 450, lines: ["CCL"], label: false },
  { name: "Pasir Panjang", x: 354, y: 470, lines: ["CCL"], label: false },
  { name: "Labrador Park", x: 368, y: 486, lines: ["CCL"], label: true, labelPos: "left" },
  { name: "Telok Blangah", x: 386, y: 500, lines: ["CCL"], label: false },
  { name: "HarbourFront", x: 405, y: 506, lines: ["NEL", "CCL"], label: true, labelPos: "bottom" },
  { name: "Keppel", x: 452, y: 516, lines: ["CCL"], label: false },
  { name: "Cantonment", x: 492, y: 516, lines: ["CCL"], label: false },
  { name: "Prince Edward Road", x: 528, y: 516, lines: ["CCL"], label: false },

  // NEL North-East
  { name: "Farrer Park", x: 536, y: 336, lines: ["NEL"], label: false },
  { name: "Boon Keng", x: 556, y: 312, lines: ["NEL"], label: false },
  { name: "Potong Pasir", x: 576, y: 288, lines: ["NEL"], label: false },
  { name: "Woodleigh", x: 596, y: 264, lines: ["NEL"], label: false },
  { name: "Serangoon", x: 616, y: 238, lines: ["NEL", "CCL"], label: true, labelPos: "right" },
  { name: "Lorong Chuan", x: 556, y: 238, lines: ["CCL"], label: false },
  { name: "Kovan", x: 642, y: 212, lines: ["NEL"], label: false },
  { name: "Hougang", x: 668, y: 186, lines: ["NEL"], label: true, labelPos: "left" },
  { name: "Buangkok", x: 694, y: 160, lines: ["NEL"], label: false },
  { name: "Sengkang", x: 720, y: 134, lines: ["NEL"], label: true, labelPos: "left" },
  { name: "Punggol", x: 746, y: 108, lines: ["NEL"], label: true, labelPos: "left" },
  { name: "Punggol Coast", x: 772, y: 82, lines: ["NEL"], label: true, labelPos: "right" },

  // East EWL + CCL East + DTL East + TEL East
  { name: "Bartley", x: 646, y: 256, lines: ["CCL"], label: false },
  { name: "Tai Seng", x: 670, y: 278, lines: ["CCL"], label: false },
  { name: "MacPherson", x: 690, y: 300, lines: ["CCL", "DTL"], label: true, labelPos: "left" },
  { name: "Paya Lebar", x: 700, y: 330, lines: ["EWL", "CCL"], label: true, labelPos: "right" },
  { name: "Dakota", x: 700, y: 354, lines: ["CCL"], label: false },
  { name: "Mountbatten", x: 692, y: 374, lines: ["CCL"], label: false },
  { name: "Stadium", x: 674, y: 394, lines: ["CCL"], label: false },
  { name: "Nicoll Highway", x: 650, y: 414, lines: ["CCL"], label: false },

  { name: "Lavender", x: 624, y: 374, lines: ["EWL"], label: false },
  { name: "Kallang", x: 650, y: 358, lines: ["EWL"], label: false },
  { name: "Aljunied", x: 675, y: 344, lines: ["EWL"], label: false },
  { name: "Eunos", x: 734, y: 314, lines: ["EWL"], label: false },
  { name: "Kembangan", x: 764, y: 298, lines: ["EWL"], label: false },
  { name: "Bedok", x: 796, y: 282, lines: ["EWL"], label: true, labelPos: "top" },
  { name: "Tanah Merah", x: 836, y: 268, lines: ["EWL"], label: true, labelPos: "left" },
  { name: "Simei", x: 856, y: 242, lines: ["EWL"], label: false },
  { name: "Tampines", x: 866, y: 212, lines: ["EWL", "DTL"], label: true, labelPos: "top" },
  { name: "Pasir Ris", x: 866, y: 172, lines: ["EWL"], label: true, labelPos: "right" },
  { name: "Expo", x: 886, y: 295, lines: ["EWL", "DTL"], label: true, labelPos: "right" },
  { name: "Changi Airport", x: 948, y: 295, lines: ["EWL"], label: true, labelPos: "top" },

  // DTL East
  { name: "Jalan Besar", x: 562, y: 366, lines: ["DTL"], label: false },
  { name: "Bendemeer", x: 590, y: 348, lines: ["DTL"], label: false },
  { name: "Geylang Bahru", x: 620, y: 330, lines: ["DTL"], label: false },
  { name: "Mattar", x: 655, y: 315, lines: ["DTL"], label: false },
  { name: "Ubi", x: 720, y: 280, lines: ["DTL"], label: false },
  { name: "Kaki Bukit", x: 745, y: 260, lines: ["DTL"], label: false },
  { name: "Bedok North", x: 772, y: 240, lines: ["DTL"], label: false },
  { name: "Bedok Reservoir", x: 800, y: 222, lines: ["DTL"], label: false },
  { name: "Tampines West", x: 832, y: 212, lines: ["DTL"], label: false },
  { name: "Tampines East", x: 906, y: 235, lines: ["DTL"], label: false },
  { name: "Upper Changi", x: 906, y: 265, lines: ["DTL"], label: false },
  { name: "Xilin", x: 886, y: 325, lines: ["DTL"], label: false },
  { name: "Sungei Bedok", x: 886, y: 356, lines: ["DTL", "TEL"], label: true, labelPos: "right" },

  // TEL East Coast
  { name: "Tanjong Rhu", x: 702, y: 448, lines: ["TEL"], label: false },
  { name: "Katong Park", x: 736, y: 430, lines: ["TEL"], label: false },
  { name: "Tanjong Katong", x: 766, y: 414, lines: ["TEL"], label: false },
  { name: "Marine Parade", x: 796, y: 398, lines: ["TEL"], label: true, labelPos: "bottom" },
  { name: "Marine Terrace", x: 826, y: 384, lines: ["TEL"], label: false },
  { name: "Siglap", x: 850, y: 372, lines: ["TEL"], label: false },
  { name: "Bayshore", x: 868, y: 363, lines: ["TEL"], label: false },
  { name: "Bedok South", x: 878, y: 359, lines: ["TEL"], label: false },
];

const STATION_MAP = new Map(STATIONS.map((s) => [s.name, s]));

const LINE_PATHS: readonly LinePath[] = [
  {
    code: "NSL",
    color: "#D42E12",
    points: [
      "Jurong East",
      "Bukit Batok",
      "Bukit Gombak",
      "Choa Chu Kang",
      "Yew Tee",
      "Kranji",
      "Marsiling",
      "Woodlands",
      "Admiralty",
      "Sembawang",
      "Canberra",
      "Yishun",
      "Khatib",
      "Yio Chu Kang",
      "Ang Mo Kio",
      "Bishan",
      "Braddell",
      "Toa Payoh",
      "Novena",
      "Newton",
      "Orchard",
      "Somerset",
      "Dhoby Ghaut",
      "City Hall",
      "Raffles Place",
      "Marina Bay",
      "Marina South Pier",
    ],
  },
  {
    code: "EWL",
    color: "#009645",
    points: [
      "Tuas Link",
      "Tuas West Road",
      "Tuas Crescent",
      "Gul Circle",
      "Joo Koon",
      "Pioneer",
      "Boon Lay",
      "Lakeside",
      "Chinese Garden",
      "Jurong East",
      "Clementi",
      "Dover",
      "Buona Vista",
      "Commonwealth",
      "Queenstown",
      "Redhill",
      "Tiong Bahru",
      "Outram Park",
      "Tanjong Pagar",
      "Raffles Place",
      "City Hall",
      "Bugis",
      "Lavender",
      "Kallang",
      "Aljunied",
      "Paya Lebar",
      "Eunos",
      "Kembangan",
      "Bedok",
      "Tanah Merah",
      "Simei",
      "Tampines",
      "Pasir Ris",
    ],
  },
  {
    code: "EWL-CG",
    color: "#009645",
    points: ["Tanah Merah", "Expo", "Changi Airport"],
  },
  {
    code: "NEL",
    color: "#9900AA",
    points: [
      "HarbourFront",
      "Outram Park",
      "Chinatown",
      "Clarke Quay",
      "Dhoby Ghaut",
      "Little India",
      "Farrer Park",
      "Boon Keng",
      "Potong Pasir",
      "Woodleigh",
      "Serangoon",
      "Kovan",
      "Hougang",
      "Buangkok",
      "Sengkang",
      "Punggol",
      "Punggol Coast",
    ],
  },
  {
    code: "CCL",
    color: "#FA9E0D",
    points: [
      "Dhoby Ghaut",
      "Bras Basah",
      "Esplanade",
      "Promenade",
      "Nicoll Highway",
      "Stadium",
      "Mountbatten",
      "Dakota",
      "Paya Lebar",
      "MacPherson",
      "Tai Seng",
      "Bartley",
      "Serangoon",
      "Lorong Chuan",
      "Bishan",
      "Marymount",
      "Caldecott",
      "Botanic Gardens",
      "Farrer Road",
      "Holland Village",
      "Buona Vista",
      "one-north",
      "Kent Ridge",
      "Haw Par Villa",
      "Pasir Panjang",
      "Labrador Park",
      "Telok Blangah",
      "HarbourFront",
      "Keppel",
      "Cantonment",
      "Prince Edward Road",
      "Marina Bay",
      "Bayfront",
      "Promenade",
    ],
  },
  {
    code: "DTL",
    color: "#005EC4",
    points: [
      "Bukit Panjang",
      "Cashew",
      "Hillview",
      "Beauty World",
      "King Albert Park",
      "Sixth Avenue",
      "Tan Kah Kee",
      "Botanic Gardens",
      "Stevens",
      "Newton",
      "Little India",
      "Rochor",
      "Bugis",
      "Promenade",
      "Bayfront",
      "Downtown",
      "Telok Ayer",
      "Chinatown",
      "Fort Canning",
      "Bencoolen",
      "Jalan Besar",
      "Bendemeer",
      "Geylang Bahru",
      "Mattar",
      "MacPherson",
      "Ubi",
      "Kaki Bukit",
      "Bedok North",
      "Bedok Reservoir",
      "Tampines West",
      "Tampines",
      "Tampines East",
      "Upper Changi",
      "Expo",
      "Xilin",
      "Sungei Bedok",
    ],
  },
  {
    code: "TEL",
    color: "#9D5B25",
    points: [
      "Woodlands North",
      "Woodlands",
      "Woodlands South",
      "Springleaf",
      "Lentor",
      "Mayflower",
      "Bright Hill",
      "Upper Thomson",
      "Caldecott",
      "Stevens",
      "Napier",
      "Orchard Boulevard",
      "Orchard",
      "Great World",
      "Havelock",
      "Outram Park",
      "Maxwell",
      "Shenton Way",
      "Marina Bay",
      "Gardens by the Bay",
      "Tanjong Rhu",
      "Katong Park",
      "Tanjong Katong",
      "Marine Parade",
      "Marine Terrace",
      "Siglap",
      "Bayshore",
      "Bedok South",
      "Sungei Bedok",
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
  const [hoveredStation, setHoveredStation] = useState<string | null>(null);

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
              Interactive Singapore MRT Network Map (LTA 2026)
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
      <div className="relative rounded-xl bg-slate-950/95 border border-slate-800/90 overflow-hidden">
        <svg
          viewBox="0 0 1000 545"
          className="w-full h-auto min-h-[260px] select-none"
          role="img"
          aria-label="Interactive Singapore MRT Network Map"
        >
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
                opacity="0.4"
              />
            </pattern>
          </defs>
          <rect width="1000" height="545" fill="url(#mrt-grid)" />

          {/* MRT Line Polylines */}
          {LINE_PATHS.map((line) => {
            const baseCode = line.code.split("-")[0];
            const coords = line.points
              .map((name) => STATION_MAP.get(name))
              .filter((s): s is StationNode => Boolean(s))
              .map((s) => `${s.x},${s.y}`)
              .join(" ");
            const lineDisrupted = disruptedLines.has(baseCode);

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
                  strokeWidth="4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  opacity={lineDisrupted ? 0.95 : 0.88}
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
            const isHovered = hoveredStation === station.name;
            const isInterchange = station.lines.length > 1;
            const showLabel =
              station.label ||
              isHovered ||
              isOrigin ||
              isDest ||
              isDisruptedNode ||
              Boolean(crowdReport);

            const labelDx =
              station.labelPos === "left"
                ? -10
                : station.labelPos === "right"
                  ? 10
                  : 0;
            const labelDy =
              station.labelPos === "top"
                ? -11
                : station.labelPos === "bottom"
                  ? 17
                  : 3.5;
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
                onMouseEnter={() => setHoveredStation(station.name)}
                onMouseLeave={() => setHoveredStation(null)}
                className="cursor-pointer group"
              >
                <title>
                  {station.name} ({station.lines.join(", ")})
                </title>

                {isDisruptedNode && (
                  <circle
                    r="12"
                    fill="#EF4444"
                    opacity="0.35"
                    className="animate-ping"
                  />
                )}
                {!isDisruptedNode && crowdReport && (
                  <circle
                    r="11"
                    fill="#F59E0B"
                    opacity="0.35"
                    className="animate-pulse"
                  />
                )}

                {(isOrigin || isDest) && (
                  <circle
                    r="10.5"
                    fill="none"
                    stroke={isOrigin ? "#10B981" : "#06B6D4"}
                    strokeWidth="2.5"
                  />
                )}

                <circle
                  r={isInterchange ? 5.8 : 3.8}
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
                        : isInterchange
                          ? "#F8FAFC"
                          : "#CBD5E1"
                  }
                  strokeWidth={isInterchange ? 2.1 : 1.5}
                  className="transition-transform group-hover:scale-125"
                />

                {showLabel && (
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
                              : "#E2E8F0"
                    }
                    fontSize={isHovered ? "11" : "9.5"}
                    fontWeight={
                      isInterchange || isOrigin || isDest || isHovered
                        ? "700"
                        : "500"
                    }
                    className="pointer-events-none"
                  >
                    {station.name}
                    {crowdReport ? ` (+${crowdReport.delay_minutes}m)` : ""}
                  </text>
                )}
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
                <Clock className="h-3 w-3" />+{inspectedCrowd.delay_minutes}m
                delay ({inspectedCrowd.remaining_minutes}m left):{" "}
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
