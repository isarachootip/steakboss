import { describe, expect, it } from "vitest";
import {
  createInitialVoiceOrderProgress,
  isJessyAskingForConfirmation,
  isUserConfirmingOrder,
  shouldTriggerClientConfirmationFallback,
} from "@/domain/jessy-live-confirmation";
import type { LiveTranscriptItem } from "@/domain/jessy-live-transcript";

describe("jessy-live-confirmation domain", () => {
  it("detects when Jessy is summarizing and asking for order confirmation", () => {
    expect(
      isJessyAskingForConfirmation(
        "สรุป สเต๊กอีซี หมูพอร์คชอป 2 แพ็ค รับเองหน้าร้าน ไม่เกิน 3 วัน ยอดสุทธิ 80 บาท ค่ะ ชำระ QR พร้อมเพย์ ยืนยัน สั่งเลยนะคะ?"
      )
    ).toBe(true);
    expect(
      isJessyAskingForConfirmation("ยอดสุทธิ 240 บาท ยืนยันสั่งซื้อเลยไหมคะ?")
    ).toBe(true);
    expect(
      isJessyAskingForConfirmation("รับพอร์คชอป 2 แพ็ค รวม 80 บาท รับเพิ่มไหมคะ?")
    ).toBe(false);
    expect(
      isJessyAskingForConfirmation("สวัสดีค่ะ น้อง Jessy สเต๊กบอสส์ค่ะ")
    ).toBe(false);
  });

  it("detects Thai/English affirmative user confirmation replies while rejecting negations or edits", () => {
    expect(isUserConfirmingOrder("ยืน ยัน ครับ")).toBe(true);
    expect(isUserConfirmingOrder("ยืนยันค่ะ")).toBe(true);
    expect(isUserConfirmingOrder("ยืน หยัด ตระหง่าน")).toBe(true);
    expect(isUserConfirmingOrder("ยืนหยัดครับ")).toBe(true);
    expect(isUserConfirmingOrder("สั่งเลยครับ")).toBe(true);
    expect(isUserConfirmingOrder("ตกลงครับ")).toBe(true);
    expect(isUserConfirmingOrder("โอเค เอาเลย")).toBe(true);
    expect(isUserConfirmingOrder("confirm")).toBe(true);
    expect(isUserConfirmingOrder("ครับ")).toBe(true);

    // Must NOT treat edits, questions, garbled foreign phrases, or negations as confirmation
    expect(isUserConfirmingOrder("ยัง ไง ครับ")).toBe(false);
    expect(isUserConfirmingOrder("nhìn đi đánh")).toBe(false);
    expect(isUserConfirmingOrder("ไม่ยืนยันครับ")).toBe(false);
    expect(isUserConfirmingOrder("ยังก่อน ขอเพิ่มอีก 1 แพ็ค")).toBe(false);
    expect(isUserConfirmingOrder("ยกเลิกครับ")).toBe(false);
    expect(isUserConfirmingOrder("เปลี่ยนเป็นส่งรถเย็นได้ไหม")).toBe(false);
    expect(isUserConfirmingOrder("ลดเหลือ 1 แพ็คครับ")).toBe(false);
    expect(isUserConfirmingOrder("ขอเบอร์โทรร้านหน่อย")).toBe(false);
  });

  it("triggers client confirmation fallback only when Jessy asked, user confirmed, items exist, and order not submitted", () => {
    const confirmedTranscript: LiveTranscriptItem[] = [
      {
        id: "1",
        speaker: "JESSY",
        text: "สรุป สเต๊กอีซี หมูพอร์คชอป 2 แพ็ค รับเองหน้าร้าน ยอดสุทธิ 80 บาท ยืนยัน สั่งเลยนะคะ?",
      },
      {
        id: "2",
        speaker: "USER",
        text: "ยืน ยัน ครับ",
      },
    ];

    expect(
      shouldTriggerClientConfirmationFallback({
        transcript: confirmedTranscript,
        itemCount: 1,
        hasCreatedOrder: false,
        isSubmitting: false,
      })
    ).toBe(true);

    // Blocked when cart empty, already submitting, or already created
    expect(
      shouldTriggerClientConfirmationFallback({
        transcript: confirmedTranscript,
        itemCount: 0,
        hasCreatedOrder: false,
        isSubmitting: false,
      })
    ).toBe(false);
    expect(
      shouldTriggerClientConfirmationFallback({
        transcript: confirmedTranscript,
        itemCount: 1,
        hasCreatedOrder: true,
        isSubmitting: false,
      })
    ).toBe(false);
    expect(
      shouldTriggerClientConfirmationFallback({
        transcript: confirmedTranscript,
        itemCount: 1,
        hasCreatedOrder: false,
        isSubmitting: true,
      })
    ).toBe(false);

    // Blocked when Jessy already spoke again after user confirmation
    expect(
      shouldTriggerClientConfirmationFallback({
        transcript: [
          ...confirmedTranscript,
          { id: "3", speaker: "JESSY", text: "กำลังสร้างออเดอร์ค่ะ" },
        ],
        itemCount: 1,
        hasCreatedOrder: false,
        isSubmitting: false,
      })
    ).toBe(false);
  });

  it("creates idle initial voice order progress state", () => {
    expect(createInitialVoiceOrderProgress()).toEqual({
      phase: "IDLE",
      missingFields: [],
      errorMessage: null,
    });
  });
});
