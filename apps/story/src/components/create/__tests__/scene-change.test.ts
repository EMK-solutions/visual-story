import { describe, expect, it } from 'vitest';
import type { Staging } from '@visual-flow/story-core';
import type { StoryboardScene } from '@/lib/storyboard-doc';
import type { VersionScene } from '@/lib/version-record';
import { sceneChange, type ChangeLine } from '../scene-change';

const SEGMENTS = ['Before it.', 'One.', 'Two.', 'Three.', 'After it.'];
const MADE: VersionScene = { sceneId: 'scene-a', title: 'A', shows: 'A hall.\nA van.', first: 2, last: 4, answerSceneId: 'a' };
const SCENE: StoryboardScene = { id: 'scene-a', title: 'A', shows: MADE.shows, speech: 'One.\nTwo.\nThree.' };
const signs = { same: '=', before: '-', now: '+' };
const short = (lines: readonly ChangeLine[]) => lines.map(({ kind, text }) => `${signs[kind]} ${text}`);
const CONTENT: Staging = { kind: 'content' };
const PLAIN = { before: CONTENT, now: CONTENT };
const words = (speech: string) => short(sceneChange({ ...SCENE, speech }, MADE, SEGMENTS, PLAIN).words);
const shows = (now: string, made = MADE) => short(sceneChange({ ...SCENE, shows: now }, made, SEGMENTS, PLAIN).shows);

describe('sceneChange', () => {
  it.each<[string, string, string[]]>([
    ['changed', 'One.\nTwo and a half.\nThree.', ['= One.', '- Two.', '+ Two and a half.', '= Three.']],
    ['added', 'One.\nTwo.\nNew.\nThree.', ['= One.', '= Two.', '+ New.', '= Three.']],
    ['taken out', 'One.\nThree.', ['= One.', '- Two.', '= Three.']],
    ['moved', 'Two.\nThree.\nOne.', ['- One.', '= Two.', '= Three.', '+ One.']],
  ])('shows a segment %s, in order', (_, speech, expected) => {
    expect(words(speech)).toEqual(expected);
  });

  it('has all lines from before, then all from now, when everything is new', () => {
    expect(words('Four.\nFive.')).toEqual(['- One.', '- Two.', '- Three.', '+ Four.', '+ Five.']);
  });

  it('gives nothing for the same words with other line breaks', () => {
    expect(sceneChange({ ...SCENE, speech: '\r\nOne.\r\n\r\n  Two.\nThree.\n\n' }, MADE, SEGMENTS, PLAIN)).toEqual({ words: [], shows: [], layout: [] });
  });

  it('shows only the description when only that changed', () => {
    const change = sceneChange({ ...SCENE, shows: 'A hall.\nTwo vans.' }, MADE, SEGMENTS, PLAIN);
    expect(change.words).toEqual([]);
    expect(short(change.shows)).toEqual(['= A hall.', '- A van.', '+ Two vans.']);
    expect(shows(' A hall. \n\nA van.')).toEqual([]);
  });

  it('shows a description that was not there before, or is gone, line by line', () => {
    expect(shows('A yard.\nRain.', { ...MADE, shows: '' })).toEqual(['+ A yard.', '+ Rain.']);
    expect(shows('')).toEqual(['- A hall.', '- A van.']);
  });

  it('names the layout before and now, also when only the room for the animation changed', () => {
    const layout = (before: Staging, now: Staging) => short(sceneChange(SCENE, MADE, SEGMENTS, { before, now }).layout);
    const LEFT: Staging = { kind: 'beside', side: 'left' };
    expect(layout(CONTENT, LEFT)).toEqual(['- Content only', '+ Speaker left, animation 60%']);
    expect(layout(LEFT, { ...LEFT, share: 70 })).toEqual(['- Speaker left, animation 60%', '+ Speaker left, animation 70%']);
    expect(layout(LEFT, { ...LEFT, share: 60 })).toEqual([]);
  });
});
