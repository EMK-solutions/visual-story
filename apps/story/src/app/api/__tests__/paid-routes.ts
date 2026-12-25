import { NextRequest } from 'next/server';
import { EMPTY_GOAL } from '@/lib/guide-presets';
import { POST as freeAgent } from '../free-agent/route';
import { POST as judge } from '../judge/route';
import { POST as mixedAgent } from '../mixed-agent/route';
import { POST as outlineAgent } from '../outline-agent/route';
import { POST as reviseAgent } from '../revise-agent/route';
import { POST as sceneProposal } from '../scene-proposal/route';
import { POST as speak } from '../speak/route';
import { POST as specAgent } from '../spec-agent/route';
import { POST as storyAgent } from '../story-agent/route';
import { POST as storyboardAgent } from '../storyboard-agent/route';
import { POST as makeVoice } from '../storyboards/[id]/voice/generate/route';
import { POST as transcribeRecording } from '../storyboards/[id]/voice/recordings/[recordingId]/transcribe/route';
import { POST as transcribe } from '../transcribe/route';
import { POST as v3Agent } from '../v3-agent/route';

const SEGMENTS = ['The lantern hangs outside.', 'It shines at night.'];
const SPEC = `# Lantern

## Light
### Key snapshot: lantern
- layout: center
- items: Lantern (lamp)
- say:
  - ${SEGMENTS[0]}
  + ${SEGMENTS[1]}
`;
const sentences = SEGMENTS.map((text) => ({ text, pauseSeconds: 0, startsRecording: false }));
export type Route = (request: NextRequest) => Promise<Response>;
export type Body = Record<string, unknown>;
/** The judge takes the names of the provider and the model by themselves. */
export const JUDGE_BODY = { storyboardId: 'parcel-1a2b3c', versionId: 'v1', images: [{ label: 'key 1', pngBase64: 'AAAA' }] };
/** Every route that asks a model, with a body it takes. `paid-calls.test.ts` finds a route that is missing. */
export const MODEL_ROUTES: [string, Route, Body][] = [
  ['free-agent', freeAgent, { words: SEGMENTS.join('\n') }],
  ['judge', judge, JUDGE_BODY],
  ['mixed-agent', mixedAgent, { segments: SEGMENTS }],
  ['mixed-agent (question)', mixedAgent, { segments: SEGMENTS, ask: { question: 'Why?', previous: '{"scenes":[]}' } }],
  ['outline-agent', outlineAgent, { brief: 'How a lantern works.' }],
  ['revise-agent', reviseAgent, { spec: SPEC, notes: [{ scene: 1, snapshot: 1, note: 'Larger' }] }],
  ['scene-proposal', sceneProposal, { sentences, goal: EMPTY_GOAL, maxScenes: 12 }],
  ['spec-agent', specAgent, { brief: 'How a lantern works.' }],
  ['story-agent', storyAgent, { intent: 'How a lantern works.' }],
  ['storyboard-agent', storyboardAgent, { mode: 'key-frames', segments: SEGMENTS }],
  ['v3-agent', v3Agent, { segments: SEGMENTS }],
];

const VOICE_ID = 'parcel-1a2b3c';
const post = (body: Body) => new NextRequest('http://localhost/api/voice', { method: 'POST', body: JSON.stringify(body) });
const ofRecording = { params: Promise.resolve({ id: VOICE_ID, recordingId: 'r1' }) };

export const generateVoiceOf = (sceneIds: readonly string[]): Promise<Response> => makeVoice(post({ voice: 'Charon', sceneIds, recordingsMade: 0 }), ofRecording);

/** Every route that asks for a voice or for the words of a sound, and a request that it takes. */
export const VOICE_ROUTES: [string, () => Promise<Response>][] = [
  ['speak', () => speak(post({ name: 'lantern', text: 'The lantern hangs outside.' }))],
  ['transcribe', () => transcribe(post({ name: 'lantern' }))],
  ['storyboards/[id]/voice/generate', () => generateVoiceOf(['scene-a'])],
  ['storyboards/[id]/voice/recordings/[recordingId]/transcribe', () => transcribeRecording(post({}), ofRecording)],
];
