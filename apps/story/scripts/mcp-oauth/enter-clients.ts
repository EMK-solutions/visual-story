/**
 * Enters the apps that may connect (`MCP_CLIENTS`) in a Supabase project, or corrects their callback address. A second
 * run changes nothing.
 *
 *   pnpm --filter @visual-flow/story mcp-clients --server https://app.animastory.app/api/mcp
 *
 * Environment: SUPABASE_URL and SUPABASE_SECRET_KEY. It never prints the key.
 */
import { createInterface } from 'node:readline/promises';
import { createClient, type OAuthClient, type SupabaseClient } from '@supabase/supabase-js';
import { callbackAddress, MCP_CLIENTS, type McpClientSpec } from '../../src/lib/server/mcp-clients';

const MCP_PATH = '/api/mcp';
const THIS_COMPUTER = ['localhost', '127.0.0.1'];
const CLIENTS_PER_PAGE = 100;

interface Entry {
  spec: McpClientSpec;
  callback: string;
  /** Null: not entered yet. */
  known: OAuthClient | null;
}

const env = (name: string): string => {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set.`);
  return value;
};
const isHere = (address: string): boolean => THIS_COMPUTER.includes(new URL(address).hostname);
const isRight = ({ known, callback }: Entry): boolean => known?.redirect_uris.length === 1 && known.redirect_uris[0] === callback;

/** The address decides the callback of Codex, so it must be exact. */
function serverAddress(): string {
  const at = process.argv.indexOf('--server');
  const address = at === -1 ? undefined : process.argv[at + 1];
  if (address === undefined || !URL.canParse(address)) throw new Error('Name the MCP server: --server https://…/api/mcp');
  const { protocol, pathname, search, hash, href } = new URL(address);
  if (pathname !== MCP_PATH || search !== '' || hash !== '') throw new Error(`The address must end in ${MCP_PATH}.`);
  if (protocol !== 'https:' && !isHere(address)) throw new Error('Only a server on this computer may have an address with http.');
  return href;
}

async function allClients(admin: SupabaseClient): Promise<OAuthClient[]> {
  const found: OAuthClient[] = [];
  for (let page = 1; ; page += 1) {
    const { data, error } = await admin.auth.admin.oauth.listClients({ page, perPage: CLIENTS_PER_PAGE });
    if (error) throw new Error(`The clients were not listed: ${error.code ?? error.message}`);
    // A project without any client answers without the list, although the type promises one.
    const clients = data.clients ?? [];
    found.push(...clients);
    if (clients.length < CLIENTS_PER_PAGE) return found;
  }
}

function entryOf(spec: McpClientSpec, server: string, clients: OAuthClient[]): Entry {
  const [known = null, other] = clients.filter(({ client_name }) => client_name === spec.name);
  if (other) throw new Error(`There are two clients with the name ${spec.name}. Remove one of them first.`);
  if (known && known.client_type !== 'public') throw new Error(`${spec.name} is not a public client. Remove it first.`);
  return { spec, callback: callbackAddress(spec.key, server), known };
}

async function askForYes(project: string): Promise<boolean> {
  const terminal = createInterface({ input: process.stdin, output: process.stdout });
  // An input that ends without an answer is a no.
  const ended = new Promise<string>((resolve) => terminal.once('close', () => resolve('')));
  const answer = await Promise.race([terminal.question(`Change ${project}? Type yes: `), ended]);
  terminal.close();
  return answer.trim() === 'yes';
}

/** Enters or corrects one client, and gives its id. */
async function enter(admin: SupabaseClient, { spec, callback, known }: Entry): Promise<string> {
  const { oauth } = admin.auth.admin;
  const { data, error } = known
    ? await oauth.updateClient(known.client_id, { redirect_uris: [callback] })
    : await oauth.createClient({
        client_name: spec.name,
        redirect_uris: [callback],
        grant_types: ['authorization_code', 'refresh_token'],
        response_types: ['code'],
        scope: 'email',
        token_endpoint_auth_method: 'none',
      });
  if (error) throw new Error(`${spec.name} was not entered: ${error.code ?? error.message}`);
  return data.client_id;
}

async function main(): Promise<void> {
  const server = serverAddress();
  const project = env('SUPABASE_URL');
  const admin = createClient(project, env('SUPABASE_SECRET_KEY'), { auth: { persistSession: false, autoRefreshToken: false } });
  const clients = await allClients(admin);
  const entries = MCP_CLIENTS.map((spec) => entryOf(spec, server, clients));

  console.info(`Project ${project}, MCP server ${server}`);
  for (const entry of entries) {
    const change = isRight(entry) ? 'stays as it is' : entry.known ? 'gets another callback address' : 'is new';
    console.info(`${entry.spec.name}  ${entry.callback}  ${change}`);
  }
  if (!entries.every(isRight) && !isHere(project) && !(await askForYes(project))) {
    console.info('Nothing was changed.');
    return;
  }
  for (const entry of entries) {
    const id = entry.known && isRight(entry) ? entry.known.client_id : await enter(admin, entry);
    console.info(`${entry.spec.idVariable}=${id}`);
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : 'The clients were not entered.');
  process.exitCode = 1;
});
