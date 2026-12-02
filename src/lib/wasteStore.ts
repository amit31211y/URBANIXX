import { promises as fs } from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import {
  DAVANGERE_WASTE_FLEET_SEEDS,
  DAVANGERE_WASTE_STREETS,
  SEED_GVP_HOTSPOTS,
  SEED_MISSED_COLLECTIONS,
} from '@/data/davangereWasteData';
import { verifyReportSubmission } from '@/domain/reportAiVerifier';
import type { CivicReport, GarbageVulnerablePoint } from '@/domain/types';
import type { MissedCollectionTicket, WasteOpsOverrideState } from '@/domain/wasteTypes';
import { createReport } from './communityStore';
import { getRuntimeDataDir } from './runtimeDataDir';

const DATA_DIR = getRuntimeDataDir();
const MISSED_PATH = path.join(DATA_DIR, 'waste-missed-runtime.json');
const OPS_PATH = path.join(DATA_DIR, 'waste-ops-runtime.json');
const GVP_PATH = path.join(DATA_DIR, 'waste-gvp-runtime.json');

export const CreateMissedCollectionSchema = z.object({
  streetId: z.string().trim().min(3).max(80),
  notes: z.string().trim().min(10, 'Please describe the missed collection clearly (min 10 chars)').max(500),
  photoDataUrl: z
    .string()
    .max(2_200_000)
    .refine(
      (v) =>
        v.startsWith('data:image/jpeg;base64,') ||
        v.startsWith('data:image/png;base64,') ||
        v.startsWith('data:image/webp;base64,'),
      'Only JPEG, PNG, or WebP photos allowed'
    )
    .nullable()
    .optional(),
  website: z.string().max(0, 'Bot submission rejected').optional(),
});

export const PatchWasteOpsSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('worker_confirm'),
    streetId: z.string().min(3),
    confirmedByRole: z.string().trim().min(2).max(80).default('DCC SWM Sanitary Supervisor (Demo)'),
  }),
  z.object({
    action: z.literal('household_confirm'),
    streetId: z.string().min(3),
  }),
  z.object({
    action: z.literal('vehicle_status'),
    vehicleId: z.string().min(3),
    status: z.enum(['active', 'breakdown', 'replacement_dispatched']),
  }),
  z.object({
    action: z.literal('resolve_missed'),
    ticketId: z.string().min(3),
    status: z.enum(['reported', 'dispatched', 'resolved']),
  }),
  z.object({
    action: z.literal('clear_gvp_hotspot'),
    hotspotId: z.string().min(3),
  }),
  z.object({
    action: z.literal('report_gvp_recurrence'),
    hotspotId: z.string().min(3),
  }),
]);

async function ensureMissedStore(): Promise<MissedCollectionTicket[]> {
  try {
    const raw = await fs.readFile(MISSED_PATH, 'utf8');
    const parsed = JSON.parse(raw) as MissedCollectionTicket[];
    if (Array.isArray(parsed) && parsed.length > 0) return parsed;
  } catch {
    // seed demo record
  }
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.writeFile(MISSED_PATH, JSON.stringify(SEED_MISSED_COLLECTIONS, null, 2), 'utf8');
  return [...SEED_MISSED_COLLECTIONS];
}

async function ensureOpsStore(): Promise<WasteOpsOverrideState> {
  try {
    const raw = await fs.readFile(OPS_PATH, 'utf8');
    const parsed = JSON.parse(raw) as WasteOpsOverrideState;
    if (parsed && typeof parsed === 'object') {
      return {
        vehicleBreakdowns: parsed.vehicleBreakdowns ?? {},
        workerConfirmations: parsed.workerConfirmations ?? {},
        householdConfirmations: parsed.householdConfirmations ?? {},
      };
    }
  } catch {
    // initialize empty ops state
  }
  const init: WasteOpsOverrideState = {
    vehicleBreakdowns: {},
    workerConfirmations: {},
    householdConfirmations: {},
  };
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.writeFile(OPS_PATH, JSON.stringify(init, null, 2), 'utf8');
  return init;
}

async function ensureGvpStore(): Promise<GarbageVulnerablePoint[]> {
  try {
    const raw = await fs.readFile(GVP_PATH, 'utf8');
    const parsed = JSON.parse(raw) as GarbageVulnerablePoint[];
    if (Array.isArray(parsed) && parsed.length > 0) return parsed;
  } catch {
    // seed demo GVP hotspots
  }
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.writeFile(GVP_PATH, JSON.stringify(SEED_GVP_HOTSPOTS, null, 2), 'utf8');
  return [...SEED_GVP_HOTSPOTS];
}

export async function getWasteRuntimeState(): Promise<{
  missedTickets: MissedCollectionTicket[];
  opsState: WasteOpsOverrideState;
  gvpHotspots: GarbageVulnerablePoint[];
}> {
  const [missedTickets, opsState, gvpHotspots] = await Promise.all([
    ensureMissedStore(),
    ensureOpsStore(),
    ensureGvpStore(),
  ]);
  missedTickets.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  return { missedTickets, opsState, gvpHotspots };
}

export async function reportMissedCollection(
  input: z.infer<typeof CreateMissedCollectionSchema>
): Promise<
  | { ok: true; ticket: MissedCollectionTicket; cityPulseReport: CivicReport }
  | { ok: false; status: number; error: string }
> {
  const street = DAVANGERE_WASTE_STREETS.find((s) => s.id === input.streetId);
  if (!street) {
    return { ok: false, status: 400, error: 'Selected Davangere ward/street was not found.' };
  }

  // Anti-prank / abuse validation via shared AI verifier
  const aiCheck = verifyReportSubmission({
    title: `Missed municipal waste collection at ${street.locality} ${street.streetName}`,
    description: `${input.notes} garbage waste collection truck ward`,
    category: 'public_notice',
    locationLabel: `${street.wardName} · ${street.streetName}`,
    photoDataUrl: input.photoDataUrl ?? null,
  });
  if (aiCheck.verdict === 'flagged_prank') {
    return {
      ok: false,
      status: 422,
      error: `Abuse/prank filter rejected this submission: ${aiCheck.reasons[0] ?? 'Please provide a factual street observation.'}`,
    };
  }

  const tickets = await ensureMissedStore();
  const todayKey = new Date().toISOString().slice(0, 10);

  // Duplicate guard: prevent duplicate open missed-collection tickets for same street on same day!
  const existingToday = tickets.find(
    (t) => t.streetId === street.id && t.dateKey === todayKey && t.status !== 'resolved'
  );
  if (existingToday) {
    return {
      ok: false,
      status: 409,
      error: `A missed-collection complaint for ${street.streetName} is already open today (Ref #${existingToday.id}). Municipal SWM ops have been notified.`,
    };
  }

  const vehicle = DAVANGERE_WASTE_FLEET_SEEDS.find((v) => v.vehicleId === street.assignedVehicleId);
  const reg = vehicle?.regNumber ?? 'KA-17-G-5501';

  // Link directly to CityPulse & Municipal Workflow!
  const cityPulseReport = await createReport({
    title: `Missed Waste Collection: ${street.wardName} (${street.streetName})`,
    description: `Assigned Auto-Tipper ${reg} missed door-to-door pickup. Citizen note: ${input.notes}`,
    category: 'obstruction',
    locationLabel: `${street.wardName} · ${street.streetName}`,
    corridor: 'DCC Solid Waste Management (Waste Radar)',
    coordinate: street.coordinate,
    language: 'en',
    photoDataUrl: input.photoDataUrl ?? null,
  });

  const nowIso = new Date().toISOString();
  const ticket: MissedCollectionTicket = {
    id: `miss-${Date.now().toString(36).slice(-5)}`,
    streetId: street.id,
    wardNumber: street.wardNumber,
    locality: street.locality,
    streetName: street.streetName,
    assignedVehicleReg: reg,
    notes: input.notes,
    photoDataUrl: input.photoDataUrl ?? null,
    status: 'reported',
    linkedCityPulseReportId: cityPulseReport.id,
    dateKey: todayKey,
    createdAt: nowIso,
    updatedAt: nowIso,
    isDemo: false,
  };

  tickets.unshift(ticket);
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.writeFile(MISSED_PATH, JSON.stringify(tickets, null, 2), 'utf8');

  return { ok: true, ticket, cityPulseReport };
}

export async function applyWasteOpsPatch(
  payload: z.infer<typeof PatchWasteOpsSchema>
): Promise<{
  missedTickets: MissedCollectionTicket[];
  opsState: WasteOpsOverrideState;
  gvpHotspots: GarbageVulnerablePoint[];
}> {
  const [tickets, opsState, gvpHotspots] = await Promise.all([
    ensureMissedStore(),
    ensureOpsStore(),
    ensureGvpStore(),
  ]);
  const nowIso = new Date().toISOString();

  if (payload.action === 'worker_confirm') {
    opsState.workerConfirmations[payload.streetId] = {
      confirmedIso: nowIso,
      confirmedByRole: payload.confirmedByRole,
    };
    await fs.writeFile(OPS_PATH, JSON.stringify(opsState, null, 2), 'utf8');
  } else if (payload.action === 'household_confirm') {
    opsState.householdConfirmations[payload.streetId] = { confirmedIso: nowIso };
    await fs.writeFile(OPS_PATH, JSON.stringify(opsState, null, 2), 'utf8');
  } else if (payload.action === 'vehicle_status') {
    opsState.vehicleBreakdowns[payload.vehicleId] = payload.status;
    await fs.writeFile(OPS_PATH, JSON.stringify(opsState, null, 2), 'utf8');
  } else if (payload.action === 'resolve_missed') {
    const idx = tickets.findIndex((t) => t.id === payload.ticketId);
    if (idx !== -1) {
      tickets[idx] = { ...tickets[idx]!, status: payload.status, updatedAt: nowIso };
      await fs.writeFile(MISSED_PATH, JSON.stringify(tickets, null, 2), 'utf8');
    }
  } else if (payload.action === 'clear_gvp_hotspot') {
    const idx = gvpHotspots.findIndex((g) => g.id === payload.hotspotId);
    if (idx !== -1) {
      gvpHotspots[idx] = {
        ...gvpHotspots[idx]!,
        status: 'cleared_verified',
        lastClearedIso: nowIso,
      };
      await fs.writeFile(GVP_PATH, JSON.stringify(gvpHotspots, null, 2), 'utf8');
    }
  } else if (payload.action === 'report_gvp_recurrence') {
    const idx = gvpHotspots.findIndex((g) => g.id === payload.hotspotId);
    if (idx !== -1) {
      gvpHotspots[idx] = {
        ...gvpHotspots[idx]!,
        status: 'active_hotspot',
        recurrenceCount: gvpHotspots[idx]!.recurrenceCount + 1,
        lastReportedIso: nowIso,
      };
      await fs.writeFile(GVP_PATH, JSON.stringify(gvpHotspots, null, 2), 'utf8');
    }
  }

  return { missedTickets: tickets, opsState, gvpHotspots };
}
