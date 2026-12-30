import { describe, expect, it } from 'vitest';
import { harnessWords } from '../run-words';

describe('harnessWords', () => {
  it.each([
    ['Every frame is approved. Reload the page to see the approvals, then take one back.', 'Every frame is approved. Take an approval back first.'],
    ['One of the scenes is not in the script any more. Reload the page.', 'One of the scenes is not in the script any more.'],
    ['Too much for one run. Tick fewer scenes.', 'Too much for one run. Choose fewer scenes with sceneIds.'],
    ['Scene 2 has changed. Tick it too.', 'Scene 2 has changed. Add it to sceneIds.'],
    ['Scenes 2 and 3 have changed. Tick them too.', 'Scenes 2 and 3 have changed. Add them to sceneIds.'],
    ['Scene 2 cannot be ticked without words.', 'Scene 2 cannot be made without words.'],
    ['Give it words, or untick the scene before it.', 'Give it words, or leave the scene before it out.'],
    ['Give them words, or untick the scenes before them.', 'Give them words, or leave the scenes before them out.'],
    ['Give a scene another layout, or tick one that has pictures.', 'Give a scene another layout, or choose one that has pictures.'],
  ])('puts "%s" in the words of a harness', (studio, harness) => {
    expect(harnessWords(studio)).toBe(harness);
  });

  it('changes a sentence with several of them', () => {
    expect(harnessWords('Tick them too. Scene 3 cannot be ticked without words: give it words, or untick the scene before it.')).toBe(
      'Add them to sceneIds. Scene 3 cannot be made without words: give it words, or leave the scene before it out.',
    );
  });

  it('leaves every other text as it is', () => {
    expect(harnessWords('The storyboard has no words yet.')).toBe('The storyboard has no words yet.');
  });

  it('says what to do when the storyboard is too long', () => {
    const error = 'The storyboard is too long for one run: at most 80 speech segments.';
    expect(harnessWords(error)).toBe(`${error} Choose scenes with sceneIds.`);
  });
});
