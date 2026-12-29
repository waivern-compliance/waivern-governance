import { appRole } from '@/db/schema';

import { withheldDuringTrial } from './trial-rules';

export type AppRole = (typeof appRole.enumValues)[number];

/**
 * What each role is called, and what it lets somebody decide.
 *
 * The definitions lived only in a comment on the enum, which meant no screen
 * could show them — including the one where an administrator picks the role
 * that decides an approval. Choosing an approver from a list of snake_case
 * identifiers is how the wrong person ends up holding a gate.
 */
export const ROLE_LABEL: Record<AppRole, string> = {
  owner: 'Owner',
  privacy_admin: 'Privacy administrator',
  privacy_analyst: 'Privacy analyst',
  ai_governance: 'AI governance',
  ai_governance_lead: 'AI governance lead',
  approver: 'Approver',
  contributor: 'Contributor',
  auditor: 'Auditor'
};

/** The same wording the people screen has always used, now shared rather than copied. */
export const ROLE_BLURB: Record<AppRole, string> = {
  owner: 'Everything, including managing people',
  privacy_admin: 'Registers, templates and workflow configuration',
  privacy_analyst: 'Day-to-day assessment and risk work',
  ai_governance: 'The AI register and assessments over it',
  ai_governance_lead:
    'AI governance, plus the AI risk, supplier and equality templates and workflows',
  approver: 'Decides approvals, accepts risk and approves disclosures',
  contributor: 'Answers what is asked of them',
  auditor: 'Reads everything, changes nothing, exports the log'
};

/** Every role, in the order they are offered — which is the order of the enum. */
export const ROLES = appRole.enumValues;

/**
 * Capabilities describe decisions, not screens. A screen is visible when the
 * viewer holds a capability it needs; deriving it the other way round is how
 * permission models drift out of step with what the buttons actually do.
 */
export const CAPABILITIES = [
  'org.manage',
  'entity.manage',
  /**
   * Delete a legal entity and every record held for it, for good. An owner's
   * alone, and never bundled into `entity.manage`, which a privacy
   * administrator holds: see `mayDeleteEntity`.
   */
  'entity.delete',
  'member.manage',
  /**
   * Give and remove roles. Which roles depends on whose grant it is: see
   * `GIVES`. Separate from `member.manage`, which also suspends people and
   * hands their work over, so a lead can bring their own team in without
   * holding power over everybody else.
   */
  'role.grant',
  'retention.manage',
  /**
   * Add, define, retire and delete the organisation's own asset types. The
   * typology decides what every asset on the register is called, so it sits
   * with the people who set the organisation up, not with whoever adds an
   * asset (`services/asset-types.ts`).
   */
  'asset_type.manage',
  'template.author',
  'template.publish',
  'workflow.configure',
  'record.read',
  'record.write',
  'assessment.create',
  'assessment.answer',
  'assessment.submit',
  'approval.decide',
  'risk.manage',
  'risk.accept',
  'schedule.manage',
  'audit.read',
  'audit.export',
  /**
   * Read the emails Govern sent to people about a legal entity: to whom, and
   * what they said (`services/email-log.ts`). An owner's alone: the
   * recipients and what they were told are personal data, and the log answers
   * what went out in the entity's name, which is its owners' to account for.
   */
  'email.read',
  /** See who raised a confidential concern. Whistleblowing depends on few people holding this. */
  'concern.confidential',
  /**
   * See every supplier contract's commercial terms: its value and signed
   * copy. Otherwise a contract's terms are shown only to whoever added it and
   * the members they named (`services/contracts.ts`), because what an
   * organisation pays is often more sensitive than the register around it.
   */
  'contract.confidential',
  /**
   * Read and handle requests and complaints from data subjects. Separate from
   * `record.read` because each is the person's own personal data — sometimes
   * about their health or a grievance — and an auditor or approver reading the
   * registers has no need to see who asked for what. One capability for both,
   * because a complaint is often about a request and the same people answer
   * them.
   */
  'dsr.handle',
  /**
   * Approve a disclosure to a data subject: the second person who looks at a
   * subject access pack before it is released, and who must not be the one
   * who submitted it. Given to approvers, so the DPO can be the second person
   * without handling requests, and it reaches only the pack: the records and
   * decisions in it, not the request register.
   */
  'dsr.approve_disclosure',
  /**
   * Read and handle freedom of information requests. Separate from
   * `dsr.handle` so an organisation can give FOI to a different team; the
   * requester's name and address are still personal data, so not under
   * `record.read` either.
   */
  'foi.handle',
  /**
   * Put a file into Govern: a document, evidence, an agreement, an import, a
   * cookie report, a form's logo. Held by everyone who writes records, and
   * withheld during a trial, which is text only (`lib/trial.ts`).
   */
  'file.upload',
  /**
   * Make Govern reach somebody or something outside the organisation: a
   * contributor link, a public request form, joining by domain, an AI
   * provider, the Consent Analyser, fetching a page. Held by everyone who
   * writes records, and withheld during a trial, which reaches nobody.
   */
  'contact.outside'
] as const;

export type Capability = (typeof CAPABILITIES)[number];

const ROLE_CAPABILITIES: Record<AppRole, readonly Capability[]> = {
  owner: CAPABILITIES,
  privacy_admin: [
    'entity.manage',
    'member.manage',
    'role.grant',
    'retention.manage',
    'asset_type.manage',
    'template.author',
    'template.publish',
    'workflow.configure',
    'record.read',
    'record.write',
    'file.upload',
    'contact.outside',
    'assessment.create',
    'assessment.answer',
    'assessment.submit',
    'risk.manage',
    'schedule.manage',
    'audit.read',
    'audit.export',
    'concern.confidential',
    'contract.confidential',
    'dsr.handle',
    'dsr.approve_disclosure',
    'foi.handle'
  ],
  privacy_analyst: [
    'record.read',
    'record.write',
    'file.upload',
    'contact.outside',
    'assessment.create',
    'assessment.answer',
    'assessment.submit',
    'risk.manage',
    'schedule.manage',
    'dsr.handle',
    'foi.handle'
  ],
  ai_governance: [
    'record.read',
    'record.write',
    'file.upload',
    'contact.outside',
    'assessment.create',
    'assessment.answer',
    'assessment.submit',
    'risk.manage',
    'schedule.manage'
  ],
  ai_governance_lead: [
    'record.read',
    'record.write',
    'file.upload',
    'contact.outside',
    'assessment.create',
    'assessment.answer',
    'assessment.submit',
    'risk.manage',
    'schedule.manage',
    // Limited to KIND_LIMITS below: the AI kinds only.
    'template.author',
    'template.publish',
    'workflow.configure',
    // Limited to GIVES below: the AI roles only.
    'role.grant'
  ],
  // Deciding an approval and accepting a risk are the two acts that carry
  // personal accountability, so they sit on their own role rather than being
  // bundled into an administrative one.
  approver: [
    'record.read',
    'approval.decide',
    'risk.accept',
    'dsr.approve_disclosure'
  ],
  // Contributors may send a section to somebody without an account, as they
  // always could: that is reaching outside, which a trial is refused.
  contributor: ['assessment.answer', 'contact.outside'],
  auditor: ['record.read', 'audit.read', 'audit.export']
};

/**
 * Template kinds an AI governance lead may author, publish and route.
 *
 * Supplier records and equality impact assessments are not only about AI, so
 * a lead holding them also sets how every supplier and equality assessment is
 * approved. That was chosen deliberately: in a public body the AI lead usually
 * owns procurement assurance and the equality duty for systems they bring in,
 * and splitting a kind's workflow between two owners would leave each stage
 * with nobody clearly answerable for it.
 */
export const AI_LEAD_KINDS = [
  'ai_risk',
  'ai_obligations',
  'supplier_record',
  'eia'
] as const;

/** Capabilities that apply per template kind, and which roles hold them for only some kinds. */
const KIND_CAPABILITIES: readonly Capability[] = [
  'template.author',
  'template.publish',
  'workflow.configure'
];
const KIND_LIMITS: Partial<Record<AppRole, readonly string[]>> = {
  ai_governance_lead: AI_LEAD_KINDS
};

/** The roles each part of the governance team works in. */
export const PRIVACY_ROLES = [
  'privacy_admin',
  'privacy_analyst'
] as const satisfies readonly AppRole[];
export const AI_ROLES = [
  'ai_governance_lead',
  'ai_governance'
] as const satisfies readonly AppRole[];

/**
 * Which roles each role may give and remove.
 *
 * An owner, any. A lead, the roles of their own team and no others: the
 * approver, contributor and auditor roles cut across teams, and owner would
 * let a lead make themselves everything, so those stay with owners. Somebody
 * who is both an owner and a lead holds both grants, so gives as an owner.
 */
const GIVES: Partial<Record<AppRole, readonly AppRole[]>> = {
  owner: ROLES,
  privacy_admin: PRIVACY_ROLES,
  ai_governance_lead: AI_ROLES
};

/**
 * Whether these grants may give, or remove, `role` over `entityId` (null for
 * the whole organisation).
 *
 * A grant confined to one entity gives only on that entity: it cannot reach
 * the whole organisation, or another entity, through somebody else.
 */
export function mayGiveRole(
  grants: readonly Grant[],
  role: AppRole,
  entityId: string | null
): boolean {
  return grants.some(
    (g) =>
      holds(g, 'role.grant') &&
      (GIVES[g.role] ?? []).includes(role) &&
      (g.scope === 'organisation' || g.entityId === entityId)
  );
}

/**
 * As `mayGiveRole`, for a role named by a stored record (an approval stage,
 * a task), which may not be one of today's roles at all.
 */
export function mayGiveNamedRole(
  grants: readonly Grant[],
  role: string,
  entityId: string | null
): boolean {
  return (
    (ROLES as readonly string[]).includes(role) &&
    mayGiveRole(grants, role as AppRole, entityId)
  );
}

/** Every role these grants may give somewhere, in the order roles are offered. */
export function givableRoles(grants: readonly Grant[]): AppRole[] {
  return ROLES.filter((role) =>
    grants.some(
      (g) => holds(g, 'role.grant') && (GIVES[g.role] ?? []).includes(role)
    )
  );
}

/**
 * Where these grants may give roles: `null` for the whole organisation and
 * every entity, otherwise the entities they reach.
 */
export function givingEntityIds(grants: readonly Grant[]): string[] | null {
  return scopedEntityIds(grants, 'role.grant');
}

/**
 * One role grant: organisation-wide, or confined to a single legal entity.
 * `trial` marks a grant in a trial organisation, which holds its role's
 * capabilities except those a trial never has. It is read from the
 * organisation's trial record on every request, never from a persona.
 */
export type Grant = (
  | { role: AppRole; scope: 'organisation' }
  | { role: AppRole; scope: 'entity'; entityId: string }
) & { trial?: boolean };

/** Does this one grant carry `capability`, wherever it applies? */
function holds(g: Grant, capability: Capability): boolean {
  if (g.trial && withheldDuringTrial(capability)) return false;
  return ROLE_CAPABILITIES[g.role].includes(capability);
}

/**
 * Whether these grants would hold `capability` but for a trial: what tells a
 * refusal that is about the trial from one that is about the role.
 */
export function withheldByTrial(
  grants: readonly Grant[],
  capability: Capability
): boolean {
  return (
    withheldDuringTrial(capability) &&
    grants.some(
      (g) => g.trial && ROLE_CAPABILITIES[g.role].includes(capability)
    )
  );
}

/**
 * Does this set of grants permit `capability`?
 *
 * When `entityId` is given the question is "on this entity", and an
 * organisation-wide grant satisfies it. When it is omitted the question is
 * "anywhere in the organisation", which an entity grant also satisfies — used
 * for deciding whether to show a section at all, never for authorising a write
 * to a specific record.
 */
export function can(
  grants: readonly Grant[],
  capability: Capability,
  entityId?: string
): boolean {
  return grants.some((g) => {
    if (!holds(g, capability)) return false;
    if (g.scope === 'organisation') return true;
    return entityId === undefined || g.entityId === entityId;
  });
}

/**
 * May this person act on a record that belongs to one entity, or to the whole
 * organisation (null)? `can` with no entity asks whether the capability is
 * held anywhere, which is not enough for a record that binds every entity:
 * that needs the capability across the organisation.
 */
export function canInScope(
  grants: readonly Grant[],
  capability: Capability,
  entityId: string | null
): boolean {
  return entityId
    ? can(grants, capability, entityId)
    : scopedEntityIds(grants, capability) === null;
}

/**
 * May this person add legal entities, rename them and choose the default?
 *
 * An owner over the whole organisation only. Not `entity.manage`, which a
 * privacy admin also holds, and not an owner confined to one entity, who passes
 * `can` for anything not naming an entity: the shape of the organisation is
 * its owners' to change. New organisations are not made here at all — they are
 * Waivern's to approve (`lib/platform.ts`).
 */
export function mayManageEntities(grants: readonly Grant[]): boolean {
  return grants.some((g) => g.role === 'owner' && g.scope === 'organisation');
}

/**
 * May this person take everything the organisation holds out of Govern at
 * once: every entity's records, requesters' personal data, every file?
 *
 * An owner over the whole organisation only, as for the shape of the
 * organisation. No other role sees all of it, so no other role may export it,
 * and an owner confined to one entity sees only that entity.
 */
export function mayExportOrganisation(grants: readonly Grant[]): boolean {
  return grants.some((g) => g.role === 'owner' && g.scope === 'organisation');
}

/**
 * May this person delete this legal entity and everything held for it?
 *
 * An owner whose grant reaches the entity, over the whole organisation or
 * over that entity alone: it is theirs to give up. Or one of the
 * deployment's own operators (`PLATFORM_ADMINS`), who answer for the instance
 * and are sometimes asked to do it for a client; they still act through a
 * membership of the organisation, so the deletion is theirs on the record.
 * Nobody else, whatever else they may manage.
 */
export function mayDeleteEntity(
  grants: readonly Grant[],
  entityId: string,
  platformAdmin: boolean
): boolean {
  return platformAdmin || can(grants, 'entity.delete', entityId);
}

/**
 * May this person choose the AI governance framework the organisation follows?
 *
 * Whoever configures how AI risk is assessed and approved, across the whole
 * organisation: an owner, a privacy administrator, or an AI governance lead.
 * The choice re-files every AI risk and changes which templates are offered,
 * so a grant confined to one entity is not enough, as it is not for appetite.
 */
export function mayChooseAiFramework(grants: readonly Grant[]): boolean {
  return grants.some(
    (g) =>
      g.scope === 'organisation' &&
      canForKind([g], 'workflow.configure', 'ai_risk')
  );
}

/**
 * May this person switch the features of NIST's SI RMF 2.0 draft on or off?
 *
 * Narrower than choosing the framework: an owner or an AI governance lead
 * across the whole organisation, not a privacy administrator. Working to a
 * text NIST may still change is a decision for whoever answers for AI.
 */
export function mayChooseNistEdition(grants: readonly Grant[]): boolean {
  return mayChooseAiFramework(
    grants.filter((g) => g.role === 'owner' || g.role === 'ai_governance_lead')
  );
}

/**
 * Whether these grants may publish or withdraw a freedom of information web
 * form: as for data protection forms, somebody who handles the requests and
 * configures the whole organisation.
 */
export function mayConfigureInformationRequests(
  grants: readonly Grant[]
): boolean {
  return grants.some(
    (g) =>
      g.scope === 'organisation' &&
      holds(g, 'foi.handle') &&
      holds(g, 'workflow.configure')
  );
}

/**
 * May this person change how data subject requests are handled across the
 * organisation: which law new requests follow, and how many objections send
 * an LIA back for review?
 *
 * Somebody who both handles requests and configures the organisation's
 * workflows, across the whole organisation: an owner or a privacy
 * administrator. These settings apply to every entity, so a grant confined to
 * one entity is not enough.
 */
export function mayConfigureRequests(grants: readonly Grant[]): boolean {
  return grants.some(
    (g) =>
      g.scope === 'organisation' &&
      holds(g, 'dsr.handle') &&
      holds(g, 'workflow.configure')
  );
}

/**
 * May this person set the Consent Analyser and its API token?
 *
 * Somebody who configures the whole organisation: an owner or a privacy
 * administrator with an organisation-wide grant. The token spends its owner's
 * scan credits, so it is not for a grant confined to one entity.
 */
export function mayConfigureAnalyser(grants: readonly Grant[]): boolean {
  return grants.some(
    (g) => g.scope === 'organisation' && holds(g, 'workflow.configure')
  );
}

/**
 * May this person record where the organisation stands against NIST AI RMF?
 *
 * The people who do and direct AI governance — AI governance, its lead, a
 * privacy administrator or an owner — across the whole organisation, since a
 * profile speaks for all of it. Everyone who can read records can see it.
 */
export function mayEditAiProfile(grants: readonly Grant[]): boolean {
  const roles: readonly AppRole[] = [
    'owner',
    'privacy_admin',
    'ai_governance_lead',
    'ai_governance'
  ];
  return grants.some(
    (g) => g.scope === 'organisation' && roles.includes(g.role)
  );
}

/**
 * May somebody holding `roles` decide an approval stage that names `requiredRole`?
 *
 * The stage's own role, or an owner. Owners hold every capability, and the
 * workflows screen and the help have always counted them as eligible for every
 * gate; the decision itself checked only the named role, so an owner was shown
 * as an approver and then refused.
 */
export function mayDecideStage(
  roles: readonly string[],
  requiredRole: string
): boolean {
  return actingAs(roles).includes(requiredRole) || roles.includes('owner');
}

/**
 * Roles that also stand in for another wherever a stage or task names it. An
 * AI governance lead is an AI governance reviewer with more rights, so the AI
 * review stages and their tasks are theirs too, without a second grant.
 */
const ALSO_ACTS_AS: Partial<Record<AppRole, readonly AppRole[]>> = {
  ai_governance_lead: ['ai_governance']
};

/** The roles held, plus any they stand in for. */
export function actingAs(roles: readonly string[]): string[] {
  return [
    ...new Set(roles.flatMap((r) => [r, ...(ALSO_ACTS_AS[r as AppRole] ?? [])]))
  ];
}

/** Grants widened the same way, keeping each one's scope. */
export function actingGrants(grants: readonly Grant[]): Grant[] {
  return grants.flatMap((g) => [
    g,
    ...(ALSO_ACTS_AS[g.role] ?? []).map((role) => ({ ...g, role }))
  ]);
}

/** Roles held on one entity: its own grants and the organisation-wide ones. */
export function rolesOn(
  grants: readonly Grant[],
  entityId: string | null
): AppRole[] {
  return grants
    .filter((g) => g.scope === 'organisation' || g.entityId === entityId)
    .map((g) => g.role);
}

/**
 * Which template kinds `capability` reaches: `null` for every kind, otherwise
 * the kinds listed (possibly none).
 *
 * `can` still answers "anywhere at all", which is what decides whether the
 * templates and workflows screens are shown. This answers the narrower
 * question every write has to ask: on this kind?
 */
export function kindsFor(
  grants: readonly Grant[],
  capability: Capability
): string[] | null {
  const holding = grants.filter((g) => holds(g, capability));
  if (!KIND_CAPABILITIES.includes(capability))
    return holding.length > 0 ? null : [];
  if (holding.some((g) => !KIND_LIMITS[g.role])) return null;
  return [...new Set(holding.flatMap((g) => KIND_LIMITS[g.role] ?? []))];
}

/** Does `capability` reach template kind `kind`? */
export function canForKind(
  grants: readonly Grant[],
  capability: Capability,
  kind: string
): boolean {
  const kinds = kindsFor(grants, capability);
  return kinds === null || kinds.includes(kind);
}

/** Entities the grants reach for a capability; `null` means every entity. */
export function scopedEntityIds(
  grants: readonly Grant[],
  capability: Capability
): string[] | null {
  const relevant = grants.filter((g) => holds(g, capability));
  if (relevant.some((g) => g.scope === 'organisation')) return null;
  return [
    ...new Set(
      relevant.flatMap((g) => (g.scope === 'entity' ? [g.entityId] : []))
    )
  ];
}

export function capabilitiesFor(role: AppRole): readonly Capability[] {
  return ROLE_CAPABILITIES[role];
}

/**
 * Whether this person may import records from another platform: an owner or
 * privacy administrator, who configures the whole organisation. An import
 * reaches every register it writes to, so a grant for one entity is not
 * enough.
 */
export function mayImport(grants: readonly Grant[]): boolean {
  return grants.some(
    (g) =>
      g.scope === 'organisation' &&
      holds(g, 'workflow.configure') &&
      holds(g, 'file.upload')
  );
}
