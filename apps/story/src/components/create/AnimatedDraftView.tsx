'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Project } from '@visual-flow/story-core';
import type { StoryboardVersion } from '@/lib/storyboard-doc';
import type { VoicedVersion } from '@/lib/voiced-version';
import { StoryViewer, type ViewerPlace } from '../StoryViewer';
import { stageVars } from '../stage-shape';
import { FrameBand } from './FrameBand';
import { boardStates } from './frame-states';
import { plainEntries, reviewScenes, scriptIdOf, type ReviewScript } from './review-scenes';
import { openingPlace } from './review-view';
import { draftView } from './storyboard-view';
import { useJoinedSound, type JoinedSound, type VoiceReads } from './use-joined-sound';
import type { ReviewPlaces } from './use-review-places';
import { usePlayingReport, type PlayingReport } from './use-playing-report';
import { useSoundFaults } from './use-sound-faults';
import { VoiceNotice } from './VoiceNotice';

export interface AnimatedDraftViewProps {
  version: StoryboardVersion;
  project: Project;
  /** The script as it is now; absent: the draft stands alone. */
  script?: ReviewScript;
  places: ReviewPlaces;
  /** Told when the draft starts to play and when it rests. */
  onPlaying?: PlayingReport;
  /** The draft with its voice, which the player plays; absent or null: it has none. `voice`: the voice as it is read now. */
  voiced?: { storyboardId: string; version: VoicedVersion; voice?: VoiceReads } | null;
  /** A line under the player. */
  note?: string;
}

const NO_SCENES: readonly number[] = [];

/** A draft has no places to open: its frames stand alone, without the script. */
const noPlace = (): void => undefined;

/** Goes to the frame the draft opens on, then tells each frame the player comes to, and whether it plays. */
function FrameFollower({ snapshotId, onPick, isPlaying, start, onFrame, onPlaying }: ViewerPlace & { start: string | null; onFrame: (frameId: string) => void; onPlaying?: PlayingReport }) {
  usePlayingReport(isPlaying, onPlaying);
  const due = useRef(start);
  useEffect(() => {
    if (due.current !== null) {
      const frameId = due.current;
      due.current = null;
      onPick(frameId);
      if (frameId !== snapshotId) return;
    }
    if (snapshotId !== null) onFrame(snapshotId);
  }, [snapshotId, onPick, onFrame]);
  return null;
}

/** Where the draft opens, and what is said of each frame shown: the place is kept, and Script opens its scene. */
function useDraftPlace({ version, project, script, places }: AnimatedDraftViewProps, view: ReturnType<typeof draftView>) {
  const scenes = script?.scenes;
  const format = script?.format;
  const onShow = script?.onShow;
  const entries = useMemo(() => reviewScenes(scenes === undefined || format === undefined ? null : { scenes, format }, { version, project, view }).entries, [scenes, format, version, project, view]);
  const [start] = useState(() => openingPlace(version, view, entries, places)?.frameId ?? null);
  const onFrame = useCallback(
    (frameId: string) => {
      places.keep(version.id, { frameId, tab: 'notes', asks: 0 });
      const entry = entries.find((one) => one.kind === 'scene' && one.scene.frames.some((frame) => frame.snapshotId === frameId));
      const sceneId = entry === undefined ? null : scriptIdOf(entry);
      if (sceneId !== null) onShow?.(sceneId);
    },
    [places, version.id, entries, onShow],
  );
  return { start, onFrame };
}

/** False until the first request for the sound has an answer: the player opens with its clock, and does not change it at once. */
function useIsAnswered({ status }: JoinedSound): boolean {
  const [isAnswered, setAnswered] = useState(status !== 'loading');
  if (!isAnswered && status !== 'loading') setAnswered(true);
  return isAnswered;
}

/** An animated draft in the player, as soon as its version and the sound of its voice are loaded, with the band of its key frames at the left: view only, a click jumps there. */
export function AnimatedDraftView(props: AnimatedDraftViewProps) {
  const { project, voiced, note, onPlaying } = props;
  const voice = voiced?.version ?? null;
  const sound = useJoinedSound(voiced?.storyboardId ?? '', voice?.joined ?? null, voiced?.voice);
  const isAnswered = useIsAnswered(sound);
  const [player, setPlayer] = useState<HTMLElement | null>(null);
  useSoundFaults(player, sound);
  const board = useMemo(() => {
    const view = draftView(project);
    return { view, entries: plainEntries(view), states: boardStates(view, undefined) };
  }, [project]);
  const { start, onFrame } = useDraftPlace(props, board.view);
  const around = useCallback(
    (viewer: ReactNode, { snapshotId, onPick, isPlaying }: ViewerPlace) => (
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 review-wide:h-full review-wide:min-h-0 review-wide:grid-cols-[13rem_minmax(0,1fr)] review-wide:grid-rows-[minmax(0,1fr)]" style={stageVars(project.frame)}>
        <FrameFollower snapshotId={snapshotId} onPick={onPick} isPlaying={isPlaying} start={start} onFrame={onFrame} onPlaying={onPlaying} />
        <FrameBand project={project} {...board} frameId={snapshotId} placeId={null} selectedSceneId={null} layout="one" onOpen={onPick} onPlace={noPlace} />
        <section ref={setPlayer} aria-label="Animated draft" className="relative min-h-0 min-w-0 review-wide:overflow-y-auto">
          <div className="mx-auto max-w-5xl space-y-2">
            <p className="text-sm text-slate-600">Every picture and every move from one model call.</p>
            {viewer}
            {voice && <VoiceNotice sound={sound} silentScenes={voice.silentScenes} />}
            {note && <p className="text-sm text-slate-600">{note}</p>}
          </div>
        </section>
      </div>
    ),
    [project, board, voice, sound, note, start, onFrame, onPlaying],
  );
  if (!isAnswered) {
    return (
      <section aria-label="Animated draft">
        <VoiceNotice sound={sound} silentScenes={NO_SCENES} />
      </section>
    );
  }
  return <StoryViewer project={voice?.project ?? project} soundUrl={sound.status === 'ready' ? sound.url : null} voiceLabel="With voice" around={around} />;
}
