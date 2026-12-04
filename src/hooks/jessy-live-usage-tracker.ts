import { extractGeminiUsageMetadata } from "@/domain/ai-token-pricing";
import type { LiveVoiceUsageEventItem } from "@/schemas/ai-usage.schema";
import type { LiveVoiceSessionResponse } from "@/schemas/live-voice.schema";

export class JessyLiveUsageTracker {
  private sessionId: string | null = null;
  private reportToken: string | null = null;
  private model: string = "";
  private startedAtMs: number = Date.now();
  private seq: number = 0;
  private pending: LiveVoiceUsageEventItem[] = [];
  private finalized: boolean = false;
  private unloadHandler: (() => void) | null = null;

  attachSession(meta: LiveVoiceSessionResponse): void {
    if (meta.usageSessionId && meta.usageReportToken) {
      this.sessionId = meta.usageSessionId;
      this.reportToken = meta.usageReportToken;
    }
    this.model = meta.model;
    this.finalized = false;
    if (typeof window !== "undefined" && !this.unloadHandler) {
      this.unloadHandler = () => this.flushFinal();
      window.addEventListener("pagehide", this.unloadHandler);
    }
  }

  getResumeCredentials(): { usageSessionId: string; usageReportToken: string } | undefined {
    if (!this.sessionId || !this.reportToken) return undefined;
    return { usageSessionId: this.sessionId, usageReportToken: this.reportToken };
  }

  recordUsageMetadata(raw: unknown): void {
    const counts = extractGeminiUsageMetadata(raw);
    if (!counts) return;
    this.seq += 1;
    this.pending.push({
      clientEventKey: `turn-${this.seq}`,
      promptTokens: counts.promptTokens,
      outputTokens: counts.outputTokens,
      cachedTokens: counts.cachedTokens,
      thinkingTokens: counts.thinkingTokens,
      totalTokens: counts.totalTokens,
      model: this.model || undefined,
      occurredAt: new Date().toISOString(),
    });
  }

  private getDurationSec(): number {
    return Math.max(0, Math.min(3600, Math.round((Date.now() - this.startedAtMs) / 1000)));
  }

  flushIncremental(): void {
    if (!this.sessionId || !this.reportToken || this.pending.length === 0) return;
    const batch = this.pending.splice(0, 50);
    const body = JSON.stringify({
      sessionId: this.sessionId,
      reportToken: this.reportToken,
      events: batch,
      durationSec: this.getDurationSec(),
      isFinal: false,
    });

    void fetch("/api/voice/usage", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
      keepalive: true,
    }).catch(() => {
      // Fail-open: never disturb active voice call
    });
  }

  flushFinal(): void {
    if (typeof window !== "undefined" && this.unloadHandler) {
      window.removeEventListener("pagehide", this.unloadHandler);
      this.unloadHandler = null;
    }
    if (this.finalized || !this.sessionId || !this.reportToken) return;
    this.finalized = true;
    const batch = this.pending.splice(0, 50);
    const body = JSON.stringify({
      sessionId: this.sessionId,
      reportToken: this.reportToken,
      events: batch,
      durationSec: this.getDurationSec(),
      isFinal: true,
    });

    if (typeof navigator !== "undefined" && typeof navigator.sendBeacon === "function") {
      try {
        const sent = navigator.sendBeacon(
          "/api/voice/usage",
          new Blob([body], { type: "application/json" })
        );
        if (sent) return;
      } catch {
        // fallback to fetch keepalive below
      }
    }

    void fetch("/api/voice/usage", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
      keepalive: true,
    }).catch(() => {});
  }
}
