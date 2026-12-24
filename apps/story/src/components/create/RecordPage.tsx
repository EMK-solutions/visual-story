'use client';

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { StoryboardScene } from '@/lib/storyboard-doc';
import type { SceneVoiceRow } from '@/lib/voice-needs';
import { SPEAK_FREELY } from './draft-words';
import { PAGE_BUTTON } from './page-field';
import { RangePicker } from './RangePicker';
import { ReadingText } from './ReadingText';
import { firstRange, rangeAround, scenesById, scenesInRange, scenesToRead, type ReadingRange } from './record-range';
import { RecordControls } from './RecordControls';
import { hasWaiting, type RecordingsState } from './use-recordings';

export interface RecordPageProps {
  scenes: readonly StoryboardScene[];
  rows: readonly SceneVoiceRow[];
  recordings: RecordingsState;
  /** The scene to read; null: those that do not use the author's voice yet. */
  sceneId: string | null;
  /** No scenes to read: the author tells the story in own words. A recording that was made for scenes still shows them. */
  isFree?: boolean;
  onClose: () => void;
}

/** What is read: the scenes of the recording when there is one or one is being made, else those the author chooses. In the same way it says whether the author speaks freely. */
function useReading({ scenes, rows, recordings, sceneId, isFree = false }: RecordPageProps) {
  const { recorder, take, recordedScenes } = recordings;
  const isLocked = recorder.state.kind !== 'idle' || hasWaiting(recordings);
  const recordedIds = take === null ? recordedScenes : take.sceneIds;
  const offered = useMemo(() => scenesToRead(scenes), [scenes]);
  const [chosen, setChosen] = useState<ReadingRange | null>(() => {
    const wanted = isLocked ? recordedIds : sceneId === null ? null : [sceneId];
    return rangeAround(offered, wanted ?? []) ?? firstRange(offered, rows);
  });
  // A scene can be moved or go away while the page is open: the range has its ends in the order of the script.
  const range = useMemo(() => {
    if (isLocked) return rangeAround(offered, recordedIds ?? []);
    return rangeAround(offered, chosen === null ? [] : [chosen.fromId, chosen.toId]) ?? firstRange(offered, rows);
  }, [offered, rows, isLocked, recordedIds, chosen]);
  // What is being read keeps its scenes and their order.
  const read = useMemo(() => (isLocked ? scenesById(offered, recordedIds ?? []) : scenesInRange(offered, range)), [offered, isLocked, recordedIds, range]);
  return { isLocked, isFree: isLocked ? recordedIds === null : isFree, offered, range, read, setChosen };
}

/** In the place of the Voice panel or of *Scenes from recordings*: the author reads scenes into the microphone or speaks freely, and hears the recording before it is used. Going elsewhere stops the microphone and keeps the recording. */
export function RecordPage(props: RecordPageProps) {
  const { recordings, onClose } = props;
  const { recorder } = recordings;
  const { isLocked, isFree, offered, range, read, setChosen } = useReading(props);
  const heading = useRef<HTMLHeadingElement>(null);
  const { stop } = recorder;

  useLayoutEffect(() => heading.current?.focus(), []);
  useEffect(() => () => stop(), [stop]);

  const back = () => {
    // It was seen here, and there is nothing it speaks of.
    if (recorder.state.kind === 'idle' && !hasWaiting(recordings)) recorder.clearProblem();
    onClose();
  };
  const use = () => {
    recordings.useTake();
    onClose();
  };
  return (
    <div className="flex flex-col gap-5">
      <div className="flex min-h-11 items-center gap-3">
        <h2 ref={heading} tabIndex={-1} className="rounded text-2xl font-semibold text-slate-900 outline-none focus-visible:ring-2 focus-visible:ring-slate-500">
          Record
        </h2>
        <button type="button" onClick={back} className={`${PAGE_BUTTON} ml-auto`}>
          Back
        </button>
      </div>
      {isFree ? <p className="text-sm text-slate-700">{SPEAK_FREELY}</p> : null}
      {isFree || range === null ? null : <RangePicker offered={offered} range={range} isLocked={isLocked} onChange={setChosen} />}
      {!isFree && offered.length === 0 ? <p className="text-sm text-slate-700">No scene has words yet.</p> : null}
      {!isFree && offered.length === 0 && !isLocked ? null : (
        <div className="sticky top-0 z-10 border-b review-wide:-top-4 border-slate-200 bg-white py-3">
          <RecordControls recordings={recordings} sceneIds={isFree ? null : read.map(({ id }) => id)} onUse={use} />
        </div>
      )}
      {isFree ? null : <ReadingText scenes={read} />}
    </div>
  );
}
