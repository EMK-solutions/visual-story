'use client';

import type { MouseEvent } from 'react';
import type { FramePart } from '@visual-flow/story-core';
import { placeStyle } from './picture-place';
import { partKey } from './selection';

export interface PartBoxProps {
  part: FramePart;
  /** Its name and place as marked: of a number with a label one of the two, without a tag: it would cover the other. */
  shown: FramePart;
  isSelected: boolean;
  isHovered: boolean;
  /** The one part the Tab key reaches. */
  isTabStop: boolean;
  onPress: (part: FramePart) => void;
  onFocus: (part: FramePart) => void;
}

/** Nearer to the top than this, the name tag has no room above the box. */
const TAG_INSIDE_BELOW = 0.06;
/** Further right than this, the name tag starts at the right edge of the box. */
const TAG_RIGHT_ABOVE = 0.7;

/** 'The brief step, 2 parts inside', 'Rail, area, 4 parts inside', 'Brief'. */
function partLabel({ name, kind, children }: FramePart): string {
  const inside = children.length === 0 ? [] : [`${children.length} ${children.length === 1 ? 'part' : 'parts'} inside`];
  return [name, ...(kind === 'area' ? ['area'] : []), ...inside].join(', ');
}

function borderOf(isSelected: boolean, isHovered: boolean): string {
  const seen = 'border-teal-400 ring-1 ring-slate-900/60';
  if (isSelected) return `${seen} focus-visible:ring-2 focus-visible:ring-slate-900`;
  if (isHovered) return `${seen} border-dashed`;
  return 'border-transparent focus-visible:border-dashed focus-visible:border-teal-400 focus-visible:ring-1 focus-visible:ring-slate-900/60';
}

/**
 * One part of a frame: its outline and its name when it is selected, hovered or focused by keyboard. The pointer passes
 * through to the layer, which knows what lies under it; the button is for the keyboard and screen readers.
 */
export function PartBox({ part, shown, isSelected, isHovered, isTabStop, onPress, onFocus }: PartBoxProps) {
  const { box, name } = shown;
  const onClick = (event: MouseEvent) => {
    event.stopPropagation();
    onPress(part);
  };
  const tagPlace = `${box.y < TAG_INSIDE_BELOW ? 'top-0' : 'bottom-full mb-0.5'} ${box.x > TAG_RIGHT_ABOVE ? '-right-0.5' : '-left-0.5'}`;
  return (
    <button
      type="button"
      data-part={partKey(part)}
      data-hovered={isHovered ? '' : undefined}
      aria-label={partLabel(shown)}
      aria-pressed={isSelected}
      tabIndex={isTabStop ? 0 : -1}
      onClick={onClick}
      onFocus={() => onFocus(part)}
      style={placeStyle(box)}
      className={`group pointer-events-none absolute border-2 outline-none ${isSelected || isHovered ? 'z-10' : 'focus-visible:z-10'} ${borderOf(isSelected, isHovered)}`}
    >
      <span aria-hidden className={`absolute w-max max-w-60 truncate rounded-sm bg-teal-400 px-1.5 text-xs font-medium text-slate-950 ${tagPlace} ${shown !== part ? 'hidden' : isSelected || isHovered ? 'block' : 'hidden group-focus-visible:block'}`}>
        {name}
      </span>
    </button>
  );
}
