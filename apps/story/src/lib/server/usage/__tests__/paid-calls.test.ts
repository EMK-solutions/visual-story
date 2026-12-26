import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { MODEL_ROUTES, VOICE_ROUTES } from '@/app/api/__tests__/paid-routes';

/** Reads the source: nothing can pay a service without the meter (ADR-021). A new file belongs in a list here only when it is counted. */

const SOURCE = path.resolve(__dirname, '../../../..');

/** The only files that know the meter that counts nothing. */
const FREE_METER_FILES = ['lib/server/usage/request-meter.ts', 'lib/server/usage/usage-meter.ts'];

/** The only files that make the client of a provider or know its address. */
const PROVIDER_FILES = [
  'lib/server/google-interactions.ts',
  'lib/server/judge.ts',
  'lib/server/models/anthropic.ts',
  'lib/server/models/google.ts',
  'lib/server/models/ollama.ts',
  'lib/server/models/openai.ts',
  'lib/server/speak/google.ts',
  'lib/server/transcribe/google.ts',
];
const PROVIDER = /\b(from|import|require)\s*\(?\s*['"`](openai|@anthropic-ai\/|@google\/genai)|googleapis\.com\/v|api\.(openai|anthropic|elevenlabs)\.|\/api\/(chat|generate)`|\bpostInteraction\b/;

/** The adapters: they pay a service, and count nothing by themselves. Only the files that give them a meter name them. */
const ADAPTER = /\b(googleSpeech|googleTranscription|anthropicChat|openAiChat|googleChat|ollamaChat)\b/;
const ADAPTER_FILES = [
  'lib/server/models/anthropic.ts',
  'lib/server/models/google.ts',
  'lib/server/models/index.ts',
  'lib/server/models/ollama.ts',
  'lib/server/models/openai.ts',
  'lib/server/speak/google.ts',
  'lib/server/speak/index.ts',
  'lib/server/transcribe/google.ts',
  'lib/server/transcribe/index.ts',
];

/** What a route calls to ask a paid service. The files that make these functions are the only others that name them. */
const PAID_FUNCTION = /\b(createChat|visionFor|speakText|transcribeWav|startVoiceRun)\b/;
const PAID_FUNCTION_FILES = [
  'lib/server/judge.ts',
  'lib/server/models/index.ts',
  'lib/server/scene-voice.ts',
  'lib/server/speak/index.ts',
  'lib/server/transcribe/index.ts',
  'lib/server/voice-run-hosted.ts',
  'lib/server/voice-run.ts',
];

const ROUTE = /^app\/api\/(.+)\/route\.ts$/;
const COUNTED_ROUTES = new Set([...MODEL_ROUTES, ...VOICE_ROUTES].map(([name]) => name.split(' ')[0]));

/** What is wrong in these files, by their path under `src`. */
function problemsOf(files: ReadonlyMap<string, string>): string[] {
  return [...files].flatMap(([file, source]) => {
    const route = ROUTE.exec(file)?.[1];
    const isPaid = PAID_FUNCTION.test(source);
    return [
      ...(source.includes('FREE_METER') && !FREE_METER_FILES.includes(file) ? [`${file} uses FREE_METER`] : []),
      ...(PROVIDER.test(source) && !PROVIDER_FILES.includes(file) ? [`${file} calls a provider`] : []),
      ...(ADAPTER.test(source) && !ADAPTER_FILES.includes(file) ? [`${file} calls an adapter`] : []),
      ...(isPaid && route === undefined && !PAID_FUNCTION_FILES.includes(file) ? [`${file} asks a paid service, and is no route`] : []),
      ...(isPaid && route !== undefined && !COUNTED_ROUTES.has(route) ? [`${file} is missing in paid-routes.ts`] : []),
      ...(isPaid && route !== undefined && !source.includes('usageMeter()') ? [`${file} does not call usageMeter()`] : []),
    ];
  });
}

const sources = new Map(
  readdirSync(SOURCE, { recursive: true, encoding: 'utf8' })
    .map((file) => file.replaceAll('\\', '/'))
    .filter((file) => /\.tsx?$/.test(file) && !file.includes('__tests__/'))
    .map((file) => [file, readFileSync(path.join(SOURCE, file), 'utf8')] as const),
);

describe('paid services', () => {
  it('are asked only through the meter', () => {
    expect(sources.size).toBeGreaterThan(100);
    expect(problemsOf(sources)).toEqual([]);
  });

  it('are asked by every file and route of the lists', () => {
    for (const file of PROVIDER_FILES) expect(sources.get(file), file).toMatch(PROVIDER);
    for (const file of ADAPTER_FILES) expect(sources.get(file), file).toMatch(ADAPTER);
    for (const file of PAID_FUNCTION_FILES) expect(sources.get(file), file).toMatch(PAID_FUNCTION);
    for (const route of COUNTED_ROUTES) expect(sources.get(`app/api/${route}/route.ts`), route).toMatch(PAID_FUNCTION);
  });

  it.each([
    [
      'a route with FREE_METER',
      'app/api/new-agent/route.ts',
      "import { FREE_METER } from '@/lib/server/usage/usage-meter';\ncreateChat(choice, schema, FREE_METER);",
      ['uses FREE_METER', 'is missing in paid-routes.ts', 'does not call usageMeter()'],
    ],
    ['a listed route without the meter', 'app/api/v3-agent/route.ts', 'createChat(choice, schema, meter);', ['does not call usageMeter()']],
    ['a client of a provider', 'app/api/new-agent/route.ts', "import OpenAI from 'openai';", ['calls a provider']],
    ['a client in double quotes', 'lib/server/new.ts', 'import Anthropic from "@anthropic-ai/sdk";', ['calls a provider']],
    ['a client that is loaded later', 'lib/server/new.ts', "const { GoogleGenAI } = await import('@google/genai');", ['calls a provider']],
    ['an adapter without its meter', 'app/api/new-voice/route.ts', "import { googleSpeech } from '@/lib/server/speak/google';", ['calls an adapter']],
    ['the address of a provider', 'lib/server/new.ts', "fetch('https://api.openai.com/v1/images');", ['calls a provider']],
    ['a helper that hides the call', 'lib/server/new.ts', 'createChat(choice, schema, meter);', ['asks a paid service, and is no route']],
  ])('are found in %s', (_name, file, source, problems) => {
    expect(problemsOf(new Map([[file, source]]))).toEqual(problems.map((problem) => `${file} ${problem}`));
  });
});
