'use client';

import { useMemo } from 'react';
import { compareWords, withRecordedWords } from '@visual-flow/story-core';
import { SCENE_LIMITS, type StoryboardScene } from '@/lib/storyboard-doc';
import { saidWords, type VoiceView } from '@/lib/story-voice';
import { TEXT_BUTTON } from './option-card';
import { PAGE_BUTTON } from './page-field';
import { shownPieces, type ShownPiece } from './shown-pieces';

export interface WordDifferencesProps {
  scene: StoryboardScene;
  view: VoiceView;
  /** Recordings are being added, or wait for an answer. */
  isRecordLocked: boolean;
  /** Writes these words into the scene. */
  onUse: (speech: string) => void;
  onRecord: () => void;
}

function Piece({ kind, text }: ShownPiece) {
  if (kind === 'script') return <del className="text-slate-500">{text}</del>;
  return kind === 'recording' ? <ins className="font-semibold text-amber-800 underline-offset-[3px]">{text}</ins> : text;
}

/** The script of a scene beside what was said in it. *Use the recorded words* is the only place where a recording changes the script. */
export function WordDifferences({ scene, view, isRecordLocked, onUse, onRecord }: WordDifferencesProps) {
  const { id, speech } = scene;
  const { pieces, recorded } = useMemo(() => {
    const said = saidWords(view, id);
    return { pieces: shownPieces(compareWords(speech, said)), recorded: withRecordedWords(speech, said) };
  }, [view, id, speech]);
  const isTooLong = recorded.length > SCENE_LIMITS.speech;
  return (
    <div className="flex flex-col gap-2 pt-1 pb-3 text-sm text-slate-800">
      <p className="text-[13px] text-slate-600">Struck through: only in the script. Underlined: only in the recording.</p>
      <p data-testid="word-differences" className="max-h-72 overflow-y-auto rounded-md border border-slate-300 bg-slate-50 px-3 py-2 leading-relaxed break-words whitespace-pre-line">
        {pieces.map((piece, index) => (
          <span key={index}>
            {piece.before}
            <Piece {...piece} />
          </span>
        ))}
      </p>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <button type="button" disabled={isTooLong} onClick={() => onUse(recorded)} className={`${PAGE_BUTTON} disabled:cursor-not-allowed`}>
          Use the recorded words
        </button>
        <button type="button" disabled={isRecordLocked} onClick={onRecord} className={`${TEXT_BUTTON} disabled:cursor-not-allowed disabled:opacity-40`}>
          Record again
        </button>
      </div>
      {isTooLong ? <p className="text-amber-800">The recorded words are too long for one scene.</p> : null}
      <p className="text-[13px] text-slate-600">Or leave it as it is: the scene plays the recording.</p>
    </div>
  );
}
