import { describe, expect, it } from 'vitest';
import { SEED_DEMO_REPORTS } from '@/data/davangereGeo';
import {
  SEED_DEMO_REPAIR_HISTORY,
  analyzeRepairMemory,
} from './repairMemoryEngine';

describe('Stage 8 Repair Memory Spatial-Temporal Recurrence Engine', () => {
  it('flags MCC A Block CAG Footpath as CRITICAL repeated patch failure with itemized explainable score factors', () => {
    const mccCoord: [number, number] = [75.9144, 14.4552];
    const analysis = analyzeRepairMemory({
      targetCoordinate: mccCoord,
      category: 'broken_footpath',
      reports: SEED_DEMO_REPORTS,
      repairHistory: SEED_DEMO_REPAIR_HISTORY,
      radiusMeters: 160,
      nowEpochMs: Date.parse('2026-11-29T12:00:00.000Z'),
    });

    expect(analysis.previousRepairsCount).toBe(2);
    expect(analysis.temporaryPatchCount).toBe(2);
    expect(analysis.recurrencePattern).toBe('repeated_patch_failure');
    expect(analysis.riskLevel).toBe('critical');
    expect(analysis.riskScore).toBeGreaterThanOrEqual(75);
    expect(analysis.meanDaysBetweenRepairs).toBeGreaterThan(80);
    expect(analysis.meanDaysBetweenRepairs).toBeLessThan(120);
    expect(analysis.scoreFactors.length).toBeGreaterThanOrEqual(4);
    expect(analysis.preventiveRecommendation).toContain('IRC-103');

    // Score MUST equal exact clamped sum of itemized rule factors (100% explainable!)
    const factorSum = analysis.scoreFactors.reduce((sum, f) => sum + f.points, 0);
    expect(analysis.riskScore).toBe(Math.min(100, factorSum));
  });

  it('classifies an isolated coordinate with zero historical repairs as low risk first report', () => {
    const isolatedCoord: [number, number] = [75.8888, 14.4759]; // DC Office
    const analysis = analyzeRepairMemory({
      targetCoordinate: isolatedCoord,
      category: 'streetlight_out',
      reports: SEED_DEMO_REPORTS,
      repairHistory: SEED_DEMO_REPAIR_HISTORY,
      radiusMeters: 160,
      nowEpochMs: Date.parse('2026-11-29T12:00:00.000Z'),
    });

    expect(analysis.previousRepairsCount).toBe(0);
    expect(analysis.recurrencePattern).toBe('isolated_first_report');
    expect(analysis.riskLevel).toBe('low');
    expect(analysis.riskScore).toBeLessThan(28);
  });

  it('updates recurrence history immediately when a new local repair is recorded at the site', () => {
    const mccCoord: [number, number] = [75.9144, 14.4552];
    const updatedHistory = [
      {
        id: 'rm-new-test',
        locationLabel: 'MCC A Block Water Tank Footpath',
        corridor: 'PB Road – MCC A Block',
        coordinate: mccCoord,
        category: 'broken_footpath' as const,
        department: 'DCC Roads & Footpaths Wing',
        repairType: 'full_irc_rebuild' as const,
        costBandInr: '₹2,10,000 (Local Demo)',
        repairedAtIso: '2026-11-29T10:00:00.000Z',
        engineerNote: 'Full compacted sub-base IRC-103 slab reconstruction completed.',
        linkedReportId: 'rep-cag-mcc-footpath',
        dataSourceTier: 'local_recorded' as const,
      },
      ...SEED_DEMO_REPAIR_HISTORY,
    ];

    const analysis = analyzeRepairMemory({
      targetCoordinate: mccCoord,
      category: 'broken_footpath',
      reports: SEED_DEMO_REPORTS,
      repairHistory: updatedHistory,
      radiusMeters: 160,
      nowEpochMs: Date.parse('2026-11-29T12:00:00.000Z'),
    });

    expect(analysis.previousRepairsCount).toBe(3);
    expect(analysis.daysSinceLastRepair).toBe(0);
    expect(analysis.matchedRepairs[0]?.id).toBe('rm-new-test');
  });
});
