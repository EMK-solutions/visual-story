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
    expect(screen.getByRole('status').textContent).toBe('The paste was cut at the limit of 20 characters: 5 characters were left out.');
    await user.keyboard('{Backspace}');
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('lets a paste that fits through without a note', async () => {
    const user = userEvent.setup();
    render(createElement(Harness, { kind }));
    await user.click(field());
    await user.paste('short');
    expect(field().value).toBe('short');
    expect(screen.queryByRole('status')).toBeNull();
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
});
