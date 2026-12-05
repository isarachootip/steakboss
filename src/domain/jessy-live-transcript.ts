export interface LiveTranscriptItem {
  id: string;
  speaker: "USER" | "JESSY" | "SYSTEM";
  text: string;
}

export interface SanitizedTranscriptChunk {
  cleanText: string;
  controlTokenCount: number;
}

export interface OutputCollapseTracker {
  inspect: (rawChunk: string) => {
    cleanText: string;
    controlTokenCount: number;
    collapsed: boolean;
  };
  reset: () => void;
}

const ASCII_WORD_END = /[A-Za-z0-9]$/;
const ASCII_WORD_START = /^[A-Za-z0-9]/;
const GEMINI_CONTROL_TOKEN_RE = /<ctrl\d+>/gi;
const REPETITION_LOOP_RE = /([^\d\s].{1,38}?)(?:\s*\1){4,}/u;
const FOREIGN_SCRIPT_CHAR_RE =
  /[\u0400-\u04FF\u0590-\u06FF\u0900-\u097F\u3040-\u30FF\u3400-\u9FFF\uAC00-\uD7AF]/g;

export const DEFAULT_OUTPUT_COLLAPSE_THRESHOLD = 4;
const FOREIGN_SCRIPT_BURST_THRESHOLD = 10;

export function sanitizeLiveTranscriptChunk(raw: string): SanitizedTranscriptChunk {
  if (!raw) return { cleanText: "", controlTokenCount: 0 };

  let controlTokenCount = 0;
  const stripped = raw.replace(GEMINI_CONTROL_TOKEN_RE, () => {
    controlTokenCount += 1;
    return "";
  });

  const cleanText = stripped.replace(/[ \t]{2,}/g, " ");
  return {
    cleanText: cleanText.trim() ? cleanText : "",
    controlTokenCount,
  };
}

export function createOutputCollapseTracker(
  threshold: number = DEFAULT_OUTPUT_COLLAPSE_THRESHOLD
): OutputCollapseTracker {
  let consecutiveControlTokens = 0;
  let turnBuffer = "";

  return {
    inspect(rawChunk: string) {
      const { cleanText, controlTokenCount } = sanitizeLiveTranscriptChunk(rawChunk);
      if (cleanText.trim().length > 0) {
        consecutiveControlTokens = 0;
        turnBuffer = joinStreamingText(turnBuffer, cleanText).slice(-500);
      } else if (controlTokenCount > 0) {
        consecutiveControlTokens += controlTokenCount;
      }

      const foreignMatches = turnBuffer.match(FOREIGN_SCRIPT_CHAR_RE);
      const hasDrift =
        REPETITION_LOOP_RE.test(turnBuffer) ||
        (foreignMatches !== null && foreignMatches.length >= FOREIGN_SCRIPT_BURST_THRESHOLD);

      return {
        cleanText,
        controlTokenCount,
        collapsed: consecutiveControlTokens >= threshold || hasDrift,
      };
    },
    reset() {
      consecutiveControlTokens = 0;
      turnBuffer = "";
    },
  };
}

export function joinStreamingText(existing: string, incoming: string): string {
  if (!incoming) return existing;
  if (!existing) return incoming.replace(/^\s+/, "");

  const hasBoundarySpace = /\s$/.test(existing) || /^\s/.test(incoming);
  const needsAsciiSpace =
    !hasBoundarySpace &&
    ASCII_WORD_END.test(existing) &&
    ASCII_WORD_START.test(incoming);

  const combined = needsAsciiSpace ? `${existing} ${incoming}` : `${existing}${incoming}`;
  return combined.replace(/[ \t]{2,}/g, " ");
}

export function appendTranscriptChunk(
  prev: LiveTranscriptItem[],
  speaker: LiveTranscriptItem["speaker"],
  rawChunk: string,
  startNewBubble: boolean
): LiveTranscriptItem[] {
  const { cleanText } = sanitizeLiveTranscriptChunk(rawChunk);
  if (!cleanText || !cleanText.trim()) return prev;

  const last = prev[prev.length - 1];
  if (!startNewBubble && last && last.speaker === speaker && speaker !== "SYSTEM") {
    return [
      ...prev.slice(0, -1),
      { ...last, text: joinStreamingText(last.text, cleanText) },
    ];
  }

  return [
    ...prev.slice(-24),
    {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      speaker,
      text: cleanText.trimStart(),
    },
  ];
}
