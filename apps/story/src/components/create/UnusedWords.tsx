import type { UnusedPart } from '@visual-flow/story-core';
import type { Recording } from '@/lib/story-voice';
import { partWords, unusedWords } from './recording-words';

export interface UnusedWordsProps {
  unused: readonly UnusedPart[];
  recordings: readonly Recording[];
}

/** What was said and fits no scene, folded up. Nothing when all words fit. */
export function UnusedWords({ unused, recordings }: UnusedWordsProps) {
  if (unused.length === 0) return null;
  return (
    <details className="text-[13px] text-slate-600">
      <summary className="w-fit cursor-pointer">{unusedWords(unused)}</summary>
      <ul className="mt-1 flex flex-col gap-1 pl-4">
        {unused.map((part) => (
          <li key={`${part.recordingId} ${part.fromSeconds}`} className="break-words">{`${partWords(recordings, part)}: "${part.text}"`}</li>
        ))}
      </ul>
    </details>
  );
}
