'use client';

import { useTranslations } from 'next-intl';
import { storylineOutline, type Project } from '@visual-flow/story-core';
import { Badge } from '@/components/ui/badge';

/** Scenes in order, each beat with its snapshot, kind, hold time and sentence. */
export function StorylineTree({ project }: { project: Project }) {
  const t = useTranslations('dataStructures.storyline');
  const outline = storylineOutline(project);
  const textBySegment = new Map(project.speech.segments.map((segment) => [segment.id, segment.text]));
  const segmentByBeat = new Map(
    project.story.sceneIds.flatMap((sceneId) =>
      (project.story.scenes[sceneId]?.beats ?? []).map((beat) => [beat.id, beat.speechSegmentId] as const),
    ),
  );

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">{t('intro')}</p>
      {outline.scenes.map((scene, sceneIndex) => (
        <section key={scene.sceneId} className="rounded-lg border">
          <header className="flex flex-wrap items-baseline justify-between gap-2 border-b bg-muted/40 px-4 py-2">
            <h3 className="font-semibold">
              {t('scene', { number: sceneIndex + 1, title: scene.title })}
            </h3>
            <span className="font-mono text-xs text-muted-foreground">
              {scene.sceneId} · {scene.startSeconds.toFixed(1)}–{scene.endSeconds.toFixed(1)} s
            </span>
          </header>
          <ol className="divide-y">
            {scene.beats.map((beat) => (
              <li key={beat.beatId} className="grid gap-1 px-4 py-2 text-sm md:grid-cols-[14rem_1fr_7rem]">
                <span className="flex flex-wrap items-center gap-1.5">
                  <Badge variant={beat.kind === 'key' ? 'default' : 'outline'}>{t(beat.kind)}</Badge>
                  {beat.joined ? <Badge variant="secondary">{t('join')}</Badge> : null}
                  {beat.isStop ? null : beat.joined ? null : <span className="text-xs text-muted-foreground">{t('noStop')}</span>}
                </span>
                <span>
                  <span className="font-medium">{beat.title}</span>
                  <span className="ml-2 font-mono text-xs text-muted-foreground">
                    {beat.beatId} → {beat.snapshotId}
                  </span>
                  <span className="block text-muted-foreground">“{textBySegment.get(segmentByBeat.get(beat.beatId) ?? '') ?? ''}”</span>
                </span>
                <span className="font-mono text-xs text-muted-foreground md:text-right">
                  {beat.startSeconds.toFixed(1)} s · {beat.durationSeconds.toFixed(1)} s
                </span>
              </li>
            ))}
          </ol>
        </section>
      ))}
    </div>
  );
}
