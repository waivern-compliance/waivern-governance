import { and, desc, eq, inArray } from 'drizzle-orm';

import { db, withOrganisation } from '@/db/client';
import {
  dataSubjectRequests,
  dsrDisclosures,
  dsrRecords,
  dsrRedactionDecisions,
  dsrRedactions,
  dsrThirdParties,
  entities,
  users,
  type RedactionDecisionDetail
} from '@/db/schema';
import {
  logRows,
  type LogRecord,
  type LogRedaction,
  type LogRow
} from '@/lib/dsar/exemption-log';

/**
 * The exemption log (issue #117, section 4.8): every provision relied on in
 * every released subject access disclosure, newest first, from the released
 * manifests and the decisions they were approved on.
 *
 * @param entityIds the entities the person may see, or null for all of them
 */
export async function exemptionLog(
  organisationId: string,
  entityIds: string[] | null
): Promise<LogRow[]> {
  if (entityIds !== null && entityIds.length === 0) return [];
  return withOrganisation(organisationId, async () => {
    const released = await db
      .select({
        disclosure: dsrDisclosures,
        request: {
          id: dataSubjectRequests.id,
          reference: dataSubjectRequests.reference,
          regime: dataSubjectRequests.regime,
          jurisdiction: dataSubjectRequests.jurisdiction
        },
        entityName: entities.name
      })
      .from(dsrDisclosures)
      .innerJoin(
        dataSubjectRequests,
        eq(dataSubjectRequests.id, dsrDisclosures.requestId)
      )
      .innerJoin(entities, eq(entities.id, dataSubjectRequests.entityId))
      .where(
        and(
          eq(dsrDisclosures.organisationId, organisationId),
          eq(dsrDisclosures.status, 'released'),
          entityIds === null
            ? undefined
            : inArray(dataSubjectRequests.entityId, entityIds)
        )
      )
      .orderBy(desc(dsrDisclosures.releasedAt));
    if (released.length === 0) return [];

    const redactionIds = released.flatMap((r) =>
      r.disclosure.manifest.records.flatMap((rec) =>
        rec.redactions.map((x) => x.id)
      )
    );
    const recordIds = released.flatMap((r) =>
      r.disclosure.manifest.records.map((rec) => rec.id)
    );

    const decisions = redactionIds.length
      ? await db
          .select()
          .from(dsrRedactionDecisions)
          .where(inArray(dsrRedactionDecisions.redactionId, redactionIds))
      : [];
    const mentions = redactionIds.length
      ? await db
          .select({
            id: dsrRedactions.id,
            thirdPartyId: dsrThirdParties.id,
            consent: dsrThirdParties.consent,
            rationale: dsrThirdParties.rationale,
            decidedByLabel: dsrThirdParties.decidedByLabel
          })
          .from(dsrRedactions)
          .innerJoin(
            dsrThirdParties,
            eq(dsrThirdParties.id, dsrRedactions.thirdPartyId)
          )
          .where(inArray(dsrRedactions.id, redactionIds))
      : [];
    const mentionOf = new Map(mentions.map((m) => [m.id, m]));
    const records = recordIds.length
      ? await db
          .select({
            id: dsrRecords.id,
            rationale: dsrRecords.dispositionRationale,
            reasonWithheld: dsrRecords.dispositionReasonWithheld,
            disposedByLabel: users.email
          })
          .from(dsrRecords)
          .leftJoin(users, eq(users.id, dsrRecords.disposedBy))
          .where(inArray(dsrRecords.id, recordIds))
      : [];

    return released.flatMap(({ disclosure, request, entityName }) => {
      const releasedAt = disclosure.releasedAt ?? disclosure.submittedAt;
      // What was approved: the latest decision on each redaction by release.
      const redactions = new Map<string, LogRedaction>();
      for (const rec of disclosure.manifest.records)
        for (const red of rec.redactions) {
          const latest = decisions
            .filter(
              (d) => d.redactionId === red.id && d.decidedAt <= releasedAt
            )
            .sort((a, b) => a.decidedAt.getTime() - b.decidedAt.getTime())
            .at(-1);
          const mention = mentionOf.get(red.id);
          redactions.set(red.id, {
            // A mention is decided on the person, not passage by passage.
            decidedByLabel:
              latest?.decidedByLabel ?? mention?.decidedByLabel ?? null,
            rationale: latest?.rationale ?? mention?.rationale ?? null,
            reasonWithheld:
              (latest?.detail as RedactionDecisionDetail | undefined)
                ?.reasonWithheld ?? null,
            thirdParty: mention
              ? { id: mention.thirdPartyId, consent: mention.consent }
              : null
          });
        }
      const recordMap = new Map<string, LogRecord>(
        records.map((r) => [
          r.id,
          {
            disposedByLabel: r.disposedByLabel,
            rationale: r.rationale,
            reasonWithheld: r.reasonWithheld
          }
        ])
      );
      return logRows({
        request: { ...request, entityName },
        disclosureId: disclosure.id,
        version: disclosure.version,
        releasedAt,
        approvedByLabel: disclosure.decidedByLabel,
        manifest: disclosure.manifest,
        redactions,
        records: recordMap
      });
    });
  });
}
