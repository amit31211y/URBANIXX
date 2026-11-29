/**
 * Explainable Numerical Arrival Prediction Engine for WASTE RADAR.
 *
 * Pure TypeScript — deterministic statistical/historical baseline model.
 * NEVER uses an LLM to fabricate numerical ETAs and NEVER claims unmeasured ML accuracy.
 */

import { cumulativeDistances, haversineMeters } from './busProvider';
import type { CityAiMode, LngLat } from './types';
import type {
  WasteEtaFactor,
  WasteEtaPrediction,
  WasteHistoricalValidationRecord,
  WasteVehicleState,
  WasteWardStreet,
} from './wasteTypes';

export const STALE_GPS_THRESHOLD_SECONDS = 120;

export function isGpsTimestampStale(
  lastGpsIso: string,
  nowEpochMs: number,
  thresholdSeconds = STALE_GPS_THRESHOLD_SECONDS
): { isStale: boolean; ageSeconds: number } {
  const parsed = Date.parse(lastGpsIso);
  if (!Number.isFinite(parsed)) {
    return { isStale: true, ageSeconds: 9999 };
  }
  const ageSeconds = Math.max(0, Math.round((nowEpochMs - parsed) / 1000));
  return { isStale: ageSeconds > thresholdSeconds, ageSeconds };
}

function formatClock12h(epochMs: number): string {
  const d = new Date(epochMs);
  const hrs24 = d.getHours();
  const mins = d.getMinutes();
  const ampm = hrs24 >= 12 ? 'PM' : 'AM';
  const hrs12 = hrs24 % 12 || 12;
  return `${String(hrs12).padStart(2, '0')}:${String(mins).padStart(2, '0')} ${ampm}`;
}

export interface PredictWasteEtaInput {
  vehicle: WasteVehicleState | null;
  street: WasteWardStreet;
  nowEpochMs: number;
  aiMode: CityAiMode;
  hasMonsoonOrRushIncident: boolean;
  forceScheduleOnly?: boolean;
}

/**
 * Computes an explainable arrival window with explicit delay reasons and
 * confidence bounds using route progress, distance, day-of-week load,
 * observed stopping duration, traffic state, and GPS freshness.
 */
export function predictWasteArrival(input: PredictWasteEtaInput): WasteEtaPrediction {
  const { vehicle, street, nowEpochMs, aiMode, hasMonsoonOrRushIncident, forceScheduleOnly } = input;
  const nowIso = new Date(nowEpochMs).toISOString();

  // Schedule-only fallback if live feed unavailable, vehicle missing, or GPS is stale!
  if (forceScheduleOnly || !vehicle || vehicle.isStaleGps) {
    const reasons: string[] = [];
    if (!vehicle) {
      reasons.push('Live municipal GPS feed unavailable — showing published ward schedule.');
    } else if (vehicle.isStaleGps) {
      reasons.push(
        `GPS signal is STALE (${vehicle.gpsAgeSeconds}s old > ${STALE_GPS_THRESHOLD_SECONDS}s limit) — reverted to schedule-only fallback.`
      );
    } else {
      reasons.push('Schedule-only fallback mode selected by resident.');
    }

    return {
      available: true,
      mode: 'schedule_fallback',
      modelStageLabel: 'Schedule-Only Fallback (Ward Timetable)',
      predictedWindowStart: street.scheduledWindowStart,
      predictedWindowEnd: street.scheduledWindowEnd,
      etaMinLow: 15,
      etaMinHigh: 35,
      distanceMeters: vehicle ? Math.round(haversineMeters(vehicle.coordinate, street.coordinate)) : 0,
      confidence: 'low',
      lastUpdatedIso: nowIso,
      delayReasons: reasons,
      factors: [
        {
          label: 'Ward Schedule Baseline',
          impactMinutes: 0,
          detail: `Published door-to-door window ${street.scheduledWindowStart} – ${street.scheduledWindowEnd}`,
        },
      ],
      approachingLocality: false,
      alreadyPassed: false,
    };
  }

  const directDistMeters = Math.round(haversineMeters(vehicle.coordinate, street.coordinate));
  const progressDiff = street.routeProgressMark - vehicle.progressRatio;
  const alreadyPassed = progressDiff < -0.045;
  const approachingLocality = !alreadyPassed && (directDistMeters <= 650 || (progressDiff >= 0 && progressDiff <= 0.16));

  if (alreadyPassed) {
    return {
      available: true,
      mode: 'gps_baseline',
      modelStageLabel: 'Baseline Statistical Model (Historical + Route Physics)',
      predictedWindowStart: 'Passed',
      predictedWindowEnd: 'Passed',
      etaMinLow: 0,
      etaMinHigh: 0,
      distanceMeters: directDistMeters,
      confidence: 'medium',
      lastUpdatedIso: vehicle.lastGpsIso,
      delayReasons: ['Vehicle has already moved past this street segment on today’s sweep.'],
      factors: [
        {
          label: 'Route Position',
          impactMinutes: 0,
          detail: `Vehicle at ${Math.round(vehicle.progressRatio * 100)}% vs street mark ${Math.round(
            street.routeProgressMark * 100
          )}%`,
        },
      ],
      approachingLocality: false,
      alreadyPassed: true,
    };
  }

  // 1. Route-based travel time estimate (effective route distance >= direct Euclidean)
  const routeDistanceMeters = Math.max(directDistMeters * 1.25, Math.max(0, progressDiff) * 3800);
  const baseSpeedKmh = Math.max(8, vehicle.speedKmh || 14);
  const travelMinutes = (routeDistanceMeters / 1000 / baseSpeedKmh) * 60;

  // 2. Historical locality household stopping/collection dwell time
  const dwellMin = Math.max(0, progressDiff) * street.historicalAvgDwellMin * 1.4;

  // 3. Day-of-week & time-of-day load factors (Mon & Thu heavier waste volume in residential wards)
  const dt = new Date(nowEpochMs);
  const dow = dt.getDay(); // 0=Sun, 1=Mon, 4=Thu
  const hour = dt.getHours();
  const dowPenalty = dow === 1 || dow === 4 ? 3 : dow === 0 ? 1.5 : 0;
  const peakPenalty = hour >= 8 && hour <= 10 ? 2.5 : 0;

  // 4. Observed extra stop duration, traffic conditions, route deviation & vehicle breakdown
  const extraStopPenalty = Math.max(0, vehicle.observedStopDurationMin - 2) * 0.85;
  const trafficPenalty =
    aiMode === 'smart_ai'
      ? hasMonsoonOrRushIncident
        ? 1.5
        : 0
      : hasMonsoonOrRushIncident
      ? 6.5
      : 2.0;
  const deviationPenalty = vehicle.routeDeviationMeters > 80 ? Math.min(8, vehicle.routeDeviationMeters / 45) : 0;
  const breakdownPenalty =
    vehicle.operationalStatus === 'breakdown'
      ? 22
      : vehicle.operationalStatus === 'replacement_dispatched'
      ? 11
      : 0;

  const totalMinutes = Math.max(
    1,
    travelMinutes +
      dwellMin +
      dowPenalty +
      peakPenalty +
      extraStopPenalty +
      trafficPenalty +
      deviationPenalty +
      breakdownPenalty
  );

  // Uncertainty half-width grows with distance, route deviation, low historical reliability & incidents
  let spreadMin = Math.max(2, Math.round(totalMinutes * 0.16));
  if (vehicle.routeDeviationMeters > 80) spreadMin += 3;
  if (vehicle.operationalStatus === 'breakdown') spreadMin += 6;
  if (vehicle.historicalReliabilityPct < 80) spreadMin += 2;

  const etaMinLow = Math.max(1, Math.round(totalMinutes - spreadMin * 0.5));
  const etaMinHigh = Math.max(etaMinLow + 2, Math.round(totalMinutes + spreadMin));

  const factors: WasteEtaFactor[] = [
    {
      label: 'Route Travel Distance',
      impactMinutes: Math.round(travelMinutes),
      detail: `~${(routeDistanceMeters / 1000).toFixed(2)} km remaining at ${baseSpeedKmh} km/h avg`,
    },
    {
      label: 'Door-to-Door Street Dwell',
      impactMinutes: Math.round(dwellMin),
      detail: `Historical locality collection stops (${street.historicalAvgDwellMin}m baseline)`,
    },
  ];

  const delayReasons: string[] = [];

  if (dowPenalty > 0) {
    factors.push({
      label: 'Day-of-Week Waste Volume',
      impactMinutes: Math.round(dowPenalty),
      detail: dow === 1 ? 'Monday post-weekend higher household load' : 'Mid-week dry/wet segregation load',
    });
    delayReasons.push(`Higher day-of-week collection load (+${Math.round(dowPenalty)} min)`);
  }
  if (trafficPenalty >= 2) {
    factors.push({
      label: 'Corridor Traffic Drag',
      impactMinutes: Math.round(trafficPenalty),
      detail: hasMonsoonOrRushIncident
        ? 'Active Davangere monsoon/peak rush slowdown'
        : 'Normal morning school & office traffic',
    });
    delayReasons.push(
      hasMonsoonOrRushIncident
        ? `Monsoon / Peak Rush corridor congestion (+${Math.round(trafficPenalty)} min)`
        : `Normal morning arterial traffic (+${Math.round(trafficPenalty)} min)`
    );
  }
  if (extraStopPenalty >= 1) {
    factors.push({
      label: 'Extended Street Halt',
      impactMinutes: Math.round(extraStopPenalty),
      detail: `Observed ${vehicle.observedStopDurationMin.toFixed(0)} min collection stop ahead`,
    });
    delayReasons.push(`Extended collection halt ahead (+${Math.round(extraStopPenalty)} min)`);
  }
  if (deviationPenalty >= 1) {
    factors.push({
      label: 'Route Deviation',
      impactMinutes: Math.round(deviationPenalty),
      detail: `${Math.round(vehicle.routeDeviationMeters)}m detour from standard ward sweep`,
    });
    delayReasons.push(`Detour / route deviation of ${Math.round(vehicle.routeDeviationMeters)}m (+${Math.round(deviationPenalty)} min)`);
  }
  if (breakdownPenalty > 0) {
    factors.push({
      label: vehicle.operationalStatus === 'breakdown' ? 'Vehicle Breakdown Alert' : 'Replacement Tipper Dispatched',
      impactMinutes: breakdownPenalty,
      detail:
        vehicle.operationalStatus === 'breakdown'
          ? 'Assigned auto-tipper stalled — awaiting depot replacement'
          : 'Backup municipal auto-tipper en route to resume sweep',
    });
    delayReasons.push(
      vehicle.operationalStatus === 'breakdown'
        ? `Vehicle breakdown reported (+${breakdownPenalty} min delay)`
        : `Replacement vehicle dispatched (+${breakdownPenalty} min delay)`
    );
  }

  const confidence: 'high' | 'medium' | 'low' =
    vehicle.operationalStatus === 'breakdown' || vehicle.routeDeviationMeters > 120
      ? 'low'
      : spreadMin <= 4 && vehicle.historicalReliabilityPct >= 86
      ? 'high'
      : 'medium';

  return {
    available: true,
    mode: 'gps_baseline',
    modelStageLabel: 'Baseline Statistical ETA (Measured Validation Pending Live Feed)',
    predictedWindowStart: formatClock12h(nowEpochMs + etaMinLow * 60_000),
    predictedWindowEnd: formatClock12h(nowEpochMs + etaMinHigh * 60_000),
    etaMinLow,
    etaMinHigh,
    distanceMeters: directDistMeters,
    confidence,
    lastUpdatedIso: vehicle.lastGpsIso,
    delayReasons,
    factors,
    approachingLocality,
    alreadyPassed: false,
  };
}

/**
 * Evaluates historical baseline prediction error honestly (MAE in minutes & on-time %).
 */
export function evaluateBaselinePredictionAccuracy(
  records: WasteHistoricalValidationRecord[]
): {
  sampleCount: number;
  maeMinutes: number;
  withinFiveMinPct: number;
  onTimeReliabilityPct: number;
} {
  if (records.length === 0) {
    return { sampleCount: 0, maeMinutes: 0, withinFiveMinPct: 0, onTimeReliabilityPct: 0 };
  }
  let absErrSum = 0;
  let within5 = 0;
  let onTime = 0;
  for (const rec of records) {
    const err = Math.abs(rec.predictedMin - rec.actualMin);
    absErrSum += err;
    if (err <= 5) within5 += 1;
    if (rec.completedOnTime) onTime += 1;
  }
  return {
    sampleCount: records.length,
    maeMinutes: Number((absErrSum / records.length).toFixed(1)),
    withinFiveMinPct: Math.round((within5 / records.length) * 100),
    onTimeReliabilityPct: Math.round((onTime / records.length) * 100),
  };
}

export type WasteReadinessStage =
  | 'bring_out_now'
  | 'get_ready'
  | 'relax'
  | 'passed'
  | 'schedule_fallback';

export interface WasteLocationAiPrediction {
  targetCoord: LngLat;
  targetLabel: string;
  matchedVehicle: WasteVehicleState | null;
  pickupPointOnRoute: LngLat;
  doorstepWalkMeters: number;
  directDistanceMeters: number;
  remainingRouteMeters: number;
  estimatedStopsAhead: number;
  etaMinLow: number;
  etaMinHigh: number;
  predictedWindowStart: string;
  predictedWindowEnd: string;
  bringBinsOutByClock: string;
  readinessStage: WasteReadinessStage;
  coachHeadline: string;
  coachDetail: string;
  confidence: 'high' | 'medium' | 'low';
  confidenceScorePct: number;
  mode: 'ai_route_physics' | 'schedule_fallback';
  attributions: Array<{ label: string; minutes: number; pct: number }>;
  delayReasons: string[];
  alreadyPassed: boolean;
}

function projectCoordOntoPolyline(
  coord: LngLat,
  polyline: LngLat[]
): {
  closestPoint: LngLat;
  walkMeters: number;
  progressRatio: number;
  totalRouteMeters: number;
} {
  if (polyline.length === 0) {
    return {
      closestPoint: [...coord],
      walkMeters: 0,
      progressRatio: 0.5,
      totalRouteMeters: 1000,
    };
  }
  if (polyline.length === 1) {
    return {
      closestPoint: [...polyline[0]!],
      walkMeters: Math.round(haversineMeters(coord, polyline[0]!)),
      progressRatio: 0.5,
      totalRouteMeters: 1000,
    };
  }
  const cum = cumulativeDistances(polyline);
  const totalRouteMeters = Math.max(1, cum[cum.length - 1] ?? 1);
  let bestDist = Infinity;
  let bestPoint: LngLat = [...polyline[0]!];
  let bestAlongMeters = 0;

  for (let i = 0; i < polyline.length - 1; i++) {
    const a = polyline[i]!;
    const b = polyline[i + 1]!;
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const lenSq = dx * dx + dy * dy;
    const t =
      lenSq > 1e-12
        ? Math.max(0, Math.min(1, ((coord[0] - a[0]) * dx + (coord[1] - a[1]) * dy) / lenSq))
        : 0;
    const proj: LngLat = [a[0] + dx * t, a[1] + dy * t];
    const d = haversineMeters(coord, proj);
    if (d < bestDist) {
      bestDist = d;
      bestPoint = proj;
      const segLen = (cum[i + 1] ?? 0) - (cum[i] ?? 0);
      bestAlongMeters = (cum[i] ?? 0) + segLen * t;
    }
  }

  return {
    closestPoint: bestPoint,
    walkMeters: Math.round(bestDist),
    progressRatio: Math.max(0, Math.min(1, bestAlongMeters / totalRouteMeters)),
    totalRouteMeters,
  };
}

export interface PredictLocationWasteAiInput {
  targetCoord: LngLat;
  targetLabel: string;
  vehicles: WasteVehicleState[];
  fallbackStreet: WasteWardStreet;
  nowEpochMs: number;
  preferredVehicleId?: string;
  aiMode?: CityAiMode;
  forceScheduleOnly?: boolean;
}

/**
 * Full-Power Explainable AI Arrival Predictor for ANY location in Davangere
 * (My Live GPS, Saved Home, or Any Desired Place / Dropped Map Pin).
 *
 * Strictly assigns ONLY primary door-to-door auto-tippers, projects the user's
 * doorstep onto the real road polyline, estimates intermediate household stops,
 * and outputs an actionable "When to Bring Bins Out" AI Coach recommendation.
 */
export function predictWasteArrivalForLocation(
  input: PredictLocationWasteAiInput
): WasteLocationAiPrediction {
  const {
    targetCoord,
    targetLabel,
    vehicles,
    fallbackStreet,
    nowEpochMs,
    preferredVehicleId,
    aiMode = 'smart_ai',
    forceScheduleOnly = false,
  } = input;

  // Strictly door-to-door auto-tippers only (never assign bulk transfer compactors to citizens!)
  const tippers = vehicles.filter((v) => v.role === 'door_to_door_tipper');

  let bestTipper: WasteVehicleState | null = null;
  let bestProjection: ReturnType<typeof projectCoordOntoPolyline> | null = null;
  let bestScore = Infinity;

  for (const tipper of tippers) {
    const proj = projectCoordOntoPolyline(targetCoord, tipper.routeCoordinates);
    const prefBonus = preferredVehicleId && tipper.vehicleId === preferredVehicleId ? -220 : 0;
    const score = proj.walkMeters + prefBonus;
    if (score < bestScore) {
      bestScore = score;
      bestTipper = tipper;
      bestProjection = proj;
    }
  }

  if (forceScheduleOnly || !bestTipper || !bestProjection || bestTipper.isStaleGps) {
    const reason = !bestTipper
      ? 'Live DSCL municipal GPS feed unavailable — showing ward morning timetable.'
      : bestTipper.isStaleGps
      ? `GPS telemetry is STALE (${bestTipper.gpsAgeSeconds}s > ${STALE_GPS_THRESHOLD_SECONDS}s) — safely reverted to morning schedule.`
      : 'Schedule-only mode active.';

    return {
      targetCoord: [...targetCoord],
      targetLabel,
      matchedVehicle: bestTipper,
      pickupPointOnRoute: bestProjection ? bestProjection.closestPoint : [...targetCoord],
      doorstepWalkMeters: bestProjection?.walkMeters ?? 0,
      directDistanceMeters: bestTipper
        ? Math.round(haversineMeters(bestTipper.coordinate, targetCoord))
        : 0,
      remainingRouteMeters: 0,
      estimatedStopsAhead: 0,
      etaMinLow: 15,
      etaMinHigh: 35,
      predictedWindowStart: fallbackStreet.scheduledWindowStart,
      predictedWindowEnd: fallbackStreet.scheduledWindowEnd,
      bringBinsOutByClock: fallbackStreet.scheduledWindowStart,
      readinessStage: 'schedule_fallback',
      coachHeadline: `Check Morning Window (${fallbackStreet.scheduledWindowStart} – ${fallbackStreet.scheduledWindowEnd})`,
      coachDetail: reason,
      confidence: 'low',
      confidenceScorePct: 48,
      mode: 'schedule_fallback',
      attributions: [{ label: 'Ward Morning Timetable', minutes: 20, pct: 100 }],
      delayReasons: [reason],
      alreadyPassed: false,
    };
  }

  const directDistanceMeters = Math.round(haversineMeters(bestTipper.coordinate, targetCoord));
  const progressDiff = bestProjection.progressRatio - bestTipper.progressRatio;
  const alreadyPassed = progressDiff < -0.045;

  if (alreadyPassed) {
    return {
      targetCoord: [...targetCoord],
      targetLabel,
      matchedVehicle: bestTipper,
      pickupPointOnRoute: bestProjection.closestPoint,
      doorstepWalkMeters: bestProjection.walkMeters,
      directDistanceMeters,
      remainingRouteMeters: 0,
      estimatedStopsAhead: 0,
      etaMinLow: 0,
      etaMinHigh: 0,
      predictedWindowStart: 'Passed',
      predictedWindowEnd: 'Passed',
      bringBinsOutByClock: 'Next AM Shift',
      readinessStage: 'passed',
      coachHeadline: `${bestTipper.regNumber} Already Passed Nearby Pickup Lane`,
      coachDetail:
        'Today’s morning sweep moved past your street projection. Tap "Verify & Report" if your doorstep was skipped.',
      confidence: 'medium',
      confidenceScorePct: 76,
      mode: 'ai_route_physics',
      attributions: [{ label: 'Sweep Completed Past Street', minutes: 0, pct: 100 }],
      delayReasons: ['Door-to-door tipper already passed your street on this sweep.'],
      alreadyPassed: true,
    };
  }

  const remainingRouteMeters = Math.max(
    Math.round(directDistanceMeters * 1.15),
    Math.round(Math.max(0.01, progressDiff) * bestProjection.totalRouteMeters)
  );
  const effectiveSpeedKmh = Math.max(9, bestTipper.speedKmh || 14);
  const travelMinutes = (remainingRouteMeters / 1000 / effectiveSpeedKmh) * 60;

  const estimatedStopsAhead = Math.max(
    remainingRouteMeters > 120 ? 1 : 0,
    Math.min(24, Math.round(remainingRouteMeters / 145))
  );
  const stopDwellMinutes = estimatedStopsAhead * 0.72;

  const dt = new Date(nowEpochMs);
  const dow = dt.getDay();
  const morningLoadMin =
    (dow === 1 || dow === 4 ? 2.2 : 0.8) + (aiMode === 'smart_ai' ? 0.5 : 2.4);

  const disruptionMinutes =
    Math.max(0, bestTipper.observedStopDurationMin - 2) * 0.7 +
    (bestTipper.routeDeviationMeters > 80 ? Math.min(6, bestTipper.routeDeviationMeters / 50) : 0) +
    (bestTipper.operationalStatus === 'breakdown'
      ? 22
      : bestTipper.operationalStatus === 'replacement_dispatched'
      ? 11
      : 0);

  const rawTotal = Math.max(
    2,
    travelMinutes + stopDwellMinutes + morningLoadMin + disruptionMinutes
  );

  let spread = Math.max(2, Math.round(rawTotal * 0.15));
  if (bestTipper.operationalStatus === 'breakdown') spread += 6;
  if (bestTipper.routeDeviationMeters > 80) spread += 2;

  const etaMinLow = Math.max(1, Math.round(rawTotal - spread * 0.45));
  const etaMinHigh = Math.max(etaMinLow + 2, Math.round(rawTotal + spread));
  const predictedWindowStart = formatClock12h(nowEpochMs + etaMinLow * 60_000);
  const predictedWindowEnd = formatClock12h(nowEpochMs + etaMinHigh * 60_000);
  const binOutMinutes = Math.max(0, etaMinLow - 5);
  const bringBinsOutByClock =
    binOutMinutes <= 2 ? 'NOW' : formatClock12h(nowEpochMs + binOutMinutes * 60_000);

  let readinessStage: WasteReadinessStage = 'relax';
  let coachHeadline = `Bring Bins Out by ${bringBinsOutByClock}`;
  let coachDetail = `No need to wait on the road yet — ${bestTipper.regNumber} has ~${estimatedStopsAhead} stops (${(remainingRouteMeters / 1000).toFixed(2)} km) before reaching ${targetLabel}.`;

  if (etaMinLow <= 8) {
    readinessStage = 'bring_out_now';
    coachHeadline = `BRING BINS OUT NOW (${etaMinLow}–${etaMinHigh} min)`;
    coachDetail = `${bestTipper.regNumber} is only ${remainingRouteMeters}m away (~${estimatedStopsAhead} stops). Place Wet (Green) & Dry (Blue) bins at pickup lane (${bestProjection.walkMeters}m walk).`;
  } else if (etaMinLow <= 18) {
    readinessStage = 'get_ready';
    coachHeadline = `Get Ready — Set Bins Out by ${bringBinsOutByClock}`;
    coachDetail = `${bestTipper.regNumber} is approaching (${(remainingRouteMeters / 1000).toFixed(2)} km · ~${estimatedStopsAhead} stops left).`;
  }

  const sumComp = Math.max(
    0.1,
    travelMinutes + stopDwellMinutes + morningLoadMin + disruptionMinutes
  );
  const attributions: Array<{ label: string; minutes: number; pct: number }> = [
    {
      label: `Road Path (${(remainingRouteMeters / 1000).toFixed(2)} km @ ${effectiveSpeedKmh} km/h)`,
      minutes: Math.round(travelMinutes * 10) / 10,
      pct: Math.round((travelMinutes / sumComp) * 100),
    },
    {
      label: `Household Stops Ahead (~${estimatedStopsAhead} stops)`,
      minutes: Math.round(stopDwellMinutes * 10) / 10,
      pct: Math.round((stopDwellMinutes / sumComp) * 100),
    },
    {
      label: 'Morning Peak & Segregation Load',
      minutes: Math.round(morningLoadMin * 10) / 10,
      pct: Math.round((morningLoadMin / sumComp) * 100),
    },
  ];
  if (disruptionMinutes >= 0.8) {
    attributions.push({
      label:
        bestTipper.operationalStatus === 'breakdown'
          ? 'Vehicle Breakdown Delay'
          : bestTipper.operationalStatus === 'replacement_dispatched'
          ? 'Replacement Tipper Dispatch'
          : 'Observed Street Halt / Detour',
      minutes: Math.round(disruptionMinutes * 10) / 10,
      pct: Math.round((disruptionMinutes / sumComp) * 100),
    });
  }

  const delayReasons: string[] = [];
  if (bestTipper.operationalStatus === 'breakdown') {
    delayReasons.push('Assigned tipper reported breakdown (+22m delay — replacement requested).');
  } else if (bestTipper.operationalStatus === 'replacement_dispatched') {
    delayReasons.push('Backup auto-tipper dispatched (+11m delay).');
  }
  if (bestTipper.routeDeviationMeters > 80) {
    delayReasons.push(`Route detour of ${Math.round(bestTipper.routeDeviationMeters)}m detected.`);
  }
  if (bestProjection.walkMeters > 260) {
    delayReasons.push(
      `Nearest tipper pickup lane is ~${bestProjection.walkMeters}m from dropped pin (interior cross).`
    );
  }

  const confidence: 'high' | 'medium' | 'low' =
    bestTipper.operationalStatus === 'breakdown' || bestTipper.routeDeviationMeters > 120
      ? 'low'
      : spread <= 4 && bestTipper.historicalReliabilityPct >= 86
      ? 'high'
      : 'medium';
  const confidenceScorePct =
    confidence === 'high'
      ? Math.min(94, bestTipper.historicalReliabilityPct)
      : confidence === 'medium'
      ? 78
      : 54;

  return {
    targetCoord: [...targetCoord],
    targetLabel,
    matchedVehicle: bestTipper,
    pickupPointOnRoute: bestProjection.closestPoint,
    doorstepWalkMeters: bestProjection.walkMeters,
    directDistanceMeters,
    remainingRouteMeters,
    estimatedStopsAhead,
    etaMinLow,
    etaMinHigh,
    predictedWindowStart,
    predictedWindowEnd,
    bringBinsOutByClock,
    readinessStage,
    coachHeadline,
    coachDetail,
    confidence,
    confidenceScorePct,
    mode: 'ai_route_physics',
    attributions,
    delayReasons,
    alreadyPassed: false,
  };
}
