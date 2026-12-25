/** Where the voice of one storyboard is kept (ADR-018, ADR-022): beside its files, or in the database and the storage. */
export interface VoiceStore {
  /** Null: the storyboard has no voice yet. Throws when it cannot be read. */
  read(): Promise<{ document: unknown; revision: number } | null>;
  /** `revision`: of the state that was read; null when there was none. Throws `StaleStoryError` when it changed since. */
  save(document: unknown, revision: number | null): Promise<void>;
  /** The saved words as found, by recording id; one without words is left out. */
  readWords(recordingIds: readonly string[]): Promise<ReadonlyMap<string, unknown>>;
  saveWords(recordingId: string, words: unknown): Promise<void>;
  readSound(recordingId: string): Promise<Uint8Array | null>;
  /** False: another server has kept a sound under this id. */
  saveSound(recordingId: string, sound: Uint8Array): Promise<boolean>;
  /** Everything kept for these recordings. What cannot be removed stays; no document names it any more. */
  remove(recordingIds: readonly string[]): Promise<void>;
}
