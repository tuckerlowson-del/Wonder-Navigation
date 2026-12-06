export const REPORT_TYPES = [
  { id: "accident", label: "Accident", ttlMin: 120, tone: "danger" },
  { id: "jam", label: "Heavy traffic", ttlMin: 45, tone: "warn" },
  { id: "closure", label: "Road closed", ttlMin: 720, tone: "danger" },
  { id: "breakdown", label: "Stopped vehicle", ttlMin: 90, tone: "warn" },
  { id: "hazard", label: "Hazard", ttlMin: 240, tone: "warn" },
  { id: "pothole", label: "Pothole", ttlMin: 10080, tone: "info" },
  { id: "works", label: "Roadworks", ttlMin: 2880, tone: "warn" },
  { id: "flood", label: "Flood water", ttlMin: 360, tone: "danger" },
  { id: "tree", label: "Fallen tree", ttlMin: 720, tone: "warn" },
  { id: "signal", label: "Signal problem", ttlMin: 180, tone: "warn" },
  { id: "police", label: "Police", ttlMin: 30, tone: "info" },
  { id: "animal", label: "Animal on road", ttlMin: 45, tone: "danger" },
  { id: "conditions", label: "Dangerous conditions", ttlMin: 180, tone: "danger" },
] as const;

export type ReportId = (typeof REPORT_TYPES)[number]["id"];
export type ReportTone = (typeof REPORT_TYPES)[number]["tone"];

export const MAP_STYLES = [
  { id: "realistic", label: "Realistic 3D", hint: "Streets, buildings, tilt", url: "https://tiles.openfreemap.org/styles/liberty", mode: "vector", pitch: 58 },
  { id: "dark", label: "Dark automotive", hint: "Night instrument cluster", url: "https://tiles.openfreemap.org/styles/dark", mode: "vector", pitch: 55 },
  { id: "satellite", label: "Satellite", hint: "Esri world imagery", url: "", mode: "satellite", pitch: 0 },
  { id: "hybrid", label: "Hybrid", hint: "Imagery plus road names", url: "https://tiles.openfreemap.org/styles/liberty", mode: "hybrid", pitch: 48 },
  { id: "minimal", label: "Minimalist", hint: "Quiet and flat", url: "https://tiles.openfreemap.org/styles/positron", mode: "vector", pitch: 0 },
  { id: "night", label: "Night driving", hint: "Dim roads, less glare", url: "https://tiles.openfreemap.org/styles/fiord", mode: "vector", pitch: 56 },
  { id: "terrain", label: "Terrain", hint: "Elevation exaggerated", url: "https://tiles.openfreemap.org/styles/liberty", mode: "vector", pitch: 50 },
  { id: "classic", label: "Classic", hint: "Bright paper map", url: "https://tiles.openfreemap.org/styles/bright", mode: "vector", pitch: 35 },
] as const;

export type MapStyleId = (typeof MAP_STYLES)[number]["id"];
export type RouteColor = "amber" | "ice" | "mint" | "coral";
export type CameraMode = "auto" | "city" | "highway";
export type VehicleType = "car" | "motorcycle" | "truck" | "bus" | "ev";
export type SheetId =
  | "menu" | "search" | "routes" | "place" | "report" | "traffic" | "incident"
  | "saved" | "history" | "driver" | "vehicles" | "assistant" | "offline"
  | "map" | "audio" | "nav" | "premium" | "alerts" | "privacy" | "help" | "timeline";

export type Place = {
  id: string;
  name: string;
  address: string;
  lng: number;
  lat: number;
  kind: string;
  label?: "Home" | "Work";
};

export type Vehicle = {
  id: string;
  name: string;
  type: VehicleType;
  consumptionPer100: number | null;
  batteryKwh: number | null;
  soc: number | null;
};

export type Settings = {
  theme: "dark" | "light";
  mapStyle: MapStyleId;
  routeColor: RouteColor;
  buildings: boolean;
  terrain: boolean;
  voiceEnabled: boolean;
  voiceDetail: "short" | "full";
  voiceRate: number;
  voiceVolume: number;
  voiceLang: "en" | "af";
  sfxEnabled: boolean;
  sfxVolume: number;
  avoidTolls: boolean;
  units: "km" | "mi";
  camera: CameraMode;
};

export type Fix = {
  lng: number;
  lat: number;
  accuracy: number;
  heading: number | null;
  speedMps: number | null;
  at: number;
  source: "gps" | "preview";
};

export type Step = {
  type: string;
  modifier: string | null;
  exit: number | null;
  location: [number, number];
  name: string;
  ref: string | null;
  distance: number;
  duration: number;
};

export type RouteOption = {
  id: string;
  label: "Fastest" | "Shortest" | "Alternative";
  distance: number;
  duration: number;
  summary: string;
  geometry: [number, number][];
  steps: Step[];
  maxspeeds: Array<number | null>;
};

export type NavSession = {
  id: string;
  destination: Place;
  originLabel: string;
  routes: RouteOption[];
  selectedId: string;
  phase: "choose" | "drive" | "arrived";
  preview: boolean;
  revision: number;
  tollNote: string | null;
  startedAt: number | null;
};

export type Incident = {
  id: string;
  category: ReportId;
  lat: number;
  lng: number;
  note: string;
  confirmations: number;
  disputes: number;
  createdAt: string;
  expiresAt: string;
};

export type HistoryItem = {
  id: string;
  name: string;
  address: string;
  lng: number;
  lat: number;
  at: number;
  distanceM: number | null;
  durationS: number | null;
  completed: boolean;
};

export type AlertItem = { id: string; at: number; title: string; body: string; tone: "info" | "warn" };
export type ChatLine = { role: "user" | "app"; text: string };
export type GpsStatus = "unknown" | "live" | "denied" | "unavailable" | "unsupported";
export type ViewState = { lng: number; lat: number; zoom: number; bearing: number; pitch: number };
export type WeatherNow = { tempC: number; label: string; precipMm: number; windKmh: number };

export const DEFAULT_SETTINGS: Settings = {
  theme: "dark",
  mapStyle: "realistic",
  routeColor: "amber",
  buildings: true,
  terrain: false,
  voiceEnabled: true,
  voiceDetail: "full",
  voiceRate: 1,
  voiceVolume: 1,
  voiceLang: "en",
  sfxEnabled: true,
  sfxVolume: 0.7,
  avoidTolls: false,
  units: "km",
  camera: "auto",
};

export function reportMeta(id: string) {
  return REPORT_TYPES.find((item) => item.id === id) ?? null;
}
