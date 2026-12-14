'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { outlineBeatCounts, parseOutline, parseStoryboardSpec, storyLines, type StoryboardSpec, type StoryScript } from '@visual-flow/story-core';
import { pauseOtherSounds } from '../single-sound';
import { StoryViewer } from '../StoryViewer';
import { BriefPanel } from './BriefPanel';
import { NarrationPanel } from './NarrationPanel';
import { StartPanel, type StartSource } from './StartPanel';
import { useNarration } from './use-narration';
import { GeneratePanel, slug, type GenerateSectionKey } from './GeneratePanel';
import { fetchOptional, fetchScript, fetchScriptNames, saveScript, type DraftKind, type GenerateRequest, type GenerateResponse, type ModelChoice, type RevisedSpecResponse } from './lab-api';
import { outlineAttempt, revisionAttempt, runKind, scriptAttempt, specAttempt, type ScriptAttempt, type TestRun } from './test-runs';
import { SpecPanel, checkSpecText, specMeta } from './SpecPanel';
import { TestRunsPanel } from './TestRunsPanel';
import { useModelChoice } from './use-model-choice';
import { useOutlineDraft } from './use-outline-draft';
import { useScriptGeneration } from './use-script-generation';
import { useTestRuns } from './use-test-runs';
import { EMPTY_REVIEW, parseReview, sectionHashes, type StoryReview } from './review';
import { carriedReview, revisionRequest } from './revision';
import { useSpecRevision } from './use-spec-revision';
import { PanelSection } from './PanelSection';
import { Storyboard } from './Storyboard';
import { hash, useCompiled } from './use-compiled';
import { saveStoryFiles, type StoryFiles } from './story-files';
import { useLabVoice } from './use-lab-voice';
import { useSavedVoice } from './use-saved-voice';
import { VoiceNotice } from './VoiceNotice';
import { voiceNotice } from './voice-notice-text';
import { VoicePanel } from './VoicePanel';

type LabTab = 'play' | 'storyboard';
type SectionKey = 'runs' | 'describe' | 'spec' | GenerateSectionKey | 'script' | 'voice';

/** The panel opens on the steps a person starts with; the script JSON stays folded until wanted. */
const INITIAL_OPEN: Record<SectionKey, boolean> = { runs: true, describe: true, spec: true, outline: false, intent: false, script: false, voice: false };

/**
 * Write an outline, generate a script from it (or from an intent), review its
 * key frames section by section, and play it. Scripts may also come from a
 * Claude Code session writing into `apps/story/scripts/`, or be pasted.
 */
export function ScriptLab({ initialName }: { initialName: string | null }) {
  const [names, setNames] = useState<string[]>([]);
  const [name, setName] = useState<string | null>(null);
  /** The saved script being loaded. Anything else shown meanwhile clears it, so a late answer can't replace that. */
  const openingRef = useRef<string | null>(null);
  /** The story that is open now, for an answer that arrives later. */
  const nameRef = useRef(name);
  useEffect(() => {
    nameRef.current = name;
  });
  /** The story that was opened with a script beside it. */
  const [scriptOf, setScriptOf] = useState<string | null>(null);
  const [text, setText] = useState('');
  const [outline, setOutline] = useState('');
  const [spec, setSpec] = useState('');
  const [draftKind, setDraftKind] = useState<DraftKind>('spec');
  const [review, setReview] = useState<StoryReview>(EMPTY_REVIEW);
  const [tab, setTab] = useState<LabTab>('storyboard');
  const [saveAs, setSaveAs] = useState('');
  const [note, setNote] = useState<string | null>(null);
  const [open, setOpen] = useState<Record<SectionKey, boolean>>(INITIAL_OPEN);
  const setSectionOpen = useCallback((key: SectionKey, next: boolean) => setOpen((state) => ({ ...state, [key]: next })), []);
  const compiled = useCompiled(text);
  const [brief, setBrief] = useState('');
  const [startSource, setStartSource] = useState<StartSource>('describe');
  const runs = useTestRuns();
  const generation = useScriptGeneration();
  const draft = useOutlineDraft();
  const models = useModelChoice();
  const revision = useSpecRevision();
  const lines = useMemo(() => (compiled.ok ? storyLines(compiled.project) : null), [compiled]);
  const savedVoice = useSavedVoice(name, open.voice || tab === 'play' || startSource === 'script');
  const narration = useNarration({ name, voice: savedVoice });
  /** The author wrote its words: a revision keeps them, and its name with the voice. */
  const hasScript = name !== null && (scriptOf === name || narration.saved.includes(name));
  const spoken = useMemo(() => (lines ?? []).map((line) => line.text).filter((line) => line.trim() !== ''), [lines]);
  const labVoice = useLabVoice(compiled.ok ? compiled.project : null, savedVoice);
  const voiced = labVoice.project;
  const notice = voiceNotice(name, savedVoice, labVoice);
  const voiceSectionRef = useRef<HTMLDivElement>(null);
  const parsedSpec = useMemo(() => parseStoryboardSpec(spec), [spec]);
  const revisionNotes = parsedSpec.ok ? revisionRequest(review, parsedSpec.spec).notes.length : 0;

  function openVoiceSection() {
    setSectionOpen('voice', true);
    // After the section has unfolded, so that there is something to scroll to.
    requestAnimationFrame(() => voiceSectionRef.current?.scrollIntoView({ block: 'start', behavior: 'smooth' }));
  }

  function showScript(result: GenerateResponse | Error, suggested: string) {
    if (result instanceof Error || result.script == null) return;
    setText(JSON.stringify(result.script, null, 2));
    openingRef.current = null;
    setName(null);
    setSaveAs(suggested);
    setReview(EMPTY_REVIEW);
    setTab('storyboard');
  }

  /** Generate, show, and log the attempt on the run when it was made from an outline. */
  async function generateScript(request: GenerateRequest, suggested: string, trigger: ScriptAttempt['trigger'], run: TestRun | null) {
    const result = await generation.run(request, run?.model ?? models.choice);
    showScript(result, suggested);
    if (!run || !('outline' in request)) return;
    const attempt = scriptAttempt(new Date(), { trigger, outline: request.outline, drafted: run.outline.text }, result);
    runs.update(run.id, (current) => ({ ...current, scripts: [...current.scripts, attempt], review: EMPTY_REVIEW }));
  }

  /** Show a spec's compiled script, and log it on the run it belongs to. */
  function showSpecScript(script: StoryScript, specText: string, run: TestRun | null) {
    setText(JSON.stringify(script, null, 2));
    openingRef.current = null;
    setName(null);
    setSaveAs(slug(outlineTitle(specText)));
    setReview(EMPTY_REVIEW);
    setTab('storyboard');
    if (run && runKind(run) === 'spec') {
      const attempt = specAttempt(new Date(), specText, run.outline.text, script);
      runs.update(run.id, (current) => ({ ...current, scripts: [...current.scripts, attempt], review: EMPTY_REVIEW }));
    }
  }

  /** Send the storyboard's notes to the model; show the revised spec with the approvals it kept, and log it on the run. A saved story with a script keeps its words and its name. */
  async function reviseWithNotes() {
    if (!parsedSpec.ok) return;
    const before = parsedSpec.spec;
    const run = runs.active;
    const savedAs = hasScript ? name : null;
    const keepWords = hasScript || run?.narration !== undefined;
    const request = { spec, ...revisionRequest(review, before), ...(run?.feedback.trim() ? { feedback: run.feedback } : {}), ...(keepWords ? { keepWords } : {}) };
    const result = await revision.run(request, run?.model ?? models.choice);
    const revised = revisedStory(result, review, before);
    // Another story may be open by now: the revision is then saved, and not shown.
    if (revised && (savedAs === null || nameRef.current === savedAs)) {
      setSpec(revised.spec);
      setText(JSON.stringify(revised.script, null, 2));
      openingRef.current = null;
      setName(savedAs);
      setReview(revised.review);
      setTab('storyboard');
    }
    if (run) {
      const attempt = revisionAttempt(new Date(), request, result, revised?.script ?? null);
      runs.update(run.id, (current) => ({ ...current, scripts: [...current.scripts, attempt], ...(revised ? { review: revised.review } : {}) }));
    }
    if (revised && savedAs !== null) await saveRevision(savedAs, { ...revised, script: JSON.stringify(revised.script, null, 2) }, run);
  }

  /** Save the revised story under its name and open it again, with its run. When that fails it stays on screen, so *Save* can try again. */
  async function saveRevision(target: string, files: StoryFiles, run: TestRun | null) {
    try {
      await saveStoryFiles(target, files);
      if (nameRef.current === target) await openScript(target, run?.id ?? null);
      else setNote(`The revision is saved as "${target}".`);
    } catch (error) {
      setNote(messageOf(error));
    }
  }

  /** Draft a spec or an outline from a brief with a model, log it as a new run, and show its storyboard. */
  async function draftRun(text: string, model: ModelChoice | null, kind: DraftKind, rerunOf?: string) {
    const result = await draft.run(text, model, kind);
    const origin = { kind, ...(model ? { model } : {}), ...(rerunOf ? { rerunOf } : {}) };
    const run = runs.start(text, outlineAttempt(new Date(), result), origin);
    setSectionOpen('runs', true);
    if (result instanceof Error || !result.outline) return;
    if (kind === 'spec') {
      setSpec(result.outline);
      setSectionOpen('spec', true);
      const check = checkSpecText(result.outline);
      if (check.ok === true) showSpecScript(check.script, result.outline, run);
      return;
    }
    setOutline(result.outline);
    setSectionOpen('outline', true);
    if (result.ok) void generateScript({ outline: result.outline }, slug(outlineTitle(result.outline)), 'auto', run);
  }

  function openRun(run: TestRun) {
    runs.select(run.id);
    setBrief(run.brief);
    if (runKind(run) === 'spec') setSpec(run.outline.text ?? '');
    else setOutline(run.outline.text ?? '');
    const last = [...run.scripts].reverse().find((attempt) => attempt.script != null);
    setText(last ? JSON.stringify(last.script, null, 2) : '');
    openingRef.current = null;
    setName(null);
    setSaveAs(slug(outlineTitle(run.outline.text ?? run.brief)));
    setReview(run.review);
    setTab('storyboard');
  }

  // The recording in the panel and the one of the story: the one that starts last is heard.
  useEffect(() => {
    const onPlay = (event: Event) => pauseOtherSounds(document, event.target);
    document.addEventListener('play', onPlay, true);
    return () => document.removeEventListener('play', onPlay, true);
  }, []);

  const selectRun = runs.select;
  const followScript = narration.follow;
  const openScript = useCallback(async (next: string, runId: string | null = null) => {
    openingRef.current = next;
    try {
      const [script, outlineText, specText, reviewText, narrationText] = await Promise.all([
        fetchScript(next),
        fetchOptional(next, 'outline'),
        fetchOptional(next, 'spec'),
        fetchOptional(next, 'review'),
        fetchOptional(next, 'narration'),
      ]);
      // Name and text change together, so nothing (a recording, an approval) is saved under the name of another story.
      if (openingRef.current !== next) return;
      selectRun(runId);
      setName(next);
      setScriptOf(narrationText === null ? null : next);
      if (narrationText !== null) followScript(next, narrationText);
      setSaveAs(next);
      setText(script);
      setOutline(outlineText ?? '');
      setSpec(specText ?? '');
      setReview(parseReview(reviewText));
      setNote(null);
      window.history.replaceState(null, '', `/lab?script=${encodeURIComponent(next)}`);
    } catch (error) {
      setNote(messageOf(error));
    }
  }, [followScript, selectRun]);

  useEffect(() => {
    fetchScriptNames()
      .then((list) => {
        setNames(list);
        const first = initialName ?? list[0];
        if (first) void openScript(first);
      })
      .catch((error: unknown) => setNote(messageOf(error)));
  }, [initialName, openScript]);

  async function save() {
    try {
      await saveScript(saveAs, text);
      if (outline.trim()) await saveScript(saveAs, outline, 'outline');
      if (spec.trim()) await saveScript(saveAs, spec, 'spec');
      await saveScript(saveAs, JSON.stringify(review, null, 2), 'review');
      setNames(await fetchScriptNames());
      setName(saveAs);
      const extras = [outline.trim() ? 'outline' : '', spec.trim() ? 'spec' : ''].filter(Boolean).join(' and ');
      setNote(`Saved apps/story/scripts/${saveAs}.script.json${extras ? ` with its ${extras}` : ''}`);
    } catch (error) {
      setNote(messageOf(error));
    }
  }

  async function reviewChanged(next: StoryReview) {
    setReview(next);
    const active = runs.active;
    if (active) runs.update(active.id, (current) => ({ ...current, review: next }));
    if (!name) {
      if (active) return;
      setNote('Save the script to keep its frame reviews.');
      return;
    }
    try {
      await saveScript(name, JSON.stringify(next, null, 2), 'review');
    } catch (error) {
      setNote(messageOf(error));
    }
  }

  return (
    <main className="flex h-screen gap-4 overflow-hidden px-4 py-4">
      <aside className="flex w-96 shrink-0 flex-col gap-2 overflow-y-auto pr-1">
        <a href="/" className="text-sm text-slate-600 hover:text-slate-900">
          ← Demos
        </a>
        <PanelSection
          title="Test runs"
          meta={runs.runs.length > 0 ? `${runs.runs.length} run${runs.runs.length === 1 ? '' : 's'}` : undefined}
          open={open.runs}
          onOpenChange={(next) => setSectionOpen('runs', next)}
        >
          <TestRunsPanel
            runs={runs}
            models={models}
            busy={draft.busy || generation.busy}
            onOpen={openRun}
            onRerun={(run) => {
              setBrief(run.brief);
              void draftRun(run.brief, models.choice, runKind(run), run.id);
            }}
          />
        </PanelSection>
        <PanelSection title="1 · Start" open={open.describe} onOpenChange={(next) => setSectionOpen('describe', next)}>
          <StartPanel
            source={startSource}
            onSourceChange={setStartSource}
            describe={
              <BriefPanel
                brief={brief}
                onBriefChange={setBrief}
                onDraft={() => void draftRun(brief, models.choice, draftKind)}
                kind={draftKind}
                onKindChange={setDraftKind}
                draft={draft}
                blocked={generation.busy}
              />
            }
            script={<NarrationPanel narration={narration} story={name && spoken.length > 0 ? { name, lines: spoken } : null} />}
          />
        </PanelSection>
        <PanelSection title="2 · Storyboard spec" meta={specMeta(spec)} open={open.spec} onOpenChange={(next) => setSectionOpen('spec', next)}>
          <SpecPanel
            spec={spec}
            onSpecChange={setSpec}
            onCompile={(script) => showSpecScript(script, spec, runs.active)}
            revise={{ notes: revisionNotes, busy: revision.busy || draft.busy, status: revision.status, onRevise: () => void reviseWithNotes() }}
          />
        </PanelSection>
        <GeneratePanel
          outline={outline}
          onOutlineChange={setOutline}
          open={open}
          onOpenChange={setSectionOpen}
          outlineMeta={outlineMeta(outline)}
          generation={generation}
          onGenerate={(request, suggested) => void generateScript(request, suggested, 'manual', runs.active)}
        />
        <PanelSection
          title="3 · Script"
          meta={name ?? (text.trim() ? 'unsaved' : undefined)}
          open={open.script}
          onOpenChange={(next) => setSectionOpen('script', next)}
        >
          <div className="flex gap-2">
            <select
              aria-label="Script file"
              value={name ?? ''}
              onChange={(event) => void openScript(event.target.value)}
              className="min-w-0 flex-1 rounded-md border border-slate-300 bg-white px-2 py-1 text-sm"
            >
              <option value="" disabled>
                {names.length === 0 ? 'No scripts yet' : 'Choose a script'}
              </option>
              {names.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
            <button
              type="button"
              className="rounded-md bg-white px-3 py-1 text-sm"
              onClick={async () => {
                setNames(await fetchScriptNames());
                if (name) await openScript(name);
              }}
            >
              Reload
            </button>
          </div>
          <textarea
            aria-label="Script JSON"
            value={text}
            onChange={(event) => setText(event.target.value)}
            spellCheck={false}
            className="min-h-72 rounded-md border border-slate-300 bg-white p-2 font-mono text-xs"
          />
          <div className="flex gap-2">
            <input
              aria-label="Save as"
              value={saveAs}
              onChange={(event) => setSaveAs(event.target.value)}
              placeholder="file-name"
              className="min-w-0 flex-1 rounded-md border border-slate-300 bg-white px-2 py-1 text-sm"
            />
            <button type="button" disabled={!saveAs || !compiled.ok} onClick={save} className="rounded-md bg-white px-3 py-1 text-sm disabled:opacity-40">
              Save
            </button>
          </div>
        </PanelSection>
        <div ref={voiceSectionRef}>
          <VoicePanel key={name ?? ''} name={name} lines={lines} saved={savedVoice} open={open.voice} onOpenChange={(next) => setSectionOpen('voice', next)} />
        </div>
        {note ? <p className="text-xs text-slate-600">{note}</p> : null}
      </aside>
      <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-4 overflow-y-auto pr-1">
        <header className="sticky top-0 z-10 flex flex-wrap items-baseline gap-3 bg-stone-200 pb-2">
          <h1 className="text-lg font-semibold">Script lab</h1>
          {compiled.ok ? <span data-testid="compile-summary" className="text-sm text-slate-600">{compiled.summary}</span> : null}
          <div role="tablist" aria-label="View" className="ml-auto flex gap-1 text-sm">
            {(['storyboard', 'play'] as const).map((item) => (
              <button
                key={item}
                type="button"
                role="tab"
                aria-selected={tab === item}
                onClick={() => setTab(item)}
                className={`rounded-md px-3 py-1 capitalize ${tab === item ? 'bg-slate-900 text-white' : 'bg-white text-slate-700'}`}
              >
                {item}
              </button>
            ))}
            {tab === 'storyboard' && name ? (
              <a href={`/lab/storyboard?script=${encodeURIComponent(name)}`} target="_blank" rel="noreferrer" className="rounded-md bg-white px-3 py-1 text-slate-700">
                Print view
              </a>
            ) : null}
          </div>
        </header>
        {!compiled.ok ? (
          <ul data-testid="compile-issues" className="flex flex-col gap-1 rounded-md bg-white p-3 text-sm text-red-700">
            {compiled.issues.map((issue) => (
              <li key={issue} className="font-mono text-xs">
                {issue}
              </li>
            ))}
          </ul>
        ) : tab === 'play' && voiced ? (
          <>
            {notice ? (
              <VoiceNotice
                notice={notice}
                onOpenVoice={openVoiceSection}
                onMatchAgain={() => void savedVoice.matchAgain((lines ?? []).map((line) => line.text))}
                isBusy={savedVoice.busy}
                problem={savedVoice.problem}
              />
            ) : null}
            <StoryViewer key={`${compiled.key}-${voiced.voice ? hash(JSON.stringify(voiced.voice)) : ''}`} project={voiced} soundUrl={savedVoice.sound?.url} voiceLabel={savedVoice.origin.source === 'generated' ? 'Generated voice' : undefined} />
          </>
        ) : (
          <Storyboard project={compiled.project} script={compiled.script} review={review} onReview={(next) => void reviewChanged(next)} />
        )}
      </div>
    </main>
  );
}

/** The story a revision gave, with the approvals it kept, or null when there is none to show. */
function revisedStory(result: RevisedSpecResponse | Error, review: StoryReview, before: StoryboardSpec): { spec: string; script: StoryScript; review: StoryReview } | null {
  if (result instanceof Error || !result.ok || !result.outline) return null;
  const check = checkSpecText(result.outline);
  const after = parseStoryboardSpec(result.outline);
  if (check.ok !== true || !after.ok) return null;
  return { spec: result.outline, script: check.script, review: carriedReview(review, before, after.spec, sectionHashes(check.script)) };
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** "2 sections · 6 beats", "has issues", or nothing for an empty outline. */
function outlineMeta(text: string): string | undefined {
  if (!text.trim()) return undefined;
  const parsed = parseOutline(text);
  if (!parsed.ok) return 'has issues';
  const beats = outlineBeatCounts(parsed.outline).reduce((sum, count) => sum + count, 0);
  return `${parsed.outline.sections.length} sections · ${beats} beats`;
}

/** The outline's `# title`, or its first line. */
function outlineTitle(text: string): string {
  return /^#\s+(.+)$/m.exec(text)?.[1] ?? text.split('\n')[0] ?? '';
}
