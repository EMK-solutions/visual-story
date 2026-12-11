import { describe, expect, it } from 'vitest';
import { MEDIA_LIBRARY_SPEC } from '../fixtures/specs';
import { parseStoryboardSpec, type StoryboardSpec } from '../storyboard-spec';
import type { ChatMessage } from '../verbs/generate';
import { reviseStoryboardSpec, specToDraft, unchangedKeySnapshots } from '../verbs/revise-spec';

function spec(text: string): StoryboardSpec {
  const parsed = parseStoryboardSpec(text);
  if (!parsed.ok) throw new Error(parsed.issues.join('\n'));
  return parsed.spec;
}

type Draft = ReturnType<typeof specToDraft> & { scenes: { title: string; snapshots: Record<string, unknown>[] }[] };

const original = spec(MEDIA_LIBRARY_SPEC);
const draft = () => JSON.parse(JSON.stringify(specToDraft(original))) as Draft;

/** A chat that answers with each reply in turn and keeps what it was sent. */
function scripted(...replies: Draft[]) {
  const sent: ChatMessage[][] = [];
  const chat = async (messages: ChatMessage[]) => {
    sent.push(messages);
    return JSON.stringify(replies[Math.min(sent.length - 1, replies.length - 1)]);
  };
  return { chat, sent };
}

const NOTE = { scene: 1, snapshot: 2, line: 'It spots faces in photos and videos.', note: 'Show the capabilities all at once' };

describe('reviseStoryboardSpec', () => {
  it('reports the notes the model could not carry out, and accepts an unchanged spec that says why', async () => {
    const reply = { ...draft(), notApplied: [{ where: '1.2', reason: 'The spec has no field for a label below the icon.' }] };
    const { chat, sent } = scripted(reply);
    const result = await reviseStoryboardSpec({ spec: original, notes: [NOTE], guide: 'GUIDE', chat });
    expect(result).toMatchObject({ ok: true, attempts: 1, unchanged: true });
    expect(result.notApplied).toEqual([{ where: '1.2', reason: 'The spec has no field for a label below the icon.' }]);
    expect(sent[0]![1]!.content).toContain('list it in notApplied');
  });

  it('sends back an unchanged spec that gives no reason', async () => {
    const changed = draft();
    changed.scenes[0]!.snapshots[1] = { ...changed.scenes[0]!.snapshots[1], lines: true };
    const { chat, sent } = scripted({ ...draft(), notApplied: [] } as Draft, changed);
    const result = await reviseStoryboardSpec({ spec: original, notes: [NOTE], guide: 'GUIDE', chat });
    expect(result).toMatchObject({ ok: true, attempts: 2, unchanged: false, notApplied: [] });
    expect(sent[1]!.at(-1)!.content).toContain('Nothing changed. Apply each note, or list it in notApplied');
  });

  it('sends the notes, what to keep and the spec as JSON, and accepts a revision that keeps them', async () => {
    const revised = draft();
    revised.scenes[0]!.snapshots[1] = { ...revised.scenes[0]!.snapshots[1], reveal: 'together', say: ['It spots faces, finds assets, analyses them and pulls out data.'] };
    const { chat, sent } = scripted(revised);
    const result = await reviseStoryboardSpec({ spec: original, notes: [NOTE], approved: [{ scene: 1, snapshot: 1 }], guide: 'GUIDE', chat });
    expect(result).toMatchObject({ ok: true, attempts: 1 });
    expect(result.text).toContain('reveal: together');
    const request = sent[0]![1]!.content;
    expect(request).toContain('- 1.2 (line: "It spots faces in photos and videos."): Show the capabilities all at once');
    expect(request).toContain('approved key snapshots: 1.1;');
    expect(request).toContain('scenes without notes: 2.');
    expect(request).toContain('"pattern":"rail-detail"');
  });

  it('sends back a revision that changes an approved key snapshot or a scene without notes', async () => {
    const wrong = draft();
    wrong.scenes[0]!.snapshots[0] = { ...wrong.scenes[0]!.snapshots[0], size: 'large' };
    wrong.scenes[1]!.title = 'Faces';
    const right = draft();
    right.scenes[0]!.snapshots[1] = { ...right.scenes[0]!.snapshots[1], lines: true };
    // Writing out a pattern default (an intro is hero-sized) is not a change.
    right.scenes[0]!.snapshots[0] = { ...right.scenes[0]!.snapshots[0], size: 'hero' };
    const { chat, sent } = scripted(wrong, right);
    const result = await reviseStoryboardSpec({ spec: original, notes: [NOTE], approved: [{ scene: 1, snapshot: 1 }], guide: 'GUIDE', chat });
    expect(result).toMatchObject({ ok: true, attempts: 2 });
    const pushback = sent[1]!.at(-1)!.content;
    expect(pushback).toContain('Scene 2 "Face detection" has no notes; return it exactly as it was');
    expect(pushback).toContain('Key snapshot 1.1 "intro" is approved; return it exactly as it was (it changed: size)');
  });

  it('refuses notes on a key snapshot the spec does not have, without calling the model', async () => {
    const { chat, sent } = scripted(draft());
    const result = await reviseStoryboardSpec({ spec: original, notes: [{ scene: 3, snapshot: 1, note: 'x' }], guide: 'G', chat });
    expect(result).toMatchObject({ ok: false, attempts: 0 });
    expect(result.issues).toEqual(['Key snapshot 3.1 is not in the spec']);
    expect(sent).toHaveLength(0);
  });
});

describe('unchangedKeySnapshots', () => {
  it('finds the key snapshots a revision kept, also when one moved', () => {
    const changed = spec(MEDIA_LIBRARY_SPEC.replace('- size: large\n', '- size: normal\n'));
    const kept = unchangedKeySnapshots(original, changed);
    expect([...kept.keys()]).toEqual(['1.1', '2.1']);
    expect(kept.get('2.1')).toEqual({ scene: 2, snapshot: 1 });
  });
});
