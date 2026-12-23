import type { ChangeLine, SceneChange } from './scene-change';

/** The heading that *Show the change* puts the focus on; there is one on the page at a time. */
export const SCENE_CHANGE_HEADING = 'what-changed-in-this-scene';

/** A line with its sign in words, so that colour is not the only one. */
function Line({ kind, text }: ChangeLine) {
  if (kind === 'same') return <li className="text-slate-600">{text}</li>;
  const [word, Text, colours] = kind === 'before' ? (['Before', 'del', 'bg-red-50 text-red-900'] as const) : (['Now', 'ins', 'bg-emerald-50 text-emerald-900 no-underline'] as const);
  return (
    <li>
      <span className="text-xs font-medium text-slate-600">{word}</span> <Text className={`rounded px-1 ${colours}`}>{text}</Text>
    </li>
  );
}

function Lines({ heading, lines }: { heading: string; lines: readonly ChangeLine[] }) {
  if (lines.length === 0) return null;
  return (
    <section aria-label={heading} className="space-y-1">
      <h4 className="text-xs font-semibold text-slate-700">{heading}</h4>
      <ol className="space-y-1">
        {lines.map((line, index) => (
          // The lines hold no state, and the same words can come twice.
          <Line key={index} {...line} />
        ))}
      </ol>
    </section>
  );
}

/** What the author changed in the script or the layout of a scene since its key frames were made. */
export function SceneChangePart({ change }: { change: SceneChange }) {
  return (
    <div className="space-y-2 rounded-md border border-[#b45309] p-2 text-sm">
      <h3 id={SCENE_CHANGE_HEADING} tabIndex={-1} className="font-semibold text-slate-900">
        What changed in this scene
      </h3>
      <Lines heading="Words" lines={change.words} />
      <Lines heading="What the picture shows" lines={change.shows} />
      <Lines heading="Layout" lines={change.layout} />
    </div>
  );
}
