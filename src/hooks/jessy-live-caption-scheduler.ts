export interface LiveCaptionScheduler {
  scheduleCaption: (delayMs: number, run: () => void) => void;
  scheduleTurnComplete: (delayMs: number, run: () => void) => void;
  flushPendingCaptions: () => void;
  clearAllTimers: () => void;
}

export function createLiveCaptionScheduler(): LiveCaptionScheduler {
  const pendingCaptions = new Map<number, () => void>();
  let turnCompleteTimer: number | null = null;

  return {
    scheduleCaption(delayMs, run) {
      if (delayMs <= 40) {
        run();
        return;
      }
      const id = window.setTimeout(() => {
        pendingCaptions.delete(id);
        run();
      }, delayMs);
      pendingCaptions.set(id, run);
    },

    scheduleTurnComplete(delayMs, run) {
      if (turnCompleteTimer !== null) window.clearTimeout(turnCompleteTimer);
      if (delayMs <= 40) {
        turnCompleteTimer = null;
        run();
        return;
      }
      turnCompleteTimer = window.setTimeout(() => {
        turnCompleteTimer = null;
        run();
      }, delayMs);
    },

    flushPendingCaptions() {
      const entries = Array.from(pendingCaptions.entries());
      pendingCaptions.clear();
      for (const [id, run] of entries) {
        window.clearTimeout(id);
        run();
      }
    },

    clearAllTimers() {
      for (const id of pendingCaptions.keys()) window.clearTimeout(id);
      pendingCaptions.clear();
      if (turnCompleteTimer !== null) {
        window.clearTimeout(turnCompleteTimer);
        turnCompleteTimer = null;
      }
    },
  };
}
