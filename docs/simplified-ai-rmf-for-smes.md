# Simplified AI RMF for SMEs: Starter and Basic GRC competence levels

Dec 14, 2026 ·Waivern Limited

## Purpose and scope

This framework gives US small and medium-sized enterprises (SMEs) a credible way into AI governance. It has two entry levels, both traceable to the NIST AI Risk Management Framework (AI RMF 1.0, NIST AI 100-1): **Starter** and **Basic GRC competence**. A third level, **AI Governance Expert**, is the full AI RMF and its Playbook, and is out of scope here except for the triggers that lead to it.

**Who it is for.** Organizations of roughly 10–500 people that are not subject to sector-specific AI or model-risk regulation (for example, banking model-risk guidance or FDA device rules). They mainly buy and use AI: general-purpose assistants, AI features inside SaaS tools, and vendor-supplied models. They do not train or fine-tune models.

**What "unregulated" does not mean.** Laws that apply regardless of sector still cover AI use. Examples include the FTC Act on unfair or deceptive practices, federal anti-discrimination law (for example Title VII in hiring), state privacy laws such as the CCPA, and state or local AI-specific rules such as Colorado's AI Act and New York City's automated hiring-tool rule. Both levels include a legal-awareness step for this reason.

**How to use this document.**

* Practitioners use it to scope an engagement, set expectations with leadership and justify what is in and out of scope.  
* SME owners use the Starter sections as a working checklist.  
* The crosswalk section links every control to its AI RMF subcategory, so a reviewer can check alignment.

This document is a tailored implementation of the AI RMF. It is not a NIST publication, it is not endorsed by NIST, and it is not legal advice.

## Design principles

Five principles keep the simplification defensible.

1. **Tailor, don't depart.** All four AI RMF functions (Govern, Map, Measure, Manage) are present at every level. What changes is how many subcategories apply and how deep each one goes. The AI RMF describes itself as voluntary, flexible and adaptable to an organization's size and resources, and this framework uses that flexibility.  
2. **Deferred, not dropped.** Every AI RMF subcategory not in a level is listed as deferred, with the trigger that brings it into scope. Nothing is silently omitted.  
3. **Built for buyers and users.** Controls assume the organization acquires and uses AI rather than building it. Technical testing is replaced by questions to vendors, output spot-checks and human oversight. Building or fine-tuning a model is an escalation trigger.  
4. **Proportionate to impact.** Each AI system gets a risk tier. Low-risk uses carry light obligations. High-risk uses get more controls, or are escalated or stopped.  
5. **Evidence over prose.** Each control produces a small, dated record: a register entry, a signed approval or a review note. A reviewer should be able to check that a control ran without interviewing anyone.

## The three levels at a glance

Starter has 10 controls touching 27 of the 72 AI RMF subcategories, many of them partially. Basic GRC competence adds 10 controls and fully covers 42\. AI Governance Expert covers the full framework.

|  | Starter | Basic GRC competence | AI Governance Expert |
| :---- | :---- | :---- | :---- |
| Typical organization | Uses AI tools informally; no risk or compliance function, or one doing any kind of AI governance for the very first time | Has someone doing risk, compliance, IT security or privacy, even part-time | Builds or fine-tunes AI, or AI makes consequential decisions at scale |
| Who runs it | Named AI owner (often COO, ops lead or IT lead), about 2–4 hours a month | AI governance lead with GRC skills, about 1–2 days a month, plus a small review group | Dedicated AI governance function with technical evaluation skills |
| Controls | 10 | 20 (Starter's 10 plus 10 more) | Full AI RMF and Playbook |
| AI RMF subcategories covered | 27 of 72 (14 partially) | 42 of 72 | 72 of 72 |
| How risk is assessed | Five-question triage into three tiers | Risk-tolerance statement, scored assessment, documented treatment | Quantitative and technical evaluation (TEVV), bias and robustness testing |
| Key records | Register, AI use policy, approvals log, incident log | Plus risk assessments, vendor files, monitoring plans, training records, a profile | Plus test reports, model documentation, independent assessment |
| Time to stand up | 4–6 weeks | 3–6 months after Starter | 12 months or more |
| Review rhythm | Quarterly review, annual reset | Monthly working group, quarterly report to leadership, annual audit | Continuous monitoring and formal assurance |

The crosswalk section gives the mapping for every subcategory.

## Starter level: the 10 controls

Starter answers four questions: who is accountable, what AI we use, how risky each use is, and what we do about it. Each control below gives its purpose, the minimum actions and the evidence that proves it ran.

### S1. Accountable AI owner

**Purpose:** one person answers for AI use, and leadership has formally backed them.

* Name an AI owner with authority to approve or decline AI use. This is usually the COO, head of operations or IT lead.  
* Name a deputy for when the owner is away.  
* The CEO or owner-manager signs a one-page mandate. It states that AI use requires approval and that the AI owner decides.

**Evidence:** a signed mandate naming the owner and deputy, with the date.

### S2. Legal and obligations check

**Purpose:** know which existing laws and contracts already govern AI use.

* Complete the obligations checklist (Appendix D) once, ideally with outside counsel for 1–2 hours.  
* Cover: privacy laws in each state where customers or staff live; employment law for any AI used in hiring or HR; FTC rules on marketing claims and on deceptive or unfair practices; customer contracts that restrict data use or require disclosure; insurance policy terms.  
* Flag any use in a "consequential decision" area (employment, credit, housing, insurance, education, health care, legal services). These automatically become Tier 3 (S5).

**Evidence:** a completed checklist with the date, and who reviewed it.

### S3. AI use policy and staff briefing

**Purpose:** staff know what is allowed before they use AI.

* Adopt a 1–2 page AI use policy (outline in Appendix C). It covers approved tools, prohibited data inputs, human review of outputs, disclosure, and how to request a new tool.  
* Brief all staff in 30 minutes and collect acknowledgements.  
* New joiners acknowledge the policy during onboarding.

**Evidence:** the policy with version and date, and an acknowledgement list.

### S4. AI register

**Purpose:** a complete list of AI systems in use, including AI features inside existing software.

* Build the register from a staff survey, a review of software and SaaS subscriptions, and expense and credit-card records ("shadow AI" sweep).  
* Record the minimum fields in Appendix A for each system: purpose, owner, vendor, data used, who is affected, tier and status.  
* Every new tool or AI feature enters the register through intake before use.

**Evidence:** the register, with a last-reviewed date.

### S5. Risk triage

**Purpose:** sort each system into a tier so effort goes where harm is possible.

* Answer the five triage questions (Appendix B) for each register entry. Record expected benefits alongside the risks.  
* Assign a tier:  
  * **Tier 1 (low):** internal productivity use, no personal or confidential data, a human reviews all output.  
  * **Tier 2 (medium):** personal or confidential data, customer-facing output, or material reliance on output.  
  * **Tier 3 (high):** influences a consequential decision about a person, acts without human review, or operates in a regulated activity.  
* Tier 3 at Starter means: do not deploy until the Basic GRC controls for that system are in place, or until a practitioner has reviewed it.

**Evidence:** triage answers and tier recorded in the register.

### S6. Vendor check

**Purpose:** understand what the vendor does with your data and what it promises.

* For Tier 2 and Tier 3 systems, ask the vendor the core questions (Appendix E): data use for training, retention, security certifications, subprocessors, known limitations, incident notification.  
* Prefer business or enterprise plans that exclude your data from model training.  
* Re-check when the vendor's terms change or at the annual reset.

**Evidence:** vendor answers or documentation, with the date, filed against the register entry.

### S7. Approval decision

**Purpose:** a recorded yes, no or yes-with-conditions before an AI system is used.

* Tier 1: the AI owner approves, which may be pre-approved in the policy's approved-tools list.  
* Tier 2: the AI owner approves with written conditions, such as data limits or review steps.  
* Tier 3: the AI owner plus the CEO or owner-manager approve, after the escalation in S5.  
* Record any accepted residual risk in one or two sentences.

**Evidence:** an entry in the approvals log: system, decision, conditions, accepted risk, approver and date.

### S8. Human review of outputs

**Purpose:** a person stays responsible for anything AI produces that leaves the building or affects someone.

* For each Tier 2 and Tier 3 system, name who reviews outputs and what they check before use.  
* Spot-check a sample of outputs quarterly for errors, inappropriate content or drift. For example, check 10 outputs per system.

**Evidence:** reviewer named in the register, and spot-check notes from the quarterly review.

### S9. Incidents and switch-off

**Purpose:** problems get reported, and any system can be stopped quickly.

* Give staff and customers one channel to report AI problems, such as a mailbox or form.  
* Record who can suspend each system and how. This can be revoking access, disabling a feature or cancelling a subscription.  
* Log each incident: what happened, the impact, the action taken and the lesson learned. Notify affected parties where law or contract requires.

**Evidence:** the incident log, and a suspension method recorded per system.

### S10. Periodic review

**Purpose:** the system above stays current.

* Hold a quarterly one-hour review and an annual reset (see working cadence).  
* Record the decisions made.

**Evidence:** dated review notes.

## Starter level: roles and records

Starter needs three core roles (sponsor, AI owner, system owners) and six records, kept in one shared folder. No new committee or software is needed.

### Roles

| Role | Who | Responsibilities | Time |
| :---- | :---- | :---- | :---- |
| Executive sponsor | CEO or owner-manager | Signs the mandate (S1), co-approves Tier 3 uses (S7), attends the annual reset | About 4 hours a year |
| AI owner (plus deputy) | COO, operations lead or IT lead | Runs intake, triage, vendor checks and approvals; keeps the register; leads the quarterly review | About 2–4 hours a month |
| System owner | The business lead who uses each Tier 2 or Tier 3 system | Applies conditions, names reviewers, does spot-checks, reports incidents | About 1 hour a quarter per system |
| All staff | Everyone | Follow the policy, request new tools through intake, report problems | Policy briefing, then as needed |
| External practitioner (optional) | Outside AI governance or GRC adviser | Stand-up support, Tier 3 reviews, annual reset facilitation | Engagement-based |

### Records

| Record | Format | Owner | Updated |
| :---- | :---- | :---- | :---- |
| Mandate | 1-page signed document | Executive sponsor | Annually, or on change of AI owner |
| AI use policy and acknowledgements | 1–2 page document plus a sign-off list | AI owner | Annually; acknowledgements at onboarding |
| Obligations checklist | Checklist (Appendix D) | AI owner | Annually, or when entering a new state or use area |
| AI register (including triage and vendor checks) | One spreadsheet, one row per system (Appendix A) | AI owner | At every intake; reviewed quarterly |
| Approvals log | A tab in the register | AI owner | At every decision |
| Incident log and review notes | A tab in the register plus dated notes | AI owner | At every incident; notes quarterly |

Keep the register and logs in one spreadsheet with tabs (Register, Approvals, Incidents, Reviews). Restrict editing to the AI owner and deputy, and keep version history switched on. Version history gives a simple audit trail without extra tools.

## Starter level: working cadence

Starter takes about six weeks to set up. After that it runs on two event-driven processes, a quarterly one-hour review and an annual half-day reset.

### Set-up plan (weeks 1–6)

| Week | Activities | Output |
| :---- | :---- | :---- |
| 1 | Sponsor briefing; appoint AI owner and deputy; sign mandate | S1 complete |
| 1–2 | Shadow-AI sweep (staff survey, SaaS and expense review); draft register | Draft register (S4) |
| 2–3 | Obligations checklist, with counsel if possible; draft AI use policy | S2 complete; draft policy |
| 3–4 | Triage every register entry; send vendor questions for Tier 2 and Tier 3 systems | Tiers assigned (S5); vendor requests out (S6) |
| 4–5 | Approval decisions for existing systems, including any to stop or restrict; name reviewers and switch-off methods | Approvals log (S7); S8 and S9 set up |
| 5–6 | Publish policy; 30-minute staff briefing; open problem-reporting channel; hold first review | S3 complete; S10 baseline |

### Ongoing rhythm

| Trigger or frequency | Activity | Who | Time target |
| :---- | :---- | :---- | :---- |
| New tool or AI feature requested | Intake: register entry, triage, vendor check if Tier 2 or 3, decision | AI owner | Decision within 5 working days (Tier 1 can be same day) |
| AI incident or complaint reported | Log; suspend if harm is ongoing; notify where required; record lesson | AI owner and system owner | Acknowledge within 1 working day |
| Vendor announces material change (new terms, new AI feature, data-use change) | Re-triage and re-check the vendor | AI owner | Within 30 days |
| Quarterly | One-hour review (agenda below) | AI owner, deputy, system owners | 1 hour |
| Annually | Half-day reset (agenda below) | Executive sponsor, AI owner, optional practitioner | Half day |

### Quarterly review agenda (1 hour)

1. Register: anything new, changed or retired? Run a quick shadow-AI check, such as new subscriptions or expense lines.  
2. Spot-check results from system owners (S8).  
3. Incidents and complaints since the last review, and the status of follow-up actions.  
4. Vendor changes affecting Tier 2 or Tier 3 systems.  
5. Escalation check: has any trigger for Basic GRC competence been met?  
6. Decisions and actions, recorded in dated notes.

### Annual reset agenda (half day)

1. Refresh the obligations checklist for new laws, new states and new use areas.  
2. Re-triage every register entry and re-confirm all approvals.  
3. Update the AI use policy; staff re-acknowledge it.  
4. Re-run the vendor check for Tier 2 and Tier 3 systems.  
5. Review the year's incidents for patterns.  
6. Decide whether to move to Basic GRC competence, and re-sign the mandate.

## Basic GRC competence level: 10 added controls

Basic GRC competence keeps all 10 Starter controls and adds 10 more. Together they turn ad hoc decisions into a repeatable risk-management process run by someone with general governance, risk and compliance skills. No AI-technical testing is required. Several Starter controls also deepen, as noted below.

### B1. Risk appetite and tiering policy

**Purpose:** decisions follow a stated tolerance, not individual judgment alone.

* Leadership approves a short AI risk-appetite statement. It names harms the organization will not accept, such as unreviewed automated decisions about individuals, or confidential data in consumer AI tools, and harms it will accept with controls.  
* Formalize the S5 tiering criteria into a documented policy, with the minimum controls each tier requires.  
* Link the policy to any existing enterprise risk register.

**Evidence:** an approved appetite statement and tiering policy.

### B2. Governance group and defined roles

**Purpose:** decisions get more than one perspective, and human oversight roles are explicit.

* Form an AI review group of 3–5 people, for example the AI governance lead, IT or security, HR or legal, and one business lead.  
* Write a RACI for intake, assessment, approval, monitoring and incidents.  
* For each Tier 2 and Tier 3 system, document the human-oversight design: who reviews, at what point, with what authority to override, and what they must not delegate to the AI.  
* Leadership states that raising AI concerns is expected and protected.

**Evidence:** group terms of reference, the RACI, and an oversight description per system.

### B3. Structured risk and impact assessment

**Purpose:** replace five-question triage with a scored assessment for Tier 2 and Tier 3 systems.

* Use a standard template. It covers intended purpose and business value, affected people, likelihood and severity of harms against the seven AI RMF trustworthiness characteristics (as a checklist), non-AI alternatives, and the treatment chosen for each risk: mitigate, transfer, avoid or accept.  
* Prioritize treatments by risk score.  
* The review group approves Tier 3 assessments.

**Evidence:** completed assessment per system, with sign-off.

### B4. Third-party due diligence and contingency

**Purpose:** vendor risk is managed in the same way as other supplier risk.

* Extend the S6 questions to a full due-diligence questionnaire for Tier 2 and Tier 3 vendors. Review SOC 2 or ISO 27001 reports, AI-specific terms, indemnities and model-change notification.  
* Agree contract terms where possible: no training on your data, incident notification within an agreed time, audit or information rights.  
* Write a contingency plan per critical system: what happens if the vendor fails, changes the model or withdraws the feature.

**Evidence:** due-diligence file and contingency plan per system.

### B5. Role-based training

**Purpose:** people can use AI competently, not just within the rules.

* Keep the all-staff briefing as an annual refresher.  
* Add role-based training for system owners and reviewers. It covers the system's known limitations, how to spot errors, and when to escalate.  
* Give the AI governance lead structured training in AI risk, for example an AI RMF course or recognized certification.

**Evidence:** training records by role.

### B6. Transparency and notices

**Purpose:** people affected by AI know it is being used.

* Decide where you disclose AI use: customer communications, chatbots, job applicants and employees.  
* Update privacy notices and terms where AI processes personal data.  
* Record what each Tier 2 and Tier 3 system's vendor discloses about how it works and its limitations.

**Evidence:** disclosure decisions per system, and updated notices.

### B7. Monitoring plan per system

**Purpose:** catch performance problems and misuse after go-live.

* For each Tier 2 and Tier 3 system, define 2–4 simple indicators. Examples: error rate found in spot-checks, complaints, override rate, usage volume, and cost.  
* Set thresholds that trigger review or suspension.  
* System owners report indicators monthly to the review group.

**Evidence:** a monitoring plan per system, and monthly indicator records.

### B8. Feedback, complaints and appeal

**Purpose:** people affected by AI can raise problems and, where decisions affect them, ask for human review.

* Extend the S9 channel to a tracked process with response times.  
* For any AI-assisted decision about an individual, offer a route to human review and correction.  
* Feed themes from complaints into the quarterly report.

**Evidence:** complaints log with outcomes, and the appeal route documented per relevant system.

### B9. Incident management and communication

**Purpose:** AI incidents are handled through the organization's normal incident process.

* Add AI incident types (harmful output, data leakage through AI tools, vendor model change, discriminatory outcome) to the existing incident or security response plan.  
* Define severity levels and who must be told: leadership, affected people, customers, regulators and insurers.  
* Run a post-incident review for every significant incident.

**Evidence:** an updated incident plan, plus incident records and reviews.

### B10. Change and retirement

**Purpose:** AI systems are re-assessed when they change, and retired safely.

* A material change triggers re-assessment. Examples: a new use case, new data, a new user group, or a vendor model upgrade.  
* At retirement: remove access, confirm data deletion with the vendor, update the register, and keep records according to the retention policy.

**Evidence:** change records and retirement checklists.

### How Starter controls deepen at this level

* **S4 register** gains fields for business value, risk score, monitoring status and next review date.  
* **S7 approvals** move from the AI owner alone to the review group for Tier 2 and Tier 3\.  
* **S8 human review** becomes the documented oversight design in B2.  
* **S10 review** becomes the monthly and quarterly rhythm in the cadence section, plus an annual self-assessment against a current and target profile.

## Basic GRC competence level: structure

This level adds a named AI governance lead, a small review group, and a document set that fits into existing GRC processes rather than running beside them.

### Roles

| Role | Who | Responsibilities | Time |
| :---- | :---- | :---- | :---- |
| Executive sponsor | CEO or a C-level executive | Approves risk appetite (B1); receives the quarterly report; approves Tier 3 uses with the review group | About 1 hour a quarter, plus the annual review |
| AI governance lead | Risk, compliance, security or privacy lead (can be fractional or external) | Owns the framework; chairs the review group; runs assessments; prepares reporting | About 1–2 days a month |
| AI review group | 3–5 people: governance lead, IT or security, HR or legal, one business lead | Approves Tier 2 and Tier 3 systems; reviews monitoring and incidents; signs off assessments | 1 hour a month |
| System owners | Business lead per Tier 2 or Tier 3 system | Oversight design, monitoring indicators, spot-checks, first-line incident handling | About 2 hours a month per system |
| Reviewers and operators | Staff who check outputs | Apply oversight steps; escalate problems | Built into their work |
| External practitioner | AI governance specialist | Annual independent review; Tier 3 support; escalation to the Expert level | Engagement-based |

### Document set

| Document | Contents | Approved by |
| :---- | :---- | :---- |
| AI governance policy | Scope, roles and RACI, risk appetite, tiering criteria, minimum controls per tier | Executive sponsor |
| AI use policy | Starter policy, updated for role-based rules | AI governance lead |
| AI register | Starter fields plus value, risk score, monitoring status and next review date | AI governance lead |
| Risk and impact assessments | One per Tier 2 or Tier 3 system (B3) | Review group |
| Vendor files | Due diligence, contract terms, contingency plan (B4) | AI governance lead |
| Monitoring plans and indicator records | One per Tier 2 or Tier 3 system (B7) | System owner |
| Incident plan addendum | AI incident types, severities and notification rules (B9) | Incident or security lead |
| Training records | By role (B5) | HR or AI governance lead |
| Quarterly report | Register changes, risk heat-map, incidents, indicator exceptions, actions | Review group, to the executive sponsor |
| Current and target profile | Self-assessment against the AI RMF subcategories in scope, with gaps and a plan | Executive sponsor, annually |

### Integration with existing GRC

* Add AI risks to the enterprise risk register, rather than keeping a separate AI risk list.  
* Run AI vendor due diligence inside the existing procurement and vendor-risk process.  
* Treat AI incidents as one category within the existing incident response plan.  
* Where the organization already holds SOC 2 or ISO 27001, map AI controls to existing control IDs to reuse evidence.

## Basic GRC competence level: working cadence

The step up from Starter takes three to six months. After that, this level runs on a monthly review group meeting, a quarterly report to leadership and an annual self-assessment with an independent review.

### Transition plan (months 1–6 after Starter)

| Month | Activities | Output |
| :---- | :---- | :---- |
| 1 | Appoint AI governance lead; form review group; draft RACI | B2 structure in place |
| 1–2 | Draft and approve risk appetite and tiering policy; consolidate into the AI governance policy | B1 complete |
| 2–3 | Structured assessments for all Tier 3 systems, then Tier 2 | B3 assessments |
| 2–4 | Vendor due diligence and contingency plans for Tier 2 and Tier 3 vendors; contract renegotiation where possible | B4 files |
| 3–4 | Monitoring plans and indicators; complaints and appeal routes; incident plan addendum | B7, B8 and B9 in place |
| 4–5 | Role-based training; disclosure decisions and notice updates | B5 and B6 complete |
| 5–6 | Change and retirement procedure; first quarterly report; baseline current and target profile | B10 complete; first report |

### Ongoing rhythm

| Trigger or frequency | Activity | Who | Time target |
| :---- | :---- | :---- | :---- |
| New system or material change | Intake, triage; structured assessment for Tier 2 or Tier 3; review group decision | Governance lead, review group | Tier 1: 5 working days. Tier 2: 15 working days. Tier 3: next review group meeting |
| Indicator breaches a threshold | Investigate; suspend if needed; report to review group | System owner, governance lead | Within 2 working days |
| AI incident | Run the incident plan; notify as required; post-incident review | Incident lead, governance lead | By severity, per incident plan |
| Monthly | Review group meeting (agenda below) | Review group | 1 hour |
| Quarterly | Report to executive sponsor; spot-check sample; shadow-AI sweep | Governance lead | Report within 10 working days of quarter end |
| Annually | Self-assessment against the current and target profile; policy refresh; re-assessment of Tier 2 and Tier 3 systems; training refresher; independent review | Governance lead, executive sponsor, external practitioner | Within one quarter |

### Monthly review group agenda (1 hour)

1. Intake decisions pending; approve or decline.  
2. Monitoring indicators and exceptions by system.  
3. Incidents, complaints and appeals since the last meeting.  
4. Vendor and regulatory changes.  
5. Action log review.

### Quarterly report to leadership (2–3 pages)

1. Register summary: number of systems by tier; additions and retirements.  
2. Risk heat-map of Tier 2 and Tier 3 systems, with movements.  
3. Incidents and complaints, with themes.  
4. Overdue actions and accepted risks requiring sponsor attention.  
5. Escalation check against AI Governance Expert triggers.

### Annual cycle

1. Self-assess each in-scope AI RMF subcategory as not started, partial or achieved (current profile). Compare to the target profile.  
2. Refresh the obligations checklist and the policies.  
3. Re-assess every Tier 2 and Tier 3 system.  
4. Commission a light independent review by an external practitioner of a sample of controls and evidence.  
5. Agree next year's improvement plan with the executive sponsor.

## Escalation triggers

An organization moves up a level when any single trigger is met. A trigger can apply to the whole organization or to one system. For one system, only that system takes the higher level's controls.

### Starter to Basic GRC competence

| Trigger | Scope |
| :---- | :---- |
| Any Tier 3 system in use or planned | That system immediately; the organization within 6 months |
| Three or more Tier 2 systems in use | Organization |
| AI used in hiring, promotion, performance management or termination | That system |
| A customer, investor, insurer or partner asks for evidence of AI governance or AI RMF alignment | Organization |
| An AI incident causing harm to a customer or employee, or a reportable data incident | Organization |
| Headcount above about 100, or a formal risk or compliance function exists | Organization |
| Operating in a state with AI-specific obligations relevant to its use | That system |

### Basic GRC competence to AI Governance Expert

| Trigger | Scope |
| :---- | :---- |
| The organization builds, trains or fine-tunes models, or builds retrieval or agent systems on its own data that act for customers | That system |
| AI makes or substantially drives consequential decisions about individuals at scale, such as credit, insurance, housing, employment or health | That system |
| AI products or AI features are sold to customers | Organization |
| AI agents take actions without human review: sending, paying or changing records | That system |
| A bias or fairness audit is required by law or contract | That system |
| The organization becomes subject to sector regulation, such as financial services, health care or federal contracting with AI clauses | Organization |

The Expert level adds the technical testing (TEVV) and measurement subcategories listed in the deferred section.

## Crosswalk to NIST AI RMF subcategories

The two levels together cover 42 of the 72 AI RMF subcategories. Starter addresses 27 of them, 13 fully and 14 partially. Basic GRC competence completes all 42\. "Partial" means the subcategory's intent is met in a simplified form that a reviewer should not treat as full achievement.

| Subcategory | Requirement (abridged) | Starter | Basic GRC competence |
| :---- | :---- | :---- | :---- |
| GOVERN 1.1 | Legal and regulatory requirements understood and managed | S2 | S2, annual refresh |
| GOVERN 1.2 | Trustworthy AI characteristics in policies | S3 | B1, S3 |
| GOVERN 1.3 | Risk-management level set by risk tolerance | S5 (partial) | B1 |
| GOVERN 1.4 | Risk-management process set out in transparent policies | — | B1, B2 |
| GOVERN 1.5 | Ongoing monitoring and periodic review planned | S10 | Cadence, B7 |
| GOVERN 1.6 | AI system inventory | S4 | S4 (extended) |
| GOVERN 1.7 | Safe decommissioning | — | B10 |
| GOVERN 2.1 | Roles and responsibilities documented | S1 | B2 |
| GOVERN 2.2 | AI risk-management training | S3 (partial) | B5 |
| GOVERN 2.3 | Executive leadership responsible for AI risk decisions | S1, S7 | B1, quarterly report |
| GOVERN 3.2 | Roles for human-AI configurations and oversight | S8 (partial) | B2 |
| GOVERN 4.1 | Critical-thinking, safety-first culture | — | B2 |
| GOVERN 4.2 | Risks and impacts documented and communicated | S5 (partial) | B3 |
| GOVERN 5.1 | Feedback from outside the organization collected | S9 (partial) | B8 |
| GOVERN 5.2 | Feedback built into system design and decisions | — | B8 |
| GOVERN 6.1 | Third-party AI risk policies | S6 | B4 |
| GOVERN 6.2 | Contingency plans for third-party failures | — | B4 |
| MAP 1.1 | Intended purpose and context documented | S4, S5 | B3 |
| MAP 1.3 | Organization's mission and goals for AI documented | — | B3 |
| MAP 1.4 | Business value defined | — | B3, S4 (extended) |
| MAP 1.5 | Organizational risk tolerances set | — | B1 |
| MAP 3.1 | Potential benefits examined | S5 | B3 |
| MAP 3.2 | Potential costs, including non-monetary, examined | S5 | B3 |
| MAP 3.4 | Operator and practitioner proficiency | — | B5 |
| MAP 3.5 | Human oversight processes defined | S8 (partial) | B2 |
| MAP 4.1 | Legal and technology risks of components mapped, including third-party | S6 (partial) | B4 |
| MAP 4.2 | Internal risk controls for components identified | — | B4 |
| MAP 5.1 | Likelihood and size of impacts identified | S5 (partial) | B3 |
| MEASURE 1.1 | Methods and measures chosen for significant risks | — | B7 |
| MEASURE 2.4 | Behaviour monitored in production | S8 (partial) | B7 |
| MEASURE 2.8 | Transparency and accountability risks examined | — | B6 |
| MEASURE 3.3 | Feedback processes for end users and affected people | S9 (partial) | B8 |
| MANAGE 1.1 | Decide whether the system meets its purpose and should proceed | S7 | S7 (review group) |
| MANAGE 1.2 | Risk treatment prioritized | — | B3 |
| MANAGE 1.3 | Responses to high-priority risks planned | S7 (partial) | B3 |
| MANAGE 1.4 | Residual risks documented | S7 | B3 |
| MANAGE 2.1 | Resources and non-AI alternatives considered | — | B3 |
| MANAGE 2.4 | Ways to override, disengage or switch off systems | S9 | B9, B7 thresholds |
| MANAGE 3.1 | Third-party risks monitored | S6 (partial) | B4 |
| MANAGE 4.1 | Post-deployment monitoring, appeal and decommissioning plans | S9 (partial) | B7, B8, B10 |
| MANAGE 4.2 | Continual improvement built in | — | Annual cycle |
| MANAGE 4.3 | Incidents and errors communicated | S9 (partial) | B9 |

Subcategory wording is abridged. Practitioners should check the full text in NIST AI 100-1 and the AI RMF Playbook.

## Deferred to AI Governance Expert level

The remaining 30 subcategories are deferred, not dropped. Most assume the organization builds AI or can test models technically. Each comes into scope when an Expert-level trigger is met.

| Subcategory | Topic (abridged) | Why deferred for buy-and-use SMEs |
| :---- | :---- | :---- |
| GOVERN 3.1 | Diverse, interdisciplinary decision-making teams | Needs a team size SMEs rarely have; B2's review group is a proportionate substitute |
| GOVERN 4.3 | Testing, incident identification and information-sharing practices | Mostly about sharing across the industry and testing practices for developers |
| MAP 1.2 | Interdisciplinary AI actors and expertise | Developer and team composition |
| MAP 1.6 | System requirements gathered from stakeholders | Design-stage activity for builders |
| MAP 2.1 | Tasks and methods defined | Model design |
| MAP 2.2 | Knowledge limits and oversight information documented | Developer documentation; buyers rely on vendor disclosure (B6) |
| MAP 2.3 | Scientific integrity and testing considerations | Model development |
| MAP 3.3 | Targeted application scope | Design-stage scoping |
| MAP 5.2 | Regular engagement with relevant AI actors | Structured stakeholder engagement programme |
| MEASURE 1.2 | Appropriateness of metrics regularly assessed | Requires a measurement programme |
| MEASURE 1.3 | Internal or independent assessors | Formal assurance function |
| MEASURE 2.1 | Test sets, metrics and tool details documented | Technical testing |
| MEASURE 2.2 | Evaluations with human subjects | Research-style evaluation |
| MEASURE 2.3 | Performance shown in deployment-like conditions | Technical testing |
| MEASURE 2.5 | Validity and reliability shown | Technical testing |
| MEASURE 2.6 | Safety risks evaluated | Technical testing |
| MEASURE 2.7 | Security and resilience evaluated | AI-specific security testing, such as adversarial testing |
| MEASURE 2.9 | Model explained and interpreted | Needs model access and specialist skills |
| MEASURE 2.10 | Privacy risk examined | Model-level privacy testing; organizational privacy compliance is covered under S2 and B6 |
| MEASURE 2.11 | Fairness and bias evaluated | Statistical bias testing; becomes mandatory via trigger when AI affects individuals at scale or law requires it |
| MEASURE 2.12 | Environmental impact assessed | Low materiality for most buyers |
| MEASURE 2.13 | Effectiveness of testing metrics evaluated | Depends on a testing programme |
| MEASURE 3.1 | Approaches to track emerging risks | Formal risk-tracking methods |
| MEASURE 3.2 | Tracking risks that are hard to measure | Formal risk-tracking methods |
| MEASURE 4.1 | Measurement linked to deployment context | Measurement programme |
| MEASURE 4.2 | Measurement results validated by experts | Measurement programme |
| MEASURE 4.3 | Performance changes identified and recorded | Partly met by B7 indicators; full version needs trend measurement |
| MANAGE 2.2 | Ways to sustain the value of deployed systems | Lifecycle value management |
| MANAGE 2.3 | Procedures for previously unknown risks | Partly met by B9; full version needs dedicated procedures |
| MANAGE 3.2 | Pre-trained models monitored | Applies when the organization fine-tunes or builds on pre-trained models |

MEASURE 4.3 and MANAGE 2.3 are partly met by lower-level controls. Claim them only at the Expert level.

## Appendices: templates

### Appendix A. AI register fields

| Field | Starter | Basic GRC competence |
| :---- | :---- | :---- |
| System ID and name | Required | Required |
| Vendor and product or plan | Required | Required |
| Purpose and how it is used | Required | Required |
| Business area and system owner | Required | Required |
| Data used (none, internal, confidential, personal, sensitive personal) | Required | Required |
| Who is affected (staff, customers, applicants, public) | Required | Required |
| Triage answers and tier | Required | Required |
| Approval status, conditions and approver | Required | Required |
| Output reviewer and switch-off method | Required | Required |
| Vendor check date | Tier 2 and 3 | Tier 2 and 3 |
| Business value | Optional | Required |
| Risk score and assessment link | — | Tier 2 and 3 |
| Monitoring indicators and status | — | Tier 2 and 3 |
| Next review date | Optional | Required |

### Appendix B. Five triage questions (Starter)

1. **People:** could the output affect a decision about a person's job, money, housing, health, education, insurance or legal position?  
2. **Data:** does the system receive personal, confidential or customer data?  
3. **Autonomy:** does output reach customers or take actions without a person reviewing it first?  
4. **Reliance:** would an error cause financial loss, legal exposure or reputational harm beyond a minor correction?  
5. **Benefit:** what is the expected benefit, and could it be achieved without AI?

If Q1 is yes, or Q3 is yes and the output affects people, the system is Tier 3\. If Q2 or Q4 is yes, it is Tier 2\. Otherwise it is Tier 1\. Q5 is recorded to support the approval decision.

### Appendix C. AI use policy outline

1. Purpose and scope: all staff, contractors, and all AI tools including features in existing software.  
2. Approved tools list and how to request new ones.  
3. Data rules: never enter specified categories, such as customer personal data, credentials or confidential financials, into unapproved tools.  
4. Human responsibility: users own their output, and outputs must be checked before external use or decisions.  
5. Prohibited uses, such as unreviewed decisions about individuals, impersonation, or generating misleading content.  
6. Disclosure: when AI involvement must be disclosed to customers or colleagues.  
7. Intellectual property and confidentiality.  
8. Reporting problems and incidents.  
9. Consequences of breach and the policy owner.

### Appendix D. Obligations checklist (Starter)

* ☐ States where customers, employees and applicants are located, and the privacy laws that apply  
* ☐ AI used in hiring, HR or employee monitoring, and the federal, state or local rules that apply  
* ☐ AI used in any consequential-decision area (credit, housing, insurance, education, health, legal)  
* ☐ Marketing or product claims about AI, checked against FTC guidance on truthful claims  
* ☐ Customer contracts with data-use, confidentiality or AI-disclosure clauses  
* ☐ Insurance policies: cyber, professional liability and any AI exclusions  
* ☐ Intellectual property: ownership of AI outputs and use of third-party content  
* ☐ Record-keeping obligations relevant to AI-assisted decisions

### Appendix E. Vendor questions

| Question | Starter (S6) | Basic GRC competence (B4) |
| :---- | :---- | :---- |
| Is our data used to train or improve models? Can we opt out? | Yes | Yes |
| How long is data kept, and where is it processed? | Yes | Yes |
| Which security certifications are held (SOC 2, ISO 27001)? | Yes | Report reviewed |
| Which subprocessors, including model providers, are used? | Yes | Yes, with change notice |
| What known limitations or failure modes are documented? | Yes | Yes |
| How and when are incidents notified? | Yes | Contractual time limit |
| How are model changes notified? | — | Yes |
| Has the system been tested for bias, accuracy or safety, and can results be shared? | — | Yes |
| What indemnities cover IP and data-protection claims? | — | Yes |
| What happens to our data at contract end? | — | Yes |

## Licence

Copyright Waivern Limited. This document is licensed under the [Creative Commons Attribution-ShareAlike 4.0 International licence](https://creativecommons.org/licenses/by-sa/4.0/) (`CC-BY-SA-4.0`). You may share and adapt it, including commercially, provided you credit Waivern Limited, link to the licence, say if you made changes, and release any adapted version under the same licence. The Waivern Governance application itself is licensed separately, under `AGPL-3.0-only`; see [LICENSE](../LICENSE).
