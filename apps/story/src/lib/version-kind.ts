import type { StoryboardVersion } from './storyboard-doc';

/** What a version holds (ADR-022), apart from how it was made (`mode`): an update and a copy are of the kind of their source. */
export type VersionKind = 'storyboard' | 'animated';

/** `v3`: every picture and every move from the model, an animated draft. Else key frames with code-made moves. */
export const versionKind = ({ input }: Pick<StoryboardVersion, 'input'>): VersionKind => (input.format === 'v3' ? 'animated' : 'storyboard');
