import { stagingBoxes, type Frame, type SceneNote, type Staging, type ViewBox } from '@visual-flow/story-core';
import { frameOfShape, stagingAt, type StoryLayout } from '@/lib/story-format';
import type { StoryboardMode } from '@/lib/storyboard-doc';

/**
 * What a model is told about the layouts of a story with a speaker or in 9:16 (RS P3, ADR-015): the size of each
 * scene's picture and what the speaker leaves of it. A plain 16:9 story gets none of this. Pure.
 */

interface Wording {
  /** What the guide of the mode calls a still. */
  still: string;
  /** The fields of a picture that the speaker fills. */
  speakerFields: string;
  /** Said when the speaker fills a scene. */
  aroundSpeaker: string;
}

const WORDINGS: Readonly<Record<StoryboardMode, Wording>> = {
  'key-frames': {
    still: 'key frame',
    speakerFields: '"id", "title" and "hint"',
    aroundSpeaker:
      'Around a key frame that the speaker fills: the hints into it and out of it use "fade", with "keeps": [], and the key frame after it writes all its areas and contents again.',
  },
  animated: {
    still: 'picture',
    speakerFields: '"id" and "title"',
    aroundSpeaker: 'The picture after one that the speaker fills writes all its areas and contents again.',
  },
};

const segmentWords = (first: number, last: number): string => (first === last ? `segment ${first}` : `segments ${first} to ${last}`);

/** The start of a line: the author's scene and its segments; without scenes of the author (null) only the segments. */
function rangeWords(first: number, last: number, scene: number | null): string {
  const segments = segmentWords(first, last);
  return scene === null ? `${segments.charAt(0).toUpperCase()}${segments.slice(1)}` : `Scene ${scene}, ${segments}`;
}

/** The size of a picture and the shape of its camera; one that is smaller than the output also says where its coordinates start. */
function pictureWords({ width, height }: ViewBox, { designWidth, designHeight }: Frame): string {
  const isWhole = width === designWidth && height === designHeight;
  const start = isWhole ? '.' : `: coordinates start at 0, 0, and without a camera it shows 0 0 ${width} ${height}.`;
  return `Your picture is ${width} × ${height}${start} A "camera" has the shape ${width}:${height}.`;
}

/** Where the speaker is seen. */
function placeWords(staging: Exclude<Staging, { kind: 'speaker' }>): string {
  switch (staging.kind) {
    case 'content':
      return 'no speaker';
    case 'beside':
      return `the speaker is on the ${staging.side}`;
    case 'stacked':
      return `the speaker is ${staging.speaker === 'top' ? 'above' : 'below'}`;
    case 'over':
      return `the speaker stands in the bottom ${staging.corner === 'bottom-left' ? 'left' : 'right'} corner, over your picture`;
  }
}

/** The place under a speaker who stands over the picture. */
const keepClearWords = ({ x, y, width, height }: ViewBox): string => ` Keep the place from x ${x} to ${x + width} and y ${y} to ${y + height} of what is seen free of content.`;

function stagingWords(staging: Staging, frame: Frame, { still, speakerFields }: Wording): string {
  if (staging.kind === 'speaker') return `the speaker fills the picture. Write one ${still} with only ${speakerFields}, and one beat with all the segments: nothing else on it is seen.`;
  const { viewport, slot } = stagingBoxes(staging, frame);
  const picture = viewport === null ? '' : ` ${pictureWords(viewport, frame)}`;
  return `${placeWords(staging)}.${picture}${staging.kind === 'over' && slot !== null ? keepClearWords(slot) : ''}`;
}

/** The author's scenes as a request names them: one that the speaker fills without its description, as nothing is drawn there. The same list without layouts. */
export function drawnScenes(scenes: readonly SceneNote[], layout: StoryLayout | undefined): readonly SceneNote[] {
  if (layout === undefined) return scenes;
  return scenes.map((scene) => (stagingAt(layout, scene.first).kind === 'speaker' ? { ...scene, description: '' } : scene));
}

/** The section *Layouts* of a request. `scenes`: those of the story, in order; none: a line for each range of the layout, by its segments. */
export function layoutRequest(layout: StoryLayout, scenes: readonly SceneNote[], mode: StoryboardMode): string {
  const wording = WORDINGS[mode];
  const { still } = wording;
  const frame = frameOfShape(layout.shape);
  const staged = scenes.length === 0 ? layout.scenes : scenes.map(({ first, last }) => ({ first, last, staging: stagingAt(layout, first) }));
  return [
    '## Layouts',
    '',
    `The output of this story is ${layout.shape}, ${frame.designWidth} × ${frame.designHeight}.`,
    'The author has chosen where a speaker is seen in each scene. Code places the speaker: never draw a speaker, and never write "staging".',
    ...staged.map(({ first, last, staging }, index) => `- ${rangeWords(first, last, scenes.length === 0 ? null : index + 1)}: ${stagingWords(staging, frame, wording)}`),
    `A ${still} belongs to one scene.`,
    ...(staged.some(({ staging }) => staging.kind === 'speaker') ? [wording.aroundSpeaker] : []),
  ].join('\n');
}
