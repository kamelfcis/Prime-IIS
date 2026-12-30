import type { Email } from './compose';

export type EmailSettings = {
  apiKey: string;
  /** For example: PRIME IIS <sales@primeiis.com> */
  from: string;
  /** Outside production, only these addresses get anything. Null means everyone. */
  allowed: readonly string[] | null;
};
export type Outgoing = Email & { id: string; to: string; replyTo: string | null };
/** Hands one email over. Throws a SendError with the reason. */
export type SendEmail = (email: Outgoing) => Promise<{ providerId: string }>;

export class SendError extends Error {
  constructor(
    /** Stored in the log. A code, because answers from outside could hold anything. */
    readonly code: string,
    /** Whether a later try can work. */
    readonly isTemporary: boolean,
  ) {
    super(code);
  }
}

export const createResend =
  ({ apiKey, from }: EmailSettings, request: typeof fetch = fetch): SendEmail =>
  async ({ id, to, replyTo, subject, html, text, attachments }) => {
    let response: Response;
    try {
      response = await request('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
          // The same id within a day is sent only once, even if our answer got lost
          'Idempotency-Key': id,
        },
        body: JSON.stringify({
          from,
          to: [to],
          subject,
          html,
          text,
          ...(replyTo ? { reply_to: replyTo } : {}),
          ...(attachments.length
            ? {
                attachments: attachments.map(({ filename, content }) => ({
                  filename,
                  content: content.toString('base64'),
                })),
              }
            : {}),
        }),
        signal: AbortSignal.timeout(30_000),
      });
    } catch {
      throw new SendError('unreachable', true);
    }
    const answer = (await response.json().catch(() => null)) as {
      id?: unknown;
      name?: unknown;
    } | null;
    // This id was already accepted. Only details have changed since, so nothing is sent again
    if (answer?.name === 'invalid_idempotent_request') return { providerId: '' };
    if (!response.ok) {
      const isTemporary = [409, 429].includes(response.status) || response.status >= 500;
      throw new SendError(`provider_${response.status}`, isTemporary);
    }
    return { providerId: typeof answer?.id === 'string' ? answer.id : '' };
  };
