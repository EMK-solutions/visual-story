'use client';

import type { StoryGoal } from '@/lib/guide-presets';
import { BriefSection } from './BriefSection';
import { GOAL_FIELDS, GoalFields } from './GoalFields';
import type { SectionToggle } from './use-section-toggle';

export interface GoalSectionProps extends SectionToggle {
  goal: StoryGoal;
  onChange: (goal: StoryGoal) => void;
}

/** The goal: the fields that are filled in; none: one line with *Add a goal*. */
export function GoalSection({ goal, onChange, ...toggle }: GoalSectionProps) {
  const given = GOAL_FIELDS.filter((field) => goal[field.key].trim() !== '');
  const isBlank = given.length === 0;
  const summary = isBlank ? null : (
    <dl className="flex flex-wrap gap-x-10 gap-y-2.5">
      {given.map((field) => (
        <div key={field.key} className="min-w-0">
          <dt className="text-[13px] text-slate-600">{field.label}</dt>
          <dd className="text-[17px] font-medium wrap-anywhere text-slate-900">{goal[field.key]}</dd>
        </div>
      ))}
    </dl>
  );
  return (
    <BriefSection title="Goal" scope="all" level={2} hint={isBlank ? 'optional' : undefined} changeLabel={isBlank ? 'Add a goal' : undefined} summary={summary} {...toggle}>
      <GoalFields goal={goal} onChange={onChange} />
    </BriefSection>
  );
}
