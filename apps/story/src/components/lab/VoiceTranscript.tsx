import { Fragment } from 'react';
import type { SpokenWord } from '@visual-flow/story-core';

interface VoiceTranscriptProps {
  words: readonly SpokenWord[];
  onPlayFrom: (seconds: number) => void;
}

/** The words of the saved recording as running text. A click plays from that word; its times are in the tooltip. */
export function VoiceTranscript({ words, onPlayFrom }: VoiceTranscriptProps) {
  return (
    <p aria-label="Transcript" className="max-h-56 overflow-y-auto rounded-md border border-slate-200 bg-white p-2 text-sm text-slate-800">
      {words.map((word, index) => (
        <Fragment key={index}>
          {index > 0 ? ' ' : null}
          <button
            type="button"
            title={`${word.startSeconds.toFixed(2)} to ${word.endSeconds.toFixed(2)} s`}
            onClick={() => onPlayFrom(word.startSeconds)}
            className="cursor-pointer rounded hover:bg-amber-100"
          >
            {word.text}
          </button>
        </Fragment>
      ))}
    </p>
  );
}
