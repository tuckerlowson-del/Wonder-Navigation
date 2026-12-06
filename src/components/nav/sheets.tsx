import { useEffect, useState } from "react";
import {
  Bookmark,
  Bell,
  Car,
  CircleHelp,
  Clock,
  Download,
  Flag,
  Map as MapIcon,
  Navigation,
  Route,
  Search,
  Shield,
  TriangleAlert,
  UserRound,
  Volume2,
  X,
  AudioLines,
  Gem,
} from "lucide-react";
import { distanceFromHere, energyFor, handleUtterance, routeTo, searchQuery, submitReport, voteIncident, type SearchHit } from "@/lib/nav/client-actions";
import { fitLines } from "@/lib/nav/bridge";
import { formatDistance, formatDuration, formatEta, relativeTime, routeProgress, stepCursor } from "@/lib/nav/geo";
import { instruction } from "@/lib/nav/phrases";
import { downloadRegion, REGIONS } from "@/lib/nav/offline";
import { playSound } from "@/lib/nav/sounds";
import { speak, voiceSupported } from "@/lib/nav/speech";
import { useNav } from "@/lib/nav/store";
import { MAP_STYLES, REPORT_TYPES, reportMeta, type CameraMode, type MapStyleId, type Place, type ReportId, type SheetId, type Vehicle, type VehicleType } from "@/lib/nav/types";

const TITLES: Record<SheetId, string> = {
  menu: "Menu",
  search: "Search",
  routes: "Routes",
  place: "Place",
  report: "Report",
  traffic: "Reports",
  incident: "Report",
  saved: "Saved places",
  history: "History",
  driver: "Driver",
  vehicles: "Vehicles",
  assistant: "Copilot",
  offline: "Offline maps",
  map: "Map",
  audio: "Audio",
  nav: "Navigation",
  premium: "Premium",
  alerts: "Notices",
  privacy: "Privacy",
  help: "Help",
  timeline: "Journey",
};

function CloseBtn() {
  return (
    <button
      type="button"
      aria-label="Close"
      onClick={() => useNav.getState().setSheet(null)}
      className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-border text-fg"
    >
      <X size={18} />
    </button>
  );
}

function RowBtn({ label, detail, onClick }: { label: string; detail?: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="flex w-full items-center justify-between gap-3 rounded-lg border border-border bg-bg px-3 py-3 text-left">
      <span>
        <span className="block text-sm font-medium text-fg">{label}</span>
        {detail ? <span className="mt-0.5 block text-xs text-muted">{detail}</span> : null}
      </span>
    </button>
  );
}

function Solid({ children, onClick, disabled }: { children: string; onClick: () => void; disabled?: boolean }) {
  return (
    <button type="button" disabled={disabled} onClick={onClick} className="h-11 w-full rounded-lg bg-primary text-sm font-medium text-primary-fg disabled:opacity-50">
      {children}
    </button>
  );
}

function Ghost({ children, onClick }: { children: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="h-11 w-full rounded-lg border border-border bg-bg text-sm font-medium text-fg">
      {children}
    </button>
  );
}

function Toggle({ on, label, detail, onChange }: { on: boolean; label: string; detail?: string; onChange: (next: boolean) => void }) {
  return (
    <button type="button" role="switch" aria-checked={on} onClick={() => onChange(!on)} className="flex w-full items-center justify-between gap-3 rounded-lg border border-border bg-bg px-3 py-3 text-left">
      <span>
        <span className="block text-sm text-fg">{label}</span>
        {detail ? <span className="mt-0.5 block text-xs text-muted">{detail}</span> : null}
      </span>
      <span className={`relative h-6 w-11 shrink-0 rounded-full p-0.5 ${on ? "bg-info" : "bg-border"}`}>
        <span className={`block h-5 w-5 rounded-full bg-surface transition-transform ${on ? "translate-x-5" : ""}`} />
      </span>
    </button>
  );
}

function hitPlace(hit: SearchHit): Place {
  return { id: hit.id, name: hit.name, address: hit.address, lng: hit.lng, lat: hit.lat, kind: hit.kind };
}

function SearchSheet() {
  const [q, setQ] = useState("");
  const [mode, setMode] = useState<"near" | "world" | "route">("near");
  const [hits, setHits] = useState<SearchHit[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const places = useNav((s) => s.places);
  const history = useNav((s) => s.history);
  const session = useNav((s) => s.session);

  async function run(query: string, next = mode) {
    const text = query.trim();
    if (text.length < 2) {
      setError("Type at least two characters.");
      return;
    }
    setPending(true);
    setError(null);
    const result = await searchQuery(text, next);
    setPending(false);
    if (!result.ok) {
      setHits([]);
      setError(result.error);
      return;
    }
    setHits(result.hits);
    if (result.hits.length === 0) setError("No OpenStreetMap match for that search.");
  }

  const cats = [
    ["Fuel", "fuel station"],
    ["Charge", "charging station"],
    ["Food", "restaurant"],
    ["Hospital", "hospital"],
    ["Parking", "parking"],
    ["Airport", "airport"],
  ] as const;

  return (
    <div className="flex flex-col gap-3">
      <form
        className="flex gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          void run(q);
        }}
      >
        <input
          value={q}
          onChange={(event) => setQ(event.target.value)}
          placeholder="Street, city, or place"
          aria-label="Search"
          className="h-11 min-w-0 flex-1 rounded-lg border border-border bg-bg px-3 text-base text-fg"
        />
        <button type="submit" className="h-11 rounded-lg bg-primary px-4 text-sm font-medium text-primary-fg">
          Go
        </button>
      </form>
      <div className="flex gap-2">
        {(["near", "world", "route"] as const).map((item) => (
          <button
            key={item}
            type="button"
            disabled={item === "route" && !session}
            onClick={() => setMode(item)}
            className={`h-9 flex-1 rounded-full border text-xs ${mode === item ? "border-info bg-bg text-fg" : "border-border text-muted"} disabled:opacity-40`}
          >
            {item === "near" ? "Nearby" : item === "world" ? "Worldwide" : "On route"}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        {cats.map(([label, query]) => (
          <button key={label} type="button" onClick={() => { setQ(query); void run(query, "near"); }} className="h-9 rounded-full border border-border px-3 text-xs text-fg">
            {label}
          </button>
        ))}
      </div>
      {pending ? <p className="text-sm text-muted">Searching OpenStreetMap…</p> : null}
      {error ? <p className="text-sm text-danger">{error}</p> : null}
      <div className="flex flex-col gap-2">
        {hits.map((hit) => (
          <RowBtn key={hit.id} label={hit.name} detail={hit.address} onClick={() => useNav.getState().setPlace(hitPlace(hit))} />
        ))}
      </div>
      {places.filter((place) => place.label).length > 0 ? (
        <div className="flex flex-col gap-2">
          <p className="text-xs tracking-wide text-muted uppercase">Saved</p>
          {places.filter((place) => place.label).map((place) => (
            <RowBtn key={place.id} label={`${place.label}: ${place.name}`} detail={place.address} onClick={() => useNav.getState().setPlace(place)} />
          ))}
        </div>
      ) : null}
      {history.length > 0 ? (
        <div className="flex flex-col gap-2">
          <p className="text-xs tracking-wide text-muted uppercase">Recent</p>
          {history.slice(0, 5).map((item) => (
            <RowBtn
              key={item.id}
              label={item.name}
              detail={item.address}
              onClick={() => useNav.getState().setPlace({ id: item.id, name: item.name, address: item.address, lng: item.lng, lat: item.lat, kind: "history" })}
            />
          ))}
        </div>
      ) : null}
    </div>
  );
}

function PlaceSheet() {
  const place = useNav((s) => s.place);
  const units = useNav((s) => s.settings.units);
  if (!place) return <p className="text-sm text-muted">No place selected.</p>;
  const distance = distanceFromHere(place.lng, place.lat);
  return (
    <div className="flex flex-col gap-3">
      <div>
        <p className="text-lg font-medium text-fg">{place.name}</p>
        <p className="mt-1 text-sm text-muted">{place.address}</p>
        <p className="mt-2 text-xs text-subtle">
          {place.kind}
          {distance != null ? ` · ${formatDistance(distance, units)} away` : ""} · {place.lat.toFixed(5)}, {place.lng.toFixed(5)}
        </p>
      </div>
      <Solid onClick={() => void routeTo(place)}>Directions</Solid>
      <Ghost onClick={() => { useNav.getState().savePlace(place); useNav.getState().flash("Saved on this device."); }}>Save</Ghost>
      <div className="grid grid-cols-2 gap-2">
        <Ghost onClick={() => { useNav.getState().savePlace(place, "Home"); useNav.getState().flash("Home saved on this device."); }}>Set home</Ghost>
        <Ghost onClick={() => { useNav.getState().savePlace(place, "Work"); useNav.getState().flash("Work saved on this device."); }}>Set work</Ghost>
      </div>
    </div>
  );
}

function RoutesSheet() {
  const session = useNav((s) => s.session);
  const units = useNav((s) => s.settings.units);
  const gps = useNav((s) => s.gpsStatus);
  const selectRoute = useNav((s) => s.selectRoute);
  const startDrive = useNav((s) => s.startDrive);
  const endDrive = useNav((s) => s.endDrive);
  const settings = useNav((s) => s.settings);
  if (!session) return <p className="text-sm text-muted">No route yet.</p>;
  const selected = session.routes.find((route) => route.id === session.selectedId) ?? session.routes[0];
  const energy = selected ? energyFor(selected.distance) : null;
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-muted">
        To {session.destination.name}. From {session.originLabel}. Times are typical OpenStreetMap speeds, not live traffic.
      </p>
      {session.routes.map((route) => (
        <button
          key={route.id}
          type="button"
          onClick={() => {
            selectRoute(route.id);
            fitLines([route.geometry]);
          }}
          className={`rounded-lg border px-3 py-3 text-left ${route.id === session.selectedId ? "border-info bg-bg" : "border-border"}`}
        >
          <span className="flex items-baseline justify-between gap-3">
            <span className="text-sm font-medium text-fg">{route.label}</span>
            <span className="font-mono text-sm tabular-nums">{formatDuration(route.duration)}</span>
          </span>
          <span className="mt-1 block text-xs text-muted">
            {formatDistance(route.distance, units)} · arrive {formatEta(route.duration)}
            {route.summary ? ` · ${route.summary}` : ""}
          </span>
          {route.label === "Shortest" ? <span className="mt-1 block text-xs text-subtle">Shorter distance. Not a measured fuel model.</span> : null}
        </button>
      ))}
      {session.tollNote ? <p className="text-xs text-muted">{session.tollNote}</p> : null}
      {selected && selected.steps.length > 0 ? (
        <ol className="flex flex-col gap-2">
          {selected.steps.filter((step) => step.type !== "depart").slice(0, 6).map((step, index) => (
            <li key={`${step.type}-${index}`} className="border-t border-border pt-2 text-sm text-fg">
              <span className="font-mono text-xs text-muted tabular-nums">{formatDistance(step.distance, units)}</span>
              <span className="mt-0.5 block">{instruction(step, "short", settings.voiceLang, null, units)}</span>
            </li>
          ))}
        </ol>
      ) : null}
      {energy ? (
        <p className="text-xs text-muted">
          About {energy.kwh.toFixed(1)} kWh from the consumption figure on your EV
          {energy.soc != null ? `, ending near ${Math.max(0, Math.round(energy.soc))}% if the charge you entered is right` : ""}. Not a live battery reading. Charger availability is not known.
        </p>
      ) : null}
      <p className="text-xs text-subtle">The public router uses the car network. Truck, bus, and motorcycle restrictions are not applied.</p>
      <Ghost onClick={() => useNav.getState().setSheet("timeline")}>Journey timeline</Ghost>
      {gps === "live" ? (
        <Solid
          onClick={() => {
            playSound("launch", settings.sfxEnabled, settings.sfxVolume);
            startDrive(false);
          }}
        >
          Start with GPS
        </Solid>
      ) : (
        <Solid
          onClick={() => {
            playSound("launch", settings.sfxEnabled, settings.sfxVolume);
            startDrive(true);
          }}
        >
          Preview along the route
        </Solid>
      )}
      {gps === "live" ? (
        <Ghost
          onClick={() => {
            playSound("launch", settings.sfxEnabled, settings.sfxVolume);
            startDrive(true);
          }}
        >
          Preview along the route
        </Ghost>
      ) : (
        <p className="text-xs text-muted">GPS is not live, so this plays the calculated line. It is not a trip, and it will not use your location.</p>
      )}
      <button type="button" onClick={() => endDrive()} className="h-11 text-sm text-muted">
        Clear routes
      </button>
    </div>
  );
}

function ReportSheet() {
  const [category, setCategory] = useState<ReportId>("hazard");
  const [note, setNote] = useState("");
  const [pending, setPending] = useState(false);
  const fix = useNav((s) => s.fix);
  const pin = useNav((s) => s.pin);
  const where = fix?.source === "gps" ? "Your GPS position" : pin ? "The start pin" : "The centre of the map";
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-muted">{where} will be stored with this report. It expires on its own. Do not add phone numbers.</p>
      <div className="grid grid-cols-2 gap-2">
        {REPORT_TYPES.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setCategory(item.id)}
            className={`h-11 rounded-lg border px-2 text-left text-xs ${category === item.id ? "border-info bg-bg text-fg" : "border-border text-muted"}`}
          >
            {item.label}
          </button>
        ))}
      </div>
      <textarea
        value={note}
        onChange={(event) => setNote(event.target.value)}
        maxLength={140}
        placeholder="Optional detail"
        aria-label="Report detail"
        className="h-20 resize-none rounded-lg border border-border bg-bg px-3 py-2 text-base text-fg"
      />
      <Solid
        disabled={pending}
        onClick={() => {
          setPending(true);
          void submitReport(category, note).finally(() => setPending(false));
        }}
      >
        {pending ? "Sending…" : "Submit report"}
      </Solid>
    </div>
  );
}

function TrafficSheet() {
  const incidents = useNav((s) => s.incidents);
  const zoom = useNav((s) => s.view.zoom);
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-muted">These are community submissions in the current map view. They are not a live traffic feed, and a report is not a verified closure.</p>
      {zoom < 10 ? <p className="text-sm text-muted">Zoom closer. Reports load for a few kilometres at a time, not the whole planet.</p> : null}
      {incidents.length === 0 ? <p className="text-sm text-muted">No active reports in this view.</p> : null}
      {incidents.map((incident) => {
        const meta = reportMeta(incident.category);
        return (
          <RowBtn
            key={incident.id}
            label={meta?.label ?? incident.category}
            detail={`${relativeTime(incident.createdAt)} · ${incident.confirmations} confirm · ${incident.disputes} dispute${incident.note ? ` · ${incident.note}` : ""}`}
            onClick={() => useNav.getState().openIncident(incident.id)}
          />
        );
      })}
    </div>
  );
}

function IncidentSheet() {
  const id = useNav((s) => s.incidentId);
  const incident = useNav((s) => s.incidents.find((item) => item.id === id) ?? null);
  if (!incident) return <p className="text-sm text-muted">That report is no longer in view.</p>;
  const meta = reportMeta(incident.category);
  return (
    <div className="flex flex-col gap-3">
      <p className="text-lg font-medium">{meta?.label ?? incident.category}</p>
      <p className="text-sm text-muted">{incident.note || "No description."}</p>
      <p className="text-xs text-subtle">
        Reported {relativeTime(incident.createdAt)}. Visible until {new Date(incident.expiresAt).toLocaleString()}. {incident.confirmations} confirmation{incident.confirmations === 1 ? "" : "s"}, {incident.disputes} dispute{incident.disputes === 1 ? "" : "s"}.
      </p>
      <p className="text-xs text-subtle">{incident.lat.toFixed(5)}, {incident.lng.toFixed(5)}. Unverified.</p>
      <Solid onClick={() => void voteIncident(incident.id, "confirm")}>Still there</Solid>
      <Ghost onClick={() => void voteIncident(incident.id, "dispute")}>Not there</Ghost>
    </div>
  );
}

function SavedSheet() {
  const places = useNav((s) => s.places);
  const units = useNav((s) => s.settings.units);
  if (places.length === 0) return <p className="text-sm text-muted">Nothing saved yet. Search for a place, then save it.</p>;
  return (
    <div className="flex flex-col gap-2">
      {places.map((place) => {
        const distance = distanceFromHere(place.lng, place.lat);
        return (
          <div key={place.id} className="rounded-lg border border-border bg-bg px-3 py-3">
            <button type="button" className="w-full text-left" onClick={() => useNav.getState().setPlace(place)}>
              <span className="block text-sm font-medium">{place.label ? `${place.label} · ` : ""}{place.name}</span>
              <span className="mt-0.5 block text-xs text-muted">{place.address}{distance != null ? ` · ${formatDistance(distance, units)}` : ""}</span>
            </button>
            <button type="button" className="mt-2 text-xs text-muted" onClick={() => useNav.getState().removePlace(place.id)}>
              Remove
            </button>
          </div>
        );
      })}
    </div>
  );
}

function HistorySheet() {
  const history = useNav((s) => s.history);
  const units = useNav((s) => s.settings.units);
  if (history.length === 0) return <p className="text-sm text-muted">Finished and cancelled drives on this device show up here.</p>;
  return (
    <div className="flex flex-col gap-2">
      {history.map((item) => (
        <RowBtn
          key={item.id}
          label={item.name}
          detail={`${item.completed ? "Completed" : "Ended early"} · ${new Date(item.at).toLocaleString()} · ${item.distanceM != null ? formatDistance(item.distanceM, units) : "distance unknown"}`}
          onClick={() => useNav.getState().setPlace({ id: item.id, name: item.name, address: item.address, lng: item.lng, lat: item.lat, kind: "history" })}
        />
      ))}
      <Ghost onClick={() => useNav.getState().clearHistory()}>Clear history</Ghost>
    </div>
  );
}

function DriverSheet() {
  const name = useNav((s) => s.profileName);
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-muted">This name stays in the browser on this device. There is no account and nothing is uploaded.</p>
      <label className="text-xs text-muted" htmlFor="driver-name">Name</label>
      <input
        id="driver-name"
        value={name}
        maxLength={40}
        onChange={(event) => useNav.getState().setProfileName(event.target.value)}
        placeholder="Your name"
        className="h-11 rounded-lg border border-border bg-bg px-3 text-base text-fg"
      />
    </div>
  );
}

const VEHICLE_TYPES: { id: VehicleType; label: string }[] = [
  { id: "car", label: "Car" },
  { id: "motorcycle", label: "Motorcycle" },
  { id: "truck", label: "Truck" },
  { id: "bus", label: "Bus" },
  { id: "ev", label: "Electric" },
];

function VehiclesSheet() {
  const vehicles = useNav((s) => s.vehicles);
  const activeId = useNav((s) => s.activeVehicleId);
  const [draft, setDraft] = useState<Vehicle | null>(null);
  const active = vehicles.find((item) => item.id === activeId) ?? vehicles[0];
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-muted">Routes still use the public car road network. A vehicle here changes estimates and labels, not the roads the router is allowed to use.</p>
      {vehicles.map((vehicle) => (
        <button key={vehicle.id} type="button" onClick={() => useNav.getState().setActiveVehicle(vehicle.id)} className={`rounded-lg border px-3 py-3 text-left ${vehicle.id === active?.id ? "border-info bg-bg" : "border-border"}`}>
          <span className="block text-sm font-medium">{vehicle.name}</span>
          <span className="text-xs text-muted">{VEHICLE_TYPES.find((item) => item.id === vehicle.type)?.label}</span>
        </button>
      ))}
      {draft ? (
        <div className="flex flex-col gap-2 rounded-lg border border-border p-3">
          <input value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} aria-label="Vehicle name" className="h-11 rounded-lg border border-border bg-bg px-3 text-base" />
          <div className="flex flex-wrap gap-2">
            {VEHICLE_TYPES.map((item) => (
              <button key={item.id} type="button" onClick={() => setDraft({ ...draft, type: item.id })} className={`h-9 rounded-full border px-3 text-xs ${draft.type === item.id ? "border-info text-fg" : "border-border text-muted"}`}>
                {item.label}
              </button>
            ))}
          </div>
          <label className="text-xs text-muted">{draft.type === "ev" ? "kWh per 100 km" : "L per 100 km, for your notes"}</label>
          <input
            inputMode="decimal"
            value={draft.consumptionPer100 ?? ""}
            onChange={(event) => setDraft({ ...draft, consumptionPer100: event.target.value === "" ? null : Number(event.target.value) })}
            className="h-11 rounded-lg border border-border bg-bg px-3 text-base"
          />
          {draft.type === "ev" ? (
            <>
              <label className="text-xs text-muted">Battery kWh</label>
              <input inputMode="decimal" value={draft.batteryKwh ?? ""} onChange={(event) => setDraft({ ...draft, batteryKwh: event.target.value === "" ? null : Number(event.target.value) })} className="h-11 rounded-lg border border-border bg-bg px-3 text-base" />
              <label className="text-xs text-muted">Charge percent you want to assume</label>
              <input inputMode="decimal" value={draft.soc ?? ""} onChange={(event) => setDraft({ ...draft, soc: event.target.value === "" ? null : Number(event.target.value) })} className="h-11 rounded-lg border border-border bg-bg px-3 text-base" />
            </>
          ) : null}
          <Solid
            onClick={() => {
              if (!draft.name.trim()) return;
              useNav.getState().upsertVehicle({ ...draft, name: draft.name.trim() });
              setDraft(null);
            }}
          >
            Save vehicle
          </Solid>
        </div>
      ) : (
        <Ghost
          onClick={() =>
            setDraft({ id: crypto.randomUUID(), name: "New vehicle", type: "car", consumptionPer100: null, batteryKwh: null, soc: null })
          }
        >
          Add vehicle
        </Ghost>
      )}
      {active && vehicles.length > 1 ? (
        <button type="button" className="text-sm text-muted" onClick={() => useNav.getState().removeVehicle(active.id)}>
          Remove {active.name}
        </button>
      ) : null}
    </div>
  );
}

type SpeechRec = {
  lang: string;
  start: () => void;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
};

function AssistantSheet() {
  const chat = useNav((s) => s.chat);
  const [text, setText] = useState("");
  const [pending, setPending] = useState(false);
  async function send(value: string) {
    const next = value.trim();
    if (!next || pending) return;
    setText("");
    setPending(true);
    await handleUtterance(next);
    setPending(false);
  }
  function listen() {
    const w = window as unknown as {
      SpeechRecognition?: new () => SpeechRec;
      webkitSpeechRecognition?: new () => SpeechRec;
    };
    const Ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition;
    if (!Ctor) {
      useNav.getState().flash("This browser has no speech recognition. Type the question.");
      return;
    }
    const rec = new Ctor();
    rec.lang = useNav.getState().settings.voiceLang === "af" ? "af-ZA" : "en-ZA";
    rec.onresult = (event) => {
      const said = event.results[0]?.[0]?.transcript ?? "";
      if (said) void send(said);
    };
    rec.onerror = () => useNav.getState().flash("The microphone did not return speech.");
    playSound("mic", useNav.getState().settings.sfxEnabled, useNav.getState().settings.sfxVolume);
    rec.start();
  }
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-muted">Short questions only. It will not invent traffic. Try “nearest fuel”, “take me home”, or “avoid tolls”.</p>
      <div className="flex max-h-64 flex-col gap-2 overflow-y-auto">
        {chat.length === 0 ? <p className="text-sm text-subtle">Nothing asked yet.</p> : null}
        {chat.map((line, index) => (
          <p key={`${line.role}-${index}`} className={`rounded-lg px-3 py-2 text-sm ${line.role === "user" ? "bg-bg text-fg" : "text-muted"}`}>
            {line.text}
          </p>
        ))}
        {pending ? <p className="text-sm text-subtle">Thinking…</p> : null}
      </div>
      <form className="flex gap-2" onSubmit={(event) => { event.preventDefault(); void send(text); }}>
        <input value={text} onChange={(event) => setText(event.target.value)} aria-label="Ask the copilot" placeholder="Ask" className="h-11 min-w-0 flex-1 rounded-lg border border-border bg-bg px-3 text-base" />
        <button type="button" aria-label="Speak" onClick={listen} className="grid h-11 w-11 place-items-center rounded-lg border border-border">
          <AudioLines size={18} />
        </button>
        <button type="submit" className="h-11 rounded-lg bg-primary px-3 text-sm font-medium text-primary-fg">Send</button>
      </form>
    </div>
  );
}

function OfflineSheet() {
  const saved = useNav((s) => s.offlineMeta);
  const [progress, setProgress] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-muted">
        This caches map pictures for a few South African centres. Search, new routes, and reports still need a connection. A route already on screen can keep guiding with GPS if you do not reload.
      </p>
      {REGIONS.map((region) => {
        const meta = saved.find((item) => item.id === region.id);
        return (
          <div key={region.id} className="flex items-center justify-between gap-3 rounded-lg border border-border px-3 py-3">
            <span>
              <span className="block text-sm font-medium">{region.name}</span>
              <span className="text-xs text-muted">{meta ? `${meta.tiles} tiles cached` : "Not cached"}</span>
            </span>
            <button
              type="button"
              disabled={busy != null}
              onClick={() => {
                setBusy(region.id);
                const ac = new AbortController();
                void downloadRegion(region, (done, total) => setProgress(`${done} / ${total}`), ac.signal)
                  .then((tiles) => {
                    useNav.getState().rememberOffline({ id: region.id, name: region.name, tiles });
                    useNav.getState().flash(`Cached ${tiles} tiles for ${region.name}.`);
                  })
                  .catch((error: unknown) => {
                    useNav.getState().flash(error instanceof Error ? error.message : "Download failed.");
                  })
                  .finally(() => {
                    setBusy(null);
                    setProgress(null);
                  });
              }}
              className="h-10 rounded-lg border border-border px-3 text-xs text-fg disabled:opacity-50"
            >
              {busy === region.id ? progress ?? "…" : meta ? "Update" : "Download"}
            </button>
          </div>
        );
      })}
    </div>
  );
}

function MapSheet() {
  const settings = useNav((s) => s.settings);
  const patch = useNav((s) => s.patchSettings);
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-muted">Streets are OpenStreetMap via OpenFreeMap. Satellite imagery is Esri. The globe is the real Earth, then the map flattens as you zoom in. Buildings appear from street zoom where the data includes them.</p>
      <div className="grid grid-cols-2 gap-2">
        {MAP_STYLES.map((style) => (
          <button
            key={style.id}
            type="button"
            onClick={() => patch({ mapStyle: style.id as MapStyleId })}
            className={`rounded-lg border px-3 py-3 text-left ${settings.mapStyle === style.id ? "border-info bg-bg" : "border-border"}`}
          >
            <span className="block text-sm font-medium">{style.label}</span>
            <span className="text-xs text-muted">{style.hint}</span>
          </button>
        ))}
      </div>
      <Toggle on={settings.buildings} label="3D buildings" detail="Extruded where OpenStreetMap has heights or footprints" onChange={(buildings) => patch({ buildings })} />
      <Toggle on={settings.terrain} label="Terrain" detail="Elevation tiles. Hills, not a survey of every ridge." onChange={(terrain) => patch({ terrain })} />
      <Toggle on={settings.theme === "light"} label="Light interface" detail="The map style stays whatever you picked above." onChange={(light) => patch({ theme: light ? "light" : "dark" })} />
    </div>
  );
}

function AudioSheet() {
  const settings = useNav((s) => s.settings);
  const patch = useNav((s) => s.patchSettings);
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-muted">
        Spoken guidance uses this device{voiceSupported() ? "" : ", but speech synthesis is missing here"}. English uses an en-ZA voice when the phone has one. Afrikaans uses af-ZA.
      </p>
      <Toggle on={settings.voiceEnabled} label="Voice guidance" onChange={(voiceEnabled) => patch({ voiceEnabled })} />
      <Toggle on={settings.sfxEnabled} label="Sound effects" onChange={(sfxEnabled) => patch({ sfxEnabled })} />
      <label className="text-xs text-muted">Voice volume</label>
      <input type="range" min={0} max={1} step={0.05} value={settings.voiceVolume} aria-label="Voice volume" onChange={(event) => patch({ voiceVolume: Number(event.target.value) })} className="accent-info" />
      <label className="text-xs text-muted">Speaking rate</label>
      <input type="range" min={0.85} max={1.15} step={0.05} value={settings.voiceRate} aria-label="Speaking rate" onChange={(event) => patch({ voiceRate: Number(event.target.value) })} className="accent-info" />
      <label className="text-xs text-muted">Effects volume</label>
      <input type="range" min={0} max={1} step={0.05} value={settings.sfxVolume} aria-label="Effects volume" onChange={(event) => patch({ sfxVolume: Number(event.target.value) })} className="accent-info" />
      <Ghost
        onClick={() =>
          speak(
            settings.voiceLang === "af" ? "Oor vyfhonderd meter, draai regs." : "In 500 metres, turn right.",
            { enabled: true, volume: settings.voiceVolume, rate: settings.voiceRate, lang: settings.voiceLang },
          )
        }
      >
        Play a sample
      </Ghost>
    </div>
  );
}

function NavSheet() {
  const settings = useNav((s) => s.settings);
  const patch = useNav((s) => s.patchSettings);
  const cameras: { id: CameraMode; label: string }[] = [
    { id: "auto", label: "Auto" },
    { id: "city", label: "City" },
    { id: "highway", label: "Highway" },
  ];
  return (
    <div className="flex flex-col gap-3">
      <Toggle on={settings.avoidTolls} label="Avoid tolls" detail="Best effort. The public engine may still include them, and it will say so." onChange={(avoidTolls) => patch({ avoidTolls })} />
      <Toggle on={settings.units === "mi"} label="Miles" detail="Off uses kilometres." onChange={(miles) => patch({ units: miles ? "mi" : "km" })} />
      <Toggle on={settings.voiceDetail === "short"} label="Short voice prompts" onChange={(short) => patch({ voiceDetail: short ? "short" : "full" })} />
      <Toggle on={settings.voiceLang === "af"} label="Afrikaans prompts" detail="English when off." onChange={(af) => patch({ voiceLang: af ? "af" : "en" })} />
      <p className="text-xs text-muted">Camera while driving</p>
      <div className="grid grid-cols-3 gap-2">
        {cameras.map((camera) => (
          <button key={camera.id} type="button" onClick={() => patch({ camera: camera.id })} className={`h-11 rounded-lg border text-sm ${settings.camera === camera.id ? "border-info text-fg" : "border-border text-muted"}`}>
            {camera.label}
          </button>
        ))}
      </div>
    </div>
  );
}

function AlertsSheet() {
  const alerts = useNav((s) => s.alerts);
  if (alerts.length === 0) return <p className="text-sm text-muted">Warnings from this drive show up here. Nothing is pushed to other people.</p>;
  return (
    <div className="flex flex-col gap-2">
      {alerts.map((alert) => (
        <div key={alert.id} className="rounded-lg border border-border px-3 py-3">
          <p className="text-sm font-medium">{alert.title}</p>
          <p className="mt-1 text-xs text-muted">{alert.body}</p>
        </div>
      ))}
      <Ghost onClick={() => useNav.getState().clearAlerts()}>Clear notices</Ghost>
    </div>
  );
}

function PrivacySheet() {
  return (
    <div className="flex flex-col gap-3 text-sm text-muted">
      <p>Search text, route endpoints, and report locations are sent to this app’s server so it can ask OpenStreetMap, the public router, and the shared report list. Your saved places, history, vehicles, and driver name stay in this browser.</p>
      <p>Reports are public to anyone looking at that map area. Do not put a name, phone number, or home address in a report note.</p>
      <p>Live location is not shared with contacts. There is no friends list.</p>
      <Ghost
        onClick={() => {
          const state = useNav.getState();
          const blob = new Blob(
            [JSON.stringify({ profileName: state.profileName, places: state.places, vehicles: state.vehicles, history: state.history, settings: state.settings }, null, 2)],
            { type: "application/json" },
          );
          const link = document.createElement("a");
          link.href = URL.createObjectURL(blob);
          link.download = "wonder-navigation-on-this-device.json";
          link.click();
          URL.revokeObjectURL(link.href);
        }}
      >
        Download on-device data
      </Ghost>
      <Ghost onClick={() => useNav.getState().clearPlaces()}>Delete saved places</Ghost>
      <Ghost onClick={() => useNav.getState().clearHistory()}>Delete history</Ghost>
    </div>
  );
}

function PremiumSheet() {
  return (
    <div className="flex flex-col gap-3 text-sm text-muted">
      <p>There is no subscription in this build. Routing, the map, voice on this device, and community reports are not locked.</p>
      <p>Extra studio voices, live charger availability, and a larger offline catalogue are not sold here — they are simply not built. Nothing on the safety path asks for payment.</p>
    </div>
  );
}

function TimelineSheet() {
  const session = useNav((s) => s.session);
  const fix = useNav((s) => s.fix);
  const units = useNav((s) => s.settings.units);
  const lang = useNav((s) => s.settings.voiceLang);
  const incidents = useNav((s) => s.incidents);
  if (!session) return <p className="text-sm text-muted">Calculate a route first. The timeline only lists maneuvers the router returned.</p>;
  const route = session.routes.find((item) => item.id === session.selectedId) ?? session.routes[0];
  if (!route) return <p className="text-sm text-muted">No route is selected.</p>;
  const progress = fix ? routeProgress(route.geometry, [fix.lng, fix.lat]) : null;
  const cursor = progress ? stepCursor(route.steps, progress.along).index : -1;
  const near = incidents.filter((item) => {
    const at = routeProgress(route.geometry, [item.lng, item.lat]);
    return Boolean(at && at.fromLine < 120);
  });
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-muted">
        {session.originLabel} to {session.destination.name}. {formatDistance(route.distance, units)} · {formatDuration(route.duration)} · arrive {formatEta(route.duration)}. Times are OpenStreetMap speeds, not live traffic.
      </p>
      {session.tollNote ? <p className="text-xs text-muted">{session.tollNote}</p> : null}
      <ol className="flex flex-col gap-2">
        {route.steps.slice(0, 80).map((step, index) => (
          <li key={`${step.type}-${index}`} className={`rounded-lg border px-3 py-2 text-sm ${index === cursor ? "border-info bg-bg" : "border-border"}`}>
            <span className="font-mono text-xs text-muted tabular-nums">{formatDistance(step.distance, units)} · {formatDuration(step.duration)}</span>
            <span className="mt-0.5 block text-fg">{instruction(step, "short", lang, null, units)}</span>
            {step.name ? <span className="block text-xs text-subtle">{step.ref ? `${step.ref} · ` : ""}{step.name}</span> : null}
          </li>
        ))}
      </ol>
      {route.steps.length > 80 ? <p className="text-xs text-muted">Showing the first 80 of {route.steps.length} maneuvers.</p> : null}
      <p className="text-xs text-subtle">Stops, fuel, and landmarks are not invented here. Search and add a place as a new destination if you want a detour.</p>
      {near.length ? (
        <div className="flex flex-col gap-2">
          <p className="text-xs tracking-wide text-muted uppercase">Reports near this line</p>
          {near.map((item) => (
            <p key={item.id} className="text-sm text-fg">{reportMeta(item.category)?.label ?? item.category}{item.note ? ` · ${item.note}` : ""}</p>
          ))}
        </div>
      ) : (
        <p className="text-xs text-muted">No loaded community report sits on this route line.</p>
      )}
    </div>
  );
}

function HelpSheet() {
  return (
    <div className="flex flex-col gap-3 text-sm text-muted">
      <p>Wonder Navigation is a phone-first driving map. Add it to your Android or iPhone home screen from the browser menu. It is not a Play Store package, and it does not project to Android Auto or CarPlay. A signed APK is not produced by this build.</p>
      <p>The globe and streets are the real Earth from OpenStreetMap. Search uses Nominatim. Routes come from a public OSRM driving service. That service does not send posted speed limits, so the limit ring stays blank. The temperature line is an Open-Meteo model for the map, not a sensor on the road. Traffic delays are not live. The journey timeline lists the calculated maneuvers, not invented landmarks or stops.</p>
      <p>Hold the map, or use the pin button, to set a start when GPS is off. If location is blocked, preview a named pair — Roodepoort to Sandton City is built in — or type any two real places. Preview follows the calculated line and is labelled as a preview. A real drive follows the device GPS and reroutes if you leave the line.</p>
      <p>South African city centres can be cached for the picture of the map. Guidance for a new destination still needs a network.</p>
      <p>Map data © OpenStreetMap contributors. Satellite imagery © Esri. Do not interact with the screen while the vehicle is moving if you can avoid it.</p>
      <Ghost onClick={() => useNav.setState({ onboarded: false, sheet: null })}>Show the introduction again</Ghost>
    </div>
  );
}

const MENU: { id: SheetId; label: string; detail: string; icon: typeof Search }[] = [
  { id: "search", label: "Search", detail: "Cities, streets, fuel, hospitals", icon: Search },
  { id: "timeline", label: "Journey", detail: "Maneuvers on the calculated route", icon: Route },
  { id: "saved", label: "Saved places", detail: "Home, work, and favourites", icon: Bookmark },
  { id: "history", label: "History", detail: "Drives stored on this device", icon: Clock },
  { id: "traffic", label: "Reports nearby", detail: "Community submissions", icon: TriangleAlert },
  { id: "report", label: "New report", detail: "Hazard, closure, police, and more", icon: Flag },
  { id: "assistant", label: "Copilot", detail: "A short answer, then silence", icon: AudioLines },
  { id: "offline", label: "Offline maps", detail: "Cache pictures of SA centres", icon: Download },
  { id: "map", label: "Map display", detail: "Style, buildings, terrain", icon: MapIcon },
  { id: "audio", label: "Audio", detail: "Voice and chimes", icon: Volume2 },
  { id: "nav", label: "Navigation", detail: "Camera, units, tolls", icon: Navigation },
  { id: "vehicles", label: "Vehicles", detail: "Car, bike, truck, bus, EV", icon: Car },
  { id: "driver", label: "Driver", detail: "A name kept on this phone", icon: UserRound },
  { id: "alerts", label: "Notices", detail: "What the drive has said", icon: Bell },
  { id: "privacy", label: "Privacy", detail: "What leaves this device", icon: Shield },
  { id: "premium", label: "Premium", detail: "Nothing is sold here", icon: Gem },
  { id: "help", label: "Help", detail: "What is real, and what is not", icon: CircleHelp },
];

function MenuSheet() {
  return (
    <div className="flex flex-col gap-2">
      {MENU.map((item) => {
        const Icon = item.icon;
        return (
          <button key={item.id} type="button" onClick={() => useNav.getState().setSheet(item.id)} className="flex items-center gap-3 rounded-lg border border-border bg-bg px-3 py-3 text-left">
            <Icon size={18} aria-hidden className="shrink-0 text-muted" />
            <span>
              <span className="block text-sm font-medium text-fg">{item.label}</span>
              <span className="block text-xs text-muted">{item.detail}</span>
            </span>
          </button>
        );
      })}
    </div>
  );
}

function Body({ id }: { id: SheetId }) {
  if (id === "menu") return <MenuSheet />;
  if (id === "search") return <SearchSheet />;
  if (id === "place") return <PlaceSheet />;
  if (id === "routes") return <RoutesSheet />;
  if (id === "timeline") return <TimelineSheet />;
  if (id === "report") return <ReportSheet />;
  if (id === "traffic") return <TrafficSheet />;
  if (id === "incident") return <IncidentSheet />;
  if (id === "saved") return <SavedSheet />;
  if (id === "history") return <HistorySheet />;
  if (id === "driver") return <DriverSheet />;
  if (id === "vehicles") return <VehiclesSheet />;
  if (id === "assistant") return <AssistantSheet />;
  if (id === "offline") return <OfflineSheet />;
  if (id === "map") return <MapSheet />;
  if (id === "audio") return <AudioSheet />;
  if (id === "nav") return <NavSheet />;
  if (id === "alerts") return <AlertsSheet />;
  if (id === "privacy") return <PrivacySheet />;
  if (id === "premium") return <PremiumSheet />;
  return <HelpSheet />;
}

export function Sheets() {
  const sheet = useNav((s) => s.sheet);
  useEffect(() => {
    if (!sheet) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") useNav.getState().setSheet(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [sheet]);
  if (!sheet) return null;
  const dock = sheet === "routes" || sheet === "place";
  return (
    <div className={`absolute inset-0 z-20 ${dock ? "pointer-events-none" : ""}`}>
      {dock ? null : (
        <button type="button" aria-label="Close panel" className="pointer-events-auto absolute inset-0 bg-bg/40" onClick={() => useNav.getState().setSheet(null)} />
      )}
      <section
        role="dialog"
        aria-label={TITLES[sheet]}
        className={`sheet-panel pointer-events-auto absolute inset-x-0 bottom-0 flex flex-col rounded-t-3xl border border-border bg-surface md:inset-y-3 md:right-auto md:bottom-3 md:left-3 md:w-96 md:rounded-3xl ${dock ? "max-h-[48dvh] md:max-h-[calc(100dvh-1.5rem)]" : "max-h-[min(82dvh,760px)]"}`}
      >
        <header className="flex items-center justify-between gap-3 px-4 pt-4 pb-2">
          <h2 className="text-lg font-medium text-fg">{TITLES[sheet]}</h2>
          <CloseBtn />
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <Body id={sheet} />
        </div>
      </section>
    </div>
  );
}
