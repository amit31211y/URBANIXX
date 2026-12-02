import { describe, expect, it } from 'vitest';
import { GET as getCityPulseApi } from '@/app/api/citypulse/route';
import { GET as getReportsApi } from '@/app/api/reports/route';
import { GET as getUtilitiesApi } from '@/app/api/utilities/route';
import { GET as getWasteApi } from '@/app/api/waste/route';
import { ROAD_SEGMENTS, SEED_DEMO_REPORTS } from '@/data/davangereGeo';
import {
  DAVANGERE_WASTE_STREETS,
  SEED_GVP_HOTSPOTS,
  SEED_MISSED_COLLECTIONS,
  SEED_UTILITY_NOTICES,
} from '@/data/davangereWasteData';
import { PatchReportSchema } from '@/lib/communityStore';
import { computeCityPulseOutcomes } from './cityPulseOutcomes';
import {
  classifyIndianRoadDefect,
  detectNearbyDuplicateReport,
  INDIAN_ROAD_AI_DISCLOSURE,
} from './indianRoadAi';

describe('CITYPULSE Outcome Engine, Indian Road AI & 120m Spatial Duplicate Guard', () => {
  const fixedNowMs = Date.UTC(2026, 10, 28, 9, 0, 0);

  it('classifies Indian road/footpath/utility-cut defects with honest prototype disclosure', () => {
    const cagFootpath = classifyIndianRoadDefect({
      title: 'MCC A Block water tank footpath blocked by utility pole',
      description: 'Footpath width under 1.2m forces elderly pedestrians onto traffic',
      selectedCategory: 'obstruction',
      hasPhoto: true,
      mediaTelemetry: { mediaType: 'photo', pixelVariance: 42 },
    });
    expect(cagFootpath.ircComplianceRisk).toBe(true);
    expect(cagFootpath.severityBand).toBe('critical');
    expect(cagFootpath.suggestedDepartment).toContain('DCC');
    expect(cagFootpath.modelDisclosure).toBe(INDIAN_ROAD_AI_DISCLOSURE);

    const deepUtilityCut = classifyIndianRoadDefect({
      title: 'UGD pipeline dug up road near Jayadeva Circle',
      description: 'Deep trench left unrestored after cable digging causes two-wheeler skids',
      selectedCategory: 'road_pothole',
      hasPhoto: true,
      mediaTelemetry: { mediaType: 'photo', pixelVariance: 36 },
    });
    expect(deepUtilityCut.detectedDefectLabel).toContain('Utility Road Digging');
    expect(deepUtilityCut.severityBand).toBe('critical');

    const standardUtilityCut = classifyIndianRoadDefect({
      title: 'Cable digging patch left uneven on Hadadi Road',
      description: 'Gravel trench along side lane after fiber work needs asphalt resurfacing',
      selectedCategory: 'road_pothole',
      hasPhoto: true,
      mediaTelemetry: { mediaType: 'photo', pixelVariance: 32 },
    });
    expect(standardUtilityCut.detectedDefectLabel).toContain('Utility Road Digging');
    expect(standardUtilityCut.severityBand).toBe('high');
  });

  it('detects open duplicate civic reports within 120m and ignores distant or resolved ones', () => {
    // 35m away from MCC A Block obstruction ([75.9144, 14.4552])
    const dup = detectNearbyDuplicateReport(
      [75.9146, 14.4553],
      'broken_footpath',
      SEED_DEMO_REPORTS,
      120
    );
    expect(dup.isDuplicate).toBe(true);
    expect(dup.matchingReport?.id).toBe('rep-cag-mcc-footpath');
    expect((dup.distanceMeters ?? 999) < 120).toBe(true);

    // Far away (~2.5 km away near BIET)
    const far = detectNearbyDuplicateReport(
      [75.9003, 14.4453],
      'broken_footpath',
      SEED_DEMO_REPORTS,
      120
    );
    expect(far.isDuplicate).toBe(false);

    // Near already-resolved report ([75.9190, 14.4602]) should NOT block new report
    const nearResolved = detectNearbyDuplicateReport(
      [75.9190, 14.4602],
      'broken_footpath',
      SEED_DEMO_REPORTS,
      120
    );
    expect(nearResolved.isDuplicate).toBe(false);
  });

  it('dynamically recalculates CITYPULSE Outcome Scores when CAG repair is confirmed or GVP cleared', () => {
    const baseline = computeCityPulseOutcomes({
      segments: ROAD_SEGMENTS,
      reports: SEED_DEMO_REPORTS,
      wasteStreets: DAVANGERE_WASTE_STREETS,
      missedTickets: SEED_MISSED_COLLECTIONS,
      opsState: {
        vehicleBreakdowns: {},
        workerConfirmations: {},
        householdConfirmations: {},
      },
      gvpHotspots: SEED_GVP_HOTSPOTS,
      utilityNotices: SEED_UTILITY_NOTICES,
      nowEpochMs: fixedNowMs,
    });

    expect(baseline.cagAuditBenchmarks.length).toBe(4);
    expect(baseline.departments.length).toBeGreaterThanOrEqual(3);
    expect(baseline.wards.length).toBeGreaterThanOrEqual(3);
    expect(baseline.disclaimer).toContain('Not official municipal government ratings');

    // Simulate closed-loop CAG MCC A Block repair + citizen confirmation + GVP drain hotspot clearance!
    const improvedReports = SEED_DEMO_REPORTS.map((r) =>
      r.id === 'rep-cag-mcc-footpath'
        ? {
            ...r,
            status: 'resolved' as const,
            citizenRepairConfirmed: true,
            repairEvidence: {
              beforeDate: '2026-11-27',
              afterDate: '2026-11-28',
              beforeSummary: 'Obstructed footpath < 1.2m',
              afterSummary: 'Restored >= 1.5m IRC-103 walkway',
              verifiedBy: 'DCC Field Engineer',
              walkabilityDelta: 'Removed MCC A Block barrier',
              isDemo: true,
            },
          }
        : r
    );
    const clearedGvps = SEED_GVP_HOTSPOTS.map((g) =>
      g.id === 'gvp-mandipet-drain' ? { ...g, status: 'cleared_verified' as const } : g
    );

    const afterFix = computeCityPulseOutcomes({
      segments: ROAD_SEGMENTS,
      reports: improvedReports,
      wasteStreets: DAVANGERE_WASTE_STREETS,
      missedTickets: SEED_MISSED_COLLECTIONS,
      opsState: {
        vehicleBreakdowns: {},
        workerConfirmations: {
          'st-vidya-4th': {
            confirmedIso: new Date(fixedNowMs).toISOString(),
            confirmedByRole: 'DCC SWM Supervisor',
          },
        },
        householdConfirmations: {},
      },
      gvpHotspots: clearedGvps,
      utilityNotices: SEED_UTILITY_NOTICES,
      nowEpochMs: fixedNowMs,
    });

    expect(afterFix.roadAccessibility.scorePct).toBeGreaterThan(
      baseline.roadAccessibility.scorePct
    );
    expect(afterFix.civicResolution.scorePct).toBeGreaterThan(
      baseline.civicResolution.scorePct
    );
    expect(afterFix.wasteReliability.scorePct).toBeGreaterThan(
      baseline.wasteReliability.scorePct
    );
  });

  it('validates new closed-loop before/after evidence & citizen confirmation PATCH schemas', () => {
    // Rejects closing an issue without an authenticated data:image after-repair photo
    expect(
      PatchReportSchema.safeParse({
        action: 'resolve_with_evidence',
        afterSummary: 'Cleared pole debris and relaid flush footpath slabs.',
        verifiedBy: 'DCC Engineer',
      }).success
    ).toBe(false);

    // Accepts closing an issue when an on-site after-repair photo is provided
    expect(
      PatchReportSchema.safeParse({
        action: 'resolve_with_evidence',
        afterSummary: 'Cleared pole debris and relaid flush footpath slabs.',
        verifiedBy: 'DCC Engineer',
        afterPhotoDataUrl: 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAA==',
      }).success
    ).toBe(true);
    expect(
      PatchReportSchema.safeParse({
        action: 'citizen_confirm_repair',
        worked: true,
      }).success
    ).toBe(true);
  });

  it('serves live JSON & downloadable CSV from /api/citypulse plus /api/reports, /api/waste and /api/utilities', async () => {
    const jsonRes = await getCityPulseApi(new Request('http://127.0.0.1:3000/api/citypulse'));
    expect(jsonRes.status).toBe(200);
    const body = (await jsonRes.json()) as {
      outcomes: { roadAccessibility: { scorePct: number }; cagAuditBenchmarks: unknown[] };
      counts: { reports: number; gvpHotspots: number; utilityNotices: number };
    };
    expect(body.outcomes.roadAccessibility.scorePct).toBeGreaterThan(0);
    expect(body.outcomes.cagAuditBenchmarks.length).toBe(4);
    expect(body.counts.reports).toBeGreaterThanOrEqual(4);
    expect(body.counts.gvpHotspots).toBeGreaterThanOrEqual(5);
    expect(body.counts.utilityNotices).toBeGreaterThanOrEqual(4);

    const csvRes = await getCityPulseApi(
      new Request('http://127.0.0.1:3000/api/citypulse?format=csv')
    );
    expect(csvRes.status).toBe(200);
    expect(csvRes.headers.get('content-type')).toContain('text/csv');
    const csvText = await csvRes.text();
    expect(csvText).toContain('assignedDepartment');
    expect(csvText).toContain('rep-cag-mcc-footpath');

    const [repRes, wasteRes, utilRes] = await Promise.all([
      getReportsApi(new Request('http://localhost/api/reports')),
      getWasteApi(),
      getUtilitiesApi(),
    ]);
    expect(repRes.status).toBe(200);
    expect(wasteRes.status).toBe(200);
    expect(utilRes.status).toBe(200);
  });
});
