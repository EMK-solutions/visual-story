import { hostHeaderValidationResponse, localhostAllowedHostnames, localhostAllowedOrigins, originValidationResponse } from '@modelcontextprotocol/server';
import { loginRequired } from '@/lib/auth/access';
import { bearerToken, checkClientToken, withAppPerson } from '@/lib/auth/client-token';
import { loginChallenge, publicOrigin } from './resource-metadata';

const NOT_CHECKED = { error: 'Your account could not be checked. Try again in a moment.' } as const;

/** On a dev server without a log-in: a web page open in the person's browser must not reach the server of their machine (DNS rebinding). */
const refusedMcpRequest = (request: Request): Response | undefined =>
  hostHeaderValidationResponse(request, localhostAllowedHostnames()) ?? originValidationResponse(request, localhostAllowedOrigins());

/** Answers a request to the MCP endpoint: checks who asks, then runs `work` as this person. `proxy.ts` checks nothing here. */
export async function answerMcpRequest(request: Request, work: (request: Request) => Promise<Response>): Promise<Response> {
  if (!loginRequired()) return refusedMcpRequest(request) ?? work(request);
  const foreignPage = originValidationResponse(request, [new URL(publicOrigin(request)).hostname]);
  if (foreignPage) return foreignPage;
  const answer = await checkClientToken(request);
  if (answer.kind === 'person') return withAppPerson(answer.person, () => work(request));
  // No 401 for an outage: the app would log the person out.
  if (answer.kind === 'failed') return Response.json(NOT_CHECKED, { status: 503 });
  return loginChallenge(request, bearerToken(request) !== null);
}
