import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type {
  AlertItem, ChatLine, Fix, GpsStatus, HistoryItem, Incident, NavSession, Place, Settings, SheetId, Vehicle, ViewState, WeatherNow,
} from "@/lib/nav/types";
import { DEFAULT_SETTINGS } from "@/lib/nav/types";

const memoryStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
const defaultVehicle: Vehicle = { id: "veh-car", name: "My car", type: "car", consumptionPer100: null, batteryKwh: null, soc: null };
let noticeTimer = 0;

export type NavState = {
  settings: Settings;
  profileName: string;
  vehicles: Vehicle[];
  activeVehicleId: string;
  places: Place[];
  history: HistoryItem[];
  alerts: AlertItem[];
  chat: ChatLine[];
  onboarded: boolean;
  hydrated: boolean;
  offlineMeta: { id: string; name: string; tiles: number; at: number }[];
  sheet: SheetId | null;
  fix: Fix | null;
  pin: { lng: number; lat: number } | null;
  gpsStatus: GpsStatus;
  view: ViewState;
  roadName: string | null;
  weather: WeatherNow | null;
  notice: string | null;
  mapError: string | null;
  place: Place | null;
  incidents: Incident[];
  incidentId: string | null;
  session: NavSession | null;
  follow: boolean;
  patchSettings: (patch: Partial<Settings>) => void;
  setProfileName: (name: string) => void;
  setSheet: (sheet: SheetId | null) => void;
  flash: (notice: string) => void;
  setFix: (fix: Fix | null) => void;
  setGpsStatus: (status: GpsStatus) => void;
  setView: (view: ViewState) => void;
  setRoadName: (name: string | null) => void;
  setWeather: (weather: WeatherNow | null) => void;
  setMapError: (error: string | null) => void;
  setPin: (pin: { lng: number; lat: number } | null) => void;
  setPlace: (place: Place | null) => void;
  savePlace: (place: Place, label?: "Home" | "Work") => void;
  removePlace: (id: string) => void;
  setIncidents: (incidents: Incident[]) => void;
  openIncident: (id: string | null) => void;
  setSession: (session: NavSession | null) => void;
  updateSession: (session: NavSession) => void;
  selectRoute: (id: string) => void;
  startDrive: (preview: boolean) => void;
  arrive: () => void;
  endDrive: () => void;
  setFollow: (follow: boolean) => void;
  pushAlert: (alert: Omit<AlertItem, "id" | "at">) => void;
  clearAlerts: () => void;
  clearHistory: () => void;
  clearPlaces: () => void;
  pushChat: (line: ChatLine) => void;
  clearChat: () => void;
  upsertVehicle: (vehicle: Vehicle) => void;
  removeVehicle: (id: string) => void;
  setActiveVehicle: (id: string) => void;
  markOnboarded: () => void;
  setHydrated: (hydrated: boolean) => void;
  rememberOffline: (meta: { id: string; name: string; tiles: number }) => void;
  origin: () => { lng: number; lat: number; label: string } | null;
  activeVehicle: () => Vehicle;
};

export const useNav = create<NavState>()(
  persist(
    (set, get) => ({
      settings: DEFAULT_SETTINGS,
      profileName: "",
      vehicles: [defaultVehicle],
      activeVehicleId: defaultVehicle.id,
      places: [],
      history: [],
      alerts: [],
      chat: [],
      onboarded: false,
      hydrated: false,
      offlineMeta: [],
      sheet: null,
      fix: null,
      pin: null,
      gpsStatus: "unknown",
      view: { lng: 28.0524, lat: -26.109, zoom: 1.7, bearing: 0, pitch: 0 },
      roadName: null,
      weather: null,
      notice: null,
      mapError: null,
      place: null,
      incidents: [],
      incidentId: null,
      session: null,
      follow: true,
      patchSettings: (patch) => set({ settings: { ...get().settings, ...patch } }),
      setProfileName: (profileName) => set({ profileName: profileName.slice(0, 40) }),
      setSheet: (sheet) => set({ sheet }),
      flash: (notice) => {
        set({ notice });
        window.clearTimeout(noticeTimer);
        noticeTimer = window.setTimeout(() => set({ notice: null }), 3600);
      },
      setFix: (fix) => set({ fix }),
      setGpsStatus: (gpsStatus) => set({ gpsStatus }),
      setView: (view) => set({ view }),
      setRoadName: (roadName) => set({ roadName }),
      setWeather: (weather) => set({ weather }),
      setMapError: (mapError) => set({ mapError }),
      setPin: (pin) => set({ pin }),
      setPlace: (place) => set({ place, sheet: place ? "place" : get().sheet }),
      savePlace: (place, label) => {
        const places = get().places.filter((item) => item.id !== place.id && !(label && item.label === label));
        places.unshift({ ...place, label: label ?? place.label });
        set({ places: places.slice(0, 40) });
      },
      removePlace: (id) => set({ places: get().places.filter((item) => item.id !== id) }),
      setIncidents: (incidents) => set({ incidents }),
      openIncident: (incidentId) => set({ incidentId, sheet: incidentId ? "incident" : get().sheet }),
      setSession: (session) => set({ session, sheet: session ? "routes" : null, follow: true }),
      updateSession: (session) => set({ session }),
      selectRoute: (selectedId) => {
        const session = get().session;
        if (session) set({ session: { ...session, selectedId } });
      },
      startDrive: (preview) => {
        const session = get().session;
        if (!session) return;
        set({ session: { ...session, phase: "drive", preview, startedAt: Date.now() }, sheet: null, follow: true });
      },
      arrive: () => {
        const session = get().session;
        if (!session || session.phase === "arrived") return;
        const route = session.routes.find((item) => item.id === session.selectedId);
        const history: HistoryItem = {
          id: session.id,
          name: session.destination.name,
          address: session.destination.address,
          lng: session.destination.lng,
          lat: session.destination.lat,
          at: Date.now(),
          distanceM: route?.distance ?? null,
          durationS: route?.duration ?? null,
          completed: true,
        };
        set({
          session: { ...session, phase: "arrived", preview: false },
          history: [history, ...get().history.filter((item) => item.id !== history.id)].slice(0, 30),
        });
      },
      endDrive: () => {
        const session = get().session;
        if (session && session.phase === "drive") {
          set({
            history: [{
              id: `${session.id}-end`,
              name: session.destination.name,
              address: session.destination.address,
              lng: session.destination.lng,
              lat: session.destination.lat,
              at: Date.now(),
              distanceM: null,
              durationS: null,
              completed: false,
            }, ...get().history].slice(0, 30),
          });
        }
        set({ session: null, sheet: null, follow: true });
      },
      setFollow: (follow) => set({ follow }),
      pushAlert: (alert) => set({ alerts: [{ ...alert, id: crypto.randomUUID(), at: Date.now() }, ...get().alerts].slice(0, 40) }),
      clearAlerts: () => set({ alerts: [] }),
      clearHistory: () => set({ history: [] }),
      clearPlaces: () => set({ places: [] }),
      pushChat: (line) => set({ chat: [...get().chat, line].slice(-24) }),
      clearChat: () => set({ chat: [] }),
      upsertVehicle: (vehicle) => {
        const vehicles = get().vehicles.some((item) => item.id === vehicle.id)
          ? get().vehicles.map((item) => (item.id === vehicle.id ? vehicle : item))
          : [...get().vehicles, vehicle];
        set({ vehicles, activeVehicleId: vehicle.id });
      },
      removeVehicle: (id) => {
        const vehicles = get().vehicles.filter((item) => item.id !== id);
        const next = vehicles.length ? vehicles : [defaultVehicle];
        set({ vehicles: next, activeVehicleId: get().activeVehicleId === id ? next[0].id : get().activeVehicleId });
      },
      setActiveVehicle: (activeVehicleId) => set({ activeVehicleId }),
      markOnboarded: () => set({ onboarded: true }),
      setHydrated: (hydrated) => set({ hydrated }),
      rememberOffline: (meta) => set({ offlineMeta: [{ ...meta, at: Date.now() }, ...get().offlineMeta.filter((item) => item.id !== meta.id)] }),
      origin: () => {
        const { fix, pin } = get();
        if (fix?.source === "gps") return { lng: fix.lng, lat: fix.lat, label: "Your GPS location" };
        if (pin) return { lng: pin.lng, lat: pin.lat, label: "Dropped pin" };
        return null;
      },
      activeVehicle: () => get().vehicles.find((item) => item.id === get().activeVehicleId) ?? get().vehicles[0] ?? defaultVehicle,
    }),
    {
      name: "meridian-nav",
      version: 1,
      skipHydration: true,
      storage: createJSONStorage(() => (typeof window === "undefined" ? memoryStorage : window.localStorage)),
      partialize: (state) => ({
        settings: state.settings,
        profileName: state.profileName,
        vehicles: state.vehicles,
        activeVehicleId: state.activeVehicleId,
        places: state.places,
        history: state.history,
        alerts: state.alerts,
        onboarded: state.onboarded,
        offlineMeta: state.offlineMeta,
      }),
    },
  ),
);
