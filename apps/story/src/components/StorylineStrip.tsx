'use client';

import type { OutlineBeat, StorylineOutline } from '@visual-flow/story-core';

interface StorylineStripProps {
  outline: StorylineOutline;
  timeSeconds: number;
  onJump: (beat: OutlineBeat) => void;
}

/**
 * The storyline at a glance: one segment per scene, a dot per key snapshot
 * (a slide in step mode), a tick per interim snapshot, and the playhead.
 */
export function StorylineStrip({ outline, timeSeconds, onJump }: StorylineStripProps) {
  const total = outline.durationSeconds || 1;
  const percent = (seconds: number) => `${(seconds / total) * 100}%`;
  const current = currentStop(outline, timeSeconds);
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
            .map((beat) => (
              <span
                key={beat.beatId}
                aria-hidden
                className="absolute top-8 h-2.5 w-px bg-slate-500"
                style={{ left: percent(beat.startSeconds) }}
              />
            )),
        )}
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
                active ? 'border-slate-900 bg-amber-400' : 'border-slate-700 bg-white hover:bg-amber-200'
              }`}
              style={{ left: percent(stop.startSeconds) }}
            />
          );
        })}
        <span
          aria-hidden
          className="pointer-events-none absolute top-6 h-8 w-0.5 bg-rose-600"
          style={{ left: percent(timeSeconds) }}
        />
      </div>
      <p data-testid="storyline-current" className="text-xs text-slate-600">
        {current
          ? `Key snapshot ${stopNumber.get(current.beatId)} of ${outline.stops.length}: ${current.title}`
          : `${outline.stops.length} key snapshots`}
      </p>
    </div>
  );
}

function currentStop(outline: StorylineOutline, timeSeconds: number): OutlineBeat | undefined {
  return outline.stops.find((stop) => timeSeconds >= stop.startSeconds && timeSeconds < stop.startSeconds + stop.durationSeconds + 1e-6);
}
