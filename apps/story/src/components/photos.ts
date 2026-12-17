import type { Project, RegionPaint } from '@visual-flow/story-core';

/** The photos that fill countries: files in `public/photos`, loaded and decoded before a story starts. */

/** The picture is kept, so the browser has it ready when a jump in the story shows it at once. */
type Photo = { status: 'loading' | 'missing' } | { status: 'ready'; picture: HTMLImageElement };

/** So long a story waits for a photo that neither comes nor fails. Then it starts with the country in its colour. */
const MOST_WAIT_MS = 8000;

const known = new Map<string, Photo>();

export const photoAddress = (photo: string): string => `/photos/${photo}`;

/** A project does not change, so its photos are found once, not in every frame. */
const named = new WeakMap<Project, readonly string[]>();

/** The photos of a story, each once. */
export function projectPhotos(project: Project): readonly string[] {
  const found = named.get(project) ?? [...new Set(project.story.elements.flatMap(({ content }) => (content.kind === 'map-region' && content.photo !== undefined ? [content.photo] : [])))];
  named.set(project, found);
  return found;
}

/**
 * The photo of a region, once it is loaded. Undefined without one, and for a file that is missing:
 * the region then shows its colour. In front of an audience a plain country is better than no story.
 */
export const readyPhoto = ({ photo }: RegionPaint): string | undefined => (photo !== undefined && known.get(photo)?.status === 'ready' ? photo : undefined);

/** A photo counts as done when it is there, and also when it cannot be had. */
export const arePhotosLoading = (photos: readonly string[]): boolean => photos.some((photo) => (known.get(photo)?.status ?? 'loading') === 'loading');

/** Asks for the photos nobody has asked for yet. `onChange` is called after each of them. Only in a browser. */
export function requestPhotos(photos: readonly string[], onChange: () => void): void {
  for (const photo of photos.filter((each) => !known.has(each))) {
    known.set(photo, { status: 'loading' });
    const picture = new Image();
    picture.src = photoAddress(photo);
    const settle = (result: Photo) => () => {
      clearTimeout(waiting);
      known.set(photo, result);
      onChange();
    };
    // A late answer still counts: the photo then shows.
    const waiting = setTimeout(settle({ status: 'missing' }), MOST_WAIT_MS);
    picture.decode().then(settle({ status: 'ready', picture }), settle({ status: 'missing' }));
  }
}
