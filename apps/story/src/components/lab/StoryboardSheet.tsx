'use client';

import { useEffect, useMemo, useState } from 'react';
import { ScriptError, compileScript, keySnapshotGroups, stopTime, storylineOutline, type Project, type RevisionNote } from '@visual-flow/story-core';
import { Stage } from '../Stage';
import { beatLines } from './Storyboard';
import { fetchRuns, sheetRows, spokenLines, type SheetRow, type TestRun } from './test-runs';

/** Key snapshots per row of the sheet. */
const PER_ROW = 4;

/**
 * The contact sheet of a test set: per run a block with its id and brief, and every
 * key snapshot of the draft and of each revision as a still. Read-only; it shows the
 * scripts the runs stored, so a set whose spec texts no longer compile still opens.
 */
export function StoryboardSheet({ set, runFilter }: { set: string; runFilter: string }) {
  const [runs, setRuns] = useState<TestRun[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchRuns(set)
      .then(setRuns)
      .catch((caught: unknown) => setError(caught instanceof Error ? caught.message : String(caught)));
  }, [set]);

  if (error) return <main className="p-8 text-sm text-red-700">{error}</main>;
  if (!runs) return <main className="p-8 text-sm text-slate-600">Loading…</main>;
  const shown = runs.filter((run) => run.id.includes(runFilter));

  return (
    <main className="mx-auto flex max-w-[1800px] flex-col gap-10 p-6">
      <header className="flex flex-wrap items-baseline gap-3">
        <h1 className="text-xl font-semibold">{set}</h1>
        <span className="text-sm text-slate-500">
          {shown.length} of {runs.length} runs{runFilter ? ` with "${runFilter}" in the id` : ''}
        </span>
      </header>
      {shown.length === 0 ? <p className="text-sm text-slate-600">No run in this set matches.</p> : null}
      {shown.map((run) => (
        <RunBlock key={run.id} run={run} />
      ))}
    </main>
  );
}

function RunBlock({ run }: { run: TestRun }) {
  const rows = useMemo(() => sheetRows(run), [run]);
  return (
    <section data-testid="sheet-run" data-run-id={run.id} className="flex flex-col gap-4 rounded-lg bg-white p-4">
      <header className="flex flex-col gap-1">
        <h2 className="font-mono text-base font-semibold">{run.id}</h2>
        <p className="text-sm text-slate-700">{run.brief}</p>
      </header>
      {rows.map((row) => (
        <Row key={row.label} runId={run.id} row={row} />
      ))}
    </section>
  );
}

function Row({ runId, row }: { runId: string; row: SheetRow }) {
  const compiled = useMemo(() => compileRow(row), [row]);
  return (
    <div className="flex flex-col gap-2">
      <h3 className="text-sm font-semibold text-slate-600">{row.label}</h3>
      {row.notes.length > 0 ? <Notes notes={row.notes} /> : null}
      {compiled.ok ? (
        <Frames runId={runId} label={row.label} project={compiled.project} />
      ) : (
        <p data-testid="sheet-issue" className="text-sm text-amber-800">
          {compiled.issues.join(' · ')}
        </p>
      )}
    </div>
  );
}

function Notes({ notes }: { notes: RevisionNote[] }) {
  return (
    <ul className="list-disc pl-5 text-xs text-slate-700">
      {notes.map((note, index) => (
        <li key={index}>
          {note.scene}.{note.snapshot}
          {note.step ? `.${note.step}` : ''}: {note.note}
        </li>
      ))}
    </ul>
  );
}

function Frames({ runId, label, project }: { runId: string; label: string; project: Project }) {
  const outline = useMemo(() => storylineOutline(project), [project]);
  const lines = useMemo(() => beatLines(project), [project]);
  return (
    <ol className="grid gap-4" style={{ gridTemplateColumns: `repeat(${PER_ROW}, minmax(0, 1fr))` }}>
      {outline.scenes.flatMap((scene, sceneIndex) =>
        keySnapshotGroups(scene).map((group, frameIndex) => (
          <li key={group.key.beatId} data-testid="sheet-frame" className="flex min-w-0 flex-col gap-1">
            <p className="text-xs font-semibold text-slate-700">
              <span className="font-mono">{runId}</span> · {label} · {sceneIndex + 1}.{frameIndex + 1} {group.key.title}
            </p>
            <div className="storyboard-still overflow-hidden rounded-md [&_.stage-frame]:!w-full">
              <Stage project={project} timeSeconds={stopTime(group.key)} wholeText />
            </div>
            {spokenLines(group, lines).map((line, index) => (
              <p key={index} className="text-xs text-slate-600">
                {line}
              </p>
            ))}
          </li>
        )),
      )}
    </ol>
  );
}

type CompiledRow = { ok: true; project: Project } | { ok: false; issues: string[] };

function compileRow(row: SheetRow): CompiledRow {
  if (row.script == null) return { ok: false, issues: row.issues };
  try {
    return { ok: true, project: compileScript(row.script) };
  } catch (error) {
    return { ok: false, issues: error instanceof ScriptError ? error.issues : [String(error)] };
  }
}
