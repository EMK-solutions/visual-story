import { z } from 'zod';
import { EMPTY_DRAFT, type SceneDraft } from './scene-draft';

/**
 * The draft of scenes of a storyboard, kept in the browser's `localStorage` (SN4): it survives another step, another
 * variant, a reload and a closed browser. It holds changes only. Never sent anywhere.
 */

const PREFIX = 'visual-story:scene-draft:v1:';

const flags = z.record(z.string(), z.boolean());
const texts = z.record(z.string(), z.string());
const draftSchema: z.ZodType<SceneDraft> = z.strictObject({ ticks: flags, starts: flags, titles: texts, texts });

export const draftStorageKey = (storyboardId: string): string => `${PREFIX}${storyboardId}`;

/** Empty when nothing is kept, it does not read, or there is no storage. */
export function readDraft(storage: Storage | null, storyboardId: string): SceneDraft {
  try {
    const raw = storage?.getItem(draftStorageKey(storyboardId)) ?? null;
    const parsed = raw === null ? null : draftSchema.safeParse(JSON.parse(raw));
    return parsed?.success ? parsed.data : EMPTY_DRAFT;
  } catch {
    return EMPTY_DRAFT;
  }
}

const isEmpty = (draft: SceneDraft): boolean => Object.values(draft).every((changes) => Object.keys(changes).length === 0);

/**
 * An empty draft removes the entry. False: the browser does not keep this draft (no storage, no room, not allowed), so it
 * lives as long as the storyboard is open. An older one is then removed, so that it never comes back in its place.
 */
export function writeDraft(storage: Storage | null, storyboardId: string, draft: SceneDraft): boolean {
  if (storage === null) return isEmpty(draft);
  const key = draftStorageKey(storyboardId);
  try {
    if (isEmpty(draft)) storage.removeItem(key);
    else storage.setItem(key, JSON.stringify(draft));
    return true;
  } catch {
    removeEntry(storage, key);
    return false;
  }
}

function removeEntry(storage: Storage, key: string): void {
  try {
    storage.removeItem(key);
  } catch {
    // Nothing more can be done; the page says that the draft is not kept.
  }
}
