import { answerMcpRequest } from '@/lib/server/mcp/request-guard';
import { mcpHandler } from '@/lib/server/mcp/server';

/** A run of our server's model goes on after the answer. */
export const maxDuration = 300;

/** The MCP endpoint of the studio (ADR-027). The handler answers 405 to a GET. */
const handle = (request: Request): Promise<Response> => answerMcpRequest(request, mcpHandler);

export { handle as GET, handle as POST };
