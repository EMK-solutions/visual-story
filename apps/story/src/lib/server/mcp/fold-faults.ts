/** Faults that differ only in the ids they name, as one line with all ids. Only what a tool answers: the checks are the studio's. Pure. */

/** An id in quotes, or one as a step of a path such as `states.title.opacity`. */
const ID = /"([\w-]+)"|(?<=\b(?:elements|states|snapshots|scenes|transitions|children)\.)[\w-]+/g;

const idsOf = (fault: string): string[] => [...fault.matchAll(ID)].map((match) => match[1] ?? match[0]);
const shapeOf = (fault: string): string => fault.replace(ID, (match) => (match.startsWith('"') ? '"<id>"' : '<id>'));

/** One line for faults of one shape: `<id>` where they differ, and the ids of each fault behind it. */
function lineOf(faults: readonly string[]): string {
  const [first = ''] = faults;
  const rows = faults.map(idsOf);
  const differing = (rows[0] ?? []).flatMap((id, place) => (rows.some((row) => row[place] !== id) ? [place] : []));
  if (differing.length === 0) return first;
  const names = differing.map((_, index) => (index === 0 ? '<id>' : `<id${index + 1}>`));
  let place = 0;
  const line = first.replace(ID, (match) => {
    const name = names[differing.indexOf(place++)];
    if (name === undefined) return match;
    return match.startsWith('"') ? `"${name}"` : name;
  });
  const listed = rows.map((row) => differing.map((at) => row[at]).join(' / '));
  return `${line} (${names.join(' / ')}: ${[...new Set(listed)].join(', ')})`;
}

/** The faults in the order in which each kind first stands. */
export function foldFaults(faults: readonly string[]): string[] {
  const kinds = new Map<string, string[]>();
  for (const fault of faults) {
    const shape = shapeOf(fault);
    kinds.set(shape, [...(kinds.get(shape) ?? []), fault]);
  }
  return [...kinds.values()].map(lineOf);
}
