'use client';

import { GOAL_FIELD_LIMIT, type StoryGoal } from '@/lib/guide-presets';

export interface GoalFieldsProps {
  goal: StoryGoal;
  onChange: (goal: StoryGoal) => void;
}

const FIELDS: ReadonlyArray<{ key: keyof StoryGoal; label: string; placeholder: string }> = [
  { key: 'audience', label: 'Audience', placeholder: 'e.g. Leadership team' },
  { key: 'takeaway', label: 'The one takeaway', placeholder: 'e.g. Payments come first' },
  { key: 'purpose', label: 'What it is for', placeholder: 'e.g. Quarterly update' },
];

export function GoalFields({ goal, onChange }: GoalFieldsProps) {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-1 text-sm font-semibold text-slate-900">Goal (optional)</legend>
      {FIELDS.map((field) => (
        <label key={field.key} className="flex flex-col gap-1 text-xs text-slate-700">
          {field.label}
          <input
            type="text"
            value={goal[field.key]}
            maxLength={GOAL_FIELD_LIMIT}
            placeholder={field.placeholder}
            onChange={(event) => onChange({ ...goal, [field.key]: event.target.value })}
            className="rounded-md border border-slate-300 px-2 py-1 text-sm"
          />
        </label>
      ))}
    </fieldset>
  );
}
