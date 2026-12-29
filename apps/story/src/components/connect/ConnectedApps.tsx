'use client';

import { useRef, useState, useTransition } from 'react';
import type { ConnectedApp, ConnectedAppsAnswer } from '@/lib/server/connected-apps';
import { PAGE_BUTTON } from '../create/page-field';
import { useLostFocus } from '../create/use-lost-focus';

interface ConnectedAppsProps {
  answer: ConnectedAppsAnswer;
  /** Whether the app is out. The page then comes without it. */
  disconnect: (clientId: string) => Promise<boolean>;
}

/** Both the server and the browser write the same day. */
const DAY = new Intl.DateTimeFormat('en-GB', { dateStyle: 'long', timeZone: 'UTC' });

/** The apps that the person let in, each with *Disconnect*. */
export function ConnectedApps({ answer, disconnect }: ConnectedAppsProps): React.JSX.Element {
  const [message, setMessage] = useState('');
  const [isPending, startTransition] = useTransition();
  const box = useRef<HTMLElement>(null);
  const onFocus = useLostFocus(box);

  const takeOut = ({ clientId, name }: ConnectedApp): void => {
    setMessage('');
    startTransition(async () => {
      // An action that does not arrive fails too.
      const isOut = await disconnect(clientId).catch(() => false);
      setMessage(isOut ? `${name} is disconnected.` : `${name} could not be disconnected. Try again.`);
    });
  };

  return (
    <section
      ref={box}
      tabIndex={-1}
      onFocus={onFocus}
      aria-label="Connected apps"
      className="flex flex-col gap-3 rounded-lg border border-slate-300 bg-white p-4 text-sm text-slate-800 outline-none focus-visible:ring-2 focus-visible:ring-slate-500 sm:p-5"
    >
      <h3 className="text-base font-semibold text-slate-900">Connected apps</h3>
      {answer.kind === 'failed' ? <p>Your connected apps could not be loaded. Try again in a moment.</p> : null}
      {answer.kind === 'ready' && answer.apps.length === 0 ? <p>No app is connected yet.</p> : null}
      {answer.kind === 'ready' && answer.apps.length > 0 ? (
        <ul className="divide-y divide-slate-200">
          {answer.apps.map((app) => (
            <li key={app.clientId} className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
              <div className="min-w-0">
                <p className="font-medium wrap-anywhere text-slate-900">{app.name}</p>
                <p className="text-slate-600">Connected on {DAY.format(new Date(app.connectedAt))}</p>
              </div>
              <button type="button" aria-label={`Disconnect ${app.name}`} disabled={isPending} onClick={() => takeOut(app)} className={`${PAGE_BUTTON} shrink-0`}>
                Disconnect
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      {/* Always there, so a screen reader says what comes into it. */}
      <p role="status" className="empty:sr-only">
        {message}
      </p>
    </section>
  );
}
