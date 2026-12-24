/** What the page shows of sounds on their way to recordings with words. Pure. */

export type AddStage = 'waiting' | 'reading' | 'saving' | 'finding-words' | 'done' | 'failed';

/** One sound on its way to a recording with words. */
export interface AddItem {
  key: number;
  name: string;
  /** 'waiting': also between saving and finding the words. */
  stage: AddStage;
  /** Share of the file that is read, 0 to 1. */
  progress: number;
  /** Only when 'failed'. */
  message: string | null;
  /** Set once it is saved. */
  recordingId: string | null;
  /** The scenes the author chose to record; null: any scene, as for files. */
  sceneIds: readonly string[] | null;
  /** From the microphone: until it is saved, its sound is only in the page. */
  isTake: boolean;
  /** 'failed', and *Try again* goes on where it stopped: the sound is in the page or saved. */
  canRetry: boolean;
}

/** What is under way, and then the question which scenes it voices. */
export interface RecordingBatch {
  sceneIds: readonly string[] | null;
  /** Null while the sounds are made ready; then those with words, in the order they were added. */
  recordingIds: readonly string[] | null;
}

export const FILES_AT_ONCE = 20;
export const WORDS_AT_ONCE = 3;

/** Stands for all files of a choice that was too large. */
const TOO_MANY_NAME = 'Files';
const TOO_MANY = `Add at most ${FILES_AT_ONCE} files at a time.`;

type NewItem = Pick<AddItem, 'key' | 'name'> & Partial<Pick<AddItem, 'recordingId' | 'sceneIds' | 'isTake'>>;

export const waitingItem = ({ key, name, recordingId = null, sceneIds = null, isTake = false }: NewItem): AddItem => ({
  key,
  name,
  stage: 'waiting',
  progress: 0,
  message: null,
  recordingId,
  sceneIds,
  isTake,
  canRetry: false,
});

export const tooManyItem = (key: number): AddItem => ({ ...waitingItem({ key, name: TOO_MANY_NAME }), stage: 'failed', message: TOO_MANY });

/** The items with a change of one; the same array when that is gone or nothing changes. */
export function withItem(items: readonly AddItem[], key: number, change: Partial<AddItem>): readonly AddItem[] {
  const before = items.find((item) => item.key === key);
  if (before === undefined) return items;
  const isSame = Object.entries(change).every(([field, value]) => before[field as keyof AddItem] === value);
  return isSame ? items : items.map((item) => (item === before ? { ...item, ...change } : item));
}

/** Whole percents, so that a long file does not draw the page for every packet. */
export const wholePercent = (share: number): number => Math.round(Math.min(1, Math.max(0, share)) * 100) / 100;
