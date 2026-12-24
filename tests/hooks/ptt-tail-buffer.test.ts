import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  createPttTailController,
  PTT_TAIL_CAPTURE_MS,
} from "@/hooks/jessy-live-ptt-tail";
import { announceOrderSubmittingFeedback } from "@/lib/audio/voice-order-feedback";

describe("PTT tail-buffer controller", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    if (typeof globalThis.window === "undefined") {
      (globalThis as unknown as { window: typeof globalThis }).window = globalThis;
    }
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("delays mic mute and activityEnd by PTT_TAIL_CAPTURE_MS so trailing syllables are not clipped", () => {
    const onFinalize = vi.fn();
    const ctrl = createPttTailController();

    ctrl.scheduleRelease(onFinalize);
    expect(ctrl.hasPending()).toBe(true);
    expect(onFinalize).not.toHaveBeenCalled();

    vi.advanceTimersByTime(PTT_TAIL_CAPTURE_MS - 1);
    expect(onFinalize).not.toHaveBeenCalled();

    vi.advanceTimersByTime(1);
    expect(onFinalize).toHaveBeenCalledTimes(1);
    expect(ctrl.hasPending()).toBe(false);
  });

  it("cancels pending tail finalize when user presses PTT again before timeout", () => {
    const onFinalize = vi.fn();
    const ctrl = createPttTailController();

    ctrl.scheduleRelease(onFinalize);
    vi.advanceTimersByTime(100);
    ctrl.cancel();

    expect(ctrl.hasPending()).toBe(false);
    vi.advanceTimersByTime(PTT_TAIL_CAPTURE_MS);
    expect(onFinalize).not.toHaveBeenCalled();
  });

  it("does not invoke browser speechSynthesis TTS during order submitting feedback", () => {
    const speakSpy = vi.fn();
    (globalThis.window as unknown as { speechSynthesis?: { speak: typeof speakSpy; cancel: () => void } }).speechSynthesis = {
      speak: speakSpy,
      cancel: vi.fn(),
    };

    announceOrderSubmittingFeedback();
    expect(speakSpy).not.toHaveBeenCalled();
  });
});
