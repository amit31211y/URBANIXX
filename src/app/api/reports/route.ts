import { NextResponse } from 'next/server';
import { verifyReportSubmission } from '@/domain/reportAiVerifier';
import {
  checkDuplicateReport,
  createReport,
  CreateReportSchema,
  listReports,
  sanitizeReportForVoter,
} from '@/lib/communityStore';
import { resolveVoterIdentity } from '@/lib/voterIdentity';

const RATE_WINDOW_MS = 60_000;
const MAX_POSTS_PER_WINDOW = 12;
const postLog = new Map<string, number[]>();

function isRateLimited(clientKey: string): boolean {
  const now = Date.now();
  const recent = (postLog.get(clientKey) ?? []).filter((ts) => now - ts < RATE_WINDOW_MS);
  if (recent.length >= MAX_POSTS_PER_WINDOW) {
    postLog.set(clientKey, recent);
    return true;
  }
  recent.push(now);
  postLog.set(clientKey, recent);
  return false;
}

export async function GET(request: Request) {
  try {
    const voter = resolveVoterIdentity(request);
    const rawReports = await listReports();
    const reports = rawReports.map((r) => sanitizeReportForVoter(r, voter));
    const confirmedReportIds = reports.filter((r) => r.confirmedByMe).map((r) => r.id);
    const res = NextResponse.json({ reports, confirmedReportIds });
    if (voter.setCookieHeader) {
      res.headers.append('Set-Cookie', voter.setCookieHeader);
    }
    return res;
  } catch {
    return NextResponse.json(
      { error: 'Unable to load community reports right now. Please try again.' },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const clientIp = request.headers.get('x-forwarded-for') ?? 'local';
    if (isRateLimited(clientIp)) {
      return NextResponse.json(
        { error: 'Too many submissions in a short time. Please wait a minute and try again.' },
        { status: 429 }
      );
    }

    const body: unknown = await request.json();
    const parsed = CreateReportSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: 'Please check the highlighted fields before submitting.',
          issues: parsed.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    const aiVerification = verifyReportSubmission({
      title: parsed.data.title,
      description: parsed.data.description,
      category: parsed.data.category,
      locationLabel: parsed.data.locationLabel,
      photoDataUrl: parsed.data.photoDataUrl,
      videoDataUrl: parsed.data.videoDataUrl,
      mediaTelemetry: parsed.data.mediaTelemetry,
    });

    if (aiVerification.verdict === 'flagged_prank') {
      return NextResponse.json(
        {
          error: `AI Anti-Prank Guard blocked this submission (${aiVerification.score}%): ${aiVerification.reasons[0] ?? 'Appears to be a prank, blank media, or non-civic test report.'}`,
          aiVerification,
        },
        { status: 422 }
      );
    }

    // Indore 311 + Jakarta JAKI 120m Spatial Duplicate Guard
    if (!parsed.data.allowDuplicate) {
      const dup = await checkDuplicateReport(parsed.data.coordinate, parsed.data.category);
      if (dup.isDuplicate && dup.matchingReport) {
        return NextResponse.json(
          {
            error: `Duplicate detected within ${dup.distanceMeters}m: "${dup.matchingReport.title}" is already tracked. Confirm it to boost its priority instead of duplicating!`,
            duplicateOf: dup.matchingReport,
            distanceMeters: dup.distanceMeters,
          },
          { status: 409 }
        );
      }
    }

    const created = await createReport(parsed.data, aiVerification);
    return NextResponse.json({ report: created, aiVerification }, { status: 201 });
  } catch {
    return NextResponse.json(
      { error: 'Could not save your report. Please check your connection and try again.' },
      { status: 500 }
    );
  }
}
