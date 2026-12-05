import { useRef, useState } from "react";
import {
  AlertTriangle,
  Clock,
  MapPin,
  Maximize2,
  Navigation,
  RotateCcw,
  ZoomIn,
  ZoomOut,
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
  codes: string[];
  lrtBadge?: string;
  label?: boolean;
  labelPos?: "top" | "bottom" | "left" | "right" | "top-left" | "bottom-right";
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
  { name: "Woodlands North", x: 255, y: 42, lines: ["TEL"], codes: ["TE1"], label: true, labelPos: "right" },
  { name: "Woodlands", x: 275, y: 78, lines: ["NSL", "TEL"], codes: ["NS9", "TE2"], label: true, labelPos: "top" },
  { name: "Marsiling", x: 225, y: 98, lines: ["NSL"], codes: ["NS8"], label: false },
  { name: "Kranji", x: 195, y: 135, lines: ["NSL"], codes: ["NS7"], label: false },
  { name: "Yew Tee", x: 195, y: 175, lines: ["NSL"], codes: ["NS5"], label: false },
  { name: "Choa Chu Kang", x: 195, y: 215, lines: ["NSL"], codes: ["NS4", "BP1"], lrtBadge: "BP", label: true, labelPos: "left" },
  { name: "Bukit Gombak", x: 195, y: 260, lines: ["NSL"], codes: ["NS3"], label: false },
  { name: "Bukit Batok", x: 195, y: 300, lines: ["NSL"], codes: ["NS2"], label: false },

  { name: "Admiralty", x: 330, y: 78, lines: ["NSL"], codes: ["NS10"], label: false },
  { name: "Sembawang", x: 385, y: 78, lines: ["NSL"], codes: ["NS11"], label: false },
  { name: "Canberra", x: 435, y: 78, lines: ["NSL"], codes: ["NS12"], label: false },
  { name: "Yishun", x: 475, y: 108, lines: ["NSL"], codes: ["NS13"], label: true, labelPos: "right" },
  { name: "Khatib", x: 485, y: 140, lines: ["NSL"], codes: ["NS14"], label: false },
  { name: "Yio Chu Kang", x: 485, y: 172, lines: ["NSL"], codes: ["NS15"], label: false },
  { name: "Ang Mo Kio", x: 485, y: 204, lines: ["NSL"], codes: ["NS16"], label: true, labelPos: "right" },
  { name: "Bishan", x: 485, y: 238, lines: ["NSL", "CCL"], codes: ["NS17", "CC15"], label: true, labelPos: "right" },
  { name: "Braddell", x: 485, y: 266, lines: ["NSL"], codes: ["NS18"], label: false },
  { name: "Toa Payoh", x: 485, y: 292, lines: ["NSL"], codes: ["NS19"], label: true, labelPos: "right" },
  { name: "Novena", x: 485, y: 318, lines: ["NSL"], codes: ["NS20"], label: false },

  // TEL Spine
  { name: "Woodlands South", x: 308, y: 108, lines: ["TEL"], codes: ["TE3"], label: false },
  { name: "Springleaf", x: 342, y: 130, lines: ["TEL"], codes: ["TE4"], label: false },
  { name: "Lentor", x: 372, y: 150, lines: ["TEL"], codes: ["TE5"], label: false },
  { name: "Mayflower", x: 392, y: 175, lines: ["TEL"], codes: ["TE6"], label: false },
  { name: "Bright Hill", x: 400, y: 198, lines: ["TEL"], codes: ["TE7"], label: true, labelPos: "left" },
  { name: "Upper Thomson", x: 400, y: 218, lines: ["TEL"], codes: ["TE8"], label: false },
  { name: "Caldecott", x: 400, y: 238, lines: ["CCL", "TEL"], codes: ["CC17", "TE9"], label: true, labelPos: "left" },
  { name: "Stevens", x: 400, y: 320, lines: ["DTL", "TEL"], codes: ["DT10", "TE11"], label: true, labelPos: "left" },
  { name: "Napier", x: 395, y: 345, lines: ["TEL"], codes: ["TE12"], label: false },
  { name: "Orchard Boulevard", x: 412, y: 358, lines: ["TEL"], codes: ["TE13"], label: false },
  { name: "Orchard", x: 435, y: 365, lines: ["NSL", "TEL"], codes: ["NS22", "TE14"], label: true, labelPos: "left" },
  { name: "Great World", x: 435, y: 396, lines: ["TEL"], codes: ["TE15"], label: false },
  { name: "Havelock", x: 440, y: 425, lines: ["TEL"], codes: ["TE16"], label: false },

  // West EWL
  { name: "Tuas Link", x: 58, y: 235, lines: ["EWL"], codes: ["EW33"], label: true, labelPos: "right" },
  { name: "Tuas West Road", x: 58, y: 265, lines: ["EWL"], codes: ["EW32"], label: false },
  { name: "Tuas Crescent", x: 58, y: 295, lines: ["EWL"], codes: ["EW31"], label: false },
  { name: "Gul Circle", x: 58, y: 325, lines: ["EWL"], codes: ["EW30"], label: false },
  { name: "Joo Koon", x: 58, y: 352, lines: ["EWL"], codes: ["EW29"], label: false },
  { name: "Pioneer", x: 58, y: 376, lines: ["EWL"], codes: ["EW28"], label: false },
  { name: "Boon Lay", x: 96, y: 376, lines: ["EWL"], codes: ["EW27"], label: true, labelPos: "bottom" },
  { name: "Lakeside", x: 128, y: 376, lines: ["EWL"], codes: ["EW26"], label: false },
  { name: "Chinese Garden", x: 160, y: 376, lines: ["EWL"], codes: ["EW25"], label: false },
  { name: "Jurong East", x: 195, y: 360, lines: ["NSL", "EWL"], codes: ["NS1", "EW24"], label: true, labelPos: "bottom" },
  { name: "Clementi", x: 236, y: 376, lines: ["EWL"], codes: ["EW23"], label: false },
  { name: "Dover", x: 272, y: 376, lines: ["EWL"], codes: ["EW22"], label: false },
  { name: "Buona Vista", x: 308, y: 376, lines: ["EWL", "CCL"], codes: ["EW21", "CC22"], label: true, labelPos: "top" },
  { name: "Commonwealth", x: 342, y: 394, lines: ["EWL"], codes: ["EW20"], label: false },
  { name: "Queenstown", x: 368, y: 408, lines: ["EWL"], codes: ["EW19"], label: false },
  { name: "Redhill", x: 394, y: 424, lines: ["EWL"], codes: ["EW18"], label: false },
  { name: "Tiong Bahru", x: 418, y: 438, lines: ["EWL"], codes: ["EW17"], label: false },
  { name: "Outram Park", x: 445, y: 455, lines: ["EWL", "NEL", "TEL"], codes: ["EW16", "NE3", "TE17"], label: true, labelPos: "left" },
  { name: "Tanjong Pagar", x: 492, y: 472, lines: ["EWL"], codes: ["EW15"], label: false },

  // DTL Bukit Panjang -> Central
  { name: "Bukit Panjang", x: 255, y: 195, lines: ["DTL"], codes: ["DT1", "BP6"], lrtBadge: "BP", label: true, labelPos: "right" },
  { name: "Cashew", x: 265, y: 218, lines: ["DTL"], codes: ["DT2"], label: false },
  { name: "Hillview", x: 274, y: 236, lines: ["DTL"], codes: ["DT3"], label: false },
  { name: "Hume", x: 280, y: 250, lines: ["DTL"], codes: ["DT4"], label: false },
  { name: "Beauty World", x: 286, y: 264, lines: ["DTL"], codes: ["DT5"], label: false },
  { name: "King Albert Park", x: 295, y: 278, lines: ["DTL"], codes: ["DT6"], label: false },
  { name: "Sixth Avenue", x: 310, y: 290, lines: ["DTL"], codes: ["DT7"], label: false },
  { name: "Tan Kah Kee", x: 325, y: 295, lines: ["DTL"], codes: ["DT8"], label: false },
  { name: "Botanic Gardens", x: 342, y: 298, lines: ["CCL", "DTL"], codes: ["CC19", "DT9"], label: true, labelPos: "top" },
  { name: "Newton", x: 465, y: 340, lines: ["NSL", "DTL"], codes: ["NS21", "DT11"], label: true, labelPos: "left" },

  // Central / City Core (staggered diagonally to eliminate collisions)
  { name: "Somerset", x: 455, y: 388, lines: ["NSL"], codes: ["NS23"], label: false },
  { name: "Dhoby Ghaut", x: 495, y: 402, lines: ["NSL", "NEL", "CCL"], codes: ["NS24", "NE6", "CC1"], label: true, labelPos: "top-left" },
  { name: "Little India", x: 516, y: 362, lines: ["NEL", "DTL"], codes: ["NE7", "DT12"], label: true, labelPos: "top-left" },
  { name: "Rochor", x: 545, y: 378, lines: ["DTL"], codes: ["DT13"], label: false },
  { name: "Bugis", x: 595, y: 392, lines: ["EWL", "DTL"], codes: ["EW12", "DT14"], label: true, labelPos: "top" },
  { name: "Bras Basah", x: 542, y: 404, lines: ["CCL"], codes: ["CC2"], label: false },
  { name: "Bencoolen", x: 525, y: 392, lines: ["DTL"], codes: ["DT21"], label: false },
  { name: "Fort Canning", x: 472, y: 416, lines: ["DTL"], codes: ["DT20"], label: false },
  { name: "Clarke Quay", x: 490, y: 420, lines: ["NEL"], codes: ["NE5"], label: false },
  { name: "Chinatown", x: 475, y: 435, lines: ["NEL", "DTL"], codes: ["NE4", "DT19"], label: true, labelPos: "left" },
  { name: "City Hall", x: 545, y: 425, lines: ["NSL", "EWL"], codes: ["NS25", "EW13"], label: true, labelPos: "top" },
  { name: "Esplanade", x: 582, y: 425, lines: ["CCL"], codes: ["CC3"], label: false },
  { name: "Promenade", x: 626, y: 435, lines: ["CCL", "DTL"], codes: ["CC4", "DT15"], label: true, labelPos: "right" },
  { name: "Raffles Place", x: 545, y: 460, lines: ["NSL", "EWL"], codes: ["NS26", "EW14"], label: true, labelPos: "bottom-right" },
  { name: "Telok Ayer", x: 520, y: 465, lines: ["DTL"], codes: ["DT18"], label: false },
  { name: "Maxwell", x: 475, y: 468, lines: ["TEL"], codes: ["TE18"], label: false },
  { name: "Shenton Way", x: 520, y: 488, lines: ["TEL"], codes: ["TE19"], label: false },
  { name: "Downtown", x: 584, y: 480, lines: ["DTL"], codes: ["DT17"], label: false },
  { name: "Bayfront", x: 606, y: 464, lines: ["CCL", "DTL"], codes: ["CC34", "DT16"], label: true, labelPos: "right" },
  { name: "Marina Bay", x: 565, y: 495, lines: ["NSL", "CCL", "DTL", "TEL"], codes: ["NS27", "TE20", "CC33"], label: true, labelPos: "bottom" },
  { name: "Marina South Pier", x: 586, y: 522, lines: ["NSL"], codes: ["NS28"], label: false },
  { name: "Gardens by the Bay", x: 645, y: 480, lines: ["TEL"], codes: ["TE22"], label: true, labelPos: "bottom-right" },

  // CCL West/South Loop -> HarbourFront
  { name: "Marymount", x: 440, y: 238, lines: ["CCL"], codes: ["CC16"], label: false },
  { name: "Farrer Road", x: 325, y: 326, lines: ["CCL"], codes: ["CC20"], label: false },
  { name: "Holland Village", x: 315, y: 350, lines: ["CCL"], codes: ["CC21"], label: false },
  { name: "one-north", x: 315, y: 400, lines: ["CCL"], codes: ["CC23"], label: false },
  { name: "Kent Ridge", x: 325, y: 425, lines: ["CCL"], codes: ["CC24"], label: false },
  { name: "Haw Par Villa", x: 340, y: 450, lines: ["CCL"], codes: ["CC25"], label: false },
  { name: "Pasir Panjang", x: 354, y: 470, lines: ["CCL"], codes: ["CC26"], label: false },
  { name: "Labrador Park", x: 368, y: 486, lines: ["CCL"], codes: ["CC27"], label: true, labelPos: "left" },
  { name: "Telok Blangah", x: 386, y: 500, lines: ["CCL"], codes: ["CC28"], label: false },
  { name: "HarbourFront", x: 405, y: 506, lines: ["NEL", "CCL"], codes: ["NE1", "CC29"], label: true, labelPos: "bottom" },
  { name: "Keppel", x: 452, y: 516, lines: ["CCL"], codes: ["CC30"], label: false },
  { name: "Cantonment", x: 492, y: 516, lines: ["CCL"], codes: ["CC31"], label: false },
  { name: "Prince Edward Road", x: 528, y: 516, lines: ["CCL"], codes: ["CC32"], label: false },

  // NEL North-East
  { name: "Farrer Park", x: 536, y: 336, lines: ["NEL"], codes: ["NE8"], label: false },
  { name: "Boon Keng", x: 556, y: 312, lines: ["NEL"], codes: ["NE9"], label: false },
  { name: "Potong Pasir", x: 576, y: 288, lines: ["NEL"], codes: ["NE10"], label: false },
  { name: "Woodleigh", x: 596, y: 264, lines: ["NEL"], codes: ["NE11"], label: false },
  { name: "Serangoon", x: 616, y: 238, lines: ["NEL", "CCL"], codes: ["NE12", "CC13"], label: true, labelPos: "right" },
  { name: "Lorong Chuan", x: 556, y: 238, lines: ["CCL"], codes: ["CC14"], label: false },
  { name: "Kovan", x: 642, y: 212, lines: ["NEL"], codes: ["NE13"], label: false },
  { name: "Hougang", x: 668, y: 186, lines: ["NEL"], codes: ["NE14"], label: true, labelPos: "left" },
  { name: "Buangkok", x: 694, y: 160, lines: ["NEL"], codes: ["NE15"], label: false },
  { name: "Sengkang", x: 720, y: 134, lines: ["NEL"], codes: ["NE16", "STC"], lrtBadge: "STC", label: true, labelPos: "left" },
  { name: "Punggol", x: 746, y: 108, lines: ["NEL"], codes: ["NE17", "PTC"], lrtBadge: "PTC", label: true, labelPos: "left" },
  { name: "Punggol Coast", x: 772, y: 82, lines: ["NEL"], codes: ["NE18"], label: true, labelPos: "right" },

  // East EWL + CCL East + DTL East + TEL East
  { name: "Bartley", x: 646, y: 256, lines: ["CCL"], codes: ["CC12"], label: false },
  { name: "Tai Seng", x: 670, y: 278, lines: ["CCL"], codes: ["CC11"], label: false },
  { name: "MacPherson", x: 690, y: 300, lines: ["CCL", "DTL"], codes: ["CC10", "DT26"], label: true, labelPos: "left" },
  { name: "Paya Lebar", x: 700, y: 330, lines: ["EWL", "CCL"], codes: ["EW8", "CC9"], label: true, labelPos: "right" },
  { name: "Dakota", x: 700, y: 354, lines: ["CCL"], codes: ["CC8"], label: false },
  { name: "Mountbatten", x: 692, y: 374, lines: ["CCL"], codes: ["CC7"], label: false },
  { name: "Stadium", x: 674, y: 394, lines: ["CCL"], codes: ["CC6"], label: false },
  { name: "Nicoll Highway", x: 650, y: 414, lines: ["CCL"], codes: ["CC5"], label: false },

  { name: "Lavender", x: 624, y: 374, lines: ["EWL"], codes: ["EW11"], label: false },
  { name: "Kallang", x: 650, y: 358, lines: ["EWL"], codes: ["EW10"], label: false },
  { name: "Aljunied", x: 675, y: 344, lines: ["EWL"], codes: ["EW9"], label: false },
  { name: "Eunos", x: 734, y: 314, lines: ["EWL"], codes: ["EW7"], label: false },
  { name: "Kembangan", x: 764, y: 298, lines: ["EWL"], codes: ["EW6"], label: false },
  { name: "Bedok", x: 796, y: 282, lines: ["EWL"], codes: ["EW5"], label: true, labelPos: "top-left" },
  { name: "Tanah Merah", x: 836, y: 268, lines: ["EWL"], codes: ["EW4", "CG"], label: true, labelPos: "bottom-right" },
  { name: "Simei", x: 856, y: 242, lines: ["EWL"], codes: ["EW3"], label: false },
  { name: "Tampines", x: 866, y: 212, lines: ["EWL", "DTL"], codes: ["EW2", "DT32"], label: true, labelPos: "top" },
  { name: "Pasir Ris", x: 866, y: 172, lines: ["EWL"], codes: ["EW1"], label: true, labelPos: "right" },
  { name: "Expo", x: 886, y: 295, lines: ["EWL", "DTL"], codes: ["CG1", "DT35"], label: true, labelPos: "right" },
  { name: "Changi Airport", x: 948, y: 295, lines: ["EWL"], codes: ["CG2"], label: true, labelPos: "top" },

  // DTL East
  { name: "Jalan Besar", x: 562, y: 366, lines: ["DTL"], codes: ["DT22"], label: false },
  { name: "Bendemeer", x: 590, y: 348, lines: ["DTL"], codes: ["DT23"], label: false },
  { name: "Geylang Bahru", x: 620, y: 330, lines: ["DTL"], codes: ["DT24"], label: false },
  { name: "Mattar", x: 655, y: 315, lines: ["DTL"], codes: ["DT25"], label: false },
  { name: "Ubi", x: 720, y: 280, lines: ["DTL"], codes: ["DT27"], label: false },
  { name: "Kaki Bukit", x: 745, y: 260, lines: ["DTL"], codes: ["DT28"], label: false },
  { name: "Bedok North", x: 772, y: 240, lines: ["DTL"], codes: ["DT29"], label: false },
  { name: "Bedok Reservoir", x: 800, y: 222, lines: ["DTL"], codes: ["DT30"], label: false },
  { name: "Tampines West", x: 832, y: 212, lines: ["DTL"], codes: ["DT31"], label: false },
  { name: "Tampines East", x: 906, y: 235, lines: ["DTL"], codes: ["DT33"], label: false },
  { name: "Upper Changi", x: 906, y: 265, lines: ["DTL"], codes: ["DT34"], label: false },
  { name: "Xilin", x: 886, y: 325, lines: ["DTL"], codes: ["DT36"], label: false },
  { name: "Sungei Bedok", x: 886, y: 356, lines: ["DTL", "TEL"], codes: ["DT37", "TE31"], label: true, labelPos: "right" },

  // TEL East Coast
  { name: "Tanjong Rhu", x: 702, y: 448, lines: ["TEL"], codes: ["TE23"], label: false },
  { name: "Katong Park", x: 736, y: 430, lines: ["TEL"], codes: ["TE24"], label: false },
  { name: "Tanjong Katong", x: 766, y: 414, lines: ["TEL"], codes: ["TE25"], label: false },
  { name: "Marine Parade", x: 796, y: 398, lines: ["TEL"], codes: ["TE26"], label: true, labelPos: "bottom" },
  { name: "Marine Terrace", x: 826, y: 384, lines: ["TEL"], codes: ["TE27"], label: false },
  { name: "Siglap", x: 850, y: 372, lines: ["TEL"], codes: ["TE28"], label: false },
  { name: "Bayshore", x: 868, y: 363, lines: ["TEL"], codes: ["TE29"], label: false },
  { name: "Bedok South", x: 878, y: 359, lines: ["TEL"], codes: ["TE30"], label: false },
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
      "Hume",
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

function getLabelOffset(pos: StationNode["labelPos"]): {
  dx: number;
  dy: number;
  anchor: "start" | "middle" | "end";
} {
  switch (pos) {
    case "left":
      return { dx: -10, dy: 3.5, anchor: "end" };
    case "right":
      return { dx: 10, dy: 3.5, anchor: "start" };
    case "top":
      return { dx: 0, dy: -11, anchor: "middle" };
    case "bottom":
      return { dx: 0, dy: 17, anchor: "middle" };
    case "top-left":
      return { dx: -8, dy: -9, anchor: "end" };
    case "bottom-right":
      return { dx: 8, dy: 14, anchor: "start" };
    default:
      return { dx: 0, dy: -11, anchor: "middle" };
  }
}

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

  // Interactive zoom & pan state
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const dragRef = useRef<{
    dragging: boolean;
    startX: number;
    startY: number;
    origPanX: number;
    origPanY: number;
  }>({ dragging: false, startX: 0, startY: 0, origPanX: 0, origPanY: 0 });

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

  const originNode = origin ? STATION_MAP.get(origin) ?? null : null;
  const destNode = destination ? STATION_MAP.get(destination) ?? null : null;
  const routeActive = Boolean(originNode && destNode);

  // Lines shared by origin or destination stay bright when a route is active
  const relevantLines = new Set<string>();
  if (routeActive && originNode && destNode) {
    originNode.lines.forEach((l) => relevantLines.add(l));
    destNode.lines.forEach((l) => relevantLines.add(l));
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

  const resetView = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };

  const inspectedNode = inspectedStation
    ? STATION_MAP.get(inspectedStation) ?? null
    : null;
  const hoveredNode = hoveredStation
    ? STATION_MAP.get(hoveredStation) ?? null
    : null;
  const activeInspectNode = hoveredNode ?? inspectedNode;
  const inspectedCrowd = inspectedNode
    ? crowdByStation.get(inspectedNode.name.toLowerCase()) ?? null
    : null;

  return (
    <section className="rounded-2xl border border-slate-800 bg-slate-900/65 p-4 flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="h-8 w-8 rounded-lg bg-slate-800 border border-slate-700 flex items-center justify-center text-cyan-400 shrink-0">
            <MapPin className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-white">
              Interactive Singapore MRT Map (LTA 2026)
            </h2>
            <p className="text-[11px] text-slate-400">
              Tap 2 stations for <span className="text-emerald-400 font-semibold">A</span> →{" "}
              <span className="text-blue-400 font-semibold">B</span> routing · Amber = ≤30m Delay · Red = Alert
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          {origin && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
              <Navigation className="h-3 w-3" />
              <strong className="text-emerald-400">A</strong> {origin}
              {destination ? (
                <>
                  {" → "}
                  <strong className="text-blue-400">B</strong> {destination}
                </>
              ) : (
                " → pick B"
              )}
            </span>
          )}
          {(origin || inspectedStation) && (
            <button
              type="button"
              onClick={resetSelection}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 cursor-pointer"
            >
              <RotateCcw className="h-3 w-3" />
              Clear
            </button>
          )}
        </div>
      </div>

      {/* Schematic SVG Map with Zoom/Pan Controls */}
      <div
        className="relative rounded-xl bg-[#0b0f19] border border-slate-800/90 overflow-hidden"
        onMouseDown={(e) => {
          if (zoom <= 1) return;
          dragRef.current = {
            dragging: true,
            startX: e.clientX,
            startY: e.clientY,
            origPanX: pan.x,
            origPanY: pan.y,
          };
        }}
        onMouseMove={(e) => {
          if (!dragRef.current.dragging) return;
          setPan({
            x: dragRef.current.origPanX + (e.clientX - dragRef.current.startX),
            y: dragRef.current.origPanY + (e.clientY - dragRef.current.startY),
          });
        }}
        onMouseUp={() => {
          dragRef.current.dragging = false;
        }}
        onMouseLeave={() => {
          dragRef.current.dragging = false;
        }}
      >
        {/* Map Zoom Controls Overlay */}
        <div className="absolute top-2.5 right-2.5 z-10 flex items-center gap-1 bg-slate-900/90 backdrop-blur-sm border border-slate-700/80 rounded-lg p-1 shadow-md">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(2.2, +(z + 0.3).toFixed(1)))}
            className="p-1.5 rounded hover:bg-slate-800 text-slate-300 hover:text-white cursor-pointer"
            title="Zoom in"
          >
            <ZoomIn className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              const next = Math.max(1, +(zoom - 0.3).toFixed(1));
              setZoom(next);
              if (next === 1) setPan({ x: 0, y: 0 });
            }}
            className="p-1.5 rounded hover:bg-slate-800 text-slate-300 hover:text-white cursor-pointer"
            title="Zoom out"
          >
            <ZoomOut className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={resetView}
            className="p-1.5 rounded hover:bg-slate-800 text-slate-300 hover:text-white cursor-pointer"
            title="Reset map view"
          >
            <Maximize2 className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Hover / Tap Station Code Pill */}
        {activeInspectNode && (
          <div className="absolute top-2.5 left-2.5 z-10 pointer-events-none flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-900/95 border border-slate-700/80 text-[11px] shadow-md">
            <span className="font-semibold text-white">
              {activeInspectNode.name}
            </span>
            <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-slate-800 text-cyan-300 border border-slate-700">
              {activeInspectNode.codes.join(" / ")}
            </span>
            {activeInspectNode.lrtBadge && (
              <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-slate-700/80 text-slate-200">
                + {activeInspectNode.lrtBadge} LRT
              </span>
            )}
          </div>
        )}

        <svg
          viewBox="0 0 1000 545"
          style={{
            transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
            transformOrigin: "center center",
          }}
          className={`w-full h-auto min-h-[280px] select-none transition-transform duration-150 ${
            zoom > 1 ? "cursor-grab active:cursor-grabbing" : ""
          }`}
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
                opacity="0.35"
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
            const isDimmed =
              routeActive && !relevantLines.has(baseCode) && !lineDisrupted;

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
                  strokeWidth={isDimmed ? "3.2" : "4.2"}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  opacity={isDimmed ? 0.25 : 0.92}
                />
              </g>
            );
          })}

          {/* Animated Directional Route Overlay (A -> B) */}
          {originNode && destNode && (
            <line
              x1={originNode.x}
              y1={originNode.y}
              x2={destNode.x}
              y2={destNode.y}
              stroke="#38BDF8"
              strokeWidth="3"
              strokeDasharray="7 5"
              strokeLinecap="round"
              opacity="0.9"
              className="animate-dash-flow pointer-events-none"
            />
          )}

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

            const { dx, dy, anchor } = getLabelOffset(station.labelPos);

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
                  {station.name} ({station.codes.join(" / ")})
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

                {/* Station Circle */}
                <circle
                  r={isInterchange ? 5.8 : 3.8}
                  fill={
                    isDisruptedNode
                      ? "#EF4444"
                      : crowdReport
                        ? "#F59E0B"
                        : "#0b0f19"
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
                  strokeWidth={isInterchange ? 2.2 : 1.5}
                  className="transition-transform group-hover:scale-125"
                />

                {/* Distinct A (Green) and B (Blue) Pins */}
                {isOrigin && (
                  <g transform="translate(0, -14)" className="pointer-events-none">
                    <circle r="8.5" fill="#10B981" stroke="#0b0f19" strokeWidth="2" />
                    <text
                      y="3.5"
                      textAnchor="middle"
                      fill="#052e16"
                      fontSize="10"
                      fontWeight="900"
                    >
                      A
                    </text>
                  </g>
                )}

                {isDest && (
                  <g transform="translate(0, -14)" className="pointer-events-none">
                    <circle r="8.5" fill="#3B82F6" stroke="#0b0f19" strokeWidth="2" />
                    <text
                      y="3.5"
                      textAnchor="middle"
                      fill="#FFFFFF"
                      fontSize="10"
                      fontWeight="900"
                    >
                      B
                    </text>
                  </g>
                )}

                {/* Station Label with Dark Halo Outline */}
                {showLabel && (
                  <text
                    x={dx}
                    y={dy}
                    textAnchor={anchor}
                    style={{
                      paintOrder: "stroke",
                      stroke: "#0b0f19",
                      strokeWidth: "3.8px",
                      strokeLinejoin: "round",
                    }}
                    fill={
                      isOrigin
                        ? "#34D399"
                        : isDest
                          ? "#60A5FA"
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
        <div className="rounded-xl bg-slate-950/80 border border-slate-800 px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-semibold text-white">
              {inspectedNode.name}
            </span>
            <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-slate-800 text-cyan-300 border border-slate-700">
              {inspectedNode.codes.join(" / ")}
            </span>
            {inspectedCrowd && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30">
                <Clock className="h-3 w-3" />+{inspectedCrowd.delay_minutes}m
                ({inspectedCrowd.remaining_minutes}m left)
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={() =>
              onReportDelayClick(inspectedNode.lines[0], inspectedNode.name)
            }
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-medium bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/35 transition-colors cursor-pointer"
          >
            <AlertTriangle className="h-3 w-3" />
            Report ≤30m Delay
          </button>
        </div>
      )}
    </section>
  );
}
