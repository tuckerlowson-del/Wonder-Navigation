import { useEffect, useRef } from "react";
import { pointAtDistance, remainingSeconds, routeProgress, upcoming } from "@/lib/nav/geo";
import { arrivedLine, instruction, rerouteLine } from "@/lib/nav/phrases";
import { planRoute } from "@/lib/nav/server-fns";
import { playSound } from "@/lib/nav/sounds";
import { speak } from "@/lib/nav/speech";
import { useNav } from "@/lib/nav/store";
import { reportMeta, type RouteOption, type Step } from "@/lib/nav/types";

function voice() {
  const settings = useNav.getState().settings;
  return { enabled: settings.voiceEnabled, volume: settings.voiceVolume, rate: settings.voiceRate, lang: settings.voiceLang };
}

export type DriveState = {
  route: RouteOption | null;
  guide: {
    step: Step;
    index: number;
    distance: number;
    remainM: number;
    remainS: number;
    limit: number | null;
    overLimit: number | null;
    off: number;
  } | null;
};

export function useDrive() {
  const session = useNav((s) => s.session);
  const fix = useNav((s) => s.fix);
  const incidents = useNav((s) => s.incidents);
  const settings = useNav((s) => s.settings);
  const spoken = useRef(new Set<string>());
  const prevRemaining = useRef<number | null>(null);
  const offRoute = useRef(0);
  const rerouteAt = useRef(0);
  const warned = useRef(new Set<string>());
  const speeding = useRef(false);

  const route: RouteOption | null = session?.routes.find((item) => item.id === session.selectedId) ?? session?.routes[0] ?? null;
  const previewSessionId = session?.id;
  const previewSessionPhase = session?.phase;
  const previewSessionEnabled = session?.preview;
  const previewSessionRevision = session?.revision;
  const isPreviewDrive = previewSessionPhase === "drive" && previewSessionEnabled;
  const progress = route && fix && session?.phase === "drive" ? routeProgress(route.geometry, [fix.lng, fix.lat]) : null;

  useEffect(() => {
    spoken.current = new Set();
    prevRemaining.current = null;
    warned.current = new Set();
    speeding.current = false;
  }, [session?.id, session?.revision]);

  useEffect(() => {
    if (!isPreviewDrive || !route) return;
    let along = 0;
    let last = performance.now();
    let frame = 0;
    let stop = false;
    const endPoint = route.geometry[route.geometry.length - 1];
    const total = routeProgress(route.geometry, endPoint)?.total ?? route.distance;
    const mps = Math.max(42, total / 150);
    const tick = (now: number) => {
      if (stop) return;
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      along += mps * dt;
      if (along >= total - 8) {
        useNav.getState().setFix({ lng: endPoint[0], lat: endPoint[1], accuracy: 5, heading: null, speedMps: null, at: Date.now(), source: "preview" });
        useNav.getState().arrive();
        speak(arrivedLine(useNav.getState().settings.voiceLang), voice());
        playSound("arrive", useNav.getState().settings.sfxEnabled, useNav.getState().settings.sfxVolume);
        useNav.getState().pushAlert({ title: "Preview finished", body: "That playback followed the real route. It was not a GPS trip.", tone: "info" });
        return;
      }
      const sample = pointAtDistance(route.geometry, along);
      useNav.getState().setFix({ lng: sample.point[0], lat: sample.point[1], accuracy: 5, heading: sample.bearing, speedMps: null, at: Date.now(), source: "preview" });
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => { stop = true; cancelAnimationFrame(frame); };
  }, [previewSessionId, previewSessionPhase, previewSessionEnabled, previewSessionRevision, isPreviewDrive, route]);

  useEffect(() => {
    if (!session || session.phase !== "drive" || !route || !progress) return;
    const next = upcoming(route.steps, progress.along);
    const remaining = next.distance;
    const prev = prevRemaining.current;
    prevRemaining.current = remaining;
    if (progress.total - progress.along < 40) {
      if (!spoken.current.has("arrived")) {
        spoken.current.add("arrived");
        speak(arrivedLine(settings.voiceLang), voice());
        playSound("arrive", settings.sfxEnabled, settings.sfxVolume);
        useNav.getState().arrive();
        useNav.getState().pushAlert({ title: "Arrived", body: session.destination.name, tone: "info" });
      }
      return;
    }
    if (prev == null) {
      speak(instruction(next.step, "full", settings.voiceLang, remaining, settings.units), voice());
      return;
    }
    for (const gate of [2000, 800, 300, 80]) {
      const key = `${next.index}:${gate}`;
      if (prev > gate && remaining <= gate && remaining > 25 && !spoken.current.has(key)) {
        spoken.current.add(key);
        speak(instruction(next.step, settings.voiceDetail, settings.voiceLang, remaining, settings.units), voice());
      }
    }
  }, [progress, route, session, settings.sfxEnabled, settings.sfxVolume, settings.units, settings.voiceDetail, settings.voiceLang]);

  useEffect(() => {
    if (!session || session.phase !== "drive" || session.preview || !progress || fix?.source !== "gps") {
      offRoute.current = 0;
      return;
    }
    if (fix.accuracy > 45) return;
    offRoute.current = progress.fromLine > 75 ? offRoute.current + 1 : 0;
    if (offRoute.current < 3 || Date.now() - rerouteAt.current < 20000) return;
    offRoute.current = 0;
    rerouteAt.current = Date.now();
    const destination = session.destination;
    void (async () => {
      const result = await planRoute({ data: { from: { lng: fix.lng, lat: fix.lat }, to: { lng: destination.lng, lat: destination.lat }, avoidTolls: useNav.getState().settings.avoidTolls } });
      const current = useNav.getState().session;
      if (!current || current.phase !== "drive") return;
      if (!result.ok) {
        useNav.getState().flash(result.error);
        return;
      }
      useNav.getState().updateSession({ ...current, routes: result.routes, selectedId: result.routes[0].id, revision: current.revision + 1, tollNote: result.tollNote, originLabel: "Your GPS location" });
      speak(rerouteLine(useNav.getState().settings.voiceLang), voice());
      useNav.getState().pushAlert({ title: "Route updated", body: "You left the previous line, so a new route was calculated from your GPS position.", tone: "info" });
    })();
  }, [fix, progress, session]);

  useEffect(() => {
    if (!session || session.phase !== "drive" || !route || !progress) return;
    for (const incident of incidents) {
      if (warned.current.has(incident.id)) continue;
      const at = routeProgress(route.geometry, [incident.lng, incident.lat]);
      if (!at) continue;
      const ahead = at.along - progress.along;
      if (at.fromLine > 80 || ahead < 0 || ahead > 700) continue;
      warned.current.add(incident.id);
      const label = reportMeta(incident.category)?.label ?? "hazard";
      speak(settings.voiceLang === "af" ? `Daar is 'n aangemelde ${label.toLowerCase()} vorentoe.` : `There is a reported ${label.toLowerCase()} ahead.`, voice());
      playSound("alert", settings.sfxEnabled, settings.sfxVolume);
      useNav.getState().pushAlert({ title: `${label} reported ahead`, body: incident.note || "A community report is near the rest of this route. It is not a verified closure.", tone: "warn" });
    }
  }, [incidents, progress, route, session, settings.sfxEnabled, settings.sfxVolume, settings.voiceLang]);

  useEffect(() => {
    if (!route || !progress || fix?.source !== "gps" || fix.speedMps == null || session?.phase !== "drive" || session.preview || fix.accuracy > 35) {
      speeding.current = false;
      return;
    }
    const limit = route.maxspeeds[progress.seg];
    if (limit == null || !Number.isFinite(limit) || limit <= 0) { speeding.current = false; return; }
    const kmh = fix.speedMps * 3.6;
    const excess = Math.max(0, Math.round(kmh - limit));
    if (excess > 6) {
      if (!speeding.current) {
        speeding.current = true;
        playSound("alert", settings.sfxEnabled, settings.sfxVolume * 0.65);
        if (settings.voiceEnabled) {
          speak(settings.voiceLang === "af"
            ? `Jy ry ${excess} kilometer per uur bo die spoedgrens. Ry stadiger en wees versigtig.`
            : `You are going ${excess} kilometres per hour above the speed limit. Slow down, be cautious.`, voice());
        }
        if (typeof navigator !== "undefined" && "vibrate" in navigator) navigator.vibrate(180);
        useNav.getState().pushAlert({
          title: `${excess} km/h above the speed limit`,
          body: `You are going ${excess} km/h above the mapped ${limit} km/h limit. Slow down, be cautious. Map limits may be missing or incorrect.`,
          tone: "warn",
        });
      }
    } else if (kmh <= limit) {
      speeding.current = false;
    }
  }, [fix, progress, route, session, settings.sfxEnabled, settings.sfxVolume, settings.voiceEnabled, settings.voiceLang]);

  const guide: DriveState["guide"] = route && progress && session?.phase === "drive"
    ? { ...upcoming(route.steps, progress.along), remainM: Math.max(0, progress.total - progress.along), remainS: remainingSeconds(route.steps, progress.along), limit: route.maxspeeds[progress.seg] ?? null, overLimit: fix?.source === "gps" && fix.speedMps != null && route.maxspeeds[progress.seg] != null ? Math.max(0, Math.round(fix.speedMps * 3.6 - route.maxspeeds[progress.seg]!)) : null, off: progress.fromLine }
    : null;
  return { route, guide };
}
