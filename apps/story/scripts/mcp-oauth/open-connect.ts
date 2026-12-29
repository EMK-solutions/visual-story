/** `trial.ts --open`: Claude Code without Claude Code. A person opens the address and decides, and this waits for the answer. */
import { createServer } from 'node:http';
import { callbackAddress } from '../../src/lib/server/mcp-clients';
import { authorizationRequest, exchangeCode, type AuthServer } from './oauth-client';

/** As long as the auth server keeps a request. */
const WAIT_MS = 600_000;

/** The query with which the browser comes back. */
function answerAt(redirectUri: string): Promise<URLSearchParams> {
  const { port, pathname } = new URL(redirectUri);
  return new Promise((resolve, reject) => {
    const server = createServer((request, response) => {
      const address = new URL(request.url ?? '/', redirectUri);
      const isAnswer = address.pathname === pathname;
      response.writeHead(isAnswer ? 200 : 404, { 'content-type': 'text/plain', connection: 'close' });
      response.end(isAnswer ? 'The app has its answer. You can close this page.' : 'Nothing here.');
      if (isAnswer) end(() => resolve(address.searchParams));
    });
    const tooLong = setTimeout(() => end(() => reject(new Error('No answer came in 10 minutes.'))), WAIT_MS);
    const end = (settle: () => void): void => {
      clearTimeout(tooLong);
      server.close();
      settle();
    };
    server.on('error', (error) => end(() => reject(error)));
    server.listen(Number(port));
  });
}

/** Prints the address, and then whether a code came and whether it gives a token, never the values. */
export async function openConnect(server: AuthServer, serverUrl: string, clientId: string): Promise<void> {
  const redirectUri = callbackAddress('claude-code', serverUrl);
  const resource = server.resource ?? undefined;
  const { address, verifier, state } = authorizationRequest({ server, clientId, redirectUri, scope: 'email', resource });
  const waiting = answerAt(redirectUri);
  console.info(`Open this in a browser:\n${address.href}\nWaiting at ${redirectUri}`);
  const answer = await waiting;
  console.info(`state: ${answer.get('state') === state ? 'right' : 'WRONG'}`);
  const code = answer.get('code');
  if (code === null) {
    console.info(`no code came: ${answer.get('error') ?? 'no reason'}`);
    return;
  }
  await exchangeCode({ server, clientId, redirectUri, code, verifier, resource });
  console.info('a code came, and it gives a token');
}
