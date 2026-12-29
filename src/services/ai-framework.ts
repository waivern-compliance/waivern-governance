import { eq } from 'drizzle-orm';

import { db, withOrganisation, type Db } from '@/db/client';
import { organisations } from '@/db/schema';
import {
  DEFAULT_AI_FRAMEWORK,
  frameworkPack,
  type AiFrameworkId,
  type AiFrameworkPack
} from '@/lib/ai-frameworks';
import {
  DEFAULT_COMPETENCE_LEVEL,
  type CompetenceLevel
} from '@/lib/ai-frameworks/levels/levels';
import {
  DEFAULT_NIST_EDITION,
  type NistEdition
} from '@/lib/ai-frameworks/nist-editions';

type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];

/** The AI governance framework the organisation follows. See `lib/ai-frameworks`. */
export async function aiFrameworkOf(
  organisationId: string,
  tx: Tx | Db = db
): Promise<AiFrameworkId> {
  return withOrganisation(organisationId, async () => {
    const [org] = await tx
      .select({ aiFramework: organisations.aiFramework })
      .from(organisations)
      .where(eq(organisations.id, organisationId));
    return org?.aiFramework ?? DEFAULT_AI_FRAMEWORK;
  });
}

/** How much AI governance the organisation is set up to run. See `lib/ai-frameworks/levels`. */
export async function competenceLevelOf(
  organisationId: string,
  tx: Tx | Db = db
): Promise<CompetenceLevel> {
  return withOrganisation(organisationId, async () => {
    const [org] = await tx
      .select({ level: organisations.aiCompetenceLevel })
      .from(organisations)
      .where(eq(organisations.id, organisationId));
    return org?.level ?? DEFAULT_COMPETENCE_LEVEL;
  });
}

/** The edition of NIST's framework the organisation works to. See `lib/ai-frameworks/nist-editions`. */
export async function nistEditionOf(
  organisationId: string,
  tx: Tx | Db = db
): Promise<NistEdition> {
  return withOrganisation(organisationId, async () => {
    const [org] = await tx
      .select({ nistEdition: organisations.nistEdition })
      .from(organisations)
      .where(eq(organisations.id, organisationId));
    return org?.nistEdition ?? DEFAULT_NIST_EDITION;
  });
}

/** What that framework supplies: its categories, appetite guidance and treatments. */
export async function aiFrameworkPackOf(
  organisationId: string,
  tx: Tx | Db = db
): Promise<AiFrameworkPack> {
  return withOrganisation(organisationId, async () => {
    const [org] = await tx
      .select({
        aiFramework: organisations.aiFramework,
        nistEdition: organisations.nistEdition
      })
      .from(organisations)
      .where(eq(organisations.id, organisationId));
    return frameworkPack(org?.aiFramework, org?.nistEdition);
  });
}
