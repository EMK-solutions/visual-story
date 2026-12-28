'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { firstSpokenLine } from '@/lib/storyboard-scenes';
import type { VoicedVersion } from '@/lib/voiced-version';
import { isPortrait, stageVars } from '../stage-shape';
import { useSoundChoice } from '../use-sound-choice';
import { AllFrames } from './AllFrames';
import { boardReview, type BoardReview } from './board-review';
import { FrameBand } from './FrameBand';
import { boardStates, frameChanges } from './frame-states';
import type { LoadedBoard } from './loaded-board';
import { noteGroups, type NoteGroup } from './note-list';
import { OneFrame } from './OneFrame';
import type { ReviewActions } from './review-actions';
import { plainEntries, scriptIdOf, type BandEntry, type ReviewScript } from './review-scenes';
import type { ReviewLayout, ReviewPlace } from './review-view';
import { ScenePlaceView } from './ScenePlaceView';
import type { FrameView, SceneView, StoryboardView } from './storyboard-view';
import { updateReport, type UpdateTabInfo } from './update-report';
import type { BaseVersion } from './use-base-version';
import { useBoardView, type BoardView } from './use-board-view';
import { useHoldBefore, type HoldBefore } from './use-hold-before';
import { useFrameParts } from './use-frame-parts';
import { useJoinedSound, type VoiceReads } from './use-joined-sound';
import { useOpenNote, type OpenNote } from './use-open-note';
import { usePlayingReport, type PlayingReport } from './use-playing-report';
import { useReviewKeys, type ReviewKeys } from './use-review-keys';
import { useReviewPlayback, type PlaybackVoice, type ReviewPlayback } from './use-review-playback';
import { useScenePlace, type ScenePlaceState } from './use-scene-place';
import { useScriptChange } from './use-script-change';
import { useSelection, type SelectionState } from './use-selection';
import { useSoundFaults } from './use-sound-faults';
import { useTextEditing } from './use-text-editing';
import type { UpdateTabs } from './use-update-tabs';
import { VoiceNotice } from './VoiceNotice';
import { useVersionName } from './version-name-context';

export interface ReviewBoardProps {
  board: LoadedBoard;
  /** Its scenes beside the script (`reviewScenes`); absent: the version alone. */
  entries?: readonly BandEntry[];
  script?: ReviewScript;
  /** Absent: view only. */
  actions?: ReviewActions;
  /** Where it opens; absent: the first frame and the *Notes* tab. */
  start?: ReviewPlace;
  /** Called with each new frame and tab, so that the caller can open it there again. */
  onPlace?: (versionId: string, place: ReviewPlace) => void;
  /** Told when the story starts to move and when it rests. */
  onPlaying?: PlayingReport;
  /** Absent: no *Update* tab. */
  updateTabs?: UpdateTabs;
  /** The version this one was made from; absent or null: it is no update. */
  base?: BaseVersion | null;
  /** The version with its voice, the same `version` while the board is mounted; absent or null: it has none. `voice`: the voice as it is read now. */
  voiced?: { storyboardId: string; version: VoicedVersion; voice?: VoiceReads } | null;
}

const COLUMNS: Readonly<Record<ReviewLayout, string>> = {
  one: 'review-wide:grid-cols-[13rem_minmax(0,1fr)_20rem]',
  all: 'review-wide:grid-cols-[13rem_minmax(0,1fr)]',
};

interface ShownFrame {
  scene: SceneView;
  frame: FrameView;
}

/** The frame the player is on (else the first) and its scene. */
function shownFrame(view: StoryboardView, frameId: string | null): ShownFrame | undefined {
  const all = view.scenes.flatMap((scene) => scene.frames.map((frame) => ({ scene, frame })));
  return all.find(({ frame }) => frame.snapshotId === frameId) ?? all[0];
}

/** What is selected on the frame shown. */
function useBoardSelection(board: LoadedBoard, shown: ShownFrame | undefined, playback: ReviewPlayback, layout: BoardView, onSelect: () => void) {
  const partsOf = useFrameParts(board.project, board.sheet);
  const place = { frameId: shown?.frame.snapshotId ?? '', sceneId: shown?.scene.sceneId ?? '' };
  const parts = partsOf(place.frameId);
  const selection = useSelection({ place, parts, isStill: playback.status === 'still', openFrame: layout.openFrame, onSelect });
  return { partsOf, parts, selection };
}

/** *Hold to see before* of an update: on a still frame, once the version before is there. */
function useBoardHold(playback: ReviewPlayback, base: BaseVersion | null | undefined, frameId: string) {
  const canHold = playback.status === 'still' && base?.status === 'ready';
  const hold = useHoldBefore(frameId, canHold);
  const onBefore = (code: string) => {
    if (canHold) hold.start({ kind: 'key', code });
    return canHold;
  };
  return { hold, onBefore };
}

/** While the place of a scene without key frames is open, *Esc* closes it and the other keys rest. */
const placeKeys = ({ close }: ScenePlaceState): ReviewKeys => ({
  onStep: () => undefined,
  onToggle: () => undefined,
  onEscape: () => {
    close();
    return true;
  },
  onNote: () => false,
  onBefore: () => false,
});

/** The keys of the page. *Esc* goes out of the selection first, then out of *Enlarge*; N goes to the note on what is selected. */
function useBoardKeys(place: ScenePlaceState, playback: ReviewPlayback, layout: BoardView, selection: SelectionState, note: OpenNote | null, showNotes: () => void, onBefore: (code: string) => boolean) {
  const { isEnlarged, setEnlarged } = layout;
  const onEscape = () => {
    if (selection.goOut()) return true;
    if (isEnlarged) setEnlarged(false);
    return isEnlarged;
  };
  const onNote = () => {
    if (!note || playback.status !== 'still') return false;
    showNotes();
    // Enlarged, the field is only there for something chosen.
    if (isEnlarged && !selection.selection.isChosen) selection.select({ kind: 'frame' });
    note.askField();
    return true;
  };
  useReviewKeys(place.place === null ? { onStep: playback.step, onToggle: playback.toggle, onEscape, onNote, onBefore } : placeKeys(place), layout.layout === 'one');
}

const NO_GROUPS: readonly NoteGroup[] = [];

/** The notes that reach the frame shown; the same list while the time runs. */
function useNoteGroups(review: BoardReview | undefined, view: StoryboardView, shown: ShownFrame | undefined, partsOf: ReturnType<typeof useFrameParts>): readonly NoteGroup[] {
  const { scene, frame } = shown ?? {};
  return useMemo(() => (review && scene && frame ? noteGroups(review.notes, review.versionId, scene, frame, view, partsOf) : NO_GROUPS), [review, view, scene, frame, partsOf]);
}

/** What the band picks. A frame opens, and the one shown already is selected; a scene is selected on the frame shown when that is in it, else on its first frame. */
function useBandPicks(view: StoryboardView, shown: ShownFrame | undefined, openFrame: (frameId: string) => void, { selectIn }: SelectionState) {
  const shownId = shown?.frame.snapshotId;
  const shownScene = shown?.scene.sceneId;
  const pickFrame = useCallback(
    (frameId: string) => {
      if (frameId === shownId && shownScene !== undefined) selectIn({ frameId, sceneId: shownScene }, { kind: 'frame' });
      else openFrame(frameId);
    },
    [shownId, shownScene, openFrame, selectIn],
  );
  const pickScene = useCallback(
    (sceneId: string) => {
      const frames = view.scenes.find((scene) => scene.sceneId === sceneId)?.frames ?? [];
      const frame = frames.find(({ snapshotId }) => snapshotId === shownId) ?? frames[0];
      if (frame) selectIn({ frameId: frame.snapshotId, sceneId }, { kind: 'scene' });
    },
    [view, shownId, selectIn],
  );
  return { pickFrame, pickScene };
}

/** *Approve all frames* and *Take back approvals* of a scene; none without a review. */
function useApproveScene(view: StoryboardView, review: BoardReview | undefined) {
  const approve = useCallback(
    (sceneId: string, approved: boolean) => {
      const frames = view.scenes.find((scene) => scene.sceneId === sceneId)?.frames ?? [];
      review?.setAllApproved(frames.map(({ snapshotId }) => snapshotId), approved);
    },
    [view, review],
  );
  return review && approve;
}

/** *Make this scene again* for a scene of the script with words, by its id there; undefined for any other. */
function useMakeAgain(script: ReviewScript | undefined) {
  return useCallback(
    (sceneId: string | null) => {
      const scene = script?.scenes.find(({ id }) => id === sceneId);
      return script && scene && firstSpokenLine(scene) !== '' ? () => script.onCreate([scene.id]) : undefined;
    },
    [script],
  );
}

/** The *Update* tab of an update version while it is open; the same object while the time runs. */
function useUpdateInfo({ version, view }: LoadedBoard, isOpen: boolean, { updateTabs, base = null }: ReviewBoardProps, partsOf: ReturnType<typeof useFrameParts>): UpdateTabInfo | null {
  const close = updateTabs?.close;
  return useMemo(() => {
    if (!isOpen || !close) return null;
    const compared = base?.status === 'ready' ? base.marked : undefined;
    return { basedOn: version.basedOn ?? '?', report: updateReport(version, view, partsOf, compared), base, onClose: () => close(version.id) };
  }, [isOpen, close, version, view, partsOf, base]);
}

/** The states of the band and of *All*; the changes are marked while the *Update* tab is there. */
function useBoardStates(view: StoryboardView, review: BoardReview | undefined, base: BaseVersion | null | undefined, isMarked: boolean) {
  const compared = isMarked && base?.status === 'ready' ? base.marked : null;
  return useMemo(() => boardStates(view, review, compared ? frameChanges(compared) : undefined), [view, review, compared]);
}

/** Tells the script which of its scenes is shown: that of the frame, or the one whose place is open. Nothing for one that the script no longer has. */
function useSceneShown(entries: readonly BandEntry[], { place }: ScenePlaceState, { frameId }: ReviewPlayback, script: ReviewScript | undefined) {
  const onShow = script?.onShow;
  const entry = entries.find((one) => one.kind === 'scene' && one.scene.frames.some(({ snapshotId }) => snapshotId === frameId));
  const sceneId = place?.sceneId ?? (entry === undefined ? null : scriptIdOf(entry));
  useEffect(() => {
    if (sceneId !== null) onShow?.(sceneId);
  }, [onShow, sceneId]);
}

/** The sound of the version's voice, its element, and what the player needs of them. */
function useBoardVoice(voiced: ReviewBoardProps['voiced']) {
  const version = voiced?.version ?? null;
  const sound = useJoinedSound(voiced?.storyboardId ?? '', version?.joined ?? null, voiced?.voice);
  const [media, setMedia] = useState<HTMLAudioElement | null>(null);
  useSoundFaults(media, sound);
  const isReady = sound.status === 'failed' || (sound.status === 'ready' && media !== null);
  const voice = useMemo<PlaybackVoice | null>(() => version && { project: version.project, media, isReady }, [version, media, isReady]);
  return { sound, setMedia, voice };
}

/** All that the page of a version holds: the player, the layout, the tab, the selection and the open note. */
function useBoard(props: ReviewBoardProps, voice: PlaybackVoice | null) {
  const { board, entries: given, script, actions, start, onPlace, onPlaying, updateTabs, base } = props;
  const { project, view, version } = board;
  const playback = useReviewPlayback(project, start?.frameId, voice, board.kind === 'animated');
  usePlayingReport(playback.status !== 'still', onPlaying);
  const asks = updateTabs?.asksOf(version.id) ?? 0;
  const entries = useMemo(() => given ?? plainEntries(view), [given, view]);
  const place = useScenePlace(entries, useBoardView(playback, start, asks), playback, asks, start?.placeSceneId);
  useSceneShown(entries, place, playback, script);
  const { layout } = place;
  const { tab, setTab } = layout;
  const versionName = useVersionName()(version.id);
  const review = useMemo(() => (actions ? boardReview(actions, version.id, versionName) : undefined), [actions, version.id, versionName]);
  const states = useBoardStates(view, review, base, asks > 0);
  const frames = useMemo(() => view.scenes.flatMap((scene) => scene.frames), [view]);
  const shown = shownFrame(view, playback.frameId);
  const showNotes = useCallback(() => setTab('notes'), [setTab]);
  // Whoever works on texts goes on with the next one.
  const { partsOf, parts, selection } = useBoardSelection(board, shown, playback, layout, () => tab !== 'text' && showNotes());
  const note = useOpenNote(selection, review, view, partsOf);
  const update = useUpdateInfo(board, asks > 0, props, partsOf);
  const texts = useTextEditing({ board, actions, review, selection, parts, frameId: shown?.frame.snapshotId ?? '', isStill: playback.status === 'still' && layout.layout === 'one' && place.place === null });
  const groups = useNoteGroups(review, view, shown, partsOf);
  const picks = useBandPicks(view, shown, layout.openFrame, selection);
  const scriptChange = useScriptChange(board, entries, script, shown?.scene.sceneId);
  const approveScene = useApproveScene(view, review);
  const shownId = shown?.frame.snapshotId ?? null;
  const { hold, onBefore } = useBoardHold(playback, base, shownId ?? '');
  useBoardKeys(place, playback, layout, selection, note, showNotes, onBefore);
  useEffect(() => {
    if (shownId !== null) onPlace?.(version.id, { frameId: shownId, tab, asks });
  }, [onPlace, version.id, shownId, tab, asks]);
  return { playback, layout, entries, place, review, states, frames, shown, parts, selection, note, texts, groups, picks, approveScene, update, hold, scriptChange };
}

/**
 * The page of one storyboard version: the band of frames, then the frame that plays with its panel, the place of a
 * scene without key frames, or all frames. Mounted anew for another version.
 */
export function ReviewBoard(props: ReviewBoardProps) {
  const { base = null, board, script, voiced } = props;
  const { project, view, version } = board;
  const { sound, setMedia, voice } = useBoardVoice(voiced);
  const [isSoundOn] = useSoundChoice();
  const { playback, layout: boardLayout, entries, place: scenePlace, states, shown, picks, approveScene, ...open } = useBoard(props, voice);
  const { layout, chooseLayout, openFrame, isEnlarged, setEnlarged, tab, setTab } = boardLayout;
  const isAnimated = board.kind === 'animated';
  const makeAgain = useMakeAgain(script);
  if (!shown) return null;
  const { review, selection } = open;
  // The band and the panel get single values: `playback` is new on every tick.
  const frameId = shown.frame.snapshotId;
  const { place } = scenePlace;
  // No selection shows while the story plays, nor under *All* or a place.
  const isSceneShown = place === null && selection.selection.target.kind === 'scene' && playback.status === 'still' && layout === 'one';
  return (
    <div className={`grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)] gap-4 review-wide:grid-rows-[minmax(0,1fr)] ${COLUMNS[layout]}`} style={stageVars(project.frame)}>
      <FrameBand
        project={project}
        view={view}
        entries={entries}
        states={states}
        frameId={frameId}
        placeId={place?.sceneId ?? null}
        selectedSceneId={isSceneShown ? shown.scene.sceneId : null}
        layout={layout}
        onLayout={chooseLayout}
        onOpen={review && place === null ? picks.pickFrame : openFrame}
        onPlace={scenePlace.open}
        onScene={review && picks.pickScene}
        isLocked={review?.isLocked}
        onApproveScene={approveScene}
        makeAgain={makeAgain}
      />
      {layout === 'all' ? (
        <AllFrames project={project} entries={entries} states={states} frameId={frameId} onOpen={openFrame} onPlace={scenePlace.open} />
      ) : place !== null && script ? (
        <ScenePlaceView place={place} isPortrait={isPortrait(project.frame)} onCreate={script.onCreate} onEdit={script.onEdit} />
      ) : (
        <OneFrame {...open} {...shown} isAnimated={isAnimated} base={base} versionId={version.id} project={project} view={view} playback={playback} isEnlarged={isEnlarged} onEnlarge={setEnlarged} tab={tab} onTab={setTab} onOpen={openFrame} voiceNotice={voiced && <VoiceNotice sound={sound} silentScenes={voiced.version.silentScenes} />} />
      )}
      {/* Here, so that All and the place of a scene leave it in the page. */}
      {sound.status === 'ready' && <audio ref={setMedia} src={sound.url} preload="auto" muted={!isSoundOn} hidden data-testid="story-sound" />}
    </div>
  );
}
