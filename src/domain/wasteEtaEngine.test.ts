import { describe, expect, it } from 'vitest';
import {
  DAVANGERE_WASTE_FLEET_SEEDS,
  DAVANGERE_WASTE_STREETS,
  SEED_UTILITY_NOTICES,
  SEED_WASTE_VALIDATION_RECORDS,
} from '@/data/davangereWasteData';
import {
  evaluateBaselinePredictionAccuracy,
  isGpsTimestampStale,
  predictWasteArrival,
  predictWasteArrivalForLocation,
  STALE_GPS_THRESHOLD_SECONDS,
} from './wasteEtaEngine';
import { DemoWasteSimulationProvider, NullLiveWasteProvider } from './wasteProvider';

describe('WASTE RADAR Explainable ETA, Stale GPS, Verification & Utility Hub', () => {
  const fixedNowMs = Date.UTC(2026, 10, 30, 2, 15, 0); // Mon 07:45 IST
  const street = DAVANGERE_WASTE_STREETS.find((s) => s.id === 'st-vidya-4th')!;

  it('honestly reports NullLiveWasteProvider as UNAVAILABLE without fabricating GPS', () => {
    const live = new NullLiveWasteProvider();
    expect(live.isAuthorisedLive).toBe(false);
    expect(live.statusLabel).toBe('UNAVAILABLE');
    expect(live.getVehicles()).toEqual([]);
  });

  it('cleanly separates door-to-door auto-tippers from secondary bulk compactors', () => {
    const demo = new DemoWasteSimulationProvider(
      DAVANGERE_WASTE_FLEET_SEEDS,
      DAVANGERE_WASTE_STREETS
    );
    const fleet = demo.getVehicles(10, fixedNowMs);
    const tippers = fleet.filter((v) => v.role === 'door_to_door_tipper');
    const compactors = fleet.filter((v) => v.role === 'secondary_compactor');

    expect(tippers.length).toBeGreaterThanOrEqual(5);
    expect(compactors.length).toBeGreaterThanOrEqual(2);
    expect(fleet.every((v) => v.isDemo)).toBe(true);
    // Every resident street is assigned to a primary door-to-door auto-tipper, never a secondary compactor
    const tipperIds = new Set(tippers.map((t) => t.vehicleId));
    for (const st of DAVANGERE_WASTE_STREETS) {
      expect(tipperIds.has(st.assignedVehicleId)).toBe(true);
    }
  });

  it('computes deterministic explainable arrival windows and reacts to traffic/breakdown delays', () => {
    const demo = new DemoWasteSimulationProvider(
      DAVANGERE_WASTE_FLEET_SEEDS,
      DAVANGERE_WASTE_STREETS
    );
    const normalVehicle = demo
      .getVehicles(0, fixedNowMs)
      .find((v) => v.vehicleId === street.assignedVehicleId)!;

    const normalPred = predictWasteArrival({
      vehicle: { ...normalVehicle, progressRatio: 0.2 },
      street,
      nowEpochMs: fixedNowMs,
      aiMode: 'smart_ai',
      hasMonsoonOrRushIncident: false,
    });

    const monsoonBreakdownPred = predictWasteArrival({
      vehicle: {
        ...normalVehicle,
        progressRatio: 0.2,
        operationalStatus: 'breakdown',
      },
      street,
      nowEpochMs: fixedNowMs,
      aiMode: 'normal',
      hasMonsoonOrRushIncident: true,
    });

    expect(normalPred.mode).toBe('gps_baseline');
    expect(normalPred.etaMinLow).toBeGreaterThan(0);
    expect(normalPred.etaMinHigh).toBeGreaterThan(normalPred.etaMinLow);
    expect(normalPred.factors.length).toBeGreaterThanOrEqual(2);

    expect(monsoonBreakdownPred.etaMinHigh).toBeGreaterThan(normalPred.etaMinHigh + 15);
    expect(monsoonBreakdownPred.confidence).toBe('low');
    expect(
      monsoonBreakdownPred.delayReasons.some((r) => r.toLowerCase().includes('breakdown'))
    ).toBe(true);
  });

  it('detects stale GPS timestamps (> 120s) and falls back cleanly to ward schedule', () => {
    const freshIso = new Date(fixedNowMs - 25_000).toISOString();
    const staleIso = new Date(fixedNowMs - (STALE_GPS_THRESHOLD_SECONDS + 90) * 1000).toISOString();

    expect(isGpsTimestampStale(freshIso, fixedNowMs).isStale).toBe(false);
    expect(isGpsTimestampStale(staleIso, fixedNowMs).isStale).toBe(true);

    const demo = new DemoWasteSimulationProvider(
      DAVANGERE_WASTE_FLEET_SEEDS,
      DAVANGERE_WASTE_STREETS
    );
    const staleVeh = demo
      .getVehicles(10, fixedNowMs, undefined, true)
      .find((v) => v.vehicleId === street.assignedVehicleId)!;

    expect(staleVeh.isStaleGps).toBe(true);
    expect(staleVeh.statusLabel).toBe('STALE');

    const fallbackPred = predictWasteArrival({
      vehicle: staleVeh,
      street,
      nowEpochMs: fixedNowMs,
      aiMode: 'normal',
      hasMonsoonOrRushIncident: false,
    });

    expect(fallbackPred.mode).toBe('schedule_fallback');
    expect(fallbackPred.confidence).toBe('low');
    expect(fallbackPred.predictedWindowStart).toBe(street.scheduledWindowStart);
    expect(fallbackPred.delayReasons[0]).toContain('STALE');
  });

  it('enforces strict 5-state collection verification (passing nearby NEVER marks collected)', () => {
    const demo = new DemoWasteSimulationProvider(
      DAVANGERE_WASTE_FLEET_SEEDS,
      DAVANGERE_WASTE_STREETS
    );

    // Advance simulation until tipper has passed street-vidyanagara-4 (routeProgressMark ~ 0.56)
    const passedFleet = demo.getVehicles(950, fixedNowMs);
    const tipper = passedFleet.find((v) => v.vehicleId === street.assignedVehicleId)!;
    const stopEv = tipper.stopEvents.find((e) => e.streetId === street.id)!;

    expect(stopEv.status).not.toBe('worker_confirmed');
    expect(stopEv.status).not.toBe('household_confirmed');

    // Only explicit worker or household confirmation upgrades the verification state
    const workerFleet = demo.getVehicles(950, fixedNowMs, {
      vehicleBreakdowns: {},
      workerConfirmations: {
        [street.id]: {
          confirmedIso: new Date(fixedNowMs).toISOString(),
          confirmedByRole: 'DCC SWM Sanitary Supervisor (Demo)',
        },
      },
      householdConfirmations: {},
    });
    const workerEv = workerFleet
      .find((v) => v.vehicleId === street.assignedVehicleId)!
      .stopEvents.find((e) => e.streetId === street.id)!;
    expect(workerEv.status).toBe('worker_confirmed');
  });

  it('evaluates historical baseline MAE honestly from validation samples', () => {
    const metrics = evaluateBaselinePredictionAccuracy(SEED_WASTE_VALIDATION_RECORDS);
    expect(metrics.sampleCount).toBe(SEED_WASTE_VALIDATION_RECORDS.length);
    expect(metrics.maeMinutes).toBeGreaterThan(0);
    expect(metrics.maeMinutes).toBeLessThan(10);
    expect(metrics.withinFiveMinPct).toBeGreaterThanOrEqual(50);
  });

  it('provides structured BESCOM power and Internet maintenance notices with areas, reasons, and fix times', () => {
    const powerNotices = SEED_UTILITY_NOTICES.filter((n) => n.serviceType === 'bescom_power');
    const netNotices = SEED_UTILITY_NOTICES.filter((n) => n.serviceType === 'internet_fiber');
    expect(powerNotices.length).toBeGreaterThanOrEqual(2);
    expect(netNotices.length).toBeGreaterThanOrEqual(2);
    for (const notice of SEED_UTILITY_NOTICES) {
      expect(notice.affectedAreas.length).toBeGreaterThan(0);
      expect(notice.reason.length).toBeGreaterThan(15);
      expect(notice.expectedFixLabel.length).toBeGreaterThan(4);
    }
    expect(powerNotices.some((n) => n.helpline === '1912')).toBe(true);
  });

  it('predicts explainable AI arrival to ANY custom GPS/Home/Desired Davangere pin and assigns only door-to-door tippers', () => {
    const demo = new DemoWasteSimulationProvider(
      DAVANGERE_WASTE_FLEET_SEEDS,
      DAVANGERE_WASTE_STREETS
    );
    const fleet = demo.getVehicles(10, fixedNowMs);

    // Custom pin dropped in MCC B Block / Sai Baba Temple area
    const customPred = predictWasteArrivalForLocation({
      targetCoord: [75.9126, 14.4558],
      targetLabel: 'My Desired Pin · MCC B Block',
      vehicles: fleet,
      fallbackStreet: street,
      nowEpochMs: fixedNowMs,
      preferredVehicleId: 'swm-tipper-3',
    });

    expect(customPred.mode).toBe('ai_route_physics');
    expect(customPred.matchedVehicle).not.toBeNull();
    expect(customPred.matchedVehicle?.role).toBe('door_to_door_tipper');
    expect(customPred.etaMinLow).toBeGreaterThan(0);
    expect(customPred.etaMinHigh).toBeGreaterThan(customPred.etaMinLow);
    expect(customPred.attributions.length).toBeGreaterThanOrEqual(3);
    expect(customPred.coachHeadline.length).toBeGreaterThan(8);
    expect(customPred.confidenceScorePct).toBeGreaterThanOrEqual(50);

    // Stale GPS gracefully drops to schedule fallback
    const staleFleet = demo.getVehicles(10, fixedNowMs, undefined, true);
    const stalePred = predictWasteArrivalForLocation({
      targetCoord: [75.9126, 14.4558],
      targetLabel: 'My Live GPS',
      vehicles: staleFleet,
      fallbackStreet: street,
      nowEpochMs: fixedNowMs,
    });
    expect(stalePred.mode).toBe('schedule_fallback');
    expect(stalePred.readinessStage).toBe('schedule_fallback');
  });
});
