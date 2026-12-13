import valueDemo from '../../../../../apps/story/scripts/uc-map-011.script.json';
import lightUpDemo from '../../../../../apps/story/scripts/uc-map-001.script.json';
import focusDemo from '../../../../../apps/story/scripts/uc-map-002.script.json';
import officesDemo from '../../../../../apps/story/scripts/uc-map-012.script.json';
import zoomDemo from '../../../../../apps/story/scripts/uc-map-003.script.json';
import voiceDemo from '../../../../../apps/story/scripts/uc-voice-001.script.json';
import quickListDemo from '../../../../../apps/story/scripts/uc-voice-003.script.json';
import { compileScript } from '../../index';
import type { Project } from '../../types';

/** The demo script of each case, as the player shows it. `common.test.ts` checks that none is missing. */
export const DEMO_SCRIPTS = { 'uc-map-011': valueDemo, 'uc-map-001': lightUpDemo, 'uc-map-002': focusDemo, 'uc-map-012': officesDemo, 'uc-map-003': zoomDemo, 'uc-voice-001': voiceDemo, 'uc-voice-003': quickListDemo } as const;
export type DemoId = keyof typeof DEMO_SCRIPTS;
export const DEMO_IDS = Object.keys(DEMO_SCRIPTS) as DemoId[];

export const demo = (id: DemoId): Project => compileScript(DEMO_SCRIPTS[id]);

interface SpokenStep {
  line?: string;
  lines?: string[];
}

/** The lines of a demo that have words, in order. */
export function linesOf(id: DemoId): string[] {
  const { start, scenes }: { start?: SpokenStep; scenes: { steps: SpokenStep[] }[] } = DEMO_SCRIPTS[id];
  return [start ?? {}, ...scenes.flatMap(({ steps }) => steps)].flatMap(({ line, lines = [] }) => (line === undefined ? lines : [line])).filter((line) => line !== '');
}
