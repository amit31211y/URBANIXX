import { promises as fs } from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import {
  SEED_DEMO_REPAIR_HISTORY,
  type RepairMemoryRecord,
} from '@/domain/repairMemoryEngine';
import { getRuntimeDataDir } from './runtimeDataDir';

const DATA_DIR = getRuntimeDataDir();
const REPAIR_STORE_PATH = path.join(DATA_DIR, 'repair-memory-runtime.json');

export const RecordRepairSchema = z.object({
  action: z.literal('record_repair'),
  locationLabel: z.string().trim().min(3).max(160),
  corridor: z.string().trim().min(2).max(120).default('Davangere Civic Corridor'),
  coordinate: z.tuple([
    z.number().min(75.8).max(76.05),
    z.number().min(14.35).max(14.58),
  ]),
  category: z.enum([
    'broken_footpath',
    'missing_crossing',
    'bus_stop_damage',
    'drainage_flooding',
    'streetlight_out',
    'road_pothole',
    'obstruction',
    'public_notice',
  ]),
  department: z.string().trim().min(2).max(120),
  repairType: z.enum([
    'temporary_patch',
    'slab_rehabilitation',
    'drain_desilt',
    'full_irc_rebuild',
  ]),
  costBandInr: z.string().trim().min(3).max(80).default('₹1,85,000 – ₹2,40,000 (Demo Est.)'),
  engineerNote: z.string().trim().min(8).max(500),
  linkedReportId: z.string().trim().max(100).nullable().optional(),
  resolveLinkedReport: z.boolean().optional(),
  isDemoRunnerArtifact: z.boolean().optional(),
});

export const ResetDemoRepairSchema = z.object({
  action: z.literal('reset_demo'),
});

export const RepairMemoryPostSchema = z.discriminatedUnion('action', [
  RecordRepairSchema,
  ResetDemoRepairSchema,
]);

async function ensureRepairStore(): Promise<RepairMemoryRecord[]> {
  try {
    const raw = await fs.readFile(REPAIR_STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as RepairMemoryRecord[];
    if (Array.isArray(parsed) && parsed.length > 0) {
      let dirty = false;
      for (const seed of SEED_DEMO_REPAIR_HISTORY) {
        if (!parsed.some((item) => item.id === seed.id)) {
          parsed.push(seed);
          dirty = true;
        }
      }
      if (dirty) {
        await saveRepairStore(parsed);
      }
      return parsed;
    }
  } catch {
    // Initialize fresh store from clearly disclosed SEED_DEMO_REPAIR_HISTORY
  }
  await saveRepairStore([...SEED_DEMO_REPAIR_HISTORY]);
  return [...SEED_DEMO_REPAIR_HISTORY];
}

async function saveRepairStore(records: RepairMemoryRecord[]): Promise<void> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.writeFile(REPAIR_STORE_PATH, JSON.stringify(records, null, 2), 'utf8');
}

export async function listRepairHistory(): Promise<RepairMemoryRecord[]> {
  const records = await ensureRepairStore();
  return records.sort((a, b) => Date.parse(b.repairedAtIso) - Date.parse(a.repairedAtIso));
}

export async function recordRepairEntry(
  input: z.infer<typeof RecordRepairSchema>
): Promise<RepairMemoryRecord> {
  const records = await ensureRepairStore();
  const now = new Date().toISOString();
  const entry: RepairMemoryRecord = {
    id: `rm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    locationLabel: input.locationLabel,
    corridor: input.corridor,
    coordinate: input.coordinate,
    category: input.category,
    department: input.department,
    repairType: input.repairType,
    costBandInr: input.costBandInr,
    repairedAtIso: now,
    engineerNote: input.engineerNote,
    linkedReportId: input.linkedReportId ?? null,
    dataSourceTier: 'local_recorded',
    isDemoRunnerArtifact: Boolean(input.isDemoRunnerArtifact),
  };
  records.unshift(entry);
  await saveRepairStore(records);
  return entry;
}

export async function resetDemoRepairHistory(): Promise<RepairMemoryRecord[]> {
  const records = await ensureRepairStore();
  const cleaned = records.filter((rec) => !rec.isDemoRunnerArtifact);
  await saveRepairStore(cleaned);
  return cleaned.sort((a, b) => Date.parse(b.repairedAtIso) - Date.parse(a.repairedAtIso));
}
