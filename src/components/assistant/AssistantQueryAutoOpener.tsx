"use client";

import { useEffect } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import type { AssistantPanelTab } from "@/domain/assistant-fab-state";
import {
  resolveAssistantAutoOpenTab,
  stripAssistantQueryParam,
} from "@/domain/assistant-widget-policy";

export function AssistantQueryAutoOpener({
  onAutoOpen,
}: {
  onAutoOpen: (tab: AssistantPanelTab) => void;
}) {
  const pathname = usePathname() ?? "/";
  const searchParams = useSearchParams();
  const searchText = searchParams.toString();

  useEffect(() => {
    const tab = resolveAssistantAutoOpenTab(searchText);
    if (!tab) return;

    onAutoOpen(tab);
    const cleanUrl = stripAssistantQueryParam(pathname, searchText, window.location.hash);
    window.history.replaceState(null, "", cleanUrl);
  }, [onAutoOpen, pathname, searchText]);

  return null;
}
