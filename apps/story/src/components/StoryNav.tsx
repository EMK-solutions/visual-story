'use client';

import { useState } from 'react';
import { PanelSection } from './lab/PanelSection';
import { DEMO_STORIES, type FixtureId } from './demo-stories';
import { holdsVersion, STORY_SECTIONS, type SectionId, type StoryRow, type StorySection, type StoryVersion } from './story-sections';
import { UseCaseRow } from './UseCaseRow';
import { USE_CASES } from './use-case-versions';

interface StoryNavProps {
  current: { id: FixtureId; version: StoryVersion };
  v2Ids: ReadonlySet<string>;
  best: Partial<Record<string, StoryVersion>>;
  onSelect: (id: FixtureId, version?: StoryVersion) => void;
}

const PARKED_NOTE = 'Parked: kept to compare, gets no new work.';

/** What a closed section says beside its title: the current story when it holds its version, else whether it is parked. */
function sectionMeta(section: StorySection, open: boolean, current: StoryNavProps['current']): string | undefined {
  if (!open && holdsVersion(section, current.id, current.version)) {
    return `${DEMO_STORIES[current.id].label}${USE_CASES.includes(current.id) ? ` ${current.version}` : ''}`;
  }
  return section.parked ? 'parked' : undefined;
}

/** One row: a use case with its version switches, or the plain button of any other story. */
function renderRow(row: StoryRow, { current, v2Ids, best, onSelect }: StoryNavProps) {
  const key = `${row.id}@${row.versions.join('+')}`;
  if (USE_CASES.includes(row.id)) {
    return <UseCaseRow key={key} id={row.id} versions={row.versions} hasV2={v2Ids.has(row.id)} best={best[row.id]} current={current} onSelect={onSelect} />;
  }
  const isCurrent = current.id === row.id;
  return (
    <button
      key={key}
      type="button"
      aria-current={isCurrent ? 'true' : undefined}
      onClick={() => onSelect(row.id)}
      className={`block w-full rounded-md px-2 py-1 text-left text-sm ${isCurrent ? 'bg-slate-900 text-white' : 'text-slate-800 hover:bg-white'}`}
    >
      {DEMO_STORIES[row.id].label}
    </button>
  );
}

/** The player's list of stories: two links, then the six sections of `story-sections.ts`, all closed at first. */
export function StoryNav(props: StoryNavProps) {
  const [openSections, setOpenSections] = useState<Partial<Record<SectionId, boolean>>>({});
  return (
    <nav aria-label="Demos" data-testid="demo-nav" className="sticky top-4 flex max-h-[calc(100vh-4.75rem)] w-56 shrink-0 flex-col gap-2 self-start overflow-y-auto overscroll-contain">
      <a href="/lab" className="rounded-md bg-white px-2 py-1.5 text-sm font-medium text-slate-900 hover:bg-slate-100">
        Script lab →
      </a>
      <a href="/lab/gallery" className="rounded-md bg-white px-2 py-1.5 text-sm font-medium text-slate-900 hover:bg-slate-100">
        Pattern gallery →
      </a>
      {STORY_SECTIONS.map((section) => {
        const open = openSections[section.id] ?? false;
        return (
          <PanelSection
            key={section.id}
            title={section.title}
            meta={sectionMeta(section, open, props.current)}
            open={open}
            onOpenChange={(next) => setOpenSections((sections) => ({ ...sections, [section.id]: next }))}
          >
            {section.parked ? <p className="px-2 text-xs text-slate-500">{PARKED_NOTE}</p> : null}
            {section.groups.map((group) => (
              <div key={group.title ?? section.id}>
                {group.title ? <h3 className="px-2 pt-1 text-xs text-slate-500">{group.title}</h3> : null}
                {group.rows.map((row) => renderRow(row, props))}
              </div>
            ))}
          </PanelSection>
        );
      })}
    </nav>
  );
}
