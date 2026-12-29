/**
 * Test set-up. A Supabase client wants a `WebSocket` when it is made, and Node has one of its own only from version 22.
 * The story app never opens one, so on an older Node a stand-in is enough. It throws when something does open it.
 */
class NoWebSocket {
  constructor() {
    throw new Error('A test tried to open a WebSocket.');
  }
}

if (globalThis.WebSocket === undefined) {
  Object.defineProperty(globalThis, 'WebSocket', { value: NoWebSocket, configurable: true, writable: true });
}
