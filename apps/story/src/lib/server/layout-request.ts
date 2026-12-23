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

/** The section *Layouts* of a request. `scenes`: those of the story, in order; none: the ranges of the layout stand for them. */
export function layoutRequest(layout: StoryLayout, scenes: readonly SceneNote[], mode: StoryboardMode): string {
  const wording = WORDINGS[mode];
  const { still } = wording;
  const frame = frameOfShape(layout.shape);
  const staged = scenes.length === 0 ? layout.scenes : scenes.map(({ first, last }) => ({ first, last, staging: stagingAt(layout, first) }));
  return [
    '## Layouts',
    '',
    `The output of this story is ${layout.shape}, ${frame.designWidth} × ${frame.designHeight}. Where this section differs from sizes or camera shapes given before, this section holds.`,
    'The author has chosen where a speaker is seen in each scene. Code places the speaker: never draw a speaker, and never write "staging".',
    ...staged.map(({ first, last, staging }, index) => `- Scene ${index + 1}, ${segmentWords(first, last)}: ${stagingWords(staging, frame, wording)}`),
    `A ${still} belongs to one scene. Where the layout changes, the next ${still} is laid out for its own size; code moves the speaker.`,
    ...(staged.some(({ staging }) => staging.kind === 'speaker') ? [wording.aroundSpeaker] : []),
  ].join('\n');
}
