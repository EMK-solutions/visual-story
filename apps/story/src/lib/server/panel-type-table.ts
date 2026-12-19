import type { PanelType } from '@visual-flow/story-core';

/**
 * The type of every panel of the stored spec v3 answers (TM P8.2, D11): the hand answers, the model drafts and the
 * long-text fixture. Panels are named by template (`templates.<name>`) or, for a panel written as an element, by id.
 * The rule: an item with an icon and words is a card; a number a tile; a strip read left to right (aspect 4 or more) a bar;
 * a body a note; a short tag a badge; the rest generic. The drafts' types were added by this migration, not by the model.
 * `scripts/panel-types.ts` writes them; `panel-types-stored.test.ts` checks the files against this table.
 */

export interface PanelTypesOfFile {
  templates?: Readonly<Record<string, PanelType>>;
  elements?: Readonly<Record<string, PanelType>>;
}

/** Paths relative to `apps/story`. */
export const STORED_PANEL_TYPES: Readonly<Record<string, PanelTypesOfFile>> = {
  'frame-areas/fa-agenda.answer.json': { templates: { topic: 'bar' } },
  'frame-areas/fa-food-bank-history.answer.json': { templates: { stop: 'card' } },
  'frame-areas/fa-four-corners.answer.json': { templates: { point: 'card' } },
  'frame-areas/fa-genetics.answer.json': { templates: { topic: 'card', point: 'bar' } },
  'frame-areas/fa-keep-goal.answer.json': { templates: { goal: 'card', source: 'card' } },
  'frame-areas/fa-launch-review.answer.json': { templates: { chapter: 'card', note: 'card' } },
  'frame-areas/fa-now-next-later.answer.json': { templates: { plan: 'card' } },
  'frame-areas/fa-old-new.answer.json': { templates: { way: 'bar' } },
  'frame-areas/fa-org-chart.answer.json': { templates: { lead: 'card', person: 'card' } },
  'frame-areas/fa-planning-board.answer.json': { templates: { tile: 'card', part: 'card' } },
  'frame-areas/drafts/fa-food-bank-history.opus.answer.json': { templates: { year: 'badge', milestone: 'card' } },
  'frame-areas/drafts/fa-four-corners.sol.answer.json': { templates: { quadrant: 'card' } },
  'frame-areas/drafts/fa-genetics.opus.answer.json': { templates: { unit: 'card', topic: 'bar' } },
  'frame-areas/drafts/fa-keep-goal.sol.answer.json': { templates: { 'funding-card': 'card' }, elements: { goal: 'tile' } },
  'frame-areas/drafts/fa-now-next-later.opus.answer.json': { templates: { event: 'card' } },
  'frame-areas/drafts/fa-old-new.opus.answer.json': { templates: { step: 'bar' } },
  'frame-areas/drafts/fa-org-chart.sol.answer.json': { templates: { 'team-member': 'card' }, elements: { dana: 'card' } },
  'frame-areas/drafts/fa-place-route.opus.answer.json': { elements: { order: 'generic' } },
  'frame-areas/drafts/fa-quarterly-results.sol.answer.json': { templates: { metric: 'tile' } },
  'frame-areas/fixtures/long-texts.json': { templates: { team: 'card', note: 'note' }, elements: { 'note-long': 'tile', quote: 'generic' } },
};

/** A panel content found in an answer: where it is written, and its type there if any. */
export interface StoredPanel {
  /** `templates` for a template's content, `elements` for an element's (a child of a panel included). */
  owner: 'templates' | 'elements';
  name: string;
  content: Readonly<Record<string, unknown>>;
}

type Json = Record<string, unknown>;
const isRecord = (value: unknown): value is Json => typeof value === 'object' && value !== null && !Array.isArray(value);

/** Every panel content of a parsed answer file, in written order (the order of `"kind": "panel"` in its text). */
export function storedPanels(file: unknown): StoredPanel[] {
  const found: StoredPanel[] = [];
  const walk = (value: unknown, templateName: string | undefined): void => {
    if (Array.isArray(value)) {
      value.forEach((item) => walk(item, undefined));
      return;
    }
    if (!isRecord(value)) return;
    if (isRecord(value.content) && value.content.kind === 'panel') {
      const name = templateName ?? String(value.id);
      found.push({ owner: templateName === undefined ? 'elements' : 'templates', name, content: value.content });
    }
    for (const [key, item] of Object.entries(value)) {
      if (key === 'templates' && isRecord(item)) Object.entries(item).forEach(([template, body]) => walk(body, template));
      else walk(item, undefined);
    }
  };
  walk(file, undefined);
  return found;
}

/** The type the table gives a panel, or undefined when the table does not name it. */
export function tableType(path: string, panel: Pick<StoredPanel, 'owner' | 'name'>): PanelType | undefined {
  return STORED_PANEL_TYPES[path]?.[panel.owner]?.[panel.name];
}
