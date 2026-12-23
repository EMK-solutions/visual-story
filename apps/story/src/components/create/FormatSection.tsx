'use client';

import { useId } from 'react';
import { sameStaging } from '@visual-flow/story-core';
import { formatWords, layoutSentence } from '@/lib/layout-words';
import { STORY_SHAPES, fittedStaging, type StoryFormat, type StoryShape } from '@/lib/story-format';
import { BriefSection } from './BriefSection';
import { layoutIdOf, layoutOptions, shareChoices } from './layout-options';
import { LayoutOptions } from './LayoutOptions';
import { LayoutPicture } from './LayoutPicture';
import { optionCard } from './option-card';
import type { SectionToggle } from './use-section-toggle';

export interface FormatSectionProps extends SectionToggle {
  format: StoryFormat;
  onChange: (format: StoryFormat) => void;
}

const SHAPE_WORDS: Readonly<Record<StoryShape, { title: string; use: string; outline: string }>> = {
  '16:9': { title: 'Wide 16:9', use: 'For screens and presentations', outline: 'w-12 aspect-video' },
  '9:16': { title: 'Tall 9:16', use: 'For phones', outline: 'h-12 aspect-9/16' },
};
const LEGEND = 'pb-1.5 text-[13px] text-slate-600';

/** The shape of the story and where a speaker usually is. Not part of the look. */
export function FormatSection({ format, onChange, ...toggle }: FormatSectionProps) {
  const name = useId();
  const { shape } = format;
  const staging = fittedStaging(format.staging, shape);
  const shares = shareChoices(staging);
  const summary = (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
      <LayoutPicture shape={shape} staging={staging} className={shape === '16:9' ? 'w-60' : 'h-44'} />
      <p className="min-w-0 flex-[1_1_12rem] text-[15px] text-slate-700">{layoutSentence(staging)}</p>
    </div>
  );
  return (
    <BriefSection title="Format" scope="this" value={formatWords(format)} level={2} summary={summary} {...toggle}>
      <div className="flex flex-col gap-4">
        <fieldset className="min-w-0">
          <legend className={LEGEND}>Shape</legend>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {STORY_SHAPES.map((id) => (
              <label key={id} className={`${optionCard(id === shape)} min-h-[74px] flex-row! items-center gap-3!`}>
                {/* The stored layout stays as it is: going back to the other shape gives it again. */}
                <input type="radio" name={`${name}-shape`} value={id} checked={id === shape} onChange={() => onChange({ ...format, shape: id })} className="sr-only" />
                <span aria-hidden="true" className="flex w-12 shrink-0 justify-center">
                  <span className={`rounded-sm border-2 border-slate-500 ${SHAPE_WORDS[id].outline}`} />
                </span>
                <span className="flex min-w-0 flex-col">
                  <span className="text-[15px] font-semibold">{SHAPE_WORDS[id].title}</span> <span className="text-[13px] text-slate-600">{SHAPE_WORDS[id].use}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>
        <LayoutOptions legend="Speaker" shape={shape} cards={layoutOptions(shape, staging)} chosen={layoutIdOf(staging)} onChoose={(card) => onChange({ ...format, staging: card.staging })} />
        {shares.length === 0 ? null : (
          <fieldset className="min-w-0">
            <legend className={LEGEND}>Room for the animation</legend>
            <div className="flex gap-2">
              {shares.map((choice) => {
                const isChosen = sameStaging(choice.staging, staging);
                return (
                  <label key={choice.share} className={`${optionCard(isChosen)} ${isChosen ? 'px-[15px]! py-[3px]!' : 'px-4! py-1!'} text-sm font-medium`}>
                    <input type="radio" name={`${name}-room`} value={choice.share} checked={isChosen} onChange={() => onChange({ ...format, staging: choice.staging })} className="sr-only" />
                    {`${choice.share}%`}
                  </label>
                );
              })}
            </div>
          </fieldset>
        )}
        <p className="text-[13px] text-slate-600">A scene can have another layout: set it under Script.</p>
      </div>
    </BriefSection>
  );
}
