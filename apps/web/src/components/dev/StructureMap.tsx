'use client';

import { useTranslations } from 'next-intl';
import type { Project } from '@visual-flow/story-core';
import { structureCounts } from './story-structure';

export type StructureTab = 'storyline' | 'elements' | 'snapshots' | 'transitions' | 'speech' | 'json';

interface StructureMapProps {
  project: Project;
  onOpen: (tab: StructureTab) => void;
}

interface NodeProps {
  title: string;
  count?: string;
  note: string;
  tab?: StructureTab;
  onOpen: (tab: StructureTab) => void;
  className?: string;
}

function MapNode({ title, count, note, tab, onOpen, className = '' }: NodeProps) {
  const body = (
    <>
      <span className="flex items-baseline justify-between gap-2">
        <span className="font-semibold">{title}</span>
        {count ? <span className="font-mono text-xs text-muted-foreground">{count}</span> : null}
      </span>
      <span className="mt-1 block text-xs text-muted-foreground">{note}</span>
    </>
  );
  const base = `block rounded-lg border bg-card p-3 text-left text-sm ${className}`;
  if (!tab) return <div className={base}>{body}</div>;
  return (
    <button type="button" onClick={() => onOpen(tab)} className={`${base} transition-colors hover:border-primary`}>
      {body}
    </button>
  );
}

/** The document's shape at a glance: Project → Story → Scenes → Beats → Snapshots, with counts. */
export function StructureMap({ project, onOpen }: StructureMapProps) {
  const t = useTranslations('dataStructures.map');
  const counts = structureCounts(project);
  const palette = Object.entries(project.theme?.palette ?? {});

  return (
    <div className="space-y-3">
      <MapNode
        title={t('project')}
        count={t('projectCount', { schema: project.schemaVersion, width: project.frame.designWidth, height: project.frame.designHeight })}
        note={t('projectNote')}
        tab="json"
        onOpen={onOpen}
      />
      <div className="ml-6 space-y-3 border-l pl-4">
        <MapNode title={t('story')} count={project.story.id} note={t('storyNote')} onOpen={onOpen} />
        <div className="ml-6 grid gap-3 border-l pl-4 lg:grid-cols-[1fr_auto_1fr_auto_1fr]">
          <MapNode title={t('scenes')} count={String(counts.scenes)} note={t('scenesNote')} tab="storyline" onOpen={onOpen} />
          <span className="hidden self-center text-muted-foreground lg:block">→</span>
          <MapNode title={t('beats')} count={String(counts.beats)} note={t('beatsNote')} tab="storyline" onOpen={onOpen} />
          <span className="hidden self-center text-muted-foreground lg:block">→</span>
          <MapNode
            title={t('snapshots')}
            count={t('snapshotsCount', { total: counts.snapshots, key: counts.keySnapshots, interim: counts.interimSnapshots })}
            note={t('snapshotsNote')}
            tab="snapshots"
            onOpen={onOpen}
          />
        </div>
        <div className="ml-6 grid gap-3 border-l pl-4 sm:grid-cols-2">
          <MapNode title={t('elements')} count={String(counts.elements)} note={t('elementsNote')} tab="elements" onOpen={onOpen} />
          <MapNode title={t('transitions')} count={String(counts.transitions)} note={t('transitionsNote')} tab="transitions" onOpen={onOpen} />
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          <MapNode
            title={t('speech')}
            count={t('speechCount', { segments: counts.segments, seconds: counts.durationSeconds.toFixed(1) })}
            note={t('speechNote')}
            tab="speech"
            onOpen={onOpen}
          />
          <div className="rounded-lg border bg-card p-3 text-sm">
            <span className="flex items-baseline justify-between gap-2">
              <span className="font-semibold">{t('theme')}</span>
              <span className="font-mono text-xs text-muted-foreground">{t('themeCount', { roles: counts.toneRoles })}</span>
            </span>
            <span className="mt-2 flex flex-wrap gap-1.5">
              {palette.map(([role, color]) => (
                <span key={role} className="flex items-center gap-1 text-xs text-muted-foreground" title={color}>
                  <span className="h-3 w-3 rounded-sm border" style={{ background: color }} />
                  {role}
                </span>
              ))}
            </span>
          </div>
          <MapNode title={t('assets')} count={t('assetsCount', { icons: counts.customIcons })} note={t('assetsNote')} onOpen={onOpen} />
        </div>
      </div>
    </div>
  );
}
