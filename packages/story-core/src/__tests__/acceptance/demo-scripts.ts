import valueDemo from '../../../../../apps/story/scripts/uc-map-011.script.json';
import lightUpDemo from '../../../../../apps/story/scripts/uc-map-001.script.json';
import focusDemo from '../../../../../apps/story/scripts/uc-map-002.script.json';
import officesDemo from '../../../../../apps/story/scripts/uc-map-012.script.json';
import zoomDemo from '../../../../../apps/story/scripts/uc-map-003.script.json';
import cornerDemo from '../../../../../apps/story/scripts/uc-map-004.script.json';
import nextDemo from '../../../../../apps/story/scripts/uc-map-005.script.json';
import worldDemo from '../../../../../apps/story/scripts/uc-map-006.script.json';
import cantonsDemo from '../../../../../apps/story/scripts/uc-map-007.script.json';
import photoDemo from '../../../../../apps/story/scripts/uc-map-008.script.json';
import tiltDemo from '../../../../../apps/story/scripts/uc-map-009.script.json';
import raiseDemo from '../../../../../apps/story/scripts/uc-map-010.script.json';
import rankingDemo from '../../../../../apps/story/scripts/uc-map-014.script.json';
import figuresDemo from '../../../../../apps/story/scripts/uc-map-015.script.json';
import cardsDemo from '../../../../../apps/story/scripts/uc-map-016.script.json';
import voiceDemo from '../../../../../apps/story/scripts/uc-voice-001.script.json';
import quickListDemo from '../../../../../apps/story/scripts/uc-voice-003.script.json';
import stillPictureDemo from '../../../../../apps/story/scripts/uc-voice-005.script.json';
import stepsDemo from '../../../../../apps/story/scripts/uc-voice-006.script.json';
import acrossScenesDemo from '../../../../../apps/story/scripts/uc-voice-007.script.json';
import { compileScript, lineSegments, parseScript } from '../../index';
import type { Project } from '../../types';
import type { VerbStep } from '../../verbs/script';

/** The demo script of each case, as the player shows it. `common.test.ts` checks that none is missing. */
export const DEMO_SCRIPTS = { 'uc-map-011': valueDemo, 'uc-map-001': lightUpDemo, 'uc-map-002': focusDemo, 'uc-map-012': officesDemo, 'uc-map-003': zoomDemo, 'uc-map-004': cornerDemo, 'uc-map-005': nextDemo, 'uc-map-006': worldDemo, 'uc-map-007': cantonsDemo, 'uc-map-008': photoDemo, 'uc-map-009': tiltDemo, 'uc-map-010': raiseDemo, 'uc-map-014': rankingDemo, 'uc-map-015': figuresDemo, 'uc-map-016': cardsDemo, 'uc-voice-001': voiceDemo, 'uc-voice-003': quickListDemo, 'uc-voice-005': stillPictureDemo, 'uc-voice-006': stepsDemo, 'uc-voice-007': acrossScenesDemo } as const;
export type DemoId = keyof typeof DEMO_SCRIPTS;
export const DEMO_IDS = Object.keys(DEMO_SCRIPTS) as DemoId[];

export const demo = (id: DemoId): Project => compileScript(DEMO_SCRIPTS[id]);

/** The steps of a demo, in order. */
export const stepsOf = (id: DemoId): VerbStep[] => parseScript(DEMO_SCRIPTS[id]).scenes.flatMap(({ steps }) => steps);

/** The demo with other steps after the same start: for the criteria that begin with "Variant". */
export const variantOf = (id: DemoId, steps: readonly VerbStep[]): Project => compileScript({ ...DEMO_SCRIPTS[id], scenes: [{ title: 'Variant', steps }] });

interface SpokenStep {
  opening?: string;
  line?: string;
  lines?: string[];
}

/** The speech segments of a demo that have words, in order: one per line, and more for a line with breaks. */
export function linesOf(id: DemoId): string[] {
  const { start, scenes }: { start?: SpokenStep; scenes: { steps: SpokenStep[] }[] } = DEMO_SCRIPTS[id];
  return [start ?? {}, ...scenes.flatMap(({ steps }) => steps)].flatMap(({ opening = '', line, lines = [] }) => [opening, ...(line === undefined ? lines : [line])]).flatMap(lineSegments).filter((line) => line !== '');
}
