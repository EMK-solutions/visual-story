import { describe, expect, it } from 'vitest';
import { formatOutline, parseOutline } from '../authoring-outline';
import { Q4_PLATFORM_OUTLINE } from '../fixtures/outlines';
import { checkOutlineDraft, generateOutline, outlineDraftJsonSchema } from '../verbs/generate-outline';
import type { ChatMessage } from '../verbs/generate';

function scripted(replies: string[]) {
  const calls: ChatMessage[][] = [];
  const chat = async (messages: ChatMessage[]) => {
    calls.push([...messages]);
    return replies[Math.min(calls.length - 1, replies.length - 1)] ?? '';
  };
  return { chat, calls };
}

const draft = {
  title: 'Q4 platform plan',
  audience: 'leadership',
  lengthSeconds: 90,
  takeaway: 'three pillars and payments first',
  sections: [
    {
      title: 'Three pillars',
      main: { label: 'Platform', icon: 'layers' },
      items: [
        { label: 'Payments', icon: 'wallet' },
        { label: 'Search', icon: 'search' },
        { label: 'Mobile', icon: 'phone' },
      ],
      say: ['Our platform rests on three pillars.', 'Payments.', 'Search.', 'And mobile.'],
    },
    {
      title: 'Payments in depth',
      focus: 'Payments',
      items: [
        { label: 'Checkout', icon: 'shopping-cart' },
        { label: 'Fraud', icon: 'shield', tone: 'warning' },
      ],
      say: ['Payments come first this quarter.', 'It covers checkout and fraud.'],
    },
  ],
};

const good = JSON.stringify(draft);

describe('formatOutline', () => {
  it('writes text that parses back to the same outline', () => {
    const parsed = parseOutline(Q4_PLATFORM_OUTLINE);
    if (!parsed.ok) throw new Error(parsed.issues.join('\n'));
    const again = parseOutline(formatOutline(parsed.outline));
    expect(again).toEqual(parsed);
  });

  it('leaves out header fields that are not set', () => {
    const text = formatOutline({ title: 'T', sections: [{ title: 'S', items: [{ label: 'A' }], say: ['One.'] }] });
    expect(text).toBe('# T\n\n## S\n- items: A\n- say:\n  - One.\n');
  });
});

describe('checkOutlineDraft', () => {
  it('accepts a good draft and renders it as outline text', () => {
    const result = checkOutlineDraft(good);
    expect(result.ok).toBe(true);
    expect(result.text).toContain('- items: Checkout (shopping-cart), Fraud (shield, warning)');
    expect(result.outline?.sections[0]?.main?.icon).toBe('lucide:layers');
  });

  it('reads null as a field left out', () => {
    const nulls = { ...draft, audience: null, sections: [{ ...draft.sections[0], focus: null, hint: null }] };
    const result = checkOutlineDraft(JSON.stringify(nulls));
    expect(result.ok).toBe(true);
    expect(result.outline?.audience).toBeUndefined();
    expect(result.outline?.sections[0]?.focus).toBeUndefined();
  });

  it('accepts a reply wrapped in a Markdown fence', () => {
    expect(checkOutlineDraft(`\`\`\`json\n${good}\n\`\`\``).ok).toBe(true);
  });

  it('rejects text that is not JSON', () => {
    expect(checkOutlineDraft('Here is your outline').issues[0]).toContain('not valid JSON');
  });

  it('rejects labels that hold outline syntax', () => {
    const bad = good.replace('"Search"', '"Search (web)"');
    expect(checkOutlineDraft(bad).issues.join('\n')).toContain('sections.0.items.1.label');
  });

  it('rejects a focus on an item no earlier section has', () => {
    const bad = good.replace('"focus":"Payments"', '"focus":"Billing"');
    expect(checkOutlineDraft(bad).issues.join('\n')).toContain('focus "Billing" is not an item of an earlier section');
  });

  it('rejects an item that repeats an earlier one', () => {
    const bad = good.replace('"label":"Checkout"', '"label":"Search"');
    expect(checkOutlineDraft(bad).issues.join('\n')).toContain('"Search" is already an item');
  });

  it('rejects a main item with nothing to explain it', () => {
    const one = { ...draft, sections: [{ ...draft.sections[0], items: [] }] };
    expect(checkOutlineDraft(JSON.stringify(one)).issues.join('\n')).toContain('a main item needs items');
  });

  it('rejects unknown icons when given the icon set', () => {
    const result = checkOutlineDraft(good, (icon) => icon !== 'lucide:wallet');
    expect(result.issues.join('\n')).toContain('icon "wallet" of "Payments" does not exist');
  });

  it('rejects more beats than a section may hold', () => {
    const long = { ...draft, sections: [{ ...draft.sections[0], say: Array.from({ length: 9 }, () => 'A line.') }] };
    expect(checkOutlineDraft(JSON.stringify(long)).ok).toBe(false);
  });
});

describe('generateOutline', () => {
  it('sends the guide and the brief, and returns on the first good draft', async () => {
    const { chat, calls } = scripted([good]);
    const result = await generateOutline({ brief: '  Our Q4 plan.  ', guide: 'GUIDE', chat });
    expect(result).toMatchObject({ ok: true, attempts: 1, issues: [] });
    expect(calls[0]).toEqual([
      { role: 'system', content: 'GUIDE' },
      { role: 'user', content: 'Brief:\nOur Q4 plan.' },
    ]);
  });

  it('sends the issues back and accepts the fix', async () => {
    const bad = good.replace('"focus":"Payments"', '"focus":"Billing"');
    const { chat, calls } = scripted([bad, good]);
    const result = await generateOutline({ brief: 'Q4', guide: 'GUIDE', chat });
    expect(result).toMatchObject({ ok: true, attempts: 2 });
    expect(calls[1]?.at(-1)?.content).toContain('Billing');
  });

  it('stops after the attempt limit with the last draft and its issues', async () => {
    const bad = good.replace('"focus":"Payments"', '"focus":"Billing"');
    const { chat, calls } = scripted([bad]);
    const result = await generateOutline({ brief: 'Q4', guide: 'GUIDE', chat, maxAttempts: 2 });
    expect(result.ok).toBe(false);
    expect(result.attempts).toBe(2);
    expect(result.text).toContain('- focus: Billing');
    expect(calls).toHaveLength(2);
  });
});

describe('outlineDraftJsonSchema', () => {
  it('describes an object with sections', () => {
    const schema = outlineDraftJsonSchema();
    expect(schema.type).toBe('object');
    expect(JSON.stringify(schema)).toContain('sections');
    // Constrained decoding skips optional fields, so the model must write each one (null allowed).
    expect(schema.required).toEqual(expect.arrayContaining(['audience', 'lengthSeconds', 'takeaway']));
  });
});
