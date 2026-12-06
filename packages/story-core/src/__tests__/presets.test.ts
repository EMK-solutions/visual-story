import { describe, expect, it } from 'vitest';
import { presetById, STORY_PRESETS } from '../catalog';
import { FOUR_CARDS_SNAPSHOTS, fourCardsPreset, fourCardsStory } from '../fixtures/four-cards';
import { FOUR_CARD_CONTENT } from '../fixtures/layout';
import { gatherStory, shrinkRailStory } from '../fixtures/travel';

describe('story presets', () => {
  it('keeps one catalog of motion recipes and their slots', () => {
    expect(STORY_PRESETS.map((preset) => preset.id)).toEqual([
      'preset-four-cards',
      'preset-slide-on',
      'preset-shrink-rail',
      'preset-chapters',
      'preset-points',
      'preset-gather',
      'preset-two-scenes',
    ]);
    expect(presetById('preset-four-cards')?.slots.map((slot) => slot.id)).toEqual([
      'card-1',
      'card-2',
      'card-3',
      'card-4',
    ]);
    expect(presetById('preset-shrink-rail')?.slots.map((slot) => slot.id)).toEqual([
      'topic-1',
      'topic-2',
      'topic-3',
    ]);
  });

  it('pours different faces into the same motion', () => {
    const project = fourCardsPreset.create(
      {
        ...FOUR_CARD_CONTENT,
        'card-1': { kind: 'icon', icon: 'bolt' },
        'card-2': { kind: 'detail', icon: 'leaf', title: 'Revenue', body: 'Up this quarter.' },
      },
      { 'card-2': 'Revenue is the point.' },
    );
    const demo = fourCardsStory();

    expect(project.story.elements.map((element) => element.content)).toEqual([
      { kind: 'icon', icon: 'bolt' },
      { kind: 'detail', icon: 'leaf', title: 'Revenue', body: 'Up this quarter.' },
      FOUR_CARD_CONTENT['card-3'],
      FOUR_CARD_CONTENT['card-4'],
    ]);
    expect(project.story.snapshots.find((snapshot) => snapshot.id === FOUR_CARDS_SNAPSHOTS.card1)?.title).toBe(
      'bolt',
    );
    expect(project.story.snapshots.find((snapshot) => snapshot.id === FOUR_CARDS_SNAPSHOTS.card2)?.title).toBe(
      'Revenue',
    );
    expect(project.speech.segments.find((segment) => segment.id === 'seg-card-2')?.text).toBe(
      'Revenue is the point.',
    );
    expect(project.story.snapshots.map((snapshot) => snapshot.states)).toEqual(
      demo.story.snapshots.map((snapshot) => snapshot.states),
    );
  });

  it('rejects a preset fill that leaves a slot empty', () => {
    expect(() => fourCardsPreset.create({})).toThrow(/card-1/);
  });

  it('splits a shrink-rail topic into a card and a note, and leaves West as an icon', () => {
    const story = shrinkRailStory().story;
    const card = story.elements.find((element) => element.id === 'topic-1');
    const note = story.elements.find((element) => element.id === 'topic-1-detail');
    const west = gatherStory().story.elements.find((element) => element.id === 'west');
    expect(card?.content).toMatchObject({ kind: 'icon-label', label: 'Cost' });
    expect(note?.content).toMatchObject({ kind: 'copy', title: 'The brief' });
    expect(west?.content.kind).toBe('icon');
  });
});
