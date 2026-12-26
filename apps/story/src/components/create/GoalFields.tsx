'use client';

import { GOAL_FIELD_LIMIT, type StoryGoal } from '@/lib/guide-presets';

export interface GoalFieldsProps {
  goal: StoryGoal;
  onChange: (goal: StoryGoal) => void;
}

/** The goal's fields as the page shows them. The request to a model has its own order (`goalLines`). */
export const GOAL_FIELDS: ReadonlyArray<{ key: keyof StoryGoal; label: string; placeholder: string }> = [
  { key: 'audience', label: 'Audience', placeholder: 'e.g. Leadership team' },
  { key: 'purpose', label: 'What it is for', placeholder: 'e.g. Quarterly update' },
  { key: 'takeaway', label: 'The one takeaway', placeholder: 'e.g. Payments come first' },
];

export function GoalFields({ goal, onChange }: GoalFieldsProps) {
  return (
    <fieldset className="flex flex-col gap-2.5">
      <legend className="sr-only">Goal</legend>
      {GOAL_FIELDS.map((field) => (
        <label key={field.key} className="flex flex-col gap-1 text-[13px] text-slate-700">
          {field.label}
          <input
            type="text"
            value={goal[field.key]}
            maxLength={GOAL_FIELD_LIMIT}
            placeholder={field.placeholder}
            onChange={(event) => onChange({ ...goal, [field.key]: event.target.value })}
            className="rounded-md border border-slate-400 bg-white px-2.5 py-1.5 text-sm text-slate-900"
          />
        </label>
      ))}
    </fieldset>
  );
}
