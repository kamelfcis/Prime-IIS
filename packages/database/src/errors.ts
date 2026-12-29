import { DrizzleQueryError } from 'drizzle-orm/errors';

export type ErrorDescription = {
  type: string;
  message: string;
  stack: string;
  cause?: ErrorDescription;
};

/**
 * An error for logs and terminals. Drizzle puts every value of a failed query into the message:
 * password hashes, emails, texts of customers. This keeps the query and the reason only.
 */
export function describeError(error: unknown): ErrorDescription {
  if (!(error instanceof Error)) return { type: typeof error, message: String(error), stack: '' };
  const message =
    error instanceof DrizzleQueryError ? `Failed query: ${error.query}` : error.message;
  return {
    type: error.name,
    message,
    // The stack repeats the message, so only its places are kept
    stack: (error.stack ?? '')
      .split('\n')
      .filter((line) => /^\s+at /.test(line))
      .join('\n'),
    ...(error.cause ? { cause: describeError(error.cause) } : {}),
  };
}

/** One line for a command, with the reason of the database if there is one. */
export function errorLine(error: unknown): string {
  const { message, cause } = describeError(error);
  return cause ? `${message} (${cause.message})` : message;
}
