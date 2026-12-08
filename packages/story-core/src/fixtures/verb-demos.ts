import type { Element, Project } from '../types';
import { finishStory, openScene, startStory } from '../verbs/builder';
import { drill } from '../verbs/drill';
import { grow } from '../verbs/grow';
import { reshape } from '../verbs/reshape';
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
