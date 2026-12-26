import { describe, expect, it } from 'vitest';
import { projectDuration, resolveTimeline, type Project, type RecordingPart, type Transcript } from '@visual-flow/story-core';
import { PARCEL_PROJECT, PARCEL_SCENES, PARCEL_SEGMENTS, PARCEL_V1 } from '@/components/create/__tests__/parcel-versions';
import { transcriptOf } from '@/components/create/__tests__/voiced-parcel';
import { EMPTY_VOICE, type VoiceView } from '@/lib/story-voice';
import { voicedVersion, type VoicedVersion } from '@/lib/voiced-version';

const PROJECT = PARCEL_PROJECT as Project;
const [WAREHOUSE, ROAD] = PARCEL_SCENES as [(typeof PARCEL_SCENES)[number], (typeof PARCEL_SCENES)[number]];
const SAID: Record<string, Transcript> = { r1: transcriptOf(PARCEL_SEGMENTS.slice(0, 2)), r2: transcriptOf(PARCEL_SEGMENTS.slice(2)) };

/** Each scene given has a recording of its own. */
function viewOf(recordings: Readonly<Record<string, string>>, transcripts = SAID): VoiceView {
  const part = (id: string): RecordingPart => ({ recordingId: id, fromSeconds: 0, toSeconds: transcripts[id]?.durationSeconds ?? 0 });
  return { voice: { ...EMPTY_VOICE, scenes: Object.fromEntries(Object.entries(recordings).map(([sceneId, id]) => [sceneId, { generated: [part(id)], use: 'generated' as const }])) }, transcripts };
}
const BOTH = viewOf({ [WAREHOUSE.id]: 'r1', [ROAD.id]: 'r2' });

const voiced = (view: VoiceView, scenes = PARCEL_SCENES): VoicedVersion => {
  const version = voicedVersion(PARCEL_V1, PROJECT, scenes, view);
  if (!version) throw new Error('The version has no voice');
  return version;
};
/** Where the words of each beat of the voice begin; null for one that is not said. */
const wordStarts = ({ project }: VoicedVersion): (number | null)[] => project.voice?.beats.map(({ words }) => words?.[0]?.startSeconds ?? null) ?? [];
/** Where the four lines begin in the joined sound. */
const lineStarts = ({ joined }: VoicedVersion): (number | undefined)[] => {
  const firsts = PARCEL_SEGMENTS.map((_, index) => PARCEL_SEGMENTS.slice(0, index).join(' ').split(/\s+/).filter(Boolean).length);
  return firsts.map((first) => joined.transcript.words[first]?.startSeconds);
};

describe('voicedVersion', () => {
  it('starts every frame on its words when every scene has a voice', () => {
    const version = voiced(BOTH);
    expect(version.silentScenes).toEqual([]);
    expect(version.joined.runs.map(({ recordingId }) => recordingId)).toEqual(['r1', 'r2']);
    expect(wordStarts(version)).toEqual(lineStarts(version));
    expect(projectDuration(version.project)).toBeCloseTo(version.joined.transcript.durationSeconds, 6);
  });

  it('keeps a scene without a voice silent for its estimated time', () => {
    const version = voiced(viewOf({ [ROAD.id]: 'r2' }));
    const lastHold = resolveTimeline(PROJECT).segments.filter((segment) => segment.kind === 'hold' && segment.sceneId === PROJECT.story.sceneIds[0]).at(-1);
    const silent = (lastHold?.startSeconds ?? 0) + (lastHold?.durationSeconds ?? 0);
    expect(version.silentScenes).toEqual([1]);
    expect(version.joined.runs).toEqual([expect.objectContaining({ recordingId: 'r2', startSeconds: silent })]);
    const starts = wordStarts(version);
    expect(starts.slice(0, 2)).toEqual([null, null]);
    expect(starts[2]).toBeCloseTo(silent, 6);
  });

  it('plays the voice in the order of the version, whatever the script did since', () => {
    expect(voiced(BOTH, [ROAD, WAREHOUSE])).toEqual(voiced(BOTH));
  });

  it('still plays an older version when a word was changed and the voice was made again', () => {
    const words = PARCEL_SEGMENTS[0]?.split(' ') ?? [];
    const changed = [...words.slice(0, -1), 'Zanzibar.'].join(' ');
    const said = { ...SAID, r3: transcriptOf([changed, PARCEL_SEGMENTS[1] ?? '']) };
    const scenes = [{ ...WAREHOUSE, speech: `${changed}\n${PARCEL_SEGMENTS[1]}` }, ROAD];
    const version = voiced(viewOf({ [WAREHOUSE.id]: 'r3', [ROAD.id]: 'r2' }, said), scenes);
    expect(version.silentScenes).toEqual([]);
    expect(wordStarts(version)).toEqual(lineStarts(version));
    // The new word is in the sound, but it belongs to no picture of this version.
    expect(version.joined.transcript.words.some(({ text }) => text === 'Zanzibar.')).toBe(true);
    expect(JSON.stringify(version.project.voice)).not.toContain('Zanzibar');
    expect(version.project.speech).toBe(PROJECT.speech);
  });

  it('is null without a voice, for unknown scenes, and when no word fits', () => {
    expect(voicedVersion(PARCEL_V1, PROJECT, PARCEL_SCENES, { voice: EMPTY_VOICE, transcripts: {} })).toBeNull();
    const other = { ...PARCEL_V1, input: { ...PARCEL_V1.input, script: { segments: ['One.'] } } };
    expect(voicedVersion(other, PROJECT, PARCEL_SCENES, BOTH)).toBeNull();
    const strange = { r1: transcriptOf(['Xylophone quokka zeppelin.']) };
    expect(voicedVersion(PARCEL_V1, PROJECT, PARCEL_SCENES, viewOf({ [WAREHOUSE.id]: 'r1' }, strange))).toBeNull();
  });

  it('leaves the project as it is', () => {
    const before = JSON.stringify(PROJECT);
    expect(voiced(BOTH).project).not.toBe(PROJECT);
    expect(JSON.stringify(PROJECT)).toBe(before);
  });
});
