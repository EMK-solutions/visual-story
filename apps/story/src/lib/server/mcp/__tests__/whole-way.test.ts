import { NextRequest } from 'next/server';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { GET as getStoryboard } from '@/app/api/storyboards/[id]/route';
import type { StoryboardDoc, StoryboardScene } from '@/lib/storyboard-doc';
import { briefAnswer, type BriefAnswer } from '../answers';
import { connectMcp, useTempStudio, type McpTestClient } from './mcp-client';

/** The tools of the spec that are built so far. */
const BUILT_TOOLS = [
  'add_notes',
  'delete_notes',
  'approve_frames',
  'restore_version',
  'list_options',
  'list_storyboards',
  'get_storyboard',
  'get_version',
  'create_storyboard',
  'set_brief',
  'add_scenes',
  'update_scene',
  'delete_scenes',
  'get_own_model_request',
  'submit_own_model_answer',
  'estimate_generation',
  'start_generation',
  'get_generation',
];

useTempStudio();

let mcp: McpTestClient;
beforeEach(async () => {
  mcp = await connectMcp();
});
afterEach(() => mcp.close());

const dataOf = async (name: string, args: Record<string, unknown> = {}): Promise<Record<string, unknown>> => {
  const answer = await mcp.call(name, args);
  if (answer.isError) throw new Error(`${name}: ${answer.text}`);
  return answer.data;
};

const words = ({ id, title, shows, speech }: StoryboardScene): object => ({ id, title, shows, speech });

/** The storyboard as the studio page loads it. */
async function studioDoc(storyboardId: string): Promise<StoryboardDoc> {
  const request = new NextRequest(`http://localhost:3001/api/storyboards/${storyboardId}`);
  const response = await getStoryboard(request, { params: Promise.resolve({ id: storyboardId }) });
  expect(response.status).toBe(200);
  return ((await response.json()) as { doc: StoryboardDoc }).doc;
}

it('makes and changes a storyboard that the studio shows the same', async () => {
  await dataOf('list_options');
  const created = await dataOf('create_storyboard', {
    name: 'Support',
    brief: { goal: { audience: 'Team leads' }, style: { presetId: 'explainer', text: 'Drawn by hand' }, pace: { presetId: 'calm' }, colours: 'ocean', font: 'lora', format: { shape: '9:16' } },
    scenes: [
      { title: 'Waiting', shows: 'A queue', speech: 'Customers wait too long.', layout: { kind: 'speaker' } },
      { title: 'Target', speech: 'We answer within one hour.' },
      { title: 'Extra', speech: 'This goes away.' },
    ],
  });
  const storyboardId = created.storyboardId as string;
  const [first, second, third] = created.scenes as Array<{ id: string }>;

  await dataOf('update_scene', { storyboardId, sceneId: second.id, speech: 'We answer within the hour.' });
  await dataOf('add_scenes', { storyboardId, scenes: [{ title: 'Why', speech: 'A fast answer keeps trust.' }], position: 2 });
  await dataOf('delete_scenes', { storyboardId, sceneIds: [third.id] });
  await dataOf('set_brief', { storyboardId, goal: { takeaway: 'One hour' } });
  const read = await dataOf('get_storyboard', { storyboardId });
  const doc = await studioDoc(storyboardId);

  const scenes = read.scenes as StoryboardScene[];
  expect(scenes.map(({ title }) => title)).toEqual(['Waiting', 'Why', 'Target']);
  expect([scenes[0].id, scenes[2].id]).toEqual([first.id, second.id]);
  expect(scenes[2].speech).toBe('We answer within the hour.');
  expect(read.brief as BriefAnswer).toMatchObject({ name: 'Support', goal: { audience: 'Team leads', takeaway: 'One hour' }, colours: 'ocean' });
  expect(doc.name).toBe('Support');
  expect(doc.settings).toMatchObject({
    goal: { audience: 'Team leads', takeaway: 'One hour', purpose: '' },
    style: { presetId: 'explainer', text: 'Drawn by hand' },
    pace: { presetId: 'calm' },
    themeId: 'ocean',
    font: 'lora',
    format: { shape: '9:16' },
  });
  expect(doc.scenes.map(({ staging }) => staging)).toEqual([{ kind: 'speaker' }, undefined, undefined]);
  expect(briefAnswer(doc)).toEqual(read.brief);
  expect(doc.scenes.map(words)).toEqual(scenes.map(words));
});

it('has exactly the tools that are built', async () => {
  const { tools } = await mcp.client.listTools();
  expect(tools.map(({ name }) => name).sort()).toEqual([...BUILT_TOOLS].sort());
});
