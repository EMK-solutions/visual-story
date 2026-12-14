'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { parseStoryboardSpec, storyLines, type StoryScript } from '@visual-flow/story-core';
import { useSingleSound } from '../single-sound';
import { isDemoName, modelLine } from './animation-draft';
import { BriefPanel } from './BriefPanel';
import { LabStage, type LabTab } from './LabStage';
import { NarrationPanel } from './NarrationPanel';
import { StartPanel, type StartSource } from './StartPanel';
import { useAnimationDraft } from './use-animation-draft';
import { mayReplaceScript, useNarration } from './use-narration';
import { GeneratePanel, slug } from './GeneratePanel';
import { fetchScriptNames, saveScript, type DraftKind, type DraftOutlineResponse, type GenerateRequest, type GenerateResponse, type ModelChoice } from './lab-api';
import { outlineMeta, outlineTitle } from './outline-text';
import { ScriptFilePanel } from './ScriptFilePanel';
import { latestPictures, outlineAttempt, revisionAttempt, runKind, scriptAttempt, specAttempt, type ScriptAttempt, type TestRun } from './test-runs';
import { SpecPanel, checkSpecText, specMeta } from './SpecPanel';
import { TestRunsPanel } from './TestRunsPanel';
import { useModelChoice } from './use-model-choice';
import { useOutlineDraft } from './use-outline-draft';
import { useScriptGeneration } from './use-script-generation';
import { useTestRuns } from './use-test-runs';
import { EMPTY_REVIEW, reviewOfSameScenes, type StoryReview } from './review';
import { revisedStory, revisionRequest } from './revision';
import { useSpecRevision } from './use-spec-revision';
import { PanelSection } from './PanelSection';
import { useCompiled } from './use-compiled';
import { readStory, replaceStory, type StoryFiles } from './story-files';
import { scriptOfRun, wordsToCopy, type ScriptSource } from './story-script';
import { useLabSections } from './use-lab-sections';
import { useLabVoice } from './use-lab-voice';
import { useSavedVoice } from './use-saved-voice';
import { VoicePanel } from './VoicePanel';

const RECORDING_HOLD = 'Transcribe or discard the recording in 4 · Voice first. The draft opens its story, and the recording would be lost.';
const DROP_SPEC_QUESTION = 'The storyboard spec has edits that are not saved. Put a generated script in the place of this story? The edits are then lost.';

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
  const [isRevising, setIsRevising] = useState(false);
  const [isRecordingUnsaved, setIsRecordingUnsaved] = useState(false);
  const [outline, setOutline] = useState('');
  const [spec, setSpec] = useState('');
  const [draftKind, setDraftKind] = useState<DraftKind>('spec');
  const [review, setReview] = useState<StoryReview>(EMPTY_REVIEW);
  const [tab, setTab] = useState<LabTab>('storyboard');
  const [saveAs, setSaveAs] = useState('');
  const [note, setNote] = useState<string | null>(null);
  const { open, setSectionOpen, voiceSectionRef, openVoiceSection } = useLabSections();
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
  const unsavedSpecRef = useRef(unsavedSpec);
  useEffect(() => {
    nameRef.current = name;
    sourceRef.current = source;
    unsavedSpecRef.current = unsavedSpec;
  });
  const spoken = useMemo(() => (lines ?? []).map((line) => line.text).filter((line) => line.trim() !== ''), [lines]);
  const labVoice = useLabVoice(compiled.ok ? compiled.project : null, savedVoice);
  const parsedSpec = useMemo(() => parseStoryboardSpec(spec), [spec]);
  const revisionNotes = parsedSpec.ok ? revisionRequest(review, parsedSpec.spec).notes.length : 0;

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

  /** The spec of a story with a script, when it is neither in the files of the story nor in its run. */
  function unsavedSpec(): string | null {
    if (source === null || spec.trim() === '') return null;
    const run = storyRun();
    const saved = name !== null ? inFiles.spec : run && (latestPictures(run)?.outline ?? run.outline.text);
    return saved?.trim() === spec.trim() ? null : spec;
  }

  /** Generate, show, and log the attempt on the run when it was made from an outline. Asks before it empties a spec that is not saved, also one edited meanwhile. */
  async function generateScript(request: GenerateRequest, suggested: string, trigger: ScriptAttempt['trigger'], run: TestRun | null) {
    const dropped = unsavedSpecRef.current();
    if (dropped !== null && !window.confirm(DROP_SPEC_QUESTION)) return;
    const result = await generation.run(request, run?.model ?? models.choice);
    const edited = unsavedSpecRef.current();
    const hasScript = !(result instanceof Error) && result.script != null;
    if (!hasScript || edited === null || edited === dropped || window.confirm(DROP_SPEC_QUESTION)) showScript(result, suggested);
    if (!run || !('outline' in request)) return;
    const attempt = scriptAttempt(new Date(), { trigger, outline: request.outline, drafted: run.outline.text }, result);
    runs.update(run.id, (current) => ({ ...current, scripts: [...current.scripts, attempt], review: EMPTY_REVIEW }));
  }

  /** Show the story of a spec as a new one, and log it on the run it belongs to. */
  function showSpecScript(script: StoryScript, specText: string, run: TestRun | null, words = scriptOfRun(run)) {
    startStory(run, words);
    setSaveAs(slug(outlineTitle(specText)));
    showPictures(script);
    logCompiled(script, specText, run, EMPTY_REVIEW);
  }

  /** *Show storyboard*. A story with a script stays the one that is open, not saved until the author says so. The review stays for every scene that is still the same. */
  function showEditedSpec(script: StoryScript) {
    const isSame = compiled.ok && JSON.stringify(compiled.script) === JSON.stringify(script);
    const kept = isSame ? review : reviewOfSameScenes(review, script);
    const run = storyRun();
    if (source === null) startStory(run, scriptOfRun(run));
    if (source === null || name === null || isDemoName(name)) setSaveAs(slug(outlineTitle(spec)));
    if (isSame) {
      openingRef.current = null;
      setTab('storyboard');
    } else showPictures(script, kept);
    logCompiled(script, spec, run, kept);
  }

  function logCompiled(script: StoryScript, specText: string, run: TestRun | null, kept: StoryReview) {
    if (run && runKind(run) === 'spec') {
      const attempt = specAttempt(new Date(), specText, run.outline.text, script);
      runs.update(run.id, (current) => ({ ...current, scripts: [...current.scripts, attempt], review: kept }));
    }
  }

  /** Send the storyboard's notes to the model; show the revised spec with the approvals it kept, and log it on the run of the story. A story with a script keeps its words, and its name unless it is a demo: nothing is saved under that unasked. */
  async function reviseWithNotes() {
    if (!parsedSpec.ok) return;
    const before = parsedSpec.spec;
    const visit = visitRef.current;
    const savedAs = source !== null && name !== null && !isDemoName(name) ? name : null;
    const run = storyRun();
    const words = source ?? scriptOfRun(run);
    const keepWords = words !== null;
    const request = { spec, ...revisionRequest(review, before), ...(run?.feedback.trim() ? { feedback: run.feedback } : {}), ...(keepWords ? { keepWords } : {}) };
    const result = await revision.run(request, run?.model ?? models.choice);
    const revised = revisedStory(result, review, before);
    // Another story may be open by now: the revision is then saved or in its run, and not shown.
    const isOpen = savedAs === null ? visitRef.current === visit : nameRef.current === savedAs;
    if (revised && !isOpen && savedAs === null) setNote(`The revision is ${run ? 'in Test runs' : 'not kept'}: another story was opened meanwhile.`);
    if (revised && isOpen) {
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

  /** Save the revised story under its name and open it again, with its run. When that fails it stays on screen, so *Save* can try again. */
  async function saveRevision(target: string, files: StoryFiles, run: TestRun | null, before: string) {
    try {
      const isArchived = await replaceStory(target, files, run, before, runs);
      const isOpen = nameRef.current === target;
      if (isOpen) await openScript(target, run?.id ?? null);
      if (!isOpen || isArchived) setNote(`The revision is saved as "${target}".${isArchived ? ' The version before is in Test runs.' : ''}`);
    } catch (error) {
      setNote(messageOf(error));
    }
  }

  /** Until the new version is saved and open, nothing can be edited: the edit would be lost. */
  async function revise() {
    setIsRevising(true);
    await reviseWithNotes().finally(() => setIsRevising(false));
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

  useSingleSound();

  const selectRun = runs.select;
  const followScript = narration.follow;
  /** Opens a saved story; answers whether it is on screen now. */
  const openScript = useCallback(async (next: string, runId: string | null = null): Promise<boolean> => {
    openingRef.current = next;
    try {
      const story = await readStory(next);
      // Name and text change together, so nothing (a recording, an approval) is saved under the name of another story.
      if (openingRef.current !== next) return false;
      visitRef.current += 1;
      selectRun(runId);
      storyRunRef.current = runId;
      setName(next);
      setKnownScript(story.narration === null ? null : { kind: 'file', name: next });
      if (story.narration !== null) {
        followScript(next, story.narration);
        setStartSource('script');
      }
      setSaveAs(next);
      setText(story.script);
      setOutline(story.outline);
      setSpec(story.spec);
      setInFiles({ text: story.script, spec: story.spec });
      setReview(story.review);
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
  const isAsking = draft.busy || generation.busy || isRevising;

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
            isLocked={isRevising}
            revise={{ notes: revisionNotes, busy: isRevising || draft.busy || isDrafting, status: revision.status, onRevise: () => void revise() }}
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
            isLocked={isRevising}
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
        isLocked={isRevising}
      />
    </main>
  );
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
