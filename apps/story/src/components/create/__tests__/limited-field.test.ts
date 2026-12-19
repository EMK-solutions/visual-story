// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createElement, useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LimitedField } from '../LimitedField';

const onChange = vi.fn();
function Harness({ kind }: { kind: 'input' | 'textarea' }) {
  const [value, setValue] = useState('');
  return createElement(LimitedField, {
    kind,
    label: 'Speech',
    value,
    limit: 20,
    onChange: (next: string) => {
      onChange(next);
      setValue(next);
    },
  });
}
const field = () => screen.getByRole<HTMLInputElement>('textbox');

afterEach(() => {
  cleanup();
  onChange.mockClear();
});

describe.each(['input', 'textarea'] as const)('LimitedField (%s)', (kind) => {
  it('cuts a long paste, says so, and clears the note when typing', async () => {
    const user = userEvent.setup();
    render(createElement(Harness, { kind }));
    await user.click(field());
    await user.paste('a'.repeat(25));
    expect(field().value).toBe('a'.repeat(20));
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith('a'.repeat(20));
    const note = 'The paste was cut at the limit of 20 characters: 5 characters were left out.';
    expect(screen.getByRole('status').textContent).toBe(note);
    await user.keyboard('{Backspace}');
    expect(screen.queryByText(note)).toBeNull();
    expect(screen.getByRole('status').textContent).toBe('');
  });

  it('lets a paste that fits through without a note', async () => {
    const user = userEvent.setup();
    render(createElement(Harness, { kind }));
    await user.click(field());
    await user.paste('short');
    expect(field().value).toBe('short');
    expect(screen.getByRole('status').textContent).toBe('');
  });

  it('shows the counter from 18 of 20 and keeps maxLength', async () => {
    const user = userEvent.setup();
    render(createElement(Harness, { kind }));
    await user.type(field(), 'a'.repeat(17));
    expect(screen.queryByText(/ \/ 20$/)).toBeNull();
    await user.type(field(), 'a');
    expect(screen.getByText('18 / 20')).toBeTruthy();
    expect(field().maxLength).toBe(20);
  });

  it('keeps the name of the field free of the counter and the note, and describes it by the counter', async () => {
    const user = userEvent.setup();
    render(createElement(Harness, { kind }));
    await user.click(field());
    await user.paste('a'.repeat(25));
    expect(screen.getByRole('textbox', { name: 'Speech' })).toBe(field());
    expect(field().getAttribute('aria-describedby')).toBe(screen.getByText('20 / 20').id);
  });
});

describe('LimitedField, line breaks in a cut paste', () => {
  it('keeps LF only in a textarea, fills the limit and counts without CRs', async () => {
    const user = userEvent.setup();
    render(createElement(Harness, { kind: 'textarea' }));
    await user.click(field());
    await user.paste('a\r\nb'.repeat(10));
    expect(field().value).toBe('a\nb'.repeat(10).slice(0, 20));
    expect(field().value).not.toContain('\r');
    expect(onChange).toHaveBeenCalledWith(field().value);
    expect(onChange.mock.calls[0]?.[0]).not.toContain('\r');
    expect(screen.getByRole('status').textContent).toBe('The paste was cut at the limit of 20 characters: 10 characters were left out.');
  });

  it('turns line breaks into spaces in an input', async () => {
    const user = userEvent.setup();
    render(createElement(Harness, { kind: 'input' }));
    await user.click(field());
    await user.paste('word\nword\r\nword\rword\nword\n');
    expect(onChange.mock.calls[0]?.[0]).toBe('word word word word ');
    expect(field().value).toBe('word word word word ');
    expect(field().value).not.toMatch(/[\r\n]/);
  });
});
