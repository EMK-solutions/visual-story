// Extracted from docs/modules/export-publish/embed-sharing.md

const ALPHABET = '0123456789abcdefghijklmnopqrstuvwxyz';
const LENGTH = 10;
/** Largest multiple of the alphabet size that fits in a byte; bytes above it are rejected to avoid modulo bias. */
const UNBIASED_LIMIT = 256 - (256 % ALPHABET.length);

/**
 * Generate URL-safe, human-readable share IDs.
 * Uses lowercase alphanumeric characters (no ambiguous chars).
 * Length of 10 provides ~36^10 (~3.6 trillion) unique combinations.
 *
 * Example output: "a1b2c3d4e5"
 */
export function generateShareId(): string {
  let id = '';
  while (id.length < LENGTH) {
    const bytes = crypto.getRandomValues(new Uint8Array(LENGTH * 2));
    for (const byte of bytes) {
      if (byte >= UNBIASED_LIMIT) continue;
      id += ALPHABET[byte % ALPHABET.length];
      if (id.length === LENGTH) break;
    }
  }
  return id;
}
