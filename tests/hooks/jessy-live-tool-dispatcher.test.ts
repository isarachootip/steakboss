import { describe, expect, it, vi } from "vitest";
import { createLiveToolDispatcher } from "@/hooks/jessy-live-tool-dispatcher";

describe("LiveToolDispatcher (anti-freeze tool execution)", () => {
  it("always returns a structured error response instead of throwing when a tool fails", async () => {
    const sendResponses = vi.fn();
    const dispatcher = createLiveToolDispatcher({
      timeoutMs: 200,
      executeCall: async () => {
        throw new Error("network down");
      },
      sendToolResponse: sendResponses,
      isClosed: () => false,
    });

    await dispatcher.dispatch([{ id: "c1", name: "update_cart_items", args: {} }]);

    expect(sendResponses).toHaveBeenCalledTimes(1);
    expect(sendResponses).toHaveBeenCalledWith([
      {
        id: "c1",
        name: "update_cart_items",
        response: { ok: false, error: "ดำเนินการไม่สำเร็จชั่วคราว (network down)" },
      },
    ]);
  });

  it("returns a timeout error response when a tool hangs beyond timeoutMs", async () => {
    const sendResponses = vi.fn();
    const dispatcher = createLiveToolDispatcher({
      timeoutMs: 20,
      executeCall: () => new Promise(() => {}),
      sendToolResponse: sendResponses,
      isClosed: () => false,
    });

    await dispatcher.dispatch([{ id: "c2", name: "submit_confirmed_order", args: {} }]);

    expect(sendResponses).toHaveBeenCalledTimes(1);
    const payload = sendResponses.mock.calls[0]![0] as Array<{
      id: string;
      response: { ok: boolean; error: string };
    }>;
    expect(payload[0]!.id).toBe("c2");
    expect(payload[0]!.response.ok).toBe(false);
    expect(payload[0]!.response.error).toContain("หมดเวลา");
  });

  it("omits cancelled tool call IDs when toolCallCancellation arrives mid-execution", async () => {
    const sendResponses = vi.fn();
    let releaseCall1!: () => void;
    const dispatcher = createLiveToolDispatcher({
      timeoutMs: 500,
      executeCall: async (call) => {
        if (call.id === "c1") {
          await new Promise<void>((resolve) => {
            releaseCall1 = resolve;
          });
        }
        return { ok: true, id: call.id };
      },
      sendToolResponse: sendResponses,
      isClosed: () => false,
    });

    const pending = dispatcher.dispatch([
      { id: "c1", name: "update_cart_items", args: {} },
      { id: "c2", name: "search_catalog", args: {} },
    ]);

    dispatcher.cancelIds(["c1"]);
    releaseCall1();
    await pending;

    expect(sendResponses).toHaveBeenCalledTimes(1);
    expect(sendResponses).toHaveBeenCalledWith([
      { id: "c2", name: "search_catalog", response: { ok: true, id: "c2" } },
    ]);
  });
});
