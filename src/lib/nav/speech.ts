export function speak(text: string, opts: { enabled: boolean; volume: number; rate: number; lang: "en" | "af" }) {
  if (!opts.enabled || typeof window === "undefined" || !window.speechSynthesis) return;
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.rate = Math.min(1.2, Math.max(0.8, opts.rate));
  utterance.volume = Math.min(1, Math.max(0, opts.volume));
  utterance.lang = opts.lang === "af" ? "af-ZA" : "en-ZA";
  const voices = window.speechSynthesis.getVoices();
  const voice = voices.find((item) => item.lang.toLowerCase().startsWith(opts.lang)) ?? voices.find((item) => item.lang.toLowerCase().startsWith("en"));
  if (voice) utterance.voice = voice;
  window.speechSynthesis.cancel();
  window.speechSynthesis.speak(utterance);
}

export function voiceSupported() {
  return typeof window !== "undefined" && "speechSynthesis" in window;
}

export function stopSpeaking() {
  window.speechSynthesis?.cancel();
}
