import {
  ArrowUp,
  AudioLines,
  Compass,
  CornerUpLeft,
  CornerUpRight,
  Flag,
  LocateFixed,
  MapPin,
  Menu,
  RotateCw,
  Search,
  TriangleAlert,
  Undo2,
  X,
} from "lucide-react";
import type { ReactNode } from "react";
import { useState } from "react";
import { resetNorth } from "@/lib/nav/bridge";
import { FEATURED_DRIVE, previewBetween, previewSearch } from "@/lib/nav/client-actions";
import { cardinal, formatDistance, formatDuration, formatEta, formatSpeed } from "@/lib/nav/geo";
import { instruction } from "@/lib/nav/phrases";
import { playSound } from "@/lib/nav/sounds";
import { useNav } from "@/lib/nav/store";
import type { DriveState } from "@/components/nav/use-drive";
import type { Step } from "@/lib/nav/types";

function IconBtn({
  label,
  pressed,
  onClick,
  children,
}: {
  label: string;
  pressed?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={pressed}
      onClick={onClick}
      className={`grid h-11 w-11 place-items-center rounded-full border border-border bg-surface text-fg shadow-sm ${pressed ? "ring-2 ring-info" : ""}`}
    >
      {children}
    </button>
  );
}

function ManeuverIcon({ step }: { step: Step }) {
  const modifier = step.modifier ?? "";
  const type = step.type;
  const props = { size: 26, strokeWidth: 1.75, "aria-hidden": true as const };
  if (type === "arrive") return <Flag {...props} />;
  if (type === "roundabout" || type === "rotary" || type === "exit roundabout") return <RotateCw {...props} />;
  if (modifier.includes("uturn") || type === "uturn") return <Undo2 {...props} />;
  if (modifier.includes("left")) return <CornerUpLeft {...props} />;
  if (modifier.includes("right")) return <CornerUpRight {...props} />;
  return <ArrowUp {...props} />;
}

function TripDock({ gps }: { gps: string }) {
  const setSheet = useNav((s) => s.setSheet);
  const [from, setFrom] = useState("Roodepoort");
  const [to, setTo] = useState("Sandton City");
  const [pending, setPending] = useState(false);

  async function run(task: () => Promise<void>) {
    if (pending) return;
    setPending(true);
    try {
      await task();
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <button
        type="button"
        onClick={() => setSheet("search")}
        className="flex h-12 w-full items-center gap-3 rounded-2xl border border-border bg-surface px-4 text-left text-muted"
      >
        <Search size={18} aria-hidden />
        <span className="text-sm">Search any place on Earth</span>
      </button>
      {gps === "live" ? null : (
        <form
          className="rounded-2xl border border-border bg-surface p-3"
          onSubmit={(event) => {
            event.preventDefault();
            void run(() => previewSearch(from, to));
          }}
        >
          <p className="text-xs font-medium tracking-wide text-muted uppercase">No GPS — preview a real drive</p>
          <button
            type="button"
            disabled={pending}
            onClick={() => void run(() => previewBetween(FEATURED_DRIVE.from, FEATURED_DRIVE.to))}
            className="mt-2 h-11 w-full rounded-lg bg-primary text-sm font-medium text-primary-fg disabled:opacity-60"
          >
            {pending ? "Calculating…" : "Roodepoort to Sandton City"}
          </button>
          <div className="mt-2 grid grid-cols-2 gap-2">
            <label className="text-xs text-subtle">
              From
              <input
                value={from}
                onChange={(event) => setFrom(event.target.value)}
                aria-label="Preview from"
                className="mt-1 h-11 w-full rounded-lg border border-border bg-bg px-2 text-base text-fg"
              />
            </label>
            <label className="text-xs text-subtle">
              To
              <input
                value={to}
                onChange={(event) => setTo(event.target.value)}
                aria-label="Preview to"
                className="mt-1 h-11 w-full rounded-lg border border-border bg-bg px-2 text-base text-fg"
              />
            </label>
          </div>
          <button type="submit" disabled={pending} className="mt-2 h-11 w-full rounded-lg border border-border text-sm text-fg disabled:opacity-60">
            Look up both, then preview
          </button>
          <p className="mt-2 text-xs text-muted">Roads come from the public driving router. The moving dot is not your location.</p>
        </form>
      )}
    </div>
  );
}

export function Hud({ drive }: { drive: DriveState }) {
  const settings = useNav((s) => s.settings);
  const fix = useNav((s) => s.fix);
  const pin = useNav((s) => s.pin);
  const gps = useNav((s) => s.gpsStatus);
  const road = useNav((s) => s.roadName);
  const weather = useNav((s) => s.weather);
  const view = useNav((s) => s.view);
  const follow = useNav((s) => s.follow);
  const session = useNav((s) => s.session);
  const mapError = useNav((s) => s.mapError);
  const setSheet = useNav((s) => s.setSheet);
  const setFollow = useNav((s) => s.setFollow);
  const setPin = useNav((s) => s.setPin);
  const flash = useNav((s) => s.flash);
  const endDrive = useNav((s) => s.endDrive);
  const sheet = useNav((s) => s.sheet);
  const speed = formatSpeed(fix?.speedMps ?? null, settings.units);
  const unit = settings.units === "mi" ? "mph" : "km/h";
  const limit = drive.guide?.limit ?? null;
  const phase = session?.phase;
  const driving = phase === "drive" && drive.guide && drive.route;
  const arrived = phase === "arrived";

  const status =
    gps === "live"
      ? road || "GPS live"
      : gps === "denied"
        ? "Location blocked"
        : gps === "unsupported"
          ? "No device location"
          : gps === "unavailable"
            ? "Waiting for a fix"
            : "Finding location";

  return (
    <div className="pointer-events-none absolute inset-0 z-10">
      <header className="pointer-events-auto absolute top-0 right-16 left-3 p-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
        <div className="min-w-0 rounded-xl border border-border bg-surface px-3 py-2">
          <p className="text-xs font-medium tracking-[0.18em] text-primary uppercase">Wonder Navigation</p>
          <p className="truncate text-sm text-fg">{session?.phase === "drive" ? session.destination.name : status}</p>
          {weather ? (
            <p className="truncate text-xs text-muted" title="Open-Meteo model for this area. Not a sensor on the road.">
              {Math.round(weather.tempC)}° · {weather.label}
              {weather.precipMm >= 0.1 ? ` · ${weather.precipMm.toFixed(1)} mm` : ""}
              {weather.windKmh >= 20 ? ` · wind ${Math.round(weather.windKmh)}` : ""}
            </p>
          ) : null}
        </div>
      </header>

      {pin ? (
        <div className="pointer-events-auto absolute top-[4.75rem] left-3 flex max-w-[14rem] items-center gap-2 rounded-full border border-border bg-surface px-3 py-1.5 text-xs text-fg">
          <MapPin size={14} aria-hidden />
          <span className="truncate">
            Start pin{fix?.source === "gps" ? " saved. GPS is still the start." : " is the start until GPS is live."}
          </span>
          <button type="button" aria-label="Clear pin" onClick={() => setPin(null)} className="grid h-7 w-7 place-items-center">
            <X size={14} />
          </button>
        </div>
      ) : null}

      <div className="pointer-events-auto absolute top-[max(0.75rem,env(safe-area-inset-top))] right-3 flex flex-col gap-2">
        <IconBtn label={`Point north, now facing ${cardinal(view.bearing)}`} onClick={() => resetNorth()}>
          <span style={{ transform: `rotate(${-view.bearing}deg)` }} className="grid place-items-center">
            <Compass size={18} strokeWidth={1.75} />
          </span>
        </IconBtn>
        <IconBtn
          label={follow ? "Following the vehicle" : "Re-center on vehicle"}
          pressed={follow}
          onClick={() => {
            setFollow(true);
            playSound("tap", settings.sfxEnabled, settings.sfxVolume);
          }}
        >
          <LocateFixed size={18} />
        </IconBtn>
        <IconBtn
          label="Drop a start pin at the map centre"
          onClick={() => {
            setPin({ lng: view.lng, lat: view.lat });
            flash("Start pin set at the map centre. It is not a GPS fix.");
            playSound("tap", settings.sfxEnabled, settings.sfxVolume);
          }}
        >
          <MapPin size={18} />
        </IconBtn>
        <IconBtn label="Report a road issue" onClick={() => setSheet("report")}>
          <TriangleAlert size={18} />
        </IconBtn>
        <IconBtn label="Copilot" onClick={() => setSheet("assistant")}>
          <AudioLines size={18} />
        </IconBtn>
        <IconBtn label="Menu" onClick={() => setSheet("menu")}>
          <Menu size={18} />
        </IconBtn>
      </div>

      <div className={`pointer-events-none absolute bottom-[calc(var(--hud-inset)-0.25rem)] left-3 flex items-end gap-2 ${sheet === "routes" || sheet === "place" ? "max-md:hidden md:left-[26rem]" : ""}`}>
        <div className="pointer-events-auto rounded-2xl border border-border bg-surface px-3 py-2">
          {fix?.source === "preview" ? (
            <>
              <p className="text-lg leading-none font-medium text-fg">Preview</p>
              <p className="mt-1 text-xs text-muted">Not a GPS speed</p>
            </>
          ) : (
            <>
              <p className="font-mono text-4xl leading-none font-medium text-fg tabular-nums">{speed == null ? "–" : speed}</p>
              <p className="mt-1 text-xs text-muted">{unit}</p>
              {drive.guide?.overLimit != null && drive.guide.overLimit > 6 ? (
                <p role="status" className="mt-2 max-w-[11rem] text-xs font-semibold text-danger">
                  You are going {drive.guide.overLimit} km/h above the speed limit
                </p>
              ) : null}
            </>
          )}
        </div>
        <div
          className={`pointer-events-auto grid h-14 w-14 place-items-center rounded-full border-2 ${drive.guide?.overLimit != null && drive.guide.overLimit > 6 ? "border-danger" : "border-border"} bg-surface text-fg`}
          aria-label={limit ? `Mapped limit ${limit}` : "No mapped speed limit"}
        >
          <span className="font-mono text-sm font-medium tabular-nums">{limit ?? "–"}</span>
        </div>
      </div>

      <div className={`pointer-events-auto absolute inset-x-0 bottom-0 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] ${sheet === "routes" || sheet === "place" ? "hidden" : ""} md:left-0`}>
        {mapError ? (
          <p className="mb-2 rounded-lg border border-border bg-surface px-3 py-2 text-sm text-danger">{mapError}</p>
        ) : null}
        {arrived && session ? (
          <div className="rounded-2xl border border-border bg-surface p-4">
            <p className="text-xs tracking-wide text-muted uppercase">Arrived</p>
            <p className="mt-1 text-lg font-medium">{session.destination.name}</p>
            <p className="mt-1 text-sm text-muted">
              {session.preview ? "This was a preview along the route line, not a GPS trip." : "GPS reached the end of the calculated route."}
            </p>
            <button
              type="button"
              onClick={() => endDrive()}
              className="mt-3 h-11 w-full rounded-lg bg-primary text-sm font-medium text-primary-fg"
            >
              Done
            </button>
          </div>
        ) : null}
        {driving && drive.guide && drive.route ? (
          <div className="rounded-2xl border border-border bg-surface p-3">
            <div className="flex items-center gap-3">
              <div className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-bg text-info">
                <ManeuverIcon step={drive.guide.step} />
              </div>
              <div className="min-w-0">
                <p className="font-mono text-lg leading-none font-medium tabular-nums">
                  {formatDistance(drive.guide.distance, settings.units)}
                </p>
                <p className="mt-1 line-clamp-2 text-sm text-fg">
                  {instruction(drive.guide.step, "short", settings.voiceLang, null, settings.units)}
                </p>
              </div>
            </div>
            <div className="mt-3 h-1 overflow-hidden rounded-full bg-bg">
              <div
                className="h-full bg-primary"
                style={{ width: `${Math.max(4, Math.min(100, (1 - drive.guide.remainM / Math.max(1, drive.route.distance)) * 100))}%` }}
              />
            </div>
            <div className="mt-3 flex items-center justify-between gap-2 text-xs text-muted">
              <span>{formatEta(drive.guide.remainS)}</span>
              <span>{formatDuration(drive.guide.remainS)}</span>
              <span>{formatDistance(drive.guide.remainM, settings.units)}</span>
              <button type="button" onClick={() => setSheet("timeline")} className="h-8 rounded-lg border border-border px-3 text-fg">
                Timeline
              </button>
              <button type="button" onClick={() => endDrive()} className="h-8 rounded-lg border border-border px-3 text-fg">
                End
              </button>
            </div>
            {drive.guide.off > 60 && fix?.source === "gps" ? (
              <p className="mt-2 text-xs text-danger">Off the route line. A new route is requested after a few GPS fixes.</p>
            ) : null}
          </div>
        ) : null}
        {!driving && !arrived && session?.phase === "choose" ? (
          <button
            type="button"
            onClick={() => setSheet("routes")}
            className="flex h-14 w-full items-center justify-between rounded-2xl border border-border bg-surface px-4 text-left"
          >
            <span>
              <span className="block text-sm font-medium">{session.destination.name}</span>
              <span className="text-xs text-muted">{session.routes.length} route{session.routes.length === 1 ? "" : "s"} ready</span>
            </span>
            <span className="text-sm text-info">Compare</span>
          </button>
        ) : null}
        {phase === "drive" && !driving ? (
          <div className="rounded-2xl border border-border bg-surface p-4">
            <p className="text-sm font-medium text-fg">Waiting for a position</p>
            <p className="mt-1 text-sm text-muted">Guidance starts when GPS, or the preview, is on the route line.</p>
            <button type="button" onClick={() => endDrive()} className="mt-3 h-11 w-full rounded-lg border border-border text-sm">
              End
            </button>
          </div>
        ) : null}
        {!driving && !arrived && phase !== "choose" && phase !== "drive" ? <TripDock gps={gps} /> : null}
      </div>
    </div>
  );
}
