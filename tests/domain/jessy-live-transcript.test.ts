import { describe, expect, it } from "vitest";
import {
  appendTranscriptChunk,
  joinStreamingText,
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
});
