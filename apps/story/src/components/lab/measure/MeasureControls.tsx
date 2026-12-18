'use client';

import { FONT_CATALOGUE, FONT_IDS } from '@visual-flow/story-core';
import type { FontId } from '@visual-flow/story-core';
import type { CanvasBackend } from '@/lib/measure/canvas-measurer';

const BACKENDS: readonly CanvasBackend[] = ['offscreen', 'element'];

interface MeasureControlsProps {
  font: FontId;
  backend: CanvasBackend;
  isBusy: boolean;
  onFont(font: FontId): void;
  onBackend(backend: CanvasBackend): void;
  /** Measure these fonts, one after the other. */
  onStart(queue: FontId[]): void;
}

/** The accuracy check's font and canvas pickers and its two buttons. */
export function MeasureControls({ font, backend, isBusy, onFont, onBackend, onStart }: MeasureControlsProps) {
  return (
    <div className="flex flex-wrap items-end gap-4">
      <label className="flex flex-col gap-1">
        Font
        <select value={font} disabled={isBusy} onChange={(event) => onFont(event.target.value as FontId)} className="rounded border px-2 py-1">
          {FONT_IDS.map((id) => (
            <option key={id} value={id}>{FONT_CATALOGUE[id].label}</option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-1">
        Canvas
        <select value={backend} disabled={isBusy} onChange={(event) => onBackend(event.target.value as CanvasBackend)} className="rounded border px-2 py-1">
          {BACKENDS.map((id) => (
            <option key={id} value={id}>{id}</option>
          ))}
        </select>
      </label>
      <button type="button" disabled={isBusy} onClick={() => onStart([font])} className="rounded border px-3 py-1 disabled:opacity-50">Measure</button>
      <button type="button" disabled={isBusy} onClick={() => onStart([...FONT_IDS])} className="rounded border px-3 py-1 disabled:opacity-50">All fonts</button>
    </div>
  );
}
