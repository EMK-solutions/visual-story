'use client';

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  choiceForTrigger,
  choiceSnapshot,
  directedMove,
  frameAt,
  heldSnapshotId,
  holdStart,
  menuForSnapshot,
  menuSwapMotion,
  projectDuration,
  speechAt,
  subframesOf,
  type Snapshot,
  type StoryMenu,
} from '@visual-flow/story-core';
import { useMapOutlines } from '../../../../../story/src/components/use-map-outlines';
import { storyDemo, type StoryDemoId } from './story-demos';
import {
  BRIDGE_SECONDS,
  bridgeProject,
  buildSequence,
  locateSequence,
  nextStory,
  scopeStoryIds,
  type PlayScope,
} from './story-sequence';

export interface StoryBeatRow {
  beatId: string;
  snapshotId: string;
  title: string;
}

interface MenuBlend {
  from: string;
  to: string;
  progress: number;
  fromSnapshotId?: string;
  toSnapshotId?: string;
}

interface BridgeState {
  to: StoryDemoId;
  progress: number;
}

export function useStoryPlayback(storyId: StoryDemoId | null, onStoryChange?: (id: StoryDemoId) => void) {
  const project = storyId ? storyDemo(storyId).project : null;
  const [timeSeconds, setTimeSeconds] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [scope, setScope] = useState<PlayScope>('story');
  const [choiceByStory, setChoiceByStory] = useState<Record<string, string>>({});
  const [blend, setBlend] = useState<MenuBlend | null>(null);
  const [bridge, setBridge] = useState<BridgeState | null>(null);
  const [arrangementByStory, setArrangementByStory] = useState<Record<string, string>>({});
  const [followTimeline, setFollowTimeline] = useState(false);

  const duration = useMemo(() => (project ? projectDuration(project) : 0), [project]);
  const activeStoryKey = project?.story.id ?? '';
  const queuedSnapshot = useRef<string | null>(null);
  const queuedTime = useRef<number | null>(null);
  const queuedBridge = useRef<BridgeState | null>(null);
  const suppressEnd = useRef(false);
  const onStoryChangeRef = useRef(onStoryChange);
  const bridgeRef = useRef(bridge);
  // Keep the latest values for callbacks without re-subscribing them.
  useLayoutEffect(() => {
    onStoryChangeRef.current = onStoryChange;
    bridgeRef.current = bridge;
  });

  const queueSnapshot = useCallback((snapshotId: string | null) => {
    queuedSnapshot.current = snapshotId;
  }, []);

  useEffect(() => {
    const snapshotId = queuedSnapshot.current;
    const time = queuedTime.current;
    const incomingBridge = queuedBridge.current;
    queuedSnapshot.current = null;
    queuedTime.current = null;
    queuedBridge.current = null;
    suppressEnd.current = true;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- resets playback for a newly opened story using intent queued in refs by the caller; that intent is not readable during render
    setBlend(null);
    setBridge(null);
    setArrangementByStory({});
    if (snapshotId && project) {
      const start = holdStart(project, snapshotId);
      const armed = menuForSnapshot(project.story, snapshotId);
      setPlaying(false);
      setFollowTimeline(!armed);
      if (armed) {
        const match = armed.choices.find((choice) => choice.snapshotId === snapshotId);
        setChoiceByStory((current) => ({ ...current, [project.story.id]: match?.id ?? armed.defaultChoiceId }));
      }
      setTimeSeconds(start ?? 0);
      return;
    }
    if (time != null) {
      setTimeSeconds(time);
      setPlaying(false);
      setFollowTimeline(true);
      if (incomingBridge) setBridge(incomingBridge);
      return;
    }
    setTimeSeconds(0);
    setPlaying(true);
    setFollowTimeline(false);
  }, [activeStoryKey, project]);

  const bridging = bridge != null;
  const stageProject = useMemo(() => {
    if (!bridge || !project) return project;
    return bridgeProject(project, storyDemo(bridge.to).project) ?? project;
  }, [bridge, project]);
  // This player starts by itself, so its clock waits until the stage has the outlines of its maps.
  const running = useMapOutlines(stageProject).status === 'ready' && playing;

  useEffect(() => {
    if (!running || !project || bridging) return;
    let handle = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const delta = (now - last) / 1000;
      last = now;
      setTimeSeconds((current) => Math.min(duration, current + delta));
      handle = requestAnimationFrame(tick);
    };
    handle = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(handle);
  }, [running, duration, project, bridging]);

  useEffect(() => {
    if (suppressEnd.current) {
      suppressEnd.current = false;
      return;
    }
    if (!playing || bridging || !project || !storyId || duration <= 0 || timeSeconds < duration) return;
    const next = nextStory(scope, storyId);
    if (!next) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- end-of-story detection depends on the suppressEnd ref, which is only safe to read in an effect
      setPlaying(false);
      return;
    }
    if (bridgeProject(project, storyDemo(next).project)) setBridge({ to: next, progress: 0 });
    else onStoryChangeRef.current?.(next);
  }, [playing, bridging, project, duration, timeSeconds, scope, storyId]);

  useEffect(() => {
    if (!running || !bridge) return;
    let handle = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const current = bridgeRef.current;
      if (!current) return;
      const delta = (now - last) / 1000;
      last = now;
      const progress = current.progress + delta / BRIDGE_SECONDS;
      if (progress >= 1) {
        onStoryChangeRef.current?.(current.to);
        return;
      }
      setBridge({ to: current.to, progress });
      handle = requestAnimationFrame(tick);
    };
    handle = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(handle);
  }, [running, bridge?.to]);

  const heldId = project ? heldSnapshotId(project, timeSeconds) : null;
  const menu: StoryMenu | undefined = project && heldId ? menuForSnapshot(project.story, heldId) : undefined;
  const menuLive = !playing && !!menu && !bridge;
  const choiceId = project && menu ? (choiceByStory[project.story.id] ?? menu.defaultChoiceId) : undefined;
  const swap = project && menu ? menuSwapMotion(project.story, menu) : undefined;
  const rearrange = menu?.presentation === 'rearrange';
  const snapshotFor = (id: string | undefined) => {
    if (!menu || !id) return undefined;
    return menu.choices.find((choice) => choice.id === id)?.snapshotId ?? menu.snapshotId;
  };
  const arrangement = project ? arrangementByStory[project.story.id] : undefined;
  const fromSnap = blend?.fromSnapshotId ?? arrangement ?? snapshotFor(choiceId);
  const toSnap = blend?.toSnapshotId ?? fromSnap;
  const moveDuration = project && fromSnap && toSnap ? directedMove(project.story, fromSnap, toSnap).durationSeconds : 0;
  const blendToken = blend ? `${blend.from}->${blend.to}` : '';
  const swapDuration = rearrange && blend ? moveDuration : (swap?.durationSeconds ?? 0);
  const pose =
    menuLive && rearrange && !followTimeline && fromSnap && toSnap
      ? { fromSnapshotId: fromSnap, toSnapshotId: toSnap, progress: blend?.progress ?? 1, motion: menu.motion }
      : undefined;

  // Drop any in-flight blend once no menu is held (adjusting state during render).
  if (!menu && blend) setBlend(null);

  useEffect(() => {
    if (!blendToken || swapDuration <= 0) return;
    let handle = 0;
    const started = performance.now();
    const tick = (now: number) => {
      const progress = Math.min(1, (now - started) / 1000 / swapDuration);
      setBlend((current) => {
        if (!current) return current;
        if (progress >= 1) return null;
        return { ...current, progress };
      });
      if (progress < 1) handle = requestAnimationFrame(tick);
    };
    handle = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(handle);
  }, [blendToken, swapDuration]);

  const beats: StoryBeatRow[] = useMemo(() => {
    if (!project) return [];
    return project.story.sceneIds.flatMap((sceneId) => {
      const scene = project.story.scenes[sceneId];
      if (!scene) return [];
      return scene.beats.map((beat) => {
        const snapshot = project.story.snapshots.find((item) => item.id === beat.snapshotId);
        return {
          beatId: beat.id,
          snapshotId: beat.snapshotId,
          title: snapshot?.title ?? beat.snapshotId,
        };
      });
    });
  }, [project]);

  const frame = project ? frameAt(project, timeSeconds) : null;
  const speech = project ? speechAt(project, timeSeconds) : null;
  const currentSnapshot = frame?.snapshot ?? null;
  const subframes: Snapshot[] = project && currentSnapshot ? subframesOf(project.story, currentSnapshot.id) : [];
  const staticMenu =
    project && currentSnapshot ? menuForSnapshot(project.story, currentSnapshot.id) : undefined;

  const selectSnapshot = useCallback(
    (snapshotId: string) => {
      if (!project) return;
      const start = holdStart(project, snapshotId);
      if (start === null) return;
      const armed = menuForSnapshot(project.story, snapshotId);
      setPlaying(false);
      setBlend(null);
      setBridge(null);
      setArrangementByStory((current) => {
        const next = { ...current };
        delete next[project.story.id];
        return next;
      });
      setFollowTimeline(!armed);
      if (armed) {
        const match = armed.choices.find((choice) => choice.snapshotId === snapshotId);
        setChoiceByStory((current) => ({ ...current, [project.story.id]: match?.id ?? armed.defaultChoiceId }));
      }
      setTimeSeconds(start);
    },
    [project],
  );

  const seek = useCallback((nextTime: number) => {
    setPlaying(false);
    setBlend(null);
    setBridge(null);
    setArrangementByStory({});
    setFollowTimeline(true);
    setTimeSeconds(nextTime);
  }, []);

  const togglePlay = useCallback(() => {
    if (!playing && duration > 0 && timeSeconds >= duration) {
      const next = storyId ? nextStory(scope, storyId) : null;
      if (!next) setTimeSeconds(0);
    }
    setPlaying((value) => !value);
  }, [duration, playing, scope, storyId, timeSeconds]);

  const restart = useCallback(() => {
    if (!project || !storyId) return;
    const first = scopeStoryIds(scope, storyId)[0];
    setBridge(null);
    if (first && first !== storyId) {
      onStoryChangeRef.current?.(first);
      return;
    }
    setChoiceByStory((current) => {
      const next = { ...current };
      delete next[project.story.id];
      return next;
    });
    setArrangementByStory((current) => {
      const next = { ...current };
      delete next[project.story.id];
      return next;
    });
    setBlend(null);
    setFollowTimeline(false);
    setTimeSeconds(0);
    setPlaying(true);
  }, [project, scope, storyId]);

  const seekSequence = useCallback(
    (target: PlayScope, time: number) => {
      if (!storyId) return;
      const sequence = buildSequence(scopeStoryIds(target, storyId));
      const hit = locateSequence(sequence, time);
      if (!hit) return;
      setPlaying(false);
      setBlend(null);
      setFollowTimeline(true);
      if (hit.kind === 'bridge') {
        const atEnd = projectDuration(storyDemo(hit.from).project);
        if (hit.from !== storyId) {
          queuedSnapshot.current = null;
          queuedTime.current = atEnd;
          queuedBridge.current = { to: hit.to, progress: hit.progress };
          onStoryChangeRef.current?.(hit.from);
          return;
        }
        setTimeSeconds(atEnd);
        setBridge({ to: hit.to, progress: hit.progress });
        return;
      }
      if (hit.storyId !== storyId) {
        queuedSnapshot.current = null;
        queuedTime.current = hit.local;
        queuedBridge.current = null;
        onStoryChangeRef.current?.(hit.storyId);
        return;
      }
      setBridge(null);
      setArrangementByStory({});
      setTimeSeconds(hit.local);
    },
    [storyId],
  );

  const selectChoice = useCallback(
    (elementId: string) => {
      if (!project || !menu || !menuLive) return;
      const next = menu.choices.find((choice) => choice.id === elementId) ?? choiceForTrigger(menu, elementId);
      if (!next) return;
      const currentId = choiceByStory[project.story.id] ?? menu.defaultChoiceId;
      if (next.id === currentId && (!blend || blend.progress >= 1)) return;
      const fromSnapshotId =
        (blend && blend.progress < 1 ? blend.toSnapshotId : undefined) ??
        arrangementByStory[project.story.id] ??
        menu.choices.find((choice) => choice.id === currentId)?.snapshotId ??
        menu.snapshotId;
      const toSnapshotId = choiceSnapshot(next, fromSnapshotId) ?? next.snapshotId ?? menu.snapshotId;
      setFollowTimeline(false);
      setChoiceByStory((current) => ({ ...current, [project.story.id]: next.id }));
      setArrangementByStory((current) => ({ ...current, [project.story.id]: toSnapshotId }));
      setBlend({ from: currentId, to: next.id, progress: 0, fromSnapshotId, toSnapshotId });
    },
    [arrangementByStory, project, menu, menuLive, choiceByStory, blend],
  );

  const fromId = stageProject?.story.snapshots[0]?.id;
  const toId = stageProject?.story.snapshots[1]?.id;
  const stagePose =
    bridge && stageProject && stageProject !== project && fromId && toId
      ? { fromSnapshotId: fromId, toSnapshotId: toId, progress: bridge.progress, motion: 'direct' as const }
      : pose;

  return {
    storyId,
    project,
    stageProject,
    stagePose,
    timeSeconds,
    duration,
    playing,
    scope,
    setScope,
    bridge,
    beats,
    frame,
    speech,
    currentSnapshot,
    subframes,
    staticMenu,
    menuLive,
    menu: menuLive ? menu : undefined,
    choiceId: menuLive ? choiceId : undefined,
    blend: menuLive && !rearrange ? blend : null,
    pose,
    swap,
    queueSnapshot,
    selectSnapshot,
    seek,
    seekSequence,
    togglePlay,
    restart,
    selectChoice,
  };
}
