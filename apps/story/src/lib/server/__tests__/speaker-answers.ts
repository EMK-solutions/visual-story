import type { Staging } from '@visual-flow/story-core';
import type { StoryShape } from '@/lib/story-format';
import type { StoryboardScene } from '@/lib/storyboard-doc';

/**
 * Two storyboards written by hand (RS P3.10): one story in both shapes, five scenes, each with another layout of its
 * shape. The answer is what a model writes, without a word on the layouts; the scenes carry them, as in *Script*.
 */

type Json = Record<string, unknown>;

export interface SpeakerStory {
  shape: StoryShape;
  scenes: StoryboardScene[];
  answer: Json;
}

const SCRIPT: ReadonlyArray<Omit<StoryboardScene, 'staging'>> = [
  { id: 'scene-1', title: 'Where we stand', shows: 'Revenue as one large number, then where the growth came from.', speech: 'Revenue reached 4.8 million euros this quarter. Most of the growth came from customers we already had.' },
  { id: 'scene-2', title: 'In my own words', shows: '', speech: 'Two of our largest customers told us that our support takes too long.' },
  { id: 'scene-3', title: 'Support takes too long', shows: 'The hours to the first answer against the promise.', speech: 'A new request waits nineteen hours for its first answer. Our promise is eight.' },
  { id: 'scene-4', title: 'Three steps', shows: 'A request goes through three steps.', speech: 'From January every request arrives in one inbox. The right person answers it within eight hours.' },
  { id: 'scene-5', title: 'What we ask for', shows: 'The two things we need, then the decision.', speech: 'We need two more people and ninety thousand euros. Please decide today.' },
];

const WIDE_LAYOUTS: readonly Staging[] = [{ kind: 'beside', side: 'left' }, { kind: 'speaker' }, { kind: 'beside', side: 'right' }, { kind: 'content' }, { kind: 'over', corner: 'bottom-right' }];
const TALL_LAYOUTS: readonly Staging[] = [{ kind: 'stacked', speaker: 'bottom' }, { kind: 'speaker' }, { kind: 'stacked', speaker: 'top' }, { kind: 'content' }, { kind: 'over', corner: 'bottom-right' }];

const title = (id: string, text: string): Json => ({ id, content: { kind: 'text', text, style: 'title', align: 'left' } });
const figure = (id: string, tone: string, content: Json): Json => ({ id, tone, look: { surface: 'none' }, content: { kind: 'figure', ...content } });
const card = (id: string, name: string, icon: string): Json => ({ id, use: 'card', with: { name, icon: `lucide:${icon}` } });
const words = (text: string, y: number): Json => ({ tag: 'text', attrs: { x: 0, y, fontSize: 58, fontWeight: 600, textAnchor: 'start', fill: 'tone:light' }, text });
const bar = (y: number, width: number, tone: string): Json => ({ tag: 'rect', attrs: { x: 0, y, width, height: 100, rx: 12, fill: `tone:${tone}` } });

const CARD: Json = {
  tone: 'primary',
  variants: { active: { look: { border: { width: 8, tone: 'accent' }, shadow: 'strong' } } },
  content: {
    kind: 'panel',
    type: 'card',
    width: 420,
    height: 250,
    paper: 'dark',
    children: [
      { id: 'icon', content: { kind: 'icon', icon: '{{icon}}', shape: 'rounded' }, box: { x: 155, y: 24, width: 110, height: 110 } },
      { id: 'name', content: { kind: 'text', text: '{{name}}', style: 'title', align: 'center' }, box: { x: 10, y: 150, width: 400, height: 76 } },
    ],
  },
};

const ELEMENTS: readonly Json[] = [
  title('title', 'This quarter'),
  figure('revenue', 'primary', { value: 4.8, decimals: 1, suffix: ' M€', label: 'revenue' }),
  { id: 'growth', content: { kind: 'drawing', width: 900, height: 420, parts: [words('Existing customers', 60), bar(85, 880, 'accent'), words('New customers', 280), bar(305, 280, 'primary')] } },
  title('wait-title', 'Support takes too long'),
  figure('wait', 'accent', { value: 19, suffix: ' h', label: 'until the first answer' }),
  figure('promise', 'positive', { value: 8, suffix: ' h', label: 'is our promise' }),
  title('steps-title', 'Three steps'),
  card('inbox', 'Inbox', 'inbox'),
  card('sort', 'Sort', 'list-filter'),
  card('answer', 'Answer', 'message-circle'),
  { id: 'request', tone: 'accent', content: { kind: 'icon', icon: 'lucide:mail', shape: 'circle' } },
  title('ask-title', 'What we ask for'),
  card('people', 'Two people', 'user-plus'),
  card('cost', '90,000 euros', 'banknote'),
  card('decide', 'Decide today', 'circle-check-big'),
];

const hint = (moves: string[], text: string, keeps: string[] = []): Json => ({ hint: { moves, text, keeps } });
const beat = (frame: number, segment: number): Json => ({ id: `b${frame}`, snapshotId: `p${frame}`, speechSegmentId: `s${segment}` });

/** The pictures. `isTall`: things that stand in a row stand under each other, and the speaker's corner stays free. */
function snapshots(isTall: boolean): Json[] {
  const plain = { template: 'header-main' };
  const steps = { template: ['header', 'main', 'below'], rows: isTall ? ['auto', '1fr', '16%'] : ['auto', '1fr', '1fr'] };
  const asks = isTall ? { template: ['header', 'main', '.'], rows: ['auto', '1fr', '36%'] } : { template: ['header header', 'main .'], rows: ['auto', '1fr'], columns: ['64%', '1fr'] };
  const line = isTall ? 'column' : 'row';
  return [
    { id: 'p1', title: 'Revenue', areas: plain, contents: { header: { ids: ['title'] }, main: { ids: ['revenue'] } } },
    { id: 'p2', title: 'Where growth came from', areas: { template: ['header', 'main', 'below'], rows: ['auto', '1fr', '1fr'] }, contents: { main: { ids: ['revenue'] }, below: { ids: ['growth'] } }, ...hint(['move', 'build'], 'The revenue moves up and the two bars arrive under it.', ['title', 'revenue']) },
    { id: 'p3', title: 'In my own words', ...hint(['fade'], 'The picture gives way to the speaker.') },
    { id: 'p4', title: 'Nineteen hours', areas: plain, contents: { header: { ids: ['wait-title'] }, main: { ids: ['wait'] } }, ...hint(['fade'], 'The speaker moves to the side and the hours appear.') },
    { id: 'p5', title: 'Not eight', areas: plain, contents: { main: { arrange: 'column', ids: ['wait', 'promise'] } }, ...hint(['move', 'build'], 'The hours move up and the promise arrives under them.', ['wait-title', 'wait']) },
    { id: 'p6', title: 'One inbox', areas: steps, contents: { header: { ids: ['steps-title'] }, main: { arrange: line, ids: ['inbox', 'sort', 'answer'] }, below: { ids: ['request'] } }, variants: { inbox: 'active' }, ...hint(['build'], 'The three steps arrive one after another, then the request.') },
    { id: 'p7', title: 'Answered', areas: steps, contents: { main: { arrange: line, ids: ['inbox', 'sort', 'answer'] }, below: { ids: ['request'] } }, variants: { answer: 'active' }, ...hint(['move'], 'The border goes from the inbox to the answer.', ['steps-title', 'request']) },
    { id: 'p8', title: 'What we need', areas: asks, contents: { header: { ids: ['ask-title'] }, main: { arrange: 'column', ids: ['people', 'cost'] } }, ...hint(['build'], 'The two requests arrive one under the other.') },
    { id: 'p9', title: 'The decision', areas: asks, contents: { main: { arrange: 'column', ids: ['people', 'cost', 'decide'] } }, variants: { decide: 'active' }, ...hint(['move', 'build'], 'The two move up and the decision arrives under them.', ['people', 'cost']) },
  ];
}

const answer = (isTall: boolean): Json => ({
  title: 'This quarter',
  keyVisuals: [
    { id: 'revenue', name: 'Revenue', role: 'The result of the quarter.', elementId: 'revenue' },
    { id: 'request', name: 'A request', role: 'One request on its way through the steps.', elementId: 'request' },
  ],
  templates: { card: CARD },
  elements: ELEMENTS,
  snapshots: snapshots(isTall),
  scenes: [
    { id: 'quarter', title: 'Where we stand', beats: [beat(1, 1), beat(2, 2)] },
    { id: 'words', title: 'In my own words', beats: [beat(3, 3)] },
    { id: 'support', title: 'Support takes too long', beats: [beat(4, 4), beat(5, 5)] },
    { id: 'steps', title: 'Three steps', beats: [beat(6, 6), beat(7, 7)] },
    { id: 'ask', title: 'What we ask for', beats: [beat(8, 8), beat(9, 9)] },
  ],
});

const story = (shape: StoryShape, layouts: readonly Staging[]): SpeakerStory => ({
  shape,
  scenes: SCRIPT.map((scene, index) => ({ ...scene, staging: layouts[index] ?? { kind: 'content' } })),
  answer: answer(shape === '9:16'),
});

export const SPEAKER_STORIES: readonly SpeakerStory[] = [story('16:9', WIDE_LAYOUTS), story('9:16', TALL_LAYOUTS)];
