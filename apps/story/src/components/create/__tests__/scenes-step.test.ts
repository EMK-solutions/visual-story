// @vitest-environment jsdom
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createElement, useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { EMPTY_DRAFT } from '@/lib/scene-draft';
import type { StoryboardScene } from '@/lib/storyboard-doc';
import { DEFAULT_STORY_FORMAT, type StoryFormat } from '@/lib/story-format';
import { sceneStats } from '@/lib/storyboard-scenes';
import { formatDuration } from '../scene-list';
import { ScenesStep } from '../ScenesStep';
import { useScriptPlace } from '../use-script-place';
import type { StoryVoiceState } from '../use-story-voice';
import { fakeApi, jsonResponse } from './fake-api';
import { ownViewOf, recordingOf, recordingsStateOf } from './recordings-state';
import { voiceStateOf, voiceViewOf } from './voice-state';

const scene = (id: string, title: string, speech = ''): StoryboardScene => ({ id, title, shows: '', speech });
const EXAMPLE = { id: 'board', title: 'Planning board', hasScenes: true };
let latest: StoryboardScene[] = [];
function Harness({ initial, format, voice }: { initial: StoryboardScene[]; format: StoryFormat; voice?: StoryVoiceState }) {
  const [scenes, setScenes] = useState(initial);
  latest = scenes;
  const place = useScriptPlace();
  const [isHere, setHere] = useState(true);
  const step = createElement(ScenesStep, {
    scenes,
    update: (change: (current: StoryboardScene[]) => StoryboardScene[]) => setScenes((current) => (latest = change(current))),
    format,
    name: 'Q3',
    rename: () => undefined,
    place,
    storyboardId: 'q3',
    voice,
    recordings: voice && recordingsStateOf(),
    sceneDraft: voice && { draft: EMPTY_DRAFT, change: () => undefined, isMaking: false, message: null, notKept: null, make: async () => null },
  });
  return createElement('div', null, createElement('button', { type: 'button', onClick: () => setHere(!isHere) }, 'Other step'), isHere ? step : null);
}
const show = (initial: StoryboardScene[] = [], format: StoryFormat = DEFAULT_STORY_FORMAT, voice?: StoryVoiceState) => {
  latest = initial;
  fakeApi({
    'GET /api/storyboard-examples': () => jsonResponse({ examples: [EXAMPLE] }),
    'GET /api/storyboard-examples/board': () => jsonResponse({ example: { ...EXAMPLE, text: '# First\nWords.\n\n# Second\nMore.' } }),
  });
  return render(createElement(Harness, { initial, format, voice }));
};
const card = (n: number) => screen.getByRole('region', { name: `Scene ${n}` });
const title = (n: number) => within(card(n)).getByLabelText<HTMLInputElement>('Title');
const list = () => screen.getByRole('navigation', { name: 'Scenes' });
const items = () => within(within(list()).getByRole('list')).getAllByRole('button');
const isOpen = (n: number) => items().map((item) => item.getAttribute('aria-current')).every((current, index) => (current === 'true') === (index === n - 1));
const open = (user: ReturnType<typeof userEvent.setup>, n: number) => user.click(items()[n - 1] as HTMLElement);
/** To another step and back. */
const leaveAndReturn = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.click(screen.getByRole('button', { name: 'Other step' }));
  expect(screen.queryByRole('button', { name: 'Import or copy the script' })).toBeNull();
  await user.click(screen.getByRole('button', { name: 'Other step' }));
};
const words = (count: number) => Array.from({ length: count }, () => 'word').join(' ');

const menu = () => screen.getByRole('button', { name: 'Move, duplicate or delete this scene' });
const action = (name: string) => screen.getByRole<HTMLButtonElement>('button', { name });
/** Presses an action of the open scene's menu. */
const press = async (user: ReturnType<typeof userEvent.setup>, name: string) => {
  if (menu().getAttribute('aria-expanded') !== 'true') await user.click(menu());
  await user.click(action(name));
};

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('step 2, the open scene', () => {
  it('writes the first scene with the focus on its title', async () => {
    const user = userEvent.setup();
    show();
    await user.click(screen.getByRole('button', { name: 'Write the first scene' }));
    expect(title(1).placeholder).toBe('Scene 1');
    expect(document.activeElement).toBe(title(1));
  });

  it('shows words, time, segments and totals', async () => {
    const user = userEvent.setup();
    show([scene('scene-a', 'One'), scene('scene-b', 'Two')]);
    await user.type(title(1), ' x');
    expect(items()[0]?.textContent).toContain('1 One x');
    const speech = within(card(1)).getByLabelText('What is said');
    await user.click(speech);
    await user.paste('First one. Second one. Third one.');
    expect(card(1).textContent).toMatch(/\d+ s/);
    await user.click(within(card(1)).getByText('6 words · 3 segments'));
    expect(card(1).querySelector('details')?.open).toBe(true);
    expect(within(card(1)).getAllByRole('listitem')).toHaveLength(3);
    expect(screen.getByText(/^2 scenes · 6 words · about \d+ s$/)).toBeTruthy();
  });

  it('has no limit of words for a voice in one scene', () => {
    show([scene('scene-a', 'One', words(361))]);
    expect(screen.getByText(/^1 scene · 361 words · about /)).toBeTruthy();
    expect(screen.queryByRole('note')).toBeNull();
  });

  it('lists speech lines that would be read as scene lines', () => {
    show([scene('scene-a', 'One', '# not a heading')]);
    expect(within(screen.getByRole('note')).getAllByRole('listitem').map((item) => item.textContent).join(' ')).toContain('# not a heading');
  });

  it('duplicates, and moves with buttons and the live line', async () => {
    const user = userEvent.setup();
    show([scene('scene-a', 'One')]);
    await press(user, 'Duplicate');
    expect(title(2).value).toBe('One (copy)');
    expect(document.activeElement).toBe(title(2));
    expect(menu().getAttribute('aria-expanded')).toBe('false');
    await user.click(menu());
    expect(action('Move down').disabled).toBe(true);
    await press(user, 'Move up');
    expect(action('Move up').disabled).toBe(true);
    expect(title(1).value).toBe('One (copy)');
    expect(screen.getByText('Scene 2 moved to position 1.')).toBeTruthy();
  });

  it('moves with Alt+ArrowDown and keeps focus in the speech box', async () => {
    const user = userEvent.setup();
    show([scene('scene-a', 'One'), scene('scene-b', 'Two')]);
    await user.click(within(card(1)).getByLabelText('What is said'));
    await user.keyboard('{Alt>}{ArrowDown}{/Alt}');
    expect(latest.map((item) => item.title)).toEqual(['Two', 'One']);
    expect(document.activeElement).toBe(within(card(2)).getByLabelText('What is said'));
  });

  it('asks before deleting a scene with words and focuses the next title', async () => {
    const user = userEvent.setup();
    const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true);
    show([scene('scene-a', 'One', 'Some words'), scene('scene-b', 'Two')]);
    await press(user, 'Delete');
    expect(latest).toHaveLength(2);
    expect(document.activeElement).toBe(menu());
    await press(user, 'Delete');
    expect(confirm).toHaveBeenCalledWith('Delete scene 1 "One"? Its words go with it.');
    expect(latest.map((item) => item.title)).toEqual(['Two']);
    expect(document.activeElement).toBe(title(1));
  });

  it('deletes an empty scene without asking', async () => {
    const user = userEvent.setup();
    const confirm = vi.spyOn(window, 'confirm');
    show([scene('scene-a', '')]);
    await press(user, 'Delete');
    expect(confirm).not.toHaveBeenCalled();
    expect(latest).toHaveLength(0);
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Write the first scene' }));
  });

  it('stops adding at 40 scenes', async () => {
    const user = userEvent.setup();
    show(Array.from({ length: 40 }, (_, index) => scene(`scene-${index}`, `S${index}`)));
    expect((screen.getByRole('button', { name: 'Add scene' }) as HTMLButtonElement).disabled).toBe(true);
    await user.click(menu());
    expect(action('Duplicate').disabled).toBe(true);
    expect(screen.getByText('A storyboard holds at most 40 scenes.')).toBeTruthy();
  });

  it('moves two places with the menu open, then keeps the focus in the menu', async () => {
    const user = userEvent.setup();
    show([scene('scene-a', 'One'), scene('scene-b', 'Two'), scene('scene-c', 'Three')]);
    await open(user, 3);
    await press(user, 'Move up');
    expect(document.activeElement).toBe(action('Move up'));
    await press(user, 'Move up');
    expect(latest.map((item) => item.title)).toEqual(['Three', 'One', 'Two']);
    expect(title(1).value).toBe('Three');
    expect(menu().getAttribute('aria-expanded')).toBe('true');
    const box = document.getElementById(menu().getAttribute('aria-controls') ?? '');
    await waitFor(() => expect(document.activeElement).toBe(box));
    await user.keyboard('{Escape}');
    expect(menu().getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(menu());
  });

  it('says a move again when the same one is made twice in a row', async () => {
    const user = userEvent.setup();
    show([scene('scene-a', 'One'), scene('scene-b', 'Two')]);
    items()[1]?.focus();
    await user.keyboard('{Alt>}{ArrowUp}{/Alt}');
    const first = screen.getByText(/Scene 2 moved to position 1/).textContent;
    items()[1]?.focus();
    await user.keyboard('{Alt>}{ArrowUp}{/Alt}');
    expect(screen.getByText(/Scene 2 moved to position 1/).textContent).not.toBe(first);
  });

  it('shows the words and the description of the open scene at once (AC-SB-002-5)', () => {
    show([{ ...scene('scene-a', 'One', 'Some words.'), shows: 'A chart.' }]);
    expect(within(card(1)).getByLabelText<HTMLTextAreaElement>('What is said').value).toBe('Some words.');
    expect(within(card(1)).getByLabelText<HTMLTextAreaElement>('What the scene shows').value).toBe('A chart.');
    expect(within(card(1)).getByText('optional, never spoken')).toBeTruthy();
  });

  it('says No words yet beside the title and has no segments without words', () => {
    show([scene('scene-a', 'One')]);
    expect(within(card(1)).getByText('No words yet')).toBeTruthy();
    expect(card(1).querySelector('details')).toBeNull();
  });

  it('limits the three fields', () => {
    show([scene('scene-a', 'One')]);
    expect(title(1).maxLength).toBe(200);
    expect(within(card(1)).getByLabelText<HTMLTextAreaElement>('What the scene shows').maxLength).toBe(3000);
    expect(within(card(1)).getByLabelText<HTMLTextAreaElement>('What is said').maxLength).toBe(20000);
  });
});

describe('step 2, the scene list', () => {
  const two = () => [scene('scene-a', 'One', 'Some words.'), scene('scene-b', 'Two')];

  it('shows one scene at a time; a click opens another and keeps the focus in the list', async () => {
    const user = userEvent.setup();
    show(two());
    expect(isOpen(1)).toBe(true);
    expect(screen.getAllByLabelText('Title')).toHaveLength(1);
    await open(user, 2);
    expect(isOpen(2)).toBe(true);
    expect(title(2).value).toBe('Two');
    expect(screen.queryByRole('region', { name: 'Scene 1' })).toBeNull();
    expect(document.activeElement).toBe(items()[1]);
  });

  it('opens an added scene', async () => {
    const user = userEvent.setup();
    show(two());
    await user.click(screen.getByRole('button', { name: 'Add scene' }));
    expect(isOpen(3)).toBe(true);
    expect(document.activeElement).toBe(title(3));
    expect(items()[2]?.textContent).toContain('Scene 3');
  });

  it('opens the next scene after a delete, and the one before after the last', async () => {
    const user = userEvent.setup();
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    show([scene('scene-a', 'One'), scene('scene-b', 'Two'), scene('scene-c', 'Three')]);
    await open(user, 2);
    await press(user, 'Delete');
    expect(title(2).value).toBe('Three');
    expect(document.activeElement).toBe(title(2));
    await press(user, 'Delete');
    expect(title(1).value).toBe('One');
    expect(document.activeElement).toBe(title(1));
  });

  it('moves a scene with Alt+ArrowDown in the list and keeps the focus and the open scene', async () => {
    const user = userEvent.setup();
    show([scene('scene-a', 'One'), scene('scene-b', 'Two'), scene('scene-c', 'Three')]);
    items()[1]?.focus();
    await user.keyboard('{Alt>}{ArrowDown}{/Alt}');
    expect(latest.map((item) => item.title)).toEqual(['One', 'Three', 'Two']);
    expect(document.activeElement).toBe(items()[2]);
    expect(title(1).value).toBe('One');
    // The first scene, open without a click, stays open at its new place.
    items()[0]?.focus();
    await user.keyboard('{Alt>}{ArrowDown}{/Alt}');
    expect(isOpen(2)).toBe(true);
    expect(title(2).value).toBe('One');
    expect(document.activeElement).toBe(items()[1]);
  });

  it('duplicates the first of three right after it, and typing changes the copy only', async () => {
    const user = userEvent.setup();
    show([scene('scene-a', 'One', 'Old.'), scene('scene-b', 'Two', 'Old.'), scene('scene-c', 'Three', 'Old.')]);
    await press(user, 'Duplicate');
    expect(latest.map((item) => item.title)).toEqual(['One', 'One (copy)', 'Two', 'Three']);
    expect(isOpen(2)).toBe(true);
    await user.type(screen.getByLabelText('What is said'), ' New.');
    expect(latest.map((item) => item.speech)).toEqual(['Old.', 'Old. New.', 'Old.', 'Old.']);
  });

  it('typing after Alt+ArrowDown changes the moved scene only', async () => {
    const user = userEvent.setup();
    show([scene('scene-a', 'One', 'Old.'), scene('scene-b', 'Two', 'Old.'), scene('scene-c', 'Three', 'Old.')]);
    await user.click(screen.getByLabelText('What is said'));
    await user.keyboard('{Alt>}{ArrowDown}{/Alt}');
    await user.keyboard(' New.');
    expect(latest.map((item) => [item.title, item.speech])).toEqual([['Two', 'Old.'], ['One', 'Old. New.'], ['Three', 'Old.']]);
  });

  it('collapses to numbers, keeps the open scene and the focus on the button', async () => {
    const user = userEvent.setup();
    show(two());
    await open(user, 2);
    await user.click(screen.getByRole('button', { name: 'Hide the scene list' }));
    expect(items().map((item) => item.textContent)).toEqual(['1', '2']);
    expect(items()[1]?.getAttribute('aria-label')).toBe('Scene 2 Two');
    expect(items()[1]?.title).toBe('Two');
    expect(isOpen(2)).toBe(true);
    expect(screen.queryByRole('button', { name: 'Add scene' })).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Show the scene list' }));
    await user.keyboard('{Enter}');
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Hide the scene list' }));
  });

  it('says No words yet for a scene without words', () => {
    show(two());
    expect(items()[0]?.textContent).toMatch(/\d+ s/);
    expect(items()[1]?.textContent).toContain('No words yet');
  });

  it('marks a scene with words to check, open and collapsed, and says what on that scene only', async () => {
    const user = userEvent.setup();
    show([scene('scene-a', 'One', 'Fine.'), scene('scene-b', 'Two', 'Fine.\n# not a heading')]);
    expect(items()[0]?.textContent).not.toContain('Check the words');
    expect(items()[1]?.textContent).toContain('Check the words');
    expect(screen.queryByRole('note')).toBeNull();
    await open(user, 2);
    expect(screen.getByRole('note').textContent).toContain('# not a heading');
    await user.click(screen.getByRole('button', { name: 'Hide the scene list' }));
    expect(items().map((item) => item.getAttribute('aria-label'))).toEqual(['Scene 1 One', 'Scene 2 Two, check the words']);
  });

  it('has no limit of words for a voice in all scenes', () => {
    show([scene('scene-a', 'One', words(200)), scene('scene-b', 'Two', words(161))]);
    expect(screen.getByText(/^2 scenes · 361 words · about /)).toBeTruthy();
    expect(screen.queryByRole('note')).toBeNull();
  });
});

describe('step 2, the layout of a scene', () => {
  const LEFT: StoryFormat = { shape: '16:9', staging: { kind: 'beside', side: 'left' } };
  const staged = (): StoryboardScene[] => [
    scene('scene-a', 'One', 'Some words.'),
    { ...scene('scene-b', 'Two', 'Fine.\n# not a heading'), staging: { kind: 'speaker' } },
    { ...scene('scene-c', 'Three', 'Some words.'), staging: { kind: 'beside', side: 'left', share: 60 } },
  ];

  it('stands in the list only where it differs from the usual one, open and collapsed', async () => {
    const user = userEvent.setup();
    show(staged(), LEFT);
    expect(items().map((item) => /speaker/i.exec(item.textContent ?? '')?.[0] ?? null)).toEqual([null, 'Speaker', null]);
    expect(items()[1]?.textContent).toContain('Speaker only');
    await user.click(screen.getByRole('button', { name: 'Hide the scene list' }));
    expect(items().map((item) => item.getAttribute('aria-label'))).toEqual(['Scene 1 One', 'Scene 2 Two, speaker only, check the words', 'Scene 3 Three']);
  });

  it('changes the open scene only, and is closed for the next one', async () => {
    const user = userEvent.setup();
    show(staged(), LEFT);
    await user.click(action('Change layout'));
    await user.click(screen.getByRole('radio', { name: 'No speaker' }));
    expect(latest.map((item) => item.staging?.kind)).toEqual(['content', 'speaker', 'beside']);
    expect(items()[0]?.textContent).toContain('No speaker');
    await open(user, 2);
    expect(screen.queryAllByRole('radio')).toHaveLength(0);
    expect(action('Change layout').getAttribute('aria-expanded')).toBe('false');
  });

  it('still moves the scene with Alt+ArrowDown while the layouts are open', async () => {
    const user = userEvent.setup();
    show(staged(), LEFT);
    await user.click(action('Change layout'));
    const chosen = screen.getByRole('radio', { name: /^As the story/ });
    chosen.focus();
    await user.keyboard('{Alt>}{ArrowDown}{/Alt}');
    expect(latest.map((item) => [item.title, item.staging?.kind])).toEqual([['Two', 'speaker'], ['One', undefined], ['Three', 'beside']]);
    expect(document.activeElement).toBe(chosen);
  });
});

describe('step 2, import and copy', () => {
  const link = () => screen.getByRole('button', { name: 'Import or copy the script' });
  const readIn = async (user: ReturnType<typeof userEvent.setup>, text: string) => {
    await user.click(screen.getByLabelText('Script text'));
    await user.paste(text);
    await user.click(screen.getByRole('button', { name: 'Read into scenes' }));
  };

  it('offers the three ways to start for an empty storyboard, and takes no focus', async () => {
    show();
    expect(screen.getByRole('heading', { name: 'Start the script' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Write the first scene' })).toBeTruthy();
    expect(screen.getByLabelText('Script text')).toBeTruthy();
    expect(await screen.findByRole('combobox', { name: 'Example' })).toBeTruthy();
    for (const name of ['Done', 'Copy as text', 'Import or copy the script']) expect(screen.queryByRole('button', { name })).toBeNull();
    expect(screen.queryByRole('navigation', { name: 'Scenes' })).toBeNull();
    expect(document.activeElement).toBe(document.body);
  });

  it('opens from the link with the focus on its heading, and Done goes back', async () => {
    const user = userEvent.setup();
    show([scene('scene-a', 'One'), scene('scene-b', 'Two')]);
    await open(user, 2);
    await user.click(link());
    expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'Import or copy the script' }));
    expect(screen.getByRole('heading', { name: 'Import or copy the script' }).className).toContain('focus-visible:ring-2');
    expect(link().getAttribute('aria-expanded')).toBe('true');
    expect(items().some((item) => item.hasAttribute('aria-current'))).toBe(false);
    expect(screen.queryByLabelText('Title')).toBeNull();
    expect(screen.getByRole('button', { name: 'Copy as text' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Write the first scene' })).toBeNull();
    await user.keyboard('{Escape}');
    expect(link().getAttribute('aria-expanded')).toBe('true');
    await user.click(screen.getByRole('button', { name: 'Done' }));
    expect(title(2).value).toBe('Two');
    expect(document.activeElement).toBe(link());
  });

  it('puts the focus on the title after Done when the list is collapsed', async () => {
    const user = userEvent.setup();
    show([scene('scene-a', 'One')]);
    await user.click(link());
    await user.click(screen.getByRole('button', { name: 'Hide the scene list' }));
    await user.click(screen.getByRole('button', { name: 'Done' }));
    expect(document.activeElement).toBe(title(1));
  });

  it('closes when a scene is chosen or added', async () => {
    const user = userEvent.setup();
    show([scene('scene-a', 'One'), scene('scene-b', 'Two')]);
    await user.click(link());
    await open(user, 2);
    expect(title(2).value).toBe('Two');
    await user.click(link());
    await user.click(screen.getByRole('button', { name: 'Add scene' }));
    expect(document.activeElement).toBe(title(3));
  });

  it('opens the first scene after an import, with a notice until Hide', async () => {
    const user = userEvent.setup();
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    show([scene('scene-a', 'One'), scene('scene-b', 'Two')]);
    await open(user, 2);
    await user.click(link());
    await readIn(user, `# ${'t'.repeat(250)}\nWords.\n\n# New two\nMore.`);
    expect(isOpen(1)).toBe(true);
    expect(latest.map((item) => item.id)).toEqual(['scene-a', 'scene-b']);
    expect(document.activeElement).toBe(title(1));
    const notice = 'The title of scene 1 was shortened to 200 characters.';
    expect(screen.getByText(notice)).toBeTruthy();
    await open(user, 2);
    expect(screen.getByText(notice)).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Hide' }));
    expect(screen.queryByText(notice)).toBeNull();
    expect(document.activeElement).toBe(title(2));
  });

  it('keeps a pasted text through a scene, Done, Add scene and a change of step, until it is read', async () => {
    const user = userEvent.setup();
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    show([scene('scene-a', 'One'), scene('scene-b', 'Two')]);
    const box = () => screen.getByLabelText<HTMLTextAreaElement>('Script text');
    await user.click(link());
    await user.click(box());
    await user.paste('# Mine\nWords.');
    const ways = [
      () => open(user, 2),
      () => user.click(screen.getByRole('button', { name: 'Done' })),
      () => user.click(link()),
      () => user.click(screen.getByRole('button', { name: 'Add scene' })),
      () => leaveAndReturn(user),
    ];
    for (const leave of ways) {
      await leave();
      await user.click(link());
      expect(box().value).toBe('# Mine\nWords.');
    }
    await user.click(screen.getByRole('button', { name: 'Read into scenes' }));
    expect(title(1).value).toBe('Mine');
    await user.click(link());
    expect(box().value).toBe('');
  });

  it('keeps a pasted text after Write the first scene', async () => {
    const user = userEvent.setup();
    show();
    await user.click(screen.getByLabelText('Script text'));
    await user.paste('Mine.');
    await user.click(screen.getByRole('button', { name: 'Write the first scene' }));
    await user.click(link());
    expect(screen.getByLabelText<HTMLTextAreaElement>('Script text').value).toBe('Mine.');
  });

  it('keeps the notice through a change of step and drops it with the last scene; its box is always there', async () => {
    const user = userEvent.setup();
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    show();
    const live = document.querySelector('[aria-live="polite"]');
    await readIn(user, `# ${'t'.repeat(250)}\nWords.`);
    expect(live?.isConnected).toBe(true);
    expect(live?.textContent).toContain('was shortened to 200 characters');
    await leaveAndReturn(user);
    expect(screen.getByRole('button', { name: 'Hide' })).toBeTruthy();
    await press(user, 'Delete');
    await user.click(screen.getByRole('button', { name: 'Write the first scene' }));
    expect(screen.queryByRole('button', { name: 'Hide' })).toBeNull();
  });

  it('drops the notice of the import before', async () => {
    const user = userEvent.setup();
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    show();
    await readIn(user, `# ${'t'.repeat(250)}\nWords.`);
    expect(screen.getByRole('button', { name: 'Hide' })).toBeTruthy();
    await user.click(link());
    await readIn(user, '# Short\nWords.');
    expect(title(1).value).toBe('Short');
    expect(screen.queryByRole('button', { name: 'Hide' })).toBeNull();
  });

  it('starts an empty storyboard from an example', async () => {
    const user = userEvent.setup();
    show();
    await screen.findByRole('combobox', { name: 'Example' });
    await user.click(screen.getByRole('button', { name: 'Use this example' }));
    await waitFor(() => expect(items()).toHaveLength(2));
    expect(title(1).value).toBe('First');
    expect(document.activeElement).toBe(title(1));
  });
});

describe('step 2, the voice', () => {
  const two = () => [scene('scene-a', 'One', 'Some words.'), scene('scene-b', 'Two', 'More words.')];
  const link = (name = 'Voice') => screen.getByRole('button', { name });
  const heading = () => screen.queryByRole('heading', { name: 'Voice' });
  const importLink = () => screen.getByRole('button', { name: 'Import or copy the script' });

  it('opens from its link with the focus on the heading, and Done goes back', async () => {
    const user = userEvent.setup();
    show(two(), undefined, voiceStateOf(voiceViewOf({})));
    await open(user, 2);
    await user.click(link());
    expect(document.activeElement).toBe(heading());
    expect(link().getAttribute('aria-expanded')).toBe('true');
    expect(items().some((item) => item.hasAttribute('aria-current'))).toBe(false);
    await user.click(screen.getByRole('button', { name: 'Done' }));
    expect(title(2).value).toBe('Two');
    expect(document.activeElement).toBe(link());
  });

  it('closes when a scene is chosen or added', async () => {
    const user = userEvent.setup();
    show(two(), undefined, voiceStateOf(voiceViewOf({})));
    await user.click(link());
    await open(user, 2);
    expect(heading()).toBeNull();
    expect(title(2).value).toBe('Two');
    await user.click(link());
    await user.click(screen.getByRole('button', { name: 'Add scene' }));
    expect(heading()).toBeNull();
    expect(document.activeElement).toBe(title(3));
  });

  it('and the script page replace each other', async () => {
    const user = userEvent.setup();
    show(two(), undefined, voiceStateOf(voiceViewOf({})));
    await user.click(importLink());
    await user.click(link());
    expect([importLink(), link()].map((item) => item.getAttribute('aria-expanded'))).toEqual(['false', 'true']);
    expect(screen.queryByLabelText('Script text')).toBeNull();
    await user.click(importLink());
    expect(heading()).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'Import or copy the script' }));
    await user.click(screen.getByRole('button', { name: 'Done' }));
    expect(document.activeElement).toBe(importLink());
  });

  it('counts the scenes that have one in the link', () => {
    show(two(), undefined, voiceStateOf(voiceViewOf({ 'scene-a': { text: 'Some words.' } })));
    expect(link('Voice · 1 of 2 scenes')).toBeTruthy();
  });

  it('stands in the list, with its own time where it says the words', async () => {
    const user = userEvent.setup();
    const scenes = [...two(), scene('scene-c', 'Three', 'Last words.'), scene('scene-d', 'Four')];
    show(scenes, undefined, voiceStateOf(voiceViewOf({ 'scene-a': { text: 'Some words.', seconds: 50 }, 'scene-b': { text: 'Older words.', seconds: 40 } })));
    const estimate = formatDuration(sceneStats(scenes[1]).seconds);
    expect(items().map((item) => item.textContent?.trim().replace(/\s+/g, ' '))).toEqual([
      '1 One 50 s Generated voice',
      `2 Two ${estimate} Voice out of date`,
      `3 Three ${estimate} No voice yet`,
      '4 Four No words yet',
    ]);
    expect(within(card(1)).getByText('50 s')).toBeTruthy();
    expect(screen.getByText(`4 scenes · 6 words · about ${formatDuration(50 + 2 * sceneStats(scenes[1]).seconds)}`)).toBeTruthy();
    await open(user, 2);
    expect(within(card(2)).getByText(estimate)).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Hide the scene list' }));
    expect(items().map((item) => item.getAttribute('aria-label'))).toEqual(['Scene 1 One', 'Scene 2 Two, voice out of date', 'Scene 3 Three', 'Scene 4 Four']);
  });

  it('is not in the list while no scene has one', () => {
    show(two(), undefined, voiceStateOf(voiceViewOf({})));
    const withVoice = items().map((item) => item.textContent);
    cleanup();
    show(two());
    expect(withVoice).toEqual(items().map((item) => item.textContent));
    expect(withVoice.join()).not.toContain('voice');
  });

  it('goes with a copy; moving and deleting a scene say nothing to it', async () => {
    const user = userEvent.setup();
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    const voice = voiceStateOf(voiceViewOf({ 'scene-a': { text: 'Some words.' } }));
    show(two(), undefined, voice);
    await press(user, 'Duplicate');
    expect(voice.copyScene).toHaveBeenCalledExactlyOnceWith('scene-a', latest[1]?.id);
    await press(user, 'Move up');
    await press(user, 'Delete');
    expect(latest.map(({ id }) => id)).toEqual(['scene-a', 'scene-b']);
    expect(voice.copyScene).toHaveBeenCalledOnce();
  });

  it('has a link also while it cannot be read, and none without a voice or without scenes', () => {
    show(two(), undefined, voiceStateOf(null));
    expect(link()).toBeTruthy();
    cleanup();
    show(two());
    expect(screen.queryByRole('button', { name: /^Voice/ })).toBeNull();
    cleanup();
    show([], undefined, voiceStateOf(voiceViewOf({})));
    expect(screen.queryByRole('button', { name: /^Voice/ })).toBeNull();
    expect(screen.getByRole('heading', { name: 'Start the script' })).toBeTruthy();
  });
});

describe('step 2, scenes from recordings', () => {
  const button = (name: string) => screen.queryByRole('button', { name });
  const heading = () => screen.queryByRole('heading', { name: 'Scenes from recordings' });

  it('start an empty storyboard, and Back leads to their button', async () => {
    const user = userEvent.setup();
    show([], undefined, voiceStateOf(ownViewOf([recordingOf('r1'), recordingOf('r2')])));
    expect(screen.getByText('Speak first, write later. The words of your recordings become the script. 2 recordings are here.')).toBeTruthy();
    await user.click(button('Start from recordings')!);
    expect(document.activeElement).toBe(heading());
    expect(button('Write the first scene')).toBeNull();
    await user.click(button('Back')!);
    expect(heading()).toBeNull();
    expect(document.activeElement).toBe(button('Start from recordings'));
  });

  it('open from the Voice panel when there is an own recording, and Back leads there', async () => {
    const user = userEvent.setup();
    show([scene('scene-a', 'One', 'Some words.')], undefined, voiceStateOf(ownViewOf([recordingOf('r1')])));
    expect(button('Start from recordings')).toBeNull();
    await user.click(button('Voice')!);
    await user.click(button('Make scenes from recordings')!);
    expect(document.activeElement).toBe(heading());
    expect(button('Voice')?.getAttribute('aria-expanded')).toBe('false');
    await user.click(button('Back')!);
    expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'Voice' }));
  });

  it('have no button without a voice, and none in the panel without an own recording', async () => {
    const user = userEvent.setup();
    show();
    expect(button('Start from recordings')).toBeNull();
    cleanup();
    show([scene('scene-a', 'One', 'Some words.')], undefined, voiceStateOf(voiceViewOf({ 'scene-a': { text: 'Some words.' } })));
    await user.click(button('Voice · 1 of 1 scene')!);
    expect(button('Make scenes from recordings')).toBeNull();
  });
});

describe('step 2, long pastes', () => {
  it('cuts a speech at the limit and says how much was left out', async () => {
    const user = userEvent.setup();
    show([scene('scene-a', 'One')]);
    await user.click(within(card(1)).getByLabelText('What is said'));
    await user.paste('a'.repeat(20010));
    expect(latest[0]?.speech).toHaveLength(20000);
    expect(within(card(1)).getByText(/10 characters were left out/)).toBeTruthy();
    expect(within(card(1)).getByText('20,000 / 20,000')).toBeTruthy();
  });

  it('shows a counter only near the limit', async () => {
    const user = userEvent.setup();
    show([scene('scene-a', 'One', 'short'), scene('scene-b', 'x'.repeat(190))]);
    expect(within(card(1)).queryByText(/ \/ /)).toBeNull();
    await open(user, 2);
    expect(within(card(2)).getByText('190 / 200')).toBeTruthy();
  });
});
