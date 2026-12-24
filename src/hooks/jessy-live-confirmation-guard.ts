import {
  LIVE_CONFIRMATION_FALLBACK_DELAY_MS,
  shouldTriggerClientConfirmationFallback,
} from "@/domain/jessy-live-confirmation";
import type { LiveTranscriptItem } from "@/domain/jessy-live-transcript";

export interface LiveConfirmationGuardController {
  scheduleIfEligible: () => void;
  cancel: () => void;
}

export function createLiveConfirmationGuard(params: {
  getTranscript: () => readonly LiveTranscriptItem[];
  getItemCount: () => number;
  hasCreatedOrder: () => boolean;
  isSubmitting: () => boolean;
  isCurrent: () => boolean;
  onTrigger: () => void;
  delayMs?: number;
}): LiveConfirmationGuardController {
  const delayMs = params.delayMs ?? LIVE_CONFIRMATION_FALLBACK_DELAY_MS;
  let timerId: number | null = null;

  const cancel = () => {
    if (timerId !== null) {
      window.clearTimeout(timerId);
      timerId = null;
    }
  };

  const scheduleIfEligible = () => {
    const eligible = shouldTriggerClientConfirmationFallback({
      transcript: params.getTranscript(),
      itemCount: params.getItemCount(),
      hasCreatedOrder: params.hasCreatedOrder(),
      isSubmitting: params.isSubmitting(),
    });
    if (!eligible) return;

    cancel();
    timerId = window.setTimeout(() => {
      timerId = null;
      if (!params.isCurrent()) return;
      const stillEligible = shouldTriggerClientConfirmationFallback({
        transcript: params.getTranscript(),
        itemCount: params.getItemCount(),
        hasCreatedOrder: params.hasCreatedOrder(),
        isSubmitting: params.isSubmitting(),
      });
      if (stillEligible) {
        params.onTrigger();
      }
    }, delayMs);
  };

  return { scheduleIfEligible, cancel };
}
