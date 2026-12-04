import type { LiveTalkMode, LiveVoiceStatus } from "@/hooks/useJessyLiveVoice";
import { isVoiceCallActive } from "@/domain/assistant-widget-policy";

export type AssistantPanelTab = "VOICE" | "CHAT";

export type AssistantFabAction =
  | "OPEN_PANEL"
  | "CLOSE_PANEL"
  | "MINIMIZE_PANEL"
  | "START_CALL"
  | "BUSY"
  | "PTT_HOLD"
  | "TOGGLE_MUTE";

export type AssistantFabTone =
  | "GOLD"
  | "GOLD_PULSE"
  | "ACTIVE_HOLD"
  | "MUTED"
  | "BUSY";

export interface AssistantFabInput {
  panelOpen: boolean;
  activeTab: AssistantPanelTab;
  voiceStatus: LiveVoiceStatus;
  talkMode: LiveTalkMode;
  isPttHolding: boolean;
  isMuted: boolean;
}

export interface AssistantFabViewState {
  action: AssistantFabAction;
  tone: AssistantFabTone;
  ariaLabel: string;
  caption: string | null;
  disabled: boolean;
}

export function resolveAssistantFabState(
  input: AssistantFabInput
): AssistantFabViewState {
  const callActive = isVoiceCallActive(input.voiceStatus);

  if (!input.panelOpen && !callActive) {
    return {
      action: "OPEN_PANEL",
      tone: "GOLD",
      ariaLabel: "คุยเสียงกับน้อง Jessy หรือแชทบอสบอท",
      caption: null,
      disabled: false,
    };
  }

  if (input.panelOpen && input.activeTab === "CHAT") {
    return callActive
      ? {
          action: "MINIMIZE_PANEL",
          tone: "GOLD",
          ariaLabel: "ย่อหน้าต่างเป็นแถบคุยเสียง",
          caption: null,
          disabled: false,
        }
      : {
          action: "CLOSE_PANEL",
          tone: "GOLD",
          ariaLabel: "ปิดหน้าต่างผู้ช่วย",
          caption: null,
          disabled: false,
        };
  }

  if (input.voiceStatus === "CONNECTING" || input.voiceStatus === "SUBMITTING") {
    const caption =
      input.voiceStatus === "CONNECTING" ? "กำลังต่อสาย..." : "กำลังยืนยัน...";
    return {
      action: "BUSY",
      tone: "BUSY",
      ariaLabel: caption,
      caption,
      disabled: true,
    };
  }

  if (callActive) {
    if (input.talkMode === "PTT") {
      return input.isPttHolding
        ? {
            action: "PTT_HOLD",
            tone: "ACTIVE_HOLD",
            ariaLabel: "กำลังพูด ปล่อยมือเพื่อให้น้อง Jessy ตอบ",
            caption: "กำลังพูด... ปล่อยเพื่อให้ตอบ",
            disabled: false,
          }
        : {
            action: "PTT_HOLD",
            tone: "GOLD",
            ariaLabel: "กดค้างเพื่อพูดกับน้อง Jessy",
            caption: "กดค้างพูด",
            disabled: false,
          };
    }

    return input.isMuted
      ? {
          action: "TOGGLE_MUTE",
          tone: "MUTED",
          ariaLabel: "เปิดไมโครโฟน",
          caption: "ปิดไมค์อยู่ · แตะเปิด",
          disabled: false,
        }
      : {
          action: "TOGGLE_MUTE",
          tone: "GOLD",
          ariaLabel: "ปิดไมโครโฟนชั่วคราว",
          caption: "เปิดไมค์อยู่ · แตะปิด",
          disabled: false,
        };
  }

  const startCaption =
    input.voiceStatus === "ORDERED"
      ? "เริ่มสั่งใหม่"
      : input.voiceStatus === "ERROR"
        ? "ลองคุยเสียงอีกครั้ง"
        : "แตะเริ่มคุยเสียง";

  return {
    action: "START_CALL",
    tone: "GOLD_PULSE",
    ariaLabel: startCaption,
    caption: startCaption,
    disabled: false,
  };
}
