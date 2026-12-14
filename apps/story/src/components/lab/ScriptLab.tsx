'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { parseStoryboardSpec, storyLines, type StoryScript } from '@visual-flow/story-core';
import { pauseOtherSounds } from '../single-sound';
import { StoryViewer } from '../StoryViewer';
import { isDemoName, modelLine } from './animation-draft';
import { BriefPanel } from './BriefPanel';
import { CompileIssues } from './CompileIssues';
import { NarrationPanel } from './NarrationPanel';
import { StartPanel, type StartSource } from './StartPanel';
import { useAnimationDraft } from './use-animation-draft';
import { mayReplaceScript, useNarration } from './use-narration';
import { GeneratePanel, slug, type GenerateSectionKey } from './GeneratePanel';
import { fetchIfThere, fetchOptional, fetchScript, fetchScriptNames, saveScript, type DraftKind, type DraftOutlineResponse, type GenerateRequest, type GenerateResponse, type ModelChoice } from './lab-api';
import { outlineMeta, outlineTitle } from './outline-text';
import { ScriptFilePanel } from './ScriptFilePanel';
import { outlineAttempt, revisionAttempt, runKind, scriptAttempt, specAttempt, type ScriptAttempt, type TestRun } from './test-runs';
import { SpecPanel, checkSpecText, specMeta } from './SpecPanel';
import { TestRunsPanel } from './TestRunsPanel';
import { useModelChoice } from './use-model-choice';
import { useOutlineDraft } from './use-outline-draft';
import { useScriptGeneration } from './use-script-generation';
import { useTestRuns } from './use-test-runs';
import { EMPTY_REVIEW, parseReview, type StoryReview } from './review';
import { revisedStory, revisionRequest } from './revision';
import { useSpecRevision } from './use-spec-revision';
import { PanelSection } from './PanelSection';
import { Storyboard } from './Storyboard';
import { hash, useCompiled } from './use-compiled';
import { savedVersion, saveStoryFiles, type StoryFiles } from './story-files';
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
  /** The run that holds the story on screen; null for one that was opened from its files. Another run can be the active one, such as a draft that failed. */
  const storyRunRef = useRef<string | null>(null);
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
  const hasScriptFile = name !== null && (scriptOf === name || narration.saved.includes(name));
  /** The author wrote its words: a revision keeps them, and its name with the voice. Never for a demo: nothing is saved under its name unasked. */
  const hasScript = hasScriptFile && !isDemoName(name);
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
    storyRunRef.current = null;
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
    storyRunRef.current = run?.id ?? null;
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
    const savedAs = hasScript ? name : null;
    const run = savedAs !== null && runs.active?.id !== storyRunRef.current ? null : runs.active;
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
    if (revised && savedAs !== null) await saveRevision(savedAs, { ...revised, script: JSON.stringify(revised.script, null, 2) }, run, spec);
  }

  /**
   * Save the revised story under its name and open it again, with its run. When that fails it stays on screen, so *Save* can try again.
   * A story without a run has the version before nowhere else, so that becomes a test run first.
   */
  async function saveRevision(target: string, files: StoryFiles, run: TestRun | null, before: string) {
    try {
      if (run === null) await runs.archive(await savedVersion(target, before, new Date()));
      await saveStoryFiles(target, files);
      const isOpen = nameRef.current === target;
      if (isOpen) await openScript(target, run?.id ?? null);
      const kept = run === null ? ' The version before is in Test runs.' : '';
      if (!isOpen || kept) setNote(`The revision is saved as "${target}".${kept}`);
    } catch (error) {
      setNote(messageOf(error));
    }
  }

  /** Draft a spec or an outline with a model, from a brief or from the script of an earlier run, log it as a new run, and show its storyboard. Nothing is saved. */
  async function draftRun(text: string, model: ModelChoice | null, kind: DraftKind, earlier?: TestRun) {
    const narrated = earlier?.narration;
    const result = await draft.run(text, model, kind, narrated);
    const origin = { kind, ...(model ? { model } : {}), ...(earlier ? { rerunOf: earlier.id } : {}), ...(narrated ? { narration: narrated } : {}) };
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

  /** Log a draft of *Draft animation*. After one that failed, the run that was active stays it: the story on screen is still the same. */
  function logAnimation(script: string, seconds: number[] | null, result: DraftOutlineResponse | Error, savedAs: string): TestRun | null {
    const model = result instanceof Error ? models.choice : { provider: result.provider, model: result.model };
    const before = runs.active?.id ?? null;
    const run = runs.start(script, outlineAttempt(new Date(), result), { kind: 'spec', ...(model ? { model } : {}), narration: { name: savedAs, seconds } });
    const drafted = result instanceof Error || !result.ok ? '' : (result.outline ?? '');
    const check = checkSpecText(drafted);
    if (check.ok !== true) runs.select(before);
    else if (run) runs.update(run.id, (current) => ({ ...current, scripts: [specAttempt(new Date(), drafted, drafted, check.script)] }));
    setSectionOpen('runs', true);
    return run;
  }

  async function showAnimation(savedAs: string, run: TestRun | null) {
    await openScript(savedAs, run?.id ?? null);
    setTab('play');
    await refreshNames();
  }

  function openRun(run: TestRun) {
    runs.select(run.id);
    storyRunRef.current = run.id;
    if (!run.narration) setBrief(run.brief);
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
      storyRunRef.current = runId;
      setName(next);
      setScriptOf(narrationText === null ? null : next);
      if (narrationText !== null) {
        followScript(next, narrationText);
        setStartSource('script');
      }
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

  async function refreshNames() {
    try {
      setNames(await fetchScriptNames());
    } catch (error) {
      setNote(messageOf(error));
    }
  }

  /** The script of the author that goes with the story to the name it is saved under, or null when there is none to copy. */
  async function wordsToCopy(): Promise<string | null> {
    const run = name === null ? runs.runs.find((item) => item.id === storyRunRef.current) : undefined;
    if (run?.narration) return run.brief;
    return hasScriptFile && saveAs !== name ? fetchIfThere(name, 'narration') : null;
  }

  async function save() {
    try {
      const words = await wordsToCopy();
      if (words !== null && !(await mayReplaceScript(saveAs, words))) return;
      if (words !== null) await saveScript(saveAs, words, 'narration');
      await saveScript(saveAs, text);
      if (outline.trim()) await saveScript(saveAs, outline, 'outline');
      if (spec.trim()) await saveScript(saveAs, spec, 'spec');
      await saveScript(saveAs, JSON.stringify(review, null, 2), 'review');
      setNames(await fetchScriptNames());
      if (words !== null) {
        setScriptOf(saveAs);
        followScript(saveAs, words);
      }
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

  const animation = useAnimationDraft({ narration, model: models.choice, onAttempt: logAnimation, onSaved: showAnimation });
  const isDrafting = animation.phase !== null;
  const isAsking = draft.busy || generation.busy || revision.busy;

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
            busy={isAsking || isDrafting}
            onOpen={openRun}
            onRerun={(run) => {
              if (!run.narration) setBrief(run.brief);
              void draftRun(run.brief, models.choice, runKind(run), run);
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
                blocked={generation.busy || isDrafting}
              />
            }
            script={
              <NarrationPanel
                narration={narration}
                story={name && spoken.length > 0 ? { name, lines: spoken } : null}
                draft={animation}
                isBlocked={isAsking}
                pictures={modelLine(models.providers, models.choice)}
              />
            }
          />
        </PanelSection>
        <PanelSection title="2 · Storyboard spec" meta={specMeta(spec)} open={open.spec} onOpenChange={(next) => setSectionOpen('spec', next)}>
          <SpecPanel
            spec={spec}
            onSpecChange={setSpec}
            onCompile={(script) => showSpecScript(script, spec, runs.active)}
            revise={{ notes: revisionNotes, busy: revision.busy || draft.busy || isDrafting, status: revision.status, onRevise: () => void reviseWithNotes() }}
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
          <ScriptFilePanel
            names={names}
            name={name}
            onOpen={(next) => void openScript(next)}
            onReload={() => void refreshNames().then(() => (name ? openScript(name) : undefined))}
            text={text}
            onTextChange={setText}
            saveAs={saveAs}
            onSaveAsChange={setSaveAs}
            canSave={saveAs !== '' && compiled.ok}
            onSave={() => void save()}
            isBusy={isDrafting}
          />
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
          <CompileIssues issues={compiled.issues} />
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

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
