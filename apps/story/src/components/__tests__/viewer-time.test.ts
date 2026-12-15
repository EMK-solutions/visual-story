import { stillTime, stopTime, storylineOutline, withoutVoice, type OutlineBeat, type StorylineOutline } from '@visual-flow/story-core';
import { describe, expect, it } from 'vitest';
import { voiceDemo } from '../voice-demos';
import { backTime, currentStop, isStill, jumpTime, timeInOther } from '../viewer-time';

const VOICED = voiceDemo('voice-clean-read');
const voice = storylineOutline(VOICED);
const estimated = storylineOutline(withoutVoice(VOICED));
const beatsOf = (outline: StorylineOutline): OutlineBeat[] => outline.scenes.flatMap((scene) => scene.beats.filter((beat) => !beat.joined));
/** The same beat in both timings. */
const pair = (index: number): { spoken: OutlineBeat; guessed: OutlineBeat } => {
  const spoken = beatsOf(voice)[index];
  return { spoken, guessed: beatsOf(estimated).find((beat) => beat.beatId === spoken.beatId)! };
};

describe('timeInOther', () => {
  it('keeps a held line, both ways', () => {
    const { spoken, guessed } = pair(5);
    expect(timeInOther(voice, estimated, spoken.startSeconds + 0.1)).toBe(stopTime(guessed));
    expect(timeInOther(estimated, voice, guessed.startSeconds + 0.1)).toBe(stopTime(spoken));
  });

  it('counts a move to the line that is spoken in it, and without a voice to the picture it leaves', () => {
    const { spoken, guessed } = pair(5);
    expect(spoken.startSeconds - spoken.enterSeconds!).toBeGreaterThan(0.1);
    expect(timeInOther(voice, estimated, spoken.enterSeconds! + 0.05)).toBe(stopTime(guessed));
    expect(timeInOther(estimated, voice, guessed.startSeconds - 0.05)).toBe(stopTime(pair(4).spoken));
  });

  it('keeps the first picture at the start and the last at the end', () => {
    const last = beatsOf(voice).length - 1;
    expect(timeInOther(voice, estimated, 0)).toBe(stopTime(pair(0).guessed));
    expect(timeInOther(estimated, voice, 0)).toBe(stopTime(pair(0).spoken));
    expect(timeInOther(voice, estimated, voice.durationSeconds)).toBe(stopTime(pair(last).guessed));
    expect(timeInOther(estimated, voice, estimated.durationSeconds)).toBe(voice.durationSeconds);
  });

  it('leaves out a beat that joins two scenes', () => {
    const beat = (beatId: string, startSeconds: number, joined = false): OutlineBeat => ({
      beatId, sceneId: 's', snapshotId: beatId, title: beatId, kind: 'key', startSeconds, durationSeconds: 2, joined, isStop: !joined,
    });
    const outline = (beats: OutlineBeat[]): StorylineOutline => ({ durationSeconds: 10, stops: [], passes: [], scenes: [{ sceneId: 's', title: 's', startSeconds: 0, endSeconds: 10, beats }] });
    const from = outline([beat('a', 0), beat('b', 3), beat('join', 3, true)]);
    const to = outline([beat('a', 0), { ...beat('b', 6), restSeconds: 7.5 }, { ...beat('join', 6, true), restSeconds: 9 }]);
    expect(timeInOther(from, to, 4)).toBe(7.5);
  });
});

describe('jumpTime', () => {
  it('goes to the still of a picture', () => {
    const { spoken, guessed } = pair(3);
    expect(jumpTime(guessed, false)).toBe(stopTime(guessed));
    expect(jumpTime(guessed, true)).toBe(stopTime(guessed));
    expect(jumpTime(spoken, false)).toBe(spoken.restSeconds);
  });

  it('goes to the first word of its line when the whole story plays with a voice', () => {
    expect(jumpTime(pair(3).spoken, true)).toBe(pair(3).spoken.enterSeconds);
  });
});

describe('currentStop', () => {
  it('is the line that was jumped to, at its first word and at its end', () => {
    for (const stop of voice.stops) {
      expect(currentStop(voice, jumpTime(stop, true))?.beatId).toBe(stop.beatId);
      expect(currentStop(voice, jumpTime(stop, false))?.beatId).toBe(stop.beatId);
    }
  });

  it('is the held picture without a voice, and none during a move', () => {
    const { guessed } = pair(5);
    expect(currentStop(estimated, guessed.startSeconds + 0.1)?.beatId).toBe(guessed.beatId);
    expect(currentStop(estimated, guessed.startSeconds - 0.05)).toBeUndefined();
  });

  it('is none while a line plays that is no stop', () => {
    const outline = { ...voice, stops: voice.stops.filter((_, index) => index !== 3) };
    expect(currentStop(outline, voice.stops[3].enterSeconds! + 0.1)).toBeUndefined();
  });
});

describe('a picture that stays, on estimated time', () => {
  const spoken = voiceDemo('voice-across-scenes');
  const outline = storylineOutline(withoutVoice(spoken));
  const [stay, next] = outline.stops;

  it('is jumped to at its end, and at its start when the whole story plays', () => {
    expect(jumpTime(stay, false)).toBe(stopTime(stay));
    expect(jumpTime(stay, true)).toBe(stillTime(stay));
    expect(timeInOther(storylineOutline(spoken), outline, 0)).toBe(stopTime(stay));
    expect(timeInOther(storylineOutline(spoken), outline, 0, true)).toBe(stillTime(stay));
  });

  it('never goes forward on a step back', () => {
    expect(backTime(outline, stopTime(next))).toBe(stopTime(stay));
    expect(backTime(outline, stopTime(stay))).toBe(stillTime(stay));
    expect(backTime(outline, 5)).toBe(stillTime(stay));
  });

  it('is a still at its start and at its end', () => {
    expect([stillTime(stay), stopTime(stay), 5].map((seconds) => isStill(outline, seconds))).toEqual([true, true, false]);
  });
});

describe('backTime before the first picture', () => {
  it('goes to the start of the story, never forward to the picture', () => {
    const outline = storylineOutline(withoutVoice(voiceDemo('voice-still-picture', 'uc-voice-006')));
    const first = outline.stops[0]!;
    expect(first.startSeconds).toBeGreaterThan(4);
    expect(backTime(outline, 4)).toBe(0);
  });
});
