import { fitLines, flyTo } from "@/lib/nav/bridge";
import { haversine } from "@/lib/nav/geo";
import { interpret } from "@/lib/nav/intent";
import {
  askCopilot,
  confirmIncident,
  createIncident,
  disputeIncident,
  listIncidents,
  planRoute,
  reversePlace,
  searchPlaces,
} from "@/lib/nav/server-fns";
import { playSound } from "@/lib/nav/sounds";
import { speak } from "@/lib/nav/speech";
import { useNav } from "@/lib/nav/store";
import type { Place, ReportId } from "@/lib/nav/types";

export type SearchHit = {
  id: string;
  name: string;
  address: string;
  lat: number;
  lng: number;
  kind: string;
};

function voice() {
  const settings = useNav.getState().settings;
  return {
    enabled: settings.voiceEnabled,
    volume: settings.voiceVolume,
    rate: settings.voiceRate,
    lang: settings.voiceLang,
  };
}

function say(text: string) {
  const state = useNav.getState();
  state.pushChat({ role: "app", text });
  speak(text, voice());
}

export function focusPlace(place: Place) {
  useNav.getState().setPlace(place);
  useNav.getState().setFollow(false);
  flyTo({ lng: place.lng, lat: place.lat, zoom: 15.4 });
}

export async function routeTo(place: Place) {
  const state = useNav.getState();
  const origin = state.origin();
  if (!origin) {
    focusPlace(place);
    state.flash("Allow location, or set a start pin, before a route can be calculated.");
    return;
  }
  state.flash("Calculating a driving route…");
  try {
    const result = await planRoute({
      data: {
        from: { lng: origin.lng, lat: origin.lat },
        to: { lng: place.lng, lat: place.lat },
        avoidTolls: state.settings.avoidTolls,
      },
    });
    if (!result.ok) {
      state.flash(result.error);
      return;
    }
    useNav.getState().setSession({
      id: crypto.randomUUID(),
      destination: place,
      originLabel: origin.label,
      routes: result.routes,
      selectedId: result.routes[0]?.id ?? "",
      phase: "choose",
      preview: false,
      revision: 0,
      tollNote: result.tollNote,
      startedAt: null,
    });
    fitLines(result.routes.map((route) => route.geometry));
    playSound("ok", state.settings.sfxEnabled, state.settings.sfxVolume);
  } catch (error) {
    useNav.getState().flash(error instanceof Error ? error.message : "Routing failed.");
  }
}

export async function searchQuery(q: string, mode: "near" | "world" | "route") {
  const state = useNav.getState();
  const focus = state.fix ?? state.pin ?? { lng: state.view.lng, lat: state.view.lat };
  let lat = focus.lat;
  let lng = focus.lng;
  let span = mode === "near" ? 0.12 : 0.4;
  const bounded = mode !== "world";
  if (mode === "route" && state.session) {
    const route = state.session.routes.find((item) => item.id === state.session?.selectedId) ?? state.session.routes[0];
    const mid = route?.geometry[Math.floor((route.geometry.length - 1) / 2)];
    if (mid) {
      lng = mid[0];
      lat = mid[1];
      span = 0.18;
    }
  }
  try {
    return await searchPlaces({ data: { q, lat, lng, bounded, span } });
  } catch (error) {
    return { ok: false as const, error: error instanceof Error ? error.message : "Search failed." };
  }
}

function viewBounds() {
  const view = useNav.getState().view;
  const lngSpan = Math.min(1.4, (360 / 2 ** view.zoom) * 1.8);
  const latSpan = Math.min(1.2, (170 / 2 ** view.zoom) * 1.8);
  return {
    south: Math.max(-85, view.lat - latSpan),
    north: Math.min(85, view.lat + latSpan),
    west: Math.max(-180, view.lng - lngSpan),
    east: Math.min(180, view.lng + lngSpan),
  };
}

let incidentWarned = false;

export async function refreshIncidents() {
  const box = viewBounds();
  if (box.north - box.south > 2.8 || box.east - box.west > 2.8) {
    useNav.getState().setIncidents([]);
    return;
  }
  try {
    const result = await listIncidents({ data: box });
    if (!result.ok) {
      if (!incidentWarned) {
        incidentWarned = true;
        useNav.getState().flash(result.error);
      }
      return;
    }
    useNav.getState().setIncidents(result.incidents);
  } catch (error) {
    if (!incidentWarned) {
      incidentWarned = true;
      useNav.getState().flash(error instanceof Error ? error.message : "Reports could not be loaded.");
    }
  }
}

let roadKey = "";

export async function refreshRoad() {
  const fix = useNav.getState().fix;
  if (!fix || fix.source !== "gps") return;
  const key = `${fix.lat.toFixed(3)},${fix.lng.toFixed(3)}`;
  if (key === roadKey) return;
  roadKey = key;
  try {
    const result = await reversePlace({ data: { lat: fix.lat, lng: fix.lng } });
    if (result.ok) useNav.getState().setRoadName(result.road);
  } catch {
    /* reverse geocode is optional */
  }
}

export async function submitReport(category: ReportId, note: string) {
  const state = useNav.getState();
  const point = state.fix ?? state.pin ?? { lng: state.view.lng, lat: state.view.lat };
  const where = state.fix?.source === "gps" ? "your GPS position" : state.pin ? "the start pin" : "the centre of the map";
  try {
    const result = await createIncident({ data: { category, lat: point.lat, lng: point.lng, note } });
    if (!result.ok) {
      state.flash(result.error);
      return;
    }
    playSound("ok", state.settings.sfxEnabled, state.settings.sfxVolume);
    state.flash(result.merged ? `Matched an existing report at ${where}. Confirmation added.` : `Report saved at ${where}.`);
    state.setSheet("traffic");
    await refreshIncidents();
  } catch (error) {
    state.flash(error instanceof Error ? error.message : "The report could not be saved.");
  }
}

export async function voteIncident(id: string, vote: "confirm" | "dispute") {
  const state = useNav.getState();
  try {
    const result = vote === "confirm" ? await confirmIncident({ data: { id } }) : await disputeIncident({ data: { id } });
    if (!result.ok) {
      state.flash(result.error);
      return;
    }
    state.flash(vote === "confirm" ? "Confirmation counted." : "Marked as disputed.");
    await refreshIncidents();
  } catch (error) {
    state.flash(error instanceof Error ? error.message : "Could not update the report.");
  }
}

function contextBrief() {
  const state = useNav.getState();
  const session = state.session;
  const route = session?.routes.find((item) => item.id === session.selectedId);
  const lines = [
    "Data notes: routes use OpenStreetMap typical speeds via a public driving router, not live traffic. Community reports are user submissions.",
    `GPS: ${state.gpsStatus}.`,
    state.roadName ? `Mapped road name nearby: ${state.roadName}.` : "No road name resolved.",
    `Loaded community reports in view: ${state.incidents.length}.`,
    session && route
      ? `Active destination: ${session.destination.name}. Route ${route.label}, ${Math.round(route.distance)} m, ${Math.round(route.duration)} s. Phase ${session.phase}.`
      : "No active route.",
    `Vehicle: ${state.activeVehicle().name} (${state.activeVehicle().type}). Routing is still the public car network.`,
  ];
  return lines.join("\n");
}

export async function handleUtterance(raw: string) {
  const state = useNav.getState();
  const text = raw.trim();
  if (!text) return;
  state.pushChat({ role: "user", text });
  const intent = interpret(text, state.incidents);
  if (intent.kind === "saved") {
    const place = state.places.find((item) => item.label === intent.label);
    if (!place) {
      say(`No ${intent.label.toLowerCase()} is saved on this device.`);
      return;
    }
    say(intent.speak);
    await routeTo(place);
    return;
  }
  if (intent.kind === "tolls") {
    state.patchSettings({ avoidTolls: intent.avoid });
    say(intent.speak);
    return;
  }
  if (intent.kind === "fastest") {
    const fastest = state.session?.routes.find((item) => item.label === "Fastest");
    if (fastest) state.selectRoute(fastest.id);
    else say("There is no route to choose from yet.");
    if (fastest) say(intent.speak);
    return;
  }
  if (intent.kind === "traffic") {
    say(intent.speak);
    state.setSheet("traffic");
    return;
  }
  if (intent.kind === "search") {
    say(intent.speak);
    const result = await searchQuery(intent.query, /along/.test(text) ? "route" : "near");
    if (!result.ok || result.hits.length === 0) {
      say(result.ok ? "Nothing matched on OpenStreetMap for that search." : result.error);
      return;
    }
    const hit = result.hits[0];
    focusPlace({ id: hit.id, name: hit.name, address: hit.address, lng: hit.lng, lat: hit.lat, kind: hit.kind });
    say(`${hit.name}. ${hit.address}`);
    return;
  }
  try {
    const result = await askCopilot({ data: { question: text, context: contextBrief() } });
    say(result.ok ? result.text : result.error);
  } catch (error) {
    say(error instanceof Error ? error.message : "The copilot did not answer.");
  }
}

export function distanceFromHere(lng: number, lat: number) {
  const origin = useNav.getState().origin() ?? useNav.getState().fix;
  if (!origin) return null;
  return haversine([origin.lng, origin.lat], [lng, lat]);
}

export function energyFor(distanceM: number) {
  const vehicle = useNav.getState().activeVehicle();
  if (vehicle.type !== "ev" || !vehicle.consumptionPer100) return null;
  const kwh = (distanceM / 1000 / 100) * vehicle.consumptionPer100;
  return {
    kwh,
    soc: vehicle.soc != null && vehicle.batteryKwh && vehicle.batteryKwh > 0 ? vehicle.soc - (kwh / vehicle.batteryKwh) * 100 : null,
  };
}

export const FEATURED_DRIVE = {
  from: {
    id: "roodepoort",
    name: "Roodepoort",
    address: "Roodepoort, City of Johannesburg, Gauteng, South Africa",
    lng: 27.9455637,
    lat: -26.1810762,
    kind: "suburb",
  },
  to: {
    id: "sandton-city",
    name: "Sandton City",
    address: "Sandton City, Sandton, Johannesburg, Gauteng, South Africa",
    lng: 28.0524052,
    lat: -26.1090427,
    kind: "mall",
  },
} as const satisfies { from: Place; to: Place };

export async function previewBetween(from: Place, to: Place) {
  const state = useNav.getState();
  if (haversine([from.lng, from.lat], [to.lng, to.lat]) < 80) {
    state.flash("Those two places are the same point. Pick a different destination.");
    return;
  }
  state.flash(`Calculating ${from.name} to ${to.name}…`);
  try {
    const result = await planRoute({
      data: {
        from: { lng: from.lng, lat: from.lat },
        to: { lng: to.lng, lat: to.lat },
        avoidTolls: state.settings.avoidTolls,
      },
    });
    if (!result.ok) {
      useNav.getState().flash(result.error);
      return;
    }
    useNav.getState().setSession({
      id: crypto.randomUUID(),
      destination: to,
      originLabel: from.name,
      routes: result.routes,
      selectedId: result.routes[0]?.id ?? "",
      phase: "choose",
      preview: false,
      revision: 0,
      tollNote: result.tollNote,
      startedAt: null,
    });
    useNav.getState().startDrive(true);
    useNav.getState().flash("Preview only. The dot follows the calculated roads. It is not your location.");
    playSound("ok", state.settings.sfxEnabled, state.settings.sfxVolume);
  } catch (error) {
    useNav.getState().flash(error instanceof Error ? error.message : "Routing failed.");
  }
}

export async function previewSearch(fromQuery: string, toQuery: string) {
  const lookup = async (q: string): Promise<Place | string> => {
    const text = q.trim();
    if (text.length < 2) return "Type at least two characters for each place.";
    const result = await searchPlaces({ data: { q: text, lat: null, lng: null, bounded: false, span: 0.12 } });
    if (!result.ok) return result.error;
    const hit = result.hits[0];
    if (!hit) return `No OpenStreetMap match for ${text}.`;
    return { id: hit.id, name: hit.name, address: hit.address, lng: hit.lng, lat: hit.lat, kind: hit.kind };
  };
  useNav.getState().flash("Looking up both places on OpenStreetMap…");
  const from = await lookup(fromQuery);
  if (typeof from === "string") {
    useNav.getState().flash(from);
    return;
  }
  const to = await lookup(toQuery);
  if (typeof to === "string") {
    useNav.getState().flash(to);
    return;
  }
  await previewBetween(from, to);
}
