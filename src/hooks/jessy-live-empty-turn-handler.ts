import { shouldTriggerClientConfirmationFallback } from "@/domain/jessy-live-confirmation";
import type { LiveTranscriptItem } from "@/domain/jessy-live-transcript";
import { logLiveDiag } from "./jessy-live-diagnostics";
import type { LiveSessionRunnerDeps } from "./jessy-live-runner-types";

export const UNCLEAR_SPEECH_SYSTEM_HINT =
  "ฟังไม่ชัด ลองพูดอีกครั้งหรือกดปุ่มยืนยันด้านบนค่ะ";

export const EMPTY_TURN_NUDGE_PROMPT =
  "ลูกค้าเพิ่งพูดตอบกลับเมื่อสักครู่ กรุณาตอบรับสั้นๆ 1 ประโยคเป็นภาษาไทยทันที (หากลูกค้ายืนยันสั่งซื้อและข้อมูลครบแล้วให้เรียก submit_confirmed_order ทันที หากฟังไม่ชัดให้ขอให้พูดซ้ำหรือชวนกดปุ่มยืนยันด้านบน)";

const UNCLEAR_HINT_COOLDOWN_MS = 4_000;

export interface LiveEmptyTurnHandler {
  handleEmptyTurn: () => void;
  handleUnintelligibleInput: () => void;
  markRealOutput: () => void;
  reset: () => void;
}

export function createEmptyTurnHandler(params: {
  getTranscript: () => readonly LiveTranscriptItem[];
  getItemCount: () => number;
  hasCreatedOrder: () => boolean;
  isSubmitting: () => boolean;
  onConfirmImmediately: () => void;
  sendNudge: (prompt: string) => boolean;
  pushSystemHint: (message: string) => void;
  triggerReconnect: () => void;
}): LiveEmptyTurnHandler {
  let consecutiveEmptyTurns = 0;
  let lastHintAt = 0;

  const emitUnclearHint = () => {
    const now = Date.now();
    if (now - lastHintAt < UNCLEAR_HINT_COOLDOWN_MS) return;
    lastHintAt = now;
    params.pushSystemHint(UNCLEAR_SPEECH_SYSTEM_HINT);
  };

  return {
    markRealOutput() {
      consecutiveEmptyTurns = 0;
    },

    reset() {
      consecutiveEmptyTurns = 0;
      lastHintAt = 0;
    },

    handleUnintelligibleInput() {
      if (params.hasCreatedOrder() || params.isSubmitting()) return;
      emitUnclearHint();
    },

    handleEmptyTurn() {
      if (params.hasCreatedOrder() || params.isSubmitting()) return;

      const canAutoConfirm = shouldTriggerClientConfirmationFallback({
        transcript: params.getTranscript(),
        itemCount: params.getItemCount(),
        hasCreatedOrder: params.hasCreatedOrder(),
        isSubmitting: params.isSubmitting(),
      });
      if (canAutoConfirm) {
        consecutiveEmptyTurns = 0;
        params.onConfirmImmediately();
        return;
      }

      consecutiveEmptyTurns += 1;
      if (consecutiveEmptyTurns === 1) {
        const nudged = params.sendNudge(EMPTY_TURN_NUDGE_PROMPT);
        if (nudged) return;
      }

      consecutiveEmptyTurns = 0;
      emitUnclearHint();
      params.triggerReconnect();
    },
  };
}

export function createRunnerEmptyTurnHandler(params: {
  deps: LiveSessionRunnerDeps;
  isCurrent: () => boolean;
  hasCreatedOrder: () => boolean;
  isSubmitting: () => boolean;
  cancelConfirmGuard: () => void;
  triggerReconnect: () => void;
}): LiveEmptyTurnHandler {
  const { deps, isCurrent, hasCreatedOrder, isSubmitting, cancelConfirmGuard, triggerReconnect } = params;
  return createEmptyTurnHandler({
    getTranscript: () => deps.transcriptRef.current,
    getItemCount: () => deps.orderStateRef.current.items.length,
    hasCreatedOrder,
    isSubmitting,
    onConfirmImmediately: () => {
      cancelConfirmGuard();
      logLiveDiag("confirmation_guard_trigger", {
        source: "empty_turn",
        itemCount: deps.orderStateRef.current.items.length,
      });
      void deps.submitOrderUnifiedRef?.current?.("AUTO_GUARD");
    },
    sendNudge: (prompt) => {
      if (!isCurrent() || !deps.liveHandleRef.current) return false;
      try {
        deps.liveHandleRef.current.session.sendClientContent({
          turns: [{ role: "user", parts: [{ text: prompt }] }],
          turnComplete: true,
        });
        deps.triggerWatchdogRef.current?.();
        return true;
      } catch {
        return false;
      }
    },
    pushSystemHint: (msg) => deps.pushTranscript("SYSTEM", msg),
    triggerReconnect,
  });
}
