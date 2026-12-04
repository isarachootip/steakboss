"use client";

import { createContext, useContext, type ReactNode } from "react";
import { useJessyLiveVoice } from "@/hooks/useJessyLiveVoice";

export type VoiceAssistantContextValue = ReturnType<typeof useJessyLiveVoice>;

const VoiceAssistantContext = createContext<VoiceAssistantContextValue | null>(null);

export function VoiceAssistantProvider({ children }: { children: ReactNode }) {
  const voice = useJessyLiveVoice();
  return (
    <VoiceAssistantContext.Provider value={voice}>
      {children}
    </VoiceAssistantContext.Provider>
  );
}

export function useVoiceAssistant(): VoiceAssistantContextValue {
  const ctx = useContext(VoiceAssistantContext);
  if (!ctx) {
    throw new Error("useVoiceAssistant must be used within VoiceAssistantProvider");
  }
  return ctx;
}
