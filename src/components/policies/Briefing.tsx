import { EditForm } from '@/components/EditForm';
import { AI_LITERACY_NOTE } from '@/lib/guidance/steps';
import type { PolicyBriefing } from '@/services/policies';

const day = (d: Date) => d.toISOString().slice(0, 10);

/**
 * Who has read the AI use policy in force, on the policy itself.
 *
 * The viewer's own confirmation comes first. The list of everybody else's is
 * for those who keep the register: `everyone` is false for somebody shown the
 * policy only because it covers them.
 */
export function Briefing({
  briefing,
  viewerId,
  everyone,
  inEu,
  confirm
}: {
  briefing: PolicyBriefing;
  viewerId: string;
  everyone: boolean;
  /** Whether the obligations check says there are people in the EU. */
  inEu: boolean;
  confirm: React.ComponentProps<typeof EditForm>['action'];
}) {
  const { versionLabel, documentId, covered, confirmed, outstanding } =
    briefing;
  const mine = confirmed.find((c) => c.userId === viewerId);
  const asked = outstanding.some((p) => p.id === viewerId);

  return (
    <section
      id="briefing"
      className="space-y-3"
    >
      <h2 className="text-sm font-semibold">Who has read it</h2>

      {asked || mine ? (
        <div className="space-y-3 rounded border border-line bg-surface p-5 text-sm">
          {documentId ? (
            <p>
              {' '}
              <a
                href={`/api/documents/${documentId}`}
                className="text-brand underline"
              >
                Download version {versionLabel}
              </a>
            </p>
          ) : null}
          {mine ? (
            <p>
              You confirmed version {versionLabel} on {day(mine.at)}.
            </p>
          ) : (
            <EditForm
              action={confirm}
              className="space-y-3"
            >
              <button
                type="submit"
                className="rounded bg-brand px-4 py-2 text-sm font-medium text-white hover:opacity-90"
              >
                I have read version {versionLabel} and will follow it
              </button>
            </EditForm>
          )}
        </div>
      ) : null}

      {everyone ? (
        <>
          <p className="text-sm">
            {covered.length - outstanding.length} of {covered.length}{' '}
            {covered.length === 1 ? 'person has' : 'people have'} confirmed
            version {versionLabel}.
          </p>
          {outstanding.length > 0 ? (
            <details className="text-sm">
              <summary className="cursor-pointer text-ink-soft">
                Still to confirm ({outstanding.length})
              </summary>
              <ul className="mt-2 space-y-1">
                {outstanding.map((p) => (
                  <li key={p.id}>{p.name ?? p.email}</li>
                ))}
              </ul>
            </details>
          ) : null}
          {confirmed.length > 0 ? (
            <details className="text-sm">
              <summary className="cursor-pointer text-ink-soft">
                Confirmed ({confirmed.length})
              </summary>
              <ul className="mt-2 space-y-1">
                {confirmed.map((c) => (
                  <li key={`${c.label}-${c.at.getTime()}`}>
                    {c.label}{' '}
                    <span className="text-xs text-ink-soft">{day(c.at)}</span>
                  </li>
                ))}
              </ul>
            </details>
          ) : null}
          <p className="max-w-prose text-xs text-ink-soft">
            Everybody the policy covers is asked on their home page. A new
            version asks them again. For staff who do not use Govern, attach
            their signed list below.
            {inEu ? ` ${AI_LITERACY_NOTE}` : ''}
          </p>
        </>
      ) : null}
    </section>
  );
}
