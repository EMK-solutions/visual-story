import { segmentTimes } from '@visual-flow/story-core';
import type { VoiceRecord } from '@/lib/voice-record';
import type { DraftOutlineResponse, ModelChoice, ProviderStatus } from './lab-api';
import { narrationName } from './narration-view';

/** Names of the demos that show a use case. Nothing is saved under one unless the author types it. */
const DEMO_PREFIX = 'uc-';
export const isDemoName = (name: string): boolean => name.startsWith(DEMO_PREFIX);

/** The name a draft is saved under: that of the script, or a new one from the first words when the text is new, or belongs to a story or a demo. */
export function draftName(text: string, current: { name: string | null; isFromStory: boolean }, taken: readonly string[]): string {
  if (current.name !== null && !current.isFromStory && !isDemoName(current.name)) return current.name;
  const name = narrationName(text, taken);
  return isDemoName(name) ? narrationName(`script ${text}`, taken) : name;
}

/** How long each segment is spoken, or null when there are no times, or none that fit. */
export function segmentSecondsOf(texts: readonly string[], record: VoiceRecord | null): number[] | null {
  const times = record ? segmentTimes(texts, record.transcript) : null;
  return times ? times.map((time) => Math.max(0, time.endSeconds - time.startSeconds)) : null;
}

const MAX_TOLD_ISSUES = 3;

/** Why a draft is not shown, with its first issues. */
export function draftProblem(result: DraftOutlineResponse, hasVoice = true): string {
  const tries = `${result.attempts} attempt${result.attempts === 1 ? '' : 's'}`;
  return [
    `${result.model} made no draft that passes the checks in ${tries}:`,
    ...result.issues.slice(0, MAX_TOLD_ISSUES),
    `The last one is in Test runs. Your script ${hasVoice ? 'and voice are' : 'is'} saved.`,
  ].join('\n');
}

/** A reason as part of a longer message. */
export const withoutPeriod = (text: string): string => text.trim().replace(/\.$/, '');

const WEAK_MODEL: ModelChoice = { provider: 'openai', model: 'gpt-6-luna' };

/** Which model makes the pictures, or null while that is not known. */
export function modelLine(providers: readonly ProviderStatus[], choice: ModelChoice | null): string | null {
  if (!choice) return null;
  const known = providers.find((provider) => provider.id === choice.provider)?.models.find((model) => model.id === choice.model);
  const line = `Pictures by ${known?.label ?? choice.model}`;
  const isWeak = choice.provider === WEAK_MODEL.provider && choice.model === WEAK_MODEL.model;
  return isWeak ? `${line}. GPT-6.2 Sol groups a script better; choose it under Test runs.` : line;
}
