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

export const DEFAULT_OUTPUT_COLLAPSE_THRESHOLD = 4;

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

  return {
    inspect(rawChunk: string) {
      const { cleanText, controlTokenCount } = sanitizeLiveTranscriptChunk(rawChunk);
      if (cleanText.trim().length > 0) {
        consecutiveControlTokens = 0;
      } else if (controlTokenCount > 0) {
        consecutiveControlTokens += controlTokenCount;
      }
      return {
        cleanText,
        controlTokenCount,
        collapsed: consecutiveControlTokens >= threshold,
      };
    },
    reset() {
      consecutiveControlTokens = 0;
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
