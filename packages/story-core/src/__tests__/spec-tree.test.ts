import { describe, expect, it } from 'vitest';
import { pictureIssues } from '../lint';
import { parseStoryboardSpec } from '../storyboard-spec';
import { compileStoryboardSpec } from '../verbs/from-spec';

/** kl5-04: an org chart with a role under the name of each person, the head included. */
const TEAM = `# New operations team
## The team
### Key snapshot: team
- layout: tree
- title: New operations team
- main: Dana Kim (user) — Head of Operations
- items: Leo (user) — Logistics, Priya (user) — Procurement, Sam (user) — Facilities
- say:
  - Leo moves everything we ship.
  - Priya buys what we need.
  - Sam keeps the buildings running.
`;

function compiled(text: string) {
  const parsed = parseStoryboardSpec(text);
  if (!parsed.ok) throw new Error(parsed.issues.join('\n'));
  const result = compileStoryboardSpec(parsed.spec);
  if (!result.ok) throw new Error(result.issues.join('\n'));
  return result.project;
}

describe('layout tree in a spec', () => {
  it('shows a caption on main and on each item, and nothing overlaps or is cut off', () => {
    const { story, frame } = compiled(TEAM);
    const contents = JSON.stringify(story.elements);
    for (const role of ['Head of Operations', 'Logistics', 'Procurement', 'Facilities']) expect(contents).toContain(role);
    for (const still of story.snapshots) expect(pictureIssues(story.elements, still, frame)).toEqual([]);
  });
});

describe('cards without an icon in a cycle', () => {
  it('have their labels in the middle, as in a row; those with an icon beside it', () => {
    const { story } = compiled('# Loop\n## Loop\n### Key snapshot: loop\n- layout: cycle\n- items: Plan (map), Do — now, Check\n- reveal: together\n- say: Around it goes.\n');
    const alignOf = (id: string) => story.elements.find((element) => element.id === id)?.content;
    expect(alignOf('do')).toMatchObject({ kind: 'card', align: 'center' });
    expect(alignOf('check')).toMatchObject({ kind: 'card', align: 'center' });
    expect(alignOf('plan')).not.toHaveProperty('align');
  });
});
