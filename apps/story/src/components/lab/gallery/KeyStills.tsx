'use client';

import { useMemo } from 'react';
import { keySnapshotGroups, stopTime, storylineOutline, type Project } from '@visual-flow/story-core';
import { Stage } from '../../Stage';

/** The key snapshots of a story as stills, wrapping to the next line (about five per row at 1600 px). */
export function KeyStills({ project }: { project: Project }) {
  const stills = useMemo(
    () =>
      storylineOutline(project).scenes.flatMap((scene, sceneIndex) =>
        keySnapshotGroups(scene).map((group, frameIndex) => ({ id: group.key.beatId, label: `${sceneIndex + 1}.${frameIndex + 1} ${group.key.title}`, time: stopTime(group.key) })),
      ),
    [project],
  );
  return (
    <ol className="grid gap-3" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))' }}>
      {stills.map((still) => (
        <li key={still.id} data-testid="gallery-still" className="flex min-w-0 flex-col gap-1">
          <p className="text-xs font-semibold text-slate-700">{still.label}</p>
          <div className="storyboard-still overflow-hidden rounded-md [&_.stage-frame]:!w-full">
            <Stage project={project} timeSeconds={still.time} wholeText />
          </div>
        </li>
      ))}
    </ol>
  );
}
