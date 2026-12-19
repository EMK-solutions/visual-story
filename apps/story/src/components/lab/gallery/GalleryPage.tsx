'use client';

import { useEffect, useState } from 'react';
import type { GalleryList, MarksFile } from '@/lib/gallery-types';
import { PARKED_NOTE, type SectionId } from '@/lib/sections';
import { PanelGroup } from '../PanelGroup';
import { PanelSection } from '../PanelSection';
import { fetchGallery } from './gallery-api';
import { chosenPattern, sectionMeta, sectionPatterns } from './gallery-view';
import { PatternButton } from './PatternButton';
import { PatternView } from './PatternView';

type Loaded = GalleryList & { problems?: string[] };

/** The pattern gallery: patterns on the left in the player's six sections, then by group (sections and their groups closed at first, see `PanelGroup`), and the chosen one with its versions on the right. */
export function GalleryPage({ patternId }: { patternId: string | null }) {
  const [data, setData] = useState<Loaded | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [chosenId, setChosenId] = useState<string | null>(patternId);
  const [openSections, setOpenSections] = useState<Partial<Record<SectionId, boolean>>>({});

  useEffect(() => {
    fetchGallery()
      .then(setData)
      .catch((caught: unknown) => setError(caught instanceof Error ? caught.message : String(caught)));
  }, []);

  if (error) return <main className="p-8 text-sm text-red-700">{error}</main>;
  if (!data) return <main className="p-8 text-sm text-slate-600">Loading…</main>;

  const chosen = chosenPattern(data.patterns, chosenId);
  const afterDelete = (marks: MarksFile) => {
    setData({ ...data, marks });
    fetchGallery()
      .then(setData)
      .catch((caught: unknown) => setError(caught instanceof Error ? caught.message : String(caught)));
  };
  const choose = (id: string) => {
    setChosenId(id);
    window.history.pushState(null, '', `?pattern=${encodeURIComponent(id)}`);
  };

  return (
    <main className="mx-auto flex max-w-[1800px] gap-6 p-6">
      <nav aria-label="Patterns" className="sticky top-6 flex max-h-[calc(100vh-3rem)] w-72 shrink-0 flex-col gap-4 self-start overflow-y-auto">
        <h1 className="text-xl font-semibold">Pattern gallery</h1>
        {data.problems && data.problems.length > 0 ? (
          <ul data-testid="gallery-problems" className="list-disc pl-5 text-xs text-amber-800">
            {data.problems.map((problem, index) => (
              <li key={index}>{problem}</li>
            ))}
          </ul>
        ) : null}
        {sectionPatterns(data.patterns).map((entry) => {
          const isOpen = openSections[entry.section.id] ?? false;
          return (
            <PanelSection
              key={entry.section.id}
              title={entry.section.title}
              meta={sectionMeta(entry, isOpen, chosen?.id ?? null)}
              open={isOpen}
              onOpenChange={(next) => setOpenSections((current) => ({ ...current, [entry.section.id]: next }))}
            >
              {entry.section.parked ? <p className="px-2 text-xs text-slate-500">{PARKED_NOTE}</p> : null}
              {entry.groups.map((group) => {
                const held = group.patterns.find((pattern) => pattern.id === chosen?.id);
                return (
                  <PanelGroup key={group.group} title={group.group} isOnly={entry.groups.length === 1} current={held ? { id: held.id, label: held.title } : null}>
                    <div className="flex flex-col gap-1">
                      {group.patterns.map((pattern) => (
                        <PatternButton key={pattern.id} pattern={pattern} marks={data.marks} isChosen={chosen?.id === pattern.id} onChoose={choose} />
                      ))}
                    </div>
                  </PanelGroup>
                );
              })}
            </PanelSection>
          );
        })}
      </nav>
      <div className="min-w-0 flex-1">
        {chosen ? (
          <PatternView key={chosen.id} pattern={chosen} marks={data.marks} onMarks={(marks) => setData({ ...data, marks })} onDeleted={afterDelete} />
        ) : (
          <p className="text-sm text-slate-600">No pattern in the gallery yet.</p>
        )}
      </div>
    </main>
  );
}
