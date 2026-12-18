'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { StillLightbox } from '../lab/gallery/StillLightbox';
import { FRAME_FAMILIES, markKey } from '@/lib/key-frame-types';
import type { FrameFamily, FrameMark, FrameMarksFile, FrameVerdict, KeyFrame, KeyFrameList } from '@/lib/key-frame-types';
import { FrameCard } from './FrameCard';
import { FrameFilters } from './FrameFilters';
import { MarkBar } from './MarkBar';
import { fetchFrameMarks, fetchKeyFrames, postFrameMark } from './key-frames-api';
import { facetCounts, filterFrames, groupFrames, markStateOf, stepSelection, type FrameFilterSet } from './key-frames-view';
import { useSourceProject } from './use-source-project';

const UNMARKED_STATES = ['unmarked', 'changed'];
const VERDICT_KEYS: Record<string, FrameVerdict> = { '1': 'best', '2': 'good', '3': 'fix', '4': 'bad' };
const FALLBACK_COLUMNS = 4;
const HELP = 'Click a frame, then 1 Best · 2 Good · 3 Fix · 4 Bad · 0 clear · N note · Enter large · arrows move';

const isTyping = (target: EventTarget | null): boolean => target instanceof HTMLElement && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName);

const errorText = (caught: unknown): string => (caught instanceof Error ? caught.message : String(caught));

/** The large view of one frame: loads its story, then reuses the gallery's lightbox. */
function LargeFrame({ frame, label, onClose }: { frame: KeyFrame; label: string; onClose: () => void }) {
  const loaded = useSourceProject(frame.sourceKey);
  const stills = useMemo(() => [{ id: frame.id, label, time: frame.timeSeconds }], [frame, label]);
  if (!('project' in loaded)) return null;
  return <StillLightbox project={loaded.project} stills={stills} index={0} onChange={onClose} />;
}

function withMark(marks: FrameMarksFile, key: string, next: FrameMark | null): FrameMarksFile {
  const rest = marks.marks.filter((mark) => markKey(mark.sourceKey, mark.snapshotId) !== key);
  return { marks: next ? [...rest, next] : rest };
}

/** Every key frame of the stories we keep: grouped, filtered, marked with the keyboard. */
export function KeyFramesPage() {
  const [list, setList] = useState<KeyFrameList | null>(null);
  const [marks, setMarks] = useState<FrameMarksFile>({ marks: [] });
  const [loadError, setLoadError] = useState<string | null>(null);
  const [markError, setMarkError] = useState<string | null>(null);
  const [groupBy, setGroupBy] = useState<FrameFamily>('arrangement');
  const [filters, setFilters] = useState<FrameFilterSet>({});
  const [unmarkedOnly, setUnmarkedOnly] = useState(false);
  const [bestOnly, setBestOnly] = useState(true);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [largeId, setLargeId] = useState<string | null>(null);
  const [noteSignal, setNoteSignal] = useState(0);
  const gridRoot = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    Promise.all([fetchKeyFrames(), fetchFrameMarks()]).then(
      ([frames, loadedMarks]) => {
        setList(frames);
        setMarks(loadedMarks);
      },
      (caught: unknown) => setLoadError(errorText(caught)),
    );
  }, []);

  const sources = useMemo(() => new Map((list?.sources ?? []).map((source) => [source.key, source])), [list]);
  const marksByKey = useMemo(() => new Map(marks.marks.map((mark) => [markKey(mark.sourceKey, mark.snapshotId), mark])), [marks]);
  const activeFilters = useMemo<FrameFilterSet>(() => (unmarkedOnly ? { ...filters, mark: UNMARKED_STATES } : filters), [filters, unmarkedOnly]);
  const hasBest = useMemo(() => (list?.sources ?? []).some((source) => source.best), [list]);
  const allFrames = useMemo(() => {
    const frames = list?.frames ?? [];
    return bestOnly ? frames.filter((frame) => sources.get(frame.sourceKey)?.best === true) : frames;
  }, [list, bestOnly, sources]);
  const visible = useMemo(() => filterFrames(allFrames, activeFilters, sources, marksByKey), [allFrames, activeFilters, sources, marksByKey]);
  const sections = useMemo(() => groupFrames(visible, groupBy, sources, marksByKey), [visible, groupBy, sources, marksByKey]);
  const orderedIds = useMemo(() => sections.flatMap((section) => section.frames.map((frame) => frame.id)), [sections]);
  const facets = useMemo(() => {
    const result = {} as Record<FrameFamily, ReadonlyMap<string, number>>;
    for (const family of FRAME_FAMILIES) {
      const others = filterFrames(allFrames, { ...activeFilters, [family]: [] }, sources, marksByKey);
      result[family] = facetCounts(others, family, sources, marksByKey);
    }
    return result;
  }, [allFrames, activeFilters, sources, marksByKey]);

  const markFrame = useCallback(
    (frame: KeyFrame, verdict: FrameVerdict | null, note: string) => {
      const key = markKey(frame.sourceKey, frame.snapshotId);
      const before = marksByKey.get(key) ?? null;
      const next: FrameMark | null = verdict ? { sourceKey: frame.sourceKey, snapshotId: frame.snapshotId, hash: frame.hash, verdict, note, at: new Date().toISOString() } : null;
      setMarkError(null);
      setMarks((current) => withMark(current, key, next));
      postFrameMark({ sourceKey: frame.sourceKey, snapshotId: frame.snapshotId, hash: frame.hash, verdict, note }).then(setMarks, (caught: unknown) => {
        setMarks((current) => withMark(current, key, before));
        setMarkError(`The mark was not saved: ${errorText(caught)}`);
      });
    },
    [marksByKey],
  );

  const columns = () => {
    const grid = gridRoot.current?.querySelector('[data-testid="frame-grid"]');
    const count = grid ? getComputedStyle(grid).gridTemplateColumns.split(' ').filter(Boolean).length : 0;
    return count > 0 ? count : FALLBACK_COLUMNS;
  };

  const onKey = (event: KeyboardEvent) => {
    if (largeId !== null || isTyping(event.target) || event.ctrlKey || event.metaKey || event.altKey) return;
    const frame = allFrames.find((item) => item.id === selectedId);
    const moves: Record<string, number> = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: columns(), ArrowUp: -columns() };
    if (event.key in moves) {
      event.preventDefault();
      setSelectedId(stepSelection(orderedIds, selectedId, moves[event.key] ?? 0));
    } else if (event.key === 'Escape') setSelectedId(null);
    else if (!frame) return;
    else if (event.key in VERDICT_KEYS) {
      markFrame(frame, VERDICT_KEYS[event.key] ?? null, marksByKey.get(markKey(frame.sourceKey, frame.snapshotId))?.note ?? '');
      setSelectedId(stepSelection(orderedIds, frame.id, 1));
    } else if (event.key === '0' || event.key === 'Backspace') markFrame(frame, null, '');
    else if (event.key.toLowerCase() === 'n') {
      event.preventDefault();
      setNoteSignal((signal) => signal + 1);
    } else if (event.key === 'Enter' && !(event.target instanceof HTMLButtonElement)) setLargeId(frame.id);
  };
  const latestKey = useRef(onKey);
  useEffect(() => {
    latestKey.current = onKey;
  });
  useEffect(() => {
    const handler = (event: KeyboardEvent) => latestKey.current(event);
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);

  useEffect(() => {
    if (selectedId === null) return;
    const node = Array.from(document.querySelectorAll<HTMLElement>('[data-frame-id]')).find((item) => item.dataset.frameId === selectedId);
    if (node && typeof node.scrollIntoView === 'function') node.scrollIntoView({ block: 'nearest' });
  }, [selectedId]);

  const toggle = (family: FrameFamily, value: string) =>
    setFilters((current) => {
      const now = current[family] ?? [];
      return { ...current, [family]: now.includes(value) ? now.filter((item) => item !== value) : [...now, value] };
    });
  const clear = () => {
    setFilters({});
    setUnmarkedOnly(false);
  };

  if (loadError) return <main className="p-8 text-sm text-red-700">{loadError}</main>;
  if (!list) return <main className="p-8 text-sm text-slate-600">Loading…</main>;

  const large = allFrames.find((frame) => frame.id === largeId) ?? null;
  const largeLabel = large ? `${sources.get(large.sourceKey)?.label ?? large.sourceKey} · ${large.title}` : '';
  return (
    <main ref={gridRoot} className="mx-auto flex max-w-[1800px] flex-col gap-4 p-6">
      <header className="flex flex-wrap items-baseline gap-4">
        <h1 className="text-xl font-semibold">Key frames</h1>
        <p data-testid="frame-count" className="text-sm text-slate-600">{`${visible.length} of ${allFrames.length} frames`}</p>
        <Link href="/" className="text-sm text-slate-600 underline">← Player</Link>
        <Link href="/lab/gallery" className="text-sm text-slate-600 underline">Pattern gallery</Link>
      </header>
      <p className="text-xs text-slate-500">{HELP}</p>
      {list.problems.length > 0 ? (
        <ul data-testid="frame-problems" className="list-disc pl-5 text-xs text-amber-800">
          {list.problems.map((problem, index) => (
            <li key={index}>{problem}</li>
          ))}
        </ul>
      ) : null}
      {markError ? <p role="alert" className="text-xs text-red-700">{markError}</p> : null}
      <FrameFilters groupBy={groupBy} onGroupBy={setGroupBy} filters={filters} facets={facets} onToggle={toggle} unmarkedOnly={unmarkedOnly} onUnmarkedOnly={setUnmarkedOnly} bestOnly={bestOnly} onBestOnly={setBestOnly} onClear={clear} />
      {bestOnly && list.bestProblem && !hasBest ? (
        <p data-testid="best-unreadable" className="text-sm text-red-700">
          The best stories could not be found (see the problems above). Turn off Best stories only to see every frame.
        </p>
      ) : null}
      {bestOnly && !list.bestProblem && !hasBest ? (
        <p data-testid="no-best" className="text-sm text-slate-600">
          No story is marked best yet. Mark one in the{' '}
          <Link href="/lab/gallery" className="underline">
            pattern gallery
          </Link>
          , or turn off &quot;Best stories only&quot;.
        </p>
      ) : null}
      {sections.map((section) => (
        <section key={section.title} className="flex flex-col gap-2">
          <h2 className="text-sm font-semibold text-slate-800">{`${section.title} (${section.frames.length})`}</h2>
          <div data-testid="frame-grid" className="grid gap-3" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))' }}>
            {section.frames.map((frame) => {
              const state = markStateOf(frame, marksByKey);
              return (
                <FrameCard key={frame.id} frame={frame} source={sources.get(frame.sourceKey)} state={state} selected={frame.id === selectedId} onSelect={setSelectedId} onOpen={setLargeId}>
                  {frame.id === selectedId ? (
                    <MarkBar state={state} savedNote={marksByKey.get(markKey(frame.sourceKey, frame.snapshotId))?.note ?? ''} noteSignal={noteSignal} onMark={(verdict, note) => markFrame(frame, verdict, note)} />
                  ) : null}
                </FrameCard>
              );
            })}
          </div>
        </section>
      ))}
      {large ? <LargeFrame frame={large} label={largeLabel} onClose={() => setLargeId(null)} /> : null}
    </main>
  );
}
