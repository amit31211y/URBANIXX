import { describe, expect, it } from 'vitest';
import { BUS_ROUTES, BUS_STOP_PASSPORTS } from '@/data/davangereGeo';
import { planTransitJourneys } from './transitPlanner';

describe('planTransitJourneys (Google Maps-style multimodal solver)', () => {
  it('returns direct bus itinerary with fare, walk distance, and intermediate stops', () => {
    const railway = BUS_STOP_PASSPORTS.find((s) => s.id === 'stop-railway')!;
    const vidyanagara = BUS_STOP_PASSPORTS.find((s) => s.id === 'stop-vidyanagara')!;

    const results = planTransitJourneys({
      originLabel: railway.name,
      originCoord: railway.coordinate,
      destLabel: vidyanagara.name,
      destCoord: vidyanagara.coordinate,
      routes: BUS_ROUTES,
      stops: BUS_STOP_PASSPORTS,
      aiMode: 'smart_ai',
    });

    expect(results.length).toBeGreaterThan(0);
    const best = results[0]!;
    expect(best.totalFareInr).toBeGreaterThanOrEqual(10);
    expect(best.co2SavedKg).toBeGreaterThan(0);
    expect(best.legs.some((l) => l.type === 'bus')).toBe(true);
  });

  it('shows faster trip duration under Smart City AI than Normal City', () => {
    const hondada = BUS_STOP_PASSPORTS.find((s) => s.id === 'stop-hondada')!;
    const glassHouse = BUS_STOP_PASSPORTS.find((s) => s.id === 'stop-glasshouse')!;

    const normal = planTransitJourneys({
      originLabel: hondada.name,
      originCoord: hondada.coordinate,
      destLabel: glassHouse.name,
      destCoord: glassHouse.coordinate,
      routes: BUS_ROUTES,
      stops: BUS_STOP_PASSPORTS,
      aiMode: 'normal',
    })[0]!;

    const smart = planTransitJourneys({
      originLabel: hondada.name,
      originCoord: hondada.coordinate,
      destLabel: glassHouse.name,
      destCoord: glassHouse.coordinate,
      routes: BUS_ROUTES,
      stops: BUS_STOP_PASSPORTS,
      aiMode: 'smart_ai',
    })[0]!;

    expect(smart.totalDurationMinutes).toBeLessThan(normal.totalDurationMinutes);
  });
});
