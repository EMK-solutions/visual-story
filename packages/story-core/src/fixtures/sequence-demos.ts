import { compileSequence } from '../sequence';
import type { Project } from '../types';

/** A centered row. Each new step slides in from the right and the earlier steps shift. */
export function rowGrowthStory(): Project {
  return compileSequence({
    id: 'row-growth',
    title: 'Approval',
    axis: 'row',
    stage: { x: 120, y: 300, width: 1680, height: 480 },
    item: { width: 280, height: 400 },
    gap: 36,
    justify: 'center',
    reveal: 'one-by-one',
    entrance: 'offstage',
    entranceOffset: 240,
    holdSeconds: 1.6,
    moveSeconds: 0.8,
    ease: 'arrive',
    slots: [
      {
        id: 'request',
        content: { kind: 'icon-label', icon: 'sun', label: 'Request' },
        line: 'It starts with a request.',
      },
      {
        id: 'review',
        content: { kind: 'icon-label', icon: 'leaf', label: 'Review' },
        line: 'Then someone reviews it.',
      },
      {
        id: 'approval',
        content: { kind: 'icon-label', icon: 'bolt', label: 'Approval' },
        line: 'Then it is approved.',
      },
      {
        id: 'archive',
        content: { kind: 'icon-label', icon: 'home', label: 'Archive' },
        line: 'Then it is filed.',
      },
    ],
  });
}

/** A heading stays. Lines stack from the top, then each line zooms while the others dim. */
export function columnZoomStory(): Project {
  return compileSequence({
    id: 'column-zoom',
    title: 'Points',
    axis: 'column',
    stage: { x: 200, y: 220, width: 1520, height: 720 },
    item: { width: 920, height: 150 },
    gap: 28,
    justify: 'start',
    reveal: 'one-by-one',
    entrance: 'offstage',
    entranceOffset: 180,
    holdSeconds: 1.4,
    moveSeconds: 0.7,
    ease: 'arrive',
    anchor: {
      id: 'heading',
      content: { kind: 'text', text: 'Make the point', tone: 'light' },
      box: { x: 200, y: 72, width: 1520, height: 110 },
      line: 'Three things to remember.',
    },
    focus: {
      box: { x: 280, y: 240, width: 1360, height: 620 },
      others: 'dim',
      dimOpacity: 0.35,
      moveSeconds: 0.9,
      holdSeconds: 1.6,
      ease: 'settle',
      path: 'straight',
    },
    slots: [
      {
        id: 'who',
        content: { kind: 'icon-label', icon: 'sun', label: 'Who it is for' },
        line: 'Name the audience first.',
        focusLine: 'Who it is for fills the frame.',
      },
      {
        id: 'change',
        content: { kind: 'icon-label', icon: 'leaf', label: 'What changes' },
        line: 'Then say what changes for them.',
        focusLine: 'What changes fills the frame.',
      },
      {
        id: 'next',
        content: { kind: 'icon-label', icon: 'bolt', label: 'What they do next' },
        line: 'Close with the next step.',
        focusLine: 'The next step fills the frame.',
      },
    ],
  });
}
