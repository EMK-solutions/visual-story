import { AsyncLocalStorage } from 'node:async_hooks';
import { isWorkspaceMember } from '@emk/accounts/core/account-access';
import { NextResponse } from 'next/server';
import { currentWorkspace } from '@/lib/accounts/current-workspace';
import { loginRequired, NEEDS_ACCOUNT } from '@/lib/auth/access';
import { createServerAuthClient, currentPerson } from '@/lib/auth/server';
import { authSettings } from '@/lib/auth/settings';
import type { StoryOwner } from './database-store';

/** Whose stories a request works on (ADR-023). The workspace always comes from the session, never from the request. */

const NOT_OPENED = { error: 'Your workspace could not be opened. Try again in a moment.' } as const;
const READ_ONLY = { error: 'Guests cannot make anything here.' } as const;

/** True: stories are in the database. False only on a developer's machine without the lock, where they are files. */
export const storiesInDatabase = (): boolean => loginRequired() && authSettings() !== null;

const known = new AsyncLocalStorage<StoryOwner>();

/** Runs work that goes on after the answer as this person: the session of the request may be gone by then. */
export const withStoryOwner = <T>(owner: StoryOwner, work: () => T): T => known.run(owner, work);

/** The person and the workspace of this request. Throws when there is none: a route asks `refusedStudio` first. */
export async function storyOwner(): Promise<StoryOwner> {
  const owner = known.getStore();
  if (owner !== undefined) return owner;
  const [answer, person, client] = await Promise.all([currentWorkspace(), currentPerson(), createServerAuthClient()]);
  if (answer.kind !== 'ready' || person.kind !== 'person' || client === null) throw new Error('No workspace for this request');
  return { client, workspaceId: answer.workspace.workspaceId, userId: person.id };
}

/**
 * For every route of the studio: the answer that refuses the request, or null when it may go on. `change`: the request
 * changes something, which a guest of the workspace may not do; the database refuses it too.
 */
export async function refusedStudio(access: 'read' | 'change'): Promise<NextResponse | null> {
  if (!loginRequired()) return null;
  const answer = await currentWorkspace();
  if (answer.kind === 'signed-out') return NextResponse.json(NEEDS_ACCOUNT, { status: 401 });
  if (answer.kind === 'failed') return NextResponse.json(NOT_OPENED, { status: 503 });
  return access === 'read' || isWorkspaceMember(answer.workspace.access) ? null : NextResponse.json(READ_ONLY, { status: 403 });
}
