'use client';

import { memo, useState } from 'react';
import { outputLayers, stagingOf, viewOf, type Project } from '@visual-flow/story-core';
import { areaTypesLine, frameAreaRows, type FrameAreaRow } from '@/lib/frame-area-rows';
import { frameLayout, type FrameLayout } from '@/lib/frame-layout';
import { frameMotion, type FrameMotion } from '@/lib/frame-motion';
import { shownElements, type FrameOrigin } from '@/lib/frame-origins';
import { layoutWords } from '@/lib/layout-words';
import { JsonTree } from './JsonTree';

/**
 * What the inspector says about how a key frame was made: its origin, layout, areas, kinds, motion and source. Kept
 * while the project, the frame and the origin stay the same, so a text fit check or a timing line does not redraw it
 * (TM P7.fix).
 */
export const FrameDetails = memo(function FrameDetails({ project, snapshotId, origin }: { project: Project; snapshotId: string; origin: FrameOrigin | undefined }) {
  const snapshot = project.story.snapshots.find((each) => each.id === snapshotId);
  if (!snapshot) return null;
  const elements = shownElements(project, snapshotId);
  const custom = elements.filter((element) => element.maker === 'custom');
  const kinds = countKinds(elements.filter((element) => element.maker === 'built-in').map((element) => element.kind));
  const { camera } = viewOf(project, snapshot);
  const known = origin ?? { mode: 'unknown' as const };
  return (
    <>
      <p className="text-slate-700">{originText(known)}</p>
      {outputLayers(project).includes('speaker') ? (
        <p data-testid="speaker-layout" className="text-slate-700">
          <span className="font-medium">Layout:</span> {layoutWords(stagingOf(snapshot))}
        </p>
      ) : null}
      <LayoutPart layout={frameLayout(known, camera)} />
      <AreasPart rows={frameAreaRows(snapshot, camera)} outside={outsideAreas(snapshot, elements)} />
      <p className="text-slate-700">
        <span className="font-medium">Engine kinds:</span> {kinds.length > 0 ? kinds.join(', ') : 'none'}
      </p>
      <p className="text-slate-700">
        <span className="font-medium">Made by the model:</span>{' '}
        {custom.length > 0 ? custom.map((element) => `${element.id} (${element.note ?? element.kind})`).join(', ') : 'nothing'}
      </p>
      <MotionPart motion={frameMotion(project, snapshotId, known)} />
      {known.mode === 'unknown' ? null : (
        <section>
          <h3 className="text-xs font-semibold tracking-wide text-slate-500 uppercase">As written</h3>
          <JsonTree value={known.source} />
        </section>
      )}
      <CompiledPart project={project} snapshot={snapshot} ids={elements.map((element) => element.id)} />
    </>
  );
});

/** The boxes the engine plays for the frame, built and drawn only while the section is open. */
function CompiledPart({ project, snapshot, ids }: { project: Project; snapshot: Project['story']['snapshots'][number]; ids: readonly string[] }) {
  const [isOpen, setOpen] = useState(false);
  return (
    <details open={isOpen} onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary className="cursor-pointer text-xs font-semibold tracking-wide text-slate-500 uppercase">As compiled (boxes the engine plays)</summary>
      {isOpen ? <JsonTree value={{ snapshot, elements: project.story.elements.filter((element) => ids.includes(element.id)) }} openDepth={1} /> : null}
    </details>
  );
}

/** How the frame was placed: its main layout, then the layouts inside its panels. */
function LayoutPart({ layout }: { layout: FrameLayout | null }) {
  if (layout === null) return null;
  return (
    <section data-testid="frame-layout" className="text-slate-700">
      <p>
        <span className="font-medium">Frame layout:</span> {layout.placedBy}
      </p>
      <ul className="ml-4 list-disc">
        {layout.main.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
      {layout.panels.length > 0 ? (
        <>
          <p className="font-medium">Panels (layouts inside):</p>
          <ul className="ml-4 list-disc">
            {layout.panels.map((line) => (
              <li key={line} className="whitespace-pre">
                {line}
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </section>
  );
}

/** Spec v3: the frame's top-level areas, by type, with what each holds. Nothing for a frame without areas. */
function AreasPart({ rows, outside }: { rows: readonly FrameAreaRow[]; outside: readonly string[] }) {
  if (rows.length === 0) return null;
  return (
    <section data-testid="frame-areas" className="text-slate-700">
      <p>
        <span className="font-medium">Frame areas:</span> {areaTypesLine(rows)}
      </p>
      <ul className="ml-4 list-disc">
        {rows.map((row) => (
          <li key={row.name}>
            {row.name === row.role ? row.name : `${row.name} (${row.role})`}: {row.share}% of the view, {row.items === 1 ? '1 item' : `${row.items} items`}
            {row.inner.length > 0 ? `; inside: ${row.inner.join(', ')}` : ''}
          </li>
        ))}
        {outside.length > 0 ? <li>outside the areas, own boxes: {outside.join(', ')}</li> : null}
      </ul>
    </section>
  );
}

/** The shown elements no area of the frame holds: placed by their own boxes. Parts the engine draws for areas are left out. */
function outsideAreas(snapshot: Project['story']['snapshots'][number], shown: ReadonlyArray<{ id: string }>): string[] {
  const held = new Set((snapshot.areas ?? []).flatMap((area) => area.ids ?? []));
  return shown.map((element) => element.id).filter((id) => !held.has(id) && !id.includes('--'));
}

/** What moves on the way into the frame. */
function MotionPart({ motion }: { motion: FrameMotion | null }) {
  if (motion === null) return null;
  const parts = motionLines(motion);
  return (
    <section data-testid="frame-motion" className="text-slate-700">
      <p>
        <span className="font-medium">Motion into this frame:</span> {motion.fromId === null ? 'the first frame' : `from ${motion.fromId}`}
      </p>
      <ul className="ml-4 list-disc">
        {parts.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
    </section>
  );
}

function motionLines(motion: FrameMotion): string[] {
  const named = (label: string, ids: readonly string[]) => (ids.length > 0 ? [`${label} (${ids.length}): ${ids.join(', ')}`] : []);
  const move = motion.move;
  return [
    ...(move ? [`move: ${move.seconds} s, ease ${move.ease}, path ${move.path}${move.via > 0 ? `, through ${move.via} interim` : ''}${move.staggered > 0 ? `, ${move.staggered} elements staggered` : ''}`] : []),
    ...(motion.build ? [`reveal: ${motion.build.steps} steps, each enters by ${motion.build.enter}`] : []),
    `camera: ${motion.camera}`,
    ...named('enter', motion.enters),
    ...named('leave', motion.exits),
    ...named('move', motion.moves),
    ...named('grow or shrink', motion.resizes),
    ...named('number changes', motion.counts),
    ...named('drawn', motion.draws),
    ...named('typed', motion.typed),
    ...named('count up or down', motion.counting),
  ];
}

function originText(origin: FrameOrigin): string {
  if (origin.mode === 'layouts') {
    return `Scene ${origin.scene} "${origin.sceneTitle}": a built-in layout, "${origin.layout}". The model (or the spec) wrote the items; code chose every position, size and move.`;
  }
  if (origin.mode === 'free' && origin.areas !== undefined) {
    return `Scene ${origin.scene} "${origin.sceneTitle}": frame areas (${origin.areas}). The model wrote the areas and what each holds; code placed the items in them. Items outside the areas have the model's own boxes.`;
  }
  if (origin.mode === 'free') return `Scene ${origin.scene} "${origin.sceneTitle}": free. The model wrote every element, box and move itself.`;
  return 'No record of how this frame was made: a hand-made or scripted story.';
}

/** "card ×3, text ×2", most first. */
function countKinds(kinds: readonly string[]): string[] {
  const counts = new Map<string, number>();
  for (const kind of kinds) counts.set(kind, (counts.get(kind) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1]).map(([kind, count]) => (count > 1 ? `${kind} ×${count}` : kind));
}
