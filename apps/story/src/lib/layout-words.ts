import { DEFAULT_SHARE, type Staging } from '@visual-flow/story-core';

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
