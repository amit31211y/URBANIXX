import { describe, expect, it } from 'vitest';
import {
  calculatePriorityScore,
  PRIORITY_WEIGHTS,
} from './priorityScore';
import { computeRouteConfidence, FRESHNESS_THRESHOLDS } from './confidence';
import { findCorridorRoute, WALKING_PENALTIES } from './routing';
import {
  DemoBusSimulationProvider,
  NullLiveBusProvider,
} from './busProvider';
import type { BusRoute, BusStopPassport, CorridorNode, RoadSegment } from './types';

describe('calculatePriorityScore', () => {
  it('verifies weights sum to 1.0', () => {
    const sum = Object.values(PRIORITY_WEIGHTS).reduce((a, b) => a + b, 0);
    expect(sum).toBeCloseTo(1.0, 9);
  });

  it('computes exact weighted score and factor breakdown', () => {
    const result = calculatePriorityScore({
      severity: 0.75,
      pedestrianImpact: 1.0,
      safetyRisk: 0.75,
      repeatHistory: 0.5,
      locationImportance: 1.0,
    });
    // 100 * (0.30*0.75 + 0.20*1.0 + 0.20*0.75 + 0.15*0.5 + 0.15*1.0)
    // = 22.5 + 20 + 15 + 7.5 + 15 = 80.0
    expect(result.score).toBe(80);
    expect(result.effectiveScore).toBe(80);
    expect(result.level).toBe('critical');
    expect(result.breakdown).toHaveLength(5);
    expect(result.breakdown[0]?.contribution).toBe(22.5);
  });

  it('throws RangeError for inputs outside [0, 1]', () => {
    expect(() =>
      calculatePriorityScore({
        severity: 1.2,
        pedestrianImpact: 0.5,
        safetyRisk: 0.5,
        repeatHistory: 0.5,
        locationImportance: 0.5,
      })
    ).toThrow(RangeError);

    expect(() =>
      calculatePriorityScore({
        severity: -0.1,
        pedestrianImpact: 0.5,
        safetyRisk: 0.5,
        repeatHistory: 0.5,
        locationImportance: 0.5,
      })
    ).toThrow(RangeError);
  });

  it('preserves original score when admin override has a valid written reason', () => {
    const result = calculatePriorityScore(
      {
        severity: 0.5,
        pedestrianImpact: 0.5,
        safetyRisk: 0.5,
        repeatHistory: 0.5,
        locationImportance: 0.5,
      },
      { score: 82, reason: 'Adjacent to district hospital emergency entrance' }
    );
    expect(result.score).toBe(50);
    expect(result.overrideScore).toBe(82);
    expect(result.effectiveScore).toBe(82);
    expect(result.overrideReason).toContain('hospital');
  });

  it('rejects admin override without a written reason', () => {
    expect(() =>
      calculatePriorityScore(
        {
          severity: 0.5,
          pedestrianImpact: 0.5,
          safetyRisk: 0.5,
          repeatHistory: 0.5,
          locationImportance: 0.5,
        },
        { score: 82, reason: '  ' }
      )
    ).toThrow();
  });
});

const sampleNodes: CorridorNode[] = [
  { id: 'A', name: 'Stop A', knName: 'A', hiName: 'A', type: 'bus_stop', coordinate: [75.91, 14.46] },
  { id: 'B', name: 'Junction B', knName: 'B', hiName: 'B', type: 'junction', coordinate: [75.915, 14.46] },
  { id: 'C', name: 'Hospital C', knName: 'C', hiName: 'C', type: 'hospital', coordinate: [75.92, 14.46] },
  { id: 'D', name: 'Detour D', knName: 'D', hiName: 'D', type: 'junction', coordinate: [75.915, 14.464] },
];

const sampleSegments: RoadSegment[] = [
  {
    id: 'seg-ab',
    name: 'Direct Main Rd',
    fromNodeId: 'A',
    toNodeId: 'B',
    coordinates: [
      [75.91, 14.46],
      [75.915, 14.46],
    ],
    lengthMeters: 200,
    surveyed: true,
    hasFootpath: false,
    hasRamp: false,
    hasSafeCrossing: false,
    hasObstruction: true,
    hasShade: null,
    hasLighting: true,
    surfaceNote: 'Broken kerb',
    barrierNotes: ['No footpath', 'Unsafe crossing'],
    verifiedAt: '2026-11-20T00:00:00Z',
    verificationStatus: 'verified',
    confidence: 'high',
    sourceName: 'Demo Survey',
    isDemo: true,
  },
  {
    id: 'seg-bc',
    name: 'Hospital Link',
    fromNodeId: 'B',
    toNodeId: 'C',
    coordinates: [
      [75.915, 14.46],
      [75.92, 14.46],
    ],
    lengthMeters: 200,
    surveyed: false,
    hasFootpath: null,
    hasRamp: null,
    hasSafeCrossing: null,
    hasObstruction: null,
    hasShade: null,
    hasLighting: null,
    surfaceNote: 'Unsurveyed',
    barrierNotes: [],
    verifiedAt: null,
    verificationStatus: 'unverified',
    confidence: 'low',
    sourceName: 'Unsurveyed',
    isDemo: true,
  },
  {
    id: 'seg-ad',
    name: 'Park Sidewalk West',
    fromNodeId: 'A',
    toNodeId: 'D',
    coordinates: [
      [75.91, 14.46],
      [75.915, 14.464],
    ],
    lengthMeters: 260,
    surveyed: true,
    hasFootpath: true,
    hasRamp: true,
    hasSafeCrossing: true,
    hasObstruction: false,
    hasShade: true,
    hasLighting: true,
    surfaceNote: 'Paved footpath',
    barrierNotes: [],
    verifiedAt: '2026-11-22T00:00:00Z',
    verificationStatus: 'verified',
    confidence: 'high',
    sourceName: 'Demo Survey',
    isDemo: true,
  },
  {
    id: 'seg-dc',
    name: 'Park Sidewalk East',
    fromNodeId: 'D',
    toNodeId: 'C',
    coordinates: [
      [75.915, 14.464],
      [75.92, 14.46],
    ],
    lengthMeters: 260,
    surveyed: true,
    hasFootpath: true,
    hasRamp: true,
    hasSafeCrossing: true,
    hasObstruction: false,
    hasShade: true,
    hasLighting: true,
    surfaceNote: 'Paved footpath',
    barrierNotes: [],
    verifiedAt: '2026-11-22T00:00:00Z',
    verificationStatus: 'verified',
    confidence: 'high',
    sourceName: 'Demo Survey',
    isDemo: true,
  },
];

describe('findCorridorRoute & computeRouteConfidence', () => {
  it('picks the shorter path in shortest mode and flags unknown segment', () => {
    const res = findCorridorRoute(sampleNodes, sampleSegments, 'A', 'C', 'shortest', '2026-11-27T00:00:00Z');
    expect(res.available).toBe(true);
    expect(res.nodeIds).toEqual(['A', 'B', 'C']);
    expect(res.totalDistanceMeters).toBe(400);
    expect(res.unknownSegmentIds).toEqual(['seg-bc']);
    expect(res.confidence.formattedLabel).toBe('Verified 2026-11-20. 1 of 2 segments surveyed. 1 unknown.');
  });

  it('avoids barriers and unknown segments in easier_walking mode', () => {
    const res = findCorridorRoute(sampleNodes, sampleSegments, 'A', 'C', 'easier_walking', '2026-11-27T00:00:00Z');
    expect(res.available).toBe(true);
    expect(res.nodeIds).toEqual(['A', 'D', 'C']);
    expect(res.totalDistanceMeters).toBe(520);
    expect(res.unknownSegmentIds).toEqual([]);
    expect(WALKING_PENALTIES.UNKNOWN_SEGMENT_METERS).toBeGreaterThan(0);
  });

  it('marks shaded mode unavailable when shade data is incomplete', () => {
    const res = findCorridorRoute(sampleNodes, sampleSegments, 'A', 'C', 'shaded');
    expect(res.available).toBe(false);
    expect(res.reason).toContain('unavailable');
  });

  it('handles destinations outside the surveyed corridor plainly', () => {
    const res = findCorridorRoute(sampleNodes, sampleSegments, 'A', 'OUTSIDE', 'shortest');
    expect(res.available).toBe(false);
    expect(res.reason).toContain('outside');
  });

  it('flags data older than STALE_DAYS as STALE', () => {
    const oldSeg: RoadSegment = {
      ...sampleSegments[0]!,
      verifiedAt: '2026-01-01T00:00:00Z',
      isDemo: false,
    };
    const conf = computeRouteConfidence([oldSeg], '2026-11-27T00:00:00Z');
    expect(conf.ageDays).toBeGreaterThan(FRESHNESS_THRESHOLDS.STALE_DAYS);
    expect(conf.freshnessStatus).toBe('STALE');
  });
});

describe('BusPositionProvider', () => {
  it('NullLiveBusProvider returns UNAVAILABLE with empty vehicle list', () => {
    const live = new NullLiveBusProvider();
    expect(live.isAuthorisedLive).toBe(false);
    expect(live.statusLabel).toBe('UNAVAILABLE');
    expect(live.getVehicles()).toEqual([]);
  });

  it('DemoBusSimulationProvider animates clearly labelled DEMO_SIMULATED buses along route', () => {
    const route: BusRoute = {
      id: 'r1',
      routeNumber: 'DVG-101',
      name: 'Station to Hospital',
      origin: 'Station',
      destination: 'Hospital',
      color: '#06B6D4',
      fareInrRange: '₹15–₹25',
      stopIds: ['s1', 's2'],
      coordinates: [
        [75.91, 14.46],
        [75.92, 14.46],
      ],
      timetableConfirmed: false,
      approximateFrequencyNote: 'Not confirmed',
      sourceName: 'Demo',
      isDemo: true,
    };
    const stops: BusStopPassport[] = [
      {
        id: 's1',
        nodeId: 'A',
        name: 'Station',
        knName: 'Station',
        hiName: 'Station',
        corridor: 'PB Road',
        coordinate: [75.91, 14.46],
        routeIds: ['r1'],
        hasShelter: true,
        hasShade: true,
        hasSeating: true,
        hasLighting: true,
        hasFootpathToStop: true,
        hasRamp: false,
        hasSafeCrossing: true,
        surveyedAt: '2026-11-20',
        notes: 'Demo',
        statusLabel: 'DEMO_SIMULATED',
        isDemo: true,
      },
      {
        id: 's2',
        nodeId: 'C',
        name: 'Hospital',
        knName: 'Hospital',
        hiName: 'Hospital',
        corridor: 'PB Road',
        coordinate: [75.92, 14.46],
        routeIds: ['r1'],
        hasShelter: true,
        hasShade: false,
        hasSeating: true,
        hasLighting: true,
        hasFootpathToStop: true,
        hasRamp: true,
        hasSafeCrossing: true,
        surveyedAt: '2026-11-20',
        notes: 'Demo',
        statusLabel: 'DEMO_SIMULATED',
        isDemo: true,
      },
    ];

    const provider = new DemoBusSimulationProvider([route], stops, [
      {
        vehicleId: 'v1',
        busNumber: 'KA-17-F-101',
        routeId: 'r1',
        direction: 'outbound',
        initialOffsetRatio: 0.1,
        speedKmh: 24,
      },
    ]);

    const t0 = provider.getVehicles(0)[0]!;
    const t30 = provider.getVehicles(30)[0]!;
    expect(t0.isDemo).toBe(true);
    expect(t0.statusLabel).toBe('DEMO_SIMULATED');
    expect(t30.progressRatio).toBeGreaterThan(t0.progressRatio);
    expect(t30.coordinate[0]).toBeGreaterThan(t0.coordinate[0]);
  });
});
