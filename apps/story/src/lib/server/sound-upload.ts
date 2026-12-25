import { randomUUID } from 'node:crypto';
import { SOUND_BUCKET, downloadSound, soundFolder, storyOwner, storyRowId } from './story-store';

/**
 * The way of a recording into a hosted site: the page sends the sound straight to the storage, because the server takes at
 * most 4.5 MB in a request and a sound has up to 29. Then it names the upload, and the server checks and keeps it.
 */
export const UPLOAD_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

const pathOf = (folder: string, uploadId: string): string => `${folder}/upload-${uploadId}.wav`;

/** Where the page may send one sound; null when there is no such storyboard. */
export async function openUpload(storyboardId: string): Promise<{ uploadId: string; url: string } | null> {
  const owner = await storyOwner();
  const rowId = await storyRowId(owner, storyboardId);
  if (rowId === null) return null;
  const uploadId = randomUUID();
  const { data, error } = await owner.client.storage.from(SOUND_BUCKET).createSignedUploadUrl(pathOf(soundFolder(owner, rowId), uploadId));
  if (error !== null) throw new Error('no place for the sound');
  return { uploadId, url: data.signedUrl };
}

/** The sound that was sent; null when there is none. It is removed from its first place. */
export async function takeUpload(storyboardId: string, uploadId: string): Promise<Uint8Array | null> {
  const owner = await storyOwner();
  const rowId = await storyRowId(owner, storyboardId);
  if (rowId === null || !UPLOAD_ID.test(uploadId)) return null;
  const path = pathOf(soundFolder(owner, rowId), uploadId);
  const sound = await downloadSound(owner, path);
  await owner.client.storage.from(SOUND_BUCKET).remove([path]);
  return sound;
}
