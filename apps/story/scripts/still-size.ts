/** The size of a judged still, shared by `judge-run.ts` and `round-judge.ts`. */
import type { Project } from '@visual-flow/story-core';

/** A version's stills are drawn at its output's own size: 1920 x 1080, or 1080 x 1920 for a vertical story. */
export const stillSize = ({ frame }: Pick<Project, 'frame'>): { width: number; height: number } => ({ width: frame.designWidth, height: frame.designHeight });
