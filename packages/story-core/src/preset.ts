import type { Element, Project, SlotContent } from './types';

/** A hole in a preset. Motion refers to this id; content is supplied later. */
export interface PresetSlot<SlotId extends string = string> {
  id: SlotId;
  role: string;
}

/** A sentence the preset speaks. Callers may replace `text` when creating a story. */
export interface PresetLine<LineId extends string = string> {
  id: LineId;
  role: string;
  text: string;
}

/**
 * A reusable motion recipe. `slots` and `lines` are the injectable holes.
 * `create` pours content into those holes and returns an ordinary Project.
 * The same preset can be filled with different icons, labels, or detail copy.
 */
export interface StoryPreset<SlotId extends string = string, LineId extends string = string> {
  id: string;
  title: string;
  summary: string;
  slots: readonly PresetSlot<SlotId>[];
  lines: readonly PresetLine<LineId>[];
  create(
    content: Partial<Record<SlotId, SlotContent>>,
    lines?: Partial<Record<LineId, string>>,
  ): Project;
}

export function requireFills<SlotId extends string>(
  slots: readonly PresetSlot<SlotId>[],
  content: Partial<Record<SlotId, SlotContent>>,
): Record<SlotId, SlotContent> {
  const filled = {} as Record<SlotId, SlotContent>;
  for (const slot of slots) {
    const value = content[slot.id];
    if (!value) throw new Error(`Preset is missing content for slot "${slot.id}"`);
    filled[slot.id] = value;
  }
  return filled;
}

export function elementsInSlotOrder<SlotId extends string>(
  slots: readonly PresetSlot<SlotId>[],
  content: Record<SlotId, SlotContent>,
): Element[] {
  return slots.map((slot) => ({ id: slot.id, content: content[slot.id] }));
}

export function applyLine<LineId extends string>(
  lines: readonly PresetLine<LineId>[],
  id: LineId,
  overrides?: Partial<Record<LineId, string>>,
): string {
  const override = overrides?.[id];
  if (override !== undefined) return override;
  const line = lines.find((item) => item.id === id);
  if (!line) throw new Error(`Preset has no line "${id}"`);
  return line.text;
}

/** Short name for a frame title when the frame is about one slot. */
export function contentTitle(content: SlotContent): string {
  switch (content.kind) {
    case 'icon-label':
      return content.label;
    case 'detail':
      return content.title;
    case 'icon':
      return content.icon;
    case 'chapter':
    case 'copy':
      return content.title;
    case 'text':
      return content.text;
    case 'lane':
      return content.title;
    case 'shape':
      return content.label ?? '';
    case 'plate':
    case 'connector':
    case 'path':
      return '';
  }
}

export function contentIcon(content: SlotContent): string {
  switch (content.kind) {
    case 'icon':
    case 'icon-label':
    case 'detail':
    case 'chapter':
      return content.icon;
    case 'text':
    case 'copy':
    case 'plate':
    case 'connector':
    case 'path':
    case 'lane':
    case 'shape':
      return '';
  }
}
