'use client';

import { useState } from 'react';
import { STORY_DEMOS, STORY_GROUPS, storyDemo, storyGroup, type StoryDemoId, type StoryGroup } from './story-demos';
import { storyListConfig } from './story-list-config';

interface StoryBeatListProps {
  activeStoryId: StoryDemoId | null;
  activeSnapshotId: string | null;
  onOpenStory: (id: StoryDemoId, snapshotId?: string) => void;
  onSelectBeat: (snapshotId: string) => void;
}

/** Playback beats for each story, gathered under story groups. Sections stay open independently unless `storyListConfig.accordion` is set. */
export function StoryBeatList({ activeStoryId, activeSnapshotId, onOpenStory, onSelectBeat }: StoryBeatListProps) {
  const [expanded, setExpanded] = useState<StoryDemoId[]>(() => (activeStoryId ? [activeStoryId] : []));
  const [openGroups, setOpenGroups] = useState<string[]>(() => {
    const group = activeStoryId ? storyGroup(activeStoryId) : undefined;
    return group ? [group.id] : [];
  });

  // Open the active story's section when it changes (adjusting state during render).
  const [prevActiveStoryId, setPrevActiveStoryId] = useState(activeStoryId);
  if (prevActiveStoryId !== activeStoryId) {
    setPrevActiveStoryId(activeStoryId);
    if (activeStoryId && !storyListConfig.accordion) {
      setExpanded((current) => (current.includes(activeStoryId) ? current : [...current, activeStoryId]));
      const group = storyGroup(activeStoryId);
      if (group) setOpenGroups((current) => (current.includes(group.id) ? current : [...current, group.id]));
    }
  }

  function onHeader(id: StoryDemoId) {
    if (storyListConfig.accordion) {
      onOpenStory(id);
      return;
    }
    const isOpen = expanded.includes(id);
    if (isOpen && id === activeStoryId) {
      setExpanded((current) => current.filter((item) => item !== id));
      return;
    }
    if (!isOpen) setExpanded((current) => [...current, id]);
    onOpenStory(id);
  }

  function onGroup(id: string) {
    setOpenGroups((current) => (current.includes(id) ? current.filter((item) => item !== id) : [...current, id]));
  }

  const ungrouped = STORY_DEMOS.filter((demo) => !storyGroup(demo.id));

  return (
    <div className="space-y-2">
      <p className="px-2 pt-1 text-[0.625rem] font-semibold uppercase tracking-wider text-muted-foreground">Stories</p>
      {STORY_GROUPS.map((group) => (
        <GroupBlock
          key={group.id}
          group={group}
          open={storyListConfig.accordion || openGroups.includes(group.id)}
          activeStoryId={activeStoryId}
          activeSnapshotId={activeSnapshotId}
          expanded={expanded}
          onGroup={onGroup}
          onHeader={onHeader}
          onOpenStory={onOpenStory}
          onSelectBeat={onSelectBeat}
        />
      ))}
      {ungrouped.map((demo) => (
        <StoryBlock
          key={demo.id}
          id={demo.id}
          label={demo.label}
          active={demo.id === activeStoryId}
          open={storyListConfig.accordion ? demo.id === activeStoryId : expanded.includes(demo.id)}
          activeSnapshotId={activeSnapshotId}
          onHeader={onHeader}
          onOpenStory={onOpenStory}
          onSelectBeat={onSelectBeat}
        />
      ))}
    </div>
  );
}

function GroupBlock({
  group,
  open,
  activeStoryId,
  activeSnapshotId,
  expanded,
  onGroup,
  onHeader,
  onOpenStory,
  onSelectBeat,
}: {
  group: StoryGroup;
  open: boolean;
  activeStoryId: StoryDemoId | null;
  activeSnapshotId: string | null;
  expanded: StoryDemoId[];
  onGroup: (id: string) => void;
  onHeader: (id: StoryDemoId) => void;
  onOpenStory: (id: StoryDemoId, snapshotId?: string) => void;
  onSelectBeat: (snapshotId: string) => void;
}) {
  const containsActive = !!activeStoryId && group.storyIds.includes(activeStoryId);
  return (
    <div className="space-y-0.5">
      <button
        type="button"
        data-testid="story-group"
        aria-expanded={open}
        onClick={() => onGroup(group.id)}
        className={`flex w-full items-center gap-1.5 rounded-md px-2 py-1 text-left text-[0.6875rem] font-semibold uppercase tracking-wide ${
          containsActive ? 'text-foreground' : 'text-muted-foreground'
        }`}
      >
        <span className="shrink-0 text-[0.625rem] transition-transform duration-200" style={{ transform: open ? undefined : 'rotate(-90deg)' }}>
          ▼
        </span>
        <span className="truncate">{group.label}</span>
      </button>
      {open
        ? group.storyIds.map((id) => {
            const demo = storyDemo(id);
            return (
              <StoryBlock
                key={id}
                nested
                id={id}
                label={demo.label}
                active={id === activeStoryId}
                open={storyListConfig.accordion ? id === activeStoryId : expanded.includes(id)}
                activeSnapshotId={activeSnapshotId}
                onHeader={onHeader}
                onOpenStory={onOpenStory}
                onSelectBeat={onSelectBeat}
              />
            );
          })
        : null}
    </div>
  );
}

function StoryBlock({
  id,
  label,
  active,
  open,
  nested = false,
  activeSnapshotId,
  onHeader,
  onOpenStory,
  onSelectBeat,
}: {
  id: StoryDemoId;
  label: string;
  active: boolean;
  open: boolean;
  nested?: boolean;
  activeSnapshotId: string | null;
  onHeader: (id: StoryDemoId) => void;
  onOpenStory: (id: StoryDemoId, snapshotId?: string) => void;
  onSelectBeat: (snapshotId: string) => void;
}) {
  const beats = open ? beatsOf(id) : [];
  return (
    <div className={nested ? 'space-y-0.5 pl-3' : 'space-y-0.5'}>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => onHeader(id)}
        className={`flex w-full items-center gap-1.5 rounded-md px-2 py-1.5 text-left text-xs font-medium transition-colors ${
          active ? 'bg-primary text-primary-foreground' : 'bg-muted/50 text-foreground hover:bg-muted'
        }`}
      >
        <span className="shrink-0 text-[0.625rem] transition-transform duration-200" style={{ transform: open ? undefined : 'rotate(-90deg)' }}>
          ▼
        </span>
        <span className="truncate">{label}</span>
      </button>
      {open
        ? beats.map((beat) => {
            const selected = active && beat.snapshotId === activeSnapshotId;
            const interim = beat.kind === 'interim';
            return (
              <button
                key={beat.beatId}
                type="button"
                data-testid="story-beat"
                data-kind={beat.kind ?? 'key'}
                data-active={selected}
                onClick={() => {
                  if (active) onSelectBeat(beat.snapshotId);
                  else onOpenStory(id, beat.snapshotId);
                }}
                className={`flex w-full items-center gap-2 rounded-md py-1 pr-2 text-left text-xs ${
                  interim ? 'pl-6 italic' : 'pl-3'
                } ${selected ? 'bg-primary/10 text-primary' : 'text-muted-foreground hover:bg-muted hover:text-foreground'}`}
              >
                <span className="w-4 shrink-0 tabular-nums">{interim ? '·' : beat.number}</span>
                <span className="truncate">{beat.title}</span>
              </button>
            );
          })
        : null}
    </div>
  );
}

function beatsOf(id: StoryDemoId) {
  const project = storyDemo(id).project;
  return project.story.sceneIds.flatMap((sceneId) => {
    const scene = project.story.scenes[sceneId];
    if (!scene) return [];
    let key = 0;
    return scene.beats.map((beat) => {
      const snapshot = project.story.snapshots.find((item) => item.id === beat.snapshotId);
      const kind = beat.kind ?? 'key';
      if (kind === 'key') key += 1;
      return {
        beatId: beat.id,
        snapshotId: beat.snapshotId,
        title: snapshot?.title ?? beat.snapshotId,
        kind,
        number: key,
      };
    });
  });
}
