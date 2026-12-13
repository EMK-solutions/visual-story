/**
 * For `setupFiles` of Vitest. There the address of an outlines file is a `file:` URL, which
 * Node's `fetch` refuses; in the apps it is an address of the server.
 */
import { readFile } from 'node:fs/promises';

const fetchFromServer = globalThis.fetch;

globalThis.fetch = async (input, init) =>
  input instanceof URL && input.protocol === 'file:' ? new Response(await readFile(input)) : fetchFromServer(input, init);
