'use client';

import { COLOUR_TONES, stageLook, themeOfPreset, type ThemePreset } from '@visual-flow/story-core';

/** A theme as a small stage: six tone dots and a paper chip with ink. */
export function ThemeSwatch({ preset }: { preset: ThemePreset }) {
  const look = stageLook({ theme: themeOfPreset(preset.id) });
  return (
    <div className="flex flex-col gap-1">
      <div aria-hidden="true" data-testid="swatch-stage" style={{ backgroundColor: preset.background }} className="flex aspect-video items-center justify-between gap-1 rounded-md p-2">
        <div className="flex gap-1">
          {COLOUR_TONES.map((tone) => (
            <span key={tone} data-tone={tone} style={{ backgroundColor: preset.palette[tone] }} className="size-3 rounded-full" />
          ))}
        </div>
        <span data-testid="swatch-paper" style={{ backgroundColor: preset.palette.surface, color: preset.palette.ink }} className="rounded px-2 py-1 text-xs font-semibold">
          Aa
        </span>
      </div>
      <span className="text-sm font-medium text-slate-900">{preset.title}</span>
      <span className="text-xs text-slate-500">{look === 'light' ? 'Light stage' : 'Dark stage'}</span>
    </div>
  );
}
