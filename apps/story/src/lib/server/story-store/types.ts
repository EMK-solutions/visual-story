import type { OldSchema, StoredStoryboard, StoredVersion } from '@/lib/story-editions';

/**
 * Where storyboards are kept (ADR-023): as files on a developer's machine, in the database on a hosted site. A store only
 * keeps and finds; what a storyboard is and how it changes stays in `storyboards.ts`.
 * The caller has checked every id.
 */

/** A document as it was found, not checked yet. */
export interface HeldDoc {
  document: unknown;
  /** Names the state that was read; a file has none (0). */
  revision: number;
}

/** What a version was made of, as text. */
export interface VersionContent {
  answer: string | null;
  project: string | null;
  prompt: string | null;
}

export interface NewVersionContent {
  version: Pick<StoredVersion, 'id' | 'answerFile' | 'projectFile' | 'promptFile'>;
  content: VersionContent & { answer: string };
}

export interface StoryStore {
  /** False: the id is taken. */
  create(stored: StoredStoryboard): Promise<boolean>;
  /** Null: no such storyboard. Throws when it cannot be read. */
  read(id: string): Promise<HeldDoc | null>;
  /** `updatedAt` of the document alone, for the look of an open page. Null: no such storyboard, or it names no time. Throws when it cannot be read. */
  readTime(id: string): Promise<string | null>;
  /** All documents. One that cannot be read is left out. */
  readAll(): Promise<{ id: string; document: unknown }[]>;
  /** Saves the document with the content of the versions it newly lists. `oldSchema`: the older form that was read. Throws `StaleStoryError` when it was changed since `revision`. */
  save(stored: StoredStoryboard, held: { revision: number; oldSchema: OldSchema }, added: readonly NewVersionContent[]): Promise<void>;
  readVersion(id: string, version: NewVersionContent['version']): Promise<VersionContent>;
  /** Deletes the content of versions that the document no longer lists. */
  removeVersions(id: string, versions: readonly NewVersionContent['version'][]): Promise<void>;
}

/** Another server changed the document since it was read. The change is made again from the new state. */
export class StaleStoryError extends Error {
  constructor() {
    super('The storyboard was changed meanwhile.');
    this.name = 'StaleStoryError';
  }
}

const MAX_TRIES = 5;

/** Runs a change that reads, changes and saves; again from the start when another server was faster. */
export async function retryStale<T>(change: () => Promise<T>): Promise<T> {
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await change();
    } catch (error) {
      if (!(error instanceof StaleStoryError) || attempt >= MAX_TRIES) throw error;
    }
  }
}
