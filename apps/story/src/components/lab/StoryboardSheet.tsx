'use client';

import { useEffect, useMemo, useState } from 'react';
import { ScriptError, compileScript, keySnapshotGroups, motionIssues, stopTime, storylineOutline, type Project, type RevisionNote } from '@visual-flow/story-core';
import { Stage } from '../Stage';
import { beatLines } from './beat-lines';
import { fetchRuns, sheetRows, spokenLines, stepStills, type SheetRow, type StepStill, type TestRun } from './test-runs';

/** Key snapshots per row of the sheet. */
const PER_ROW = 4;

/**
 * The contact sheet of a test set: per run a block with its id and brief, and every
 * key snapshot of the draft and of each revision as a still. Read-only; it shows the
 * scripts the runs stored, so a set whose spec texts no longer compile still opens.
 * With `steps`, a row of small stills sits under each key still: its interim stills in order,
 * then the worst crossing moment on the way to it.
 */
export function StoryboardSheet({ set, runFilter, steps = false }: { set: string; runFilter: string; steps?: boolean }) {
  const [runs, setRuns] = useState<TestRun[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchRuns(set)
      .then(setRuns)
      .catch((caught: unknown) => setError(caught instanceof Error ? caught.message : String(caught)));
  }, [set]);

  if (error) return <div className="p-8 text-sm text-red-700">{error}</div>;
  if (!runs) return <div className="p-8 text-sm text-slate-600">Loading…</div>;
  const shown = runs.filter((run) => run.id.includes(runFilter));

  return (
    <div className="mx-auto flex w-full max-w-[1800px] shrink-0 flex-col gap-10 p-6">
      <header className="flex flex-wrap items-baseline gap-3">
        <h2 className="text-xl font-semibold">{set}</h2>
        <span className="text-sm text-slate-500">
          {shown.length} of {runs.length} runs{runFilter ? ` with "${runFilter}" in the id` : ''}
        </span>
      </header>
      {shown.length === 0 ? <p className="text-sm text-slate-600">No run in this set matches.</p> : null}
      {shown.map((run) => (
        <RunBlock key={run.id} run={run} steps={steps} />
      ))}
    </div>
  );
}

function RunBlock({ run, steps }: { run: TestRun; steps: boolean }) {
  const rows = useMemo(() => sheetRows(run), [run]);
  return (
    <section data-testid="sheet-run" data-run-id={run.id} className="flex flex-col gap-4 rounded-lg bg-white p-4">
      <header className="flex flex-col gap-1">
        <h2 className="font-mono text-base font-semibold">{run.id}</h2>
        <p className="text-sm text-slate-700">{run.brief}</p>
      </header>
      {rows.map((row) => (
        <Row key={row.label} runId={run.id} row={row} steps={steps} />
      ))}
    </section>
  );
}

function Row({ runId, row, steps }: { runId: string; row: SheetRow; steps: boolean }) {
  const compiled = useMemo(() => compileRow(row), [row]);
  return (
    <div className="flex flex-col gap-2">
      <h3 className="text-sm font-semibold text-slate-600">{row.label}</h3>
      {row.notes.length > 0 ? <Notes notes={row.notes} /> : null}
      {compiled.ok ? (
        <Frames runId={runId} label={row.label} project={compiled.project} steps={steps} />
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

function Frames({ runId, label, project, steps }: { runId: string; label: string; project: Project; steps: boolean }) {
  const outline = useMemo(() => storylineOutline(project), [project]);
  const lines = useMemo(() => beatLines(project), [project]);
  const stills = useMemo(() => (steps ? stillsOf(project, lines) : {}), [steps, project, lines]);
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
            {steps ? <Steps stills={stills[group.key.beatId] ?? []} project={project} /> : null}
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

/** The step stills of every key still, by the key's beat id. */
function stillsOf(project: Project, lines: Readonly<Record<string, string>>): Record<string, StepStill[]> {
  const issues = motionIssues(project);
  const result: Record<string, StepStill[]> = {};
  let before: ReturnType<typeof keySnapshotGroups>[number]['key'] | null = null;
  storylineOutline(project).scenes.forEach((scene, sceneIndex) =>
    keySnapshotGroups(scene).forEach((group, frameIndex) => {
      result[group.key.beatId] = stepStills(project, group, before, `${sceneIndex + 1}.${frameIndex + 1}`, lines, issues);
      before = group.key;
    }),
  );
  return result;
}

/** A row of small stills: the interim steps and the worst crossing moment. */
function Steps({ stills, project }: { stills: StepStill[]; project: Project }) {
  if (stills.length === 0) return null;
  return (
    <ol data-testid="sheet-steps" className="mt-1 grid grid-cols-3 gap-2">
      {stills.map((still) => (
        <li key={still.label} data-testid="sheet-step" className="flex min-w-0 flex-col gap-0.5">
          <div className="storyboard-still overflow-hidden rounded [&_.stage-frame]:!w-full">
            <Stage project={project} timeSeconds={still.timeSeconds} wholeText />
          </div>
          <p className="text-[10px] leading-tight text-slate-500">{still.caption}</p>
        </li>
      ))}
    </ol>
  );
}
