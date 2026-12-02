import { NextResponse } from 'next/server';
import {
  listReports,
  patchReport,
  resetJudgeDemoReports,
} from '@/lib/communityStore';
import {
  listRepairHistory,
  recordRepairEntry,
  RepairMemoryPostSchema,
  resetDemoRepairHistory,
} from '@/lib/repairMemoryStore';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const history = await listRepairHistory();
    return NextResponse.json({
      history,
      dataDisclosure:
        'Repair Memory history combines clearly badged SIMULATED DEMO records and LOCAL RECORDED session actions. Live municipal ERP integration requires Davangere City Corporation API access.',
      generatedAt: new Date().toISOString(),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Unable to load repair memory.' },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body: unknown = await request.json();
    const parsed = RepairMemoryPostSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: 'Invalid repair memory request.',
          issues: parsed.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    if (parsed.data.action === 'reset_demo') {
      const [history, reports] = await Promise.all([
        resetDemoRepairHistory(),
        resetJudgeDemoReports(),
      ]);
      return NextResponse.json({
        reset: true,
        history,
        reports,
      });
    }

    const entry = await recordRepairEntry(parsed.data);
    let updatedReport = null;
    if (parsed.data.linkedReportId && parsed.data.resolveLinkedReport !== false) {
      // Repair memory logs advance the linked report to `in_progress`; final `resolved`
      // closure strictly requires an AI + GPS verified on-site After photo via /admin.
      updatedReport = await patchReport(parsed.data.linkedReportId, {
        action: 'review',
        status: 'in_progress',
      });
    }

    const [history, reports] = await Promise.all([listRepairHistory(), listReports()]);
    return NextResponse.json(
      {
        entry,
        updatedReport,
        history,
        reports,
      },
      { status: 201 }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Repair memory write failed.' },
      { status: 400 }
    );
  }
}
