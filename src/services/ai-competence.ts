import { and, desc, eq, inArray } from 'drizzle-orm';

import { db, withOrganisation, type Db } from '@/db/client';
import {
  aiIncidents,
  aiUseCases,
  auditEvents,
  organisations,
  templates
} from '@/db/schema';
import { coverageAt, inScope } from '@/lib/ai-frameworks/levels/coverage';
import {
  isCompetenceLevel,
  LEVEL_LABEL,
  levelRank,
  type CompetenceLevel
} from '@/lib/ai-frameworks/levels/levels';
import {
  DECLARATIONS,
  metTriggers,
  type EscalationDeclarations,
  type MetTrigger
} from '@/lib/ai-frameworks/levels/triggers';
import { appendAuditEvent } from '@/lib/audit';
import { SYSTEM_TEMPLATES } from '@/lib/templates/library';

import { aiFrameworkOf } from './ai-framework';
import {
  listRegister,
  systemFactsFor,
  type Gap,
  type RegisterEntry
} from './ai-register';
import { installShippedTemplates, type Actor } from './templates';

/**
 * Choosing how much AI governance the organisation runs, and raising one
 * system above it.
 *
 * Changing level deletes nothing. What a lower level no longer asks stays on
 * the record and is shown; the register's flags, the guide and the profile's
 * scope follow the new level. Templates of every level stay installed, and
 * assessments under way keep the version they started on. Escalation triggers
 * prompt; moving up is always somebody's decision.
 */

type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];

/** The audit actions that record a decision about the organisation's level. */
export const LEVEL_DECISIONS = [
  'organisation.ai_competence_level_set',
  'organisation.ai_competence_level_confirmed'
];

export class CompetenceRefused extends Error {}

async function currentLevel(
  tx: Tx | Db,
  organisationId: string,
  lock: boolean
) {
  const query = tx
    .select({
      level: organisations.aiCompetenceLevel,
      declarations: organisations.aiEscalationDeclarations
    })
    .from(organisations)
    .where(eq(organisations.id, organisationId));
  const [org] = lock ? await query.for('update') : await query;
  if (!org) throw new CompetenceRefused('No such organisation');
  return org;
}

/** The triggers met now, with what the organisation has declared and its level. */
export async function escalationStatus(
  organisationId: string,
  /** The register, where the caller has already read it. */
  known?: RegisterEntry[]
): Promise<{
  level: CompetenceLevel;
  declarations: EscalationDeclarations;
  met: MetTrigger[];
}> {
  const [org, register, harmed] = await Promise.all([
    withOrganisation(organisationId, () =>
      currentLevel(db, organisationId, false)
    ),
    known ?? listRegister(organisationId, null),
    withOrganisation(organisationId, () =>
      db
        .select({ id: aiIncidents.id })
        .from(aiIncidents)
        .where(
          and(
            eq(aiIncidents.organisationId, organisationId),
            eq(aiIncidents.harm, 'actual')
          )
        )
        .limit(1)
    )
  ]);
  const systems = register.map((e) =>
    systemFactsFor(e.useCase, e.assessed, e.level, e.laws)
  );
  return {
    level: org.level,
    declarations: org.declarations,
    met: metTriggers(
      {
        level: org.level,
        declarations: org.declarations,
        harmfulIncident: harmed.length > 0
      },
      systems
    )
  };
}

export type LevelPreview = {
  from: CompetenceLevel;
  to: CompetenceLevel;
  /** Shipped templates for the new level the organisation does not hold yet. */
  templatesToInstall: string[];
  /** NIST subcategories the level claims towards, before and after. */
  scope: { from: number; to: number } | null;
  /** How many systems would carry each flag that changes, before and after. */
  flags: Array<{ gap: Gap; from: number; to: number }>;
  /** Systems raised above the organisation that the new level reaches or passes. */
  absorbed: number;
};

function flagCounts(entries: ReadonlyArray<{ gaps: readonly Gap[] }>) {
  const counts = new Map<Gap, number>();
  for (const e of entries)
    for (const g of e.gaps) counts.set(g, (counts.get(g) ?? 0) + 1);
  return counts;
}

/** What moving to `to` would change, without changing it. */
export async function previewCompetenceLevel(
  organisationId: string,
  to: string
): Promise<LevelPreview> {
  if (!isCompetenceLevel(to)) throw new CompetenceRefused('No such level');
  const [org, framework, held, before] = await Promise.all([
    withOrganisation(organisationId, () =>
      currentLevel(db, organisationId, false)
    ),
    aiFrameworkOf(organisationId),
    heldSystemTemplates(organisationId),
    listRegister(organisationId, null)
  ]);
  const after = await listRegister(organisationId, null, to);
  const live = <T extends { useCase: { lifecycleStage: string } }>(xs: T[]) =>
    xs.filter((e) => e.useCase.lifecycleStage !== 'retired');
  const was = flagCounts(live(before));
  const will = flagCounts(live(after));
  const flags = [...new Set([...was.keys(), ...will.keys()])]
    .map((gap) => ({ gap, from: was.get(gap) ?? 0, to: will.get(gap) ?? 0 }))
    .filter((f) => f.from !== f.to);
  const scoped = (l: CompetenceLevel) =>
    coverageAt(l).filter((c) => inScope(c.coverage)).length;

  return {
    from: org.level,
    to,
    templatesToInstall: SYSTEM_TEMPLATES.filter(
      (t) =>
        t.competenceLevel === to &&
        (t.aiFramework === undefined || t.aiFramework === framework) &&
        !held.has(t.name)
    ).map((t) => t.name),
    scope:
      framework === 'nist_ai_rmf'
        ? { from: scoped(org.level), to: scoped(to) }
        : null,
    flags,
    absorbed: live(before).filter(
      (e) =>
        e.useCase.competenceLevel &&
        levelRank(e.useCase.competenceLevel) <= levelRank(to) &&
        levelRank(e.useCase.competenceLevel) > levelRank(org.level)
    ).length
  };
}

async function heldSystemTemplates(organisationId: string) {
  return withOrganisation(organisationId, async () => {
    const rows = await db
      .select({ name: templates.name })
      .from(templates)
      .where(
        and(
          eq(templates.organisationId, organisationId),
          eq(templates.isSystem, true)
        )
      );
    return new Set(rows.map((r) => r.name));
  });
}

/**
 * Move the organisation to `to`. Who may is for the caller: the framework page
 * allows anyone who may choose the framework.
 */
export async function setCompetenceLevel(input: {
  organisationId: string;
  to: string;
  actor: Actor;
}) {
  const to = input.to;
  if (!isCompetenceLevel(to)) throw new CompetenceRefused('No such level');

  const from = await withOrganisation(input.organisationId, () =>
    db.transaction(async (tx) => {
      const org = await currentLevel(tx, input.organisationId, true);
      if (org.level === to)
        throw new CompetenceRefused(
          `This organisation is already at ${LEVEL_LABEL[to]}.`
        );
      await tx
        .update(organisations)
        .set({ aiCompetenceLevel: to, updatedAt: new Date() })
        .where(eq(organisations.id, input.organisationId));
      await appendAuditEvent(tx, {
        ...input.actor,
        organisationId: input.organisationId,
        action: 'organisation.ai_competence_level_set',
        subjectType: 'organisation',
        subjectId: input.organisationId,
        before: { aiCompetenceLevel: org.level },
        after: { aiCompetenceLevel: to }
      });
      return org.level;
    })
  );

  // After the change commits, through the same create-and-publish path as
  // every template; installing what is missing later puts a failure right.
  const installed = await installShippedTemplates({
    organisationId: input.organisationId,
    competenceLevel: to,
    actor: input.actor
  });
  return { from, to, installed };
}

/**
 * Record that the organisation means to stay at the level it is at. Nothing
 * changes; the decision is what the guide waits for, and an organisation that
 * wants GRC Professional, the default, would otherwise have nothing to choose.
 */
export async function confirmCompetenceLevel(input: {
  organisationId: string;
  /** The level the person was shown: refused if it has changed since. */
  level: string;
  actor: Actor;
}) {
  return withOrganisation(input.organisationId, () =>
    db.transaction(async (tx) => {
      const org = await currentLevel(tx, input.organisationId, true);
      if (org.level !== input.level)
        throw new CompetenceRefused(
          `The organisation has moved to ${LEVEL_LABEL[org.level]} since this page was loaded. Look again before keeping it.`
        );
      // Pressed again with nothing changed since: the decision already stands.
      const [last] = await tx
        .select({ after: auditEvents.after })
        .from(auditEvents)
        .where(
          and(
            eq(auditEvents.organisationId, input.organisationId),
            inArray(auditEvents.action, LEVEL_DECISIONS)
          )
        )
        .orderBy(desc(auditEvents.seq))
        .limit(1);
      if (last?.after?.aiCompetenceLevel === org.level) return org.level;
      await appendAuditEvent(tx, {
        ...input.actor,
        organisationId: input.organisationId,
        action: 'organisation.ai_competence_level_confirmed',
        subjectType: 'organisation',
        subjectId: input.organisationId,
        after: { aiCompetenceLevel: org.level }
      });
      return org.level;
    })
  );
}

/** Record the triggers Govern cannot see for itself, as somebody declares them. */
export async function setEscalationDeclarations(input: {
  organisationId: string;
  declared: readonly string[];
  actor: Actor;
}) {
  const next: EscalationDeclarations = Object.fromEntries(
    DECLARATIONS.map((d) => [d, input.declared.includes(d)])
  );
  return withOrganisation(input.organisationId, () =>
    db.transaction(async (tx) => {
      const org = await currentLevel(tx, input.organisationId, true);
      const changed = DECLARATIONS.filter(
        (d) => (org.declarations[d] ?? false) !== next[d]
      );
      if (changed.length === 0) return { changed: false };
      await tx
        .update(organisations)
        .set({ aiEscalationDeclarations: next, updatedAt: new Date() })
        .where(eq(organisations.id, input.organisationId));
      await appendAuditEvent(tx, {
        ...input.actor,
        organisationId: input.organisationId,
        action: 'organisation.ai_escalation_declared',
        subjectType: 'organisation',
        subjectId: input.organisationId,
        before: Object.fromEntries(
          changed.map((d) => [d, org.declarations[d] ?? false])
        ),
        after: Object.fromEntries(changed.map((d) => [d, next[d]]))
      });
      return { changed: true };
    })
  );
}

/**
 * Raise one system above the organisation's level, or put it back to the
 * organisation's (`to` null). Never below the organisation: a lighter level
 * for one system would leave it governed less than the organisation decided.
 */
export async function setSystemLevel(input: {
  organisationId: string;
  useCaseId: string;
  to: string | null;
  actor: Actor;
}) {
  const to = input.to || null;
  if (to !== null && !isCompetenceLevel(to))
    throw new CompetenceRefused('No such level');

  const outcome = await withOrganisation(input.organisationId, () =>
    db.transaction(async (tx) => {
      const org = await currentLevel(tx, input.organisationId, false);
      const [before] = await tx
        .select({
          entityId: aiUseCases.entityId,
          level: aiUseCases.competenceLevel
        })
        .from(aiUseCases)
        .where(
          and(
            eq(aiUseCases.id, input.useCaseId),
            eq(aiUseCases.organisationId, input.organisationId)
          )
        )
        .for('update');
      if (!before) throw new CompetenceRefused('No such AI system.');
      if (to !== null && levelRank(to) <= levelRank(org.level))
        throw new CompetenceRefused(
          `The organisation is at ${LEVEL_LABEL[org.level]}. A system can be raised above that, not held at or below it.`
        );
      if ((before.level ?? null) === to) return { changed: false };

      await tx
        .update(aiUseCases)
        .set({ competenceLevel: to, updatedAt: new Date() })
        .where(eq(aiUseCases.id, input.useCaseId));
      await appendAuditEvent(tx, {
        ...input.actor,
        organisationId: input.organisationId,
        action: 'ai_use_case.competence_level_set',
        subjectType: 'ai_use_case',
        subjectId: input.useCaseId,
        entityId: before.entityId,
        before: { competenceLevel: before.level },
        after: { competenceLevel: to }
      });
      return { changed: true };
    })
  );
  // The raised level's assessment, so the system's page can offer it.
  if (outcome.changed && to)
    await installShippedTemplates({
      organisationId: input.organisationId,
      competenceLevel: to,
      actor: input.actor
    });
  return outcome;
}
