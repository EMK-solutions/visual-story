/** What an outline can ask for in this version: the fields, the pictures they become, and what is not there yet. */
const ROWS: [string, string][] = [
  ['main + items', 'explain: the main card, then its items around or beside it, linked by lines'],
  ['items only', 'grow: items join one by one in a row (steps) or a column (ranking)'],
  ['focus: X', 'focus: X moves to the top of a fresh picture, then this section’s items explain it'],
  ['hint: zoom', 'zoom: the camera goes into one item, shows its detail, and comes back'],
  ['hint: travel', 'travel: the camera pans to a new place for a new topic'],
];

export function OutlineSupport() {
  return (
    <details className="rounded-md bg-white px-2 py-1 text-xs text-slate-600">
      <summary className="cursor-pointer select-none font-medium text-slate-700">What an outline can show</summary>
      <table className="mt-1 w-full border-collapse">
        <tbody>
          {ROWS.map(([field, picture]) => (
            <tr key={field} className="align-top">
              <td className="whitespace-nowrap py-0.5 pr-2 font-mono">{field}</td>
              <td className="py-0.5">{picture}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-1">
        Every item is a card with a Lucide icon and a label, optionally toned (accent, positive, warning, negative). The agent may add
        lines, a loop or a reshape for extra beats. Not from an outline yet: stats, lists, groups, charts, images.
      </p>
    </details>
  );
}
