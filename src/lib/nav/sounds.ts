let ctx: AudioContext | null = null;

function audio() {
  if (typeof window === "undefined") return null;
  const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!ctx) ctx = new Ctor();
  if (ctx.state === "suspended") void ctx.resume();
  return ctx;
}

function tone(freq: number, dur: number, gain: number, type: OscillatorType, when = 0) {
  const ac = audio();
  if (!ac) return;
  const t = ac.currentTime + when;
  const osc = ac.createOscillator();
  const amp = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  amp.gain.setValueAtTime(0.0001, t);
  amp.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t + 0.012);
  amp.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(amp);
  amp.connect(ac.destination);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

export type SoundName = "tap" | "ok" | "alert" | "arrive" | "mic" | "boot" | "launch" | "reroute";

export function playSound(name: SoundName, enabled: boolean, volume: number) {
  if (!enabled || volume <= 0) return;
  const v = Math.min(0.1, 0.02 + volume * 0.07);
  if (name === "tap") tone(680, 0.04, v * 0.6, "sine");
  if (name === "ok") {
    tone(523, 0.07, v, "sine");
    tone(784, 0.1, v, "sine", 0.06);
  }
  if (name === "alert") {
    tone(494, 0.09, v, "triangle");
    tone(370, 0.12, v, "triangle", 0.08);
  }
  if (name === "arrive") {
    tone(523, 0.08, v, "sine");
    tone(659, 0.08, v, "sine", 0.07);
    tone(784, 0.14, v, "sine", 0.14);
  }
  if (name === "mic") tone(880, 0.06, v * 0.7, "sine");
  if (name === "boot") {
    tone(196, 0.2, v * 0.7, "sine");
    tone(392, 0.24, v * 0.65, "sine", 0.14);
    tone(784, 0.32, v * 0.4, "triangle", 0.3);
  }
  if (name === "launch") {
    tone(330, 0.09, v, "sine");
    tone(440, 0.11, v, "sine", 0.09);
    tone(554, 0.13, v, "sine", 0.18);
    tone(880, 0.24, v * 0.65, "triangle", 0.28);
  }
  if (name === "reroute") {
    tone(494, 0.07, v, "sine");
    tone(659, 0.12, v, "sine", 0.08);
  }
}
