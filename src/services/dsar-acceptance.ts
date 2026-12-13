import { and, count, eq, inArray } from 'drizzle-orm';

import { db, withOrganisation } from '@/db/client';
import {
  dataSubjectRequests,
  dsrReadRuns,
  dsrSuggestionDecisions,
  dsrSuggestions
} from '@/db/schema';

/**
 * How often suggestions are taken up, by where they came from and, for a
 * model, by prompt version (issue #117): the evidence for whether a change to
 * the prompt helped, and for whether the model earns its place at all.
 * Counts only: what was suggested and why it was rejected stay on the record.
 */
export type AcceptanceRow = {
  origin: 'pattern' | 'model' | 'propagated';
  /** The prompt version a model reading used; null for patterns and carried decisions. */
  promptVersion: string | null;
  model: string | null;
  category: string;
  suggested: number;
  taken: number;
  rejected: number;
};

/** The share of decided suggestions taken up, or null before any is decided. */
export function takenShare(r: Pick<AcceptanceRow, 'taken' | 'rejected'>) {
  const decided = r.taken + r.rejected;
  return decided === 0 ? null : r.taken / decided;
}

/**
 * @param entityIds the entities the person handles requests for, or null for all
 */
export async function suggestionAcceptance(
  organisationId: string,
  entityIds: string[] | null
): Promise<AcceptanceRow[]> {
  if (entityIds !== null && entityIds.length === 0) return [];
  return withOrganisation(organisationId, async () => {
    const rows = await db
      .select({
        origin: dsrSuggestions.origin,
        promptVersion: dsrReadRuns.promptVersion,
        model: dsrReadRuns.model,
        category: dsrSuggestions.category,
        outcome: dsrSuggestionDecisions.outcome,
        n: count()
      })
      .from(dsrSuggestions)
      .innerJoin(
        dataSubjectRequests,
        eq(dataSubjectRequests.id, dsrSuggestions.requestId)
      )
      .leftJoin(dsrReadRuns, eq(dsrReadRuns.id, dsrSuggestions.runId))
      .leftJoin(
        dsrSuggestionDecisions,
        eq(dsrSuggestionDecisions.suggestionId, dsrSuggestions.id)
      )
      .where(
        and(
          eq(dsrSuggestions.organisationId, organisationId),
          entityIds === null
            ? undefined
            : inArray(dataSubjectRequests.entityId, entityIds)
        )
      )
      .groupBy(
        dsrSuggestions.origin,
        dsrReadRuns.promptVersion,
        dsrReadRuns.model,
        dsrSuggestions.category,
        dsrSuggestionDecisions.outcome
      );

    const byKey = new Map<string, AcceptanceRow>();
    for (const r of rows) {
      const model = r.origin === 'model' ? r.model : null;
      const promptVersion = r.origin === 'model' ? r.promptVersion : null;
      const key = [r.origin, promptVersion, model, r.category].join('|');
      const row = byKey.get(key) ?? {
        origin: r.origin,
        promptVersion,
        model,
        category: r.category,
        suggested: 0,
        taken: 0,
        rejected: 0
      };
      row.suggested += r.n;
      if (r.outcome === 'taken') row.taken += r.n;
      if (r.outcome === 'rejected') row.rejected += r.n;
      byKey.set(key, row);
    }
    const ORIGIN = { model: 0, pattern: 1, propagated: 2 } as const;
    return [...byKey.values()].sort(
      (a, b) =>
        ORIGIN[a.origin] - ORIGIN[b.origin] ||
        (b.promptVersion ?? '').localeCompare(a.promptVersion ?? '') ||
        (a.model ?? '').localeCompare(b.model ?? '') ||
        a.category.localeCompare(b.category)
    );
  });
}
