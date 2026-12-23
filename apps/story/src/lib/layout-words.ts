import { DEFAULT_SHARE, type Staging } from '@visual-flow/story-core';
import { fittedStaging, type StoryFormat } from './story-format';

/** How a picture shares the output with a speaker, in words for the player's inspector. */
export function layoutWords(staging: Staging): string {
  switch (staging.kind) {
    case 'content':
      return 'Content only';
    case 'speaker':
      return 'Speaker only';
    case 'beside':
      return `Speaker ${staging.side}, animation ${staging.share ?? DEFAULT_SHARE.beside}%`;
    case 'stacked':
      return `Speaker ${staging.speaker === 'top' ? 'above' : 'below'}, animation ${staging.share ?? DEFAULT_SHARE.stacked}%`;
    case 'over':
      return `Speaker in the bottom ${staging.corner === 'bottom-left' ? 'left' : 'right'} corner`;
  }
}

/** Where the speaker is, to stand inside a line: 'speaker left'. */
export function speakerWords(staging: Staging): string {
  switch (staging.kind) {
    case 'content':
      return 'no speaker';
    case 'speaker':
      return 'speaker only';
    case 'beside':
      return `speaker ${staging.side}`;
    case 'stacked':
      return `speaker ${staging.speaker === 'top' ? 'above' : 'below'}`;
    case 'over':
      return `speaker in the ${staging.corner === 'bottom-left' ? 'left' : 'right'} corner`;
  }
}

/** The same at the start of a line: 'Speaker left'. */
export function speakerTitle(staging: Staging): string {
  const words = speakerWords(staging);
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** The shape of a story and its usual layout: '16:9', '16:9, speaker left'. */
export function formatWords(format: StoryFormat): string {
  const staging = fittedStaging(format.staging, format.shape);
  return staging.kind === 'content' ? format.shape : `${format.shape}, ${speakerWords(staging)}`;
}

/** What a layout means, for the author. */
export function layoutSentence(staging: Staging): string {
  switch (staging.kind) {
    case 'content':
      return 'The animation has the whole picture.';
    case 'speaker':
      return 'The speaker fills the picture. Nothing is drawn.';
    case 'beside':
      return `The speaker is on the ${staging.side}. The animation has ${staging.share ?? DEFAULT_SHARE.beside}% of the width.`;
    case 'stacked':
      return `The speaker is ${staging.speaker === 'top' ? 'above' : 'below'}. The animation has ${staging.share ?? DEFAULT_SHARE.stacked}% of the height.`;
    case 'over':
      return `The animation has the whole picture. The speaker stands over it in the ${staging.corner === 'bottom-left' ? 'left' : 'right'} corner.`;
  }
}
