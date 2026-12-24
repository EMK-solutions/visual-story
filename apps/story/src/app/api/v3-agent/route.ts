import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import type { ChatMessage, FreeSegment, Project } from '@visual-flow/story-core';
import { guideSettingsField, layoutFault, retryNote, scenesField, scenesInOrder } from '@/lib/server/agent-fields';
import { chooseModel, modelErrorResponse, modelField, modelReport } from '@/lib/server/agent-model';
import { devOnly } from '@/lib/server/dev-only';
import { guideVersion } from '@/lib/server/guide';
import { isKnownIcon } from '@/lib/server/icons';
import { DEFAULT_GUIDE_SETTINGS } from '@/lib/server/mixed-guide';
import { drawnScenes, layoutRequest } from '@/lib/server/layout-request';
import { createChat } from '@/lib/server/models';
import { usageMeter } from '@/lib/server/usage/request-meter';
import { givenLayoutError } from '@/lib/server/storyboard-run';
import { loadV3Guide, v3ScriptRequest } from '@/lib/server/v3-guide';
import { checkV3Answer } from '@/lib/server/v3-story';
import { layoutOfWords, storyLayoutSchema } from '@/lib/story-format';

/**
 * A spec v3 story from a script (FA P6.2b). `model`: the model writes it, up to three times in one chat, a
 * retry note after each faulty answer. `prompt`: the system prompt and the user message, no model call.
 * `answers`: answers written elsewhere (an agent), checked in order, with the retry note for the next round.
 */

const MAX_ATTEMPTS = 3;
const MAX_SEGMENTS = 80;
const MODES = ['model', 'prompt', 'answers'] as const;
const STORY_ID = 'v3-story';

const body = z.strictObject({
  /** The script's segments, in order; their words are spoken as they are. */
  segments: z.array(z.string().trim().min(1).max(600)).min(1).max(MAX_SEGMENTS),
  model: modelField,
  /** The author's expected style, in a few words. */
  style: z.string().trim().min(1).max(400).optional(),
  guide: guideSettingsField,
  scenes: scenesField,
  /** The shape and where a speaker is seen in the segments; without scenes, nowhere. */
  layout: storyLayoutSchema.optional(),
  mode: z.enum(MODES).default('model'),
  /** Only and always with mode `answers`: the answers of the rounds so far, in order. */
  answers: z.array(z.string().min(2).max(400000)).min(1).max(MAX_ATTEMPTS).optional(),
  /** Only and always with mode `answers`: the model that wrote them. */
  source: z.string().trim().min(1).max(80).optional(),
});

/** Loose: a v3 answer is too varied for a strict schema. Open, so providers fall back to JSON mode. */
const V3_SCHEMA: Record<string, unknown> = {
  type: 'object',
  properties: { title: { type: 'string' }, elements: { type: 'array' }, snapshots: { type: 'array' }, transitions: { type: 'array' }, scenes: { type: 'array' } },
  required: ['elements', 'snapshots', 'scenes'],
  additionalProperties: true,
};

interface AttemptReport {
  seconds: number;
  answerChars: number;
  faults: string[];
}

/** The body, its layout as a run keeps it (`layoutOfWords`). */
type Body = z.infer<typeof body>;

const badRequest = (error: string) => NextResponse.json({ error }, { status: 400 });
const GUIDE_ERROR = 'The guide could not be loaded.';
/** The guide failed to load: no details, they stay in the server. */
const guideFailed = () => NextResponse.json({ error: GUIDE_ERROR }, { status: 500 });

/** GET: no model call; says only that the route is there. */
export async function GET() {
  const blocked = devOnly();
  return blocked ?? NextResponse.json({ ok: true, modes: MODES });
}

/** The guide and the user message of a run. */
async function prompt(data: Body): Promise<{ system: string; user: string; version: string }> {
  const system = await loadV3Guide({ ...DEFAULT_GUIDE_SETTINGS, ...data.guide }, data.layout);
  const scenes = data.scenes ?? [];
  const script = v3ScriptRequest(data.segments, data.style, drawnScenes(scenes, data.layout));
  const user = data.layout === undefined ? script : `${script}\n\n${layoutRequest(data.layout, scenes, 'animated')}`;
  return { system, user, version: guideVersion(system) };
}

/** The prompt of a run, or null when the guide or a part of it could not be loaded. */
async function promptOrNull(data: Body): Promise<Awaited<ReturnType<typeof prompt>> | null> {
  return prompt(data).catch(() => null);
}

/** One answer checked as a v3 story, with its report. */
function check(answer: string, data: Body, segments: readonly FreeSegment[], seconds: number): { report: AttemptReport; project: Project | null } {
  const { project, faults } = checkV3Answer(answer, segments, STORY_ID, { scenes: data.scenes ?? [], isKnownIcon, ...(data.guide?.theme ? { theme: data.guide.theme } : {}), ...(data.layout ? { layout: data.layout } : {}) });
  return { report: { seconds, answerChars: answer.length, faults }, project };
}

/** Mode `answers`: no model call; each answer in order, and the note for the next round when not done. */
async function checkAnswers(data: Body, answers: readonly string[], source: string, segments: readonly FreeSegment[]) {
  const loaded = await promptOrNull(data);
  if (loaded === null) return guideFailed();
  const { version } = loaded;
  const attempts: AttemptReport[] = [];
  let project: Project | null = null;
  let projectAttempt: number | null = null;
  let projectAnswer = '';
  for (const answer of answers) {
    const checked = check(answer, data, segments, 0);
    attempts.push(checked.report);
    if (checked.project !== null) [project, projectAttempt, projectAnswer] = [checked.project, attempts.length, answer];
  }
  const faults = attempts.at(-1)?.faults ?? [];
  const done = faults.length === 0 || attempts.length >= MAX_ATTEMPTS;
  return NextResponse.json({
    ok: faults.length === 0,
    done,
    guideVersion: version,
    attempts,
    project,
    projectAttempt,
    projectAnswer,
    answer: answers.at(-1) ?? '',
    provider: 'agent',
    model: source,
    usage: null,
    costUsd: null,
    seconds: 0,
    ...(done ? {} : { next: retryNote(faults) }),
  });
}

/** Mode `model`: up to three answers in one chat, a retry note after each faulty one. */
async function askModel(data: Body, segments: readonly FreeSegment[]) {
  const choice = chooseModel(data.model);
  if (choice instanceof NextResponse) return choice;
  const started = Date.now();
  const loaded = await promptOrNull(data);
  if (loaded === null) return guideFailed();
  const { system, user, version } = loaded;
  const meter = await usageMeter();
  if (meter instanceof NextResponse) return meter;
  try {
    const { chat, usage } = createChat(choice, V3_SCHEMA, meter);
    const messages: ChatMessage[] = [
      { role: 'system', content: system },
      { role: 'user', content: user },
    ];
    const attempts: AttemptReport[] = [];
    let project: Project | null = null;
    let projectAttempt: number | null = null;
    let projectAnswer = '';
    let answer = '';
    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
      const attemptStarted = Date.now();
      answer = await chat(messages);
      const checked = check(answer, data, segments, Math.round((Date.now() - attemptStarted) / 100) / 10);
      attempts.push(checked.report);
      if (checked.project !== null) [project, projectAttempt, projectAnswer] = [checked.project, attempt, answer];
      if (checked.report.faults.length === 0) break;
      if (attempt < MAX_ATTEMPTS) messages.push({ role: 'assistant', content: answer }, { role: 'user', content: retryNote(checked.report.faults) });
    }
    const ok = attempts.at(-1)?.faults.length === 0;
    return NextResponse.json({ ok, done: true, guideVersion: version, attempts, project, projectAttempt, projectAnswer, answer, ...modelReport(choice, usage, started) });
  } catch (error) {
    return modelErrorResponse(error, choice);
  }
}

/** POST `{ segments, mode, … }`: see the modes above. */
export async function POST(request: NextRequest) {
  const blocked = devOnly();
  if (blocked) return blocked;
  const parsed = body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return badRequest(layoutFault(parsed.error) ?? 'Send 1 to 80 segments of words');
  const { layout } = parsed.data;
  const data: Body = { ...parsed.data, layout: layout && layoutOfWords(layout, parsed.data.segments.length) };
  if (!scenesInOrder(data.scenes ?? [], data.segments.length)) return badRequest('The scenes must take the segments in order, from the first to the last.');
  const layoutError = givenLayoutError(layout, data.segments.length, data.scenes ?? []);
  if (layoutError !== null) return badRequest(layoutError);
  const isAnswers = data.mode === 'answers';
  if (isAnswers !== (data.answers !== undefined) || isAnswers !== (data.source !== undefined)) {
    return badRequest('Mode "answers" takes "answers" and "source"; the other modes take neither.');
  }
  const segments: FreeSegment[] = data.segments.map((text, index) => ({ id: `s${index + 1}`, text }));
  if (data.mode === 'prompt') {
    const loaded = await promptOrNull(data);
    if (loaded === null) return guideFailed();
    const { system, user, version } = loaded;
    return NextResponse.json({ ok: true, system, user, guideVersion: version });
  }
  if (data.mode === 'answers' && data.answers !== undefined && data.source !== undefined) return checkAnswers(data, data.answers, data.source, segments);
  return askModel(data, segments);
}
