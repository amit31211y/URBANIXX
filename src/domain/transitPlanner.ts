/**
 * Google Maps-Style Multimodal Public Transport Trip Planner for Davangere.
 *
 * Pure TypeScript — zero framework or database imports.
 * Given any Boarding coordinate/stop and Destination coordinate/stop, computes:
 * - Direct bus options AND 1-transfer hub options
 * - Exact walk legs to/from boarding and alighting stops
 * - Intermediate stop list, fare estimate (₹), next simulated bus arrival countdown,
 *   CO2 saved vs private car, money saved vs auto-rickshaw, and exact road-snapped polyline
 *   slices so the 3D map highlights the user's trip cleanly!
 */

import { haversineMeters } from './busProvider';
import type { BusRoute, BusStopPassport, CityAiMode, LngLat } from './types';

export interface TransitWalkLeg {
  type: 'walk';
  fromLabel: string;
  toLabel: string;
  distanceMeters: number;
  durationMinutes: number;
  coordinates: LngLat[];
  walkabilityNote: string;
}

export interface TransitBusLeg {
  type: 'bus';
  routeId: string;
  routeNumber: string;
  routeName: string;
  routeColor: string;
  boardStopId: string;
  boardStopName: string;
  alightStopId: string;
  alightStopName: string;
  directionLabel: string;
  intermediateStopNames: string[];
  stopCount: number;
  rideDistanceMeters: number;
  durationMinutes: number;
  nextBusInMinutes: number;
  fareInr: number;
  coordinates: LngLat[];
  timetableNote: string;
}

export type TransitLeg = TransitWalkLeg | TransitBusLeg;

export interface TransitItinerary {
  id: string;
  tag: 'Recommended · Direct' | 'Alternative · Direct' | '1 Transfer';
  totalDurationMinutes: number;
  totalWalkMeters: number;
  totalRideMeters: number;
  totalFareInr: number;
  autoFareEstimateInr: number;
  co2SavedKg: number;
  legs: TransitLeg[];
  isDemo: boolean;
}

const WALK_METERS_PER_MIN = 72;

function findNearestIndex(coords: LngLat[], target: LngLat): number {
  let bestIdx = 0;
  let bestDist = Infinity;
  for (let i = 0; i < coords.length; i += 1) {
    const d = haversineMeters(coords[i]!, target);
    if (d < bestDist) {
      bestDist = d;
      bestIdx = i;
    }
  }
  return bestIdx;
}

function sliceRoutePolyline(routeCoords: LngLat[], fromCoord: LngLat, toCoord: LngLat): {
  coords: LngLat[];
  distanceMeters: number;
} {
  const i1 = findNearestIndex(routeCoords, fromCoord);
  const i2 = findNearestIndex(routeCoords, toCoord);
  const sliced =
    i1 <= i2
      ? routeCoords.slice(i1, i2 + 1)
      : routeCoords.slice(i2, i1 + 1).reverse();

  let dist = 0;
  for (let i = 1; i < sliced.length; i += 1) {
    dist += haversineMeters(sliced[i - 1]!, sliced[i]!);
  }
  return {
    coords: sliced.length >= 2 ? sliced : [fromCoord, toCoord],
    distanceMeters: Math.max(250, Math.round(dist)),
  };
}

function estimateBusFareInr(distanceMeters: number): number {
  if (distanceMeters <= 2000) return 10;
  if (distanceMeters <= 4500) return 15;
  if (distanceMeters <= 7500) return 20;
  return 25;
}

function walkabilityHint(stop: BusStopPassport): string {
  if (stop.hasFootpathToStop === true && stop.hasSafeCrossing === true) {
    return 'Surveyed footpath & marked crossing to stop';
  }
  if (stop.hasFootpathToStop === false) {
    return 'Caution: Surveyed stop lacks continuous footpath or zebra crossing';
  }
  return 'Partial survey — verify pedestrian crossing on approach';
}

export function planTransitJourneys(params: {
  originLabel: string;
  originCoord: LngLat;
  destLabel: string;
  destCoord: LngLat;
  routes: BusRoute[];
  stops: BusStopPassport[];
  aiMode: CityAiMode;
}): TransitItinerary[] {
  const { originLabel, originCoord, destLabel, destCoord, routes, stops, aiMode } = params;
  const stopMap = new Map(stops.map((s) => [s.id, s]));

  // Bus speeds and wait times react authentically to Normal City vs Smart City AI mode
  const avgBusKmh = aiMode === 'smart_ai' ? 31 : 17;
  const baseWaitMin = aiMode === 'smart_ai' ? 3 : 11;

  // Candidate boarding and alighting stops sorted by proximity to origin/destination
  const rankedBoardStops = [...stops]
    .map((s) => ({ stop: s, dist: Math.round(haversineMeters(originCoord, s.coordinate)) }))
    .sort((a, b) => a.dist - b.dist)
    .slice(0, 5);

  const rankedAlightStops = [...stops]
    .map((s) => ({ stop: s, dist: Math.round(haversineMeters(destCoord, s.coordinate)) }))
    .sort((a, b) => a.dist - b.dist)
    .slice(0, 5);

  const itineraries: TransitItinerary[] = [];
  const usedRouteCombos = new Set<string>();

  // 1. Direct single-bus journeys
  for (const route of routes) {
    const boardMatch = rankedBoardStops.find((b) => route.stopIds.includes(b.stop.id));
    const alightMatch = rankedAlightStops.find((a) => route.stopIds.includes(a.stop.id));
    if (!boardMatch || !alightMatch || boardMatch.stop.id === alightMatch.stop.id) continue;

    const comboKey = `${route.id}:${boardMatch.stop.id}:${alightMatch.stop.id}`;
    if (usedRouteCombos.has(comboKey)) continue;
    usedRouteCombos.add(comboKey);

    const bIdx = route.stopIds.indexOf(boardMatch.stop.id);
    const aIdx = route.stopIds.indexOf(alightMatch.stop.id);
    const orderedIds =
      bIdx < aIdx
        ? route.stopIds.slice(bIdx, aIdx + 1)
        : route.stopIds.slice(aIdx, bIdx + 1).reverse();

    const directionLabel = bIdx < aIdx ? `Towards ${route.destination}` : `Towards ${route.origin}`;
    const intermediateNames = orderedIds
      .slice(1, -1)
      .map((id) => stopMap.get(id)?.name ?? id);

    const poly = sliceRoutePolyline(
      route.coordinates,
      boardMatch.stop.coordinate,
      alightMatch.stop.coordinate
    );

    const walk1Min = boardMatch.dist < 40 ? 0 : Math.max(1, Math.round(boardMatch.dist / WALK_METERS_PER_MIN));
    const walk2Min = alightMatch.dist < 40 ? 0 : Math.max(1, Math.round(alightMatch.dist / WALK_METERS_PER_MIN));
    const rideMin = Math.max(3, Math.round((poly.distanceMeters / 1000 / avgBusKmh) * 60 + (orderedIds.length - 1) * 0.6));
    const nextBusIn = baseWaitMin + (itineraries.length % 3) * 2;
    const fare = estimateBusFareInr(poly.distanceMeters);

    const legs: TransitLeg[] = [];
    if (boardMatch.dist >= 40) {
      legs.push({
        type: 'walk',
        fromLabel: originLabel,
        toLabel: boardMatch.stop.name,
        distanceMeters: boardMatch.dist,
        durationMinutes: walk1Min,
        coordinates: [originCoord, boardMatch.stop.coordinate],
        walkabilityNote: walkabilityHint(boardMatch.stop),
      });
    }

    legs.push({
      type: 'bus',
      routeId: route.id,
      routeNumber: route.routeNumber,
      routeName: route.name,
      routeColor: route.color,
      boardStopId: boardMatch.stop.id,
      boardStopName: boardMatch.stop.name,
      alightStopId: alightMatch.stop.id,
      alightStopName: alightMatch.stop.name,
      directionLabel,
      intermediateStopNames: intermediateNames,
      stopCount: Math.max(1, orderedIds.length - 1),
      rideDistanceMeters: poly.distanceMeters,
      durationMinutes: rideMin,
      nextBusInMinutes: nextBusIn,
      fareInr: fare,
      coordinates: poly.coords,
      timetableNote: route.approximateFrequencyNote,
    });

    if (alightMatch.dist >= 40) {
      legs.push({
        type: 'walk',
        fromLabel: alightMatch.stop.name,
        toLabel: destLabel,
        distanceMeters: alightMatch.dist,
        durationMinutes: walk2Min,
        coordinates: [alightMatch.stop.coordinate, destCoord],
        walkabilityNote: walkabilityHint(alightMatch.stop),
      });
    }

    const totalWalkMeters =
      (boardMatch.dist >= 40 ? boardMatch.dist : 0) +
      (alightMatch.dist >= 40 ? alightMatch.dist : 0);
    const totalDurationMinutes = walk1Min + nextBusIn + rideMin + walk2Min;
    // Honest physics estimate: ~0.13 kg CO2 saved per km vs solo petrol car
    const co2SavedKg = Number(((poly.distanceMeters / 1000) * 0.13).toFixed(2));
    const autoFareEstimateInr = Math.max(40, Math.round(30 + (poly.distanceMeters / 1000) * 16));

    itineraries.push({
      id: `itin-${route.id}`,
      tag: itineraries.length === 0 ? 'Recommended · Direct' : 'Alternative · Direct',
      totalDurationMinutes,
      totalWalkMeters,
      totalRideMeters: poly.distanceMeters,
      totalFareInr: fare,
      autoFareEstimateInr,
      co2SavedKg,
      legs,
      isDemo: true,
    });
  }

  // 2. If fewer than 2 direct options, compute a 1-transfer option via shared Davangere hub stop
  if (itineraries.length < 2) {
    const startStop = rankedBoardStops[0]?.stop;
    const endStop = rankedAlightStops[0]?.stop;
    if (startStop && endStop && startStop.id !== endStop.id) {
      outer: for (const r1 of routes) {
        if (!r1.stopIds.includes(startStop.id)) continue;
        for (const r2 of routes) {
          if (r1.id === r2.id || !r2.stopIds.includes(endStop.id)) continue;
          const hubId = r1.stopIds.find(
            (sid) => sid !== startStop.id && sid !== endStop.id && r2.stopIds.includes(sid)
          );
          if (!hubId) continue;
          const hubStop = stopMap.get(hubId);
          if (!hubStop) continue;

          const p1 = sliceRoutePolyline(r1.coordinates, startStop.coordinate, hubStop.coordinate);
          const p2 = sliceRoutePolyline(r2.coordinates, hubStop.coordinate, endStop.coordinate);
          const ride1Min = Math.max(3, Math.round((p1.distanceMeters / 1000 / avgBusKmh) * 60));
          const ride2Min = Math.max(3, Math.round((p2.distanceMeters / 1000 / avgBusKmh) * 60));
          const transferWait = aiMode === 'smart_ai' ? 3 : 8;
          const fare1 = estimateBusFareInr(p1.distanceMeters);
          const fare2 = estimateBusFareInr(p2.distanceMeters);
          const totalRide = p1.distanceMeters + p2.distanceMeters;

          itineraries.push({
            id: `itin-xfer-${r1.id}-${r2.id}`,
            tag: '1 Transfer',
            totalDurationMinutes: baseWaitMin + ride1Min + transferWait + ride2Min,
            totalWalkMeters: 0,
            totalRideMeters: totalRide,
            totalFareInr: fare1 + fare2,
            autoFareEstimateInr: Math.max(50, Math.round(30 + (totalRide / 1000) * 16)),
            co2SavedKg: Number(((totalRide / 1000) * 0.13).toFixed(2)),
            legs: [
              {
                type: 'bus',
                routeId: r1.id,
                routeNumber: r1.routeNumber,
                routeName: r1.name,
                routeColor: r1.color,
                boardStopId: startStop.id,
                boardStopName: startStop.name,
                alightStopId: hubStop.id,
                alightStopName: hubStop.name,
                directionLabel: `Transfer at ${hubStop.name}`,
                intermediateStopNames: [],
                stopCount: 2,
                rideDistanceMeters: p1.distanceMeters,
                durationMinutes: ride1Min,
                nextBusInMinutes: baseWaitMin,
                fareInr: fare1,
                coordinates: p1.coords,
                timetableNote: r1.approximateFrequencyNote,
              },
              {
                type: 'bus',
                routeId: r2.id,
                routeNumber: r2.routeNumber,
                routeName: r2.name,
                routeColor: r2.color,
                boardStopId: hubStop.id,
                boardStopName: hubStop.name,
                alightStopId: endStop.id,
                alightStopName: endStop.name,
                directionLabel: `Towards ${endStop.name}`,
                intermediateStopNames: [],
                stopCount: 2,
                rideDistanceMeters: p2.distanceMeters,
                durationMinutes: ride2Min,
                nextBusInMinutes: transferWait,
                fareInr: fare2,
                coordinates: p2.coords,
                timetableNote: r2.approximateFrequencyNote,
              },
            ],
            isDemo: true,
          });
          break outer;
        }
      }
    }
  }

  return itineraries
    .sort((a, b) => a.totalDurationMinutes - b.totalDurationMinutes)
    .slice(0, 3);
}
