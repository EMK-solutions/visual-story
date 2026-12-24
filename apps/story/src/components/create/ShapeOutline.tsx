import type { StoryShape } from '@/lib/story-format';
import { SHAPE_WORDS } from './shape-words';

/** The outline of a shape; both take the same width. */
export function ShapeOutline({ shape }: { shape: StoryShape }) {
  return (
    <span aria-hidden="true" className="flex w-12 shrink-0 justify-center">
      <span className={`rounded-sm border-2 border-slate-500 ${SHAPE_WORDS[shape].outline}`} />
    </span>
  );
}
