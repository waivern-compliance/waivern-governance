import type { EmailMessageStatus } from '@/db/schema';

export const STATUS_LABEL: Record<EmailMessageStatus, string> = {
  sent: 'Sent',
  failed: 'Failed',
  // Recorded before it left, with no outcome after: the send was cut short.
  sending: 'Outcome not known'
};

const STATUS_CLASS: Record<EmailMessageStatus, string> = {
  sent: 'border-line text-ink-soft',
  failed: 'border-red-700 bg-red-50 text-red-900',
  sending: 'border-amber-700 bg-amber-50 text-amber-900'
};

export function StatusBadge({ status }: { status: EmailMessageStatus }) {
  return (
    <span
      className={`whitespace-nowrap rounded border px-2 py-0.5 text-xs ${STATUS_CLASS[status]}`}
    >
      {STATUS_LABEL[status]}
    </span>
  );
}

export const when = (d: Date) =>
  d.toISOString().slice(0, 16).replace('T', ' ') + ' UTC';
