'use client';

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { StoryboardScene } from '@/lib/storyboard-doc';
import type { SceneVoiceRow } from '@/lib/voice-needs';
import { PAGE_BUTTON } from './page-field';
import { RangePicker } from './RangePicker';
import { ReadingText } from './ReadingText';
import { firstRange, rangeAround, scenesInRange, scenesToRead, type ReadingRange } from './record-range';
import { RecordControls } from './RecordControls';
import type { RecordingsState } from './use-recordings';

export interface RecordPageProps {
  scenes: readonly StoryboardScene[];
  rows: readonly SceneVoiceRow[];
  recordings: RecordingsState;
  /** The scene to read; null: those that do not use the author's voice yet. */
  sceneId: string | null;
  onClose: () => void;
}

/** What is read: the scenes of the recording when there is one or one is being made, else those the author chooses. */
function useReading({ scenes, rows, recordings, sceneId }: RecordPageProps) {
  const { recorder, take, recordedScenes } = recordings;
  const isLocked = recorder.state.kind !== 'idle' || take !== null;
  const offered = useMemo(() => scenesToRead(scenes), [scenes]);
  const recorded = useMemo(() => rangeAround(offered, take?.sceneIds ?? recordedScenes), [offered, take, recordedScenes]);
  const [chosen, setChosen] = useState<ReadingRange | null>(() => {
    const wanted = isLocked ? recorded : sceneId === null ? null : rangeAround(offered, [sceneId]);
    return wanted ?? firstRange(offered, rows);
  });
  const range = isLocked ? recorded : chosen;
  const read = useMemo(() => scenesInRange(offered, range), [offered, range]);
  return { isLocked, offered, range, read, setChosen };
}

/** In the place of the Voice panel: the author reads scenes into the microphone, and hears the recording before it is used. Going elsewhere stops the microphone and keeps the recording. */
export function RecordPage(props: RecordPageProps) {
  const { recordings, onClose } = props;
  const { recorder, take } = recordings;
  const { isLocked, offered, range, read, setChosen } = useReading(props);
  const heading = useRef<HTMLHeadingElement>(null);
  const { stop } = recorder;

  useLayoutEffect(() => heading.current?.focus(), []);
  useEffect(() => () => stop(), [stop]);

  const back = () => {
    // It was seen here, and there is nothing it speaks of.
    if (recorder.state.kind === 'idle' && take === null) recorder.clearProblem();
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
      {range === null ? null : <RangePicker offered={offered} range={range} isLocked={isLocked} onChange={setChosen} />}
      {offered.length === 0 ? <p className="text-sm text-slate-700">No scene has words yet.</p> : null}
      {offered.length === 0 && !isLocked ? null : (
        <div className="sticky top-0 z-10 border-b border-slate-200 bg-white py-3">
          <RecordControls recordings={recordings} sceneIds={read.map(({ id }) => id)} onUse={use} />
        </div>
      )}
      <ReadingText scenes={read} />
    </div>
  );
}
