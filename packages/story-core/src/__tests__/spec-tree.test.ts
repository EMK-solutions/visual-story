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

describe('layout tree in a spec', () => {
  it('shows a caption on main and on each item, and nothing overlaps or is cut off', () => {
    const parsed = parseStoryboardSpec(TEAM);
    if (!parsed.ok) throw new Error(parsed.issues.join('\n'));
    const result = compileStoryboardSpec(parsed.spec);
    if (!result.ok) throw new Error(result.issues.join('\n'));

    const contents = JSON.stringify(result.project.story.elements);
    for (const role of ['Head of Operations', 'Logistics', 'Procurement', 'Facilities']) expect(contents).toContain(role);
    const { story, frame } = result.project;
    for (const still of story.snapshots) expect(pictureIssues(story.elements, still, frame)).toEqual([]);
  });
});
