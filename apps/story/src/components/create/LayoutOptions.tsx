'use client';

import { useId } from 'react';
import type { Staging } from '@visual-flow/story-core';
import type { StoryShape } from '@/lib/story-format';
import { LayoutPicture } from './LayoutPicture';
import { optionCard } from './option-card';

export interface LayoutCard<Id extends string> {
  id: Id;
  title: string;
  /** Grey words after the title. */
  note?: string;
  staging: Staging;
}

export interface LayoutOptionsProps<Id extends string> {
  /** For screen readers. */
  legend: string;
  shape: StoryShape;
  cards: readonly LayoutCard<Id>[];
  chosen: Id;
  /** Low cards, for options above something the author still works with: the picture beside the words where there is no room for one row. */
  isCompact?: boolean;
  onChoose: (card: LayoutCard<Id>) => void;
}

/** By the width of the options, not of the window: the scene list beside them can be hidden. */
const LARGE = { grid: 'grid-cols-2 @lg:grid-cols-3 @3xl:grid-cols-5', card: '', words: '', sizes: { '16:9': 'w-full', '9:16': 'mx-auto h-44' } };
const COMPACT = {
  grid: 'grid-cols-2 @md:grid-cols-3 @3xl:grid-cols-6',
  card: '@md:flex-row! @md:gap-2.5! @3xl:flex-col! @3xl:gap-1!',
  words: '@md:pt-0 @3xl:pt-0.5',
  sizes: { '16:9': 'w-full @md:w-20 @3xl:w-full', '9:16': 'mx-auto h-24 @md:mx-0 @md:h-16 @3xl:mx-auto @3xl:h-24' },
};

/** Layouts as radio cards, each with its picture. */
export function LayoutOptions<Id extends string>({ legend, shape, cards, chosen, isCompact = false, onChoose }: LayoutOptionsProps<Id>) {
  const name = useId();
  const { grid, card: cardClass, words, sizes } = isCompact ? COMPACT : LARGE;
  return (
    <fieldset className="@container min-w-0">
      <legend className="sr-only">{legend}</legend>
      <div className={`grid gap-3 ${grid}`}>
        {cards.map((card) => (
          <label key={card.id} className={`${optionCard(card.id === chosen)} ${cardClass}`}>
            <input type="radio" name={name} value={card.id} checked={card.id === chosen} onChange={() => onChoose(card)} className="sr-only" />
            <LayoutPicture shape={shape} staging={card.staging} className={sizes[shape]} />
            <span className={`flex min-w-0 flex-col gap-0.5 pt-0.5 ${words}`}>
              <span className="text-sm font-semibold">{card.title}</span>
              {card.note === undefined ? null : <span className="text-[13px] text-slate-600">{card.note}</span>}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
