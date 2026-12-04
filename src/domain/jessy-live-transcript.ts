export interface LiveTranscriptItem {
  id: string;
  speaker: "USER" | "JESSY" | "SYSTEM";
  text: string;
}

const ASCII_WORD_END = /[A-Za-z0-9]$/;
const ASCII_WORD_START = /^[A-Za-z0-9]/;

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
  if (!rawChunk || !rawChunk.trim()) return prev;

  const last = prev[prev.length - 1];
  if (!startNewBubble && last && last.speaker === speaker && speaker !== "SYSTEM") {
    return [
      ...prev.slice(0, -1),
      { ...last, text: joinStreamingText(last.text, rawChunk) },
    ];
  }

  return [
    ...prev.slice(-24),
    {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      speaker,
      text: rawChunk.trimStart(),
    },
  ];
}
