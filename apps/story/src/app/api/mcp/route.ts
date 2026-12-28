import { refusedMcpRequest } from '@/lib/server/mcp/request-guard';
import { mcpHandler } from '@/lib/server/mcp/server';

/** The MCP endpoint of the studio (ADR-027). The handler answers 405 to a GET. */
const handle = async (request: Request): Promise<Response> => refusedMcpRequest(request) ?? mcpHandler(request);

export { handle as GET, handle as POST };
