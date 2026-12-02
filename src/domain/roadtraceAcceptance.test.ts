import { describe, expect, it } from 'vitest';
import {
  classifyDefectRelationship,
  computeContractorPerformanceIndex,
  computeRoadReliabilityIndex,
  DEMO_CONTRACTORS,
  DEMO_ROAD_SECTIONS,
  generateEarlyWarnings,
} from './roadtraceEngine';
import { canPerformOfficerReview } from '@/lib/adminAuth';

describe('ROADTRACE 14-Scenario Acceptance Tests', () => {
  it('1-2. Detects duplicate citizen reports using GPS + section + image hash + timestamp (never GPS alone)', () => {
    const rel = classifyDefectRelationship({
      newCoordinate: [75.91445, 14.45525],
      newRoadSectionId: 'RS-DVG-001',
      newDefectType: 'road_pothole',
      newImageHash: '91b4c2d873e1a506',
      newTimestampIso: '2026-11-30T10:00:00.000Z',
      existing: {
        coordinate: [75.9144, 14.4552],
        roadSectionId: 'RS-DVG-001',
        defectType: 'road_pothole',
        imageHash: '91b4c2d873e1a507',
        timestampIso: '2026-11-29T10:00:00.000Z',
        wasRepaired: false,
      },
    });
    expect(rel.relationship).toBe('duplicate_citizen_report');
    expect(rel.requiresHumanVerification).toBe(true);
  });

  it('3-4. Distinguishes a different defect on the same road section and a new defect nearby', () => {
    const diffType = classifyDefectRelationship({
      newCoordinate: [75.91442, 14.45522],
      newRoadSectionId: 'RS-DVG-001',
      newDefectType: 'drainage_flooding',
      newTimestampIso: '2026-11-30T10:00:00.000Z',
      existing: {
        coordinate: [75.9144, 14.4552],
        roadSectionId: 'RS-DVG-001',
        defectType: 'road_pothole',
        timestampIso: '2026-11-29T10:00:00.000Z',
        wasRepaired: false,
      },
    });
    expect(diffType.relationship).toBe('different_defect_same_road_section');

    const nearbyNew = classifyDefectRelationship({
      newCoordinate: [75.9151, 14.4552],
      newRoadSectionId: 'RS-DVG-001',
      newDefectType: 'road_pothole',
      newTimestampIso: '2026-11-30T10:00:00.000Z',
      existing: {
        coordinate: [75.9144, 14.4552],
        roadSectionId: 'RS-DVG-001',
        defectType: 'road_pothole',
        timestampIso: '2026-11-29T10:00:00.000Z',
        wasRepaired: false,
      },
    });
    expect(nearbyNew.relationship).toBe('new_defect_near_old_defect');
  });

  it('5-8. Detects possible recurrence after a previous verified repair and recommends site inspection', () => {
    const rec = classifyDefectRelationship({
      newCoordinate: [75.91443, 14.45522],
      newRoadSectionId: 'RS-DVG-001',
      newDefectType: 'road_pothole',
      newTimestampIso: '2026-11-25T10:00:00.000Z',
      existing: {
        coordinate: [75.9144, 14.4552],
        roadSectionId: 'RS-DVG-001',
        defectType: 'road_pothole',
        timestampIso: '2026-07-12T10:00:00.000Z',
        wasRepaired: true,
        repairedAtIso: '2026-08-19T11:30:00.000Z',
      },
    });
    expect(rec.relationship).toBe('same_defect_reopened_after_failed_repair');

    const warnings = generateEarlyWarnings(DEMO_ROAD_SECTIONS);
    expect(warnings.some((w) => w.roadSectionId === 'RS-DVG-001')).toBe(true);
    expect(warnings[0]?.recommendation).toContain('site inspection');
  });

  it('9-11. Computes RRI & CPI fairly and refuses to rank when verified evidence is insufficient', () => {
    const rankedSection = computeRoadReliabilityIndex(DEMO_ROAD_SECTIONS[1]!);
    expect(rankedSection.confidence).toBe('sufficient');
    expect(rankedSection.score).toBeGreaterThan(75);

    const insufficientSection = computeRoadReliabilityIndex(DEMO_ROAD_SECTIONS[3]!);
    expect(insufficientSection.confidence).toBe('insufficient_evidence');
    expect(insufficientSection.score).toBeNull();

    const rankedContractor = computeContractorPerformanceIndex(DEMO_CONTRACTORS[1]!);
    expect(rankedContractor.status).toBe('published');
    expect(rankedContractor.score).toBeGreaterThan(85);

    const insufficientContractor = computeContractorPerformanceIndex(DEMO_CONTRACTORS[2]!);
    expect(insufficientContractor.status).toBe('insufficient_verified_data');
    expect(insufficientContractor.score).toBeNull();
  });

  it('12-14. Enforces officer authorisation, preserves contractor dispute records, and labels DEMO data', () => {
    expect(canPerformOfficerReview(null)).toBe(false);
    expect(DEMO_CONTRACTORS[0]?.contractorResponses.length).toBeGreaterThan(0);
    expect(DEMO_ROAD_SECTIONS.every((s) => s.isDemo === true)).toBe(true);
    expect(DEMO_CONTRACTORS.every((c) => c.isDemo === true && c.businessName.includes('DEMO'))).toBe(true);
  });
});
