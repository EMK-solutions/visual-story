'use client';

import type { ReactNode } from 'react';
import type { OutlineBeat, OutlineScene, StorylineOutline } from '@visual-flow/story-core';
import { shareOf, type TimeRange } from './scene-range';
import { SPACE_PLAYS } from './space-plays';
import { currentStop, markTime } from './viewer-time';

/** The frames as the author knows them. */
export interface StripFrames {
  /** Each frame's label and title, by snapshot: '1.2 A parcel leaves the shelf'. */
  labels: ReadonlyMap<string, string>;
  /** The frame shown. */
  currentId: string | null;
}

interface StorylineStripProps {
  outline: StorylineOutline;
  timeSeconds: number;
  /** The part of the story it covers, at full width; absent: all of it. */
  range?: TimeRange;
  /** Names the dots by frame, marks the frame shown, and leaves out the line that names the key snapshot. */
  frames?: StripFrames;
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
export function StorylineStrip({ outline, timeSeconds, range, frames, onJump, onSeek, children }: StorylineStripProps) {
  const covered = range ?? { startSeconds: 0, endSeconds: outline.durationSeconds };
  const place = (seconds: number) => shareOf(covered, seconds) * 100;
  const percent = (seconds: number) => `${place(seconds)}%`;
  const isCovered = (seconds: number) => seconds >= covered.startSeconds - 1e-6 && seconds <= covered.endSeconds + 1e-6;
  /** A scene that only touches the range is not in it. */
  const isSceneCovered = ({ startSeconds, endSeconds }: OutlineScene) => endSeconds > covered.startSeconds + 1e-6 && startSeconds < covered.endSeconds - 1e-6;
  const sceneIds = new Set((range ? outline.scenes.filter(isSceneCovered) : outline.scenes).map((scene) => scene.sceneId));
  const current = currentStop(outline, timeSeconds);
  const beat = currentBeat(outline, timeSeconds);
  const stopNumber = new Map(outline.stops.map((stop, index) => [stop.beatId, index + 1]));

  return (
    <div data-testid="storyline" className="w-full select-none">
      <div className="relative h-14">
        {outline.scenes.map((scene, index) => sceneIds.has(scene.sceneId) && (
          <div
            key={scene.sceneId}
            className={`absolute top-0 flex h-6 items-center overflow-hidden rounded px-2 text-xs font-medium ${
              index % 2 === 0 ? 'bg-slate-300 text-slate-800' : 'bg-slate-400 text-slate-900'
            }`}
            style={{ left: percent(scene.startSeconds), width: `${place(scene.endSeconds) - place(scene.startSeconds)}%` }}
            title={scene.title}
          >
            <span className="truncate">{scene.title}</span>
          </div>
        ))}
        <div className="absolute left-0 right-0 top-9 h-0.5 bg-slate-300" />
        {outline.scenes.flatMap((scene) =>
          scene.beats
            .filter((beat) => sceneIds.has(beat.sceneId) && !beat.joined && !beat.isStop)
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
        {outline.passes.map((pass, index) => isCovered(pass.timeSeconds) && (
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
          if (!sceneIds.has(stop.sceneId)) return null;
          const active = frames ? frames.currentId === stop.snapshotId : current?.beatId === stop.beatId;
          const label = frames?.labels.get(stop.snapshotId) ?? stop.title;
          return (
            <button
              key={stop.beatId}
              type="button"
              data-testid="storyline-stop"
              data-active={active}
              {...SPACE_PLAYS}
              tabIndex={frames ? -1 : undefined}
              aria-label={frames ? `Go to frame ${label}` : `Key snapshot ${stopNumber.get(stop.beatId)}: ${stop.title}`}
              aria-current={frames && active ? 'true' : undefined}
              title={label}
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
      {frames ? null : (
        <p data-testid="storyline-current" className="text-xs text-slate-600">
          {current
            ? `Key snapshot ${stopNumber.get(current.beatId)} of ${outline.stops.length}: ${current.title}`
            : beat && !beat.isStop
              ? `Interim snapshot: ${beat.title}`
              : `${outline.stops.length} key snapshots`}
        </p>
      )}
    </div>
  );
}

/** The beat that is playing, key or interim: its hold, with a voice its whole line. */
function currentBeat(outline: StorylineOutline, timeSeconds: number): OutlineBeat | undefined {
  return outline.scenes
    .flatMap((scene) => scene.beats)
    .find((beat) => timeSeconds >= markTime(outline, beat) && timeSeconds < beat.startSeconds + beat.durationSeconds + 1e-6);
}
