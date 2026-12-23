'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { STORYBOARD_NAME_LIMIT, DEFAULT_STORYBOARD_NAME, type StoryboardDoc, type StoryboardSummary } from '@/lib/storyboard-doc';
import { createStoryboard, listStoryboards } from './studio-api';

export interface StoryboardListProps {
  onOpen: (id: string) => void;
  onCreated: (doc: StoryboardDoc) => void;
}

const dateFormat = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short' });
const plural = (count: number, word: string): string => `${count} ${word}${count === 1 ? '' : 's'}`;
const BUTTON = 'rounded-md border border-slate-300 px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-50';

/** The storyboards, newest first, and *New storyboard*. */
export function StoryboardList({ onOpen, onCreated }: StoryboardListProps) {
  const [items, setItems] = useState<StoryboardSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [isCreating, setIsCreating] = useState(false);
  const [isCreateError, setIsCreateError] = useState(false);

  const load = useCallback(() => {
    setItems(null);
    setError(null);
    listStoryboards().then(setItems, (failure: unknown) => {
      setIsCreateError(false);
      setError(failure instanceof Error ? failure.message : 'The storyboards could not be read.');
    });
  }, []);
  useEffect(load, [load]);

  const create = async (event: FormEvent): Promise<void> => {
    event.preventDefault();
    setIsCreating(true);
    setError(null);
    setIsCreateError(false);
    try {
      onCreated(await createStoryboard(name));
    } catch (failure) {
      setIsCreateError(true);
      setError(failure instanceof Error ? failure.message : 'The storyboard could not be created.');
    } finally {
      setIsCreating(false);
    }
  };

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-lg font-semibold text-slate-900">Storyboard studio</h1>
        <p className="text-sm text-slate-500">Set the look, write the scenes, then get a storyboard of key frames.</p>
      </div>
      <form onSubmit={(event) => void create(event)} className="flex items-end gap-2">
        <label className="flex flex-col gap-1 text-xs text-slate-600">
          Name
          <input
            value={name}
            maxLength={STORYBOARD_NAME_LIMIT}
            placeholder={DEFAULT_STORYBOARD_NAME}
            onChange={(event) => setName(event.target.value)}
            className="w-72 rounded-md border border-slate-300 px-2 py-1.5 text-sm text-slate-900"
          />
        </label>
        <button type="submit" disabled={isCreating} className="rounded-md bg-slate-900 px-3 py-1.5 text-sm text-white disabled:opacity-50">
          New storyboard
        </button>
      </form>
      {error !== null && (
        <p className="flex items-center gap-2 text-sm text-amber-700">
          {error}
          <button type="button" className={BUTTON} onClick={isCreateError ? (event) => void create(event) : load}>
            Try again
          </button>
        </p>
      )}
      {items === null && error === null && <p className="text-sm text-slate-500">Loading…</p>}
      {items?.length === 0 && <p className="text-sm text-slate-500">No storyboards yet.</p>}
      {items !== null && items.length > 0 && (
        <ul className="space-y-2">
          {items.map((item) => (
            <li key={item.id}>
              <button type="button" onClick={() => onOpen(item.id)} className="w-full rounded-md border border-slate-200 px-3 py-2 text-left hover:bg-slate-50">
                <span className="block text-sm font-medium text-slate-900">{item.name}</span>
                <span className="block text-xs text-slate-500">
                  {plural(item.scenes, 'scene')} · {plural(item.versions, 'version')} · updated {dateFormat.format(new Date(item.updatedAt))}
                </span>
                {item.editions.length > 1 ? <span className="block text-xs wrap-anywhere text-slate-600">{`Variants: ${item.editions.join(', ')}`}</span> : null}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
