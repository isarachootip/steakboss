import { describe, expect, it, vi } from "vitest";
import {
  createEmptyTurnHandler,
  UNCLEAR_SPEECH_SYSTEM_HINT,
} from "@/hooks/jessy-live-empty-turn-handler";
import type { LiveTranscriptItem } from "@/domain/jessy-live-transcript";

describe("createEmptyTurnHandler (anti-silence & auto-nudge)", () => {
  it("immediately triggers AUTO_GUARD order submit when user already confirmed on an empty turn", () => {
    const onConfirmImmediately = vi.fn();
    const sendNudge = vi.fn();
    const pushSystemHint = vi.fn();
    const triggerReconnect = vi.fn();

    const transcript: LiveTranscriptItem[] = [
      { id: "1", speaker: "JESSY", text: "สรุปยอดสุทธิ 264 บาท ชำระ QR พร้อมเพย์ ยืนยัน สั่งเลยนะคะ?" },
      { id: "2", speaker: "USER", text: "ยืน หยัด ตระหง่าน" },
    ];

    const handler = createEmptyTurnHandler({
      getTranscript: () => transcript,
      getItemCount: () => 2,
      hasCreatedOrder: () => false,
      isSubmitting: () => false,
      onConfirmImmediately,
      sendNudge,
      pushSystemHint,
      triggerReconnect,
    });

    handler.handleEmptyTurn();

    expect(onConfirmImmediately).toHaveBeenCalledTimes(1);
    expect(sendNudge).not.toHaveBeenCalled();
    expect(triggerReconnect).not.toHaveBeenCalled();
  });

  it("nudges once on first empty turn, then shows unclear hint and reconnects on second consecutive empty turn", () => {
    const onConfirmImmediately = vi.fn();
    const sendNudge = vi.fn(() => true);
    const pushSystemHint = vi.fn();
    const triggerReconnect = vi.fn();

    const transcript: LiveTranscriptItem[] = [
      { id: "1", speaker: "JESSY", text: "สรุปยอดสุทธิ 264 บาท ยืนยัน สั่งเลยนะคะ?" },
      { id: "2", speaker: "USER", text: "ยัง ไง ครับ" },
    ];

    const handler = createEmptyTurnHandler({
      getTranscript: () => transcript,
      getItemCount: () => 2,
      hasCreatedOrder: () => false,
      isSubmitting: () => false,
      onConfirmImmediately,
      sendNudge,
      pushSystemHint,
      triggerReconnect,
    });

    handler.handleEmptyTurn();
    expect(sendNudge).toHaveBeenCalledTimes(1);
    expect(pushSystemHint).not.toHaveBeenCalled();
    expect(triggerReconnect).not.toHaveBeenCalled();

    handler.handleEmptyTurn();
    expect(pushSystemHint).toHaveBeenCalledWith(UNCLEAR_SPEECH_SYSTEM_HINT);
    expect(triggerReconnect).toHaveBeenCalledTimes(1);
  });

  it("resets consecutive empty-turn count after real Jessy output", () => {
    const sendNudge = vi.fn(() => true);
    const triggerReconnect = vi.fn();

    const handler = createEmptyTurnHandler({
      getTranscript: () => [{ id: "1", speaker: "USER", text: "สวัสดี" }],
      getItemCount: () => 0,
      hasCreatedOrder: () => false,
      isSubmitting: () => false,
      onConfirmImmediately: vi.fn(),
      sendNudge,
      pushSystemHint: vi.fn(),
      triggerReconnect,
    });

    handler.handleEmptyTurn();
    expect(sendNudge).toHaveBeenCalledTimes(1);

    handler.markRealOutput();
    handler.handleEmptyTurn();
    expect(sendNudge).toHaveBeenCalledTimes(2);
    expect(triggerReconnect).not.toHaveBeenCalled();
  });
});
