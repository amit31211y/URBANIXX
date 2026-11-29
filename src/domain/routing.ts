/**
 * Deterministic Walkability-Aware Corridor Router (Dijkstra).
 *
 * Pure TypeScript — no framework or database imports.
 * Models surveyed Davangere streets as a weighted undirected graph.
 *
 * Modes:
 * - shortest: weight = lengthMeters
 * - easier_walking: lengthMeters + documented penalties for surveyed barriers
 *   and an explicit penalty for unknown (unsurveyed) segments.
 * - shaded: only available if verified shade data exists for all corridor segments;
 *   otherwise returns available=false with an honest reason.
 */

import { computeRouteConfidence, type RouteConfidenceSummary } from './confidence';
import type { CorridorNode, LngLat, RoadSegment } from './types';

export type RoutingMode = 'shortest' | 'easier_walking' | 'shaded';

/** Documented walkability penalties in equivalent meters. */
export const WALKING_PENALTIES = {
  MISSING_FOOTPATH_METERS: 180,
  NO_RAMP_METERS: 90,
  UNSAFE_CROSSING_METERS: 140,
  OBSTRUCTION_METERS: 120,
  UNKNOWN_SEGMENT_METERS: 150,
  UNSHADED_PENALTY_METERS: 130,
} as const;

export interface RouteResult {
  available: boolean;
  reason: string | null;
  mode: RoutingMode;
  fromNodeId: string;
  toNodeId: string;
  nodeIds: string[];
  segments: RoadSegment[];
  coordinates: LngLat[];
  totalDistanceMeters: number;
  weightedCostMeters: number;
  estimatedWalkMinutes: number;
  barriersEncountered: string[];
  unknownSegmentIds: string[];
  confidence: RouteConfidenceSummary;
}

const AVERAGE_WALK_METERS_PER_MIN = 72; // ~4.3 km/h comfortable urban walking pace

export function computeSegmentWeight(segment: RoadSegment, mode: RoutingMode): number {
  if (mode === 'shortest') {
    return segment.lengthMeters;
  }

  let penalty = 0;

  if (!segment.surveyed || segment.verificationStatus !== 'verified') {
    penalty += WALKING_PENALTIES.UNKNOWN_SEGMENT_METERS;
  } else {
    if (segment.hasFootpath === false) penalty += WALKING_PENALTIES.MISSING_FOOTPATH_METERS;
    if (segment.hasRamp === false) penalty += WALKING_PENALTIES.NO_RAMP_METERS;
    if (segment.hasSafeCrossing === false) penalty += WALKING_PENALTIES.UNSAFE_CROSSING_METERS;
    if (segment.hasObstruction === true) penalty += WALKING_PENALTIES.OBSTRUCTION_METERS;
    if (mode === 'shaded' && segment.hasShade === false) {
      penalty += WALKING_PENALTIES.UNSHADED_PENALTY_METERS;
    }
  }

  return segment.lengthMeters + penalty;
}

function emptyResult(
  mode: RoutingMode,
  fromNodeId: string,
  toNodeId: string,
  reason: string,
  nowIso?: string
): RouteResult {
  return {
    available: false,
    reason,
    mode,
    fromNodeId,
    toNodeId,
    nodeIds: [],
    segments: [],
    coordinates: [],
    totalDistanceMeters: 0,
    weightedCostMeters: 0,
    estimatedWalkMinutes: 0,
    barriersEncountered: [],
    unknownSegmentIds: [],
    confidence: computeRouteConfidence([], nowIso),
  };
}

export function findCorridorRoute(
  nodes: CorridorNode[],
  segments: RoadSegment[],
  fromNodeId: string,
  toNodeId: string,
  mode: RoutingMode,
  nowIso?: string
): RouteResult {
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));

  if (!nodeMap.has(fromNodeId) || !nodeMap.has(toNodeId)) {
    return emptyResult(
      mode,
      fromNodeId,
      toNodeId,
      'Origin or destination is outside the surveyed Davangere pilot corridor.',
      nowIso
    );
  }

  if (mode === 'shaded') {
    const hasCompleteShadeData =
      segments.length > 0 && segments.every((seg) => seg.surveyed && seg.hasShade !== null);
    if (!hasCompleteShadeData) {
      return emptyResult(
        mode,
        fromNodeId,
        toNodeId,
        'Shaded route mode is unavailable because verified tree-canopy shade data has not been surveyed for all corridor segments.',
        nowIso
      );
    }
  }

  if (fromNodeId === toNodeId) {
    const node = nodeMap.get(fromNodeId)!;
    return {
      available: true,
      reason: null,
      mode,
      fromNodeId,
      toNodeId,
      nodeIds: [fromNodeId],
      segments: [],
      coordinates: [node.coordinate],
      totalDistanceMeters: 0,
      weightedCostMeters: 0,
      estimatedWalkMinutes: 0,
      barriersEncountered: [],
      unknownSegmentIds: [],
      confidence: computeRouteConfidence([], nowIso),
    };
  }

  // Build undirected adjacency list
  interface Edge {
    to: string;
    segment: RoadSegment;
    reversed: boolean;
    weight: number;
  }

  const adj = new Map<string, Edge[]>();
  for (const node of nodes) {
    adj.set(node.id, []);
  }
  for (const seg of segments) {
    const weight = computeSegmentWeight(seg, mode);
    adj.get(seg.fromNodeId)?.push({ to: seg.toNodeId, segment: seg, reversed: false, weight });
    adj.get(seg.toNodeId)?.push({ to: seg.fromNodeId, segment: seg, reversed: true, weight });
  }

  // Standard Dijkstra
  const dist = new Map<string, number>();
  const prev = new Map<string, { from: string; edge: Edge }>();
  const visited = new Set<string>();

  for (const node of nodes) {
    dist.set(node.id, Infinity);
  }
  dist.set(fromNodeId, 0);

  while (visited.size < nodes.length) {
    let current: string | null = null;
    let bestDist = Infinity;

    for (const [id, d] of dist.entries()) {
      if (!visited.has(id) && d < bestDist) {
        bestDist = d;
        current = id;
      }
    }

    if (current === null || bestDist === Infinity) break;
    if (current === toNodeId) break;

    visited.add(current);

    for (const edge of adj.get(current) ?? []) {
      if (visited.has(edge.to)) continue;
      const candidate = bestDist + edge.weight;
      if (candidate < (dist.get(edge.to) ?? Infinity)) {
        dist.set(edge.to, candidate);
        prev.set(edge.to, { from: current, edge });
      }
    }
  }

  if (!prev.has(toNodeId)) {
    return emptyResult(
      mode,
      fromNodeId,
      toNodeId,
      'No connected walking path was found between these two corridor points.',
      nowIso
    );
  }

  const nodeIds: string[] = [];
  const chosenEdges: Edge[] = [];
  let cursor: string | undefined = toNodeId;

  while (cursor !== undefined) {
    nodeIds.push(cursor);
    const step = prev.get(cursor);
    if (!step) break;
    chosenEdges.push(step.edge);
    cursor = step.from;
  }

  nodeIds.reverse();
  chosenEdges.reverse();

  const routeSegments = chosenEdges.map((e) => e.segment);
  const coordinates: LngLat[] = [];
  for (const edge of chosenEdges) {
    const pts = edge.reversed ? [...edge.segment.coordinates].reverse() : edge.segment.coordinates;
    for (const pt of pts) {
      const last = coordinates[coordinates.length - 1];
      if (!last || last[0] !== pt[0] || last[1] !== pt[1]) {
        coordinates.push(pt);
      }
    }
  }

  const totalDistanceMeters = routeSegments.reduce((sum, s) => sum + s.lengthMeters, 0);
  const weightedCostMeters = dist.get(toNodeId) ?? totalDistanceMeters;
  const estimatedWalkMinutes = Math.max(1, Math.round(totalDistanceMeters / AVERAGE_WALK_METERS_PER_MIN));

  const barriersEncountered: string[] = [];
  for (const seg of routeSegments) {
    if (!seg.surveyed) {
      barriersEncountered.push(`${seg.name}: Unsurveyed segment (conditions unknown)`);
    } else {
      for (const note of seg.barrierNotes) {
        barriersEncountered.push(`${seg.name}: ${note}`);
      }
    }
  }

  const confidence = computeRouteConfidence(routeSegments, nowIso);

  return {
    available: true,
    reason: null,
    mode,
    fromNodeId,
    toNodeId,
    nodeIds,
    segments: routeSegments,
    coordinates,
    totalDistanceMeters,
    weightedCostMeters,
    estimatedWalkMinutes,
    barriersEncountered,
    unknownSegmentIds: confidence.unknownSegmentIds,
    confidence,
  };
}
