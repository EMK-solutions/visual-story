import { speechReader, storyLines, type Beat, type Project } from '@visual-flow/story-core';

/** A segment as the voice panel numbers it. `number` is null for a beat that joins two scenes: it is not spoken again. */
export interface FrameSegment {
  number: number | null;
  text: string;
}

const isSpoken = (text: string): boolean => text.trim() !== '';

const beatsOf = (project: Project): Beat[] => Object.values(project.story.scenes).flatMap((scene) => scene.beats);

/** Each beat's spoken words as one text, its segments joined with a space. */
export function beatLines(project: Project): Record<string, string> {
  const read = speechReader(project.speech);
  const textOf = (beat: Beat) => read(beat).map(({ text }) => text).join(' ');
  return Object.fromEntries(beatsOf(project).map((beat) => [beat.id, textOf(beat)]));
}

/** Each beat's segments with words, by beat id. Null when no beat of the story has more than one. */
export function beatSegments(project: Project): Record<string, FrameSegment[]> | null {
  const read = speechReader(project.speech);
  const beats = beatsOf(project).map((beat) => ({ id: beat.id, texts: read(beat).map(({ text }) => text).filter(isSpoken) }));
  if (!beats.some(({ texts }) => texts.length > 1)) return null;
  const spoken = storyLines(project)
    .filter(({ text }) => isSpoken(text))
    .map(({ beatId, text }, index) => ({ beatId, number: index + 1, text }));
  return Object.fromEntries(
    beats.map(({ id, texts }) => {
      const numbered = spoken.filter(({ beatId }) => beatId === id).map(({ number, text }): FrameSegment => ({ number, text }));
      return [id, numbered.length > 0 ? numbered : texts.map((text): FrameSegment => ({ number: null, text }))];
    }),
  );
}
