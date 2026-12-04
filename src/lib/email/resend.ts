import { waivernHosted } from '@/lib/hosting';
import { log } from '@/lib/log';
import { isUndeliverable } from '@/lib/trial-rules';
import { openEmailRecord, settleEmailRecord } from '@/services/email-log';

import type { EmailRecord } from './log';

/**
 * Transactional email, through Resend.
 *
 * Two kinds of mail go through here, each behind its own switch:
 *
 * - Alerts to Waivern's own operators (`emailConfig`), only on Waivern's
 *   hosted service: from anybody else's copy they would come from Waivern's
 *   account and go to Waivern's people.
 * - Alert and action emails to an organisation's own people
 *   (`lib/email/member.ts`), only where the deployment and the person have
 *   both switched them on and, where Waivern runs the service, Waivern has
 *   authorised the legal entity they are about.
 *
 * Both need `RESEND_API_KEY` and `EMAIL_FROM`; without them sending is a quiet
 * no-op, as it is in development and tests.
 *
 * Every send says where it is recorded for the organisation's owners
 * (`lib/email/log.ts`), or why it is not. The record is written before the
 * email leaves: one that cannot be recorded is not sent.
 *
 * Sending never throws. An email is a nudge about something already saved, so
 * a Resend outage must not turn a successful request into an error page.
 * Failures are logged by shape (status, error name), never by content.
 */

const ENDPOINT = 'https://api.resend.com/emails';
const TIMEOUT_MS = 10_000;

export type Email = {
  to: string[];
  subject: string;
  /** Plain text only: these are notices, not marketing. */
  text: string;
  /**
   * Resend's tag, for finding a kind of message in its dashboard. Letters,
   * digits, underscores and dashes only, which Resend requires.
   */
  tag: string;
};

export type EmailConfig = { apiKey: string; from: string };

/** The Resend key and sender, whatever the mail is for, or null without them. */
export function transportConfig(
  env: Record<string, string | undefined> = process.env
): EmailConfig | null {
  const apiKey = env.RESEND_API_KEY?.trim();
  const from = env.EMAIL_FROM?.trim();
  if (!apiKey || !from) return null;
  return { apiKey, from };
}

/** What alerts to Waivern's operators need, or null where they should not be sent. */
export function emailConfig(
  env: Record<string, string | undefined> = process.env
): EmailConfig | null {
  if (!waivernHosted(env)) return null;
  return transportConfig(env);
}

/**
 * Which settings sending still needs, by name — never their values — so an
 * operator can see why nothing is being sent.
 */
export function missingEmailSettings(
  env: Record<string, string | undefined> = process.env
): string[] {
  const missing: string[] = [];
  if (!waivernHosted(env)) missing.push('WAIVERN_HOSTED');
  if (!env.RESEND_API_KEY?.trim()) missing.push('RESEND_API_KEY');
  if (!env.EMAIL_FROM?.trim()) missing.push('EMAIL_FROM');
  return missing;
}

export type SendOutcome =
  { sent: true; messageId: string } | { sent: false; reason: string };

/** Send one email. Resolves with what happened; never rejects. */
export async function sendEmail(
  email: Email,
  options: {
    /** Where it is recorded, or why it is not. */
    record: EmailRecord;
    config?: EmailConfig | null;
    fetch?: typeof fetch;
  }
): Promise<SendOutcome> {
  const config = options.config === undefined ? emailConfig() : options.config;
  if (!config) return { sent: false, reason: 'not_configured' };
  // Never to an address that cannot be a real mailbox: a trial's simulated
  // colleagues are at `.invalid`, and must not be mailed whatever asks.
  const to = [
    ...new Set(
      email.to
        .map((a) => a.trim().toLowerCase())
        .filter((a) => a && !isUndeliverable(a))
    )
  ];
  if (to.length === 0) return { sent: false, reason: 'no_recipients' };

  const record = options.record;
  let recordId: string | null = null;
  if ('organisationId' in record) {
    try {
      recordId = await openEmailRecord({
        organisationId: record.organisationId,
        entityId: record.entityId,
        kind: email.tag,
        recipients: to,
        subject: email.subject,
        text: email.text,
        redact: record.redact
      });
    } catch (cause) {
      log('warn', 'email.not_recorded', {
        tag: email.tag,
        error: cause instanceof Error ? cause.name : 'unknown'
      });
      return { sent: false, reason: 'not_recorded' };
    }
  }

  const outcome = await deliver(email, to, config, options.fetch ?? fetch);
  if (recordId && 'organisationId' in record) {
    await settleEmailRecord(record.organisationId, recordId, outcome).catch(
      (cause: unknown) =>
        log('warn', 'email.not_settled', {
          tag: email.tag,
          error: cause instanceof Error ? cause.name : 'unknown'
        })
    );
  }
  return outcome;
}

/** Hand one email to Resend. */
async function deliver(
  email: Email,
  to: string[],
  config: EmailConfig,
  send: typeof fetch
): Promise<SendOutcome> {
  const started = Date.now();
  try {
    const response = await send(ENDPOINT, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${config.apiKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        from: config.from,
        to,
        subject: email.subject,
        text: email.text,
        tags: [{ name: 'kind', value: email.tag }]
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS)
    });
    const body = (await response.json().catch(() => ({}))) as {
      id?: string;
      name?: string;
    };
    if (!response.ok || !body.id) {
      log('warn', 'email.failed', {
        tag: email.tag,
        status: response.status,
        error: body.name ?? null,
        recipients: to.length,
        ms: Date.now() - started
      });
      return { sent: false, reason: `resend_${body.name ?? response.status}` };
    }
    log('info', 'email.sent', {
      tag: email.tag,
      recipients: to.length,
      ms: Date.now() - started
    });
    return { sent: true, messageId: body.id };
  } catch (cause) {
    log('warn', 'email.failed', {
      tag: email.tag,
      error: cause instanceof Error ? cause.name : 'unknown',
      recipients: to.length,
      ms: Date.now() - started
    });
    return { sent: false, reason: 'unreachable' };
  }
}
