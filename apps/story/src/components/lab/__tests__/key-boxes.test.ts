import { describe, expect, it } from 'vitest';
import { compileStoryboardSpec, parseStoryboardSpec, type Project } from '@visual-flow/story-core';
import { changedKeys, keyBoxes } from '../key-boxes';

function project(size: string): Project {
  const parsed = parseStoryboardSpec(`# T\n## S\n### Key snapshot\n- items: Plan, Build\n- say:\n  - Plan.\n  - Build.\n### Key snapshot\n- layout: center\n- size: ${size}\n- items: Launch\n- say:\n  - Launch.`);
  if (!parsed.ok) throw new Error(parsed.issues.join('\n'));
  const compiled = compileStoryboardSpec(parsed.spec);
  if (!compiled.ok) throw new Error(compiled.issues.join('\n'));
  return compiled.project;
}

describe('key boxes', () => {
  it('names the key snapshots that look different than when they were stored', () => {
    const stored = JSON.parse(JSON.stringify(keyBoxes(project('normal')))) as ReturnType<typeof keyBoxes>;
    expect(stored).toHaveLength(2);
    expect(changedKeys(stored, keyBoxes(project('normal')))).toEqual([]);
    expect(changedKeys(stored, keyBoxes(project('small')))).toEqual([stored[1]?.title]);
  });

  it('says when there are more or fewer of them', () => {
    const stored = keyBoxes(project('normal'));
    expect(changedKeys(stored.slice(0, 1), stored)).toEqual([stored[1]?.title, '(number of key snapshots)']);
  });
});
