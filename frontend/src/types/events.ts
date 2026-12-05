export interface TrainDisruption {
  line_code: string;
  direction?: string;
  affected_stations: string[];
  free_public_bus?: string;
  free_mrt_shuttle?: string;
  message: string;
  source?: string;
  created_at?: string;
}

export interface LocalizedDelayReport {
  id: string;
  line_code: string;
  station_name: string;
  delay_minutes: number;
  remaining_minutes: number;
  confirm_count?: number;
  note: string;
  created_at: string;
  expires_at: string;
}

export interface LocalizedDelaysResult {
  accepted?: boolean;
  error?: string;
  report?: LocalizedDelayReport;
  reports: LocalizedDelayReport[];
  count?: number;
  max_delay_minutes?: number;
  checked_at: string;
}

export interface TrainDisruptionState {
  status: "normal" | "disrupted";
  disruptions: TrainDisruption[];
  localized_delays?: LocalizedDelayReport[];
  simulated_count: number;
  live_count?: number;
  crowd_report_count?: number;
  checked_at: string;
  warning?: string;
}

export interface RouteLeg {
  mode: string;
  route: string;
  from_name: string;
  to_name: string;
  stop_code: string | null;
  duration_mins: number;
  distance_m: number;
}

export interface RouteItinerary {
  duration_mins: number;
  walk_distance_m: number;
  transfers: number;
  boarding_stop_codes: string[];
  legs: RouteLeg[];
}

export interface AlternativeRouteResult {
  origin: string;
  destination: string;
  mode: string;
  queried_at?: string;
  recommended: RouteItinerary | null;
  itineraries: RouteItinerary[];
  error?: string;
}

export type BusLoadCode = "SEA" | "SDA" | "LSD" | string;

export interface BusArrivalSlot {
  eta_minutes: number | null;
  estimated_arrival: string;
  load_code: BusLoadCode;
  load_label: string;
  type: string;
  feature: string;
}

export interface BusServiceArrival {
  service_no: string;
  operator: string;
  arrivals: BusArrivalSlot[];
}

export interface BusArrivalsResult {
  bus_stop_code: string;
  resolved_from?: string;
  services: BusServiceArrival[];
  checked_at: string;
  error?: string;
}

export interface WeatherForecastResult {
  requested_area?: string;
  planning_area: string;
  forecast: string;
  valid_period?: {
    start?: string;
    end?: string;
    text?: string;
  };
  checked_at?: string;
  note?: string;
  error?: string;
}

export type ToolUpdateEvent =
  | {
      type: "ui_update";
      tool:
        | "check_train_disruptions"
        | "simulate_disruption"
        | "clear_disruption_simulation";
      data: TrainDisruptionState;
    }
  | {
      type: "ui_update";
      tool: "get_alternative_route";
      data: AlternativeRouteResult;
    }
  | {
      type: "ui_update";
      tool: "get_bus_arrivals";
      data: BusArrivalsResult;
    }
  | {
      type: "ui_update";
      tool: "check_weather";
      data: WeatherForecastResult;
    }
  | {
      type: "ui_update";
      tool: "report_localized_delay" | "get_localized_delays";
      data: LocalizedDelaysResult;
    };

export type ServerEvent =
  | ToolUpdateEvent
  | { type: "tool_start"; tool: string }
  | { type: "clear_audio" }
  | { type: "session_ready"; model: string }
  | { type: "transcript"; role: "user" | "assistant"; text: string }
  | { type: "error"; message: string };

export type ClientControlEvent =
  | {
      type: "simulate";
      line_code: string;
      affected_stations: string[];
      message: string;
    }
  | { type: "clear_simulation" }
  | { type: "audio_stream_end" }
  | { type: "text"; text: string };
