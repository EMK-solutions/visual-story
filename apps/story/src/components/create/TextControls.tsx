'use client';

import { useState } from 'react';
import { TEXT_TONES, type LetterPart, type Project, type TextAlign } from '@visual-flow/story-core';
import { toneColor } from '../theme';
import { steppedSize, withinSizes, type LettersNow } from './text-editing';
import { TONE_NAMES } from './text-step-words';
import type { SelectedText } from './use-text-editing';

export interface TextControlsProps {
  project: Project;
  selected: SelectedText;
  isLocked: boolean;
}

const BUTTON = 'flex h-7 min-w-7 items-center justify-center rounded border px-1.5 text-sm disabled:cursor-not-allowed disabled:opacity-50';
const OFF = 'border-slate-300 bg-white text-slate-800 hover:bg-slate-50';
const ON = 'border-slate-900 bg-slate-900 text-white';

/** The number between − and +: taken on Enter or when the field is left. */
function SizeField({ size, isLocked, onSize }: { size: number; isLocked: boolean; onSize: (size: number) => void }) {
  const [typed, setTyped] = useState<string | null>(null);
  const take = () => {
    const next = Number(typed);
    if (typed !== null && typed.trim() !== '' && Number.isFinite(next) && withinSizes(next) !== size) onSize(withinSizes(next));
    setTyped(null);
  };
  return (
    <input
      aria-label="Text size"
      inputMode="numeric"
      value={typed ?? String(size)}
      disabled={isLocked}
      onChange={(event) => setTyped(event.target.value)}
      onBlur={take}
      onKeyDown={(event) => {
        if (event.key === 'Enter') take();
        else if (event.key === 'Escape') setTyped(null);
        else return;
        event.preventDefault();
        event.stopPropagation();
      }}
      className="h-7 w-11 rounded border border-slate-300 text-center text-sm text-slate-900 disabled:opacity-50"
    />
  );
}

const LINES: Readonly<Record<TextAlign, readonly [string, string]>> = { left: ['M2 4h12M2 8h7M2 12h10', 'Align left'], center: ['M2 4h12M4.5 8h7M3 12h10', 'Centre'], right: ['M2 4h12M7 8h7M4 12h10', 'Align right'] };
const ALIGNS = ['left', 'center', 'right'] as const;

function AlignButtons({ align, isLocked, onAlign }: { align: TextAlign; isLocked: boolean; onAlign: (align: TextAlign) => void }) {
  return (
    <div role="group" aria-label="Alignment" className="flex gap-0.5">
      {ALIGNS.map((side) => (
        <button key={side} type="button" aria-label={LINES[side][1]} title={LINES[side][1]} aria-pressed={align === side} disabled={isLocked} onClick={() => align !== side && onAlign(side)} className={`${BUTTON} ${align === side ? ON : OFF}`}>
          <svg aria-hidden viewBox="0 0 16 16" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
            <path d={LINES[side][0]} />
          </svg>
        </button>
      ))}
    </div>
  );
}

interface LettersProps {
  project: Project;
  letters: LettersNow;
  /** Of a stat: its label, not its number. */
  part?: LetterPart;
  isLocked: boolean;
  change: SelectedText['change'];
}

function ToneButtons({ project, letters: { tone }, part, isLocked, change }: LettersProps) {
  return (
    <div role="group" aria-label="Text colour" className="flex items-center gap-1">
      {([null, ...TEXT_TONES] as const).map((one) => {
        const name = one === null ? 'Its own colour' : TONE_NAMES[one];
        return (
          <button
            key={name}
            type="button"
            aria-label={name}
            title={name}
            aria-pressed={tone === one}
            disabled={isLocked}
            onClick={() => tone !== one && change({ kind: 'tone', to: one, ...(part ? { part } : {}) })}
            className={`flex size-5 items-center justify-center rounded-full border text-[0.625rem] font-semibold text-slate-700 disabled:cursor-not-allowed disabled:opacity-50 ${tone === one ? 'border-slate-900 ring-2 ring-slate-900 ring-offset-1' : 'border-slate-300'}`}
            style={one === null ? { background: 'white' } : { background: toneColor(project, one) }}
          >
            {one === null && <span aria-hidden>A</span>}
          </button>
        );
      })}
    </div>
  );
}

function WeightButtons({ letters: { isBold, isItalic }, part, isLocked, change }: LettersProps) {
  const of = part ? { part } : {};
  return (
    <div className="flex gap-0.5">
      <button type="button" aria-label="Bold" title="Bold" aria-pressed={isBold} disabled={isLocked} onClick={() => change({ kind: 'weight', to: isBold ? 'regular' : 'bold', ...of })} className={`${BUTTON} font-bold ${isBold ? ON : OFF}`}>
        B
      </button>
      <button type="button" aria-label="Italic" title="Italic" aria-pressed={isItalic} disabled={isLocked} onClick={() => change({ kind: 'italic', to: !isItalic, ...of })} className={`${BUTTON} font-serif italic ${isItalic ? ON : OFF}`}>
        I
      </button>
    </div>
  );
}

/** The letters of a stat: a line for its number, one for its label. */
function StatLetters({ name, ...letters }: LettersProps & { name: string }) {
  return (
    <div role="group" aria-label={name} className="flex basis-full items-center gap-2">
      <span aria-hidden className="w-12 text-xs text-slate-600">
        {name}
      </span>
      <WeightButtons {...letters} />
      <ToneButtons {...letters} />
    </div>
  );
}

/** Size, bold, italic, alignment and colour of the selected text, on the bar beside it and in the *Text* tab. Nothing for a text of which only the words can be changed. */
export function TextControls({ project, selected, isLocked }: TextControlsProps) {
  const { text, scope, change, reset } = selected;
  const { style } = text;
  const common = { project, isLocked, change };
  const onSize = (from: number, to: number) => from !== to && change({ kind: 'size', from, to });
  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5">
      {style && (
        <>
          <div role="group" aria-label="Size" className="flex gap-0.5">
            <button type="button" aria-label="Smaller text" title="Smaller text" disabled={isLocked} onClick={() => onSize(style.size, steppedSize(style.size, -1))} className={`${BUTTON} ${OFF}`}>
              −
            </button>
            <SizeField size={style.size} isLocked={isLocked} onSize={(size) => onSize(style.size, size)} />
            <button type="button" aria-label="Larger text" title="Larger text" disabled={isLocked} onClick={() => onSize(style.size, steppedSize(style.size, 1))} className={`${BUTTON} ${OFF}`}>
              +
            </button>
          </div>
          {style.stat ? (
            <>
              <StatLetters name="Number" {...common} letters={style} />
              {style.stat.label && <StatLetters name="Label" {...common} letters={style.stat.label} part="label" />}
            </>
          ) : (
            <>
              <WeightButtons {...common} letters={style} />
              <AlignButtons align={style.align} isLocked={isLocked} onAlign={(to) => change({ kind: 'align', to })} />
              <ToneButtons {...common} letters={style} />
            </>
          )}
        </>
      )}
      {reset && (
        <button type="button" disabled={isLocked} onClick={reset} className={`${BUTTON} ${OFF} text-xs`}>
          {scope?.isOwn ? 'Same as the others' : 'Reset text'}
        </button>
      )}
    </div>
  );
}
