'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { parseStoryboardSpec, storyLines, type StoryScript } from '@visual-flow/story-core';
import { pauseOtherSounds } from '../single-sound';
import { isDemoName, modelLine } from './animation-draft';
import { BriefPanel } from './BriefPanel';
import { LabStage, type LabTab } from './LabStage';
import { NarrationPanel } from './NarrationPanel';
import { StartPanel, type StartSource } from './StartPanel';
import { useAnimationDraft } from './use-animation-draft';
import { mayReplaceScript, useNarration } from './use-narration';
import { GeneratePanel, slug, type GenerateSectionKey } from './GeneratePanel';
import { fetchIfThere, fetchScript, fetchScriptNames, saveScript, type DraftKind, type DraftOutlineResponse, type GenerateRequest, type GenerateResponse, type ModelChoice } from './lab-api';
import { outlineMeta, outlineTitle } from './outline-text';
import { ScriptFilePanel } from './ScriptFilePanel';
import { latestPictures, outlineAttempt, revisionAttempt, runKind, scriptAttempt, specAttempt, type ScriptAttempt, type TestRun } from './test-runs';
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
import { useCompiled } from './use-compiled';
import { holdsVersion, savedVersion, saveStoryFiles, type StoryFiles } from './story-files';
import { scriptOfRun, wordsToCopy, type ScriptSource } from './story-script';
import { useLabVoice } from './use-lab-voice';
import { useSavedVoice } from './use-saved-voice';
import { VoicePanel } from './VoicePanel';

type SectionKey = 'runs' | 'describe' | 'spec' | GenerateSectionKey | 'script' | 'voice';

const RECORDING_HOLD = 'Transcribe or discard the recording in 4 · Voice first. The draft opens its story, and the recording would be lost.';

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
  /** Counts the stories shown one after the other. An edit or a save of the same one does not count. */
  const visitRef = useRef(0);
  /** The script the author wrote for the story on screen, where one is known from opening it. */
  const [knownScript, setKnownScript] = useState<ScriptSource | null>(null);
  /** The run that holds the story on screen; null for one that was opened from its files. Another run can be the active one, such as a draft that failed. */
  const storyRunRef = useRef<string | null>(null);
  const [text, setText] = useState('');
  /** Pictures and spec of the open story as they are in its files. */
  const [inFiles, setInFiles] = useState({ text: '', spec: '' });
  const [isRecordingUnsaved, setIsRecordingUnsaved] = useState(false);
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
  /** The author wrote the words of the story on screen: an edit or a revision keeps them, and the story with its voice. */
  const source: ScriptSource | null = knownScript ?? (name !== null && narration.saved.includes(name) ? { kind: 'file', name } : null);
  const arePicturesChanged = source !== null && name !== null && text.trim() !== inFiles.text.trim();
  const isChanged = arePicturesChanged || (source !== null && name !== null && spec.trim() !== inFiles.spec.trim());
  /** The story that is open now, for an answer that arrives later. */
  const nameRef = useRef(name);
  const sourceRef = useRef(source);
  useEffect(() => {
    nameRef.current = name;
    sourceRef.current = source;
  });
  const spoken = useMemo(() => (lines ?? []).map((line) => line.text).filter((line) => line.trim() !== ''), [lines]);
  const labVoice = useLabVoice(compiled.ok ? compiled.project : null, savedVoice);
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
    showPictures(result.script);
    startStory(null, null);
    // The spec of the story before would keep the author's words without knowing it.
    if (sourceRef.current !== null) setSpec('');
    setSaveAs(suggested);
  }

  /** Another story comes on screen, without a name. */
  function startStory(run: TestRun | null, script: ScriptSource | null) {
    visitRef.current += 1;
    storyRunRef.current = run?.id ?? null;
    setKnownScript(script);
    setName(null);
  }

  function showPictures(script: unknown, kept: StoryReview = EMPTY_REVIEW) {
    setText(script == null ? '' : JSON.stringify(script, null, 2));
    openingRef.current = null;
    setReview(kept);
    setTab('storyboard');
  }

  /** The run that holds the story on screen. Without a script of the author that is the active one. */
  const storyRun = (): TestRun | null => (source === null ? runs.active : (runs.runs.find((run) => run.id === storyRunRef.current) ?? null));

  /** Generate, show, and log the attempt on the run when it was made from an outline. */
  async function generateScript(request: GenerateRequest, suggested: string, trigger: ScriptAttempt['trigger'], run: TestRun | null) {
    const result = await generation.run(request, run?.model ?? models.choice);
    showScript(result, suggested);
    if (!run || !('outline' in request)) return;
    const attempt = scriptAttempt(new Date(), { trigger, outline: request.outline, drafted: run.outline.text }, result);
    runs.update(run.id, (current) => ({ ...current, scripts: [...current.scripts, attempt], review: EMPTY_REVIEW }));
  }

  /** Show the story of a spec as a new one, and log it on the run it belongs to. */
  function showSpecScript(script: StoryScript, specText: string, run: TestRun | null, words = scriptOfRun(run)) {
    startStory(run, words);
    setSaveAs(slug(outlineTitle(specText)));
    showCompiled(script, specText, run);
  }

  /** *Show storyboard*. A story with a script stays the one that is open, not saved until the author says so. */
  function showEditedSpec(script: StoryScript) {
    if (source === null) return showSpecScript(script, spec, runs.active);
    if (name === null || isDemoName(name)) setSaveAs(slug(outlineTitle(spec)));
    showCompiled(script, spec, storyRun());
  }

  function showCompiled(script: StoryScript, specText: string, run: TestRun | null) {
    showPictures(script);
    if (run && runKind(run) === 'spec') {
      const attempt = specAttempt(new Date(), specText, run.outline.text, script);
      runs.update(run.id, (current) => ({ ...current, scripts: [...current.scripts, attempt], review: EMPTY_REVIEW }));
    }
  }

  /** Send the storyboard's notes to the model; show the revised spec with the approvals it kept, and log it on the run of the story. A story with a script keeps its words, and its name unless it is a demo: nothing is saved under that unasked. */
  async function reviseWithNotes() {
    if (!parsedSpec.ok) return;
    const before = parsedSpec.spec;
    const savedAs = source !== null && name !== null && !isDemoName(name) ? name : null;
    const run = storyRun();
    const words = source ?? scriptOfRun(run);
    const keepWords = words !== null;
    const request = { spec, ...revisionRequest(review, before), ...(run?.feedback.trim() ? { feedback: run.feedback } : {}), ...(keepWords ? { keepWords } : {}) };
    const result = await revision.run(request, run?.model ?? models.choice);
    const revised = revisedStory(result, review, before);
    // Another story may be open by now: the revision is then saved, and not shown.
    if (revised && (savedAs === null || nameRef.current === savedAs)) {
      setSpec(revised.spec);
      startStory(run, words);
      setName(savedAs);
      showPictures(revised.script, revised.review);
    }
    if (run) {
      const attempt = revisionAttempt(new Date(), request, result, revised?.script ?? null);
      runs.update(run.id, (current) => ({ ...current, scripts: [...current.scripts, attempt], ...(revised ? { review: revised.review } : {}) }));
    }
    if (revised && savedAs !== null) await saveRevision(savedAs, { ...revised, script: JSON.stringify(revised.script, null, 2) }, run, spec);
  }

  /**
   * Save the revised story under its name and open it again, with its run. When that fails it stays on screen, so *Save* can try again.
   * The files as they are on disk become a test run first, unless they are the latest version of its run.
   */
  async function saveRevision(target: string, files: StoryFiles, run: TestRun | null, before: string) {
    try {
      const version = await savedVersion(target, before, new Date());
      const isInRun = run !== null && holdsVersion(run, version);
      if (!isInRun) await runs.archive(version);
      await saveStoryFiles(target, files);
      const isOpen = nameRef.current === target;
      if (isOpen) await openScript(target, run?.id ?? null);
      const kept = !isInRun ? ' The version before is in Test runs.' : '';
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
      const check = checkSpecText(result.outline);
      // Its spec must not be taken for that of a story with a script, which stays on screen.
      if (check.ok !== true && sourceRef.current !== null) {
        setNote('The draft has issues, so the open story stays on screen. Click the run in Test runs to see the draft.');
        return;
      }
      setSpec(result.outline);
      setSectionOpen('spec', true);
      if (check.ok === true) showSpecScript(check.script, result.outline, run, narrated ? { kind: 'run', text } : null);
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
    const isOpen = await openScript(savedAs, run?.id ?? null);
    if (isOpen && openingRef.current === savedAs) setTab('play');
    await refreshNames();
  }

  /** Shows the latest pictures of a run with the spec they were made from. */
  function openRun(run: TestRun) {
    const latest = latestPictures(run);
    const isSpec = runKind(run) === 'spec';
    const specText = isSpec ? (latest?.outline ?? run.outline.text ?? '') : '';
    runs.select(run.id);
    startStory(run, scriptOfRun(run));
    if (!run.narration) setBrief(run.brief);
    setSpec(specText);
    if (!isSpec) setOutline(run.outline.text ?? '');
    showPictures(latest?.script, run.review);
    setSaveAs(slug(outlineTitle(specText || (run.outline.text ?? run.brief))));
  }

  // The recording in the panel and the one of the story: the one that starts last is heard.
  useEffect(() => {
    const onPlay = (event: Event) => pauseOtherSounds(document, event.target);
    document.addEventListener('play', onPlay, true);
    return () => document.removeEventListener('play', onPlay, true);
  }, []);

  const selectRun = runs.select;
  const followScript = narration.follow;
  /** Opens a saved story; answers whether it is on screen now. Any file that can't be read stops it: without its script, its words would not be kept. */
  const openScript = useCallback(async (next: string, runId: string | null = null): Promise<boolean> => {
    openingRef.current = next;
    try {
      const [script, outlineText, specText, reviewText, narrationText] = await Promise.all([
        fetchScript(next),
        fetchIfThere(next, 'outline'),
        fetchIfThere(next, 'spec'),
        fetchIfThere(next, 'review'),
        fetchIfThere(next, 'narration'),
      ]);
      // Name and text change together, so nothing (a recording, an approval) is saved under the name of another story.
      if (openingRef.current !== next) return false;
      visitRef.current += 1;
      selectRun(runId);
      storyRunRef.current = runId;
      setName(next);
      setKnownScript(narrationText === null ? null : { kind: 'file', name: next });
      if (narrationText !== null) {
        followScript(next, narrationText);
        setStartSource('script');
      }
      setSaveAs(next);
      setText(script);
      setOutline(outlineText ?? '');
      setSpec(specText ?? '');
      setInFiles({ text: script, spec: specText ?? '' });
      setReview(parseReview(reviewText));
      setNote(null);
      window.history.replaceState(null, '', `/lab?script=${encodeURIComponent(next)}`);
      return true;
    } catch (error) {
      setNote(messageOf(error));
      return false;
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

  async function save() {
    const visit = visitRef.current;
    try {
      const words = await wordsToCopy(source, saveAs);
      if (words !== null && !(await mayReplaceScript(saveAs, words))) return;
      if (words !== null) await saveScript(saveAs, words, 'narration');
      await saveScript(saveAs, text);
      if (outline.trim()) await saveScript(saveAs, outline, 'outline');
      if (spec.trim()) await saveScript(saveAs, spec, 'spec');
      await saveScript(saveAs, JSON.stringify(review, null, 2), 'review');
      setNames(await fetchScriptNames());
      // Another story may have been opened meanwhile; it keeps its own name.
      if (visitRef.current === visit) {
        if (words !== null) followScript(saveAs, words);
        setKnownScript(words !== null || (source?.kind === 'file' && source.name === saveAs) ? { kind: 'file', name: saveAs } : null);
        setInFiles({ text, spec });
        setName(saveAs);
      }
      const extras = [outline.trim() ? 'outline' : '', spec.trim() ? 'spec' : ''].filter(Boolean).join(' and ');
      setNote(`Saved apps/story/scripts/${saveAs}.script.json${extras ? ` with its ${extras}` : ''}`);
    } catch (error) {
      setNote(messageOf(error));
    }
  }

  async function reviewChanged(next: StoryReview) {
    setReview(next);
    const run = storyRun();
    if (run) runs.update(run.id, (current) => ({ ...current, review: next }));
    // The file holds the review of the saved pictures, not of others.
    if (!name || arePicturesChanged) {
      if (run) return;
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
                hold={isRecordingUnsaved ? RECORDING_HOLD : null}
                pictures={modelLine(models.providers, models.choice)}
              />
            }
          />
        </PanelSection>
        <PanelSection title="2 · Storyboard spec" meta={specMeta(spec)} open={open.spec} onOpenChange={(next) => setSectionOpen('spec', next)}>
          <SpecPanel
            spec={spec}
            onSpecChange={setSpec}
            onCompile={showEditedSpec}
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
          meta={name === null ? (text.trim() ? 'unsaved' : undefined) : isChanged ? `${name} · not saved` : name}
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
          <VoicePanel
            key={name ?? ''}
            name={name}
            lines={lines}
            saved={savedVoice}
            open={open.voice}
            onOpenChange={(next) => setSectionOpen('voice', next)}
            isDrafting={isDrafting}
            onUnsavedChange={setIsRecordingUnsaved}
          />
        </div>
        {note ? <p className="text-xs text-slate-600">{note}</p> : null}
      </aside>
      <LabStage
        name={name}
        compiled={compiled}
        lines={lines ?? []}
        savedVoice={savedVoice}
        labVoice={labVoice}
        tab={tab}
        onTabChange={setTab}
        review={review}
        onReview={(next) => void reviewChanged(next)}
        onOpenVoice={openVoiceSection}
      />
    </main>
  );
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
