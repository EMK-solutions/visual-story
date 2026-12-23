// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createElement } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { addNote } from '@/lib/storyboard-notes';
import { noteGroups, notePins } from '../note-list';
import { NotePins } from '../NotePins';
import { picturePlace } from '../picture-place';
import { SelectionLayer } from '../SelectionLayer';
import { STEPS_VIEW, useNoteHost } from './note-host';
import { NOTED_NOW as NOW } from './note-state';
import { elementRef, STEPS_PROJECT, stepsParts } from './steps-parts';

const PARTS = stepsParts('k2');
const REACH = { scope: 'frame', target: 'k2' } as const;
const onPart = (id: string, part: string) => ({ id, versionId: 'v1', reach: REACH, on: { frameId: 'k2', part: elementRef(part) }, text: id });
const NOTES = [onPart('one', 'brief'), onPart('two', 'call'), onPart('three', 'brief')].reduce((list, note) => addNote(list, note, NOW), addNote([], onPart('zero', 'offer'), NOW));
const PLACE = picturePlace(STEPS_PROJECT, 'k2');
const onSelect = vi.fn();

function Host() {
  const { note, review } = useNoteHost({ notes: NOTES });
  const [scene] = STEPS_VIEW.scenes;
  const frame = scene?.frames[1];
  if (!scene || !frame) return null;
  const pins = notePins(noteGroups(review.notes, 'v1', scene, frame, STEPS_VIEW, () => PARTS), 'k2', PARTS);
  return createElement(
    'div',
    null,
    createElement('output', null, note.text),
    createElement(SelectionLayer, { frameId: 'k2', label: '1.2', parts: PARTS, place: PLACE, selected: null, onSelect, onWriteNote: () => {} }, createElement(NotePins, { pins, note })),
  );
}

afterEach(cleanup);

it('names its notes and opens them one after the other, without selecting what lies under it', async () => {
  const user = userEvent.setup();
  render(createElement(Host));
  const pins = screen.getAllByRole('button', { name: /^Notes? \d/ });
  expect(pins.map((pin) => [pin.getAttribute('aria-label'), pin.textContent])).toEqual([
    [expect.stringMatching(/^Note 1 on /), '1'],
    ['Notes 2 and 4 on The brief step', '2, 4'],
    [expect.stringMatching(/^Note 3 on /), '3'],
  ]);
  // They stand on the parts, so in the box of the animation.
  for (const pin of pins) expect(screen.getByTestId('parts-view').contains(pin)).toBe(true);
  const opened = () => screen.getByRole('status').textContent;
  for (const text of ['one', 'three', 'one']) {
    await user.click(screen.getByRole('button', { name: 'Notes 2 and 4 on The brief step' }));
    expect(opened()).toBe(text);
  }
  expect(onSelect).not.toHaveBeenCalled();
});
