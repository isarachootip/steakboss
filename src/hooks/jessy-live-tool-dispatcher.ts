import {
  FunctionResponseScheduling,
  type FunctionCall,
  type FunctionResponse,
} from "@google/genai";
import { LIVE_TOOL_TIMEOUT_MS, withTimeout } from "@/domain/gemini-resilience";

const NON_BLOCKING_TOOL_NAMES = new Set(["submit_confirmed_order"]);

export interface LiveToolDispatcherOptions {
  timeoutMs?: number;
  executeCall: (call: FunctionCall) => Promise<Record<string, unknown>>;
  sendToolResponse: (functionResponses: FunctionResponse[]) => void;
  onToolResponseSent?: (toolNames: string[]) => void;
  isClosed: () => boolean;
}

export interface LiveToolDispatcher {
  dispatch: (calls: FunctionCall[]) => Promise<void>;
  cancelIds: (ids: ReadonlyArray<string>) => void;
  reset: () => void;
}

export function createLiveToolDispatcher(options: LiveToolDispatcherOptions): LiveToolDispatcher {
  const timeoutMs = options.timeoutMs ?? LIVE_TOOL_TIMEOUT_MS;
  const cancelledIds = new Set<string>();

  return {
    cancelIds(ids: ReadonlyArray<string>) {
      for (const id of ids) {
        if (id) cancelledIds.add(id);
      }
    },

    reset() {
      cancelledIds.clear();
    },

    async dispatch(calls: FunctionCall[]) {
      if (calls.length === 0) return;

      const activeResponses: FunctionResponse[] = [];
      for (const call of calls) {
        if (options.isClosed()) return;
        const callId = call.id ?? "";
        if (callId && cancelledIds.has(callId)) {
          cancelledIds.delete(callId);
          continue;
        }

        let response: Record<string, unknown>;
        try {
          response = await withTimeout(
            options.executeCall(call),
            timeoutMs,
            call.name || "live_tool"
          );
        } catch (err) {
          const detail = err instanceof Error ? err.message : "unknown error";
          const isTimeout = /timed out/i.test(detail);
          response = {
            ok: false,
            error: isTimeout
              ? "ระบบตอบสนองช้าเกินกำหนด (หมดเวลา) กรุณาลองใหม่อีกครั้งค่ะ"
              : `ดำเนินการไม่สำเร็จชั่วคราว (${detail})`,
          };
        }

        if (callId && cancelledIds.has(callId)) {
          cancelledIds.delete(callId);
          continue;
        }
        const fnResp: FunctionResponse = { id: call.id, name: call.name, response };
        if (call.name && NON_BLOCKING_TOOL_NAMES.has(call.name)) {
          fnResp.scheduling = FunctionResponseScheduling.WHEN_IDLE;
        }
        activeResponses.push(fnResp);
      }

      if (options.isClosed()) return;
      if (activeResponses.length > 0) {
        try {
          options.sendToolResponse(activeResponses);
          options.onToolResponseSent?.(
            activeResponses.map((r) => r.name || "").filter(Boolean)
          );
        } catch {
          // ignore if socket is already closing
        }
      }
    },
  };
}
