'use client';

import type { ReactNode } from 'react';
import type { OutlineBeat, StorylineOutline } from '@visual-flow/story-core';
import { currentStop, markTime } from './viewer-time';

interface StorylineStripProps {
  outline: StorylineOutline;
  timeSeconds: number;
  onJump: (beat: OutlineBeat) => void;
  /** Pauses at a moment: the ticks of interim snapshots that a move passes through. */
  onSeek?: (seconds: number) => void;
  /** Drawn right under the strip, at its width: the time slider. */
  children?: ReactNode;
}

/**
 * The storyline at a glance: one segment per scene, a dot per key snapshot
 * (a slide in step mode), a tick per interim snapshot, and the playhead.
 * Dots and ticks both jump to their snapshot.
 */
export function StorylineStrip({ outline, timeSeconds, onJump, onSeek, children }: StorylineStripProps) {
  const total = outline.durationSeconds || 1;
  const percent = (seconds: number) => `${(seconds / total) * 100}%`;
  const current = currentStop(outline, timeSeconds);
  const beat = currentBeat(outline, timeSeconds);
  const stopNumber = new Map(outline.stops.map((stop, index) => [stop.beatId, index + 1]));

  return (
    <div data-testid="storyline" className="w-full select-none">
      <div className="relative h-14">
        {outline.scenes.map((scene, index) => (
          <div
            key={scene.sceneId}
            className={`absolute top-0 flex h-6 items-center overflow-hidden rounded px-2 text-xs font-medium ${
              index % 2 === 0 ? 'bg-slate-300 text-slate-800' : 'bg-slate-400 text-slate-900'
            }`}
            style={{ left: percent(scene.startSeconds), width: percent(scene.endSeconds - scene.startSeconds) }}
            title={scene.title}
          >
            <span className="truncate">{scene.title}</span>
          </div>
        ))}
        <div className="absolute left-0 right-0 top-9 h-0.5 bg-slate-300" />
        {outline.scenes.flatMap((scene) =>
          scene.beats
            .filter((beat) => !beat.joined && !beat.isStop)
            .map((interim) => {
              const active = beat?.beatId === interim.beatId;
              return (
                <button
                  key={interim.beatId}
                  type="button"
                  data-testid="storyline-interim"
                  data-active={active}
                  aria-label={`Interim snapshot: ${interim.title}`}
                  title={interim.title}
                  onClick={() => onJump(interim)}
                  className="group absolute top-7 flex h-5 w-3 -translate-x-1/2 justify-center"
                  style={{ left: percent(markTime(outline, interim)) }}
                >
                  <span
                    className={`mt-1 h-3 w-0.5 rounded-full ${active ? 'bg-blue-600' : 'bg-slate-500 group-hover:bg-blue-400'}`}
                  />
                </button>
              );
            }),
        )}
        {outline.passes.map((pass, index) => (
          <button
            key={`${pass.snapshotId}-${index}`}
            type="button"
            data-testid="storyline-pass"
            aria-label={`Interim snapshot on the way: ${pass.title}`}
            title={pass.title}
            onClick={() => onSeek?.(pass.timeSeconds)}
            className="group absolute top-7 flex h-5 w-3 -translate-x-1/2 justify-center"
            style={{ left: percent(pass.timeSeconds) }}
          >
            <span className="mt-1 h-3 w-0.5 rounded-full bg-slate-400 group-hover:bg-blue-400" />
          </button>
        ))}
        {outline.stops.map((stop) => {
          const active = current?.beatId === stop.beatId;
          return (
            <button
              key={stop.beatId}
              type="button"
              data-testid="storyline-stop"
              data-active={active}
              aria-label={`Key snapshot ${stopNumber.get(stop.beatId)}: ${stop.title}`}
              title={stop.title}
              onClick={() => onJump(stop)}
              className={`absolute top-[1.85rem] h-4 w-4 -translate-x-1/2 rounded-full border-2 ${
                active ? 'border-blue-700 bg-blue-600' : 'border-slate-700 bg-white hover:bg-blue-200'
              }`}
              style={{ left: percent(markTime(outline, stop)) }}
            />
          );
        })}
        <span
          aria-hidden
          className="pointer-events-none absolute top-6 h-8 w-0.5 bg-blue-600"
          style={{ left: percent(timeSeconds) }}
        />
      </div>
      {children ? <div className="pb-2">{children}</div> : null}
      <p data-testid="storyline-current" className="text-xs text-slate-600">
        {current
          ? `Key snapshot ${stopNumber.get(current.beatId)} of ${outline.stops.length}: ${current.title}`
          : beat && !beat.isStop
            ? `Interim snapshot: ${beat.title}`
            : `${outline.stops.length} key snapshots`}
      </p>
    </div>
  );
}

/** The beat that is playing, key or interim: its hold, with a voice its whole line. */
function currentBeat(outline: StorylineOutline, timeSeconds: number): OutlineBeat | undefined {
  return outline.scenes
    .flatMap((scene) => scene.beats)
    .find((beat) => timeSeconds >= markTime(outline, beat) && timeSeconds < beat.startSeconds + beat.durationSeconds + 1e-6);
}
