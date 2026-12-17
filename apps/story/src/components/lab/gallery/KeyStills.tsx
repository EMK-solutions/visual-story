'use client';

import { useMemo, useState } from 'react';
import { keySnapshotGroups, stopTime, storylineOutline, type Project } from '@visual-flow/story-core';
import { Stage } from '../../Stage';
import { StillLightbox, type Still } from './StillLightbox';

/** The key snapshots of a story as stills, wrapping to the next line (about five per row at 1600 px). A click shows one large. */
export function KeyStills({ project }: { project: Project }) {
  const stills = useMemo<Still[]>(
    () =>
      storylineOutline(project).scenes.flatMap((scene, sceneIndex) =>
        keySnapshotGroups(scene).map((group, frameIndex) => ({ id: group.key.beatId, label: `${sceneIndex + 1}.${frameIndex + 1} ${group.key.title}`, time: stopTime(group.key) })),
      ),
    [project],
  );
  const [open, setOpen] = useState<number | null>(null);
  return (
    <>
      <ol className="grid gap-3" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))' }}>
        {stills.map((still, index) => (
          <li key={still.id} data-testid="gallery-still" className="flex min-w-0 flex-col gap-1">
            <p className="text-xs font-semibold text-slate-700">{still.label}</p>
            <button
              type="button"
              aria-label={`Show ${still.label} large`}
              title="Show large"
              className="storyboard-still cursor-zoom-in overflow-hidden rounded-md text-left ring-slate-400 hover:ring-2 [&_.stage-frame]:!w-full"
              onClick={() => setOpen(index)}
            >
              <Stage project={project} timeSeconds={still.time} wholeText />
            </button>
          </li>
        ))}
      </ol>
      {open === null ? null : <StillLightbox project={project} stills={stills} index={open} onChange={setOpen} />}
    </>
  );
}
