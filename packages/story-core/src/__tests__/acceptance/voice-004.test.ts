import { describe, expect, it } from 'vitest';
import { captionAt, matchVoice, resolveTimeline } from '../../index';
import type { Transcript } from '../../index';
import { recordingLength, saidIn, story } from './voice-helpers';

describe('UC-VOICE-004: a generated voice reads the story', () => {
  const said = saidIn('voice-clean-read');
  const recording: Transcript = {
    words: said.map(({ text, startSeconds, endSeconds }) => ({ text, startSeconds, endSeconds })),
    durationSeconds: recordingLength(said),
  };
  const generated = { ...recording, source: 'generated', voice: 'Sulafat' };

  it('AC-VOICE-004-1 treats a generated voice like a recording: same match, timeline and captions', () => {
    const own = matchVoice(story, recording)!;
    const spoken = matchVoice(story, generated)!;
    expect(spoken).toEqual(own);

    const [ownProject, generatedProject] = [own, spoken].map((match) => ({ ...story, voice: match.voice }));
    expect(resolveTimeline(generatedProject!)).toEqual(resolveTimeline(ownProject!));
    for (const { startSeconds, endSeconds } of recording.words) {
      const middle = (startSeconds + endSeconds) / 2;
      expect(captionAt(generatedProject!, middle)).toEqual(captionAt(ownProject!, middle));
    }
  });
});
