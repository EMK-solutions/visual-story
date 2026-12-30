import type { ReactNode } from 'react';
import { CommandBox } from './CommandBox';

export interface AppSetup {
  steps: { before: string; /** What *Copy* takes, for a screen reader. */ label: string; text: string }[];
  after: string | null;
}

interface ConnectPageProps {
  /** `setup` is null where the site has no id for the app. */
  apps: { name: string; setup: AppSetup | null }[];
  /** The connected apps. */
  children?: ReactNode;
}

/** How to connect each app, and below it the apps that are connected. */
export function ConnectPage({ apps, children }: ConnectPageProps): React.JSX.Element {
  return (
    <div className="flex justify-center px-4 py-8 sm:py-12">
      <div className="flex w-full min-w-0 max-w-3xl flex-col gap-6">
        <div>
          <h2 className="text-2xl font-semibold text-slate-900">Connect an app</h2>
          <p className="mt-1 text-sm text-slate-700">Make and change your storyboards from Claude Code or Codex.</p>
        </div>
        {apps.map(({ name, setup }) => (
          <section key={name} aria-label={name} className="flex flex-col gap-3 rounded-lg border border-slate-300 bg-white p-4 text-sm text-slate-800 sm:p-5">
            <h3 className="text-base font-semibold text-slate-900">{name}</h3>
            {setup === null ? <p>Not set up on this site yet.</p> : null}
            {setup?.steps.map(({ before, label, text }) => (
              <div key={label} className="flex flex-col gap-2">
                <p>{before}</p>
                <CommandBox label={label} text={text} />
              </div>
            ))}
            {setup?.after ? <p>{setup.after}</p> : null}
          </section>
        ))}
        {children}
      </div>
    </div>
  );
}
