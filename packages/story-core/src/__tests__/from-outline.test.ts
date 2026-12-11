import { describe, expect, it } from 'vitest';
import { parseOutline, type AuthoringOutline, type OutlineSection } from '../authoring-outline';
import { Q4_PLATFORM_OUTLINE } from '../fixtures/outlines';
import { outlineToScript } from '../verbs/from-outline';
import { outlineShapeIssues } from '../verbs/generate';
import { compileScript } from '../verbs/script';

function parsed(text: string): AuthoringOutline {
  const result = parseOutline(text);
  if (!result.ok) throw new Error(result.issues.join('\n'));
  return result.outline;
}

/** Compiles, and keeps one scene per section and one beat per say line. */
function expectPlays(outline: AuthoringOutline) {
  const project = compileScript(outlineToScript(outline));
  expect(outlineShapeIssues(outline, project)).toEqual([]);
  return project;
}

const ONBOARDING = `# Onboarding update
Audience: sales team · Length: 120 s

## Onboarding steps
- main: Onboarding flow (workflow)
- items: Sign up (user), Connect data (database), Invite team (users), First report (chart-line)
- say:
  - Here is the four-step onboarding flow.
  - Step one: Sign up.
  - Step two: Connect data.
  - Step three: Invite the team.
  - Step four: First report.

## Data sources
- focus: Connect data
- items: CSV (file-text), Salesforce (building-2), HubSpot (globe)
- hint: zoom
- say:
  - Let's zoom in on the data connection step.
  - We support CSV files.
  - We also integrate with Salesforce.
  - And we connect to HubSpot.

## What is next
- items: Mobile app (smartphone), AI summaries (brain)
- hint: travel
- say:
  - Next, we are launching a mobile app.
  - We will also add AI summaries.
`;

const lines = (count: number) => Array.from({ length: count }, (_, index) => `Line ${index + 1}.`);
const items = (prefix: string, count: number) => Array.from({ length: count }, (_, index) => ({ label: `${prefix} ${index + 1}`, icon: 'lucide:star' }));

describe('outlineToScript', () => {
  it('plays the example outline with its start on the first line', () => {
    const outline = parsed(Q4_PLATFORM_OUTLINE);
    const script = outlineToScript(outline, 'q4');
    expect(script.start).toEqual({ show: ['platform'], line: 'Our platform rests on three pillars.' });
    expect(script.scenes[0]?.steps[0]).toMatchObject({ verb: 'explain', main: 'platform', lines: ['Payments.', 'Search.', 'And mobile.'] });
    expect(script.scenes[1]?.steps[0]).toMatchObject({ verb: 'focus', on: 'payments' });
    expectPlays(outline);
  });

  it('plays an outline whose first section has an intro line and four parts', () => {
    const project = expectPlays(parsed(ONBOARDING));
    expect(project.story.sceneIds).toHaveLength(3);
  });

  it('keeps every item as one icon-label element with its icon and tone', () => {
    const script = outlineToScript(parsed(Q4_PLATFORM_OUTLINE));
    expect(script.elements).toContainEqual({ id: 'fraud', content: { kind: 'icon-label', icon: 'lucide:shield', label: 'Fraud' }, tone: 'warning' });
    expect(script.elements).toHaveLength(7);
  });

  it('zooms in and back when the lines fit a zoom', () => {
    const outline: AuthoringOutline = {
      title: 'Z',
      sections: [
        { title: 'Hub', main: { label: 'Hub' }, items: items('Part', 2), say: lines(3) },
        { title: 'Detail', focus: 'Part 1', items: items('Detail', 3), hint: 'zoom', say: ['In.', 'Back.'] },
      ],
    };
    expect(outlineToScript(outline).scenes[1]?.steps[0]).toMatchObject({ verb: 'zoom', reveal: ['detail-1', 'detail-2', 'detail-3'] });
    expectPlays(outline);
  });

  const kinds = ['main', 'items', 'focus'] as const;
  for (const kind of kinds) {
    for (const itemCount of [1, 2, 3, 5]) {
      for (const lineCount of [1, 2, 3, 4, 6, 8]) {
        it(`plays a ${kind} section with ${itemCount} items and ${lineCount} lines`, () => {
          const opener: OutlineSection = { title: 'Opening', main: { label: 'Hub' }, items: items('Base', 3), say: lines(4) };
          const section: OutlineSection = {
            title: 'Tested',
            ...(kind === 'main' ? { main: { label: 'Center' } } : {}),
            ...(kind === 'focus' ? { focus: 'Base 2' } : {}),
            items: items('Item', itemCount),
            say: lines(lineCount),
          };
          // As the first section (no focus there) and as a later one.
          if (kind !== 'focus') expectPlays({ title: 'T', sections: [section] });
          expectPlays({ title: 'T', sections: [opener, section] });
        });
      }
    }
  }
});
