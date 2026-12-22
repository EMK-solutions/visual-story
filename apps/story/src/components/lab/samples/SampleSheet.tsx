'use client';

import { THEME_PRESETS } from '@visual-flow/story-core';
import { StyleSample } from '@/components/create/StyleSample';
import type { SheetParams } from './sheet-params';

/** The sheet of samples: one row per sample picture, one column per theme. */
export function SampleSheet({ groups, themes, font, size }: SheetParams) {
  return (
    <main className="w-max space-y-10 bg-white p-8 text-sm text-slate-800">
      <h1 className="text-lg font-semibold">Sample pictures</h1>
      {groups.map((group) => (
        <section key={group.id} className="space-y-6">
          <h2 className="text-base font-semibold">{group.title}</h2>
          {group.samples.map((sample) => (
            <div key={sample.id} className="space-y-2">
              <h3>
                {sample.title} <span className="text-slate-500">{sample.id}</span>
              </h3>
              <div className="flex gap-4">
                {themes.map((theme) => (
                  <div key={theme} data-sample={sample.id} data-theme={theme} style={{ width: size }}>
                    <StyleSample sample={sample} theme={theme} font={font} label={`${sample.title}, ${THEME_PRESETS[theme].title}`} />
                  </div>
                ))}
              </div>
            </div>
          ))}
        </section>
      ))}
    </main>
  );
}
