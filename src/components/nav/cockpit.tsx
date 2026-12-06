import { useEffect } from "react";
import { MapCanvas } from "@/components/nav/map-canvas";
import { Hud } from "@/components/nav/hud";
import { Sheets } from "@/components/nav/sheets";
import { useDrive } from "@/components/nav/use-drive";
import { useWorld } from "@/components/nav/use-world";
import { playSound } from "@/lib/nav/sounds";
import { useNav } from "@/lib/nav/store";

function Intro({ ready }: { ready: boolean }) {
  const sfx = useNav((s) => s.settings.sfxEnabled);
  const volume = useNav((s) => s.settings.sfxVolume);
  useEffect(() => {
    if (!ready) return;
    playSound("boot", sfx, volume);
  }, [ready, sfx, volume]);
  return (
    <div className="absolute inset-0 z-30 flex items-end justify-center bg-bg/92 p-6 sm:items-center">
      <div className="wonder-splash w-full max-w-md">
        <p className="text-xs font-medium tracking-[0.28em] text-primary uppercase">Wonder Navigation</p>
        <h1 className="mt-3 text-4xl leading-none font-medium tracking-tight text-fg">Drive the real map.</h1>
        <p className="mt-4 text-sm leading-relaxed text-muted">
          OpenStreetMap roads, your phone’s GPS, and routes from a public driving engine. This is not a made-up city.
        </p>
        <ul className="mt-6 flex flex-col gap-3 text-sm">
          <li className="rounded-xl border border-border bg-surface px-4 py-3">
            <span className="block font-medium text-fg">Locate</span>
            <span className="text-muted">The globe opens on Earth, then drops toward you or Johannesburg if GPS is quiet.</span>
          </li>
          <li className="rounded-xl border border-border bg-surface px-4 py-3">
            <span className="block font-medium text-fg">Route</span>
            <span className="text-muted">Search any real place. Times are typical road speeds, never invented traffic.</span>
          </li>
          <li className="rounded-xl border border-border bg-surface px-4 py-3">
            <span className="block font-medium text-fg">Report</span>
            <span className="text-muted">Hazards you submit are shared. They expire, and other people can dispute them.</span>
          </li>
        </ul>
        {ready ? (
          <button
            type="button"
            onClick={() => useNav.getState().markOnboarded()}
            className="mt-6 h-12 w-full rounded-xl bg-primary text-sm font-medium text-primary-fg"
          >
            Open the map
          </button>
        ) : (
          <p className="mt-6 text-sm text-subtle">Loading your settings…</p>
        )}
      </div>
    </div>
  );
}

function Notice() {
  const notice = useNav((s) => s.notice);
  if (!notice) return null;
  return (
    <div className="pointer-events-none absolute top-20 left-1/2 z-40 w-[min(24rem,calc(100%-6rem))] -translate-x-1/2 rounded-xl border border-border bg-surface px-3 py-2 text-center text-sm text-fg">
      {notice}
    </div>
  );
}

function Stage() {
  useWorld();
  const drive = useDrive();
  const hydrated = useNav((s) => s.hydrated);
  const onboarded = useNav((s) => s.onboarded);
  const phase = useNav((s) => s.session?.phase);
  const inset = phase === "drive" || phase === "arrived" ? "12.5rem" : "6.75rem";
  return (
    <div className="relative h-dvh w-full overflow-hidden bg-bg text-fg" style={{ ["--hud-inset" as string]: inset }}>
      <MapCanvas />
      {hydrated && onboarded ? <Hud drive={drive} /> : null}
      {hydrated ? <Sheets /> : null}
      <Notice />
      {!hydrated || !onboarded ? <Intro ready={hydrated} /> : null}
    </div>
  );
}

export function Cockpit() {
  return <Stage />;
}
