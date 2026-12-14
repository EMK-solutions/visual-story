'use client';

import { useCallback, useRef, useState } from 'react';
import type { GenerateSectionKey } from './GeneratePanel';

type SectionKey = 'runs' | 'describe' | 'spec' | GenerateSectionKey | 'script' | 'voice';

/** The panel opens on the steps a person starts with; the script JSON stays folded until wanted. */
const INITIAL_OPEN: Record<SectionKey, boolean> = { runs: true, describe: true, spec: true, outline: false, intent: false, script: false, voice: false };

/** Which steps of the side panel are unfolded, and the way to *4 · Voice*. */
export function useLabSections() {
  const [open, setOpen] = useState<Record<SectionKey, boolean>>(INITIAL_OPEN);
  const setSectionOpen = useCallback((key: SectionKey, next: boolean) => setOpen((state) => ({ ...state, [key]: next })), []);
  const voiceSectionRef = useRef<HTMLDivElement>(null);

  const openVoiceSection = useCallback(() => {
    setSectionOpen('voice', true);
    // After the section has unfolded, so that there is something to scroll to.
    requestAnimationFrame(() => voiceSectionRef.current?.scrollIntoView({ block: 'start', behavior: 'smooth' }));
  }, [setSectionOpen]);

  return { open, setSectionOpen, voiceSectionRef, openVoiceSection };
}
