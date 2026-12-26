import { memo } from 'react';
import type { ReadingScene } from './record-range';

export interface ReadingTextProps {
  scenes: readonly ReadingScene[];
}

/** The words to read, a line per speech segment. Remembered, because the page is drawn about ten times a second while the microphone is on. */
export const ReadingText = memo(function ReadingText({ scenes }: ReadingTextProps) {
  return (
    <div className="flex flex-col gap-6">
      {scenes.map(({ id, title, lines }) => (
        <section key={id} aria-label={title} className="flex flex-col gap-2">
          <h3 className="text-sm font-semibold break-words text-slate-600">{title}</h3>
          {lines.map((line, index) => (
            <p key={index} className="text-xl leading-relaxed break-words text-slate-900">
              {line}
            </p>
          ))}
        </section>
      ))}
    </div>
  );
});
