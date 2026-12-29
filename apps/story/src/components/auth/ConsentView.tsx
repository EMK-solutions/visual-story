'use client';

import { AuthCard } from '@emk/auth/ui/auth-card';
import { Button } from '@emk/ui-kit/ui/button';
import { unstable_rethrow } from 'next/navigation';
import { useState, useTransition } from 'react';
import type { ConsentProblem } from '@/lib/server/oauth-consent';
import { ConsentFailed } from './ConsentFailed';

/** Goes back to the app. It returns only when that did not work. */
type Decide = (id: string) => Promise<ConsentProblem>;

interface ConsentViewProps {
  /** The id of the request to connect. */
  id: string;
  clientName: string;
  /** The email, else the id, of the person who is logged in. */
  account: string;
  /** The log-in page, with the way back to this one. */
  logInPage: string;
  allow: Decide;
  deny: Decide;
}

const MAY = [
  'See the storyboards of your workspace',
  'Create and change storyboards, scenes and notes',
  'Start runs that use your credits, and see how many are left',
];
const MAY_NOT = ['Delete storyboards', 'See your presentations or your sound files'];

function Points({ title, points }: { title: string; points: string[] }): React.JSX.Element {
  return (
    <div>
      <h2 className="font-medium">{title}</h2>
      <ul className="mt-1 list-disc pl-5">
        {points.map((point) => (
          <li key={point}>{point}</li>
        ))}
      </ul>
    </div>
  );
}

/** The question whether an app may work for the person. */
export function ConsentView({ id, clientName, account, logInPage, allow, deny }: ConsentViewProps): React.JSX.Element {
  const [problem, setProblem] = useState<ConsentProblem | null>(null);
  const [isPending, startTransition] = useTransition();
  if (problem !== null) return <ConsentFailed kind={problem.kind} />;

  const decide = (decision: Decide): void =>
    startTransition(async () => {
      try {
        setProblem(await decision(id));
      } catch (error) {
        // The way back to the app comes as an error of Next.js.
        unstable_rethrow(error);
        setProblem({ kind: 'failed' });
      }
    });

  return (
    <AuthCard title={`Connect ${clientName} to Animastory?`} description={`You are logged in as ${account}.`}>
      <div className="flex flex-col gap-4 text-sm">
        <Points title="It may" points={MAY} />
        <Points title="It may not" points={MAY_NOT} />
        <p>
          Allow this only if you started it yourself, a moment ago, in {clientName}. You can disconnect it at any time under Connect.
        </p>
      </div>
      <div className="flex flex-col gap-2">
        <Button type="button" className="w-full" disabled={isPending} onClick={() => decide(allow)}>
          Allow
        </Button>
        <Button type="button" variant="outline" className="w-full" disabled={isPending} onClick={() => decide(deny)}>
          Don&apos;t allow
        </Button>
      </div>
      {/* The auth server ties a request to the first account that opens it, so the other one needs a new request. */}
      <p className="text-center text-sm">
        <a href={logInPage} className="underline underline-offset-4">
          Use another account
        </a>
        , then start again from {clientName}.
      </p>
    </AuthCard>
  );
}
