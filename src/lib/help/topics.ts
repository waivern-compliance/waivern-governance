import {
  FICTIONAL_ONLY,
  LINK_MINUTES,
  REQUEST_WINDOW_HOURS,
  RETENTION_DAYS,
  TRIAL_LENGTH
} from '@/lib/trial-rules';

import type { HelpTopic } from './types';

/**
 * What this platform does, in the words of the person doing it.
 *
 * Written for four audiences at once. A privacy officer wants the citation; an
 * engineering lead wants to know why a form landed on them and how long it
 * will take. Where those pull apart, the plain sentence comes first and the
 * citation follows it, because somebody who needs the Article number already
 * knows to look for one.
 */
export const HELP_TOPICS: HelpTopic[] = [
  {
    id: 'getting-started',
    title: 'What this is, and what it is not',
    summary:
      'A workflow tool for privacy and AI governance: it routes work, records decisions, and keeps an audit trail nobody can quietly edit.',
    keywords: [
      'overview',
      'introduction',
      'waivern govern',
      'purpose',
      'feedback'
    ],
    sections: [
      {
        heading: 'Starting a new organisation',
        body: [
          'Somebody who signs in and belongs to no organisation here can ask Waivern for one: its name, its legal entity, and anything Waivern should know. Waivern sets each one up by hand. Once it is approved, the person who asked is its owner and signing in takes them straight to it, with the shipped templates and approval workflows already in place.',
          'Waivern can also set an organisation up directly, without a request, and name its owner by email address. Somebody named who has not signed in before becomes its owner when they first do, and accepts the terms then. Nothing is emailed to them, as with an invitation, so Waivern tells them to sign in. That is also how somebody who already belongs to an organisation gets another one of their own: ask Waivern.',
          'Joining an organisation that already exists is different: ask its administrator for an invitation, or sign in with an address at a domain it has verified.'
        ]
      },
      {
        heading: 'What it does',
        body: [
          'It holds the registers an organisation is accountable for - processing activities, AI systems, third parties, risks - and moves work between the people who have to act on them. Assessments get started, answered, reviewed and approved. Risks get rated, treated or accepted. Reviews come round again on schedule.',
          'Every decision is written to an append-only audit log, hash-linked so that altering an earlier entry breaks every entry after it. That is what lets an export be handed to a regulator as evidence rather than as an assertion.'
        ]
      },
      {
        heading: 'What it deliberately does not do',
        body: [
          'It does not decide anything. Nothing here rates a risk as tolerable, approves an assessment, or classifies a system on your behalf. Where the platform has an opinion it raises a task and names a person.',
          'It does not generate formatted documents. A rendered DPIA comes from the Waivern Compliance Portal, which builds it from the facts recorded here. Two document generators would eventually disagree, and then neither could be trusted.'
        ]
      },
      {
        heading: 'If you only read one thing',
        body: [
          'Start at Tasks. It is the only page that shows you what is actually waiting on you, and it is open to everybody - a task that names you is your business whether or not you can read anything else.'
        ]
      },
      {
        heading: 'Paid advice from a person',
        body: [
          "On Waivern's hosted service, when advice is on sale, whoever manages the organisation or gives out its roles has an Expert advice link at the top of every page. It opens the prices for time with a Waivern expert. The tool itself stays free, and nothing in it is held back for people who buy.",
          "The same offer is a single line on two screens: an impact assessment you can edit and submit, and an open subject access request you are answering as controller. It never depends on your answers, a rating or a deadline, and it is not shown in a trial. Choose Don't show these again and you will not see it on either."
        ]
      },
      {
        heading: 'Telling us what you think',
        body: [
          "The Feedback button in the bottom corner of every page sends a note to Waivern, who make the tool. It goes to us, not to your organisation's administrators. Text only, up to 4,000 characters; it cannot carry files.",
          'It is anonymous unless you tick the box to let us email you about it. Anonymous feedback keeps your words and which page you were on - the kind of page, such as a processing record, never which record - and nothing about who you are or which organisation you work for. Tick the box and we also keep your email address, so we can follow up. Ask us and we will delete it.'
        ]
      }
    ],
    related: ['tasks', 'roles-and-access', 'personas']
  },
  {
    id: 'trials',
    title: 'Trial accounts',
    summary: `Try the tool for ${TRIAL_LENGTH} with a fictional demo company and simulated colleagues: fictional data only, reaching nobody else, and extended or converted only by an administrator.`,
    path: '/app/trial',
    keywords: [
      'trial',
      'free trial',
      TRIAL_LENGTH,
      'demo company',
      'sample data',
      'simulated colleagues',
      'example files',
      'extend trial',
      'convert trial',
      'personal email',
      'book a demo'
    ],
    sections: [
      {
        heading: 'Starting one',
        body: [
          `Where trials are offered, the sign-in page has an Explore the demo for ${TRIAL_LENGTH} button. Give your email address: a work one is best, but a personal one such as Gmail works too. You can also give your organisation's name. You are sent a link that works once, for ${LINK_MINUTES} minutes. Opening it changes nothing until you press Continue, so a mail scanner that opens it first does not use it up.`,
          "Each mailbox has one trial. Asking again with the same address, however it is spelt, sends a link that signs you back in to it. The form says the same thing whatever the address, so nobody can use it to find out who has an account. It also limits how often one address, and one connection, can ask. On Waivern's hosted service you accept the Terms of Service and the Data Processing Agreement before you start, as every owner does."
        ]
      },
      {
        heading: 'Fictional data only',
        body: [
          FICTIONAL_ONLY,
          "You accept this before the link is sent, and the acceptance is recorded in the trial's audit log with the time you gave it. The same warning is on every page of the trial."
        ]
      },
      {
        heading: 'The demo company and its colleagues',
        body: [
          'A trial starts as Brackenfield Home Goods, a made-up company, with records to explore at once: processing activities, a breach whose 72-hour clock is running, an AI system with risks, suppliers with gaps in their agreements, a subject access request and a complaint.',
          'It also has simulated colleagues: a head of legal who approves, a privacy analyst and a data science lead. Their names say they are simulated. Approvals, reviews and tasks for their roles go to them in the app only. They cannot sign in, are never emailed, and nobody real is ever told. You decide their approvals yourself: as the owner you may decide every stage, so you can draft an assessment, submit it and approve it to see the whole loop.'
        ]
      },
      {
        heading: 'What a trial cannot do',
        body: [
          'Your own files cannot be uploaded: no documents, imports, cookie reports or logos. Where a file would go, you can attach a fictional example instead in one click: a sample data processing addendum, a penetration test summary or a training record. You choose one by name and nothing of yours is sent.',
          'A trial reaches nobody else. Nobody can be invited or given a role. Contributor links, public request forms, joining by email domain, the Integration API and webhooks are all off, and so are outside services: an AI provider, the Consent Analyser, and fetching a page from an agreement. There is no assistant, and reading an agreement with a model is not available, during a trial.',
          'These are refused by the server whatever is sent to it, not just hidden. Where a control would be, a note says why it is not there.'
        ]
      },
      {
        heading: 'When it ends',
        body: [
          `A banner on every page shows how long is left. A trial lasts ${TRIAL_LENGTH} from the moment you continue. When the time is up, every page and action stops, and you are shown a page explaining why and how to ask for more.`,
          `In the last ${REQUEST_WINDOW_HOURS} hours, and after it has ended, you can ask from Your trial for more time or for a full account. The request goes to the platform administrators, who extend it, convert it or decline it with a reason; you see the answer on the same page. Only they can change a trial. Converting lifts every restriction at once and removes the simulated colleagues, so give their roles to real people. The same pages offer a guided demo or an advisory session with Waivern, where one can be booked, and point out that Govern is open source under the AGPL-3.0 and can be run on your own infrastructure.`,
          `What you entered is kept for ${RETENTION_DAYS} days after the trial ends, so it can carry on if it is extended or converted. After that it is deleted, unless a request you made in time is still waiting for an answer, with the same deletion an owner uses for a legal entity: the audit trail keeps who did what and when, with what changed erased, and the trial cannot be signed in to again.`
        ]
      }
    ],
    related: ['getting-started', 'roles-and-access', 'approvals']
  },
  {
    id: 'security',
    title: 'Security and backups',
    summary:
      "How the tool protects what you keep in it, and how Waivern's hosted service backs it up - on a page you can send to anyone, signed in or not.",
    path: '/security',
    keywords: [
      'security',
      'backups',
      'backup',
      'encryption',
      'hosting',
      'data centre',
      'where is my data',
      'dedicated instance',
      'row-level security',
      'infosec',
      'due diligence'
    ],
    sections: [
      {
        heading: 'What the page covers',
        body: [
          'The Security and backups page sets out how the tool protects your records: sign-in with Google and no passwords, roles that can be confined to one legal entity, organisations kept apart by the database itself, an audit trail that cannot be quietly changed, encrypted keys, controls on uploaded files and the public request form, and what the AI assistant does and does not send.',
          "On Waivern's hosted service it also says where your records are held, how they are backed up, and what changes if you ask us to run a separate instance for your organisation alone."
        ]
      },
      {
        heading: 'Sending it to someone',
        body: [
          'The page is open without signing in, so you can send its address to an information security team, a procurement reviewer or an auditor who has no account here. It is the same page for everybody; nothing on it is specific to your organisation.'
        ]
      }
    ],
    related: ['getting-started', 'roles-and-access', 'audit']
  },
  {
    id: 'personas',
    title: "Why your screens look different from a colleague's",
    summary:
      'A persona changes what you are shown first and in whose words. It never changes what you are allowed to see or do.',
    path: '/app',
    keywords: [
      'persona',
      'home',
      'privacy',
      'ai governance',
      'engineering',
      'product manager'
    ],
    sections: [
      {
        heading: 'The four arrangements',
        body: [
          'Everybody gets the same platform arranged four ways, depending on the persona recorded against your membership.'
        ],
        points: [
          'Privacy governance - the full register view: assessments, risks, RoPA, transfers.',
          'AI governance - the AI register and the assurance chain lead: systems on the register, what is running unexamined, open incidents and, under the NIST AI RMF, where the profile stands in each of Govern, Map, Measure and Manage.',
          'Engineering - what has been asked of you, in plain terms, with the jargon translated.',
          'Product - what is blocking a launch, and what you need to answer to unblock it.'
        ]
      },
      {
        heading: 'Persona is not permission',
        body: [
          'This distinction matters enough that the codebase enforces it with tests. Your persona decides presentation. Your roles decide authority. Somebody set to the engineering persona who holds an approver role can still approve; somebody set to privacy governance who holds no roles still cannot read a record.',
          'So if a colleague can see something you cannot, that is a roles question, not a persona one.'
        ]
      },
      {
        heading: 'More than one organisation',
        body: [
          'If you belong to more than one organisation, the header shows which one you are working in and lets you switch. Everything you see and do is in that organisation alone: its records, its people, your roles there, and your persona there.',
          'Switching takes you to the home page, because whatever you had open belongs to the organisation you left. Your choice is remembered on this browser until you switch again or sign out; without one, you start in the first of your organisations by name.'
        ]
      }
    ],
    related: ['roles-and-access', 'getting-started']
  },
  {
    id: 'roles-and-access',
    title: 'Roles, and why you cannot see something',
    summary:
      'Access is granted per role, and can be scoped to a single entity. Two powers are deliberately held apart from the rest.',
    keywords: [
      'permission',
      'access',
      'rbac',
      'role',
      'denied',
      'capability',
      'entity'
    ],
    sections: [
      {
        heading: 'The roles',
        body: [
          'Each role carries a set of capabilities. They add up: holding two roles gives you both.'
        ],
        points: [
          'Owner - everything, including managing people.',
          'Privacy admin - the registers, templates and workflow configuration.',
          'Privacy analyst - day-to-day assessment and risk work.',
          'AI governance - the AI register and assessments over it.',
          'AI governance lead - everything AI governance does, and also authors, publishes and routes the AI risk, supplier and equality impact templates. Organisation-wide settings, people and the other kinds stay with privacy administrators and owners. A lead counts as AI governance wherever a stage or task names that role.',
          'Approver - decides approval gates, accepts risk, and approves subject access disclosures before they are released.',
          'Contributor - answers what is asked of them.',
          'Auditor - reads everything, changes nothing, exports the audit log.'
        ]
      },
      {
        heading: 'Two powers kept separate',
        body: [
          'Accepting a risk and deciding an approval sit only with the approver role, and are not implied by any amount of administrative access. Somebody who can edit a record cannot also wave it through; that separation is the point of having gates at all.'
        ]
      },
      {
        heading: 'Scoped to an entity',
        body: [
          'A grant can cover the whole organisation or one entity within it. If a page tells you a record belongs to another part of the organisation, your grant is scoped and that record sits outside it. An owner or privacy admin can widen it.'
        ]
      },
      {
        heading: 'Who gives roles',
        body: [
          'Roles are given and removed on People and access. An owner gives any role. A privacy administrator, the privacy lead, gives the privacy roles: privacy administrator and privacy analyst. An AI governance lead gives the AI roles: AI governance lead and AI governance. Approver, contributor, auditor and owner cut across teams, so only an owner gives those. A lead whose role is confined to one entity gives roles on that entity alone.',
          "An owner can also hold a lead role, and in a small organisation often should: the AI owner the setup steps ask for, and the reviews routed to a lead, go to whoever holds the lead role. Add Privacy administrator or AI governance lead under the owner's name on People and access.",
          'A setup step that needs that screen names the owners for anybody who cannot give roles, rather than linking to a page that refuses. During a trial nobody can: a trial is for one person.',
          "Waivern's platform administrators are not members of your organisation and see nothing in it. To help with a problem, one can give themselves a role in it. That grant, and its removal, are in your audit log under their name, they appear on People and access like anybody else, and an owner can remove the role or suspend them. A suspension only an owner can undo. They cannot join a trial, and the setup guide never names them as somebody to ask."
        ]
      }
    ],
    related: ['personas', 'approvals']
  },
  {
    id: 'tasks',
    title: 'Tasks, and being mentioned',
    summary:
      'Everything waiting on you, whether it names you directly or waits on a role you hold.',
    path: '/app/tasks',
    keywords: [
      'todo',
      'queue',
      'assigned',
      'inbox',
      'mention',
      'notification',
      'due',
      'overdue',
      'email',
      'alerts',
      'profile'
    ],
    sections: [
      {
        heading: 'How work reaches you',
        body: ['A task finds you three ways, and the page shows yours first.'],
        points: [
          'It names you personally.',
          'It waits on a role you hold in that part of the organisation.',
          'It sits in an entity you can read, so you can see it even though it is not yours.'
        ]
      },
      {
        heading: 'Somebody asked you',
        body: [
          'Comments that mention you appear above the task list. That is where a direct question lands - being named by a person is more immediate than a queue item waiting on a role.'
        ]
      },
      {
        heading: 'Being told by email',
        body: [
          "Your profile has a choice, off until you turn it on, to be emailed when something needs you. Each email names the work and links to it; it never carries a task's description or a comment's words, so the record stays here.",
          'Under that choice, your profile lists each kind of alert, to keep or turn off: new work, work due soon (once a quarter of its time is left), overdue work, work handed to you, mentions, comments on records you own, decisions on your assessments, your risks moving outside appetite, risk appetite waiting for your sign-off and decisions on appetite you proposed, AI systems proposed through an integration, webhook deliveries given up, and roles given to you or taken away. Comments on records you own start off; the rest start on.',
          "Some are always sent while your email is on. Work on a statutory deadline - a breach report, a request from a data subject, a complaint or a freedom of information request - is sent however you set work in general, so nobody misses the one reminder a regulator would ask about. Owners are always told when all of the organisation's data is exported or a legal entity is deleted.",
          "It depends on how your instance is run. On Waivern's hosted service, Waivern switches these emails on for each legal entity, and every entity starts off: until it is on for yours, nothing about that entity is emailed, whatever you choose, and your profile says which of your entities are not switched on. Your choice is kept for when they are. Notices about the whole organisation, such as an export of all its data, are emailed once any of its entities is switched on. On an instance of your own, whoever runs it switches them on for everybody. Where they are on, they arrive within the hour."
        ]
      },
      {
        heading: 'Dates and service levels',
        body: [
          'A due date comes from the service level attached to that kind of work. Missing one records a breach against the organisation, not against you - the figure exists to show where the process is under-resourced, and hiding it would defeat that.'
        ]
      }
    ],
    related: ['discussion', 'assessments', 'service-levels']
  },
  {
    id: 'assessments',
    title: 'Assessments: DPIAs, transfer risk, AI risk, screening',
    summary:
      'Answer a template, submit it, and it routes to whoever must approve - with the gates chosen by what your answers said.',
    path: '/app/assessments',
    keywords: [
      'dpia',
      'questionnaire',
      'screening',
      'template',
      'submit',
      'draft',
      'review',
      'article 35'
    ],
    sections: [
      {
        heading: 'Starting one',
        body: [
          'Pick a template and the entity it concerns. You can attach it to a subject - a processing activity, an AI system - and doing so is worth the extra click: it is what connects the assessment to the thing it assesses on the registers and in the assurance chain.',
          'Answers save as you go. A draft is private working material and routes to nobody.'
        ]
      },
      {
        heading: 'Submitting, and what happens then',
        body: [
          'Answers save themselves as a draft a couple of seconds after you stop typing, and whatever is still unsaved is sent when you leave the assessment, to raise a risk for instance, so you come back to what you had. Save does the same at once. Closing or reloading the tab before then asks first, and anything that could not be saved on the way out is offered back the next time you open the assessment in that tab.',
          'Submit only once every required question is answered: they are marked with an asterisk, and the count at the top says how many are left. Choosing Submit before then saves what you have typed and lists the questions still unanswered, each linking to its question.',
          'Submitting closes the draft and works out which approvals are needed. Those gates are decided by your answers, not by a fixed list - an assessment describing a transfer to a country without adequacy picks up a gate that an internal-only one does not.',
          'This is also why answering carelessly is not a shortcut. Understating the processing does not make the work smaller; it produces an approval record that does not match what actually happens.'
        ]
      },
      {
        heading: 'Returned to you',
        body: [
          'An approver can return an assessment rather than reject it. That is a request for more, not a refusal: reopen it, answer what was asked, and submit again. The earlier version stays readable in the history.'
        ]
      }
    ],
    related: ['approvals', 'contributor-links', 'risks', 'templates']
  },
  {
    id: 'contributor-links',
    title: 'Asking somebody without an account',
    summary:
      'A single-use link that lets a named person answer specific questions without signing in or seeing anything else.',
    keywords: [
      'external',
      'no account',
      'invite',
      'supplier',
      'share',
      'token',
      'vendor'
    ],
    sections: [
      {
        heading: 'What the link does',
        body: [
          'It opens the questions you nominated and nothing else. No register, no other assessment, no navigation. The person is named on the link, so their answers are attributed to them in the audit trail rather than to whoever forwarded it.',
          'It expires. If somebody needs longer, issue another rather than extending indefinitely - a link that never expires is a credential.'
        ]
      },
      {
        heading: 'When to use it',
        body: [
          'For the engineer who knows what the system actually stores, or the supplier who knows where their data centres are. Giving that person an account and a role, so they can answer one question, is worse for them and for you.'
        ]
      }
    ],
    related: ['assessments', 'roles-and-access']
  },
  {
    id: 'approvals',
    title: 'Approving, returning and rejecting',
    summary:
      "Gates are chosen by the assessment's own answers, and only an approver can decide one.",
    keywords: [
      'gate',
      'sign off',
      'decision',
      'reject',
      'return',
      'approver',
      'threshold'
    ],
    sections: [
      {
        heading: 'Deciding',
        body: [
          'Each gate names the role that must decide it. Approve, return for more, or reject. A rationale is recorded either way and forms part of the audit trail - the sentence you write is what a regulator reads years later when asking why this was thought acceptable.'
        ]
      },
      {
        heading: 'Why you have a gate a colleague does not',
        body: [
          "Gates are added by routing rules that read the answers. A transfer outside the UK, a high inherent rating, an AI system that decides without human review - each pulls in the approval it warrants. Where a rule cannot answer a question, it escalates rather than passing: an unanswerable question is not a 'no'."
        ]
      }
    ],
    related: ['assessments', 'roles-and-access', 'transfers']
  },
  {
    id: 'risks',
    title: 'The risk register',
    summary:
      'Rate a risk, treat it, then rate what remains. Accepting one is a decision with a name and an expiry date on it.',
    path: '/app/risks',
    keywords: [
      'risk',
      'mitigation',
      'residual',
      'inherent',
      'accept',
      'tier',
      'likelihood',
      'impact',
      'treatment',
      'suggestion'
    ],
    sections: [
      {
        heading: 'Inherent, then residual',
        body: [
          'Rate likelihood and impact as things stand, before any treatment. That is the inherent rating. Add mitigations, and when they are actually in place, rate what is left - the residual.',
          'Residual is a judgement somebody makes, never a calculation the platform performs. Nothing here decides that your controls worked.'
        ]
      },
      {
        heading: 'A planned mitigation is not treatment',
        body: [
          'Work that has not started reduces nothing. A mitigation counts once it is in progress, implemented or verified - the registers and the AI assurance chain all take that view, so a risk covered only by plans still reads as untreated.'
        ]
      },
      {
        heading: 'Suggested treatments',
        body: [
          "Under the mitigation form, the treatments DSIT's AI Risk Management Toolkit suggests in its Appendix 4 are listed, those for the risk's category first. Use this copies one into the form; nothing is added until you press Add, and you should reword it to what you will actually do. A cyber security risk is offered Cyber Essentials' treatments instead, one per technical control, and Use this also fills in the control with the requirement it puts in place, such as ce:v3.3:UAC.MFA_CLOUD. A verified one shows as evidence on a Cyber Essentials scope only when the risk was raised from that scope's status by requirement page, which links the two.",
          'A mitigation that started from a suggestion is marked as coming from the toolkit, even after rewording, so you can see later where the idea came from.'
        ]
      },
      {
        heading: 'Accepting a risk',
        body: [
          'Only an approver can accept, and only after a residual rating exists - there is nothing to accept until somebody has judged what remains. An acceptance carries a rationale and an expiry date.',
          'When it expires the risk is not quietly re-accepted. The hourly sweep raises a task, and until somebody acts the risk reads as running unaccepted, whatever its status column says.'
        ]
      },
      {
        heading: 'Categories, and raising a risk from an assessment',
        body: [
          "AI risks are filed under the nine categories of DSIT's AI Risk Management Toolkit - financial, legal, transparency, fairness, accountability, contestability, robustness, security, and environment and people. Cyber security, for compromise of the organisation's IT through common internet attacks, is offered whichever AI framework you follow and stays as it is if you change framework; security risk particular to an AI system stays under the framework's own category. Other risks can carry no category.",
          'Raise a risk from the assessment that found it, using the form at the foot of the assessment. That ties the risk to the assessment, so the AI assurance chain can draw the line from the system to what was done about it. Where the assessment named categories that carry risk, they are offered first, and any not yet raised are listed.'
        ]
      },
      {
        heading: 'A draft, until you press Raise',
        body: [
          'Nothing is saved while you fill in the Raise a risk form, on the register or on an assessment. Discard clears it and folds it away, leaving no trace. Raise puts the risk on the register and in the audit trail, and from then on it is never deleted: a risk raised in error is closed with a reason, so the record of what was raised and why stays complete.'
        ]
      }
    ],
    related: ['approvals', 'findings', 'ai-chain']
  },
  {
    id: 'reviews',
    title: 'Reviews that come round again',
    summary:
      'Approved assessments carry a review date, and both the owner and the people who approved it are reminded.',
    path: '/app/reviews',
    keywords: [
      'review',
      'reassess',
      'reapprove',
      'recurring',
      'expiry',
      'annual',
      'overdue',
      'stale'
    ],
    sections: [
      {
        heading: 'How a review date is set',
        body: [
          "When an assessment is approved, the platform reads the review cycle from the template it ran on and sets the date. A DPIA comes round every twelve months, a screening every twenty-four. A template that declares no cycle produces no review - the platform does not invent one on the organisation's behalf.",
          'The date is on the assessment and can be brought forward. A controller may have its own reason to revisit sooner than the cycle says.',
          "A supplier's due diligence review is the exception: it comes round by the supplier's tier, and is listed under Supplier reviews by supplier rather than with the other assessments."
        ]
      },
      {
        heading: 'Who is reminded',
        body: [
          'Two different people, because reassessing and reapproving are different jobs. The owner is asked to redo the work. Everybody who decided an approval gate is asked to decide again, and they are found from the approvals themselves rather than guessed at when the date was set - membership changes over a year, and the record of who actually signed it off does not.'
        ]
      },
      {
        heading: "Overdue reviews are everybody's business",
        body: [
          'The recurring reviews page shows everything you can read, not only what is assigned to you. An approved assessment past its review date is one the organisation is still relying on without anybody having confirmed it is still true, so an administrator sees every one - including those belonging to colleagues who have not acted.',
          'The scheduled sweep also raises a monthly reminder while any remain overdue. It nags monthly rather than hourly, and it does not stop until they are dealt with.'
        ]
      },
      {
        heading: 'Approved with no review date',
        body: [
          'Shown separately rather than hidden. Either the template sets no cycle, or the assessment was approved before review dates existed - and an assessment nobody will revisit looks identical to one nobody needs to unless the difference is stated.'
        ]
      }
    ],
    related: ['assessments', 'approvals', 'service-levels', 'templates']
  },
  {
    id: 'ropa',
    title: 'The processing register (Article 30)',
    summary:
      'Every processing activity, checked against what Article 30 actually requires rather than against whether the form was filled in.',
    path: '/app/ropa',
    keywords: [
      'ropa',
      'article 30',
      'record of processing',
      'purposes',
      'lawful basis',
      'retention',
      'recipients'
    ],
    sections: [
      {
        heading: 'Recording one',
        body: [
          'It asks four things to start: what the processing is called, why you do it, your role, and which entity. The rest lives on the record itself. A thin record that names its own gaps beats processing nobody wrote down.'
        ]
      },
      {
        heading: 'Under which law',
        body: [
          "Each record is under the laws of its entity that govern it: the UK GDPR, the EU GDPR, or both. A new record takes its entity's laws. For an entity under both, the record asks which, because a group's UK payroll may be under the UK GDPR only while its EU customer records are under both. A record cannot be under a law its entity is not subject to, and Part 3 records must be under UK law.",
          "Every check is made once for each law that applies, and the record's heading names them. Where more than one law is in play across your entities, the register shows each record's laws and can be filtered to the records under one of them.",
          'Narrowing an entity to one law narrows its records under both laws with it. A record under the other law alone stops the change until you decide what to do with it: move it, or retire it.'
        ]
      },
      {
        heading: 'Retiring a record',
        body: [
          'Records are never deleted: the audit log is a permanent account of what was recorded, and a record that vanished would leave it pointing at nothing. A processing activity that is no longer carried on, was merged into another, or was recorded in error is retired instead, from the foot of its page, with a reason. A merge asks which record it went into.',
          "A retired record is kept as it was, with its links and its history, and can no longer be edited. It drops out of the register's counts, its export, the gaps it raised elsewhere and the link pickers, and is listed under Retired below the register. It no longer holds its entity under data protection law, so an entity whose records are all retired can be marked as under neither law.",
          'Restoring puts it back on the register, as it was. That is refused once its entity is under neither law, or under one law that the record is not under; where the record was under both and its entity has since been narrowed, it is narrowed with it. Retiring and restoring are both audited.'
        ]
      },
      {
        heading: 'What the flags mean',
        body: [
          "Red items are unqualified Article 30 requirements - purposes, categories of data subject and of personal data, recipients, transfer safeguards, and the controller's identity where you act as processor. Missing any of those is a compliance failure, not untidiness. Red is also used where the record describes processing the law does not allow: a solely automated significant decision relying on recognised legitimate interests, or on special category data with no Article 22B condition, and further processing on a route Article 8A(4) closes for data collected on consent. So is reliance on recognised legitimate interests where EU law applies with no EU basis beside it.",
          "On a record under both laws, an item that only one law asks for starts with that law's name ('UK GDPR:' or 'EU GDPR:'), so you can tell which regime it comes from. Items both laws share are not labelled.",
          "Amber items are reported without being called a breach. Retention and security measures are qualified in the Regulation by 'where possible', so their absence is worth knowing and is not the same thing."
        ]
      },
      {
        heading: 'Lawful basis',
        body: [
          "Tick each Article 6(1) basis the processing relies on. Recognised legitimate interests, which the Data (Use and Access) Act 2025 added, covers only the five conditions in Annex 1 - disclosure for another's public task, national security, emergencies, crime and safeguarding - and asks which one. It needs no balancing test, but people can still object to it, and a significant decision may not rest solely on automated processing under it. A public authority may not rely on it, or on ordinary legitimate interests, for its tasks. It is UK law only: the EU GDPR has no such basis, so it is not offered on a record under EU law only, and such a record that already relies on it is flagged red until another basis is chosen. On a record under both laws it answers for the UK side only, so it is flagged red until a basis for the EU side is ticked beside it.",
          'A public body under the law of a member State (recorded on the Organisation page) may not rely on legitimate interests for its tasks under the EU GDPR either; a record under EU law that does is flagged red, unless you record that the processing is outside its tasks.',
          "The text field beside it is a note. Where a record's basis used to be written as text and named one basis plainly, that basis was ticked for you; anything less clear was left for you to choose, and shows as 'No lawful basis chosen' until you do."
        ]
      },
      {
        heading: 'Special category and criminal offence data',
        body: [
          'Tick the categories of data subject and of personal data that apply, and add any others in your own words. The lists include the categories public services hold: patients, people receiving social care, pupils, parents and carers, social care and education records, and safeguarding concerns. Suspects, convicted people, victims and witnesses are the categories a competent authority must distinguish under Part 3 of the Data Protection Act 2018.',
          'Then say whether the processing involves special category data (Article 9) or criminal offence data (Article 10), and choose the condition. For special category data that is the Article 9(2) point and, under UK law where that point needs one, the Data Protection Act 2018 Schedule 1 condition: employment, health or social care, public health and research add the Part 1 condition for you, and substantial public interest asks which Part 2 condition - statutory and government purposes, preventing or investigating unlawful acts, safeguarding, and the rest. Criminal offence data asks for its own condition: official authority, or a condition in Part 1, 2 or 3 of Schedule 1.',
          'A record with special category or criminal offence data and no condition is red, because Articles 9 and 10 forbid the processing without one. So is one relying on a Schedule 1 condition that needs an appropriate policy document when no current document covers it; for paragraphs 10, 13 and 27, which have exceptions, it is amber. Where a document is needed, the record also asks whether retention and erasure followed its policy, and why not if they did not, because Schedule 1 paragraph 41 says the record must.'
        ]
      },
      {
        heading: 'Law enforcement processing (Part 3)',
        body: [
          "On an entity that is a competent authority, a record can be kept under Part 3 of the Data Protection Act 2018 instead of the UK GDPR, for processing for the law enforcement purposes. The UK GDPR's questions - lawful basis, Articles 9 and 10, children, further processing - give way to Part 3's, and automated decisions are asked under Part 3's own sections.",
          'It asks how section 35(2) is met (a task carried out for a law enforcement purpose, or consent). Where there is sensitive processing it asks the route: consent, or strictly necessary with a Schedule 8 condition. Either way an appropriate policy document must be in place (s.42): the policy document register covers Part 3 grounds as well as Schedule 1 conditions, and the record asks whether retention followed it. A record with no route, no condition or no document covering it is red.',
          'It also asks whether fact is distinguished from personal assessment (s.38(2)), and flags categories of data subject that do not distinguish suspects, the convicted, victims and witnesses (s.38(3)), both so far as possible. And for each system the record names, what it logs (s.62): the six operations, whether the consultation and disclosure logs show who did it and to whom, who reviews them and when they were last checked. Since 19 August 2025 the logs need not record why data was consulted or disclosed. Govern records the statement, never the logs.',
          'Requests and breaches about Part 3 processing are handled under Part 3 too: see the requests and breaches help. So are automated decisions (below) and transfers, which have their own assessment template, and further processing and research (s.36 and s.41, below).'
        ]
      },
      {
        heading: 'Further processing and research',
        body: [
          'Say whether the activity reuses data first collected for something else. If it does, the new purpose has to be compatible with the old one (UK GDPR Article 8A). Choose the activity the data came from, if it is on the register, and the ground: fresh consent, research, demonstrating compliance, an Annex 2 condition, an Article 23 objective authorised by law, or your own assessment against the five Article 8A(2) factors, which it then asks you to write up.',
          'Where the data was first collected on consent, Article 8A(4) narrows the choice: research cannot make the new purpose compatible, and Annex 2 or Article 23 only where consent cannot reasonably be sought. Those routes are shown closed, with the reason, and a record that relies on one anyway is flagged.',
          'Separately, say whether the activity is for research, archiving in the public interest or statistics. Research includes commercial research. It then asks for the Article 84C safeguards: no substantial damage or distress, no decisions about a particular person (unless it is approved medical research) and data minimisation. Where it is further processing for research and telling people would be impossible or disproportionate, Article 13(5) lifts the duty, and the record asks where you have published the information instead.',
          "On a record under Part 3 of the Data Protection Act 2018 the questions are Part 3's. There is no compatibility test and no list of deemed cases: data collected for one law enforcement purpose may be processed for another, by you or another controller, only if the law authorises you to and it is necessary and proportionate to the new purpose (s.36(3)). The record asks for the authorising law and the confirmation; without the law, or with the processing recorded as not necessary and proportionate, it is red. Research, archiving and statistics for a law enforcement purpose are not permitted if they are for measures or decisions about a particular person, or likely to cause substantial damage or distress (s.41(2)); the record asks you to confirm both.",
          "Data collected for a law enforcement purpose may be processed for any other purpose only where that is authorised by law (s.36(4)). So where a UK GDPR record's data comes from an activity under Part 3 - vetting staff from custody records, say - it also asks which law authorises that, and is red until it says.",
          "Under the EU GDPR the new purpose is compatible on consent, under a Union or member State law safeguarding an Article 23(1) objective, after weighing the same five factors (Article 6(4)), or because it is research, archiving or statistics (Article 5(1)(b)). There is no Annex 2 and no Article 8A(4). Research needs safeguards ensuring data minimisation, such as pseudonymisation (Article 89(1)), rather than the UK's Article 84C tests; telling people may be dispensed with under Article 14(5)(b) where the data was not obtained from them. A record under EU law only is not asked the UK questions; one under both is asked each."
        ]
      },
      {
        heading: 'Children',
        body: [
          "Say whether an online service in the processing is likely to be accessed by children, whether or not it is aimed at them; preventive and counselling services are not included. Where it is, UK GDPR Article 25(1A) requires the measures to take the children's higher protection matters into account: how children can best be protected and supported, and that they may understand less of the risks, consequences and their rights, with needs that differ by age and development.",
          "The DPIA is where that is shown. The record is flagged until a DPIA of the activity exists, and again until that DPIA says how the higher protection matters shaped the measures. The ICO's Children's code sets out what this looks like in practice.",
          'Under the EU GDPR, where an information society service is offered directly to children on the basis of consent, consent below the age of digital consent must be given or authorised by a parent (Article 8(1)). The age is set by each member State, from 13 to 16. Tick the States the service is offered in: a State whose age is above 13 is flagged so the parental consent route is in place, and a State whose age Govern has not checked against its own law is flagged as not established rather than assumed. The ages and their sources are listed on the supervisory authorities page.'
        ]
      },
      {
        heading: 'Automated decisions',
        body: [
          "Say whether the processing takes significant decisions about people solely by automated means - decisions with a legal or similarly significant effect, with no person meaningfully involved (UK GDPR Article 22A). Answer 'not yet known' rather than guess; nothing is flagged until you say yes.",
          'Where you say yes, it asks whether special category data is behind the decisions and, if so, which Article 22B condition allows it, and which of the four Article 22C safeguards are in place: telling people, hearing their representations, human intervention, and a way to contest. Each missing piece shows as a flag, and a red notice says when the record as written is not permitted - special category data with no condition, or processing that relies on recognised legitimate interests.',
          "The same questions sit on each AI use case. Link a use case to the processing activities it is used in from the AI use case's page. Where one side has the record and the other lacks it or disagrees, both pages say so and offer to copy it across. Nothing is copied unless you click, because a system can automate part of what an activity does and the two may rightly differ; the copy is logged against you.",
          "On a record under Part 3 of the Data Protection Act 2018, the same questions cite ss.50A–50C. Sensitive processing may be behind the decisions only where they rest entirely on data given with explicit consent, or are required or authorised by law (s.50B); a contract is not enough, and there is no recognised legitimate interests bar. One more question is asked: whether some decisions may be taken without the safeguards. Section 50C(3) allows that only where it is required for one of five reasons - an inquiry, crime work, public security, national security or others' rights - and each such decision is reconsidered as soon as reasonably practicable with a person meaningfully involved, which the record asks you to describe.",
          'An AI use case is read under Part 3 when every processing activity it is linked to is; otherwise under the UK GDPR. A copy between the two is checked against the regime of the record it lands on, so a Part 3 condition or set-aside is refused on a UK GDPR record, and a contract condition on a Part 3 one.',
          'Under the EU GDPR the rule is the other way round. Article 22(1) gives people a right not to be subject to such a decision at all, unless it is necessary for a contract with them, authorised by Union or member State law, or based on their explicit consent (Article 22(2)). Where the record is under EU law, it asks which exception applies and, for law, which law; with none, a red flag says the decision may not be taken. For the contract and consent exceptions people must be able to obtain human intervention, express their view and contest the decision (22(3)), the same confirmations as three of the UK safeguards. Special category data is allowed only on explicit consent or substantial public interest (22(4)). A record under both laws answers both sets of questions, and each flag says which law it comes from.'
        ]
      },
      {
        heading: 'Transfers',
        body: [
          "Each transfer needs a destination and, where that destination is not covered by adequacy, a safeguard. The check reads the country library, under each law the record is under: UK approval for the UK GDPR, EU adequacy for the EU GDPR (so Brazil needs a safeguard under UK law and none under EU law). If the library is empty it escalates rather than clearing everything - an unanswerable question is never answered 'no'.",
          "Name the safeguard plainly - IDTA, UK Addendum, SCCs, DPF, EU adequacy, derogation - and it is checked under each law. The two laws' tools are not interchangeable: the EU standard contractual clauses alone are not a UK safeguard (they need the UK Addendum), and the IDTA is not an EU one. A safeguard under Article 46 needs an assessment of the destination: a UK transfer risk assessment, an EU transfer impact assessment, or both, and each is flagged until an approved one is attached to the record (a draft or withdrawn one decides nothing, and the law enforcement transfer assessment answers a different test). A transfer on the other law's tool alone has no valid safeguard under this one, and is shown red. Text that names nothing plainly is left alone rather than guessed at.",
          "A competent authority's law enforcement transfers are assessed with the 'Transfer assessment (law enforcement, Part 3)' template (Data Protection Act 2018 ss.73–78). It asks the three conditions of s.73 - necessary for a law enforcement purpose; approved by regulations (s.74AA), subject to appropriate safeguards (s.75) or based on special circumstances (s.76); and to a relevant authority, an international organisation, a processor under a s.59 contract, or another recipient on the four s.77 conditions - and whether a member State must authorise it. Then the data protection test where safeguards are relied on, the documentation and what the Information Commission must be told, onward transfers (s.78), and whether the national security exemption (s.78A) is relied on."
        ]
      }
    ],
    related: ['transfers', 'third-parties', 'exports', 'policy-documents']
  },
  {
    id: 'policies',
    title: 'Policies',
    summary:
      "The organisation's policies, each with the version in force, who approved it and where, and when it is next reviewed.",
    path: '/app/policies',
    keywords: [
      'policy',
      'policy register',
      'information security policy',
      'acceptable use',
      'retention policy',
      'policy approval',
      'policy review',
      'ai use policy',
      'briefing',
      'confirm',
      'acknowledge',
      'ai literacy'
    ],
    sections: [
      {
        heading: 'What it holds',
        body: [
          'Every policy the organisation keeps, such as information security, acceptable use, retention or AI use, for one legal entity or for all of them. Each has an owner, a review interval, and its text in versions. The appropriate policy documents the Data Protection Act 2018 requires for Schedule 1 conditions are kept in their own register, with the conditions each covers, and are linked from this page.'
        ]
      },
      {
        heading: 'Versions and approval',
        body: [
          "A policy starts with a draft version. Attach its text when you add the policy, and it is made that version's text; or add the policy first and attach the text on the policy page, then choose that file for the version. The file is checked for viruses where the deployment runs a scanner: an infected one is refused, the policy is not added, and the attempt is recorded in the audit trail. A trial adds its policies without files. Once the version has its text, submit it. The approvers are given a task. Somebody who may decide approvals, and who is not the person who submitted it, approves it, naming where it was agreed, such as the board, the date and the minute, or rejects it, saying why.",
          'Approving a version puts the policy in force, supersedes the version before, and sets the next review from the interval. Once submitted, a version cannot be changed, and the file it names cannot be removed: it is what was decided. To change a policy, draft a new version and send it for approval again.'
        ]
      },
      {
        heading: 'The AI use policy, and who has read it',
        body: [
          'Start the AI use policy adds a policy with a Word outline attached: nine headings, from approved tools and data rules to reporting problems, each saying what to write. Write your own from it, attach the finished file and choose it as the version. The outline is not chosen for you, so it is not sent for approval by mistake. For a policy already on the register, open it and set its type to AI use policy under Change its details. There is one for the same people at a time: either one for every entity, or one for each. One imported as in force has no text here, so nobody is asked to confirm it until you draft a version, attach its text and have it approved.',
          'Once a version is in force, everybody the policy covers is asked on their home page to read it and confirm that they have. That includes contributors, who can open this policy and its file but nothing else on the register. A policy for one entity covers those with a role there or across the organisation. A new version asks everybody again, somebody who joins is asked when they first sign in, and somebody suspended is not counted. The policy page lists who has confirmed and who has not, and each confirmation is in the audit log and cannot be changed.',
          'For staff who do not use Govern, attach the list they signed to the policy. Where the AI obligations check says you have people in the EU, the page also says that the briefing counts towards the AI literacy measures of Article 4 of the EU AI Act.'
        ]
      },
      {
        heading: 'Reviews',
        body: [
          'When a policy in force has been read again and still holds, its owner records the review, which moves the next review on. Policies past their review date show on the register, and once a month the privacy administrators are given one task naming how many.'
        ]
      },
      {
        heading: 'What it governs, and withdrawing',
        body: [
          'A policy can be linked to the processing activities and AI systems it governs, of its own entity, or of any entity for a policy that applies to all of them. Withdraw a policy that no longer applies, saying why: it is kept with its versions, so the register shows what applied while it was in force.'
        ]
      }
    ],
    related: ['policy-documents', 'approvals', 'ropa']
  },
  {
    id: 'policy-documents',
    title: 'Appropriate policy documents (Schedule 1)',
    summary:
      'Which Schedule 1 conditions each appropriate policy document covers, and which processing relies on a condition no current document covers.',
    path: '/app/policy-documents',
    keywords: [
      'appropriate policy document',
      'apd',
      'schedule 1',
      'special category',
      'criminal offence',
      'article 9',
      'article 10',
      'substantial public interest'
    ],
    sections: [
      {
        heading: 'Why it matters',
        body: [
          'Most Data Protection Act 2018 Schedule 1 conditions - employment (paragraph 1), every substantial public interest condition in Part 2, and paragraph 35 - are met only while the controller has an appropriate policy document in place. Without one the condition is not met, and the processing has no lawful condition for special category or criminal offence data. Paragraphs 10, 13 and 27 do not need one in the particular cases they describe.',
          'The document explains how the controller meets the Article 5 principles for that processing, and its policies on retention and erasure, with an indication of how long the data is likely to be kept (paragraph 39). It must be kept, reviewed and updated from time to time, and given to the Information Commission on request, from when the controller starts relying on the condition until six months after it stops (paragraph 40).'
        ]
      },
      {
        heading: 'Recording one',
        body: [
          "Part 3 asks the same of a competent authority's sensitive processing for law enforcement (s.42), so a document can also cover sensitive processing on consent or on a Schedule 8 condition.",
          'Govern does not write the document. Add each one with the conditions it covers, whom it is for (one entity, or every entity in the organisation), an owner and when it was last reviewed, then attach the document itself.',
          "The register flags a document never reviewed, or not reviewed in twelve months, one with nothing attached, and one with no owner. It also lists each processing activity relying on a condition that no current document covers; the same shows red on the activity's record."
        ]
      },
      {
        heading: 'Withdrawing and deleting',
        body: [
          'When a document is no longer in force, withdraw it. It stops covering anything at once, so processing that still relies on its conditions shows as uncovered. It can be deleted six months after it was withdrawn, and not before; deleting it removes its attached files too.'
        ]
      }
    ],
    related: ['ropa', 'organisation']
  },
  {
    id: 'tour',
    title: 'The guided tour',
    summary:
      'A two-minute tour of the home page showing how the tool is meant to be used: set it up, assess, then keep up with what comes round.',
    keywords: [
      'tour',
      'walkthrough',
      'introduction',
      'first time',
      'onboarding',
      'replay',
      'how to use'
    ],
    sections: [
      {
        heading: 'What it shows',
        body: [
          'The tour points at real things on your home page, in the order the work is meant to happen. It does not take you anywhere else, and it changes nothing.'
        ],
        points: [
          'Set up: the step-by-step guide, your legal entities and the data protection law each is under, and the Settings where an administrator adds people and chooses the AI framework and whether to manage Cyber Essentials.',
          'Assess: choosing a template from the library, which leads with the ones that fit your laws and programmes, then answering, submitting and having an assessment approved. Where the template has a review cycle, approval sets the next review date.',
          'Keep it current: the tasks the hourly check raises when a policy, assessment, supplier or AI system is due for review, or when the grounds of an assessment have moved, such as a country it relies on falling out of date. They appear under Waiting on you.'
        ]
      },
      {
        heading: 'It fits your programme',
        body: [
          'Where no entity is subject to UK or EU data protection law, the tour says why you see AI governance alone and leaves out what only the privacy programme needs.',
          'Where something it points at is not on your home page - the guide is hidden, say, or Settings is not yours to change - the step is shown on its own, with nothing highlighted.'
        ]
      },
      {
        heading: 'Moving through it',
        body: [
          'Nothing moves on by itself, so take as long as you need; read at an ordinary pace, it takes under two minutes. Use Next and Back, or the right and left arrow keys. Escape or Skip the tour leaves it at any step.',
          'Where your device asks for less motion, the highlight jumps rather than glides, and nothing fades or draws in.'
        ]
      },
      {
        heading: 'Offered once',
        body: [
          'It is offered on your home page until you take it or say no thanks. Finishing it, skipping it part way and saying no thanks each count as an answer, so it is not offered again. The choice is held against you rather than an organisation, and recorded in the audit log of the organisation you were working in.',
          'Take it again at any time from Help or your profile page.'
        ]
      }
    ],
    related: ['guide', 'getting-started', 'tasks']
  },
  {
    id: 'guide',
    title: 'The step-by-step guide on your home page',
    summary:
      'An ordered route through the work for anybody who has not done this before, measured against what your registers actually hold.',
    path: '/app',
    keywords: [
      'guide',
      'onboarding',
      'getting started',
      'setup',
      'first steps',
      'new',
      'beginner',
      'no legal training',
      'checklist',
      'maturity',
      'stages'
    ],
    sections: [
      {
        heading: 'What it is for',
        body: [
          'The rest of this platform assumes a privacy professional - it names Article 30 and expects you to know why that matters. Plenty of the people who have to use it are a founder, an office manager, or the engineer who drew the short straw. The guide is for them.',
          "Each step says what to do in ordinary words first, why the law cares second, and how you will know it is finished third. Some carry a 'watch out' where people reliably get it wrong in a way that costs them later."
        ]
      },
      {
        heading: 'Two stages',
        body: [
          "'Setting it up' is the one-off work of getting what your organisation actually does into the tool: entities, people, templates, your processing activities, your third parties, your AI, your first assessments, and the review dates that bring them back.",
          "'Keeping it current' is the work that recurs: clearing tasks, reassessing what is due, renewing agreements before they lapse, keeping the record true when something changes, and knowing what to do about a breach before you need to.",
          'You are put in a stage based on what your registers hold, and you can switch. Switching changes what is explained, never what you may reach.'
        ]
      },
      {
        heading: 'For AI governance alone',
        body: [
          'Where no entity is subject to UK or EU data protection law, the guide follows the AI governance programme instead: say which entities are covered, name who is accountable, check which laws already apply, put an AI use policy in force, set your AI risk appetite, publish the AI assessment, list your AI systems and their suppliers, and assess each one. Keeping it current covers intake, changes, testing, risks, incidents, reviews and exports. Nothing in it asks for a processing record, a DPIA or a statutory clock.',
          "Under the NIST AI RMF each step shows the function it serves - Govern, Map, Measure or Manage - and cites the subcategory after the plain sentence. A last setup step asks you to set targets on the NIST AI RMF profile. The stage moves to 'Keeping it current' once an AI system has an approved assessment."
        ]
      },
      {
        heading: 'Progress is measured, not remembered',
        body: [
          "A step is ticked because something exists, not because somebody clicked it. Beside each step is the count it was judged on - '3 activities recorded', '2 third parties without an agreement' - so you can check the judgement rather than trust it.",
          'In the privacy guide, four steps are never ticked: treating risks, breach readiness, knowing how to handle a request, and taking an export. In the AI governance guide, keeping the register true, testing what is live, treating risks and taking an export are never ticked. Those are ongoing judgements rather than tasks you finish, and a tick beside them would say otherwise.'
        ]
      },
      {
        heading: 'What it will not do',
        body: [
          'It does not tell you whether your processing is lawful, whether you need a DPIA, or what your lawful basis is. Every step ends at a screen where a named person makes that call and attests to it. A guide that answered those questions would be doing the one thing this platform refuses to do.'
        ]
      },
      {
        heading: 'Turning it off',
        body: [
          'Hide it from the bottom of the panel; a single line stays on your home page to bring it back. The setting is yours alone and is held per organisation, so the same person can be finding their feet in one and running another by heart.',
          'When you bring it back, the stage is worked out from your registers again rather than from what you last chose.'
        ]
      }
    ],
    related: ['getting-started', 'ropa', 'third-parties', 'assessments']
  },
  {
    id: 'approval-workflows',
    title: 'Who approves what, and changing it',
    summary:
      'Approvers are named by role rather than by person, so a departure is handled by moving the role - and both are managed on one screen.',
    path: '/app/admin/workflows',
    keywords: [
      'approver',
      'approval',
      'workflow',
      'stage',
      'gate',
      'sign-off',
      'who approves',
      'leaver',
      'left the company',
      'moved teams',
      'handover',
      'reassign',
      'sla'
    ],
    sections: [
      {
        heading: 'Where the approver is defined',
        body: [
          "On the approval workflow for that kind of assessment. Each stage names a role - privacy analyst, approver, AI governance - and anyone holding that role in the assessment's entity may decide it. Owners may decide anything, and an AI governance lead may decide what AI governance may.",
          'Deliberately a role and not a person. Naming a person means every leaver strands a queue of assessments waiting on somebody who no longer works here, and every reorganisation becomes a data migration. Naming a role means a departure is handled by moving the role: the gates follow.',
          'That model was always right and entirely invisible - nothing showed which role decided a gate. The screen now shows the rule and the people it currently resolves to, side by side.'
        ]
      },
      {
        heading: 'When nobody holds the role',
        body: [
          'A gate whose role nobody holds does not fail. It waits, indefinitely and quietly. The screen shows those at the top, because a stalled approval looks identical to one somebody is still thinking about.',
          'A suspended member does not count. Withdrawing access removes their ability to decide, which is the point - but if they were the only holder, the gate now has nobody.'
        ]
      },
      {
        heading: 'Changing a stage',
        body: [
          'You can change what a stage is called, which role decides it, how long they have, and - for the simple rules - when it applies. Rules that combine several conditions are shown in English but not offered for editing: rebuilding one in a form is how a rule nobody fully read gets replaced.',
          'Changing the role redirects the approvals already waiting on that stage, because an assessment sitting with the wrong approver is the problem being solved. Approvals already decided keep their own record of who was entitled to decide them, so the history does not move.'
        ]
      },
      {
        heading: 'Boards and committees',
        body: [
          "A stage can be a board's or committee's decision - an AI governance board, an ethics committee - rather than one person's. Somebody holding the stage's role records it, and must give the meeting and minute that decided; the record says the board decided, not the person typing it in.",
          'The shipped AI risk workflow ends with an AI governance board, as the UK government AI Playbook recommends, for anything rated critical or over the spend at which government digital spend control needs assurance: £100,000 for anything public-facing, £1 million otherwise. The DSIT AI risk identification template asks for the expected spend so the rule has a figure to read.',
          'To bring a board or committee into a workflow you have already tuned, add a stage rather than restoring the shipped ones. It goes at the end and applies from the next submission. A stage can also apply when an answer reaches a number, such as a spend threshold.'
        ]
      },
      {
        heading: 'When somebody leaves or moves team',
        body: [
          'Approvals need nothing: revoke the role and every gate they were holding moves with it.',
          'Everything named against them individually is the problem - tasks assigned to them, and records they own. Those do not move when access is withdrawn; they simply stop happening. Worse, a record owned by a suspended person still counts as owned, so nothing reports it as a gap.',
          'People and access shows what each person is holding and offers a handover: it moves their open tasks and owned records to a named colleague, in one act, recorded in the audit trail. Finished work and decided approvals stay where they are, because they are a record of what happened.',
          'Handover is offered for everybody, not only the suspended. The case that goes wrong most often is somebody who moved teams and still owns forty records, because nobody ever suspends them and nothing prompts the question.'
        ]
      },
      {
        heading: 'Workflows added after your organisation was set up',
        body: [
          'When a new kind of assessment ships with its own workflow, organisations created earlier do not have it, and assessments of that kind can be submitted but never approved. This page says so and offers to install it. Installing adds only what is missing; workflows you have already changed are left alone.'
        ]
      }
    ],
    related: [
      'approvals',
      'managing-people',
      'roles-and-access',
      'service-levels'
    ]
  },
  {
    id: 'information-assets',
    title: 'Information asset register',
    summary:
      'The systems you hold information in, and the domains, certificates and licences that renew: who owns each, where it is hosted, how it is classified and when it expires.',
    path: '/app/assets',
    keywords: [
      'iar',
      'information asset',
      'asset register',
      'information asset owner',
      'iao',
      'system inventory',
      'data inventory',
      'classification',
      'government security classifications',
      'official sensitive',
      'hosting',
      'data location',
      'asset type',
      'typology',
      'digital asset',
      'domain',
      'certificate',
      'tls certificate',
      'software licence',
      'licence renewal',
      'expiry'
    ],
    sections: [
      {
        heading: 'What it is for',
        body: [
          'The processing register records what you do with personal data and which categories of it. This register records where information is held: each system or repository - a database, a file share, a SaaS application, a paper archive, a device - with its owner, where it is hosted, its classification and how long what it holds is kept.',
          'It describes systems, not their contents. Do not list individual files or the personal data in a system here; link the asset to the processing activities whose data it holds, and the categories stay on the processing register.',
          'No statute requires an asset register. UK public bodies keep one under the National Cyber Security Centre guidance and the Government Security Classifications, and other organisations keep one because it supports the records of processing under Article 30 and the security of processing under Article 32 of the UK GDPR and EU GDPR. Govern does not treat a gap here as a breach of anything.'
        ]
      },
      {
        heading: 'Each asset',
        body: [
          'An asset belongs to one legal entity and gets a reference such as IA-2026-0001. Its information asset owner is a member of the organisation, accountable for who uses it, how it is protected and what happens to it at the end. An asset can be recorded before anybody owns it, and shows as a gap until somebody does.',
          'Where it is: whether it is on premises, SaaS run by the supplier, in your own cloud on a provider, or a mix; who hosts it or which building it is in; the region; and the countries it is held in. Retention is written as you would say it, with the schedule reference or the rule.'
        ]
      },
      {
        heading: 'Asset types',
        body: [
          'Every asset has a type. The built-in types are system, database, file share, SaaS application, paper archive, device, server, network device, domain, certificate, software licence and other. Each has a definition, shown wherever the type is chosen and listed on the asset types page.',
          'Owners and privacy administrators can add types of their own on the asset types page, reached from the register. A type cannot be added without a definition saying what belongs under it, and can say whether its assets expire or renew. A type can be renamed or redefined; it cannot stop expiring while any of its assets has an expiry date recorded.',
          'A type no longer wanted is retired: it is offered for no new asset, and assets that have it keep it. A type can be deleted only while no asset has it, retired assets included. Adding, changing, retiring and deleting a type are all audited.'
        ]
      },
      {
        heading: 'Domains, certificates and licences',
        body: [
          "Some types carry fields of their own: a domain's registrar, a certificate's issuer and the names it covers, a licence's number of seats. These describe the asset, never what is in it.",
          'Devices, servers and network devices can be recorded as groups of alike ones, such as one laptop build, with how many there are; Govern is not a device inventory. A device records who owns it (the organisation, its user, or a supplier, contractor or customer) and who uses it, and devices, servers and network devices record their operating system or firmware. These are what a Cyber Essentials scope turns on.',
          'Devices, servers, network devices and software licences can record the date their vendor stops issuing security updates. Once that date has passed, the asset is shown as out of vendor support among the things its record lacks, on the register and on its page. A system, database, file share or server run on a cloud provider can record whether it is infrastructure, platform or software as a service, which decides who configures what.',
          'A type that expires - domain, certificate, software licence, or one of your own that says so - records when the asset expires or renews, how many days before then to act, and whether it renews automatically. From ninety days before the date to act, it is listed as due and a task goes to its owner, or to the privacy administrators if it has no owner who can open records in its legal entity. A task is raised once for each date; changing the date cancels the old task, and retiring the asset closes it.',
          'When an asset that renews automatically passes its date, it is listed as renewed, and its owner is asked to record the new date. When one that does not renew automatically passes its date, it is listed as past its end date, and its owner is asked to record the new date if it was renewed, or to retire the asset if it was let go.'
        ]
      },
      {
        heading: 'Classification',
        body: [
          'Assets are classified on one scheme for the whole organisation, chosen on the organisation settings page: a neutral set (public, internal, confidential, restricted) by default, or the Government Security Classifications (Official, Official-Sensitive, Secret, Top Secret). The scheme can be changed only while no asset is classified, so the register is never classified two ways at once.'
        ]
      },
      {
        heading: 'Links',
        body: [
          "Link an asset to the processing activities whose data it holds, the third parties that host, run or support it, the risks that concern it, and the contracts that pay for it. Activities, risks and contracts must be its own legal entity's, so a link never shows one entity's records to people who may see only another's; any third party on the register can be linked. Each linked activity, third party, risk and contract shows the asset on its own page.",
          "A linked contract shows on the asset with its end date and notice state, so a subscription's or licence's renewal is seen on the system it pays for. Its value is not shown there."
        ]
      },
      {
        heading: 'Reviews and retiring',
        body: [
          'Give each asset a review date. Record a review with the date the next is due. Once a month, if any asset in use is past its review date, a task goes to the privacy administrators naming how many.',
          'When an asset is decommissioned or replaced, retire it with a reason. It is kept with its links, owes no more reviews, and can no longer be edited. The register hides retired assets unless you ask for them.'
        ]
      }
    ],
    related: ['ropa', 'third-parties', 'risks', 'contracts', 'organisation']
  },
  {
    id: 'sharing-agreements',
    title: 'Data sharing agreements',
    summary:
      'Sharing personal data with other controllers: who with, on what basis and gateway, and which sharing no agreement covers.',
    path: '/app/sharing-agreements',
    keywords: [
      'data sharing agreement',
      'information sharing agreement',
      'isa',
      'dsa',
      'controller to controller',
      'gateway',
      'legal gateway',
      'digital economy act',
      'safeguarding partnership',
      'multi-agency',
      'data sharing code'
    ],
    sections: [
      {
        heading: 'What it is for',
        body: [
          "A processor is governed by an Article 28 contract. Another controller is not: a council sharing with a health trust, a school with children's services, a safeguarding partnership. Neither the UK GDPR nor the EU GDPR requires an agreement for that sharing, but the Information Commission's data sharing code of practice expects one for routine sharing, and it is where each party's basis is written down.",
          "Each agreement names our party (one of your entities) and the other controllers, which come from the third-party register recorded as another controller. It records the purpose, which way the data goes, what is shared, each controller's own Article 6 basis - and where special category or criminal offence data is shared, its Schedule 1 or Article 10 condition - and the processing activities it covers."
        ]
      },
      {
        heading: 'The legal gateway',
        body: [
          'A public body can share only within its powers, so as well as an Article 6 basis it needs a gateway: an enactment that allows or requires the sharing, such as the Digital Economy Act 2017 section 35 for public service delivery, or its own powers and functions. Say which, and name it. A party that is not a public body needs none; say so.'
        ]
      },
      {
        heading: 'What is flagged',
        body: [
          'An agreement with no other party, or past its review date, is shown first. Also flagged: a party with no lawful basis, ours not recorded, no purpose, no gateway, nothing said about what is shared, not signed, no review date, nothing attached, no linked activity and no owner. None is called a breach.',
          'On the processing register, an activity whose recipients include a third party recorded as another controller, with no current agreement covering that activity and that party, shows an amber gap; the register lists them all. Recipients are matched to the third-party register by name, as the request register does.',
          'Record a review with the date the next is due. When the sharing stops or the agreement is replaced, end it with a reason: it is kept, and from then covers nothing.'
        ]
      }
    ],
    related: ['third-parties', 'ropa', 'policy-documents']
  },
  {
    id: 'contracts',
    title: 'Supplier contracts',
    summary:
      'Commercial contracts with third parties: who owns each, when it ends, the last day to give notice, and who may see what it is worth.',
    path: '/app/contracts',
    keywords: [
      'contract',
      'commercial contract',
      'renewal',
      'notice period',
      'auto-renewal',
      'contract value',
      'vendor contract',
      'contract tracking'
    ],
    sections: [
      {
        heading: 'What it is for',
        body: [
          'A processor agreement under Article 28 says what a supplier may do with personal data. A commercial contract says what you pay and for how long. They are kept apart: processor agreements stay on the third-party register, and contracts are recorded here, each signed by one of your legal entities.',
          'Each contract records its third party, the entity that signed it, its owner, its value and currency, when it starts and ends, its notice period and whether it renews automatically. The signed copy can be attached.'
        ]
      },
      {
        heading: 'The notice date',
        body: [
          'The date that matters is the last day to give notice: the end date less the notice period. A contract that renews automatically commits you to another term if that day passes unnoticed.',
          'From ninety days before the notice date, the contract is listed as notice due, and a task goes to its owner - or to the privacy administrators if it has no owner who can still open it. A task is raised once for each notice date. Changing the dates cancels the old task and raises a fresh one for the new date. Ending a contract closes its task and stops its reminders.',
          'When a contract that renews automatically passes its end date without being ended, it has renewed. It is listed as renewed, and its owner is asked to record the new end date, which starts the reminders again for the new term. When a contract that does not renew automatically passes its end date without being ended, it is listed as past its end date, and its owner is asked to record a new end date if it was extended, or to end it.',
          "Contract and asset renewals are listed together on the governance overview. Link a contract to the assets it pays for from each asset's page; the contract then lists them."
        ]
      },
      {
        heading: 'Who sees the commercial terms',
        body: [
          "A contract's value and signed copy are shown only to whoever added it, the members they named, and those who may see every contract's terms (owners and privacy administrators). Only current members who can open records in the entity that signed it can be named, as owner or to see the terms, so the terms never go to an outside address or to someone who cannot open the contract. Whoever added it, or an owner or privacy administrator, can change who is named.",
          'Everyone who can read records still sees that the contract exists, its third party and its dates, so renewals are never hidden from the people who must act on them. The audit log records that the terms changed, never what they are, and the contracts spreadsheet says "withheld" where you may not see a value.'
        ]
      }
    ],
    related: ['third-parties', 'exports', 'roles-and-access']
  },
  {
    id: 'third-parties',
    title: 'Third parties and processor agreements (Article 28)',
    summary:
      'Every processor you rely on, whether or not anybody procured it, and whether a contract actually covers them.',
    path: '/app/third-parties',
    keywords: [
      'supplier',
      'vendor',
      'dpa',
      'article 28',
      'processor',
      'sub-processor',
      'contract',
      'expiry',
      'extract',
      'read the agreement',
      'transfer mechanism',
      'provenance',
      'sub-processor list'
    ],
    sections: [
      {
        heading: 'Where no data protection law applies',
        body: [
          'Article 28 contracts and transfer safeguards are owed under UK and EU data protection law. Where no entity in the organisation is recorded as subject to either, the register does not ask for them: no agreement is flagged as missing, unsigned or expired, the contract counts are not shown, and no task is raised when an agreement lapses. Owners, third parties a tool reported, reviews and AI are checked as before.',
          'Third parties belong to the organisation rather than to one entity, so once any entity is under UK or EU law, every third party is judged by Article 28 again.'
        ]
      },
      {
        heading: 'Retiring a third party',
        body: [
          'A third party you no longer use, merged into another, or recorded in error is retired, from the foot of its page, with a reason. It is never deleted. It is kept as it was, with its agreements, contracts and history, can no longer be edited, owes no more reviews, and is listed under Retired below the register. Retiring is refused while a contract with it is still in force: end the contract first. Adding a retired third party again is refused; restore it instead. Retiring and restoring are both audited.'
        ]
      },
      {
        heading: 'Tier',
        body: [
          'Each third party can be given a tier - critical, high, medium or low - for how much it matters to you. A person sets it. Beside the choice, the register suggests a tier from what it already records, and says why: critical where the supplier hosts or supports an information asset at the highest classification; high where it receives or holds special category data, or supports a confidential asset; medium where it is a processor or uses AI; otherwise low.',
          'Choosing a tier other than the suggestion needs a reason. The suggestion, its grounds, the tier chosen and the reason all go in the audit log. The register can be filtered by tier.'
        ]
      },
      {
        heading: 'Due diligence',
        body: [
          "Assess a supplier's security and data protection from its page with a due diligence questionnaire, under UK GDPR Articles 28 and 32. It comes in two depths, and the page puts first the one that suits the supplier's tier. Light, for medium and low tiers, asks what data the supplier gets, where it is processed, its sub-processors, the certifications it holds, how soon it reports a breach, and who to contact. Full, for critical and high tiers, adds access control, encryption, security updates and penetration testing, continuity, staff vetting, logging, international transfers, the Article 28 terms and what happens to your data when the contract ends.",
          "Invite someone at the supplier to answer it from the assessment, as with any assessment; they need no account. Where they say they hold a certificate or report - ISO/IEC 27001, Cyber Essentials, SOC 2 or a penetration test - they are asked for its details, and to send you a copy, which you can attach to the supplier's page. These are named as evidence, not required: Article 32 asks for security appropriate to the risk. The last section, whether the evidence arrived and your recommendation, is yours: it is never sent to the supplier, even on a link to the whole assessment. The assessment is approved through the supplier assessment workflow, and goes to Responsible AI review where the supplier says it uses AI.",
          "Whether a processor agreement is held is not asked again: the register reads it from the agreement on the supplier's page, and the questionnaire asks what that agreement says. The score rises with what is missing or not known, and reaches the accountable approver from the high band. A due diligence assessment is not read as an assessment of the supplier's AI: use the AI supplier assessment for that."
        ]
      },
      {
        heading: 'The review cycle',
        body: [
          'Each tiered supplier has a next review date, set by its tier: critical and high yearly, medium every two years, low every three. The organisation can change these on its organisation page, and the next review of every supplier already reviewed moves with them. A supplier is due for its first review as soon as it is tiered, and changing its tier re-dates its next review from the last one.',
          "A review is a due diligence assessment started from the supplier's page. When it is approved, its recommendation becomes the outcome - approved, approved with conditions (which are shown), or exit - and the next review is dated from that approval by the tier's cycle. A supplier's earlier review is then marked superseded, and its history says so. If an older review is approved after a newer one, the newer one stands and the older is superseded at once. Due diligence approved before the cycle existed counts as a review. The outcome and its date are shown on the register and on the supplier's page, and the third-party spreadsheet carries them.",
          "An exit ends the cycle, and raises a task to give notice, end its contracts on the register and have the supplier return or delete the data. It goes to the supplier's owner, or to the privacy administrators if it has none or the owner cannot open records in the review's legal entity.",
          'Once a month, while any supplier is past its review date, the sweep raises one task naming how many: to the owner when only one supplier is due and the owner can open records in the default legal entity, otherwise to the privacy administrators. Supplier reviews are listed on the recurring reviews page by supplier, not again as assessments.'
        ]
      },
      {
        heading: 'Where these come from',
        body: [
          'Some you record. Others arrive from a connected scanner, because a tracker seen on a page is a third party whether or not procurement knew about it.',
          "A scanner cannot tell whether that party processes personal data on your behalf, is a recipient in its own right, or was a false positive. So a supplier it reported carries 'nobody has confirmed this is a processor' until a person presses the button saying they have looked. That button records that somebody looked; it does not assert that an agreement exists."
        ]
      },
      {
        heading: 'Processor or another controller',
        body: [
          'Say what each third party is to you: a processor, which processes data for you on your instructions; another controller, with whom you share data and who decides for itself what to do with it; or both, for different data. Article 28 reaches processors only, so a third party recorded as another controller is not flagged for having no processor agreement. Sharing with it is recorded on the data sharing agreement register instead, and its page lists the agreements that name it.'
        ]
      },
      {
        heading: 'What counts as covered',
        body: [
          'Article 28(3) requires processing to be governed by a contract. No agreement, an unsigned agreement and an expired agreement are reported as the same failure, because in substance they are.',
          'Sub-processors and transfer mechanism are reported when missing but not called breaches - an empty sub-processor list may honestly mean none.',
          "Tick the transfer mechanisms an agreement relies on, each the UK's or the EU's; the text field stays as the note, and where nothing is ticked, text that names the mechanisms plainly is read instead. An agreement relying on an Article 46 safeguard is flagged until an approved transfer assessment of that law is attached to the supplier or the agreement, whether the other party is a processor or another controller: a UK transfer risk assessment for the IDTA, the UK Addendum or UK BCRs; an EU transfer impact assessment for the standard contractual clauses, EU BCRs or a code or certification."
        ]
      },
      {
        heading: 'Attaching the agreement itself',
        body: [
          'Each agreement takes files, and several at once - a master agreement, a processing schedule and a sub-processor annexe are three documents describing one arrangement, and uploading them one at a time is how two of the three go missing.',
          'There is a separate place on the third party for anything not tied to one agreement: due diligence, certifications, an audit report.',
          'A hash is recorded when a file is uploaded and checked when it is read back, so the platform can say the agreement it hands you is the one it was given. Downloads are recorded, because taking a signed contract out of the building is worth knowing about.'
        ]
      },
      {
        heading: 'Which agreement a document belongs to',
        body: [
          "Every file carries a 'belongs to' selector listing the third party and each of its agreements, so a contract uploaded in the wrong place can be moved onto the agreement it governs. The bytes and the hash do not change, so verification still passes; the move is recorded against both records, because the one it left should not simply show a file disappearing.",
          'Files held against the third party rather than a specific agreement are still read when a model is asked to find transfers and sub-processors - a sub-processor annexe is as often filed there as against the contract. The reading panel names every file it will be given, so what it saw is never a guess.'
        ]
      },
      {
        heading: 'Correcting and retiring an agreement',
        body: [
          "A recorded agreement can be edited in place - title, dates, document reference, transfer mechanism, sub-processors. Every field's previous value is written to the audit trail, because 'the expiry date was changed' is a different fact from 'the expiry date is this', and a register has to answer both.",
          'Archiving is for an agreement that has ended for a reason its expiry date does not describe: terminated, superseded, the supplier dropped, or recorded in error. It stops the renewal reminders and takes the agreement out of the in-force calculation, but the row stays, because the register must be able to say what governed processing in a past year. A reason is required.',
          'Archiving never hides a gap. Archive the only agreement a processor has and that processor immediately reports as uncovered, which is the truth rather than an oversight. It is also reversible.',
          'The thing to avoid is the workaround this replaces: editing an expiry date to yesterday so an ended agreement stops counting. That puts a date in the record that never appeared in the contract.'
        ]
      },
      {
        heading: 'Having a model read the agreement',
        body: [
          "Where an organisation has configured its own model and switched on 'reading an uploaded agreement', each agreement offers a button that reads the files attached to it - and those attached to the third party, since a sub-processor annexe is as often filed there as against the contract.",
          'What comes back is a set of proposals, never a register entry. Each one carries the sentence it was taken from and the file that sentence is in, so checking it is faster than reading the contract. Accepting a proposal is what writes it to the agreement, and it is recorded as your act, with the quote and the source hash carried into the audit trail.',
          'A proposal you reject is kept. That a person looked at a claim and disagreed with it is evidence of review, and keeping only the accepted ones would leave a trail showing agreement that never happened.'
        ]
      },
      {
        heading: 'Sub-processor lists held on a web page',
        body: [
          'Most agreements do not list sub-processors. They say the current list is maintained at an address, or in an annexe. Where the model finds such an address it is reported rather than followed, and the platform will not open it until somebody asks.',
          'That is deliberate. The address was written by the supplier, not by you, and fetching it is the platform making a request chosen by an outside party from inside your network. Private and internal addresses are refused outright, as are redirects into them.',
          "A page that is fetched is recorded with its hash and the moment it was retrieved. A sub-processor list is a page that changes, so 'these were the names on that date' is the only claim worth keeping."
        ]
      },
      {
        heading: 'What it can and cannot read',
        body: [
          'PDFs, .docx, .xlsx, plain text and CSV. A scanned agreement is a picture of words and has no text to read; the platform says so by name rather than returning a thin answer, and OCR is not something it does.',
          'Files that could not be read are listed with the reason, so a gap in what was proposed can be explained rather than guessed at.'
        ]
      },
      {
        heading: 'Expiry is watched',
        body: [
          'The agreement in force is the unexpired one, and among those the most recently signed. An agreement with no end date is perpetual rather than incomplete.',
          'Anything within six months of lapsing raises a monthly task. Six months because that is renewal lead time - a warning at ninety days arrives after the window to renegotiate has closed.'
        ]
      },
      {
        heading: 'Suppliers that use or supply AI',
        body: [
          'Say on the supplier whether it uses AI in delivering the service or supplies an AI product - the distinction PPN 02/24 draws. Using AI is not a reason to exclude a supplier; it is a reason to ask more.',
          "Then assess it from the supplier's page with the AI supplier assessment, which follows PPN 02/24, the Crown Commercial Service's data ethics requirements and the AI Playbook's advice on buying AI. Once it is approved, the register reads back whether the supplier trains on your data and which of the expected contract terms are missing - use disclosure, no training without agreement, notice of model changes, incident reporting, and return or deletion of data at the end.",
          'A supplier named by a system on the AI register is asked about even if nobody has said it uses AI.'
        ]
      },
      {
        heading: 'Privacy and AI standings',
        body: [
          'Every supplier shows two standings, side by side and never combined, because they are judged by different people against different rules and a supplier can pass one and fail the other.',
          'Privacy comes from Article 28: not met when there is no agreement or it is unsigned or expired, met with gaps when something else is missing, met otherwise. There is no privacy sign-off of a supplier as such; the contract either governs the processing or it does not.',
          "AI comes from the AI supplier assessment: not assessed, in progress, or - once approved - its recommendation: proceed, proceed with conditions, or do not proceed. The conditions are shown on the supplier's page. A do-not-proceed is also flagged on every AI system that supplier supplies.",
          'Only an AI supplier assessment counts for the AI standing. It is recognised by the questions it asks, so your own copy of the template counts, and a privacy or security assessment of the same supplier does not.'
        ]
      }
    ],
    related: ['ropa', 'transfers', 'findings', 'ai-register']
  },
  {
    id: 'breaches',
    title: 'Personal data breaches',
    summary:
      'Record every breach, decide the two statutory questions separately, and keep the reasoning for both.',
    path: '/app/breaches',
    keywords: [
      'breach',
      'incident',
      '72 hours',
      'seventy-two',
      'article 33',
      'article 34',
      'notify',
      'ico',
      'information commission',
      'supervisory authority',
      'data subjects',
      'ransomware',
      'leak',
      'pecr',
      'reg 5a',
      'telecoms',
      'communications provider',
      'part 3',
      'law enforcement',
      'section 67',
      'section 68',
      'near miss'
    ],
    sections: [
      {
        heading: 'Record it before you assess it',
        body: [
          'The seventy-two hours runs from when the organisation became aware, not from when the breach happened, and not from when somebody finished deciding what it amounted to. So the form asks for four facts and the time you became aware, and the assessment comes afterwards.',
          'Every breach goes on the register, including the ones you decide not to report. Article 33(5) requires all of them to be documented, and an absence of notification with nothing written down is indistinguishable from an oversight.',
          'A breach imported from another platform keeps its real dates, so its clocks read as they did there. Its notifications show as decided in that platform, and any case file it came with is listed on its page. It shows as not yet confirmed until a person checks it.'
        ]
      },
      {
        heading: 'Near misses',
        body: [
          'A near miss is an incident that put personal data at risk without compromising it: an email to the wrong person recalled unread, a lost laptop found before anyone opened it. It is not a personal data breach under Article 4(12), so Articles 33 and 34 do not apply, but it shows where a breach nearly happened, and that is worth keeping.',
          'Record it on the same form, as a near miss. It has everything a breach has - its facts, its handler, its decisions, its discussion, its closing - except the clocks: no seventy-two hours runs, no deadline task is raised and no notification is offered. You can still record what you chose to do, such as telling an insurer.',
          'Not sure? Record it as a breach. The clock runs while you find out, and either can be reclassified with the reason why.',
          'A near miss later found to be a breach asks when its seventy-two hours runs from. From its discovery is the default, because that is where regulators are likely to count from: awareness is when you could reasonably have known. A later date is for when something new came to light, and the reason should say what. A breach found to be a near miss stops its clocks and retires its deadline tasks; any notification already made stays on the record.'
        ]
      },
      {
        heading: 'Two questions, not one',
        body: [
          "Article 33 asks whether the breach is likely to result in a risk to people's rights and freedoms. If it is, the supervisory authority must be told within seventy-two hours. In the UK that is the Information Commission, which replaced the Information Commissioner on 30 September 2026 and still publishes its guidance as the ICO.",
          'Article 34 asks whether that risk is high. If it is, the people affected must be told without undue delay - a different test, a different deadline, and a breach can be notifiable without being communicable.'
        ],
        points: [
          'Article 34(3)(a) - the data was unintelligible, through encryption or effective pseudonymisation.',
          'Article 34(3)(b) - subsequent measures mean the high risk is no longer likely to materialise.',
          'Article 34(3)(c) - individual communication would take disproportionate effort, so a public communication is made instead. This substitutes a communication; it does not remove one.'
        ]
      },
      {
        heading: 'Assessing severity: template or free text',
        body: [
          'Either works. A breach settled in an afternoon can be judged in the decision itself, in your own words - requiring a structured assessment would push people to record breaches later, and the seventy-two hours runs from when you became aware whatever anybody is doing about it.',
          "The structured option works through the factors in WP29's WP250, which the ICO and the EDPB both follow: the type of breach, the nature and sensitivity and volume of the data, how easily people can be identified, the severity of the consequences, whether any of them are children or otherwise vulnerable, and how many are affected. It proposes an answer to both statutory questions, and serves a breach under either law or both, because Articles 33 and 34 read the same in each.",
          'It proposes. The decisions remain acts a named person records with their reasoning, and the band appears beside them rather than in place of them.'
        ]
      },
      {
        heading: 'If you are the processor',
        body: [
          'Your obligation under Article 33(2) is to tell the controller without undue delay. You do not notify the authority in your own right, and no seventy-two hour clock is shown - setting your role correctly is what makes the platform stop offering you the wrong deadline.'
        ]
      },
      {
        heading: 'If you are a telecoms or internet provider',
        body: [
          'A provider of a public electronic communications service has its own breach duty under PECR regulation 5A. Mark the legal entity as a public communications provider on the Organisation page, and each of its breaches asks whether it arose in providing the service.',
          "Where it did, or until that is answered, a second seventy-two hours runs beside Article 33's. It has no risk test: the Information Commission is told of every such breach. The subscribers or users affected are told without undue delay where it is likely to adversely affect their personal data or privacy, unless the Commission has accepted the data was unintelligible.",
          'Article 95 of the UK GDPR means Article 33 does not add a second duty where reg 5A applies. If that is your position, record the Article 33 decision as not required and cite Article 95.'
        ]
      },
      {
        heading: 'Decisions, including the ones nobody required',
        body: [
          'Contacting an insurer, calling the police, telling a partner organisation, offering credit monitoring - none of it is required by the Regulation, and all of it is worth an audit trail. Each is recorded the same way, and what separates them is the provision relied on: an Article reference where the law compelled it, blank where you chose to act.',
          'Every decision needs its reasoning, including "not required". That sentence is what a regulator would ask about.',
          'Decisions are appended, never edited. Changing your mind is a second decision, and the sequence shows how the judgement developed.'
        ]
      },
      {
        heading: 'What the platform will not do',
        body: [
          'It will not decide whether a breach is notifiable, and it will not notify anybody. It works out which obligations are engaged, tracks the seventy-two hours, and says which parts of Article 33(3) are not yet recorded. A person makes each call.',
          'A missed deadline does not remove the obligation. Article 33(1) still requires notification, accompanied by the reasons for the delay, and the platform says so rather than turning the task green.'
        ]
      },
      {
        heading: 'Which authority to tell',
        body: [
          "A breach takes its entity's law: UK, EU, or both, and an entity under both can narrow it. Each law brings its own authority, each with its own seventy-two hours from awareness, listed on the breach under 'Notifications to supervisory authorities'. Under UK law that is the Information Commission. Under EU law it is the lead supervisory authority where the entity is established in the EU, as recorded on the Organisation page.",
          "Where EU law applies and the entity has no EU establishment, there is no one-stop shop: the EDPB's breach guidelines (9/2022) expect the authority of each member State where affected people live to be told. Tick those States on the breach. Germany has an authority per Land, so choose which when you record the notification.",
          'Record each notification as its own decision and say which authority it went to; the platform will not take one without that where more than one is owed. The risk assessment, a decision that notification is not required, and the decision about telling the people affected are shared, because Articles 33 and 34 read the same in both laws.'
        ]
      },
      {
        heading: 'Breaches of law enforcement processing (Part 3)',
        body: [
          "Where the entity is a competent authority, a breach of its law enforcement processing is notified under ss.67–68 of the Data Protection Act 2018 rather than Articles 33–34. Choose the regime on the breach; it starts as the entity's new records do. The thresholds and the seventy-two hours are the same, and the decisions cite the sections.",
          "There is one difference. Telling the people affected may be restricted, wholly or partly, as far and as long as is necessary and proportionate, on the same four grounds as a request (s.68(7)): to avoid obstructing an inquiry, to avoid prejudicing crime work, to protect public security, or to protect others' rights. Where it is, the Information Commission cannot require you to tell them (s.68(8)). Record it as a decision not to tell them, citing the ground, and when it will be looked at again.",
          'Where exemption is required to safeguard national security, s.78A lifts both duties - notifying the Commission and telling the people affected. Cite it on the decision instead.'
        ]
      }
    ],
    related: ['risks', 'service-levels', 'audit', 'ropa']
  },
  {
    id: 'information-requests',
    title: 'Freedom of information requests',
    summary:
      'Record every request for information a public authority holds, under FOIA, the EIR or the Scottish Acts, and run the twenty working days to answer it.',
    path: '/app/information-requests',
    keywords: [
      'foi',
      'foia',
      'freedom of information',
      'freedom of information act 2000',
      'foisa',
      'foi(s)a',
      'scotland',
      'eir',
      'environmental information',
      'environmental information regulations',
      'ei(s)r',
      'public authority',
      'twenty working days',
      '20 working days',
      'refusal notice',
      'section 17',
      'exemption',
      'public interest test',
      'information commission',
      'scottish information commissioner',
      'internal review',
      'disclosure log',
      'school days',
      'archive'
    ],
    sections: [
      {
        heading: 'Who it is for',
        body: [
          'A public authority must answer requests for the information it holds: in England, Wales and Northern Ireland, and for UK-wide bodies, under the Freedom of Information Act 2000; in Scotland, under the Freedom of Information (Scotland) Act 2002. Environmental information is answered under the environmental information regulations of each instead.',
          'An owner sets which Act applies to each entity on the Organisation page, and whether it is a school or an archive, which get longer. Setting an Act also marks the entity as a public authority for the Data Protection Act 2018, because the two mean the same thing. Where an authority is covered only for some of its information, such as a GP practice for its NHS work, say what for: it is shown on every request.'
        ]
      },
      {
        heading: 'Record it the day it arrives',
        body: [
          "Anyone can ask, for any reason, and need not name the law. Do not ask why they want it. A request under either Act must be in writing - an email, a letter, a web form or a social media message all count - with the requester's name and an address for the reply. A request for environmental information need not be: record a phone call or a conversation too.",
          "Under the Acts a pseudonym makes a request invalid, so mark a name that looks like one and ask for the real name. Record only the name, the address and what was asked. The register is restricted to the people who handle requests, because the name and address are the requester's personal data.",
          'A request imported from another platform keeps its real dates, so its twenty working days and any review read as they would have here. Its extensions, the grounds it was refused on and its review show as recorded in that platform, and any case file it came with is listed on its page. It shows as not yet confirmed until a person checks it. Imported requests count in the figures by their real dates, and the figures say how many were imported.'
        ]
      },
      {
        heading: 'How the twenty working days are counted',
        body: [
          "From the day after the request arrives. Under FOIA and the EIR, a working day is not a weekend, Christmas Day, Good Friday or a bank holiday in any part of the UK, so a Scottish or Northern Irish bank holiday stops an English authority's clock too. Under the Scottish Acts, only Scotland's bank holidays count.",
          'Where you need more to identify what is wanted, ask and record it. Nothing is owed until they answer, and the twenty days start again from the answer.'
        ],
        points: [
          'Environmental requests can be extended to forty working days, but only where they are both complex and voluminous, and you must say so within the first twenty.',
          'Schools and academies have the twentieth school day, never later than the sixtieth working day. Give the school-days date on the request; without it, the sixtieth is shown.',
          'Archives have thirty working days for transferred public records not designated open.',
          'Under FOIA you may take longer to weigh the public interest, but the refusal notice saying so is still due in the twenty days. The Scottish Act has no such extension.'
        ]
      },
      {
        heading: 'Decisions, exemptions and refusals',
        body: [
          'Record each step and judgement on the request page, with the reason: whether the information is held, each exemption or exception applied, a fees notice and its payment, the cost limit, a vexatious or repeated request, a transfer, and advice given. Decisions are kept, never edited: a changed mind is a new decision.',
          'An absolute exemption needs no public interest test. A qualified one does, and every environmental exception does, with a presumption in favour of disclosure; record the factors on each side. Where the public interest in disclosure wins, record the weighing anyway and say it withholds nothing: it stays on the record, and does not count as a refusal. Four environmental exceptions cannot withhold information on emissions, so you are asked whether it is.',
          'Where something is refused, the response is a refusal notice, and you confirm it says what the law requires before recording it as sent.'
        ],
        points: [
          'Fees: the days from the notice to payment do not count. The fee lapses after three months under the Acts, or sixty working days under the environmental regulations.',
          'Cost limit: FOIA only counts determining whether it is held, locating, retrieving and extracting, at £25 an hour, against £600 for central government and £450 for everyone else; the Scottish Act is £600 at £15 an hour. The environmental regulations have no cost limit.',
          'Public interest: under FOIA alone you may take longer to weigh it, if the refusal notice saying so, with an estimated date, went out within the twenty days. The clock then runs to that date.',
          'Deadlines: a task goes to the handler, or the privacy team, when a response is due within five working days or overdue.'
        ]
      },
      {
        heading: 'Responding, and requests for their own data',
        body: [
          'Record the response when it is sent: what it came to (released in full or in part, withheld in full, the request refused as a whole, or not held), a sentence on what was sent and withheld, and where the letter is kept. What it came to is counted in the figures, so it has to agree with the decisions: a response released in full cannot have an exemption recorded against it, one that withholds anything needs the ground recorded first, a request refused as a whole needs the cost limit, a vexatious or repeated request, or manifestly unreasonable, and released in full or not held has to match what the record says is held. If the outcome was recorded wrongly, or the response came before the outcome was asked for, record it under the response; the change is audited. A refusal must say which exemption applies and why, how to complain to you, and how to go to the regulator - the Information Commission, or in Scotland the Scottish Information Commissioner. The request page lists what each regime requires.',
          "A request for the requester's own personal data is exempt from freedom of information and is a subject access request instead. Convert it on the request page: a subject access request is recorded with the month running from the day the request arrived, and the two records point at each other."
        ]
      },
      {
        heading: 'A public form, if you want one',
        body: [
          'On this page, an owner or privacy administrator can create a web form for an entity an FOI Act applies to, and publish its address on your freedom of information page. People can then make a request without an account. Each submission is recorded here as arriving by web form, the twenty working days start at once, and a task goes to the team. The requester gets a reference and the date the response is due, and nothing else.',
          'The form asks only what a valid request needs: a real name, an address for the reply, and a description of the information. It never asks why they want it. It asks whether the information is about the environment, so the request is filed under the right rules; check that when you pick it up.',
          'Somebody asking for information about themselves is turned back before anything is recorded, and sent to your data protection request form for the same entity if there is one. That form, in turn, points people to the FOI form when they want other information you hold.',
          "It can be shown inside a page of your own website in the same way as the data protection form: list the websites under 'Show it on your website' and paste the frame. Keep the frame's title, which screen readers announce; public bodies must meet the accessibility regulations on their own pages too. Its logo, colours and 'Powered by Waivern' line follow the organisation's appearance, set on either register, unless the form has its own."
        ]
      },
      {
        heading: 'Reviews and the regulator',
        body: [
          'A requester who is unhappy with the response, or got none in time, can ask you to look again. Record the request for review on the request page: what they are unhappy with, in their words, and when it arrived, which starts the review clock. Only one review of a request is open at a time.',
          'Record the outcome when the review notice is sent: whether the decision stands, changed in part or was reversed, who reviewed it, and whether more was released. The notice must tell them they can go to the regulator, and you confirm it does.',
          'If they apply to the Information Commission, or in Scotland the Scottish Information Commissioner, record each step of the case as it happens: the application, enquiries, notices, any appeal, and the case closing. A decision notice that requires steps gives a date to take them by, and a task reminds you a week before.'
        ],
        points: [
          'FOIA: the code of practice asks for an internal review within 40 working days of the response, decided within 20 working days, or 40 in exceptional cases.',
          'Environmental information: reconsideration under EIR regulation 11, asked for in writing within 40 working days and decided within 40.',
          'Scotland: review is a legal right (FOI(S)A sections 20 and 21, EI(S)R regulation 16), asked for in writing within 40 working days and decided within 20. An application to the Commissioner comes only after it.',
          'Late requests for review: you need not accept one asked for after the last day. Say whether you do, and why.',
          'Appeals: either side can appeal a decision notice, to the First-tier Tribunal within 28 days, or in Scotland to the Court of Session within 42. Steps an appeal affects need not be taken while it is pending.'
        ]
      },
      {
        heading: 'The figures',
        body: [
          "'Figures by year and quarter', on the register, gives the numbers authorities publish and the regulators ask about, for the requests received in a calendar year or quarter, from midnight UK time: how many came in under each regime, how many were answered in time, late or are overdue now, what the responses came to, which exemptions and exceptions were relied on and in how many requests, and how reviews and cases before the regulator went.",
          'In time means by the deadline the law sets, including any extension it allows. The rate is answered in time out of those whose time has run, so requests still in time, waiting for clarification or closed without a response being owed do not lower it. It is rounded down, so one late response never shows as 100%. A request under both an Act and its environmental regulations is counted under each, judged by the deadline for that part (a FOIA public interest extension moves only the FOIA part), and once in the total. Reviews and cases are counted with the request they are about, so a quarter settles once its requests have run their course.',
          'Counts only: no requester is named, so the figures can go into a board paper or onto your website. Responses recorded before the outcome was asked for are shown as not recorded until somebody records it on the request.'
        ]
      }
    ],
    related: ['data-subject-requests', 'complaints', 'organisation', 'exports']
  },
  {
    id: 'data-subject-requests',
    title: 'Data subject requests',
    summary:
      'Record every request from a person exercising their rights, run the month to answer it, and keep the reasoning for each decision.',
    path: '/app/requests',
    keywords: [
      'dsar',
      'sar',
      'subject access',
      'access request',
      'article 15',
      'erasure',
      'right to be forgotten',
      'article 17',
      'objection',
      'object',
      'article 21',
      'rectification',
      'portability',
      'restriction',
      'one month',
      'extension',
      'article 12',
      'direct marketing',
      'rights request',
      'article 19',
      'recipients',
      'search',
      'reasonable and proportionate',
      'processor',
      'article 28',
      'article 18(1)(d)',
      'lia',
      'legitimate interests assessment',
      'balancing test',
      'timeliness',
      'on time',
      'response times',
      'export',
      'metrics',
      'web form',
      'intake',
      'public form',
      'privacy notice',
      'exemption',
      'schedule 2',
      'schedule 3',
      'schedule 4',
      'adoption records',
      'special educational needs',
      'section 24',
      'manual unstructured data',
      'serious harm',
      'health professional',
      'immigration exemption',
      'social work',
      'education records',
      'child abuse data',
      'part 3',
      'law enforcement',
      'restriction',
      'section 45'
    ],
    sections: [
      {
        heading: 'Record it the day it arrives',
        body: [
          'A request can come by any route - email, a letter, a phone call, a message on social media, a comment to a member of staff - and need not name the law or the right. The month runs from when it arrived, not from when it reached the right person, so record it as soon as anybody recognises it.',
          "Record only what you need: who is asking, how to reach them, and what they asked for. The register is restricted to the people who handle requests, because each entry is the requester's own personal data."
        ]
      },
      {
        heading: 'A public form, if you want one',
        body: [
          'On the requests page, an owner or privacy administrator can create a web form for an entity and publish its address in the privacy notice. People can then make a request without an account. Each submission is recorded here as arriving by web form, the month starts at once, and a task goes to the privacy team.',
          "The form shows nothing back except a reference and the deadline, so nobody can use it to find out about anybody's request. It takes no identity documents: if you reasonably doubt who is asking, ask afterwards, as for any request. It limits how often one address can submit, keeping only a scrambled form of the address for a day.",
          'It is one route among many. The form says so, and so must you: a request by email, by post or in person counts the same. Withdraw a form and its address says it is no longer taking requests.',
          'Each form also takes complaints about how personal data was handled (DPA 2018 s.164A) unless you switch that off for it. Those go to the complaints register.',
          "To show the form inside a page of your own website, open 'Show it on your website' on the form, list the websites that may show it, and paste the frame it gives you. Only the websites listed can show it; every other site is refused, so nobody can show your form inside a page made to look like yours. Each website must use https and be named in full, with no wildcards, up to ten per form. The optional resize script grows the frame to fit the form. The form sets no cookies, so it works the same in browsers that block third-party cookies.",
          "Under 'Appearance of your forms', an owner or privacy administrator sets how every public form looks, data protection and freedom of information alike, so a logo is uploaded once and a new form starts with it: a logo (PNG, JPEG or WebP, up to 256 KB, never SVG, which can carry script), an accent colour for links and the button, and the page background. The background can be a colour of your own, or transparent when the form is in a frame, so it sits on your page like part of it; its text stays dark, so that page must be light and must not ask for a dark colour scheme, as browsers put a solid backdrop behind a frame whose colour scheme differs from the page's. Colours are checked as you save them: text and buttons must keep a contrast of at least 4.5:1, the level WCAG 2.2 AA sets and public bodies must meet. A small 'Powered by Waivern' line sits at the foot of the form and opens Waivern's website in a new tab; switch it off to show only your own name, and the browser tab then names only the form. A form can have an appearance of its own, for an entity with its own brand: untick 'Use the organisation's appearance' on that form; ticking it again puts the form back."
        ]
      },
      {
        heading: 'How the month is counted',
        body: [
          'From the day the clock starts to the same date next month. Where next month has no such date, the last day of the month. Where that falls on a weekend or a bank holiday, the next working day. That is how the ICO counts it, and the deadline shown is worked out that way.',
          'The clock starts on receipt, unless you had reasonable doubt about who was asking and asked for proof. Then it starts when the proof arrives. Record how identity was checked, never a copy of the document.',
          "A request takes its entity's law: UK, EU, or both. Under EU law, deadlines move off weekends only, because public holidays differ between member States. Under both, the EU deadline is the one shown: the month is the same in each, and UK law only ever adds time (the clarification pause and bank holidays), so the EU deadline is never later. The UK reliefs can still be recorded, but they answer the UK obligation only and do not move the deadline. A request keeps the law it was recorded under, so changing the entity's law later never moves a deadline already running."
        ],
        points: [
          'Extension: up to two more months, for complexity or number of requests, decided and explained to the person within the first month. Only once.',
          "Pausing for clarification: UK only, for requests received from 5 February 2026, when the Data (Use and Access) Act 2025's changes to the time limits came into force. Where you hold a lot about somebody and genuinely need to know what they want, the month stops until they answer. The EU GDPR has no such pause, and a request recorded under EU law is not paused.",
          "Each request keeps the law it was recorded under. Changing the organisation's default never moves a deadline already running."
        ]
      },
      {
        heading: 'Where to look',
        body: [
          'Say who the requester is to you - customer, employee, applicant - and the request lists, from the ROPA, the processing activities about people like them, the systems those activities run on, and the suppliers and other recipients they disclose to. A recipient with the same name as a supplier on the register is listed as that supplier.',
          'Record what each search found: nothing held, found, found and acted on, or found and deliberately not acted on - which needs a reason. Add anywhere the ROPA does not mention, and consider whether the ROPA should. Under UK law the search need only be reasonable and proportionate; this list is how you show it was.'
        ]
      },
      {
        heading: 'Telling recipients',
        body: [
          "Once data has been rectified, erased or restricted, Article 19 requires each recipient that holds it to be told, unless that proves impossible or involves disproportionate effort. Record each one as told, or why not. A recipient found not to hold this person's data needs nothing.",
          'The platform will not close a request while a recipient is still to be recorded. If the person asks, tell them who the recipients are.'
        ]
      },
      {
        heading: 'When you are the processor',
        body: [
          'A processor does not answer the person. Pass the request to the controller without delay and help them answer it, as Article 28(3)(e) and your data processing agreement require. Record who it went to, when, and what help was given; the request can then be closed.'
        ]
      },
      {
        heading: 'Objections',
        body: [
          'An objection to direct marketing is absolute: the processing stops, and there are no grounds on which to refuse. The platform will not record one as overridden.',
          'Where the marketing is by email, text or phone, stopping it also meets the opt-out rules in PECR (regulations 21 and 22), or for an EU request the national law implementing the ePrivacy Directive. Keep the person on a suppression list rather than deleting them, even if they also asked for erasure, so they are not marketed to again. The platform records the objection; the marketing consents themselves are outside it.',
          "An objection to processing on public task, legitimate interests or recognised legitimate interests can be overridden only on compelling legitimate grounds that outweigh the person's interests, or for legal claims - and the burden is yours. Record the grounds in the decision. Consider restricting the processing while you decide.",
          'Processing on any other basis is not open to objection under Article 21. Processing on consent stops when consent is withdrawn; anything else may be an erasure or restriction request in different words.',
          'Decide an objection once for each processing activity it is about. The form offers the activities found in where to look, and suggests the basis from the ROPA; if the ROPA is wrong, correct it there.',
          'While you weigh an objection to public task or either kind of legitimate interests, the person may have the processing restricted (Article 18(1)(d)). If they asked, the platform will not record the restriction as refused until the objection is decided.',
          'An upheld objection means the processing stops for this person. The request will not close until that activity is recorded as acted on in where to look.'
        ]
      },
      {
        heading: 'Requests about law enforcement processing (Part 3)',
        body: [
          "Where the entity is a competent authority, a request about its law enforcement processing is recorded under Part 3 of the Data Protection Act 2018. It starts there when the entity's new records do and every right asked for is one Part 3 gives; otherwise it starts under the UK GDPR, and can be moved. Part 3 gives access (s.45), rectification (s.46), erasure or restriction (s.47) and the automated decision safeguards (s.50C); there is no right to object or to portability, and a Part 3 request cannot include them.",
          'The month is counted as under the UK GDPR (s.54): one month, extendable by two with notice and reasons inside the first, and paused while a reasonably needed clarification of an access request is awaited. The search need only be reasonable and proportionate (s.45(2A)).',
          "In place of the Schedule 2 and 3 exemptions, Part 3 lets the information you give (s.44(4)), access (s.45(4)) and the reasons for refusing rectification or erasure (s.48(3)) be restricted, wholly or partly, as far and as long as is necessary and proportionate: to avoid obstructing an inquiry or investigation, to avoid prejudicing crime work, to protect public security, or to protect others' rights. National security was taken out of those grounds on 5 September 2025; it is now the s.78A exemption. Privileged information is exempt under s.45A.",
          'Record each restriction as its own decision, with the reasons. The person is told of it and why, with their rights to ask the Information Commission to check (s.51), to complain to you and to the Commission, and to go to court - unless telling them would undermine the restriction, which the decision asks you to explain. The reasons are kept either way, because the Commission can ask for them.',
          "Where national security is the reason, choose the s.78A exemption instead. It applies only where exemption is required to safeguard national security, which the decision asks you to confirm, and records any Minister's certificate under s.79 - conclusive evidence that it is required, unless the Tribunal quashes it."
        ]
      },
      {
        heading: 'Exemptions',
        body: [
          "On a request under UK law, or under both (where the exemption answers the UK obligation only, and the form says so: under the EU GDPR the same information is owed unless Member State law restricts it under Article 23), record each exemption as its own decision and choose the paragraph of the Data Protection Act 2018 relied on, from Schedule 2 (crime and tax, immigration, regulatory functions, other people's information, legal privilege, references, exams, journalism, research and archiving) Schedule 3 (health, social work and education data, and child abuse data) or Schedule 4 (information another enactment restricts: human fertilisation and embryology information, adoption records and reports, statements and records of special educational needs, parental order records, and the Principal Reporter's information for a children's hearing in Scotland). The form shows the test the paragraph sets, and refuses a paragraph that does not reach the right decided: most of Schedule 2 Part 4 and the serious harm exemptions restrict only the right of access. An exemption applies only as far as its test is met, to the specific information, never to a whole request because part of it is caught.",
          "The immigration exemption (Schedule 2 paragraphs 4 to 4B) is for the Secretary of State only, and is decided for each right separately and afresh each time. The decision records how the person's vulnerability and rights were weighed, confirms a substantial risk of prejudice that outweighs the risk to them and is necessary and proportionate, and says whether the person was told - and if not, why telling them would prejudice immigration control.",
          "Withholding health data because access would be likely to cause serious harm (Schedule 3 paragraph 5) needs, unless you are a health professional yourself, the opinion of the appropriate health professional: the one responsible for the person's care, or the best placed of several, or a qualified one where none is available. Record the opinion on the request first. It counts only if given in the six months ending on the day you rely on it, and only if it would not be reasonable to consult them again; the decision asks why not.",
          'The same opinion, that the serious harm test is not met, is needed before a controller that is not a health professional discloses health data the person has not already seen (paragraph 6). Access requests remind you of it.',
          "The expectations-and-wishes exemptions for health and social work data, and child abuse data, apply only to a request made by a parent with parental responsibility, or by a person a court appointed to manage the person's affairs; the decision asks which. Child abuse data does not apply in Scotland.",
          "An entity that answers freedom of information requests is also offered 'Manual unstructured data (s.24)': paper that is not in a filing system, which is personal data only because the entity is an FOI public authority. Section 24(5) of the Data Protection Act 2018 lifts the duty to give access to it where the request does not describe it, or where complying would cost more than the appropriate maximum. The estimate follows the FOIA cost regulations whichever Act the entity answers under (s.24(7)): £600 for a central government body, £450 for any other, with staff time at no more than £25 an hour, counting only determining whether it is held, locating, retrieving and extracting it. The decision records the hours, the rate and the total, and is refused if the total is within the maximum. Under the cost condition they are still told whether such data is held (s.24(6)), unless confirming that alone would cost more than the maximum, which the decision asks you to explain. Where the request does not describe the data, s.24(6) does not apply and confirming is not required, though telling them how to describe it is the helpful course. It reaches only the paper; the rest of the request is answered as usual."
        ]
      },
      {
        heading: 'When people keep objecting',
        body: [
          "Each objection upheld or overridden counts against its activity, one per request, over twelve months. The count shows on the activity's ROPA record - numbers only, never who objected.",
          "Past the organisation's threshold - three by default, set on the requests page - the scheduler sends the activity's legitimate interests assessment back to its owner for review. Where there is no LIA, the task asks for one. A run of objections is evidence the people affected do not expect the processing, which is what the balancing test is meant to weigh."
        ]
      },
      {
        heading: 'Responding',
        body: [
          'Write the response in whatever you normally use for letters. Record here what was sent, when and how, and link to it if it is kept somewhere linkable.',
          'Anything short of doing everything asked - a refusal, an exemption, part of the data withheld - must tell the person why, and that they may complain to the supervisory authority and seek a judicial remedy. The platform will not record such a response without that.',
          'A late response is still owed, and is recorded with the reason it was late.'
        ]
      },
      {
        heading: 'How well you are answering',
        body: [
          'The requests page shows the last twelve months: how many requests arrived, of which rights, how many were answered on time and how many late, and the median days to respond. A request invoking several rights counts under each.',
          'Exports has the register as a spreadsheet, for anybody who handles requests: rights, dates, the deadline, each decision with its reasoning, and whether it was answered on time. Who asked and what they wrote stay in Govern. The monthly trends export carries the counts too.',
          'The Waivern Compliance Portal can read the same counts - never the requests - so its data subject rights procedure can state real response times.'
        ]
      },
      {
        heading: 'Deadlines and tasks',
        body: [
          'A week before a request falls due, and again once it is overdue, the scheduler raises a task for whoever is handling it, or for the privacy administrators if nobody is. The task is due on the statutory date, not on a service level.'
        ]
      },
      {
        heading: 'What the platform will not do',
        body: [
          'It will not answer the request or search your systems, and it redacts nothing on its own: on an access request the records your search found can be uploaded and redacted, each redaction decided by a person (see Records and redaction). It counts the month, lists where to look, refuses what the law does not allow, and keeps the record of who looked where, who decided what, and why.'
        ]
      }
    ],
    related: [
      'subject-access-records',
      'complaints',
      'breaches',
      'ropa',
      'tasks',
      'audit'
    ]
  },
  {
    id: 'subject-access-records',
    title: 'Records and redaction',
    summary:
      'Upload the records found for an access request, read each in full, redact what may be withheld with the reason, and decide once about each other person they name.',
    keywords: [
      'redaction',
      'redact',
      'workbench',
      'subject access',
      'disclosure',
      'third party',
      'third parties',
      'paragraph 16',
      'paragraph 17',
      'consent',
      'attestation',
      'section 173',
      'unreadable',
      'article 15(4)'
    ],
    sections: [
      {
        heading: 'Adding records',
        body: [
          "On an access request, 'Open the records' leads to the records your search found. Upload copies: PDF, Word (.docx), Excel (.xlsx), plain text or emails, up to 10MB each, several at once. Each is checked, scanned for viruses where the deployment runs a scanner, and hashed like any other document, and its text is read with the platform's own reader. The same file twice on one request is refused. Say where each was found, from the request's scope, so the search and its results are one view.",
          'Emails come in as .eml or Outlook .msg files, one message each, or as a mailbox exported as MBOX, which becomes one record per message. Each is read by the platform itself: its From, To, Cc, Date and Subject lines come first in the text you review, since the people they name are part of it, then the body, then the names of its attachments. Each attachment becomes a record of its own beneath its email, scanned for viruses and read the same way, so it is redacted and decided on its own; one already on the request is not added twice, and you are told. If any attachment is infected, or cannot be scanned, nothing from that email is kept. An attachment of a type the platform does not keep, such as a zip file, is listed as unreadable with the reason and stays inside the original email. An Outlook data file (.pst or .ost) is a whole mailbox and is refused: export the messages your search found from it, as .msg files (drag them out of Outlook into a folder) or as .eml or MBOX from another mail client. A scan, a photograph, a password-protected PDF or an old .doc has no text the platform can read. It is kept and listed with the reason, counted by reason, and never silently skipped.',
          'The originals are never altered. Altering, defacing, blocking, erasing, destroying or concealing information to stop it being disclosed is an offence (Data Protection Act 2018 s.173), so do not delete or change anything in your own systems because a request has been made.'
        ]
      },
      {
        heading: 'The workbench',
        body: [
          "Open a record to read its full text. Select text and either redact it, choosing the reason from the list for the request's law and saying why, or mark it as a mention of a third party. Under the UK GDPR the list is the Data Protection Act 2018 Schedules 2 to 4 and \"not the requester's personal data\", which is not an exemption and is not counted as one. Under Part 3 it is the s.45(4) grounds, s.45A privilege and s.78A national security. For a request under EU law, or both, it is Article 15(4), not the requester's data, and a restriction under Member State law, which asks for the provision and its test in words.",
          "Some reasons need more first. Redacting health data for serious harm (Schedule 3 paragraph 5) needs the appropriate health professional's opinion, recorded on the request within the last six months, that the test is met. A paragraph with tests of its own, such as the immigration exemption or the parent request paragraphs, must already be recorded as a decision on the request, where those tests are checked.",
          'Where telling the requester the reason would itself undermine its purpose, tick that and say why: the reason is then left out of the disclosure. Click anything marked to see what was decided, by whom and why, and to decide again: disclose it after all, or change its span or reason, each with the reason for the change. Nothing is overwritten; every decision is kept.',
          "Then say what happens to the record as a whole: released with its redactions, withheld entirely under a provision, or left out as not the requester's data. An entity that answers freedom of information requests can also leave out manual unstructured data under s.24, once the s.24 decision is recorded on the request. Last, record that you have read it in full, including what was not highlighted. That statement is yours, under your name, and any later change to the record clears it."
        ]
      },
      {
        heading: 'Suggestions',
        body: [
          "A record can be searched for identifiers by their shape - email addresses, telephone numbers, postcodes, card and national insurance numbers - with no model. The requester's own contact details are left out. Where an administrator has set up the organisation's own model for reading subject access records and confirmed its terms, the record can also be read by the model, one part at a time, for other people (including indirect identifiers and people identified as the source of information), special category data about them, passages that may be exempt, and passages not about the requester.",
          "Before anything is sent, the requester's name is replaced with a placeholder, and identifiers found by shape are replaced with tokens the platform maps back afterwards. The record is sent as data, never as instructions. Every quote the model returns must be found in the text; any that cannot be is left out and counted. The requester's forename alone is not replaced, so that another person with the same forename is not hidden from the model.",
          'Everything found is a suggestion, shown in blue, with where it came from and, for the model, its words. Nothing is redacted until you take a suggestion up - as a mention of a person on the third parties panel, or as a redaction with a reason and your own explanation - and you can take up a different span than was suggested. Reject one with the reason it is not to be redacted; rejected suggestions are kept with that reason, under your name, and the approver of the disclosure sees them: every one about somebody else, and a sample of the rest. A record cannot be attested while any suggestion on it is undecided. The model misses things: read the whole record either way.',
          'Every reading is recorded with the model, the version of its instructions, counts of what was replaced and found, and a hash of what was sent, never the text. If the model fails or its answer cannot be read, that is said on the record, and the record stays reviewable by hand.',
          'To read every record of a request at once, use Read every record on the records page, by the model or by pattern. The records are read in the background, so you can carry on working or leave; the page shows how many are waiting, being read and read, and lists any that could not be read with the reason. A record already read this way is not read again, so asking twice is safe, and a record whose reading failed can be asked for again. Stop reading the rest takes off the queue whatever has not started. Each record is read on behalf of the person who asked, and only while they can still handle the request; the reading is recorded under their name, as if they had read it on its own.'
        ]
      },
      {
        heading: 'How suggestions are taken up',
        body: [
          "From the requests register, 'How suggestions are taken up' counts the suggestions made for every request you handle: how many were taken up and how many rejected, by where they came from (a pattern, a model, or carried across records) and by what they were about. For a model it counts each version of its instructions apart, so you can see whether a change helped, and whether the model is worth its cost at all. It holds counts only."
        ]
      },
      {
        heading: 'Across records',
        body: [
          'Email threads quote earlier messages, and the same person is named in record after record. Text you redact, or mark as naming a person on the third parties panel, is looked for in every other record that may be released. Quoting marks at the start of lines, line breaks and capitals are ignored when comparing, and only whole words match, so a short name is not found inside a longer word. Records withheld or left out are not searched: nothing of them is disclosed.',
          "Where it appears with nothing decided about it, the records page says how many places in which records, and offers to propose them. Each becomes a suggestion in the record it was found in, saying which record it was redacted or marked in, and a person's name is proposed as theirs. Take it up or reject it with a reason like any other; a place already decided, either way, is not proposed again. Proposing clears the attestation of each record it adds to, since that record now has something undecided.",
          'The disclosure cannot be submitted while text redacted in one record appears undecided in another: a person redacted in one place and disclosed in the next is identified all the same, and once released that cannot be taken back. Rejecting a proposal of redacted text leaves those words in the record, and the leak check refuses any pack in which words redacted anywhere still appear: where they should be disclosed after all, decide that in the record they were redacted in too.'
        ]
      },
      {
        heading: 'Third parties',
        body: [
          'Schedule 2 paragraph 16 is decided about a person, not a phrase. Add each person to the third parties panel with a label the team will recognise, then record once in what capacity they appear, whether paragraph 17 applies (a health, social work or education worker acting as such, where disclosure is treated as reasonable), where consent stands, and whether to disclose or redact, with the reasons weighed under paragraph 16(3).',
          'Each mention, marked in the records, follows that decision, and is confirmed in the record it is in: tick each one you have checked. Changing the decision about a person sends every mention of them back to be confirmed, and clears the attestation of every record that mentions them. Removing a name is not always enough: a role, a date or "a neighbour reported" can identify a person to a requester who knows the circumstances.'
        ]
      },
      {
        heading: 'What is recorded about the people doing it',
        body: [
          'When each person first opened each record, every action they took, and when they attested it are recorded, shown to the person who approves the disclosure, and kept in the audit trail. The workbench says so where you work. It is information for the approver, not a gate. The audit trail refers to the text by position and hash, never by the words themselves.'
        ]
      }
    ],
    related: ['subject-access-disclosure', 'data-subject-requests', 'audit']
  },
  {
    id: 'subject-access-disclosure',
    title: 'The disclosure pack and its approval',
    summary:
      'Build the pack for an access request, check nothing redacted is left in it, have it approved, by a second person where there is one, then release it.',
    keywords: [
      'disclosure',
      'pack',
      'approve',
      'approval',
      'approver',
      'second person',
      'sign-off',
      'handler alone',
      'sole trader',
      'sample',
      'leak check',
      'covering letter',
      'schedule',
      'release',
      'checked by eye',
      'marker',
      'zip'
    ],
    sections: [
      {
        heading: 'What the pack holds',
        body: [
          "From a request's page, 'The disclosure' builds the pack once every record is decided and attested and no redaction is left undecided. Each record released is set out afresh as a text PDF from the text that was read, with every redaction replaced by a marker, so nothing redacted is underneath and nothing from the original file (comments, earlier revisions, metadata) comes with it. The layout is not kept, and the schedule says so. A record with characters the PDF font cannot show is given as a plain text file instead, and the schedule says that too.",
          "Records are numbered, not named, because a filename can name somebody else. An email's attachments are records of their own, numbered straight after it. The pack also holds a schedule of every record found, saying what was given, what was left out and the law relied on, and the covering letter, which starts from the request and is yours to edit: what is enclosed, what was left out and why, and the right to complain to you (s.164A), to the regulator, and to the courts (Article 12(4)); under Part 3, the rights in ss.51 and 167 instead.",
          "The pack also holds a statement of how the requester's data is used, which Article 15 requires alongside the copy (under Part 3, s.45(2)). It is built from the processing activities in the request's scope where their data was found: for each, the purposes, the categories of data, the recipients, how long it is kept, any transfers abroad and their safeguards, and whether decisions are made about them by automated means; then where the data came from and their rights. An activity searched and found not to hold their data is left out. Keep the register of processing current, because this statement is only as good as it is.",
          'Where an activity in scope makes decisions by automated means, the generated letter names it and leaves a passage marked [To complete: ...] for you to explain the logic involved and its likely consequences: the register does not hold that. The pack cannot be submitted until the passage is written.',
          'Markers say only [redacted], or name the provision, as chosen on the requests page. Where telling the requester the reason would undermine its purpose, the reason is left out of the marker and the schedule whatever is chosen. The pack is a zip, downloaded and sent your usual way.'
        ]
      },
      {
        heading: 'Redacting outside the platform, and checking by eye',
        body: [
          'Where layout matters, or a record could not be read, redact it in your own tool and upload the result on the record, as a PDF or a plain text file: it is released in place of the generated one. Flatten it when you export. Mark the same passages in the workbench as well, so the leak check knows what to look for.',
          'If the uploaded version has no text the platform can read, or the original had none, the leak check has nothing to go on. Compare the two yourself and say so on the record: the statement is yours, under your name. The approver then sees that record in full, and the schedule says it was checked by a person rather than by machine.'
        ]
      },
      {
        heading: 'The leak check',
        body: [
          "Every file in the pack, the letter and the schedule included, is read back with the platform's own reader and searched for every passage redacted on the request, ignoring case, spacing, typographic quotes and words broken across lines. Any hit stops the pack and names the record. A passage redacted in one place and left in another counts, as does a name typed into the letter. It runs when the pack is submitted, when it is approved and when it is released."
        ]
      },
      {
        heading: 'Approval',
        body: [
          'A second person approves the pack: somebody with the approver role, a privacy administrator or an owner, and never the person who submitted it. The DPO, as a member with the approver role, is the natural choice. They get a task, and see the counts by provision and by reviewer, the leak check, the letter, and how long each reviewer had each record open before attesting it.',
          "Shown in full are changed decisions, other people's special category data, Schedule 3 redactions, whole records left out and records checked by eye. The rest is a sample: a tenth of the other decisions, at least ten and at most fifty, drawn from a seed recorded when the pack was submitted, leaving out the decisions the approver made themselves (their share is shown). Each item must be opened and looked at. Disagreeing with any of them means returning the pack with the reason; submitting it again builds a new version with a new sample.",
          'The approval is of the pack as it was built, identified by the hash of its manifest. Any change to the records or decisions afterwards means it no longer holds, and the pack must be submitted again.'
        ]
      },
      {
        heading: 'Where there is nobody else to approve',
        body: [
          "A second person is the default, and the check worth keeping wherever there is somebody to do it. An organisation of one, or one where nobody else may see the requester's data, has nobody. For such a request, choose that the handler approves their own disclosure, when the request is recorded or from its page, with the reason. Choosing the handler alone takes the approver's capability, and the handler who submits must hold it too, since they approve next. The choice can be changed only until a disclosure is submitted.",
          'The handler then approves their own pack, but the approval is the same: every item shown in full and the sample must be opened, and the sample is drawn from all the decisions, theirs included. Take it as a second look rather than a formality: come back to it after a break, and read it as the requester will. The audit trail records the choice and its reason, and the exemption log says the disclosure was approved by the handler alone.'
        ]
      },
      {
        heading: 'Release',
        body: [
          "Once approved, a handler records when and how it was sent. The request's response is recorded from it, with the right to complain marked as given, and one decision is written to the request for each provision relied on, so the register and the refusal rules read the same record. A paragraph already recorded as a decision on the request is not recorded twice.",
          'When each person first opened the pack, each item the approver opened, and every submission, approval, return, release and download are recorded in the audit trail, and the page says so where you work.'
        ]
      }
    ],
    related: [
      'subject-access-records',
      'data-subject-requests',
      'tasks',
      'audit'
    ]
  },
  {
    id: 'subject-access-exemption-log',
    title: 'The exemption log',
    path: '/app/requests/exemptions',
    summary:
      'Every provision relied on to leave something out of a released subject access disclosure, with who decided, who approved and why.',
    keywords: [
      'exemption log',
      'exemptions',
      'provisions relied on',
      'withheld',
      'redacted',
      'regulator',
      'ICO',
      'spreadsheet'
    ],
    sections: [
      {
        heading: 'What it shows',
        body: [
          'One row for each provision relied on in each released disclosure: the request, when it was released and which version, the provision and its reason, how many passages were redacted in how many records, and how many records were withheld entirely. For third-party information, how many people it was about and where their consent stood. Then who decided, who approved the disclosure and whether that was a second person or the handler alone, the reasons they gave, and whether the requester was told the reason, or why not.',
          "It is built from the decisions the approver approved, as they stood when the disclosure was released, so it cannot disagree with them, and it never holds the redacted text. Leaving out information that is not the requester's personal data cites no exemption, so it is not listed. Only disclosures that have been released appear."
        ]
      },
      {
        heading: 'Showing it to the regulator',
        body: [
          'Download it as a spreadsheet from Exports. Together with the audit trail for a request, it shows what was left out, on what basis, by whom and why. Like the register, it is open to the people who handle requests, for the entities they handle.'
        ]
      }
    ],
    related: [
      'subject-access-disclosure',
      'subject-access-records',
      'data-subject-requests',
      'exports'
    ]
  },
  {
    id: 'complaints',
    title: 'Data protection complaints',
    summary:
      'Record each complaint a person makes to you about how their data was handled, acknowledge it within 30 days, and keep what you looked into and what you told them.',
    path: '/app/complaints',
    keywords: [
      'complaint',
      'complaints',
      '164a',
      'section 164a',
      'dpa 2018',
      'data use and access act',
      'duaa',
      'acknowledge',
      'acknowledgement',
      '30 days',
      'thirty days',
      'undue delay',
      'outcome',
      'grievance',
      'information commission',
      'ico',
      'regulator',
      'progress update',
      'deadline',
      'task',
      'timeliness',
      'metrics',
      '164b',
      'return',
      'counts',
      'web form',
      'public form',
      'complaint form',
      'online',
      'intake'
    ],
    sections: [
      {
        heading: 'What the law requires',
        body: [
          'Section 164A of the Data Protection Act 2018, inserted by the Data (Use and Access) Act 2025 and in force from 19 June 2026, lets a person complain to you if they think their personal data has been handled in breach of the UK GDPR. You must make complaining easy, acknowledge each complaint within 30 days of receiving it, take appropriate steps to respond without undue delay, and tell them the outcome.',
          'Appropriate steps include making enquiries into what they complained about, as far as is appropriate, and keeping them informed of progress. The register keeps a dated record of both.',
          'The EU GDPR has no equivalent duty. A complaint recorded under EU law shows no statutory period, but the register still holds it and measures it against your own targets.'
        ]
      },
      {
        heading: 'Record it the day it arrives',
        body: [
          'A complaint can come by any route, and need not use the word. It often arrives inside a reply about a request: if the person is unhappy with how you handled it, that is a complaint as well as part of the request. Record it separately, linked to the request, because the 30 days to acknowledge it run on their own.',
          'Record only what you need: who is complaining, how to reach them, what it is about and what they said. The register is restricted to the people who handle requests, for the same reason.',
          "The right is the data subject's own. Somebody acting for them is recorded as their representative, with whether their authority was checked."
        ]
      },
      {
        heading: 'Taking complaints online',
        body: [
          'The Act gives a complaint form that can be completed electronically as its example of making complaining easy. The public request form does this: unless you switch it off for a form, it asks people whether they are making a request or a complaint. A complaint sent through it is recorded here as received by web form, the 30 days start at once, and a task goes to the privacy team.',
          'As for requests, the form shows nothing back except a reference and the date it must be acknowledged by, takes no identity documents, and limits how often one address can submit - requests and complaints counted together. If the person gives the reference of an earlier request, it is kept with what they wrote; link the complaint to the request yourself once you have checked it is theirs.',
          'Forms are created, switched and withdrawn on the requests page, by an owner or privacy administrator.'
        ]
      },
      {
        heading: 'How the 30 days are counted',
        body: [
          'The Act says the period begins when the complaint is received, so the day it arrives is the first day. A complaint received on 1 July must be acknowledged by the end of 30 July. These are calendar days: unlike the month for a request, nothing moves off a weekend or a bank holiday.',
          'An acknowledgement after the 30 days is still recorded, with the reason it was late. Sending the outcome within the 30 days counts as the acknowledgement if nothing else did.',
          "A complaint takes its entity's law. Under both UK and EU law it has the 30 days, because the duty applies wherever UK law does; the EU GDPR sets no period of its own."
        ]
      },
      {
        heading: 'Your own targets',
        body: [
          'The Act sets no figure for "without undue delay" or for how often to update the complainant. On the complaints page an owner or privacy administrator sets the organisation\'s own: by default an outcome within 30 days of acknowledging, and an update at least every 30 days while it is open. The register measures against these and says they are yours, not the law\'s.',
          'Telling the complainant the outcome after your target needs a reason. That reason is how the record shows the delay was not undue.'
        ]
      },
      {
        heading: 'The outcome',
        body: [
          'Write the letter in whatever you normally use. Record here whether the complaint was upheld, partly upheld or not upheld, what they were told, anything you are changing because of it, and where the letter is kept.',
          'The Act does not require you to tell them they may complain to the Information Commission, but the Commission will expect it, and the form asks.',
          'A complaint cannot be closed without an outcome unless the complainant withdrew it.',
          'A complaint imported from another platform keeps its real dates, so its 30 days and your targets read as they would have here. When it was acknowledged, last updated and answered shows as recorded in that platform, and any case file it came with is listed on its page. It shows as not yet confirmed until a person checks it.'
        ]
      },
      {
        heading: 'Deadlines and tasks',
        body: [
          "The scheduler raises a task for whoever is handling a complaint - or the privacy administrators, if nobody is - a week before the acknowledgement is due and again once it is overdue. It does the same for your outcome target and your update interval, saying that those are your own targets rather than the Act's. Each task is due on the date itself, not on a service level.",
          'The dashboard shows complaints to acknowledge this week, and any past the 30 days, to the people who handle them.'
        ]
      },
      {
        heading: 'How well you are handling them',
        body: [
          'The complaints page shows the last twelve months: how many arrived and about what, how many were acknowledged within the 30 days and how many late, how many outcomes were sent and how they came out, and the median days to the outcome. In time and late count only complaints s.164A applies to; outcomes are measured against your own target.',
          'The Waivern Compliance Portal can read the same counts - never the complaints - so a procedure it writes can state real figures. They are also what a return under section 164B would ask for, if one is ever required.'
        ]
      },
      {
        heading: 'When you are the processor',
        body: [
          "The duty is the controller's. As the processor, pass the complaint to the controller without delay, as your data processing agreement requires, and record that as the outcome. A joint controller can do the same for a part another controller is responsible for."
        ]
      },
      {
        heading: 'What the platform will not do',
        body: [
          'It will not decide whether a complaint is justified, write to the complainant, or report to the Commission. Regulations could one day require controllers to report how many complaints they receive (section 164B); none have been made, and the counts above are what would be needed.'
        ]
      }
    ],
    related: ['data-subject-requests', 'breaches', 'audit']
  },
  {
    id: 'cookies',
    title: 'Cookies and similar technologies',
    summary:
      'Inventory every cookie, pixel and stored item on your websites and apps, from Consent Analyser reports or by hand, and record the basis each relies on under UK PECR.',
    path: '/app/cookies',
    keywords: [
      'cookie',
      'cookies',
      'pecr',
      'regulation 6',
      'schedule a1',
      'storage',
      'access',
      'terminal equipment',
      'analytics',
      'statistics',
      'preferences',
      'functional',
      'strictly necessary',
      'consent',
      'opt out',
      'object',
      'duaa',
      'data use and access act',
      'consent analyser',
      'scan',
      'pixel',
      'local storage',
      'sdk',
      'cookie notice',
      'rescan',
      'reminder',
      'gaps',
      'scan now',
      'api token',
      'credits',
      'ireland',
      'irish',
      'dpc',
      'banner',
      'lifespan'
    ],
    sections: [
      {
        heading: 'Under PECR or the Irish ePrivacy Regulations',
        body: [
          "Each website or app records which ePrivacy law it is under: UK PECR, the Irish ePrivacy Regulations (S.I. 336/2011), or both, within its entity's. Under the Irish Regulations each item has its own basis, recorded beside its PECR one where both apply, and its own gaps, labelled with the law they come from.",
          "Irish law has only three bases (regulation 5): consent, storage solely to carry a communication, and storage strictly necessary for a service the person explicitly asked for. There is nothing like PECR's statistics or appearance exceptions. Following the Data Protection Commission's guidance note on cookies (April 2020), Govern also flags an analytics item without consent, quoting the Commission's own words that first-party analytics are unlikely to be an enforcement priority but are not exempt (pages 7 and 8); an advertising item on any basis but consent (page 6); and a strictly necessary item lasting longer than the organisation's threshold, 12 months by default (pages 3 and 13).",
          "For the whole website or app, it asks how long stored consent lasts before people are asked again (the Commission's outer limit is six months, pages 8 and 11; longer needs a justification), and six things about the banner: reject as prominent as accept, consent by purpose, nothing ticked in advance, no consent taken from scrolling, withdrawal as easy as giving, and the policies readable without cookies. These are asked only where something relies on consent.",
          'The lifespan threshold is set for the organisation on the cookies page, by an owner or privacy administrator. Any figure other than 12 months needs a specific justification, which is kept and recorded in the audit trail. A website under the Irish Regulations alone is scanned from the EU; one under both can be scanned from the UK or the EU, since a banner can differ by country and each law is judged on what its own visitors see.'
        ]
      },
      {
        heading: 'What the law requires',
        body: [
          "PECR regulation 6 restricts storing information on a person's device, or reading what is stored there. The Data (Use and Access) Act 2025 rewrote the exceptions into Schedule A1, in force from 5 February 2026. Something may be stored or read if one of these applies:"
        ],
        points: [
          'Consent, after clear and comprehensive information about the purpose (para 2).',
          'Solely to carry a communication over a network (para 3).',
          'Strictly necessary for a service the person asked for - security, fraud prevention, fault detection, authentication, remembering what they entered (para 4).',
          'Statistics: collected by the provider, solely to improve the service, shared only with someone helping to do that, with clear information and a simple, free way to object (para 5).',
          "Appearance and function: solely to adapt how a website or app looks or works to the person's preferences, with clear information and a simple, free way to object (para 6).",
          'Emergency assistance: solely to locate somebody who asked for help (para 7).'
        ]
      },
      {
        heading: 'Websites and apps',
        body: [
          'Add each website and app the organisation runs. Record, once for each, where people are told about cookies - the cookie notice - and how they object to statistics and preference cookies. Every statistics and appearance decision on that site is checked against both.',
          "This register covers UK law. The EU ePrivacy Directive has no statistics or appearance exception, so an EU site's analytics still need consent."
        ]
      },
      {
        heading: 'Uploading a Consent Analyser report',
        body: [
          "Download a run's report as JSON from the Waivern Consent Analyser and upload it on the website's page. Govern keeps the report as evidence, without its screenshots or any cookie values, and reads what the scan saw: each cookie, whether it was set before consent, and whether it was still collecting after Reject All.",
          'Nothing is added to the inventory automatically. New items, and items a previous scan found but this one did not, wait for somebody to accept or reject them. Rejecting needs a reason; something rejected that the next scan still finds is proposed again.',
          "Checks that failed become findings, as from any scanner. The analyser's checks predate the DUAA: it reports analytics before consent as a failure even where Schedule A1 para 5 may allow it. The finding says so - check the inventory before treating it as a breach.",
          "A report that was blocked by the site's bot protection is refused: it saw a block page, not the site. A report for another address is refused unless you confirm it belongs here."
        ]
      },
      {
        heading: 'Scanning from here',
        body: [
          'An owner or privacy administrator can save a Consent Analyser API token on the cookies page. The analyser checks it before it is saved; it is stored encrypted, and only its last four characters are ever shown. Each scan is charged to whoever owns the token on the analyser, and is private to them there.',
          "With a token set, each website's page has a Scan now button. It runs the analyser from the UK where the analyser can, otherwise from the EU, in GDPR mode with AI classification, and usually takes one to five minutes. The page follows the scan while it is open; if you leave, the hourly scheduler finishes it. The report is then taken in exactly as an uploaded one would be.",
          'A scan that fails, is cancelled, or has not finished after fifteen minutes is recorded as failed with the reason, and nothing changes in the inventory. One scan runs at a time for each website.'
        ]
      },
      {
        heading: 'Recording the basis',
        body: [
          "For each item, choose the basis it relies on and say why. The form shows what that paragraph needs, and you confirm each condition. The scanner's category is shown as a suggestion only: the analyser's own rules put Google Analytics under advertising, and a cookie called analytics that is shared with an advertiser is not statistics.",
          'Decisions are kept, never overwritten. Changing your mind is a second decision.',
          'What is still missing shows as a gap: an unconfirmed condition, no information or objection route for the site, a third-party statistics cookie with no supplier recorded, or a cookie that relies on consent but was seen before consent was given.'
        ]
      },
      {
        heading: 'Keeping it current',
        body: [
          'Sites change without anyone telling the privacy team: a new tag in the tag manager, a plug-in update. So each website or app has a rescan interval - every three months unless you change it, or no reminders at all. A fortnight before a scan is due, a task goes to whoever is responsible for the site, or to privacy administrators if nobody is. Taking in the next report closes it, and the next due date counts from that scan.',
          'When a scan finds something the inventory does not reflect - new items, items no longer seen, or an item already on the inventory that is now set before consent - one task says what it found. Something newly set before consent needs a basis that allows it, or it must wait for consent.',
          'The website\'s page, the cookies register and the governance overview count the gaps by kind - for example "3 items with no basis, 1 statistics or appearance item with no objection route" - most pressing first: what may be unlawful now, then what is unrecorded.'
        ]
      },
      {
        heading: 'What the platform will not do',
        body: [
          'It will not decide a basis from a scan, change the website or its consent banner, or tell you a cookie is lawful. It holds the inventory, the reasoning, and what is still to be shown.'
        ]
      }
    ],
    related: ['findings', 'third-parties', 'exports']
  },
  {
    id: 'marketing',
    title: 'Electronic marketing',
    summary:
      'Every campaign that markets by email, text or phone, and the basis it relies on under UK PECR, from consent to the soft opt-in.',
    path: '/app/marketing',
    keywords: [
      'ireland',
      'irish',
      'national directory database',
      'ndd',
      'comreg',
      'marketing',
      'direct marketing',
      'email',
      'newsletter',
      'sms',
      'text',
      'phone',
      'calls',
      'pecr',
      'regulation 21',
      'regulation 22',
      'soft opt-in',
      'charity',
      'tps',
      'ctps',
      'telephone preference service',
      'opt out',
      'unsubscribe',
      'objection',
      'duaa',
      'consent'
    ],
    sections: [
      {
        heading: 'Under PECR or the Irish ePrivacy Regulations',
        body: [
          "Each activity records which ePrivacy law it is under: UK PECR, the Irish ePrivacy Regulations (S.I. 336/2011), or both, within its entity's. Under the Irish Regulations it has its own basis, recorded beside its PECR one where both apply, and its own gaps, labelled with the law they come from.",
          "Regulation 13 has five bases: consent; the soft opt-in (13(11)), which runs only for twelve months from the sale and has no charity version; email to a person's business address about that business only, where they have not objected (13(2)); organisations that are not natural persons and have not objected (13(3), (4)); and live calls to landlines screened against the National Directory Database (13(5)). Calls to mobiles need consent (13(6)), so a call activity says whether it rings landlines, mobiles or both. Marketing added to a text sent for another purpose needs consent (13(7)).",
          "Each message or call without a basis is a separate offence (13(13)(b)), and the sender must prove each person's consent (13(14)), so under Irish law a consent that is not recorded is shown as a serious gap. The National Directory Database is screened every 28 days, as an opt-out binds after 28 days (13(9)); a reminder is raised before a screening runs out. Fax is not recorded under either law.",
          "The Data Protection Commission enforces regulation 13: by enforcement notice, and by prosecuting summarily, where it must apply to the District Court within six months of the offence (Petty Sessions (Ireland) Act 1851, s.10(4)). A prosecution on indictment by the Director of Public Prosecutions has no time limit. ComReg takes marketing that meets telecoms rules, such as nuisance calls, spoofed caller identification (regulation 8) or a provider's breach of a ComReg direction, and the running of the National Directory Database; a failure to screen a list against it is the Commission's. ComReg can also take a breach of regulations 7 to 15 to an adjudicator for an administrative sanction (S.I. No. 304 of 2023), at any time (2023 Act, s.115), but it cannot prosecute: it refers offences to the Director of Public Prosecutions."
        ]
      },
      {
        heading: 'What the law requires',
        body: [
          'PECR sets its own rules for direct marketing by electronic means, on top of UK GDPR. Which rule applies depends on the channel:'
        ],
        points: [
          "Email and text to individuals, sole traders and ordinary partnerships need consent, or the soft opt-in: details got in a sale or negotiations for one, marketing only the organisation's own similar products, with a simple free way to refuse when the details were collected and in every message (reg 22(3)).",
          'Since 5 February 2026 a registered charity may use a charity soft opt-in: solely to further its charitable purposes, to people who expressed interest in or offered or gave support, with the same chance to refuse (reg 22(3A), added by the Data (Use and Access) Act 2025).',
          "Email and text to companies, LLPs and public bodies are outside regulation 22, but every marketing message must say who it is from and give a valid address to opt out (reg 23). A named employee's address is still personal data.",
          'Live calls must not go to anyone who has told you not to call, or to a number on the TPS or CTPS unless they have said they do not mind (reg 21). Calls about claims management or pensions need consent (regs 21A, 21B).',
          'Automated calls need consent (reg 19).'
        ]
      },
      {
        heading: 'Recording an activity',
        body: [
          'Add each campaign or channel: the monthly newsletter, a promotional text campaign, an outbound call programme. Say how it reaches people and who - individuals, or only companies and public bodies - because that decides which bases are open to it.',
          'Link it to its processing activity in the ROPA. Objections to direct marketing upheld in the request register are then counted against it; an objection overridden shows in red, because Article 21(3) makes it absolute.',
          'Who is on each list, and who has opted out, stays in your marketing tool. This records what the sending relies on.'
        ]
      },
      {
        heading: 'Recording the basis',
        body: [
          'Choose the basis and say why. Only the bases the channel can use are offered, and you confirm each condition the regulation sets. Decisions are kept, never overwritten: changing your mind is a second decision.',
          'What is still missing shows as a gap, most pressing first: an objection overridden, no basis, a basis the channel cannot use, a call list not screened against the TPS in the last 28 days, a charity soft opt-in with no registration number, an unconfirmed condition, or no link to the ROPA.'
        ]
      },
      {
        heading: 'TPS screening',
        body: [
          'For live calls that rely on screening, record each time the list is screened against the TPS and CTPS. A screening holds for 28 days. Three days before it runs out, or straight away if it never happened, a task goes to whoever is responsible for the activity, or to privacy administrators. Recording the next screening closes it.'
        ]
      },
      {
        heading: 'What the platform will not do',
        body: [
          'It will not hold your mailing lists or suppression lists, send anything, or tell you a campaign is lawful. It holds what each activity relies on, the reasoning, and what is still to be shown.'
        ]
      }
    ],
    related: ['data-subject-requests', 'ropa', 'cookies']
  },
  {
    id: 'ie-eprivacy',
    title: 'The Irish ePrivacy Regulations',
    summary:
      'Whether an entity is subject to S.I. No. 336 of 2011, the Irish counterpart of PECR, and which websites, apps and marketing answer to it.',
    path: '/app/admin/organisation',
    keywords: [
      'ireland',
      'irish',
      'eprivacy',
      'si 336',
      's.i. 336',
      '336 of 2011',
      'data protection commission',
      'dpc',
      'comreg',
      'cookies',
      'marketing',
      'pecr',
      'provider',
      'telecoms',
      'checklist'
    ],
    sections: [
      {
        heading: 'What they are',
        body: [
          'The European Communities (Electronic Communications Networks and Services) (Privacy and Electronic Communications) Regulations 2011, S.I. No. 336 of 2011, are how Ireland gives effect to the ePrivacy Directive. They are the nearest equivalent of PECR: regulation 5 covers storing information on, or reading it from, a device (cookies and similar technologies); regulation 13 covers unsolicited direct marketing by email, text, phone and fax; regulation 4 covers security and breaches for providers of publicly available electronic communications services.',
          "They have been amended since 2011, mainly on definitions, directories, the National Directory Database and ComReg's procedures. The rules on cookies, marketing and their penalties have not been changed. The Data Protection Commission enforces them, including the cookie and marketing rules, by notice and by prosecution. ComReg monitors regulations 7 to 15 and, since 10 June 2023, can also take a breach of those regulations (which include the marketing rules and the National Directory Database) to an adjudicator for an administrative sanction (S.I. No. 304 of 2023).",
          "The GDPR's one-stop shop does not apply to them. An entity whose lead authority under the GDPR is in another member State still answers to the Data Protection Commission for the Irish Regulations (EDPB Opinion 5/2019, paragraph 80), because Irish law gives the Commission that role (regulations 17 and 26)."
        ]
      },
      {
        heading: 'Saying whether an entity is subject to them',
        body: [
          "On the Organisation page, an entity under EU law is asked whether it is subject to the Irish ePrivacy Regulations. The answer is a person's: whether they apply depends on facts Govern does not hold, such as whether its websites are used in Ireland or it markets to people there. Govern suggests answering where the entity is established in Ireland or has the Data Protection Commission as its lead authority, but it never answers for you.",
          'The question is not asked of an entity under UK law only, and an entity marked as subject to them cannot be narrowed to UK law until that is turned off. PECR is unchanged: it follows UK law, so an entity under both UK and EU law can be under PECR, the Irish Regulations, or both.',
          'Entities that were under UK law only when this arrived are recorded as not subject to them. Entities under EU law start unanswered, which counts as no until somebody answers.'
        ]
      },
      {
        heading: 'Which law each website, app and campaign answers to',
        body: [
          "Each website or app on the cookie register, and each marketing activity, records which ePrivacy law it is under: UK PECR, the Irish Regulations, or both, within its entity's. Where the entity is under both, the forms ask; otherwise the record takes its entity's. Existing records were all made under PECR and are recorded that way.",
          'Turning the Irish Regulations off for an entity is refused while any of its websites, apps or activities is under them alone. Where neither law applies to any entity, the cookie and marketing registers are not offered.'
        ]
      },
      {
        heading: 'Providers of communications services in Ireland',
        body: [
          'An entity under the Irish Regulations can also be marked, on the Organisation page, as a provider of a publicly available electronic communications network or service in Ireland. It is a separate mark from the UK one, as a company can be a provider in one country and not the other. The Irish Regulations cannot be turned off for an entity while it is marked as a provider.',
          "A provider is offered the 'Electronic communications provider duties (Ireland)' template on the templates page: a checklist of security (regulation 4), traffic and location data (6 and 9), billing, line identification, call forwarding and directories (7, 8, 11 and 12), the National Directory Database (14) and procedures for requests for access to users' data (16(1)). Breach notification for providers is not yet built."
        ]
      },
      {
        heading: 'What other people see',
        body: [
          "The public request form of an entity under the Irish Regulations tells people that a complaint about the entity's marketing or cookies can also be made to the Data Protection Commission. The context export through the Integration API gives each entity's answer and the ePrivacy laws it is under, so the Portal can cite the right law in a cookie notice or a marketing message."
        ]
      },
      {
        heading: 'What Govern checks today',
        body: [
          "Both registers check the Irish rules. On the cookie register, each item has a basis under regulation 5 and the Data Protection Commission's cookie guidance is applied to items and to each website as a whole. On the marketing register, each activity has a basis under regulation 13, with the twelve-month soft opt-in, consent for calls to mobiles, National Directory Database screening and the record of consent. See the cookies and marketing topics."
        ]
      }
    ],
    related: ['organisation', 'cookies', 'marketing']
  },
  {
    id: 'ai-register',
    title: 'The AI register',
    summary:
      'Every AI system the organisation is accountable for, including the ones nobody has assessed.',
    path: '/app/ai',
    keywords: [
      'ai',
      'model',
      'llm',
      'machine learning',
      'shadow ai',
      'lifecycle',
      'oversight',
      'skill',
      'agent',
      'assistant',
      'harness',
      'connector'
    ],
    sections: [
      {
        heading: 'Record it before you assess it',
        body: [
          'The register deliberately accepts a system with almost nothing filled in, and does not require an owner. A register that only holds assessed systems cannot tell you what is running unexamined, which is the question worth asking.',
          'That includes AI inside a product bought for something else. Those are the hardest to find and the least likely to have been assessed.'
        ]
      },
      {
        heading: 'What the flags mean',
        body: [
          'Red flags mean a system is running unexamined: never assessed, live with nothing monitoring it, or deciding without human oversight. Amber flags are gaps worth closing but not alarming on their own.',
          'Retired systems are history and are counted separately, so they cannot pad the number of systems you are covering.',
          "Which flags are raised follows the system's competence level. At Starter and Basic the register shows each system's tier, asks who reviews the output of Tier 2 and Tier 3 systems and how each is switched off, and flags a system that meets an escalation trigger. A Tier 3 system at Starter is flagged red until it is raised or reviewed."
        ]
      },
      {
        heading: 'Who answers for it, and when it comes back',
        body: [
          "Each system can name two people. The senior responsible owner answers for the system. The AI governance officer runs its risk management day to day, as the DSIT AI Risk Management Toolkit describes. One person may hold both, and a leaver's handover moves both.",
          "How it is deployed - a public app, AI inside bought software, a provider's API, a model you host or train - follows the UK government AI Playbook's security guidance, because each carries different exposure.",
          "Approving an assessment of a system sets its next review from the assessment's cycle, sooner if the assessor asked for it. When that date passes, AI governance is given a task to look at it again."
        ]
      },
      {
        heading: 'Moving it through its lifecycle',
        body: [
          'A system can be added at whatever stage it is really at. Moving it live afterwards - into pilot, or from pilot to production - is checked: it needs a named owner and an approved AI assessment that is not past its review and was approved after the last change to the model, data or use.',
          "If the system's approved DPIA says high risk remains after mitigation, it also needs the supervisory authority's advice recorded on that DPIA: Article 36 requires prior consultation before the processing starts. That is the Information Commission under UK law, and the lead or competent authority under EU law.",
          'Where those are missing, somebody who decides approvals can let it go ahead with a reason. The move is recorded with what was missing and why, so the history shows a system that went live without an assessment did.',
          "Record any change to the model, its data or its use. A model change needs how it was validated and how it would be rolled back. Every change brings the system's review forward, and it shows as changed since assessed until it is assessed again."
        ]
      },
      {
        heading: 'Risk profile and the AI risk log',
        body: [
          "Each system's risk profile shows every risk raised from its assessments or tied to it by an incident, grouped by DSIT's nine categories, with the worst inherent and residual rating in each, how many sit outside appetite, and what is being done about each.",
          "The AI risk log export lists every AI risk across every system in one file - the central log DSIT's toolkit asks departments to keep and share with GDS and DSIT."
        ]
      },
      {
        heading: 'Testing and assurance',
        body: [
          'Record evaluations, red-team, bias and security tests, user research, and model and data cards against each system. A test lists what it measured and the limit each measure was held to; it cannot be recorded as passed while one of its own measures missed its limit.',
          "Say whether the people who ran it were independent of the team that built the system - DSIT's toolkit asks for that for bias testing and red-teaming. Live systems never tested, systems rated high or critical with no independent test, and systems whose latest test failed all show on the register. The latest evaluation also starts the model performance section of an ATRS record."
        ]
      },
      {
        heading: 'Bought-in systems and their suppliers',
        body: [
          "A system called over a provider's API, used as their web app, or switched on inside their product is only as well governed as its supplier. Add the supplier to the third-party register if it is not there, then choose it as the Supplier under Keep it current on the system's page. The vendor typed when the system was added is only a note: until you choose a supplier, the system shows as bought in with no supplier recorded, and once you do, it shows until the supplier's AI supply has an approved assessment.",
          "Start assessments from the system's own page, so they are tied to it and the register reads what they conclude."
        ]
      },
      {
        heading: 'Skills, agents and helpers people build themselves',
        body: [
          "Many people now build their own tools on top of a model: skills, custom instructions, custom assistants, agents, connectors to other systems, and scripts. They may live in a chat assistant, a coding tool, an agent framework or their own code, and run on any model. Where one is used for the organisation's work and reads its information or anybody's personal data, informs a decision, or is shared with colleagues, it belongs on the register like any other system. Record the assistant or tool itself as a system too, for the everyday use nobody has built anything for.",
          "Record a use, not each file. Tools that serve one purpose, read the same data, have the same owner, and are changed and retired together are one system: list them in its description, with the connectors they can use and what those reach. Record one on its own where the AI assessment would answer differently for it: it takes or informs decisions about people; it uses special category data, children's data or data processed for law enforcement; it serves a different processing activity; it is used by or affects people outside the organisation; or it goes into pilot or production apart from the rest. If two would get the same answers on the assessment, they are one record.",
          "Its type is generative, or agentic where it acts as well as answers - running tools, changing files or writing to other systems. How it is deployed follows where the model runs, not where the tool's own files are kept: a public AI app used as-is when it runs inside a provider's app; a provider's public API when your code or a tool calls a model the provider runs; a model on infrastructure you control when it runs on your own servers or cloud; and a model on people's own devices only when the model itself runs there. Where a provider runs the model, the system comes from a third-party service: add the provider to the third-party register once and choose it as the supplier on each system, so one AI supplier assessment covers them all.",
          'A new skill, agent or helper, or one rewritten to do something different or reach something new, is a change to the system: record it, and the system comes back for review. Edits that change neither what it does nor what it touches need not be recorded.'
        ]
      }
    ],
    related: ['ai-chain', 'assessments', 'risks', 'third-parties']
  },
  {
    id: 'ai-chain',
    title: 'The AI assurance chain',
    summary:
      'Each AI system drawn through to what was done about it - and, more usefully, where that chain stops.',
    path: '/app/ai/graph',
    keywords: [
      'graph',
      'assurance',
      'coverage',
      'chain',
      'orphan',
      'unassessed',
      'visualisation'
    ],
    sections: [
      {
        heading: 'Reading it',
        body: [
          'Four columns: the system, what assessed it, the risks that raised, and what treated them. A dashed box is where the chain stops.',
          'It is drawn from how records actually connect - an assessment names its subject, a risk names the assessment that raised it - so attaching an assessment to its subject when you start it is what makes a system appear here properly.'
        ]
      },
      {
        heading: 'Why some gaps are red and others are not',
        body: [
          'A gap counts as serious once the system is running. A proposal nobody has assessed is a queue; the same gap on something in production is not, and colouring them identically would bury the second in the first.',
          'An untreated risk is serious when its residual rating is high or critical. An expired acceptance is always serious - it means a risk is running unaccepted while the status column still says otherwise.'
        ]
      }
    ],
    related: ['ai-register', 'risks', 'assessments']
  },
  {
    id: 'authorities',
    title: 'Supervisory authorities',
    summary:
      "The UK's regulator and each EEA State's data protection authorities, as Govern names them on complaints, refusals and an entity's lead authority.",
    path: '/app/authorities',
    keywords: [
      'regulator',
      'supervisory authority',
      'lead authority',
      'one-stop shop',
      'information commission',
      'ico',
      'cnil',
      'dpc',
      'article 56',
      'article 77'
    ],
    sections: [
      {
        heading: 'What the list is',
        body: [
          "The Information Commission for the UK, and the authorities of each State of the European Economic Area, where the EU GDPR applies: the 27 member States and Iceland, Liechtenstein and Norway. Germany supervises the private sector by Land, so each Land authority is listed; Bavaria has a separate office for businesses (BayLDA). The federal authority covers federal bodies and telecommunications and postal services. Waivern maintains the list for every client from the EDPB's list of its members and the German federal authority's list of Land authorities, and it shows when it was last checked.",
          "Govern names an authority where a person needs one: on a complaint, the authority the complainant may go to; on a refused request, the authority to name in the refusal; on the public form, for an entity under EU law only. Under UK law that is the Information Commission. Under EU law a person may complain to any supervisory authority, in particular where they live or work or where the infringement took place (Article 77(1)), so Govern says that, and names alongside it the entity's lead authority where one is recorded, or the authority of its only establishment. Contact with the regulator on a complaint is labelled with that authority. What a person was told, and which authority was contacted, is kept as it read at the time, so changing the lead authority later does not rewrite past records."
        ]
      }
    ],
    related: ['organisation', 'complaints', 'data-subject-requests']
  },
  {
    id: 'transfers',
    title: 'Countries, UK approval and transfers',
    summary:
      'One shared library of destinations, with UK approval, EU adequacy and transfer risk, and a date showing when each was last checked by a person.',
    path: '/app/countries',
    keywords: [
      'adequacy',
      'transfer',
      'scc',
      'idta',
      'third country',
      'chapter v',
      'approved',
      '45a',
      'data protection test',
      'not materially lower',
      'addendum',
      'safeguard',
      'dpf',
      'outside the uk',
      'uk',
      'international transfer',
      'restricted transfer',
      'overseas',
      'eu'
    ],
    sections: [
      {
        heading: 'What the library holds',
        body: [
          'Since 5 February 2026, sending personal data outside the UK needs one of three things (UK GDPR Article 44A): a transfer approved by UK regulations under Article 45A - what used to be called adequacy regulations - a safeguard under Article 46 such as the IDTA or the UK Addendum, or an Article 49 derogation. This library is where the first question is answered from, for every assessment and every processing record.',
          'It holds whether the UK approves each destination, whether the EU finds it adequate, transfer risk, and when each entry was last reviewed. Some entries are conditional - a destination approved only for organisations certified under a particular framework is not approved for everybody, and the library says so rather than rounding it up. The stored statuses did not change with the law; only the words did, so older records still read correctly.',
          'Relying on an Article 46 safeguard now means applying the data protection test: acting reasonably and proportionately, you must consider that protection after the transfer would be not materially lower than in the UK, judged on everything about the transfer, including the nature and volume of the data. The UK transfer risk assessment asks for that judgement, the steps behind it, and what you will do if the test is not met.',
          "Under the EU GDPR the questions are the same in shape, with different tools (Articles 44 to 49): an EU adequacy decision (Article 45), a safeguard under Article 46 such as the EU standard contractual clauses (Implementing Decision (EU) 2021/914) or binding corporate rules, or an Article 49 derogation. An Article 46 safeguard needs a transfer impact assessment: whether the law and practice of the destination give protection essentially equivalent to the EU's, following the Schrems II judgment and the EDPB's Recommendations 01/2020. The 'Transfer impact assessment (EU)' template asks for it. The two laws' tools are not interchangeable: the EU clauses need the UK Addendum to serve a UK transfer."
        ]
      },
      {
        heading: 'Seeded is not verified',
        body: [
          'Entries loaded from the seed are marked as never checked by a person. Approvals and adequacy decisions change, and an assessment that cites a stale entry is worse than one that cites nothing. The library flags its own staleness and the sweep raises a monthly task while entries remain unchecked.',
          'Your organisation can override a shared entry. An override applies to you alone.'
        ]
      },
      {
        heading: 'When nothing is loaded',
        body: [
          'An empty library escalates every transfer rather than clearing it. If every transfer suddenly needs safeguards, check whether the library has been loaded before assuming the world got worse.'
        ]
      }
    ],
    related: ['ropa', 'approvals', 'third-parties']
  },
  {
    id: 'findings',
    title: 'Scan findings',
    summary:
      'Observations pushed in by scanning tools, waiting for a person to decide whether each is a risk.',
    path: '/app/findings',
    keywords: [
      'scan',
      'har',
      'cookie',
      'tracker',
      'consent',
      'convert',
      'dismiss',
      'analyser'
    ],
    sections: [
      {
        heading: 'An observation is not a risk',
        body: [
          'A scanner reports what it saw: a cookie set before consent, a tracker calling a third country. Whether that is a risk depends on context the scanner does not have. So findings arrive in a queue and become risks only when a named person converts them.',
          "Dismissing one asks for a reason, and the reason is recorded. 'We looked and decided no' is a governance position; silence is not."
        ]
      }
    ],
    related: ['risks', 'third-parties', 'integrations']
  },
  {
    id: 'discussion',
    title: 'Discussion and mentions',
    summary:
      'Ask a question beside the record it is about, and name the person who can answer.',
    keywords: [
      'comment',
      'mention',
      '@',
      'question',
      'collaborate',
      'thread',
      'reply'
    ],
    sections: [
      {
        heading: 'Who can comment',
        body: [
          'Anybody who can read the record. Asking a question about something is not changing it, so this needs read access rather than write - which matters, because the people most likely to have a question are often the ones who cannot edit.'
        ]
      },
      {
        heading: 'Mentioning somebody',
        body: [
          'Type @ and their address, or just the first part of it. A short form resolves only when one colleague matches; where two people share it, nobody is notified rather than the wrong one. An @ that matches nobody is left as written.',
          "Mentions appear at the top of that person's Tasks page."
        ]
      },
      {
        heading: 'Not a decision surface',
        body: [
          'A comment cannot approve anything, accept a risk, or change a status. Those live in the audit chain where they are attributable. Agreement in a comment thread is not a sign-off, and should not be treated as one.',
          'You can withdraw your own comment. The fact of it remains, so the thread still reads in order.'
        ]
      }
    ],
    related: ['tasks', 'audit']
  },
  {
    id: 'dashboard',
    title: 'The governance overview',
    summary:
      'Posture now: what needs attention, risk before and after treatment, the assessment pipeline and service levels.',
    path: '/app/dashboard',
    keywords: [
      'dashboard',
      'overview',
      'posture',
      'pipeline',
      'metrics',
      'attention'
    ],
    sections: [
      {
        heading: 'Reading it',
        body: [
          'The attention tiles are the actionable part. Risk posture shows inherent against residual, so the gap between them is what treatment has actually achieved rather than what was planned.',
          'Everything is scoped to what you can see. Two people looking at the same dashboard with different grants will honestly see different totals.',
          "Data subject requests, complaints and freedom of information requests appear only for people who handle them, because each carries somebody's name. The freedom of information tiles count requests within five working days of their deadline, those past it, and reviews past theirs.",
          'Renewals lists supplier contracts and expiring assets - domains, certificates, licences - whose date to act is within ninety days or has passed, or whose date has gone by without a new one recorded, soonest first. It shows dates only, never what a contract is worth.'
        ]
      }
    ],
    related: ['trends', 'risks', 'service-levels', 'contracts']
  },
  {
    id: 'trends',
    title: 'Trends',
    summary:
      'Twelve months of posture, reconstructed from when each record was raised, decided and closed.',
    path: '/app/trends',
    keywords: [
      'trend',
      'history',
      'chart',
      'over time',
      'cycle time',
      'throughput',
      'board'
    ],
    sections: [
      {
        heading: 'Where the history comes from',
        body: [
          'From the records themselves rather than from a sampling job, so the history goes back as far as your records do rather than to the day somebody remembered to start sampling.',
          'Months before your first record are empty because the platform was not in use then, not because nothing happened.'
        ]
      },
      {
        heading: 'What it will not show you',
        body: [
          "There is no chart of open risks by tier. A residual rating is re-judged over time and only the current value survives, so charting it by month would apply today's severity to last spring and present it as history.",
          'Days to decide is a median, and a dash means nothing was decided that month - which is different from a decision that took no time.'
        ]
      }
    ],
    related: ['dashboard', 'exports', 'service-levels']
  },
  {
    id: 'service-levels',
    title: 'Service levels and things that come round again',
    summary:
      'Due dates, breaches, and the hourly sweep that raises recurring work.',
    keywords: [
      'sla',
      'breach',
      'overdue',
      'recurring',
      'review',
      'schedule',
      'sweep',
      'cron'
    ],
    sections: [
      {
        heading: 'The sweep',
        body: [
          'Runs hourly and does everything that happens because time passed: turns schedules into tasks, flags lapsed risk acceptances, chases overdue mitigations, records service-level breaches, and raises reviews for stale country entries and lapsing processor agreements.',
          'It never changes a governance decision. It raises tasks and names people; a human still decides.'
        ]
      },
      {
        heading: 'Breaches',
        body: [
          'A breach is recorded against the organisation, not against a person. It exists to show where the process is under-resourced. Suppressing it would remove the only evidence that a service level was unrealistic.'
        ]
      }
    ],
    related: ['tasks', 'trends', 'risks']
  },
  {
    id: 'imports',
    title: 'Importing records from another platform',
    summary:
      'Bring records, files, risks, policies, assessments and case history in from OneTrust, Vanta or a spreadsheet: match the columns, preview every row, then import.',
    path: '/app/admin/imports',
    keywords: [
      'import',
      'migrate',
      'migration',
      'OneTrust',
      'Vanta',
      'CSV',
      'Excel',
      'spreadsheet',
      'upload'
    ],
    sections: [
      {
        heading: 'How an import works',
        body: [
          "Under Settings, an owner or privacy administrator uploads an export: a CSV file or an Excel workbook, with column names in the first row, up to 5,000 rows. Say what it holds (processing activities, suppliers and vendors, processor agreements, evidence, or AI systems) and which platform it comes from. Then match each of Govern's fields to the column that holds it; columns are matched by their names to start with, so check them.",
          'Preview shows what every row would become: new, an update to a record imported before, added to a supplier already recorded, or not imported, with the reason. Nothing is written until you import, and then every previewed record is written in one step, or none is.',
          'Several values in one cell, such as data categories, are read when separated by semicolons, bars or line breaks. Dates are read as 2026-03-31 or 31/03/2026. A value that cannot be read stops that row, with the reason, rather than being guessed: fix it in the file and import again.',
          "A value for a field with set choices, such as a status, a stage or a type of AI system, or an AI system's categories of personal data, is read when it is one of Govern's values or a common word for one. A platform's own words, such as \"In review\", are for you to say the meaning of: after a preview, the matching step lists each value Govern did not recognise, field by field, and asks what it is here. Your answers are saved for that platform, so the next file from it is read the same way. A value left unsaid stops its row. Several categories in one cell are separated by semicolons, and each is read on its own.",
          'Where the organisation has switched on its model for matching imported files, Suggest a matching asks it which column holds which field. It fills only the fields left empty, each marked as suggested, and notes where it would have chosen another column than the one already matched. Nothing is sent until you press it, and its suggestion counts for nothing until you preview: check each field first.'
        ]
      },
      {
        heading: 'Agreements and evidence, with their files',
        body: [
          "A list of processor agreements or of evidence can name a file for each row. Add the files on the import's page, in as many rounds as you need; each is checked as any attachment is, for its type, its contents and viruses, when added. Match the file column to the column holding each row's file name, and importing attaches each file to its record.",
          'An agreement is with a supplier already recorded, matched by name: import the supplier list first. A row naming a supplier Govern does not know is not imported, with the reason, rather than inventing one.',
          "If all you have are the signed agreements themselves, a list of two columns, the supplier and the file, is enough. Once imported, Govern can read the agreements for their Article 28 terms, a few at a time, where a model is set up for reading agreements. What it reads is proposed for review on each supplier's page, as for any agreement, and nothing is written until a person accepts it.",
          "A piece of evidence can say which record it supports, by that record's reference, such as ROPA-2026-0004 or DPIA-2026-0001, among the records of the entity it is imported into. Importing it again with another file or another record replaces what the earlier import attached; files and links added here by a person are kept."
        ]
      },
      {
        heading: 'AI systems',
        body: [
          'Each AI system needs a name, a purpose, its type (predictive, generative, agentic or hybrid) and where it comes from (built in house, fine-tuned, a third-party API, or inside a product bought for something else). Common words for these, such as "LLM" or "in house", are understood; for anything else, say what it means on the matching step. A stage, such as live or pilot, is used when a system is first recorded; importing again never moves its stage, which is a decision with its own checks here. A system an import registers stays on the register for good, as every registered system does, so an import that registered AI systems cannot be undone: retire one registered in error from its page.'
        ]
      },
      {
        heading: 'Risks',
        body: [
          "Each risk needs a title, a description, and its inherent likelihood and impact. A rating already on this organisation's scale, as a number or one of its words such as Likely, is read as it is. Any other, such as High on a platform's own scale, is for you to translate: after the first preview, the matching step lists each value the file holds and asks what it is here. Where the platform gives one rating, match it to both likelihood and impact and translate each. A value left untranslated stops its row; the original rating is kept with the risk to read.",
          "A risk accepted in the old platform is not accepted here: it comes in waiting for somebody here to accept it, and the acceptance, who gave it, when and until when, is shown as the platform's history on the risk. A closed risk needs the date it was closed.",
          'A risk can name the processing activities, suppliers, AI systems and information assets it concerns. Each must already be recorded; import those first. Importing again adds links the file names and never removes one, and undoing an import removes the links it made.'
        ]
      },
      {
        heading: 'Mitigations',
        body: [
          "Import risks first, then their mitigations into the same entity. Each mitigation needs a description and the risk it treats, named by the risk's ID in the old platform or its reference here. A mitigation stays on the risk it came in on: one naming another risk in a later import is not imported. A treatment of Accept is kept with the mitigation, which comes in with no treatment, since accepting a risk is decided on the risk itself.",
          "A mitigation verified in the old platform comes in implemented, waiting for somebody here other than its owner to verify it; who verified it there, and when, is shown as the platform's history. A verification given here stands whatever a later import says.",
          "An imported mitigation reminds nobody of its due date until it is confirmed, so a register with years of old target dates does not raise a reminder for each on its first night. Confirm each on the risk's page, or confirm the risk, which confirms its imported mitigations with it."
        ]
      },
      {
        heading: 'Policies and appropriate policy documents',
        body: [
          'Each is for the legal entity a column names, or for every entity where it names none. One imported before stays for the entity it came in for: a later row naming another entity is not imported. Files the rows name are added to the import and attached, as for agreements.',
          'An appropriate policy document lists the Schedule 1 conditions and Part 3 grounds it covers, named as "para 18", "Sch 8 para 4", "Part 3 consent", or by the name the Act gives. Anything else stops its row. Until it is confirmed, it covers nothing, so the activities relying on those conditions show the gap until somebody here has checked the document.',
          "A policy in force in the old platform is in force here, but no version of it has been approved here: who approved it there, when and where is shown as the platform's history, and the next version is approved here as for any policy. Its next review is the date the file gives, or counted from its last review or approval there. It asks for no review until it is confirmed. A withdrawn policy needs the date it was withdrawn. A policy can name the processing activities and AI systems it governs, which must already be recorded."
        ]
      },
      {
        heading: 'Assessments',
        body: [
          'Each assessment needs a title, its kind (a DPIA, an LIA, a transfer assessment, an AI risk assessment, a screening, an equality impact assessment or another) and its outcome there. It can name the processing activity, supplier or AI system it assessed, which must already be recorded. Import those first.',
          "Its questions were the old platform's, so it is kept as it was answered there: the columns no field reads are its questions and answers, in the file's order, shown read only on the assessment. It cannot be edited or submitted here; to assess something again, start a new assessment. A report the rows name is attached to it.",
          'Until it is confirmed it shows as imported, and counts as no outcome: an activity that needs a DPIA still shows the gap. Confirming it gives it the outcome it had there. One not finished there comes in withdrawn, as history, so a fresh one is started here. Risks imported from the same platform that named it, in an Assessment column, are linked to it, before or after.'
        ]
      },
      {
        heading: 'Data subject requests',
        body: [
          'Each request needs who asked, the rights they used and when it arrived. Its dates are kept as the old platform recorded them, so its month runs here as it would have had it been recorded here. Asking for proof of identity, asking for clarification and extending the time come in with their dates, said to have been done in the old platform, so the deadline is the one it had there. An extension with no date is not imported, because the deadline cannot be worked out without it.',
          'A closed request needs the date it was responded to, or closed: with it, no deadline runs and no task is raised, however old it is. An open request already past its deadline is overdue here too; the preview says how many there are before anything is written, and they raise tasks once imported. Nothing is sent to the requester and no search scope is built. Columns no field reads are not kept: they are mostly about the person who asked, and the register holds no more about them than it needs. A request under EU law to an entity under UK law only is not imported.',
          "Set a retention cut-off on the matching step to leave out closed requests that ended before it, so they are not kept longer than your policy allows. Imported requests count in the requests summary by their real dates, marked as imported. Importing again updates a request's details but leaves its clock decisions as they came in, and a request worked on here since it was imported, with a decision recorded or its details changed, is not written over. Confirming it is not working on it."
        ]
      },
      {
        heading: 'Breaches',
        body: [
          'Each breach needs a title and the date the organisation became aware of it, which starts the seventy-two hours. Its dates are kept as the old platform recorded them, so its clocks run here as they would have had it been recorded here. Notifying the supervisory authority or judging that it did not need notifying, telling the people affected or judging that they did not need telling, and, for a communications provider, telling the Information Commission under PECR come in with their dates, said to have been done in the old platform. A notification with no date is not imported, because whether it was in time cannot be worked out without it, and neither is one dated before the breach was discovered. Where a breach is owed to more than one authority, say which one was notified; it shows as notified once every authority it is owed to has been told, as one recorded here does.',
          'A closed breach needs the date it was closed: with it, no clock runs and no task is raised, however old it is. An open breach never notified is overdue here too; the preview says how many there are before anything is written, and they raise tasks once imported. Nobody is notified by the import. Columns no field reads are not kept. A breach under EU law at an entity under UK law only, or under PECR at an entity that is not a communications provider, is not imported.',
          "The retention cut-off leaves out breaches closed before it. A case file named in a row is attached to the breach. Importing again updates a breach's details and adds any notification recorded there since; a decision it came in with is not rewritten, so a row telling it differently is not imported. A breach worked on here since it was imported is not written over."
        ]
      },
      {
        heading: 'Complaints',
        body: [
          'Each complaint needs who complained and when it arrived, which starts the 30 days to acknowledge it where the Act applies. Its dates are kept as the old platform recorded them, so its 30 days and your own targets run here as they would have had it been recorded here. Acknowledging it, the latest progress update and sending the outcome come in with their dates, said to have been done in the old platform. A date before it arrived, an update after the outcome, or an outcome without what it came to is not imported.',
          'A closed complaint needs its outcome and the date it was closed, as here; one the complainant withdrew needs the date and no outcome. An open complaint already past the 30 days or one of your targets is overdue here too; the preview says how many there are before anything is written, and they raise tasks once imported. Nothing is sent to the complainant. Columns no field reads are not kept. A complaint can name the request it is about by its reference here or its ID in the platform it was imported from, so import the requests first. An acknowledgement or outcome that came late is marked as late; where the old platform recorded no reason, it says so.',
          "The retention cut-off leaves out complaints closed before it. Imported complaints count in the complaints summary by their real dates, marked as imported. Importing again updates a complaint's details and adds a step recorded there since, such as a later update; a step it came in with is not rewritten, so a row dating it differently is not imported. A complaint worked on here since it was imported is not written over."
        ]
      },
      {
        heading: 'Freedom of information requests',
        body: [
          'Each request needs who asked and when it arrived, and goes to an entity recorded as answering under FOIA or the Scottish Act; say whether it was for environmental information, or both. Its dates are kept as the old platform recorded them, so its twenty working days run here as they would have had it been recorded here. Asking for clarification, extending for complexity under the environmental regulations, and a FOIA public interest extension come in with their dates, checked as they would be here: an extension given after the first twenty working days is not imported, because the law does not allow it. A fees notice comes in with its amount and the date it was paid, if it was, and stops the time between; for a request under both regimes, say which part it was charged under.',
          'A response that withheld anything needs the exemptions relied on, by section or regulation, or what the request was refused as: the cost limit, vexatious or repeated. They come in as the grounds the figures count. A request closed with no response owed needs the date it was closed; one closed after it was answered comes in as answered. An open request already past its deadline, or a review past its time, is overdue here too; the preview says how many there are before anything is written, and they raise tasks once imported. Nothing is sent to the requester.',
          "The latest internal review comes in with the request: when it was asked for, and when it was decided and what it decided, where it was. The retention cut-off leaves out requests that ended before it, counting a review's decision. Importing again updates a request's details, retires its deadline tasks once it says the request was answered or closed, and adds a fee, extension, ground or review recorded there since; one it came in with is not rewritten, so a row telling it differently is not imported. A request worked on here since it was imported, including one taken to the regulator, is not written over."
        ]
      },
      {
        heading: 'Information assets',
        body: [
          "Each asset needs a name and a type, named as one of this organisation's asset types, built in or its own; add a type first if the file uses one Govern does not have. A classification is read as a level of the scheme this organisation uses. An owner is matched by email address to a member here; an owner who is not a member is kept with the asset to read, and the asset shows no owner until one is chosen. Expiry and notice dates are kept only for a type that expires, such as a domain or a licence. Ownership, users, how many, operating system, end of support and cloud service model are kept only for the types that carry them; a cell left empty on a later import keeps what is recorded.",
          'An asset can name the processing activities that use it, by reference, ID in the platform or name, and the suppliers that host or run it, by name. Each must already be recorded, so import those first; a row naming one Govern does not know is not imported, with the reason. Importing again adds links the file names and never removes one.',
          'An imported asset raises no review or renewal reminders until it is confirmed, so an inventory moved in with old dates does not bury the reminders that matter.'
        ]
      },
      {
        heading: 'Importing again',
        body: [
          "Give a column with each record's ID in the other platform. Importing the same platform's file again then updates the records it brought in before; it never duplicates them. Without an ID column, the name is used instead: for an agreement, its supplier and title; for evidence, its title, date and file, so a new year's report of the same name is a new record. IDs are compared without regard to capitals. An agreement imported before against another supplier, or archived since, is not changed by importing it again; the row says why. A supplier whose name is already recorded is added to, not duplicated: what the file says about it joins what is known. Importing again never erases: a column the file leaves out, or a cell left empty, keeps what is recorded, and a vendor recorded on an AI system stays. An agreement whose transfer mechanisms were ticked on its supplier's page is not changed by a row describing them differently; the row says why.",
          'The matching of columns is remembered for each platform and kind of record, and offered again next time.'
        ]
      },
      {
        heading: 'Where imported records stand',
        body: [
          'Each imported record says which platform and import it came from. Columns no field reads are kept with it, to read, so nothing from the old platform is lost. Switch that off when matching if the file holds columns you do not want kept.',
          'An imported processing activity, agreement, piece of evidence, AI system, information asset, risk, mitigation, policy, appropriate policy document, assessment, data subject request, breach, complaint or FOI request shows as not yet confirmed until a person checks it and confirms it on its page; an imported supplier waits for confirmation in the same way as one a tool reported. Importing a record again makes it wait for confirmation again.'
        ]
      },
      {
        heading: 'Undoing an import',
        body: [
          'An import can be undone as a whole while nobody has worked on its records since: undoing removes the records it created, with the files and links it made, and puts back what it changed. Once any of them has been edited or confirmed, or is linked to an assessment, an agreement or another record, it can no longer be undone as a whole; change or remove them one by one.'
        ]
      }
    ],
    related: [
      'third-parties',
      'ropa',
      'evidence',
      'information-assets',
      'exports'
    ]
  },
  {
    id: 'evidence',
    title: 'Evidence',
    summary:
      'What supports your records: documents, scans, attestations and links, sent by connected tools or imported, with the records they support.',
    path: '/app/evidence',
    keywords: [
      'evidence',
      'proof',
      'attestation',
      'scan',
      'supporting documents'
    ],
    sections: [
      {
        heading: 'What is here',
        body: [
          'Each piece of evidence says what it is, when it was gathered, where it came from, and the records it supports, such as a processing activity, an assessment or a risk. A file kept with it can be downloaded here, and its fingerprint is checked when it is.',
          'Evidence arrives from connected tools through the Integration API, or is imported from another platform under Settings. Imported evidence shows as not yet confirmed until a person who may change its records checks it and confirms it.'
        ]
      }
    ],
    related: ['imports', 'integrations', 'findings']
  },
  {
    id: 'exports',
    title: 'Exports',
    summary:
      'Spreadsheets of anything you can see, scoped to your access, and recorded when taken.',
    path: '/app/exports',
    keywords: [
      'csv',
      'download',
      'spreadsheet',
      'excel',
      'report',
      'regulator',
      'evidence'
    ],
    sections: [
      {
        heading: 'What you get',
        body: [
          'A flat CSV that opens in whatever the recipient already has. The processing register comes out in Article 30 order so a reader can check it against the Regulation. Completeness columns come from the same code the screens use, so a spreadsheet cannot disagree with the app about which records are deficient.',
          "The data subject request and freedom of information exports are for the people who handle those requests. Each keeps the dates, the deadline, every decision with its reasoning and whether it was on time; the freedom of information one adds what each response came to, its reviews and any case before the regulator. Who asked, how to reach them, what they asked for and what was sent stay in Govern, so the spreadsheet does not become a second copy of anybody's personal data."
        ]
      },
      {
        heading: 'The audit export',
        body: [
          'It carries a manifest so the recipient can verify the hash chain themselves. Tamper-evidence a recipient has to take your word for is a claim, not evidence. If the chain is incomplete for the range requested, the file says so rather than presenting a partial extract as whole.'
        ]
      },
      {
        heading: 'Exports are recorded',
        body: [
          'Taking the risk register out of the building is an act worth knowing about, so each export is written to the audit log with who took it and how many rows.'
        ]
      }
    ],
    related: ['audit', 'trends', 'ropa', 'export-everything']
  },
  {
    id: 'emails-sent',
    title: 'Emails sent',
    summary:
      'Every email sent from Govern about the legal entities you own: to whom, what it said, and whether it went.',
    path: '/app/admin/emails',
    keywords: [
      'email',
      'mail',
      'notification',
      'sent',
      'log',
      'delivery',
      'outbox',
      'message'
    ],
    sections: [
      {
        heading: 'What is here',
        body: [
          "Every email Govern sends to your organisation's people is recorded before it leaves: alert and action emails people asked for on their profile, notice that the terms or the Data Processing Agreement changed, and the emails that confirm deleting a legal entity. Each shows who it went to, when, what it said word for word, and whether the mail service accepted it.",
          'A failed email is one the mail service refused or could not be reached for. "Outcome not known" means the email was recorded but the send was cut short before it could say how it went.',
          'An email that confirms deleting a legal entity carries a link that works once for the person who asked. The link is removed from the copy kept here, so nobody reading the log holds it.'
        ]
      },
      {
        heading: 'Who sees what',
        body: [
          'Owners only. An owner of one legal entity sees the emails about that entity; an owner of the whole organisation also sees those about all of it, such as a change to the terms or a legal entity deleted. Anyone else, including an owner of a different entity, is told there is no such email, even with its address.',
          "Emails to Waivern's own operators, and the links sent to somebody starting a trial, are not about your organisation's people and are not recorded here."
        ]
      },
      {
        heading: 'How long they are kept',
        body: [
          'A year. Who was emailed and what they were told are personal data, so each email is deleted a year after it was sent. Deleting a legal entity deletes the emails about it with it.'
        ]
      }
    ],
    related: [
      'managing-people',
      'terms-and-agreements',
      'delete-entity',
      'audit'
    ]
  },
  {
    id: 'export-everything',
    title: "Exporting all your organisation's data",
    summary:
      'One archive of every record, every file and the audit log, for an owner taking the organisation out of Govern.',
    path: '/app/exports',
    keywords: [
      'export',
      'leave',
      'termination',
      'portability',
      'return',
      'zip',
      'archive',
      'backup',
      'download everything',
      'offboarding'
    ],
    sections: [
      {
        heading: 'What is in it',
        body: [
          'Every record the organisation holds, one file per kind of record in data/, as JSON Lines: one record per line, with the column names and values as stored. Every attached file in files/, exactly as uploaded. The spreadsheets from the Exports page in csv/, and the complete audit log with instructions for checking it in audit/.',
          'Unlike the day-to-day spreadsheets, it includes the personal data in data subject requests, complaints and breaches: who asked, how to reach them, what they asked for and what was sent. On leaving, that is yours to take back.',
          'manifest.json lists every kind of record with how many there are and a SHA-256 of its file, and every attached file with its size and SHA-256, so you can check nothing was lost on the way. All of data/ and files/ is read at one moment, so the records agree with each other.'
        ]
      },
      {
        heading: 'What is left out, and why',
        body: [
          "Credentials for this deployment (integration secrets and the consent analyser's token), the value that proves a domain in DNS, and one-way hashes of link tokens and addresses: none means anything outside Govern. A file quarantined by the virus scan is not handed out, though its record is. Waivern's own records, such as who accepted its terms and product feedback, are not the organisation's.",
          'The manifest names everything left out with the reason. Govern is tested so that no kind of record can be added without deciding whether it leaves with you.'
        ]
      },
      {
        heading: 'Who can run it',
        body: [
          "Only an owner of the whole organisation, because it contains every entity's records and personal data no other role sees all of. You type the organisation's name to confirm. The start and the completion are written to the audit log, the completion with a fingerprint of the manifest, and every other owner is notified.",
          'One export runs at a time. An organisation too large to download from the browser is told so, and Waivern runs the same export for it. Waivern can also run it for an organisation whose access has ended, during the export period the terms allow.'
        ]
      },
      {
        heading: 'Afterwards',
        body: [
          'Keep the archive as carefully as you kept the records. Exporting does not delete anything: deletion when you leave follows the terms and the Data Processing Agreement.'
        ]
      }
    ],
    related: ['exports', 'audit', 'delete-entity']
  },
  {
    id: 'delete-entity',
    title: 'Deleting a legal entity',
    summary:
      'Permanently deletes one legal entity and every record held for it. Irrevocable, so it is confirmed from an emailed link.',
    path: '/app/admin/organisation/delete-entity',
    keywords: [
      'delete',
      'erase',
      'erasure',
      'remove entity',
      'offboarding',
      'termination',
      'irrevocable',
      'close'
    ],
    sections: [
      {
        heading: 'Irrevocable',
        body: [
          'Deleting a legal entity is permanent and cannot be undone. Every record held for it is deleted, with its files, and cannot be recovered, by you or by Waivern. Only do it with the full understanding and agreement of the relevant stakeholders and decision-makers in your firm.',
          'Export first. An owner of the whole organisation can export everything it holds in one archive; anyone else can export the registers they can see.'
        ]
      },
      {
        heading: 'Who can do it, and how',
        body: [
          "An owner whose access reaches the entity, or one of the deployment's own operators. Nobody else, whatever else they manage.",
          'Choose the entity on the Delete a legal entity page and confirm you understand. Govern emails a link to the address it holds for you, never to an address typed in. The link works once, for 30 minutes. Open it, sign in as yourself, and type "delete everything". Govern checks again that you may still do it, and deletes the entity at once.',
          'You get written confirmation by email, every other owner of the whole organisation is notified, and the Delete a legal entity page lists deleted entities with who deleted them, when, and how many records went.'
        ]
      },
      {
        heading: 'What is deleted, and what is kept',
        body: [
          'Deleted: every register entry, assessment, risk, request, complaint, breach, document and file held for the entity, with their comments, tasks, links and decisions, anything attached to them, queued notices and integration deliveries about them, and the access people had to that entity alone. All of it in one step: it all goes, or nothing does.',
          "The audit trail stays whole. Every entry about the entity keeps who did what, when and to which record, but what changed is erased, keeping only its digest, so the organisation's chain still verifies end to end. One entry records the erasure and another the deletion itself, naming who did it and how many records went, and nothing they held.",
          "Kept: what belongs to the whole organisation, such as suppliers, templates, workflows and people, and the record that the entity accepted the terms and the Data Processing Agreement, which is Waivern's own. An integration connection whose records landed in the entity is switched off until somebody chooses where they go now. Work that tries to write to the entity once it is gone, such as an import, fails rather than half-saving."
        ]
      },
      {
        heading: 'What cannot be deleted this way',
        body: [
          "The organisation's only legal entity: to close the whole organisation, its owner emails info@waivern.com. The default entity: make another the default first. An entity whose AI systems have records in other entities that depend on them, or whose records other entities cite (scan findings on its evidence, extraction findings from its documents, sharing agreements naming its processing activities): move or remove those first."
        ]
      },
      {
        heading: 'Records you may be required to keep',
        body: [
          "Govern does not decide what the law requires your firm to keep. Some records may be ones it must, for example the breach register (Article 33(5)), a communications provider's inventory of breaches under PECR regulation 5A, records of processing (Article 30) and impact assessments, and requests, complaints and their outcomes. Check with your data protection officer or legal adviser, and export them, before you delete."
        ]
      },
      {
        heading: 'Backups',
        body: [
          'The service is backed up daily and each backup is kept for 27 days, so copies of the deleted records stay in backups until they are overwritten, within 27 days. Backups are kept to recover the whole service and are never restored for one organisation. If Waivern ever has to restore the whole service from a backup taken before your deletion, it is told of every deletion when it happens, so it can delete the entity again.'
        ]
      }
    ],
    related: ['export-everything', 'organisation', 'audit']
  },
  {
    id: 'audit',
    title: 'The audit trail',
    summary:
      'An append-only record of who did what, hash-linked so an altered entry breaks everything after it.',
    keywords: [
      'audit',
      'log',
      'hash',
      'chain',
      'tamper',
      'evidence',
      'verify',
      'history'
    ],
    sections: [
      {
        heading: 'How it works',
        body: [
          'Every decision writes an entry carrying a hash of the one before. Changing an old entry would require recomputing every entry since, and the verification tool checks exactly that.',
          'Entries are never deleted, and never edited, with one exception below. A withdrawn comment or a superseded assessment leaves its history intact.'
        ]
      },
      {
        heading: 'Checking it yourself',
        body: [
          "The complete audit log export comes with instructions for checking it without trusting Waivern. Each entry's hash covers who did what, when, to which record, a digest (SHA-256) of what changed, and the hash of the entry before. The digest is checked against the contents, so changing either shows.",
          'Entries written before digests were introduced are hashed over their contents directly, and keep the hashes they always had. Where an organisation has older entries, one entry records the move to digests: it names the last older entry, and commits to a digest of every older entry, so those can still be checked if their contents are erased later.'
        ]
      },
      {
        heading: 'Erased contents',
        body: [
          'When records are deleted for good, as when a legal entity is deleted, the entries about them can have their contents erased: what changed is cleared, and its digest is kept. Who did what, when and to which record stays, and the entry and the whole chain still check. The erasure is itself an entry, naming every entry it erased, and an erased entry with no such entry fails the check. Nothing else ever changes an entry.'
        ]
      },
      {
        heading: 'What it is for',
        body: [
          "So that the answer to 'who decided this, when, and on what basis' does not depend on anybody's memory or goodwill. That is also why the platform records rationales rather than just outcomes."
        ]
      }
    ],
    related: ['exports', 'approvals', 'risks']
  },
  {
    id: 'integrations',
    title: 'Connected tools',
    summary:
      'Signed endpoints that let the Compliance Portal and scanning tools push records in and pull current state out.',
    keywords: [
      'api',
      'integration',
      'portal',
      'har analyser',
      'webhook',
      'sync',
      'connection'
    ],
    sections: [
      {
        heading: 'Both directions',
        body: [
          'Tools push processing activities, vendors, processor agreements, evidence, AI systems and scan runs. The Portal pulls current state back out, incrementally, to generate documents from facts rather than from events it may have missed.',
          'Every request is signed and every connection is limited to the endpoints its kind needs. A scanner may push vendors, because a tracker on a page is a third party; it may not push assessments.'
        ]
      },
      {
        heading: 'When an event cannot be delivered',
        body: [
          'Events sent to a connected tool are retried, six times in all, with longer waits between. If every attempt fails, sending is given up and the owners and privacy administrators are emailed, if they asked for that alert. The tool has then missed that event for good: the Portal catches up on its next pull of current state, but anything else should be checked with whoever runs it.'
        ]
      },
      {
        heading: 'Records that arrive from a tool',
        body: [
          'They are marked as such throughout. A scanner can see what data moves; it cannot see why, so purposes and lawful basis still need a person. Processing activities that arrived from a connection are counted separately on the register for that reason.'
        ]
      },
      {
        heading: 'AI systems from the Portal',
        body: [
          "The Portal can record AI systems on the AI register and refresh what they are - name, purpose, type, deployment, model and data. Its categories of personal data must be Govern's own, the same list a DPIA asks about; a record with any other is skipped and the rest of the push still goes through. It sets a system's stage only when first recording it. Who owns a system, its governance officer, its transparency scope, its review date and its stage are decisions taken here, and a later push never changes them.",
          "The Portal reads the register back, with each system's gaps and its latest approved assessment, so documents it generates say what is and is not in place."
        ]
      }
    ],
    related: ['findings', 'third-parties', 'ropa', 'ai-register']
  },
  {
    id: 'managing-people',
    title: 'Giving somebody access',
    summary:
      'Grant a role, confine it to one entity, suspend or reinstate. Every change is written to the audit log.',
    path: '/app/admin/people',
    keywords: [
      'invite',
      'user',
      'member',
      'grant',
      'revoke',
      'suspend',
      'admin',
      'onboard',
      'offboard'
    ],
    sections: [
      {
        heading: 'How somebody gets in',
        body: [
          "Granting access records the person and the role; it creates no password. They sign in with the organisation's identity provider, and the first time they do, their account is matched by email address.",
          'Somebody who already has access keeps what they have and gains the new role as well. Roles add up, so grant the narrowest one that lets them do the job.'
        ]
      },
      {
        heading: 'Adding and removing a role',
        body: [
          "Give somebody access, at the top of the page, adds someone new. Each person's roles are listed under their name. Add a role offers the roles you may give and, where there is a choice, whether it covers the whole organisation or one entity. The × beside a role asks before removing it, and appears only on roles you may give.",
          "Suspending, reinstating, handing work over and choosing what somebody's home page shows are for owners and privacy administrators, except that only an owner suspends or reinstates another owner. An AI governance lead sees only the AI roles here, and cannot give a role to somebody suspended: reinstating them is not one team's decision.",
          'Removing your own role, when it is the only one that lets you give roles, takes this page away from you and you cannot give it back to yourself. The confirmation says so. An owner can.'
        ]
      },
      {
        heading: 'Confining a role to one entity',
        body: [
          'A role granted against an entity applies only there. An approver for BBC Studios cannot decide an approval elsewhere, and will be told a record belongs to another part of the organisation rather than shown an empty page.'
        ]
      },
      {
        heading: 'What somebody is shown first',
        body: [
          "Home page arranged for sets a person's persona: which arrangement of the platform they see first. It never changes what they may do. Set can be pressed once you choose something other than what is saved, and Saved with a tick appears beside it when the change is kept. If it is refused, the reason appears underneath and your choice stays selected. A third party's role and use of AI, and a legal entity's data protection law and law enforcement status, are saved the same way."
        ]
      },
      {
        heading: 'Suspending, and the last owner',
        body: [
          'Suspending keeps the person and their history and stops them signing in. Reinstating restores exactly what they had.',
          'The last active owner cannot be suspended or stripped of that role. An organisation that locks itself out needs a database console to get back in, which is not a state a button should be able to produce.'
        ]
      }
    ],
    related: ['roles-and-access', 'personas', 'audit']
  },
  {
    id: 'organisation',
    title: 'The organisation and its legal entities',
    summary:
      'What this organisation is called, the legal entities within it, and who may add them.',
    path: '/app/admin/organisation',
    keywords: [
      'organisation',
      'company',
      'client',
      'rename',
      'name',
      'branding',
      'tenant',
      'entity',
      'legal entity',
      'subsidiary'
    ],
    sections: [
      {
        heading: 'Where the name appears',
        body: [
          'In the masthead on every page, on the provenance header of every export, and in the manifest that ships with an audit extract. It is a governance-visible fact rather than a label, which is why renaming is written to the audit log - a register exported last month under one name and this month under another should be explicable.'
        ]
      },
      {
        heading: 'What renaming leaves alone',
        body: [
          'The short reference - the slug - stays as it is. The `grant` script uses it, and so does anything an administrator has written down. A display name changing should not break either.',
          'Legal entities are named separately, below.'
        ]
      },
      {
        heading: 'Legal entities',
        body: [
          'An organisation holds one or more legal entities - for the BBC, BBC Public Service and BBC Studios. They are the companies or bodies records are classified, reported and access-scoped by; services, products and departments are not entities. Records arriving with no entity named land in the default one.',
          'An owner of the whole organisation adds entities, renames them and chooses the default, on the Organisation page. Nobody else can - not privacy administrators, and not an owner confined to one entity, who sees the list only. Every change is in the audit log.',
          'Renaming keeps every record with its entity. The Portal and any script that names an entity does so by its name or its reference, so tell them the new one; for the same reason no two entities may share a name or reference. Entities cannot be removed, because records and their history point at them.'
        ]
      },
      {
        heading: 'Public authorities and the data protection officer',
        body: [
          'Mark an entity as a public authority where it is one within the Data Protection Act 2018 s.7 - broadly, a body under the Freedom of Information Act. Two things follow. For processing in the performance of its tasks it may not rely on legitimate interests or recognised legitimate interests (UK GDPR Article 6(1)), so a ROPA record that does is shown in red; where the processing is genuinely not one of its tasks, the record can say so. And it must have a data protection officer (Article 37(1)(a)).',
          "Record the data protection officer on the Organisation page: their name, how to reach them, whom they report to and whether their details are published. An entity can have its own; otherwise the organisation's acts for it. A public or competent authority with none is flagged here and on the ROPA. Where the DPO is a member who may decide it, the 'Data protection officer' approval stage goes to them by name; otherwise it stays with the role. The DPIA asks whether the DPO's advice was sought and what it was (Article 35(2))."
        ]
      },
      {
        heading: 'Which data protection law each entity is subject to',
        body: [
          'Say for each entity whether it is subject to UK law, EU law, or both. An entity starts as subject to UK law. Part 2 of the Data Protection Act 2018 supplements the UK GDPR, so any entity subject to the UK GDPR is subject to the Act too, along with PECR; one subject to EU law only - a company in an EU member State with no UK establishment and no UK-targeted processing - is subject to none of them.',
          "For an entity subject to EU law only, the Act's own questions and flags are not shown: the Schedule 1 conditions and appropriate policy document on its processing records (Article 10 offers Union or Member State law instead), the data sharing code, the Schedule 2 and 3 exemptions and health opinion on its requests, and the public authority, competent authority and PECR settings. Requests and complaints to it are handled under EU law, and to an entity under both laws under both. Where no entity is subject to UK law, the policy document and sharing agreement registers, the UK data protection templates and the s.164A complaints step are not offered either.",
          'Narrowing an entity to EU law only is refused while it is marked as a public authority, competent authority or public communications provider, since those are UK law. Answers already recorded under UK law are kept, not cleared, so widening it again finds them.',
          "Choose 'Neither' for an entity subject to no UK or EU data protection law - a US company with no establishment in either that neither offers goods or services to people there nor monitors them. Both laws can reach a company outside them that does either (Article 3(2)), so check before you choose it. The entity's establishment, representatives and lead authority are then not asked, and its AI systems are not judged against Articles 22 and 22A-22D unless they are linked to processing under one of the laws - which is why an AI system's page still offers that link wherever there is processing to link.",
          'Where no entity is under either law, Govern offers the AI governance programme alone: the home page, the step-by-step guide and the list of everything else leave out the processing register, requests, breaches, complaints, cookies, marketing, the country library, the supervisory authorities and the data protection officer. Those pages still open if you type their address, and say why they are empty.',
          "Choosing 'Neither' is refused while the entity holds a processing record not retired, a breach, request, complaint, website, marketing activity, data sharing agreement or appropriate policy document, or has a request form still open; or while it is marked as a public authority, competent authority, communications provider or under the Irish ePrivacy Regulations, or has its own data protection officer or establishment details. Once it is under neither, none of those can be recorded for it - in a group whose other entities are under a law, record them under one of those. Choosing a law again brings it back under that law."
        ]
      },
      {
        heading: 'The Irish ePrivacy Regulations',
        body: [
          "An entity under EU law is also asked whether it is subject to the Irish ePrivacy Regulations (S.I. 336/2011), the Irish counterpart of PECR. A suggestion appears where it is established in Ireland or led by the Data Protection Commission; the answer is always a person's. See the Irish ePrivacy Regulations topic."
        ]
      },
      {
        heading: 'Establishment and representation',
        body: [
          "Under each entity, 'Establishment and representation' asks only about the laws it is subject to. Both the UK GDPR and the EU GDPR apply to an entity in two ways (Article 3): because it is established there, or because, established elsewhere, it offers goods or services to people there or monitors them. In the second case it must name a representative there (Article 27), unless its processing is occasional and unlikely to result in a risk, without large-scale special category or criminal offence data, or it is a public authority or body. An EU representative must be in a member State where the people it targets are; a UK representative need only be in the UK.",
          'For the EU, tick each member State the entity is established in. Where there is more than one, say which is the main establishment: its central administration, or where decisions on the purposes and means of processing are taken (Article 4(16)). The authority of the main or only establishment leads for cross-border processing (Article 56(1)). Govern suggests it where that State has one authority; Germany has one per Land, so choose it. Identifying the main establishment is a judgement the EDPB has written guidance on (Guidelines 8/2022), so Govern records it rather than deciding it. A lead authority is only for an entity established in the EU: with no establishment there is no one-stop shop, and every authority where people are affected is competent.',
          "Tick 'a public authority or body under the law of a member State' where that is so. It then needs a data protection officer (Article 37(1)(a)) and may not rely on legitimate interests for its tasks (Article 6(1)), as a UK public authority may not. An entity subject to EU law only is, by that record, not established in the UK, since a UK establishment brings the UK GDPR with it; widening it to both laws then asks for a UK representative until you say otherwise.",
          "Gaps are shown in red under the entity, and on the record of processing activities: EU law with no establishment and no representative or exemption, several establishments with no main one, an establishment with no lead authority, and the UK equivalent. Narrowing an entity to one law is refused while the other law's establishment details are recorded; clear them first. Every change is in the audit log, before and after."
        ]
      },
      {
        heading: 'Competent authorities and law enforcement processing',
        body: [
          'Mark an entity as a competent authority where it is one for some of its functions: a body listed in Schedule 7 of the Data Protection Act 2018, such as a police force, or one with statutory functions for a law enforcement purpose (s.30). Its processing for those purposes falls under Part 3 of the Act rather than the UK GDPR, and it must have a data protection officer (s.69).',
          "Say also which regime its new processing records start under. A police force's investigations are Part 3; its staff and finance records stay under the UK GDPR. Each record can be moved either way afterwards. Once an entity is a competent authority, the law enforcement DPIA and transfer assessment templates are offered through 'Waivern has updated templates'."
        ]
      },
      {
        heading: 'Terms and Data Processing Agreement',
        body: [
          "On Waivern's hosted service, adding a legal entity accepts the Terms of Service and the Data Processing Agreement for it: the owner adding it ticks the boxes and gives their name and position in the same form. Each entity's row shows who accepted for it and when."
        ]
      },
      {
        heading: 'Who creates what',
        body: [
          "Legal entities within an organisation are its owners' to add. A new organisation - a separate account with its own people, registers and audit log - is not: whoever will own it signs in and asks, and Waivern approves the request. No owner, here or elsewhere, can create an organisation."
        ]
      },
      {
        heading: 'Email domains',
        body: [
          "An owner can claim the organisation's email domain, such as example.gov.uk. Once it is verified, anyone who signs in with Google using an address at it joins as a contributor without being invited; you can give them more from People.",
          "To verify, publish the TXT record Settings shows you, at _govern-verification. followed by the domain, then press Check now. Only whoever runs the domain's DNS can publish it, which is the proof. A verified domain belongs to one organisation only, and public email domains such as gmail.com cannot be claimed.",
          'Somebody you have removed is never let back in by their address. Removing a domain stops new people joining through it; nobody already in loses access.',
          "Google must have verified the address itself, or the sign-in is refused. Microsoft sign-in joins by domain only where the deployment admits anyone's Microsoft directory and Microsoft confirms that the person's directory owns the address's domain. On a deployment that admits only its own directory, joining by domain works only through Google."
        ]
      },
      {
        heading: 'Microsoft tenants',
        body: [
          "Where the deployment lets anyone sign in with a work Microsoft account, an owner can also trust the organisation's Microsoft Entra tenant. Next to a verified domain, press Trust its Microsoft tenant: Govern asks Microsoft which tenant has verified the same domain and records that one. A tenant id cannot be typed in, because a tenant id on its own proves nothing about whose directory it is.",
          'People from a trusted tenant can sign in at an address on that domain even where Microsoft does not say the domain is verified, and anyone from it whose address is proved joins as a contributor, as with a domain. Somebody you have removed is never let back in. A tenant can be trusted by one organisation only.',
          'Removing the domain stops trusting the tenant. Stopping trusting it changes who may join from now on; nobody already in loses access.'
        ]
      },
      {
        heading: 'Signing in with Microsoft from any organisation',
        body: [
          'Anybody can create a Microsoft directory and put any email address on its users, so on a deployment open to every directory the address alone never decides who you are. The first time you sign in, Govern binds you to your Microsoft account, by its tenant and object ids, and recognises you by that from then on, even if your address changes.',
          "That first sign-in is matched to an invitation only if Microsoft confirms your directory owns your address's domain, or your organisation trusts your tenant through that domain. Once bound, a different Microsoft account using your address is refused, and the attempt is recorded in the audit log of every organisation you belong to. Personal Microsoft accounts, such as outlook.com, are not accepted.",
          'If your Microsoft account is replaced, for example after you leave and rejoin your employer, ask whoever runs this service (Waivern, on the hosted service) to release the old binding. No organisation owner can: people are shared between organisations.'
        ]
      }
    ],
    related: ['managing-people', 'terms-and-agreements', 'exports', 'audit']
  },
  {
    id: 'terms-and-agreements',
    title: "Accepting Waivern's terms and Data Processing Agreement",
    summary:
      "On Waivern's hosted service, every person accepts the terms for themselves, and each legal entity accepts the terms and a Data Processing Agreement before anybody works in it.",
    path: '/agreements',
    keywords: [
      'terms of service',
      'terms and conditions',
      'contract',
      'dpa',
      'data processing agreement',
      'article 28',
      'processor',
      'accept',
      'click-through',
      'signature'
    ],
    sections: [
      {
        heading: 'Who accepts what',
        body: [
          "This applies only on Waivern's own hosted service. Anybody running their own copy of the open-source software makes their own arrangements, and sees none of it.",
          'Every person accepts the Terms of Service for themselves the first time they sign in, whoever invited them. Each legal entity accepts the Terms of Service and the Data Processing Agreement too, because each one is a controller and Waivern holds its records as its processor (UK GDPR Article 28(3)). Until both are in place nobody can work in that entity: signing in leads to the acceptance page instead.',
          'Somebody whose access covers the whole organisation waits for every entity; somebody confined to one entity waits only for theirs.',
          'What is outstanding holds up only the organisation it belongs to. Somebody who belongs to more than one can switch to another from the acceptance page and work there meanwhile.'
        ]
      },
      {
        heading: 'Who may accept for an entity',
        body: [
          'Only an owner: of the whole organisation, or of that entity. They tick three separate boxes - accepting the terms, accepting the Data Processing Agreement, and confirming they have authority to bind the entity - and give their full name and position. Anybody else sees which owners to ask.',
          'Adding a legal entity on the Organisation page accepts both documents for it in the same step, so a new entity is never open without them. The Organisation page shows who accepted for each entity, and when.'
        ]
      },
      {
        heading: 'What is recorded, and why',
        body: [
          'Each acceptance records the version of each document and a SHA-256 digest of its exact text, who accepted, the name and position they gave, the time, and the network address and browser it came from. For an entity it is also written to the audit log. Acceptances can only ever be added, never changed or removed: the database refuses.',
          'That record is what shows, if it is ever questioned, that the contract was made, by whom and on which text. Every version of both documents stays readable, and printable, at its own address under /legal, with its digest.'
        ]
      },
      {
        heading: 'When the documents change',
        body: [
          'Each person, and each entity, accepts once. A later version of either document is not accepted again: it applies from the date it takes effect, by notice under clause 12.1 of the terms, so nobody is stopped from working when the documents change.',
          'When a new version takes effect, every owner of the organisation is emailed with a summary of what changed and a link to it, whatever their notification settings, because it is notice under the contract. The notice is recorded in the audit log. If the organisation does not agree, an owner may end its use of the service by emailing info@waivern.com within 30 days of the change, or of that email if later.',
          'Somebody accepting for the first time, or an entity added later, accepts the version current at the time.'
        ]
      }
    ],
    related: ['organisation', 'managing-people', 'security']
  },
  {
    id: 'assistant',
    title: 'The assistant, and what it may not do',
    summary:
      'Optional help from a model your organisation chooses and controls. It drafts and explains; it never decides.',
    path: '/app/admin/assistant',
    keywords: [
      'ai',
      'model',
      'chat',
      'assistant',
      'llm',
      'openai',
      'azure',
      'anthropic',
      'prompt'
    ],
    sections: [
      {
        heading: 'It is off until you configure it',
        body: [
          'There is no default endpoint. Until an organisation points the platform at a model it controls and switches on a surface, nobody sees an assistant anywhere.',
          'The endpoint is yours: Azure OpenAI, an OpenAI account, Anthropic, or anything OpenAI-compatible you host. The key is stored encrypted and is never shown again.'
        ]
      },
      {
        heading: 'What it may do',
        body: [
          'Explain what a question or a record means, draft wording for you to edit, and point at where something is recorded. Answers are proposals. Nothing reaches a record until you write it yourself, and that act is what the audit log attributes to you.'
        ]
      },
      {
        heading: 'What it may not do',
        body: [
          'Rate a risk, decide whether a DPIA is required, approve or accept anything, state that a country is adequate, or confirm that a supplier is a processor. Those are decisions a named person must make and attest to.',
          'The rule it follows: where the platform would escalate a question rather than answer it, the assistant does not answer it either.'
        ]
      },
      {
        heading: 'What is sent, and what is kept',
        body: [
          "On an assessment it is given the template's questions and never your answers. In help it is given the built-in help topics and no records at all. Asked to suggest how an imported file\'s columns match, it is given the fields, the file\'s header row and up to three of its rows, cut short; for data subject requests, complaints, breaches and FOI requests, the header row only.",
          "Obvious identifiers - email addresses, telephone numbers, postcodes, card and national insurance numbers - are removed from a question before it is sent, and you are told what was removed. That catches shapes, not meaning: it will not notice a sentence about a named person's health. Do not type such things.",
          'Conversations are kept for thirty days and then deleted by the scheduled sweep.'
        ]
      },
      {
        heading: 'Reading subject access records',
        body: [
          "Records found for a subject access request hold other people's personal data, often sensitive. Before the model may read them, an administrator confirms its terms under the provider settings: who runs it (a supplier in the register as a processor, with its processor agreement recorded and, if it processes outside the UK, a transfer mechanism; or your own infrastructure), how long the provider keeps what it is sent, that it does not train on it, and where it processes it.",
          'The confirmation is recorded under your name and audited, and covers the endpoint and model as they were. Changing either switches reading off until the terms are confirmed again. The scheduled sweep raises a task to review them a year after they were confirmed.',
          'A DPIA is likely to be needed for this processing (UK GDPR Art 35). The settings screen links to start one from a template; it does not require one.'
        ]
      }
    ],
    related: [
      'assessments',
      'getting-started',
      'audit',
      'subject-access-disclosure'
    ]
  },
  {
    id: 'templates',
    title: 'Assessment templates',
    summary:
      'The question sets, versioned, so an assessment always shows the questions it was actually answered against.',
    path: '/app/templates',
    keywords: [
      'template',
      'version',
      'questions',
      'publish',
      'routing',
      'dpia template',
      'equality',
      'eia',
      'psed',
      'update',
      'see all',
      'filtered',
      'hidden'
    ],
    sections: [
      {
        heading: 'Only the templates for what you manage',
        body: [
          "The library shows the templates for what your organisation manages in Govern. UK templates - the ICO's methods and the equality duty - appear where some entity is under UK law, EU ones - the EDPB and CNIL methods, the Irish provider duties - where some entity is under EU law, and no data protection templates where every entity is under neither. AI governance templates always appear, for the framework you follow, and so does supplier due diligence, which the Third parties register uses. Cyber Essentials readiness appears once Cyber Essentials is turned on. Entity laws and Cyber Essentials are set on the Organisation page.",
          'A note above the list says how many are hidden and why. See all templates shows every one, and the address keeps that choice, so a reload or a shared link shows the same list. Templates you created or copied, have an assessment against or are editing are always shown, and every template still opens by its address. When Waivern releases templates, the offer to add them names those the list will show and counts the rest, which are added too and kept under See all templates.'
        ]
      },
      {
        heading: 'Versions matter',
        body: [
          "Publishing a new version never alters assessments already under way. An assessment records which version it used, so reading an old one shows the questions as they stood - not today's questions with yesterday's answers pasted under them."
        ]
      },
      {
        heading: 'Drafts, and abandoning one',
        body: [
          'Start a new draft opens the editor on a copy of the published version, and nothing is saved yet. Your first Save draft creates the next version, and until then Discard throws the draft away without a trace.',
          'Once saved, a draft is in the audit trail and is never deleted. If it is not going to be published, abandon it with a reason: it is kept as it was, marked abandoned, and cannot be changed again. A template has one open draft at a time, so abandoning one is also how you free the template for a fresh start. Its version number stays used, so the next draft takes the number after it.'
        ]
      },
      {
        heading: 'Routing rules',
        body: [
          'A template carries the rules that decide which approvals an answer set triggers. That is why two assessments from the same template can need different sign-off.'
        ]
      },
      {
        heading: 'Templates Waivern releases later',
        body: [
          "When Waivern ships a new template - the AI risk identification following DSIT's toolkit, for example - the library offers to add it. Adding it publishes it as a version of its own, alongside the legal references it cites. Nothing you already hold changes, including copies you have edited.",
          'When Waivern updates a template you already have, the library says which, and offers to publish the update as its next version. Assessments already started keep the version they ran against. A template with an open draft is left until the draft is published or abandoned.'
        ]
      },
      {
        heading: 'Which templates, under which law',
        body: [
          "The DPIA screening and the breach severity assessment serve the UK GDPR, the EU GDPR or both, because Articles 33 to 35 read the same in each; their questions cite both laws, and EU sources (the EDPB, WP29, the CNIL) beside the ICO. The full DPIA, the legitimate interests assessment and the UK transfer risk assessment are built on UK law and offered where some entity is subject to it. The CNIL method and the EU transfer impact assessment are offered to every organisation, as are the supplier due diligence questionnaires, which cite UK GDPR Articles 28 and 32. Where a question cites both laws, an assessment shows the EU GDPR article only if its entity is subject to the EU GDPR, and the UK one only if it is subject to UK law. An entity marked as a provider of electronic communications services in Ireland is also offered the Electronic communications provider duties (Ireland) checklist, of what the Irish ePrivacy Regulations ask of a provider; it goes for review like the organisation's own templates.",
          "Under EU law, check also the list of processing that needs a DPIA published by your lead or competent authority under Article 35(4): the CNIL's, for France."
        ]
      },
      {
        heading: 'The AI obligations check',
        body: [
          "Which laws, contracts and insurance terms already govern how the organisation uses AI. It first asks where your customers, staff and job applicants are, then asks each topic once for each of the UK, the EU and the US you ticked, citing that place's law only: privacy, hiring and HR, decisions that seriously affect people, claims about AI, and who owns what AI produces. Contracts, insurance and record-keeping are asked once. The UK and the EU start ticked where the entity is under their data protection law; correct them if your people are elsewhere.",
          'The US references and those to the EU AI Act show the date they were last checked, because that law changes often. They are a place to start reading, not advice, and the check names no laws elsewhere in the world. Answer "Not sure" where you are, and say at the end what needs doing. Whoever approves the check is recorded as having reviewed it. It counts for 12 months.'
        ]
      },
      {
        heading: 'Equality impact assessments',
        body: [
          "The equality impact assessment follows the public sector equality duty: impact on each of the nine protected characteristics in turn, then the duty's three aims, then a decision. An impact nobody has looked into scores almost as badly as an adverse one. Where AI is involved it asks whether performance was measured across groups, as the AI Playbook suggests. Start one from an AI system's page to tie it to the system."
        ]
      }
    ],
    related: ['assessments', 'approvals']
  },
  {
    id: 'ai-incidents',
    title: 'AI incidents and concerns',
    summary:
      'Reports about AI systems - failures, harm, challenges to outcomes and concerns - each handled by a named person.',
    path: '/app/ai/incidents',
    keywords: [
      'incident',
      'harm',
      'complaint',
      'challenge',
      'appeal',
      'redress',
      'whistleblowing',
      'concern',
      'contest'
    ],
    sections: [
      {
        heading: 'Reporting',
        body: [
          'Anyone in the organisation can report something about an AI system, whatever their role: an incident where it failed or misbehaved, harm to someone, a challenge to an outcome from somebody affected, or a concern. If you are not sure which system it is, say so - whoever triages it will work it out.',
          "Tick confidential to keep your name from everyone but the person handling it, the privacy administrators and the organisation's owners. The report itself is still visible, without the name, and the audit log does not name you either."
        ]
      },
      {
        heading: 'Handling',
        body: [
          "A report goes to the system's AI governance officer, else its owner, else to AI governance, with a task due within two days. They triage it - how serious, whether harm is actual, who handles it, and the risk it belongs to - then take it through investigation to resolution. Every step needs a note, and the timeline cannot be edited.",
          'Resolving needs an outcome. For a challenge, that is the decision a person reached and what was put right - the human review UK GDPR Article 22C, EU GDPR Article 22(3) and the AI Playbook ask for. A system with actual harm reported and not yet resolved shows as a serious gap on the register.'
        ]
      }
    ],
    related: ['ai-register', 'risks']
  },
  {
    id: 'ai-intake',
    title: 'Proposals to use AI',
    summary:
      'Ideas for using AI, captured before anything is built or bought, scored on value and feasibility, and decided with a reason.',
    path: '/app/ai/intake',
    keywords: [
      'intake',
      'proposal',
      'idea',
      'use case',
      'business case',
      'prioritise',
      'value',
      'feasibility',
      'environmental',
      'pipeline'
    ],
    sections: [
      {
        heading: 'Proposing',
        body: [
          'Anyone in the organisation can propose a use of AI. Four things are required, because the AI Playbook says they decide whether AI is the right tool at all: the need it meets, why AI rather than something simpler, what it should achieve, and its environmental impact. User research, data, skills and a stakeholder plan can be added as they become known.',
          "Say if members of the public would use it, if it would inform decisions about people's health, safety, rights or entitlements, and roughly what it would cost. Those raise cautions for whoever decides: the Playbook's advice against AI making significant decisions on its own, and the spend control thresholds - £100,000 for anything public-facing, £1 million otherwise."
        ]
      },
      {
        heading: 'Scoring and deciding',
        body: [
          'Whoever manages the register scores value and feasibility from 1 to 5. Four or more on both is pursue now; high value but hard is worth investing in; easy but modest is just that; neither is not now. The list puts unscored proposals first, then the rest by priority.',
          'Accepting needs a score and a reason, and puts the system on the AI register at the proposed stage, carrying the need and benefits with it. Declining and deferring need a reason too. A deferred proposal can be decided again; accepted and declined are final, and what was proposed is never rewritten.'
        ]
      }
    ],
    related: ['ai-register', 'ai-incidents']
  },
  {
    id: 'training',
    title: 'AI learning',
    summary:
      'What each person needs to know about AI for what they do, recorded as they complete it, and when it is due again.',
    path: '/app/training',
    keywords: [
      'training',
      'learning',
      'skills',
      'course',
      'competence',
      'civil service learning',
      'attestation'
    ],
    sections: [
      {
        heading: 'Who needs what',
        body: [
          'The AI Playbook asks that everybody working with AI has the skills it needs. Everyone here needs the fundamentals. Approvers, owners and AI governance leads need AI for decision makers; approvers and both AI governance roles need AI risk management; both AI governance roles and the privacy roles need data protection and AI; both AI governance roles and privacy administrators need ethics.',
          "Owning a system on the AI register adds AI for decision makers and AI risk management, because the Playbook names senior responsible owners as people who must understand AI's risks. A system whose owner's learning is not current shows that on the register."
        ]
      },
      {
        heading: 'Recording it',
        body: [
          'Record what you completed, with the date and, if you have one, a link to the certificate. Somebody who manages people can record it for others. Records are kept as written: a mistake is corrected by recording again, not by editing.',
          'Learning goes stale. Most courses count for two years; using generative AI tools counts for one, because the tools change fastest. Anything else you have done can be recorded too, though it does not count towards a requirement.'
        ]
      }
    ],
    related: ['ai-register', 'managing-people']
  },
  {
    id: 'transparency-records',
    title: 'Algorithmic transparency records',
    summary:
      "The public record of how an AI system is used, in the Algorithmic Transparency Recording Standard's own fields.",
    path: '/app/ai',
    keywords: [
      'atrs',
      'algorithmic transparency',
      'recording standard',
      'public sector',
      'dsit',
      'gov.uk',
      'publish'
    ],
    sections: [
      {
        heading: 'When one is needed',
        body: [
          "Central government departments, and arm's length bodies in scope, must publish a record for algorithmic tools that significantly influence decisions affecting the public or interact with the public directly. Other public bodies are encouraged to. Each AI system on the register says whether a record is required, voluntary or not in scope.",
          'A live system whose record is required and has none shows a gap on the register. A draft does not close it - it is not public yet.'
        ]
      },
      {
        heading: 'Writing it',
        body: [
          "A record starts from what is already known: the register entry, the system's approved assessments, and the risks raised from them with their mitigations. Every field follows the template's own numbering. Read each one - once approved it is a public statement.",
          'The model and development data sections may be left blank for an off-the-shelf model you did not train, tune or test, as the template allows. Everything else the template needs must be filled in before approval.'
        ]
      },
      {
        heading: 'Approval and publication',
        body: [
          "Somebody with the approver role, other than the person who started the draft, approves it. The approved content is then frozen. Export it in the template's layout, send it to DSIT, and once it appears in the repository record where.",
          'To change a record, start a new version. It begins from the one in force, and approving it supersedes the old version, which stays on the record.'
        ]
      }
    ],
    related: ['ai-register', 'exports']
  },
  {
    id: 'risk-appetite',
    title: 'Risk appetite',
    summary:
      'How much risk of each kind the organisation will carry, signed off, and what every risk is judged against.',
    path: '/app/risks/appetite',
    keywords: [
      'appetite',
      'tolerance',
      'orange book',
      'dsit',
      'board',
      'averse',
      'cautious',
      'open',
      'within appetite'
    ],
    sections: [
      {
        heading: 'One appetite per category',
        body: [
          "DSIT's AI Risk Management Toolkit asks for appetite to be set for each risk category at organisational level and signed off by the board. Each category can have its own statement, at one of four levels - averse, minimal, cautious or open - and an organisation default covers any category without one. Cyber security has its own appetite too, whichever AI framework you follow.",
          'A statement says in words what the organisation will and will not take on, and names the highest residual tier still within appetite. The tier is what the register checks; the words are what a reader holds the decision to.'
        ]
      },
      {
        heading: 'Proposing and signing off',
        body: [
          'Anyone with an organisation-wide role that manages risk can propose an appetite. It changes nothing until an approver with an organisation-wide role signs it off, naming where it was agreed - and the person who proposed it cannot be the one who signs it off.',
          'A proposal raises a task for the approvers with an organisation-wide role, or for the owners where nobody holds one, and each of them but its author is told by email if they asked for it. Its author is told when it is approved or rejected, and once one is approved, the owner of any risk it puts outside appetite is told too.',
          'A signed-off statement replaces the one before it, which stays on the record. Each carries a review date; when it passes, the privacy administrators are given a task to confirm or replace it.'
        ]
      },
      {
        heading: 'What "within appetite" means on the register',
        body: [
          "A risk is judged against its category's appetite, else the organisation default, else the platform's own assumption that residual high or critical is outside appetite. The risk page says which it was judged against.",
          'A risk with no residual rating counts as not within appetite - nobody has measured it. A risk outside appetite can still be accepted by an approver; the acceptance records that it was outside appetite at the time.'
        ]
      },
      {
        heading: 'The risk scale',
        body: [
          "Risks are rated on four by four by default, or on the five by five Orange Book scale that DSIT's toolkit uses - chosen on the organisation settings page. The scale can only be changed while the register is empty, so every risk on it is rated the same way."
        ]
      }
    ],
    related: ['risks', 'organisation', 'ai-register', 'ai-framework']
  },
  {
    id: 'ai-framework',
    title: 'AI governance framework',
    summary:
      'Whether AI risk follows the UK framework or NIST AI RMF, and what changes when the organisation moves from one to the other.',
    path: '/app/admin/ai-framework',
    keywords: [
      'framework',
      'nist',
      'ai rmf',
      'dsit',
      'playbook',
      'trustworthy',
      'characteristics',
      'crosswalk',
      'switch'
    ],
    sections: [
      {
        heading: 'What the framework decides',
        body: [
          'The categories AI risks are filed under and appetite is set against, the appetite guidance shown beside each level, the treatments suggested on a risk, and the AI risk identification template offered.',
          "The UK framework uses the nine categories of DSIT's AI Risk Management Toolkit. NIST AI RMF uses its seven characteristics of trustworthy AI, plus Financial and Legal and regulatory compliance, which keep the same meaning in both. Its template follows Map and Measure, and every question cites the NIST subcategory it serves.",
          'UK law applies whichever is followed. The NIST template still asks about the DPIA, solely automated decisions, the equality duty and transparency records.'
        ]
      },
      {
        heading: 'SI RMF 2.0 features (draft)',
        body: [
          "An organisation following NIST AI RMF can also opt in to what NIST's draft successor adds. It is off unless an owner or an AI governance lead switches it on. See the SI RMF 2.0 draft help for what it changes."
        ]
      },
      {
        heading: 'Competence level',
        body: [
          'Below the framework, the same page sets how much of it the organisation runs: Starter, Basic GRC competence or GRC Professional. See the competence level help for what each asks and claims.'
        ]
      },
      {
        heading: 'Asset classification',
        body: [
          'The information asset register classifies on one scheme: a neutral set by default, or the Government Security Classifications. Like the risk scale, it can only be changed while no asset is classified.'
        ]
      },
      {
        heading: 'Supplier review cycle',
        body: [
          'How many months between supplier reviews for each tier: by default twelve for critical and high, twenty-four for medium and thirty-six for low. Saving a change re-dates the next review of every supplier at that tier from its last review.'
        ]
      },
      {
        heading: 'Who can change it',
        body: [
          'An owner, a privacy administrator or an AI governance lead, holding the role across the whole organisation. A role confined to one legal entity can see which framework is followed but not change it.'
        ]
      },
      {
        heading: 'What a switch does',
        body: [
          'Choose a framework and the page shows what would change before anything does. Confirming then does three things.',
          "Risks are re-filed. Each risk under one of the old framework's categories moves to the nearest category in the new one, and the move is recorded against the risk. Risks under Financial, Legal, or a category of the organisation's own stay where they are.",
          'Appetite is proposed, not carried over. An appetite statement is a decision an approver signed, so for each new category the old statements map into, the most cautious of them is proposed again for an approver to decide. Until one is signed off, risks in that category are judged against the organisation default.',
          "The new framework's template is installed. Templates already held stay available, and assessments under way keep the template version they started on."
        ]
      },
      {
        heading: 'Moving back',
        body: [
          'Nothing is deleted, so switching back is the same operation the other way: risks are re-filed again, and appetite statements already signed off for the old categories still stand.',
          'While the SI RMF 2.0 draft features are on, the organisation cannot move to the UK framework. An owner or an AI governance lead switches them off first.'
        ]
      }
    ],
    related: [
      'si-rmf-draft',
      'ai-competence-level',
      'risk-appetite',
      'risks',
      'templates',
      'approval-workflows',
      'ai-profile'
    ]
  },
  {
    id: 'si-rmf-draft',
    title: 'SI RMF 2.0 features (draft)',
    summary:
      "Opting in to what NIST's draft successor to AI RMF 1.0 adds, and what happens to the profile, risks and appetite.",
    path: '/app/admin/ai-framework#edition',
    keywords: [
      'si rmf',
      'si rmf 2.0',
      'nist',
      'draft',
      'sp 2400-101',
      'accuracy',
      'systematic error',
      'bias',
      'edition',
      'opt in'
    ],
    sections: [
      {
        heading: 'What it is',
        body: [
          "On 9 December 2026 NIST published an Initial Public Draft of SI RMF 2.0 (NIST SP 2400-101 ipd), to follow AI RMF 1.0. It is open for comment until 8 February 2027 and may change. AI RMF 1.0 remains NIST's current version, and NIST does not endorse Govern.",
          'The draft says SI where 1.0 says AI. It means the same systems, so Govern goes on saying AI, and shows SI only in the name of the framework and in words quoted from NIST.'
        ]
      },
      {
        heading: 'Switching it on and off',
        body: [
          'On the AI governance framework settings page, for an organisation following NIST AI RMF. The page shows what would change before anything does.',
          'An owner or an AI governance lead, holding the role across the whole organisation, can switch it. A privacy administrator can choose the framework but not this.',
          'It only adds. No question, risk category, treatment or recorded status is removed. Switching it off puts the AI RMF 1.0 profile back exactly as it was, and keeps what was recorded under the draft in case it is switched on again.'
        ]
      },
      {
        heading: 'The profile',
        body: [
          "The draft keeps the same 72 subcategories and changes what 48 of them ask. The profile shows the draft's title and wording, and for those 48 what is new and what is no longer asked. That comparison is Waivern's reading; NIST has not published one.",
          'A status from 1.0 stands where the subcategory means the same. Where it does not, it is shown to confirm and does not count until somebody judges it against the new wording: press Still achieved, or choose where it stands now. To confirm from AI RMF 1.0 lists them. Targets carry over.',
          'The 1.0 profile stays one click away to read, but cannot be changed while the draft is on. The spreadsheet is of the profile on screen, and one of the draft says so in its name and in every row. The Integration API always gives AI RMF 1.0.',
          'At Starter and Basic GRC competence the same subcategories are in scope, but more are claimed only partly, because the draft asks for more: 17 of 27 at Starter and 5 of 42 at Basic.'
        ]
      },
      {
        heading: 'Accuracy as a risk category',
        body: [
          'The draft adds an eighth characteristic of trustworthy systems. Risks can be filed under Accurate, with systematic error managed, with its own appetite and treatments: outputs that are consistently wrong in one direction, for example. Unfair outcomes for people still belong under Fair, with harmful bias managed.',
          'No risk moves. If an appetite is approved for Valid and reliable, the same one is proposed for accuracy, for an approver to decide. If they reject it, it is not proposed again unless a new one is approved for Valid and reliable.',
          'After switching off, risks filed there stay there and are still judged against its appetite, but new ones cannot be. An appetite in force there can still be replaced when its review falls due, and one waiting for sign-off can still be decided. If the organisation later moves to the UK framework, they are re-filed under technical robustness.'
        ]
      },
      {
        heading: 'What the draft no longer covers',
        body: [
          'Harmful bias, including the bias of institutions and people; equity, inclusion and demographic diversity; affected communities as a group of their own; environmental impact; and weighing alternatives that do not use AI.',
          'Govern still asks about these with the draft on. UK law may still require them: the Equality Act 2010 and, for public bodies, the equality duty apply whichever framework is followed.'
        ]
      }
    ],
    related: ['ai-framework', 'ai-profile', 'risk-appetite', 'risks']
  },
  {
    id: 'ai-competence-level',
    title: 'AI competence level',
    summary:
      'Starter, Basic GRC competence or GRC Professional: how much of the AI governance framework the organisation runs, what Govern asks of it at each, and what brings it up a level.',
    path: '/app/admin/ai-framework#level',
    keywords: [
      'competence',
      'level',
      'starter',
      'basic',
      'grc',
      'professional',
      'tier',
      'triage',
      'escalation',
      'trigger',
      'deferred',
      'sme',
      'small business'
    ],
    sections: [
      {
        heading: 'The three levels',
        body: [
          'Starter is ten controls for an organisation using AI with no risk or compliance function: a named AI owner and deputy, a check of the laws that already apply, an AI use policy, the register, a five-question triage, supplier checks, a recorded decision, human review of output, incidents and switch-off, and a quarterly review. About two to four hours a month.',
          'Basic GRC competence keeps those and adds ten for someone with risk, compliance, security or privacy skills: risk appetite, a review group, a scored risk and impact assessment, supplier due diligence and contingency, training by role, transparency, monitoring, complaints and appeal, incident handling, and change and retirement.',
          'GRC Professional is the whole framework, for an organisation that builds or fine-tunes AI, sells it, or lets it make consequential decisions at scale. It is the level every organisation was at before levels existed, and stays the default.'
        ]
      },
      {
        heading: 'Choosing a level',
        body: [
          'On the AI governance framework settings page, under Competence level, pick a level. A preview opens below the levels: which templates will be installed, which register flags change and, under NIST AI RMF, how many subcategories the profile counts. Choose Move to the level to save it. Save answers, further down, records only the answers about the organisation, not a level.',
          'To stay where the organisation is, pick the level it is at and choose Keep. Nothing changes, but the decision is recorded. An organisation happy at GRC Professional, the default, does this once. The setup guide counts the level as chosen once a decision is recorded, and shows how many triggers still call for more: raise the systems that meet one, or move the organisation up.'
        ]
      },
      {
        heading: 'What a level changes',
        body: [
          "The assessment offered for a system: the triage at Starter, the risk and impact assessment at Basic, the full risk identification at GRC Professional, each written for the framework followed. The supplier questions follow the level too. Other levels' templates stay installed and are one click away in the library.",
          "The register's flags. At Starter and Basic a Tier 2 or Tier 3 system needs somebody named to review its output and a way to switch it off; supplier checks are asked of Tier 2 and Tier 3 only; monitoring, training and bias flags start at Basic; testing flags only at GRC Professional. Flags that come from UK law - automated decisions, transparency records, reported harm - are raised at every level.",
          'At Starter and Basic the guide has a step for the AI obligations check, done while one approved in the last 12 months exists, and one for the AI use policy, done once everybody with a role here is covered by one in force and has confirmed the current version. No other policy counts. Where your role cannot open or start one of these, the step says who to ask.',
          "The setup guide's steps, and, under NIST AI RMF, which subcategories the profile counts."
        ]
      },
      {
        heading: 'Tiers',
        body: [
          "Starter's triage puts each system in a tier. Tier 3 if its output could affect a decision about someone's job, money, housing, health, education, insurance or legal position, or reaches people without a person reviewing it. Tier 2 if it receives personal, confidential or customer data, or an error would cost money, legal exposure or reputation. Otherwise Tier 1.",
          'At Starter a Tier 3 system is flagged not to be deployed until it is raised to Basic or a practitioner has reviewed it.'
        ]
      },
      {
        heading: 'Raising one system',
        body: [
          "On an AI system's page, under Competence level, a system can be governed above the organisation: an AI hiring tool at a Starter organisation can take Basic's controls alone. Never below the organisation. Whoever configures the AI risk workflow for its entity decides, and the change is in the audit log."
        ]
      },
      {
        heading: 'Escalation triggers',
        body: [
          'The settings page lists the triggers met now, and each system lists those it meets. Most are read from the register, its assessments and AI incidents: a Tier 3 system, three Tier 2 systems, AI used in hiring or HR, harm from an AI incident, a system the EU AI Act may treat as high-risk, a model built or fine-tuned here, consequential decisions about people, an agent acting without review, a required bias audit.',
          "A model built here means one trained or fine-tuned here. A tool built here on a supplier's model does not count once it is recorded as deployed through a provider's API, a public AI app or AI features in software you bought. A system marked built here with any other deployment, or none recorded, is counted: hosting a model yourself says nothing about whose it is.",
          'Four are facts about the organisation that only it can give: a customer, investor or insurer has asked for evidence; it has more than about 100 people or a risk function; it sells AI; it is in a regulated sector. On the settings page, under What is true of the organisation today, tick only those that are true now. They are answers, not settings to switch triggers on: each one ticked is a trigger met.',
          'Triggers prompt. They never change a level by themselves, and they do not undo a choice: the setup step counts it and shows how many call for more.'
        ]
      },
      {
        heading: 'Moving down',
        body: [
          'Nothing is deleted. Answers and fields the lower level does not ask stay on each record and are still shown; the flags, the guide and the profile scope follow the new level. Profile statuses on subcategories the new level defers are kept and shown with them.'
        ]
      },
      {
        heading: 'Who can change it',
        body: [
          "The organisation's level: whoever can change the framework. One system's level: whoever configures the AI risk workflow for its entity."
        ]
      }
    ],
    related: ['ai-framework', 'ai-register', 'ai-profile', 'templates']
  },
  {
    id: 'ai-profile',
    title: 'NIST AI RMF profile',
    summary:
      "Where the organisation stands against each of NIST AI RMF's 72 subcategories, where it means to be, and the gap between.",
    path: '/app/ai/profile',
    keywords: [
      'nist',
      'ai rmf',
      'profile',
      'current',
      'target',
      'gap',
      'subcategory',
      'govern',
      'map',
      'measure',
      'manage',
      'playbook'
    ],
    sections: [
      {
        heading: 'Current and target',
        body: [
          "NIST describes an organisation's position as a current profile and a target profile. Here they sit side by side: for each subcategory, where the organisation is now and where it means to be, each as not started, partly, achieved or not applicable.",
          'A subcategory is short of target when the target is partly or achieved and the organisation is not there yet. Not assessed counts as not started, because nobody can show it is met.'
        ]
      },
      {
        heading: 'Evidence in Govern',
        body: [
          'Under each subcategory are the parts of Govern that go towards it, with how many records each holds: the AI register towards GOVERN 1.6, approved equality impact assessments towards MEASURE 2.11, and so on.',
          'They are counted, not judged. Holding records shows the means are in place; whether the outcome is met is for whoever sets the status to say, and the profile records who did.'
        ]
      },
      {
        heading: 'At Starter and Basic',
        body: [
          'A lighter competence level works towards fewer subcategories: 27 at Starter, 14 of them only partly, and 42 at Basic GRC competence. The profile shows those first and counts only those. Every other subcategory is marked as coming in at Basic or deferred to GRC Professional, with why and the trigger that brings it into scope.',
          'Partly means the intent is met in a simplified form a reviewer should not take for achievement.',
          'Set targets for this level gives each subcategory in scope a target - achieved, or partly where the level covers it only partly - where none is set. It never changes a target somebody set, and gives nothing deferred a target.'
        ]
      },
      {
        heading: 'The Playbook',
        body: [
          "Each subcategory carries the NIST AI RMF Playbook's suggested actions and the questions it suggests documenting, as a starting point for deciding what achieved means here. The Playbook is voluntary; borrow what fits."
        ]
      },
      {
        heading: 'Who sets it, and who sees it',
        body: [
          'AI governance, the AI governance lead, privacy administrators and owners, holding their role across the whole organisation, set statuses and notes. Every change is in the audit log. Anyone who can read records can see the profile and download it as a spreadsheet.',
          'The profile is there whichever framework the organisation follows, so an organisation on the UK framework can still show where it stands against NIST.',
          'An organisation that opts in to the SI RMF 2.0 draft sees a second profile against that text, kept apart from this one.'
        ]
      }
    ],
    related: [
      'ai-framework',
      'si-rmf-draft',
      'ai-competence-level',
      'ai-register',
      'exports'
    ]
  },
  {
    id: 'cyber-essentials',
    title: 'Cyber Essentials',
    summary:
      "The five technical controls of the UK's Cyber Essentials scheme, the rules for what a certificate's scope must include, the scopes you prepare for certification and their readiness.",
    path: '/app/cyber-essentials',
    keywords: [
      'cyber essentials',
      'cyber essentials plus',
      'ce plus',
      'ncsc',
      'iasme',
      'danzell',
      'willow',
      'firewall',
      'secure configuration',
      'patching',
      'security updates',
      'mfa',
      'multi-factor authentication',
      'malware',
      'byod',
      'certification scope',
      'readiness',
      'self-assessment',
      'automatic fail',
      'ppn 014'
    ],
    sections: [
      {
        heading: 'What it is',
        body: [
          'Cyber Essentials is a UK government-backed certification scheme run by NCSC, with IASME as its delivery partner. It checks five technical controls: firewalls, secure configuration, security update management, user access control and malware protection. Basic certification is a self-assessment that an independent certification body marks; Cyber Essentials Plus adds technical testing by an assessor.',
          'It is a scheme, not a law. An organisation takes it up, or a contract asks for it: central government and NHS buyers ask for it from suppliers handling personal information under PPN 014. Govern does not present it as a legal duty.'
        ]
      },
      {
        heading: 'Editions',
        body: [
          'The requirements are reviewed every year. NCSC numbers each edition of its requirements document (v3.2, v3.3) and IASME names the question set that goes with it (Willow, Danzell). The page opens on the edition new assessments use today, and you can switch to the earlier one, which certificates issued under it were assessed against.',
          'Under Danzell, two answers fail an assessment outright, whatever else is right: high-risk or critical updates not installed within 14 days, and a cloud service without multi-factor authentication where it offers it. Those requirements are marked automatic fail.'
        ]
      },
      {
        heading: 'Scope',
        body: [
          "A certificate covers what its scope covers. A scope can be the whole organisation or a separately managed sub-set, but it must include end-user devices, and cloud services that hold the organisation's data cannot be left out. Staff's own devices, home working, wireless devices and accounts used by suppliers each have their own rule, listed on the requirements page with the NCSC page it comes from."
        ]
      },
      {
        heading: 'Turning it on',
        body: [
          'The requirements page is open to everyone, because the same requirements are what you ask of a supplier that holds the certificate. Preparing your own certification is turned on by an owner in the organisation settings, which adds Cyber Essentials to the home page. Turning it off hides your scopes and keeps them.'
        ]
      },
      {
        heading: 'Your scopes',
        body: [
          'Add a scope for each certificate you hold or will apply for. It has a home legal entity, which decides who may open and change it, and lists every legal entity the certificate covers, because the assessment names each one. Say whether it is the whole organisation or a sub-set; a sub-set must say how it is separated from the rest, by a firewall or VLAN. Record its boundary - business unit, network boundary and locations - and anything left outside it, with why.',
          "A scope is prepared against the edition of the requirements in force when it is added. Only people who can see its home entity can open it, and they see the assets only of the covered entities they can open themselves. You can bring an entity into a scope only if you can change its records, and move a scope's home only to another entity it covers. Its owner must be able to open records in its home entity.",
          "A legal entity that is a scope's home cannot be deleted while the scope also covers other entities: move the scope's home to one of them first.",
          "Place assets from the information asset register in the scope or leave them out. Only assets of the entities it covers can be placed. One left out needs a reason the requirements allow - a segregated sub-set, no internet connection, a personal device used only for calls, texts or an MFA app, a device a supplier, contractor or customer owns, a student's own device, a home router you did not supply, a bespoke part of a web application - or another reason explained in a note. Cloud services cannot be left out, except from a sub-set that does not use them, as in a segregated sub-set; nor can a device the organisation owns be left out as someone else's. An asset hosted on premises is not a cloud service, whatever cloud model it once recorded.",
          'Record alike devices as one asset with how many there are, such as one laptop build: Govern is not a device inventory, and a Cyber Essentials Plus assessor samples representative devices anyway.',
          "Under Before assessment, the scope lists what still stands in the way: no end-user devices in scope; cloud services of the covered entities not yet in it; for a whole-organisation scope, assets of the covered entities neither in nor left out; anything in scope out of vendor support; anything in scope since retired. Each names the rule it comes from. Adding, changing and placing are all audited. Removing an entity from a scope takes its assets off the scope's lists."
        ]
      },
      {
        heading: 'Readiness',
        body: [
          'Turning Cyber Essentials on installs the readiness template, Cyber Essentials readiness (v3.3, Danzell), and a sign-off workflow for it: the scheme asks a board member or someone equivalent to sign the self-assessment off, so a readiness assessment goes to an approver. If either was deleted, install it again from the templates or workflows page.',
          "Start a readiness assessment from the scope's page, not from the assessments list: it belongs to the scope and to its home entity, and is answered with a template for the edition the scope is prepared against. While one is being answered or awaiting sign-off, the scope's page links to it instead of starting another. Its sections follow the question set's order - organisation, scope, firewalls, secure configuration, security update management, user access control and malware protection - leaving out insurance, which tests no control. Each question is in Govern's words, cites the NCSC requirement it tests, and names the part of IASME's question set it corresponds to, so you can carry your answers across to the assessment portal. Where a requirement may not apply, the question offers not applicable; say why in the notes.",
          'The outcome is not a risk score. It counts the requirements your answers leave unmet: none is ready to apply, one to three is not ready with a few requirements to meet, and four or more is not ready. A no to a question the question set fails outright - critical and high-risk updates within 14 days, or MFA on every cloud service - makes the outcome not ready with an automatic fail, however few others are missed.',
          "Once a readiness assessment is submitted, the scope's page shows the outcome and links to its status by requirement: each requirement of the scope's edition, met, not met, not applicable or not asked, with the questions that tested it and how each was answered. It is read from the answers as they were submitted, so changes to an assessment sent back for more work show once it is submitted again. It also says where sign-off stands, such as rejected at sign-off, and reads the answers against the edition they were given for: if the scope's edition changes afterwards, the page says so, and the scope needs assessing again. A requirement under a question that was not asked, such as the firewall administration interface when nobody said it is reachable from the internet, is not applicable rather than unmet."
        ]
      },
      {
        heading: 'Risks from unmet requirements',
        body: [
          "On the status by requirement page, each requirement the latest submitted readiness assessment left unmet offers a risk to raise, filled in to start from: filed as cyber security, raised from that assessment and linked to the scope, with a mitigation naming the requirement. Rate it, choose who owns the mitigation and when it is due, reword anything, then press Raise risk. Nothing reaches the register until you do. While its mitigation is in hand, or verified since the assessment and waiting for the next one to confirm it, the requirement does not offer another; if a later assessment still finds it unmet, it offers one again. The mitigation's owner must be someone who can open the scope's records.",
          'Mitigations naming a requirement, on risks raised from this page, are listed under it with their status. A verified one is shown as evidence that the requirement is in place. It does not change the readiness answer: only a new readiness assessment says the scope now meets it.'
        ]
      },
      {
        heading: 'Wording and codes',
        body: [
          "The requirements are in Govern's words, not NCSC's, with the page of NCSC's document each comes from, so you can check them against the source. IASME's question set is not reproduced.",
          "Each requirement has a code, such as ce:v3.3:UAC.MFA_CLOUD. Put it in a mitigation's Control field to say which requirement the mitigation meets, and the mitigation shows the requirement in words."
        ]
      }
    ],
    related: ['risks', 'third-parties', 'information-assets']
  }
];

/**
 * How the topics are grouped for a reader.
 *
 * Here rather than in the page, so the index, the exported document and
 * anything else that presents the help all order it the same way — and so a
 * topic added without being filed is a test failure rather than a topic
 * nobody can find by browsing.
 */
export const HELP_GROUPS: Array<{ heading: string; ids: string[] }> = [
  {
    heading: 'Getting your bearings',
    ids: [
      'getting-started',
      'tour',
      'guide',
      'personas',
      'roles-and-access',
      'tasks',
      'security',
      'trials'
    ]
  },
  {
    heading: 'Doing the work',
    ids: [
      'assessments',
      'approvals',
      'contributor-links',
      'risks',
      'risk-appetite',
      'discussion',
      'training'
    ]
  },
  {
    heading: 'The registers',
    ids: [
      'ropa',
      'information-assets',
      'policies',
      'policy-documents',
      'third-parties',
      'contracts',
      'sharing-agreements',
      'breaches',
      'data-subject-requests',
      'subject-access-records',
      'subject-access-disclosure',
      'subject-access-exemption-log',
      'complaints',
      'information-requests',
      'cookies',
      'marketing',
      'ie-eprivacy',
      'ai-register',
      'ai-intake',
      'ai-chain',
      'ai-incidents',
      'ai-profile',
      'cyber-essentials',
      'transparency-records',
      'transfers',
      'authorities',
      'findings',
      'evidence'
    ]
  },
  {
    heading: 'Seeing where you stand',
    ids: [
      'dashboard',
      'trends',
      'reviews',
      'service-levels',
      'exports',
      'export-everything',
      'audit'
    ]
  },
  {
    heading: 'Setting it up',
    ids: [
      'templates',
      'approval-workflows',
      'ai-framework',
      'si-rmf-draft',
      'ai-competence-level',
      'integrations',
      'imports',
      'organisation',
      'delete-entity',
      'terms-and-agreements',
      'managing-people',
      'emails-sent',
      'assistant'
    ]
  }
];

export const TOPIC_BY_ID = new Map(HELP_TOPICS.map((t) => [t.id, t]));
