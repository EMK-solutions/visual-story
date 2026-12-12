import type { Element, Project } from '../types';
import { finishStory, openScene, startStory } from '../verbs/builder';
import { drill } from '../verbs/zoom';
import { grow } from '../verbs/grow';
import { reshape } from '../verbs/reshape';
import type { ScriptElement } from '../verbs/cards';
import { compileScript } from '../verbs/script';
import { start } from '../verbs/start';
import { travel } from '../verbs/travel';
import quarterlyReview from './projects/quarterly-review.script.json';

/** "Quarterly review": the story script an agent would write, compiled with `compileScript`. */
export function quarterlyReviewStory(): Project {
  return compileScript(quarterlyReview);
}

const IDEA_ELEMENTS: Element[] = [
  { id: 'idea', content: { kind: 'shape', shape: 'circle' }, tone: 'accent' },
  { id: 'people', content: { kind: 'icon', icon: 'lucide:users' }, tone: 'primary' },
  { id: 'chart', content: { kind: 'icon', icon: 'lucide:chart-column' }, tone: 'positive' },
  { id: 'goal', content: { kind: 'icon', icon: 'lucide:flag' }, tone: 'warning' },
  { id: 'bar-1', content: { kind: 'shape', shape: 'rect' }, tone: 'primary' },
  { id: 'bar-2', content: { kind: 'shape', shape: 'rect' }, tone: 'primary' },
  { id: 'bar-3', content: { kind: 'shape', shape: 'rect' }, tone: 'primary' },
  { id: 'bar-4', content: { kind: 'shape', shape: 'rect' }, tone: 'positive' },
  { id: 'link-idea-people', content: { kind: 'connector', fromId: 'idea', toId: 'people', flow: 'forward' } },
  { id: 'link-people-chart', content: { kind: 'connector', fromId: 'people', toId: 'chart', flow: 'forward' } },
  { id: 'link-chart-goal', content: { kind: 'connector', fromId: 'chart', toId: 'goal', flow: 'forward' } },
  { id: 'link-goal-people', content: { kind: 'connector', fromId: 'goal', toId: 'people', flow: 'forward' } },
];

/**
 * Beyond slides, scenes 2 and 3, written with verbs through the builder API
 * instead of hand-placed boxes: travel, grow, reshape into a cycle, drill and return.
 */
export function verbsDemoStory(): Project {
  let draft = startStory({ id: 'verbs', title: 'Motion verbs', elements: IDEA_ELEMENTS });
  draft = openScene(draft, 'Elements persist');
  draft = start(draft, { show: ['idea'], size: { width: 120, height: 120 }, title: 'One idea', line: 'It starts with one idea.' });
  draft = travel(draft, { to: 'right', keep: ['idea'], title: 'Moving on', line: 'The camera moves on, and the idea comes along.' });
  draft = grow(draft, {
    group: ['people', 'chart', 'goal'],
    lines: ['People pick it up.', 'Numbers back it.', 'And it gets a goal.'],
    titles: ['People', 'Numbers', 'A goal'],
    area: 'right',
  });
  draft = reshape(draft, {
    group: ['people', 'chart', 'goal'],
    into: 'cycle',
    around: 'idea',
    title: 'Same elements, new shape',
    line: 'The same elements reshape into a cycle around the idea.',
  });
  draft = openScene(draft, 'Zoom for depth');
  draft = drill(draft, {
    into: 'chart',
    reveal: ['bar-1', 'bar-2', 'bar-3', 'bar-4'],
    title: 'Inside the chart',
    line: 'Inside the chart, the detail lives in its context.',
    return: { line: 'Then we step back out to the whole cycle.' },
  });
  return finishStory(draft);
}

const card = (id: string, icon: string, label: string): ScriptElement => ({ id, content: { kind: 'icon-label', icon, label } });

/**
 * The camera between whole pictures: an overview, a zoom that carries the title and
 * makes room for details, back, then on to new space with the title, and back again.
 */
export function cameraMovesStory(): Project {
  return compileScript({
    id: 'camera-moves',
    title: 'Camera moves',
    elements: [
      { id: 'hospital', content: { kind: 'text', text: 'A day in the hospital' } },
      card('triage', 'lucide:clipboard-list', 'Triage'),
      card('beds', 'lucide:bed', 'Beds'),
      card('pharmacy', 'lucide:pill', 'Pharmacy'),
      card('arrival', 'lucide:door-open', 'Arrival'),
      card('check', 'lucide:stethoscope', 'First check'),
      card('night', 'lucide:moon', 'Night shift'),
      card('handover', 'lucide:repeat', 'Handover'),
    ],
    scenes: [
      {
        title: 'In and back',
        steps: [
          {
            verb: 'place',
            picture: { title: { items: ['hospital'] }, body: { layout: 'row', items: ['triage', 'beds', 'pharmacy'], size: 'normal' } },
            lines: ['It starts with triage.', 'Then a bed.', 'And the pharmacy.'],
          },
          { verb: 'zoom', into: 'triage', fill: 0.5, fadeFirst: true, carry: ['hospital'], line: 'Let us look at triage.', interim: true },
          {
            verb: 'place',
            picture: { title: { items: ['hospital'] }, body: { layout: 'sidebar', main: 'triage', items: ['arrival', 'check'], size: 'normal' } },
            pace: 'quick',
            lines: ['People arrive.', 'And get a first check.'],
          },
          { verb: 'back', line: 'Back to the whole day.' },
        ],
      },
      {
        title: 'On and back',
        steps: [
          { verb: 'travel', to: 'right', carry: ['hospital'], seconds: 1.1, interim: true },
          {
            verb: 'place',
            picture: { title: { items: ['hospital'] }, body: { layout: 'row', items: ['night', 'handover'], size: 'normal' } },
            pace: 'quick',
            lines: ['At night, a smaller team.', 'Who hand over in the morning.'],
          },
          { verb: 'back', line: 'And the day starts again.' },
        ],
      },
    ],
  });
}
