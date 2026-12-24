"use client";

export const CREATING_ORDER_SPOKEN_TEXT =
  "กำลังสร้างออเดอร์นะคะ กรุณารอสักครู่ค่ะ";

let lastAnnouncedAt = 0;

function playSoftConfirmationChime(): void {
  if (typeof window === "undefined") return;
  const AudioCtx = window.AudioContext;
  if (!AudioCtx) return;

  try {
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const notes = [587.33, 880]; // D5 -> A5 gentle two-note chime

    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now + idx * 0.09);
      gain.gain.setValueAtTime(0.0001, now + idx * 0.09);
      gain.gain.exponentialRampToValueAtTime(0.07, now + idx * 0.09 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.09 + 0.14);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.09);
      osc.stop(now + idx * 0.09 + 0.16);
    });

    window.setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 500);
  } catch {
    // Ignore autoplay/WebView audio restrictions
  }
}

function speakThaiPhrase(text: string): void {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
  try {
    const synth = window.speechSynthesis;
    synth.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = "th-TH";
    utterance.rate = 1.05;
    utterance.pitch = 1.05;

    const voices = synth.getVoices();
    const thaiVoice =
      voices.find((v) => /th[-_]?th/i.test(v.lang) && /female|premwadee|niwat|kanya|google/i.test(v.name)) ??
      voices.find((v) => /^th/i.test(v.lang));
    if (thaiVoice) {
      utterance.voice = thaiVoice;
    }
    synth.speak(utterance);
  } catch {
    // Ignore unsupported or blocked speechSynthesis
  }
}

export function announceOrderSubmittingFeedback(
  text: string = CREATING_ORDER_SPOKEN_TEXT
): void {
  const now = Date.now();
  if (now - lastAnnouncedAt < 2_500) return;
  lastAnnouncedAt = now;

  playSoftConfirmationChime();
  speakThaiPhrase(text);
}

export function stopOrderSubmittingFeedback(): void {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // ignore
  }
}
