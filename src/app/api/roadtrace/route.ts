import { NextResponse } from 'next/server';
import { z } from 'zod';
import {
  appendAuditLog,
  canPerformOfficerReview,
  getServerAdminSession,
} from '@/lib/adminAuth';
import {
  adminUpdateRoadtraceFinding,
  getRoadtraceState,
  reportRecurrenceOnSection,
  submitContractorResponse,
} from '@/lib/roadtraceStore';

const PostActionSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('report_recurrence'),
    roadSectionId: z.string().min(3).max(40),
    description: z.string().trim().min(6).max(500),
    currentPhotoUrl: z.string().max(2_500_000).nullable().optional(),
  }),
  z.object({
    action: z.literal('contractor_response'),
    contractorId: z.string().min(3).max(40),
    submittedBy: z.string().trim().min(2).max(120),
    message: z.string().trim().min(8).max(600),
    type: z.enum(['response', 'dispute_attribution', 'correction_request']).default('dispute_attribution'),
  }),
  z.object({
    action: z.literal('admin_update_finding'),
    roadSectionId: z.string().min(3).max(40),
    stage: z
      .enum([
        'reported',
        'verified',
        'assigned',
        'work_started',
        'repair_submitted',
        'inspection_pending',
        'verified_resolved',
        'monitoring',
      ])
      .optional(),
    findingNote: z.string().trim().min(4).max(500).optional(),
    workOrderId: z.string().trim().max(60).optional(),
    contractorId: z.string().trim().max(40).optional(),
    afterPhotoUrl: z.string().max(2_500_000).nullable().optional(),
    investigationId: z.string().trim().max(40).optional(),
    investigationStatus: z
      .enum(['open_inspection_recommended', 'inspecting', 'finding_established', 'closed_no_fault'])
      .optional(),
  }),
]);

export async function GET() {
  const state = await getRoadtraceState();
  return NextResponse.json(state);
}

export async function POST(request: Request) {
  try {
    const body: unknown = await request.json();
    const parsed = PostActionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid ROADTRACE request payload.', issues: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const d = parsed.data;

    if (d.action === 'admin_update_finding') {
      const session = await getServerAdminSession();
      if (!canPerformOfficerReview(session)) {
        await appendAuditLog({
          actor: session?.email ?? 'unauthenticated_browser',
          role: session?.role ?? 'citizen',
          action: 'blocked_roadtrace_official_finding',
          targetId: d.roadSectionId,
          outcome: 'blocked_403',
          details: 'Blocked unauthorised user attempting to edit official ROADTRACE findings.',
        });
        return NextResponse.json(
          {
            error: '403 Forbidden: Only authorised officers with a verified HttpOnly session may edit official ROADTRACE findings.',
            code: 'ADMIN_AUTH_REQUIRED',
          },
          { status: 403 }
        );
      }

      const nextState = await adminUpdateRoadtraceFinding(d);
      if (!nextState) {
        return NextResponse.json({ error: 'Road section not found.' }, { status: 404 });
      }
      await appendAuditLog({
        actor: session!.email,
        role: session!.role,
        action: 'roadtrace_official_finding',
        targetId: d.roadSectionId,
        outcome: 'allowed',
        details: d.findingNote ?? `Updated section ${d.roadSectionId} stage to ${d.stage ?? 'verified'}.`,
      });
      return NextResponse.json(nextState);
    }

    if (d.action === 'report_recurrence') {
      const res = await reportRecurrenceOnSection(d);
      if (!res) {
        return NextResponse.json({ error: 'Road section not found.' }, { status: 404 });
      }
      return NextResponse.json(res, { status: 201 });
    }

    if (d.action === 'contractor_response') {
      const updated = await submitContractorResponse(d);
      if (!updated) {
        return NextResponse.json({ error: 'Contractor record not found.' }, { status: 404 });
      }
      return NextResponse.json({ contractor: updated }, { status: 201 });
    }

    return NextResponse.json({ error: 'Unsupported action.' }, { status: 400 });
  } catch {
    return NextResponse.json({ error: 'ROADTRACE server operation failed.' }, { status: 500 });
  }
}
