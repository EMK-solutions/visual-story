import { describe, expect, it } from 'vitest';
import { presetById, STORY_PRESETS } from '../catalog';
import { FOUR_CARDS_SNAPSHOTS, fourCardsPreset, fourCardsStory } from '../fixtures/four-cards';
import { FOUR_CARD_CONTENT } from '../fixtures/layout';
import { gatherStory, shrinkRailNextStory, shrinkRailStory, shrinkRailSwapNextStory, shrinkRailSwapStory } from '../fixtures/travel';
import { choiceSnapshot } from '../menu';
import { measureLayout } from '../layout';
import type { ElementState } from '../types';

describe('story presets', () => {
  it('keeps one catalog of motion recipes and their slots', () => {
    expect(STORY_PRESETS.map((preset) => preset.id)).toEqual([
      'preset-four-cards',
      'preset-slide-on',
      'preset-shrink-rail',
      'preset-shrink-rail-detail',
      'preset-chapters',
      'preset-chapters-rail',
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

  it('splits a shrink-rail topic into a card, an icon, a label, and a note', () => {
    const story = shrinkRailStory().story;
    const card = story.elements.find((element) => element.id === 'topic-1-card');
    const icon = story.elements.find((element) => element.id === 'topic-1-icon');
    const label = story.elements.find((element) => element.id === 'topic-1-label');
    const note = story.elements.find((element) => element.id === 'topic-1-detail');
    const west = gatherStory().story.elements.find((element) => element.id === 'west');
    expect(card?.content.kind).toBe('plate');
    expect(icon?.content).toMatchObject({ kind: 'icon', icon: 'sun' });
    expect(label?.content).toMatchObject({ kind: 'text', text: 'Cost', tone: 'dark' });
    expect(note?.content).toMatchObject({ kind: 'copy', title: 'The brief' });
    expect(west?.content.kind).toBe('icon');
  });

  it('opens Cost on the details story, with the icon staying square as the card changes shape', () => {
    const rail = shrinkRailStory();
    const project = shrinkRailNextStory();
    const handoff = project.story.snapshots.find((snapshot) => snapshot.id === 'snap-rail-next-1');
    expect(handoff?.title).toBe('Cost');
    expect(rail.story.snapshots.some((snapshot) => snapshot.id === handoff?.id)).toBe(false);
    const miniIcon = handoff?.states['topic-1-stay-icon'];
    const grownIcon = handoff?.states['topic-1-icon'];
    const miniCard = handoff?.states['topic-1-stay-card'];
    const grownCard = handoff?.states['topic-1-card'];
    const miniLabel = handoff?.states['topic-1-stay-label'];
    const grownLabel = handoff?.states['topic-1-label'];
    if (!miniIcon || !grownIcon || !miniCard || !grownCard || !miniLabel || !grownLabel) {
      throw new Error('Missing rail pieces');
    }
    expect(miniIcon.width).toBe(miniIcon.height);
    expect(grownIcon.width).toBe(grownIcon.height);
    expect(centered(miniIcon, miniLabel, miniCard)).toBe(true);
    expect(centered(grownIcon, grownLabel, grownCard)).toBe(true);
    expect(grownCard.width / grownCard.height).not.toBeCloseTo(miniCard.width / miniCard.height);
    expect(grownLabel.width / grownLabel.height).toBeCloseTo(miniLabel.width / miniLabel.height);
    expect(miniCard.opacity).toBe(1);
    expect(miniCard.selection).toBe(1);
    expect(miniIcon.opacity).toBe(1);
    expect(miniLabel.opacity).toBe(1);
    expect(handoff?.states['topic-2-card']?.opacity).toBe(1);
    expect(handoff?.states['topic-3-card']?.opacity).toBe(1);
    const time = project.story.snapshots.find((snapshot) => snapshot.title === 'Time');
    expect(time?.title).toBe('Time');
    expect(time?.states['topic-2-stay-card']?.opacity).toBe(1);
    expect(time?.states['topic-2-stay-card']?.selection).toBe(1);
    expect(time?.states['topic-2-stay-icon']?.opacity).toBe(1);
    expect(time?.states['topic-2-stay-label']?.opacity).toBe(1);
    expect(time?.states['topic-1-card']?.opacity).toBe(1);
    expect(time?.states['topic-3-card']?.opacity).toBe(1);
    expect(time?.states['topic-2-stay-card']?.x).toBe(handoff?.states['topic-2-card']?.x);
    expect(handoff?.layout?.display).toBe('grid');
    if (!handoff?.layout) throw new Error('Missing frame layout');
    const measured = measureLayout(handoff.layout);
    for (const [id, box] of Object.entries(measured)) {
      const stored = handoff.states[id];
      expect(stored?.x).toBe(box.x);
      expect(stored?.y).toBe(box.y);
      expect(stored?.width).toBe(box.width);
      expect(stored?.height).toBe(box.height);
    }
    expect(project.story.menu?.presentation).toBe('rearrange');
    expect(project.story.menu?.snapshotId).toBe('snap-rail-next-3');
  });

  it('keeps the open card out of a centered pair and swaps into the vacated slot', () => {
    const rail = shrinkRailSwapStory();
    const next = shrinkRailSwapNextStory();
    expect(rail.story.snapshots.map((snapshot) => snapshot.title)).toEqual(['Start', 'Topics']);
    expect(next.story.snapshots.some((snapshot) => snapshot.title === 'The brief')).toBe(false);
    const handoff = next.story.snapshots.find((snapshot) => snapshot.id === 'snap-rail-swap-0-1-2');
    const time = next.story.snapshots.find((snapshot) => snapshot.id === 'snap-rail-swap-1-0-2');
    const risk = next.story.snapshots.find((snapshot) => snapshot.id === 'snap-rail-swap-2-0-1');
    if (!handoff || !time || !risk) throw new Error('Missing swap stills');
    expect(handoff.title).toBe('Cost');
    const cost = handoff.states['topic-1-card'];
    const timeCard = handoff.states['topic-2-card'];
    const riskCard = handoff.states['topic-3-card'];
    if (!cost || !timeCard || !riskCard) throw new Error('Missing swap cards');
    expect(cost.width).toBeGreaterThan(timeCard.width);
    expect(timeCard.x).toBe(riskCard.x);
    expect(timeCard.x).toBeLessThan(cost.x);
    expect((timeCard.y + riskCard.y + riskCard.height) / 2).toBe(80 + 920 / 2);
    expect(time.states['topic-3-card']?.y).toBe(riskCard.y);
    expect(time.states['topic-1-card']?.y).toBe(timeCard.y);
    expect(time.states['topic-2-card']?.width).toBe(cost.width);
    expect(risk.states['topic-1-card']?.y).toBe(time.states['topic-1-card']?.y);
    expect(risk.states['topic-2-card']?.y).toBe(time.states['topic-3-card']?.y);

    const choice = next.story.menu?.choices.find((item) => item.id === 'topic-1');
    if (!choice) throw new Error('Missing cost choice');
    const targetId = choiceSnapshot(choice, risk.id);
    const arrived = next.story.snapshots.find((snapshot) => snapshot.id === targetId);
    expect(arrived?.states['topic-3-card']?.y).toBe(risk.states['topic-1-card']?.y);
    expect(arrived?.states['topic-2-card']?.y).toBe(risk.states['topic-2-card']?.y);
    expect(arrived?.states['topic-1-card']?.width).toBeGreaterThan(timeCard.width);
  });
});

function centered(icon: ElementState, label: ElementState, card: ElementState): boolean {
  const cardMidX = card.x + card.width / 2;
  const cardMidY = card.y + card.height / 2;
  const iconMidX = icon.x + icon.width / 2;
  const labelMidX = label.x + label.width / 2;
  const blockMidY = (icon.y + label.y + label.height) / 2;
  return iconMidX === cardMidX && labelMidX === cardMidX && blockMidY === cardMidY;
}
