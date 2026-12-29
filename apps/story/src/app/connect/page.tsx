import { withNext } from '@emk/auth/core/auth-urls';
import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { WorkspaceFailed } from '@/components/auth/WorkspaceFailed';
import { ConnectPage, type AppSetup } from '@/components/connect/ConnectPage';
import { ConnectedApps } from '@/components/connect/ConnectedApps';
import { loginRequired } from '@/lib/auth/access';
import { currentPerson } from '@/lib/auth/server';
import { LOGIN_PATH } from '@/lib/auth/site-config';
import { claudeCodeCommand, CODEX_LOGIN, codexSettings, type ConnectClient } from '@/lib/connect-commands';
import { connectedApps } from '@/lib/server/connected-apps';
import { clientIdOf, MCP_CLIENTS, type McpClientKey } from '@/lib/server/mcp-clients';
import { mcpAddress } from '@/lib/server/mcp/resource-metadata';
import { disconnect } from './actions';

export const metadata: Metadata = { title: 'Connect', robots: { index: false } };

/** What a person types for each app. */
const SETUPS: Record<McpClientKey, (url: string, client: ConnectClient) => AppSetup> = {
  'claude-code': (url, client) => ({
    steps: [{ before: 'Run this in your terminal:', label: 'command for Claude Code', text: claudeCodeCommand(url, client) }],
    after: client === null ? null : 'Then type /mcp in Claude Code, choose animastory and log in.',
  }),
  codex: (url, client) => ({
    steps: [
      { before: 'Add this to ~/.codex/config.toml:', label: 'settings for Codex', text: codexSettings(url, client) },
      ...(client === null ? [] : [{ before: 'Then run this in your terminal and log in:', label: 'command for Codex', text: CODEX_LOGIN }]),
    ],
    after: null,
  }),
};

/** What to type to connect Claude Code or Codex, and which apps the person let in. */
export default async function ConnectRoute(): Promise<React.JSX.Element> {
  const url = mcpAddress(await headers());
  if (!loginRequired()) return <ConnectPage apps={MCP_CLIENTS.map(({ key, name }) => ({ name, setup: SETUPS[key](url, null) }))} />;

  const person = await currentPerson();
  if (person.kind === 'signed-out') redirect(withNext(LOGIN_PATH, '/connect'));
  if (person.kind === 'failed') return <WorkspaceFailed />;
  const apps = MCP_CLIENTS.map((spec) => {
    const id = clientIdOf(spec);
    return { name: spec.name, setup: id === null ? null : SETUPS[spec.key](url, { id, port: spec.port }) };
  });
  return (
    <ConnectPage apps={apps}>
      <ConnectedApps answer={await connectedApps()} disconnect={disconnect} />
    </ConnectPage>
  );
}
