import { formatDistance } from "@/lib/nav/geo";
import type { Step } from "@/lib/nav/types";

const AF = ["", "eerste", "tweede", "derde", "vierde", "vyfde", "sesde", "sewende", "agtste"];
const EN = ["", "first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth"];

function onto(step: Step, lang: "en" | "af") {
  const road = [step.ref, step.name].filter(Boolean).join(" ");
  if (!road) return "";
  return lang === "af" ? ` op ${road}` : ` onto ${road}`;
}

function turn(modifier: string | null, lang: "en" | "af") {
  const key = modifier ?? "straight";
  const en: Record<string, string> = {
    uturn: "make a U-turn", "sharp right": "turn sharp right", right: "turn right", "slight right": "bear right",
    straight: "continue straight", "slight left": "bear left", left: "turn left", "sharp left": "turn sharp left",
  };
  const af: Record<string, string> = {
    uturn: "maak 'n U-draai", "sharp right": "draai skerp regs", right: "draai regs", "slight right": "hou effens regs",
    straight: "hou reguit", "slight left": "hou effens links", left: "draai links", "sharp left": "draai skerp links",
  };
  return (lang === "af" ? af : en)[key] ?? (lang === "af" ? "hou reguit" : "continue");
}

function core(step: Step, lang: "en" | "af"): string {
  const road = onto(step, lang);
  const type = step.type;
  if (type === "arrive") return lang === "af" ? "Jy nader jou bestemming" : "You are approaching your destination";
  if (type === "depart") return lang === "af" ? `Begin${road}` : `Head${road || " out"}`;
  if (type === "roundabout" || type === "rotary" || type === "exit roundabout") {
    const n = step.exit ?? 1;
    if (lang === "af") return `By die verkeersirkel, neem die ${AF[n] ?? `${n}de`} afrit${road}`;
    return `At the roundabout, take the ${EN[n] ?? `${n}th`} exit${road}`;
  }
  if (type === "merge") return (lang === "af" ? "Voeg saam" : "Merge") + road;
  if (type === "on ramp") return (lang === "af" ? "Neem die oprit" : "Take the ramp") + road;
  if (type === "off ramp") return (lang === "af" ? "Neem die afrit" : "Take the exit") + road;
  if (type === "fork") {
    const left = step.modifier?.includes("left");
    if (lang === "af") return (left ? "Hou links" : "Hou regs") + road;
    return (left ? "Keep left" : "Keep right") + road;
  }
  if (type === "continue" || type === "new name") return (lang === "af" ? "Gaan voort" : "Continue") + road;
  const phrase = turn(step.modifier, lang);
  return phrase.charAt(0).toUpperCase() + phrase.slice(1) + road;
}

export function instruction(step: Step, detail: "short" | "full", lang: "en" | "af", distanceM: number | null, units: "km" | "mi") {
  const base = core(step, lang);
  if (detail === "short" || distanceM == null || step.type === "arrive") return `${base}.`;
  const dist = formatDistance(distanceM, units);
  const lower = base.charAt(0).toLowerCase() + base.slice(1);
  return lang === "af" ? `Oor ${dist}, ${lower}.` : `In ${dist}, ${lower}.`;
}

export function arrivedLine(lang: "en" | "af") {
  return lang === "af" ? "Jy het aangekom." : "You have arrived.";
}

export function rerouteLine(lang: "en" | "af") {
  return lang === "af" ? "Jou roete is opgedateer." : "Your route has been updated.";
}
