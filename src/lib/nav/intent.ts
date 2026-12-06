import type { Incident, NavSession, Place } from "@/lib/nav/types";
import { reportMeta } from "@/lib/nav/types";

export type Intent =
  | { kind: "search"; query: string; speak: string }
  | { kind: "saved"; label: "Home" | "Work"; speak: string }
  | { kind: "tolls"; avoid: boolean; speak: string }
  | { kind: "fastest"; speak: string }
  | { kind: "traffic"; speak: string }
  | { kind: "ai" };

export function interpret(raw: string, incidents: Incident[]): Intent {
  const text = raw.trim().toLowerCase();
  if (!text) return { kind: "ai" };
  if (/(take me home|navigate home|go home|^home$)/.test(text)) return { kind: "saved", label: "Home", speak: "Looking up your saved home." };
  if (/(take me to work|go to work|^work$)/.test(text)) return { kind: "saved", label: "Work", speak: "Looking up your saved work." };
  if (/avoid toll/.test(text)) return { kind: "tolls", avoid: true, speak: "Toll roads will be excluded on the next route when the engine allows it." };
  if (/allow toll|use toll/.test(text)) return { kind: "tolls", avoid: false, speak: "Toll roads are allowed again." };
  if (/quickest|fastest route/.test(text)) return { kind: "fastest", speak: "Selecting the fastest calculated route." };
  if (/traffic ahead|is there traffic|any traffic/.test(text)) {
    if (incidents.length === 0) {
      return { kind: "traffic", speak: "No community reports are loaded in this map view. That is not a live traffic reading." };
    }
    const counts = new Map<string, number>();
    for (const item of incidents) {
      const label = reportMeta(item.category)?.label ?? item.category;
      counts.set(label, (counts.get(label) ?? 0) + 1);
    }
    const parts = [...counts.entries()].map(([label, n]) => `${n} ${label.toLowerCase()}`);
    return { kind: "traffic", speak: `In this map view: ${parts.join(", ")}. These are community reports, not live traffic.` };
  }
  const table: [RegExp, string, string][] = [
    [/fuel|petrol|gas station/, "fuel station", "Searching OpenStreetMap for fuel stations."],
    [/charg(e|ing)/, "charging station", "Searching OpenStreetMap for charging stations."],
    [/restaurant|food|hungry|eat/, "restaurant", "Searching OpenStreetMap for restaurants."],
    [/hospital|clinic/, "hospital", "Searching OpenStreetMap for hospitals."],
    [/parking|safely stop|rest area/, "parking", "Searching OpenStreetMap for parking. These are mapped places, not a safety inspection."],
    [/grocer|supermarket/, "supermarket", "Searching OpenStreetMap for supermarkets."],
    [/airport/, "airport", "Searching OpenStreetMap for airports."],
  ];
  for (const [pattern, query, speak] of table) {
    if (pattern.test(text)) return { kind: "search", query, speak };
  }
  return { kind: "ai" };
}

export type SavedLookup = Place | undefined;
