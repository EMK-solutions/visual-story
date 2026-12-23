/** A variant that was not named, not found, or cannot be made or changed; the message is for the author. */
export class EditionError extends Error {
  constructor(
    message: string,
    readonly status: 400 | 404 | 409,
  ) {
    super(message);
  }
}
