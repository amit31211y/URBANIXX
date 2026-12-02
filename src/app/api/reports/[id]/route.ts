import { NextResponse } from 'next/server';
import { verifyRepairProofApprovalToken } from '@/app/api/admin/ai-verify-resolution/route';
import {
  appendAuditLog,
  canPerformOfficerReview,
  getServerAdminSession,
} from '@/lib/adminAuth';
import {
  patchReportWithVoter,
  PatchReportSchema,
  sanitizeReportForVoter,
} from '@/lib/communityStore';
import { resolveVoterIdentity } from '@/lib/voterIdentity';

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body: unknown = await request.json();
    const parsed = PatchReportSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          error: 'Invalid update request.',
          issues: parsed.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    // SERVER-SIDE RBAC ENFORCEMENT:
    // Privileged officer actions ('review', 'assign_department', 'resolve_with_evidence') strictly require
    // an HMAC-SHA256 verified HttpOnly cookie. Browser Inspect Element / forged role headers fail with 403!
    const isPrivilegedAction =
      parsed.data.action === 'review' ||
      parsed.data.action === 'assign_department' ||
      parsed.data.action === 'resolve_with_evidence' ||
      parsed.data.action === 'merge_duplicate';

    let session = null;
    if (isPrivilegedAction) {
      session = await getServerAdminSession();
      if (!canPerformOfficerReview(session)) {
        await appendAuditLog({
          actor: session?.email ?? 'unauthenticated_citizen_browser',
          role: session?.role ?? 'citizen',
          action: `blocked_${parsed.data.action}`,
          targetId: id,
          outcome: 'blocked_403',
          details:
            'Blocked privileged mutation without valid HttpOnly officer session cookie (client/DevTools tampering neutralized).',
        });
        return NextResponse.json(
          {
            error:
              '403 Forbidden: Valid server-verified officer session (HttpOnly cookie) is required. Browser Inspect Element or client-supplied roles are rejected.',
            code: 'ADMIN_AUTH_REQUIRED',
          },
          { status: 403 }
        );
      }

      // STRICT ANTI-FRAUD RESOLUTION GATE:
      // Cannot resolve any issue without a server-verified 6-Gate AI + On-Site GPS/EXIF After-Repair photo!
      if (parsed.data.action === 'resolve_with_evidence') {
        const verifiedProof = verifyRepairProofApprovalToken(
          parsed.data.proofApprovalToken,
          id,
          parsed.data.afterPhotoDataUrl
        );
        if (!verifiedProof) {
          await appendAuditLog({
            actor: session!.email,
            role: session!.role,
            action: 'blocked_unverified_resolution',
            targetId: id,
            outcome: 'blocked_403',
            details:
              'Blocked resolution attempt without valid 6-Gate AI & on-site GPS/EXIF proof approval token (random/portal photos rejected).',
          });
          return NextResponse.json(
            {
              error:
                '422 Verification Required: Issues can ONLY be resolved with an AI-verified, coordinate-matched on-site After-Repair photo (Live Field Camera or Verified DSLR EXIF/Witness).',
              code: 'REPAIR_PROOF_REQUIRED',
            },
            { status: 422 }
          );
        }
      }
    }

    const voter = resolveVoterIdentity(request);
    const result = await patchReportWithVoter(id, parsed.data, voter);
    if (!result) {
      return NextResponse.json({ error: 'Report not found.' }, { status: 404 });
    }

    const sanitized = sanitizeReportForVoter(result.report, voter);

    if (parsed.data.action === 'confirm' && result.alreadyConfirmed) {
      const conflictRes = NextResponse.json(
        {
          error: 'You have already confirmed this report (limit: 1 confirmation per citizen).',
          alreadyConfirmed: true,
          confirmedByMe: true,
          report: sanitized,
        },
        { status: 409 }
      );
      if (voter.setCookieHeader) {
        conflictRes.headers.append('Set-Cookie', voter.setCookieHeader);
      }
      return conflictRes;
    }

    if (isPrivilegedAction && session) {
      await appendAuditLog({
        actor: session.email,
        role: session.role,
        action: parsed.data.action,
        targetId: id,
        outcome: 'allowed',
        details:
          parsed.data.action === 'review'
            ? `Updated report ${id} status to "${parsed.data.status}".`
            : parsed.data.action === 'resolve_with_evidence'
            ? `Uploaded after-repair proof for ${id} (${parsed.data.afterSummary.slice(0, 80)}).`
            : `Officer updated ${id}.`,
      });
    }

    const okRes = NextResponse.json({
      report: sanitized,
      confirmedByMe: result.confirmedByMe ?? sanitized.confirmedByMe,
    });
    if (voter.setCookieHeader) {
      okRes.headers.append('Set-Cookie', voter.setCookieHeader);
    }
    return okRes;
  } catch (err) {
    const message =
      err instanceof Error
        ? err.message
        : 'Unable to update report. Please check your input and try again.';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
