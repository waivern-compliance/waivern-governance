import { and, desc, eq, isNull, ne } from 'drizzle-orm';

import { db, withOrganisation, type Db } from '@/db/client';
import {
  dpas,
  integrationConnections,
  modelProviderTerms,
  suppliers
} from '@/db/schema';
import {
  providerTermsSchema,
  termsCover,
  termsReviewDue,
  type ProviderTerms
} from '@/lib/assistant/terms';
import { appendAuditEvent } from '@/lib/audit';
import { isProcessor } from '@/lib/dpa2018/sharing';
import { effectiveMechanisms } from '@/lib/gdpr/transfers';

import type { Actor } from './templates';
import { refuseDuringTrial } from './trial-guard';

/**
 * The gate on letting the organisation's model read subject access records
 * (issue #117, decision 3).
 *
 * The other surfaces send the model the platform's own words or a
 * governance record. This one sends other people's personal data, so before
 * it can be switched on a named administrator records who the provider is to
 * the organisation and what it does with what it is sent.
 */

export class TermsRefused extends Error {}

type ProviderSettings = { baseUrl?: string; model?: string };
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];
type Executor = Tx | Db;

function settingsOf(connection: {
  webhookUrl: string | null;
}): ProviderSettings {
  try {
    return JSON.parse(connection.webhookUrl ?? '{}') as ProviderSettings;
  } catch {
    return {};
  }
}

async function providerConnection(executor: Executor, organisationId: string) {
  const [connection] = await executor
    .select()
    .from(integrationConnections)
    .where(
      and(
        eq(integrationConnections.organisationId, organisationId),
        eq(integrationConnections.kind, 'model_provider')
      )
    );
  return connection ?? null;
}

/** The latest confirmation for a connection, whether or not it still covers it. */
async function latestTerms(executor: Executor, connectionId: string) {
  const [row] = await executor
    .select()
    .from(modelProviderTerms)
    .where(eq(modelProviderTerms.connectionId, connectionId))
    .orderBy(desc(modelProviderTerms.confirmedAt))
    .limit(1);
  return row ?? null;
}

/**
 * Why confirmed terms no longer hold although the endpoint and model are
 * unchanged, or null if they hold: the supplier was retired, or the processor
 * agreement they relied on was archived or has expired since.
 */
async function lapsedBy(
  executor: Executor,
  terms: typeof modelProviderTerms.$inferSelect
): Promise<string | null> {
  if (terms.hosting !== 'supplier') return null;
  const [supplier] = terms.supplierId
    ? await executor
        .select()
        .from(suppliers)
        .where(eq(suppliers.id, terms.supplierId))
    : [];
  if (!supplier || supplier.retiredAt)
    return 'The supplier these terms named has been retired from the register.';
  const [dpa] = terms.dpaId
    ? await executor.select().from(dpas).where(eq(dpas.id, terms.dpaId))
    : [];
  if (!dpa) return 'The processor agreement these terms relied on is gone.';
  return agreementProblem(dpa, terms.processingLocation, new Date());
}

/**
 * Whether confirmed terms cover the provider as it is configured now, under
 * an agreement still in force. Checked every time a record would be sent, so
 * an agreement that lapses switches reading off on the day it lapses rather
 * than at the yearly review.
 */
export async function termsStand(
  executor: Executor,
  connectionId: string,
  current: { baseUrl: string; model: string }
): Promise<boolean> {
  const terms = await latestTerms(executor, connectionId);
  if (!terms || !termsCover(terms, current)) return false;
  return (await lapsedBy(executor, terms)) === null;
}

/** Why a processor agreement cannot be relied on for this, or null if it can. */
function agreementProblem(
  dpa: typeof dpas.$inferSelect,
  location: ProviderTerms['processingLocation'],
  now: Date
): string | null {
  if (dpa.archivedAt) return 'That processor agreement is no longer in force.';
  if (!dpa.signedAt) {
    return 'That processor agreement has no signature recorded. Record when it was signed first.';
  }
  if (dpa.expiresAt && dpa.expiresAt <= now) {
    return 'That processor agreement has expired.';
  }
  if (
    location === 'outside_uk' &&
    !effectiveMechanisms(dpa.transferMechanisms, dpa.transferMechanism)?.length
  ) {
    return 'The provider processes outside the UK, but that processor agreement records no transfer mechanism (UK GDPR Chapter V). Record the mechanism on the agreement first.';
  }
  return null;
}

/**
 * Record what an administrator confirmed about the configured provider.
 *
 * Refused unless a provider is configured, and, for a supplier-hosted model,
 * unless the supplier is a processor in the register with an agreement in
 * force that covers a transfer where there is one.
 */
export async function confirmProviderTerms(input: {
  organisationId: string;
  terms: unknown;
  actor: Actor;
}) {
  await refuseDuringTrial(input.organisationId, 'contact.outside');
  const parsed = providerTermsSchema.safeParse(input.terms);
  if (!parsed.success) {
    throw new TermsRefused(
      parsed.error.issues[0]?.message ?? 'Check the terms.'
    );
  }
  const terms = parsed.data;

  return withOrganisation(input.organisationId, () =>
    db.transaction(async (tx) => {
      const connection = await providerConnection(tx, input.organisationId);
      const settings = connection ? settingsOf(connection) : {};
      if (!connection || !settings.baseUrl || !settings.model) {
        throw new TermsRefused(
          'Configure the provider before confirming its terms.'
        );
      }

      if (terms.hosting === 'supplier') {
        const [supplier] = await tx
          .select()
          .from(suppliers)
          .where(
            and(
              eq(suppliers.id, terms.supplierId!),
              eq(suppliers.organisationId, input.organisationId)
            )
          );
        if (!supplier || supplier.retiredAt) {
          throw new TermsRefused('No such supplier in the register.');
        }
        if (!isProcessor(supplier.role)) {
          throw new TermsRefused(
            `${supplier.name} is not recorded as a processor. A model reading subject access records for you acts as your processor (UK GDPR Art 28).`
          );
        }
        const [dpa] = await tx
          .select()
          .from(dpas)
          .where(
            and(
              eq(dpas.id, terms.dpaId!),
              eq(dpas.organisationId, input.organisationId),
              eq(dpas.supplierId, supplier.id)
            )
          );
        if (!dpa) {
          throw new TermsRefused(
            `That is not a processor agreement with ${supplier.name}.`
          );
        }
        const problem = agreementProblem(
          dpa,
          terms.processingLocation,
          new Date()
        );
        if (problem) throw new TermsRefused(problem);
      }

      const [row] = await tx
        .insert(modelProviderTerms)
        .values({
          organisationId: input.organisationId,
          connectionId: connection.id,
          baseUrl: settings.baseUrl,
          model: settings.model,
          hosting: terms.hosting,
          supplierId: terms.hosting === 'supplier' ? terms.supplierId! : null,
          dpaId: terms.hosting === 'supplier' ? terms.dpaId! : null,
          retentionPeriod: terms.retentionPeriod,
          noTraining: terms.noTraining,
          processingLocation: terms.processingLocation,
          processingPlace: terms.processingPlace,
          confirmedBy: input.actor.actorUserId ?? null,
          confirmedByLabel: input.actor.actorLabel
        })
        .returning();

      await appendAuditEvent(tx, {
        ...input.actor,
        organisationId: input.organisationId,
        action: 'model_provider.terms_confirmed',
        subjectType: 'integration_connection',
        subjectId: connection.id,
        after: {
          termsId: row.id,
          baseUrl: row.baseUrl,
          model: row.model,
          hosting: row.hosting,
          supplierId: row.supplierId,
          dpaId: row.dpaId,
          retentionPeriod: row.retentionPeriod,
          noTraining: row.noTraining,
          processingLocation: row.processingLocation,
          processingPlace: row.processingPlace
        }
      });
      return row;
    })
  );
}

export type TermsSummary = {
  id: string;
  baseUrl: string;
  model: string;
  hosting: ProviderTerms['hosting'];
  supplierName: string | null;
  agreementTitle: string | null;
  retentionPeriod: string;
  processingLocation: ProviderTerms['processingLocation'];
  processingPlace: string;
  confirmedByLabel: string;
  confirmedAt: Date;
  reviewDue: Date;
  /** Whether it covers the endpoint and model configured now. */
  covers: boolean;
  /** Why it no longer holds although it covers them, or null. */
  lapsed: string | null;
};

/** The latest confirmation, for the settings and security screens. */
export async function providerTermsSummary(
  organisationId: string
): Promise<TermsSummary | null> {
  return withOrganisation(organisationId, async () => {
    const connection = await providerConnection(db, organisationId);
    if (!connection) return null;
    const terms = await latestTerms(db, connection.id);
    if (!terms) return null;

    const [supplier] = terms.supplierId
      ? await db
          .select()
          .from(suppliers)
          .where(eq(suppliers.id, terms.supplierId))
      : [];
    const [dpa] = terms.dpaId
      ? await db.select().from(dpas).where(eq(dpas.id, terms.dpaId))
      : [];
    const settings = settingsOf(connection);

    return {
      id: terms.id,
      baseUrl: terms.baseUrl,
      model: terms.model,
      hosting: terms.hosting,
      supplierName: supplier?.name ?? null,
      agreementTitle: dpa?.title ?? null,
      retentionPeriod: terms.retentionPeriod,
      processingLocation: terms.processingLocation,
      processingPlace: terms.processingPlace,
      confirmedByLabel: terms.confirmedByLabel,
      confirmedAt: terms.confirmedAt,
      reviewDue: termsReviewDue(terms.confirmedAt),
      covers: termsCover(terms, {
        baseUrl: settings.baseUrl ?? '',
        model: settings.model ?? ''
      }),
      lapsed: await lapsedBy(db, terms)
    };
  });
}

/** Processors and their agreements in force, to choose from. */
export async function processorChoices(organisationId: string) {
  return withOrganisation(organisationId, async () => {
    const rows = await db
      .select({
        supplierId: suppliers.id,
        supplierName: suppliers.name,
        dpaId: dpas.id,
        dpaTitle: dpas.title
      })
      .from(dpas)
      .innerJoin(suppliers, eq(suppliers.id, dpas.supplierId))
      .where(
        and(
          eq(dpas.organisationId, organisationId),
          ne(suppliers.role, 'controller'),
          isNull(suppliers.retiredAt),
          isNull(dpas.archivedAt)
        )
      );
    return rows;
  });
}
