import { describe, expect, it } from "vitest";
import {
  appendTranscriptChunk,
  createOutputCollapseTracker,
  joinStreamingText,
  sanitizeLiveTranscriptChunk,
} from "@/domain/jessy-live-transcript";

describe("Jessy live transcript streaming joiner", () => {
  it("joins Thai subword chunks without injecting broken spaces", () => {
    let text = "";
    for (const chunk of ["ส", "เต็", "ก", "ไก่", " EC ", "5 ", "ชิ้น", "ครับ"]) {
      text = joinStreamingText(text, chunk);
    }
    expect(text).toBe("สเต็กไก่ EC 5 ชิ้นครับ");
  });

  it("preserves single space between Latin words when needed", () => {
    expect(joinStreamingText("Hello", "world")).toBe("Hello world");
    expect(joinStreamingText("Hello ", "world")).toBe("Hello world");
    expect(joinStreamingText("รับ", "พอร์คชอป")).toBe("รับพอร์คชอป");
  });

  it("merges chunks in the same turn and splits cleanly when startNewBubble is true", () => {
    const s1 = appendTranscriptChunk([], "JESSY", "สวัสดี", false);
    const s2 = appendTranscriptChunk(s1, "JESSY", "ค่ะ", false);
    expect(s2).toHaveLength(1);
    expect(s2[0]?.text).toBe("สวัสดีค่ะ");

    const s3 = appendTranscriptChunk(s2, "JESSY", "รับเมนูไหนดีคะ", true);
    expect(s3).toHaveLength(2);
    expect(s3[1]?.text).toBe("รับเมนูไหนดีคะ");
  });

  it("strips Gemini internal control tokens like <ctrl46> and ignores empty control-only bubbles", () => {
    const pureCtrl = sanitizeLiveTranscriptChunk("<ctrl46><ctrl46><ctrl46>");
    expect(pureCtrl).toEqual({ cleanText: "", controlTokenCount: 3 });

    const mixed = sanitizeLiveTranscriptChunk("สวัสดี<ctrl46>ค่ะ <CTRL12>รับอะไรดีคะ");
    expect(mixed).toEqual({ cleanText: "สวัสดีค่ะ รับอะไรดีคะ", controlTokenCount: 2 });

    const unchanged = appendTranscriptChunk([], "JESSY", "<ctrl46><ctrl46><ctrl46>", true);
    expect(unchanged).toEqual([]);

    const cleaned = appendTranscriptChunk([], "JESSY", "รับทีโบน <ctrl46>1 แพ็คค่ะ", true);
    expect(cleaned).toHaveLength(1);
    expect(cleaned[0]?.text).toBe("รับทีโบน 1 แพ็คค่ะ");
  });

  it("detects output collapse when control tokens repeat without valid text and resets on normal speech", () => {
    const tracker = createOutputCollapseTracker(4);

    expect(tracker.inspect("<ctrl46><ctrl46>").collapsed).toBe(false);
    expect(tracker.inspect("<ctrl46>").collapsed).toBe(false);
    expect(tracker.inspect("<ctrl46>").collapsed).toBe(true);

    // After resetting (e.g. next turn or valid speech), healthy turns should not trip
    tracker.reset();
    expect(tracker.inspect("<ctrl46><ctrl46>").collapsed).toBe(false);
    expect(tracker.inspect("รับทราบค่ะ").collapsed).toBe(false);
    expect(tracker.inspect("<ctrl46><ctrl46>").collapsed).toBe(false);
  });

  it("detects repetitive loop drift and foreign-script hallucination without false positives on Thai/English menus", () => {
    const loopTracker = createOutputCollapseTracker(4);
    expect(loopTracker.inspect("รับพอร์คชอป KP 081-000-0000 2 แพ็คค่ะ").collapsed).toBe(false);
    expect(loopTracker.inspect("ค่ะ ค่ะ ค่ะ ค่ะ ค่ะ").collapsed).toBe(true);

    const langTracker = createOutputCollapseTracker(4);
    expect(langTracker.inspect("สเต๊กเนื้อ PREMIUM 300g ค่ะ").collapsed).toBe(false);
    expect(langTracker.inspect("你好世界这是一个模型漂移测试句子").collapsed).toBe(true);
  });
});
