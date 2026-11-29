import { NextResponse } from 'next/server';
import { ROAD_SEGMENTS } from '@/data/davangereGeo';
import { DAVANGERE_WASTE_STREETS } from '@/data/davangereWasteData';
import { computeCityPulseOutcomes } from '@/domain/cityPulseOutcomes';
import { calculatePriorityScore } from '@/domain/priorityScore';
import { listReports } from '@/lib/communityStore';
import { listUtilityNotices } from '@/lib/utilityOutageStore';
import { getWasteRuntimeState } from '@/lib/wasteStore';

function csvEscape(v: string | number | boolean | null | undefined): string {
  const s = String(v ?? '');
  if (s.includes(',') || s.includes('"') || s.includes('\n')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

/**
 * Taipei Open-Data + Indore 311 + CAG Impact Benchmark API:
 * GET /api/citypulse           -> Live computed CityPulse JSON outcomes + sanitized civic records
 * GET /api/citypulse?format=csv -> Downloadable open-data CSV of Davangere civic reports & SLA status
 */
export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const format = url.searchParams.get('format');

    const [reports, wasteState, utilityNotices] = await Promise.all([
      listReports(),
      getWasteRuntimeState(),
      listUtilityNotices(),
    ]);

    const outcomes = computeCityPulseOutcomes({
      segments: ROAD_SEGMENTS,
      reports,
      wasteStreets: DAVANGERE_WASTE_STREETS,
      missedTickets: wasteState.missedTickets,
      opsState: wasteState.opsState,
      gvpHotspots: wasteState.gvpHotspots,
      utilityNotices,
      nowEpochMs: Date.now(),
    });

    if (format === 'csv') {
      const headers = [
        'id',
        'title',
        'category',
        'status',
        'assignedDepartment',
        'slaHours',
        'priorityScore',
        'confirmations',
        'citizenRepairConfirmed',
        'cagReference',
        'locationLabel',
        'lat',
        'lng',
        'createdAt',
        'isDemo',
      ];
      const rows = reports.map((r) => {
        const prio = calculatePriorityScore(
          r.priorityInputs,
          r.overrideScore !== null && r.overrideReason
            ? { score: r.overrideScore, reason: r.overrideReason }
            : null
        ).effectiveScore;
        return [
          r.id,
          r.title,
          r.category,
          r.status,
          r.assignedDepartment ?? '',
          r.slaHours ?? 48,
          prio,
          r.confirmations,
          Boolean(r.citizenRepairConfirmed),
          r.cagReference ?? '',
          r.locationLabel,
          r.coordinate[1],
          r.coordinate[0],
          r.createdAt,
          r.isDemo,
        ]
          .map(csvEscape)
          .join(',');
      });
      const csv = [headers.join(','), ...rows].join('\n');
      return new NextResponse(csv, {
        status: 200,
        headers: {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': 'attachment; filename="davangere-one-citypulse-open-data.csv"',
        },
      });
    }

    return NextResponse.json({
      outcomes,
      counts: {
        reports: reports.length,
        missedWasteTickets: wasteState.missedTickets.length,
        gvpHotspots: wasteState.gvpHotspots.length,
        utilityNotices: utilityNotices.length,
      },
    });
  } catch {
    return NextResponse.json(
      { error: 'Unable to compute live CityPulse open-data outcomes.' },
      { status: 500 }
    );
  }
}
