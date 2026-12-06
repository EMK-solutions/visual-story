'use client';

import type { useStoryPlayback } from './use-story-playback';

type Playback = ReturnType<typeof useStoryPlayback>;

/** Sub-frames of the current still, and the static menu when this still is one. */
export function StoryBottomStrip({ playback }: { playback: Playback }) {
  const { currentSnapshot, subframes, staticMenu, menuLive, choiceId, selectSnapshot, selectChoice } = playback;
  const choices = staticMenu?.choices ?? [];

  return (
    <div className="flex h-44 shrink-0 border-t bg-muted/10 lg:h-48">
      <div className="flex w-48 shrink-0 flex-col justify-center border-r bg-muted/20 px-3 lg:w-56">
        <p className="text-[0.625rem] font-semibold uppercase tracking-wider text-muted-foreground">This still</p>
        <p className="mt-1 truncate text-xs text-foreground">{currentSnapshot?.title ?? 'Story'}</p>
      </div>
      <div className="flex min-w-0 flex-1 items-stretch gap-6 overflow-x-auto px-3 py-3">
        <section className="flex min-w-0 flex-col gap-2">
          <h2 className="text-[0.625rem] font-semibold uppercase tracking-wider text-muted-foreground">Sub-frames</h2>
          <div className="flex gap-2">
            {subframes.length === 0 ? (
              <p className="text-xs text-muted-foreground">None on this still.</p>
            ) : (
              subframes.map((snapshot) => (
                <button
                  key={snapshot.id}
                  type="button"
                  data-testid="story-subframe"
                  onClick={() => selectSnapshot(snapshot.id)}
                  className="w-36 shrink-0 rounded-lg border-2 border-border/60 bg-background px-2 py-3 text-left text-xs hover:border-primary/40"
                >
                  <span className="line-clamp-2">{snapshot.title}</span>
                </button>
              ))
            )}
          </div>
        </section>
        {choices.length > 0 ? (
          <section className="flex min-w-0 flex-col gap-2">
            <h2 className="text-[0.625rem] font-semibold uppercase tracking-wider text-muted-foreground">Static</h2>
            <div className="flex gap-2">
              {choices.map((choice) => {
                const active = choice.id === choiceId;
                return (
                  <button
                    key={choice.id}
                    type="button"
                    data-testid="story-static-choice"
                    data-active={active}
                    disabled={!menuLive}
                    onClick={() => selectChoice(choice.id)}
                    className={`w-36 shrink-0 rounded-lg border-2 px-2 py-3 text-left text-xs ${
                      active ? 'border-emerald-500 bg-emerald-50 text-emerald-800' : 'border-emerald-400/50 bg-background'
                    } disabled:cursor-not-allowed disabled:opacity-50`}
                  >
                    <span className="line-clamp-2">{choice.label}</span>
                  </button>
                );
              })}
            </div>
          </section>
        ) : null}
      </div>
    </div>
  );
}
