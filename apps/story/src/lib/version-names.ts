import type { StoryboardVersion } from '@/lib/storyboard-doc';

/**
 * How a version is called on the page: `v1`, `v2`, … by its place in its own variant (ADR-025). Ids are unique in the
 * whole storyboard, so the first version of a second variant can have the id `v3`; an id is for files and links, never
 * for a reader. Pure and client-safe.
 */
export type VersionName = (versionId: string) => string;

/** `versions`: all of one variant. An id that is not one of them, such as that of another variant, stays as it is. */
export function versionNameIn(versions: readonly Pick<StoryboardVersion, 'id'>[]): VersionName {
  const names = new Map(versions.map(({ id }, index) => [id, `v${index + 1}`]));
  return (versionId) => names.get(versionId) ?? versionId;
}
