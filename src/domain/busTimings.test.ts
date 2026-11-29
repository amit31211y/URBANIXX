import { describe, expect, it } from 'vitest';
import { BUS_ROUTES, BUS_STOP_PASSPORTS, DEMO_VEHICLE_SEEDS } from '@/data/davangereGeo';
import { DemoBusSimulationProvider } from './busProvider';
import { computeBusJourneyTimings } from './busTimings';

describe('Unique Per-Route & Per-Bus Timings Engine', () => {
  it('generates distinct departure schedules and stop timings across different buses and routes', () => {
    const provider = new DemoBusSimulationProvider(
      BUS_ROUTES,
      BUS_STOP_PASSPORTS,
      DEMO_VEHICLE_SEEDS
    );
    const vehicles = provider.getVehicles(120);
    const nowMs = Date.UTC(2026, 10, 28, 4, 0, 0);

    const signatures = new Set<string>();
    for (const v of vehicles.slice(0, 12)) {
      const timings = computeBusJourneyTimings(v, 'normal', nowMs);
      expect(timings.upcomingDepartures.length).toBe(4);
      expect(timings.stopTimings.length).toBe(v.stopTimeline.length);
      const sig = `${timings.profile.firstBus}|${timings.profile.headwayMin}|${timings.upcomingDepartures
        .map((d) => d.clock)
        .join(',')}`;
      signatures.add(sig);
    }

    // Prove buses do NOT share the same identical timings!
    expect(signatures.size).toBeGreaterThanOrEqual(8);
  });
});
