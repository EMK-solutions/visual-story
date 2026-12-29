/** What a person types to connect an app to this site. Pure: the page `/connect` shows it, and the tests compare it. */

/** The name of the server in the app. */
const NAME = 'animastory';

/** The app as the site knows it. Null where nobody logs in: the app needs none there. */
export type ConnectClient = { id: string; port: number } | null;

/** One line for the terminal. */
export function claudeCodeCommand(url: string, client: ConnectClient): string {
  const login = client === null ? '' : ` --client-id ${client.id} --callback-port ${client.port}`;
  return `claude mcp add --transport http${login} ${NAME} ${url}`;
}

/** A part of `~/.codex/config.toml`. `codex mcp add` has no option for the port, and may start the log-in before it is set. */
export function codexSettings(url: string, client: ConnectClient): string {
  const server = [`[mcp_servers.${NAME}]`, `url = "${url}"`];
  if (client === null) return server.join('\n');
  return [...server, '', `[mcp_servers.${NAME}.oauth]`, `client_id = "${client.id}"`, `callback_port = ${client.port}`].join('\n');
}

export const CODEX_LOGIN = `codex mcp login ${NAME}`;
