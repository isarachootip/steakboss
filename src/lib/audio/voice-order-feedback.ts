"use client";

let lastAnnouncedAt = 0;

function playChimeNotes(notes: ReadonlyArray<number>, stepSec: number, peakGain: number): void {
  if (typeof window === "undefined") return;
  const AudioCtx = window.AudioContext;
  if (!AudioCtx) return;

  try {
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    notes.forEach((freq, idx) => {
      const start = now + idx * stepSec;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(peakGain, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.16);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.18);
    });

    window.setTimeout(() => {
      void ctx.close().catch(() => {});
    }, Math.round((notes.length * stepSec + 0.35) * 1000));
  } catch {
    // Ignore autoplay/WebView audio restrictions
  }
}

export function announceOrderSubmittingFeedback(): void {
  const now = Date.now();
  if (now - lastAnnouncedAt < 2_500) return;
  lastAnnouncedAt = now;
  playChimeNotes([587.33, 880], 0.09, 0.07);
}

export function playOrderCreatedSuccessChime(): void {
  playChimeNotes([659.25, 880, 1046.5], 0.08, 0.08);
}

export function stopOrderSubmittingFeedback(): void {
  // Pure WebAudio chimes self-terminate; no browser TTS to cancel.
}
