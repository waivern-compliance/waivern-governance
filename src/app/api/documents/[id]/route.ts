import { NextResponse } from 'next/server';

import { can } from '@/lib/rbac';
import { getActiveSession } from '@/lib/session';
import { mayReadContractDocument } from '@/services/contracts';
import {
  ContentAltered,
  DocumentQuarantined,
  readDocument,
  recordDownload
} from '@/services/documents';
import {
  inDisclosureUnderReview,
  packDownloaded
} from '@/services/dsar-disclosure';
import { isTextToFollow } from '@/services/policies';

export const dynamic = 'force-dynamic';

/**
 * Hand back one stored file.
 *
 * Behind the session rather than a signed link, because a processor agreement
 * is not something to make guessable. The check is the same one the record
 * itself uses: whoever may read the supplier or the breach may read what is
 * attached to it, scoped to the entity where the document carries one.
 */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const active = await getActiveSession();
  if (!active)
    return NextResponse.json({ error: 'Not signed in' }, { status: 401 });

  let document;
  try {
    document = await readDocument(id, active.membership.organisationId);
  } catch (error) {
    if (error instanceof ContentAltered) {
      // Refused rather than served. A file that no longer matches its hash is
      // exactly what this platform exists to notice.
      return NextResponse.json(
        {
          error:
            'This file does not match the hash recorded when it was uploaded.'
        },
        { status: 409 }
      );
    }
    if (error instanceof DocumentQuarantined) {
      // Held, not deleted: the virus scanner flagged it after it was stored,
      // and the privacy administrators have a task to decide what it is.
      return NextResponse.json(
        {
          error:
            'The virus scanner flagged this file. It is held and cannot be downloaded.'
        },
        { status: 423 }
      );
    }
    throw error;
  }
  if (!document)
    return NextResponse.json({ error: 'No such document' }, { status: 404 });

  // A record found for a subject access request is the requester's personal
  // data, and often other people's: for those who handle requests, not for
  // everyone who reads the registers. The person approving a disclosure sees
  // the records and the pack of a disclosure put in front of them, and no
  // others.
  const entity = document.entityId ?? undefined;
  const subjectAccess =
    document.subjectType === 'dsr_record' ||
    document.subjectType === 'dsr_disclosure';
  const allowed = subjectAccess
    ? can(active.membership.grants, 'dsr.handle', entity) ||
      (can(active.membership.grants, 'dsr.approve_disclosure', entity) &&
        (await inDisclosureUnderReview(
          active.membership.organisationId,
          document
        )))
    : can(active.membership.grants, 'record.read', entity) ||
      // The policy somebody is asked to confirm they have read.
      (document.subjectType === 'policy' &&
        (await isTextToFollow(
          active.membership.organisationId,
          document.id,
          active.userId
        )));
  if (!allowed) {
    return NextResponse.json(
      { error: 'Not part of your access' },
      { status: 403 }
    );
  }
  // A contract's signed copy is part of its commercial terms.
  if (
    (await mayReadContractDocument(
      active.membership.organisationId,
      document.id,
      { userId: active.userId, grants: active.membership.grants }
    )) === false
  ) {
    return NextResponse.json(
      { error: "This contract's terms are not shown to you" },
      { status: 403 }
    );
  }

  const actor = {
    actorKind: 'user' as const,
    actorUserId: active.userId,
    actorLabel: active.email
  };
  await recordDownload({
    organisationId: active.membership.organisationId,
    document,
    actor
  });
  if (document.subjectType === 'dsr_disclosure')
    await packDownloaded({
      organisationId: active.membership.organisationId,
      disclosureId: document.subjectId,
      actor
    });

  return new NextResponse(new Uint8Array(document.content), {
    status: 200,
    headers: {
      'content-type': document.contentType,
      // Attachment, always. A PDF rendered inline from a governance record is
      // content somebody else supplied being displayed by our origin.
      'content-disposition': `attachment; filename="${document.filename.replace(/"/g, '')}"`,
      'content-length': String(document.byteSize),
      'cache-control': 'private, no-store',
      'x-content-type-options': 'nosniff'
    }
  });
}
