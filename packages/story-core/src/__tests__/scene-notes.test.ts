import { describe, expect, it } from 'vitest';
import { generateSpecFromNarration } from '../verbs/generate-narration';
import { splitSegments } from '../voice/narration';
import { maskSceneLines, sceneBlocks, scenePlan, sceneRequest } from '../voice/scene-notes';

const texts = (spoken: string): string[] => splitSegments(spoken).map((segment) => segment.text);

const SCRIPT = [
  'Welcome to the review.',
  '',
  '# Last month',
  '> A Kanban board with three columns.',
  '> The portal tile opens into its parts.',
  'In October we planned eight items. Five are done.',
  '',
  '# This month',
  'For November, we plan five items.',
].join('\n');

describe('scenes the author describes in the script', () => {
  it('are never spoken: the segments are those of the words alone', () => {
    expect(texts(SCRIPT)).toEqual(['Welcome to the review.', 'In October we planned eight items.', 'Five are done.', 'For November, we plan five items.']);
    expect(maskSceneLines(SCRIPT)).toHaveLength(SCRIPT.length);
  });

  it('give each scene its title, description and segments; words before the first heading open the first scene', () => {
    const plan = scenePlan(SCRIPT, texts);
    expect(plan.segments).toEqual(texts(SCRIPT));
    expect(plan.spoken).not.toContain('#');
    expect(plan.scenes).toEqual([
      { title: 'Last month', description: 'A Kanban board with three columns.\nThe portal tile opens into its parts.', first: 1, last: 3 },
      { title: 'This month', description: '', first: 4, last: 4 },
    ]);
    expect(plan.problems).toEqual([]);
  });

  it('has no scenes in a plain script, and tells of a scene without words', () => {
    expect(scenePlan('One line. Two lines.', texts).scenes).toEqual([]);
    const empty = scenePlan('# Empty\n> Nothing said\n# Full\nWords here.', texts);
    expect(empty.scenes.map((scene) => scene.title)).toEqual(['Full']);
    expect(empty.problems[0]).toContain('"Empty"');
  });

  it('keeps a line that only starts with a sign as words', () => {
    expect(texts('#1 is the goal.\n>50 people came.')).toEqual(['#1 is the goal.', '>50 people came.']);
  });

  it('tells the model the scenes with their segments', () => {
    const request = sceneRequest(scenePlan(SCRIPT, texts).scenes, (number) => `s${number}`);
    expect(request).toContain('1. "Last month" speaks segments s1 to s3. A Kanban board with three columns. The portal tile opens');
    expect(request).toContain('2. "This month" speaks segment s4.');
  });

  it('reach the model of a script draft', async () => {
    const seen: string[] = [];
    await generateSpecFromNarration({ text: SCRIPT, seconds: null, guide: 'guide', maxAttempts: 1, chat: async (messages) => {
      seen.push(messages.at(-1)?.content ?? '');
      return '{}';
    } });
    expect(seen[0]).toContain('4 segments');
    expect(seen[0]).toContain('"This month" speaks segment 4.');
  });
});

describe('sceneBlocks', () => {
  it('is one block with all lines for a text without heading', () => {
    expect(sceneBlocks('One.\nTwo.')).toEqual([{ title: '', notes: [], lines: ['One.', 'Two.'] }]);
  });

  it('cuts at the headings: words before them are block 0', () => {
    expect(sceneBlocks(SCRIPT)).toEqual([
      { title: '', notes: [], lines: ['Welcome to the review.', ''] },
      { title: 'Last month', notes: ['A Kanban board with three columns.', 'The portal tile opens into its parts.'], lines: ['In October we planned eight items. Five are done.', ''] },
      { title: 'This month', notes: [], lines: ['For November, we plan five items.'] },
    ]);
  });

  it('keeps a bare > as an empty note', () => {
    expect(sceneBlocks('# A\n>\n> x\nWords.')[1]?.notes).toEqual(['', 'x']);
  });

  it('reads CRLF text like LF text', () => {
    expect(sceneBlocks(SCRIPT.replace(/\n/g, '\r\n'))).toEqual(sceneBlocks(SCRIPT));
  });
});
