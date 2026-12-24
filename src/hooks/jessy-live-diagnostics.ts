export type LiveDiagEvent =
  | "connect_start"
  | "setup_complete"
  | "usage"
  | "resumption_update"
  | "tool_call"
  | "confirmation_guard_trigger"
  | "empty_turn"
  | "rollover"
  | "recovery"
  | "mode_switch"
  | "close"
  | "error";

export function logLiveDiag(
  event: LiveDiagEvent,
  detail: Record<string, unknown> = {}
): void {
  if (typeof console === "undefined" || typeof console.info !== "function") return;
  try {
    console.info(`[JESSY_LIVE_DIAG] ${event}`, {
      ts: new Date().toISOString(),
      ...detail,
    });
  } catch {
    // ignore console errors in constrained environments
  }
}
