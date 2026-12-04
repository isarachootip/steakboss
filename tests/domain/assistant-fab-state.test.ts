import { describe, expect, it } from "vitest";
import { resolveAssistantFabState } from "@/domain/assistant-fab-state";

describe("resolveAssistantFabState", () => {
  it("opens panel when closed and no call is active", () => {
    const state = resolveAssistantFabState({
      panelOpen: false,
      activeTab: "VOICE",
      voiceStatus: "IDLE",
      talkMode: "PTT",
      isPttHolding: false,
      isMuted: false,
    });

    expect(state.action).toBe("OPEN_PANEL");
    expect(state.tone).toBe("GOLD");
    expect(state.caption).toBeNull();
    expect(state.disabled).toBe(false);
  });

  it("closes or minimizes panel when open on CHAT tab", () => {
    const idleChat = resolveAssistantFabState({
      panelOpen: true,
      activeTab: "CHAT",
      voiceStatus: "IDLE",
      talkMode: "PTT",
      isPttHolding: false,
      isMuted: false,
    });
    expect(idleChat.action).toBe("CLOSE_PANEL");
    expect(idleChat.caption).toBeNull();

    const activeChat = resolveAssistantFabState({
      panelOpen: true,
      activeTab: "CHAT",
      voiceStatus: "LISTENING",
      talkMode: "PTT",
      isPttHolding: false,
      isMuted: true,
    });
    expect(activeChat.action).toBe("MINIMIZE_PANEL");
    expect(activeChat.caption).toBeNull();
  });

  it("starts a voice call when open on VOICE tab and idle, ordered, or error", () => {
    const idle = resolveAssistantFabState({
      panelOpen: true,
      activeTab: "VOICE",
      voiceStatus: "IDLE",
      talkMode: "PTT",
      isPttHolding: false,
      isMuted: false,
    });
    expect(idle.action).toBe("START_CALL");
    expect(idle.tone).toBe("GOLD_PULSE");
    expect(idle.caption).toBe("แตะเริ่มคุยเสียง");

    const ordered = resolveAssistantFabState({
      panelOpen: true,
      activeTab: "VOICE",
      voiceStatus: "ORDERED",
      talkMode: "PTT",
      isPttHolding: false,
      isMuted: false,
    });
    expect(ordered.action).toBe("START_CALL");
    expect(ordered.caption).toBe("เริ่มสั่งใหม่");

    const errored = resolveAssistantFabState({
      panelOpen: true,
      activeTab: "VOICE",
      voiceStatus: "ERROR",
      talkMode: "AUTO",
      isPttHolding: false,
      isMuted: false,
    });
    expect(errored.action).toBe("START_CALL");
    expect(errored.caption).toBe("ลองคุยเสียงอีกครั้ง");
  });

  it("disables FAB with busy indicator while connecting or submitting", () => {
    const connecting = resolveAssistantFabState({
      panelOpen: true,
      activeTab: "VOICE",
      voiceStatus: "CONNECTING",
      talkMode: "PTT",
      isPttHolding: false,
      isMuted: false,
    });
    expect(connecting.action).toBe("BUSY");
    expect(connecting.tone).toBe("BUSY");
    expect(connecting.disabled).toBe(true);
    expect(connecting.caption).toBe("กำลังต่อสาย...");

    const submitting = resolveAssistantFabState({
      panelOpen: false,
      activeTab: "VOICE",
      voiceStatus: "SUBMITTING",
      talkMode: "PTT",
      isPttHolding: false,
      isMuted: true,
    });
    expect(submitting.action).toBe("BUSY");
    expect(submitting.disabled).toBe(true);
    expect(submitting.caption).toBe("กำลังยืนยัน...");
  });

  it("acts as PTT hold trigger during active call in PTT mode (open or minimized)", () => {
    const ready = resolveAssistantFabState({
      panelOpen: true,
      activeTab: "VOICE",
      voiceStatus: "LISTENING",
      talkMode: "PTT",
      isPttHolding: false,
      isMuted: true,
    });
    expect(ready.action).toBe("PTT_HOLD");
    expect(ready.tone).toBe("GOLD");
    expect(ready.caption).toBe("กดค้างพูด");
    expect(ready.disabled).toBe(false);

    const holding = resolveAssistantFabState({
      panelOpen: false,
      activeTab: "VOICE",
      voiceStatus: "SPEAKING",
      talkMode: "PTT",
      isPttHolding: true,
      isMuted: false,
    });
    expect(holding.action).toBe("PTT_HOLD");
    expect(holding.tone).toBe("ACTIVE_HOLD");
    expect(holding.caption).toBe("กำลังพูด... ปล่อยเพื่อให้ตอบ");
  });

  it("toggles mute during active call in AUTO mode (open or minimized)", () => {
    const unmuted = resolveAssistantFabState({
      panelOpen: true,
      activeTab: "VOICE",
      voiceStatus: "LISTENING",
      talkMode: "AUTO",
      isPttHolding: false,
      isMuted: false,
    });
    expect(unmuted.action).toBe("TOGGLE_MUTE");
    expect(unmuted.tone).toBe("GOLD");
    expect(unmuted.caption).toBe("เปิดไมค์อยู่ · แตะปิด");

    const muted = resolveAssistantFabState({
      panelOpen: false,
      activeTab: "VOICE",
      voiceStatus: "LISTENING",
      talkMode: "AUTO",
      isPttHolding: false,
      isMuted: true,
    });
    expect(muted.action).toBe("TOGGLE_MUTE");
    expect(muted.tone).toBe("MUTED");
    expect(muted.caption).toBe("ปิดไมค์อยู่ · แตะเปิด");
  });
});
