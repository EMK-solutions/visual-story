import { storiesInDatabase, storyOwner } from './access';
import { databaseStore } from './database-store';
import { fileStore } from './file-store';
import { databaseVoiceStore } from './database-voice-store';
import { fileVoiceStore } from './file-voice-store';
import type { StoryStore } from './types';
import type { VoiceStore } from './voice-types';

export { refusedStudio, storiesInDatabase, storyOwner, withStoryOwner } from './access';
export { failOn, storyRowId, type StoryOwner } from './database-store';
export { downloadSound, SOUND_BUCKET, soundFolder } from './database-voice-store';
export { voiceFolderOf } from './file-voice-store';
export type { VoiceStore } from './voice-types';
export { retryStale, StaleStoryError, type HeldDoc, type NewVersionContent, type StoryStore, type VersionContent } from './types';

/** The store of this request. Never keep it between requests. */
export const storyStore = async (): Promise<StoryStore> => (storiesInDatabase() ? databaseStore(await storyOwner()) : fileStore);

/** The store of the voice of a storyboard; null when there is no such storyboard. The caller has checked the id. */
export const voiceStore = async (id: string): Promise<VoiceStore | null> => (storiesInDatabase() ? databaseVoiceStore(await storyOwner(), id) : fileVoiceStore(id));
