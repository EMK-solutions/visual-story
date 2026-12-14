import { draftShapeIssues, specDraftSchema, toSpec } from '../spec-draft';
import { LINE_BREAK as SPEECH_BREAK } from '../speech';
import { bodyItems, formatStoryboardSpec, parseStoryboardSpec, specLabel, type SpecItem, type SpecKeySnapshot, type StoryboardSpec } from '../storyboard-spec';
import { compileStoryboardSpec } from './from-spec';
import { stripFence, type ChatFn, type ChatMessage } from './generate';
import { withSpotlightLeads, withoutSpotlightLayouts } from './features/highlight';
import { withDatesAsCaptions } from './spec-dates';
import { rowCards } from './row-cards';
import { draftHints, withoutOddIcon } from './spec-hints';
import { withDefaultLines, withJoinedLines, withKeptCorners, withLargerAlone, withMarkedCards, withOneList, withOneMark, withTidyFeatures, withoutIdleFields } from './spec-tidy';

/**
 * Brief → storyboard spec. The model answers in JSON, so it never has to get the
 * text syntax right; the accepted draft is shown as spec text. A draft is
 * accepted only when it compiles: the check runs the same compiler the lab does.
 */

export interface GenerateSpecOptions {
  brief: string;
  /** The storyboard spec guide, sent as the system prompt. */
  guide: string;
  chat: ChatFn;
  maxAttempts?: number;
  isKnownIcon?: (icon: string) => boolean;
}

export interface GenerateSpecResult {
  ok: boolean;
  attempts: number;
  spec?: StoryboardSpec;
  /** The last draft as spec text, when it had the right shape; null otherwise. */
  text: string | null;
  issues: string[];
  /** The issues of each failed attempt, in order. */
  attemptIssues: string[][];
}

const DEFAULT_ATTEMPTS = 3;

export async function generateStoryboardSpec(options: GenerateSpecOptions): Promise<GenerateSpecResult> {
  const maxAttempts = Math.max(1, options.maxAttempts ?? DEFAULT_ATTEMPTS);
  const messages: ChatMessage[] = [
    { role: 'system', content: options.guide },
    { role: 'user', content: `Brief:\n${options.brief.trim()}` },
  ];
  let last: GenerateSpecResult = { ok: false, attempts: 0, text: null, issues: ['The model was not called'], attemptIssues: [] };
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    const reply = await options.chat(messages);
    const checked = checkSpecDraft(reply, options.isKnownIcon, 'draft', options.brief);
    // Hints are told once: the same answer again stands, so a hint never refuses a draft for good.
    const found = [...checked.issues, ...(checked.spec && attempt === 1 && maxAttempts > 1 ? draftHints(checked.spec, options.brief) : [])];
    const isOk = checked.ok && found.length === 0;
    last = { ...checked, ok: isOk, issues: found, attempts: attempt, attemptIssues: isOk ? last.attemptIssues : [...last.attemptIssues, found] };
    if (last.ok) return last;
    messages.push(
      { role: 'assistant', content: reply },
      {
        role: 'user',
        content: `That storyboard spec has issues:\n${last.issues.map((issue) => `- ${issue}`).join('\n')}\nFix only what these messages name, and return the whole corrected spec as JSON.`,
      },
    );
  }
  return last;
}

/**
 * Parse the reply, check its shape, render it as spec text, and compile it. In a
 * new draft, fields that do nothing go without a word; in a `revision` one may be
 * an attempt at a note, so the model hears about it. The `layout` of a highlight goes
 * in both: a reply has to name one, so it cannot leave it out. `brief`: what a draft was
 * made from; without it a tidy that depends on its words does nothing. A draft whose default
 * icons over labels leave no room later gets cards there (`rowCards`).
 */
export function checkSpecDraft(reply: string, isKnownIcon?: (icon: string) => boolean, kind: 'draft' | 'revision' = 'draft', brief?: string): Omit<GenerateSpecResult, 'attempts' | 'attemptIssues'> {
  let json: unknown;
  try {
    json = JSON.parse(stripFence(reply));
  } catch {
    return { ok: false, text: null, issues: ['The reply is not valid JSON. Return one JSON object and nothing else.'] };
  }
  const shape = specDraftSchema.safeParse(json);
  if (!shape.success) {
    return { ok: false, text: null, issues: draftShapeIssues(shape.error) };
  }
  const written = toSpec(shape.data);
  const spec = withDefaultLines(kind === 'draft' ? withoutSlips(written, brief) : withLargerAlone(withoutSpotlightLayouts(written)));
  return checkWrittenSpec(spec, { ...(isKnownIcon ? { isKnownIcon } : {}), kind, hasBreaks: kind === 'revision' });
}

export interface WrittenSpecOptions {
  isKnownIcon?: (icon: string) => boolean;
  kind: 'draft' | 'revision';
  /** Say lines may have line breaks: the picture stays while the next part is said. */
  hasBreaks: boolean;
}

/** The second half of the check: the tidied spec as text, read again and compiled. Also for a draft from a given script (`check-narration.ts`). */
export function checkWrittenSpec(spec: StoryboardSpec, { isKnownIcon, kind, hasBreaks }: WrittenSpecOptions): Omit<GenerateSpecResult, 'attempts' | 'attemptIssues'> {
  const text = formatStoryboardSpec(spec);
  const syntax = syntaxIssues(spec, hasBreaks);
  if (syntax.length > 0) return { ok: false, text, issues: syntax };
  const reread = parseStoryboardSpec(text);
  if (!reread.ok) return { ok: false, text, issues: reread.issues };
  const options = isKnownIcon ? { isKnownIcon } : {};
  const compiled = compileStoryboardSpec(reread.spec, options);
  if (compiled.ok) return { ok: true, spec: reread.spec, text, issues: [] };
  // A revision is told instead: the picture may be approved (`withRoomAdvice` in revise-spec.ts).
  const roomy = kind === 'draft' ? rowCards(reread.spec, compiled.issues, { issuesOf: (each) => compileStoryboardSpec(each, options).issues }) : undefined;
  return roomy ? { ok: true, spec: roomy.spec, text: formatStoryboardSpec(roomy.spec), issues: [] } : { ok: false, text, issues: compiled.issues };
}

/** A new draft without the slips that need no second try. */
export function withoutSlips(written: StoryboardSpec, brief?: string): StoryboardSpec {
  const listed = withOneList(written);
  const dated = withDatesAsCaptions(listed);
  if (dated === listed) return withoutFieldSlips(listed, brief);
  // A milestone may be too long for a label: then the dates stay where they are.
  const tidy = withoutFieldSlips(dated, brief);
  return compileStoryboardSpec(withDefaultLines(tidy)).ok ? tidy : withoutFieldSlips(listed, brief);
}

function withoutFieldSlips(written: StoryboardSpec, brief?: string): StoryboardSpec {
  const marked = withOneMark(written);
  const tidy = withKeptCorners(withMarkedCards(withTidyFeatures(brief === undefined ? marked : withoutOddIcon(marked, brief))));
  return withJoinedLines(withSpotlightLeads(withoutIdleFields(tidy), tidy));
}

/** What the spec text cannot hold: a line break in a name, a label or a caption, and a double quote there. A new draft from a brief has no line break in a say line either: the model knows no way to mean one, and a revision only keeps those there are. */
function syntaxIssues(spec: StoryboardSpec, hasBreaks: boolean): string[] {
  return [
    ...nameIssues('title', spec.title),
    ...spec.scenes.flatMap((scene, sceneIndex) => [
      ...nameIssues(`scene ${sceneIndex + 1} title`, scene.title),
      ...scene.snapshots.flatMap((snapshot, index) => snapshotIssues(specLabel(sceneIndex, index), snapshot, hasBreaks)),
    ]),
  ];
}

function snapshotIssues(label: string, snapshot: SpecKeySnapshot, hasBreaks: boolean): string[] {
  const body = [...bodyItems(snapshot), ...snapshot.items];
  const items: SpecItem[] = [...(snapshot.title ?? []), ...(snapshot.main ? [snapshot.main] : []), ...(snapshot.headers ?? []), ...body.flatMap((item) => [item, ...(item.subItems ?? [])])];
  return [
    ...nameIssues(`${label} name`, snapshot.name ?? ''),
    ...(snapshot.via?.move === 'zoom' ? nameIssues(label, snapshot.via.into) : []),
    ...[...new Set(items.map((item) => item.label))].flatMap((each) => nameIssues(label, each)),
    ...[...new Set(items.flatMap(({ caption }) => caption ?? []))].flatMap((caption) => captionIssues(label, caption)),
    ...snapshot.say.flatMap((line, index) => (!hasBreaks && SPEECH_BREAK.test(line) ? [`${label}: say line ${index + 1} has a line break; write it as one line`] : [])),
  ];
}

const LINE_BREAK = /[\r\n]/;

function captionIssues(where: string, caption: string): string[] {
  const shown = caption.replace(/\s+/g, ' ');
  if (LINE_BREAK.test(caption)) return [`${where}: the caption "${shown}" has a line break; write it as one line`];
  return caption.includes('"') ? [`${where}: the caption ${shown} has a double quote; leave it out`] : [];
}

function nameIssues(where: string, value: string): string[] {
  const shown = value.replace(/\s+/g, ' ');
  if (LINE_BREAK.test(value)) return [`${where}: "${shown}" has a line break; write it as one line, with a second line of text as its caption`];
  return value.includes('"') ? [`${where}: ${shown} has a double quote; leave it out`] : [];
}
