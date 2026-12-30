/** The sentences of the studio in the words of a harness, which has no page to reload and no boxes to tick. */

/** Applied in this order. */
const REPLACEMENTS: ReadonlyArray<readonly [studio: string, harness: string]> = [
  ['Reload the page to see the approvals, then take one back.', 'Take an approval back first.'],
  [' Reload the page.', ''],
  ['Tick fewer scenes.', 'Choose fewer scenes with sceneIds.'],
  ['Tick it too.', 'Add it to sceneIds.'],
  ['Tick them too.', 'Add them to sceneIds.'],
  ['cannot be ticked without words', 'cannot be made without words'],
  ['untick the scene before it', 'leave the scene before it out'],
  ['untick the scenes before them', 'leave the scenes before them out'],
  ['or tick one that has pictures.', 'or choose one that has pictures.'],
];

const TOO_LONG = 'The storyboard is too long for one run';

/** An error of the studio as a harness can act on it; a text without words of the page stays as it is. */
export function harnessWords(error: string): string {
  const words = REPLACEMENTS.reduce((text, [studio, harness]) => text.replaceAll(studio, harness), error);
  return words.startsWith(TOO_LONG) ? `${words} Choose scenes with sceneIds.` : words;
}
