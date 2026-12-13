import { Fragment } from 'react';
import type { Caption } from '@visual-flow/story-core';

/**
 * The spoken sentence below the stage, with the word being said marked. The band is
 * two rows high also when it is empty, so nothing below it moves. The mark changes
 * colours only: the text never wraps anew while it goes from word to word. No live
 * region, because a screen reader would talk over the voice.
 */
export function Captions({ caption }: { caption: Caption | null }) {
  return (
    <div data-testid="speech" className="caption-band flex h-16 items-center justify-center">
      <p className="max-w-4xl text-balance text-center text-xl leading-8 text-slate-900">
        {caption?.words.map((word, index) => {
          const isCurrent = index === caption.current;
          return (
            <Fragment key={index}>
              {index > 0 ? ' ' : null}
              <span data-current={isCurrent ? '' : undefined} className={`rounded-sm ${isCurrent ? 'bg-amber-300' : ''}`}>
                {word}
              </span>
            </Fragment>
          );
        })}
      </p>
    </div>
  );
}
