import { promises as fs } from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import { DAVANGERE_WASTE_STREETS, SEED_UTILITY_NOTICES } from '@/data/davangereWasteData';
import type { UtilityOutageNotice } from '@/domain/wasteTypes';
import { getRuntimeDataDir } from './runtimeDataDir';

const DATA_DIR = getRuntimeDataDir();
const STORE_PATH = path.join(DATA_DIR, 'utility-outages-runtime.json');

export const CreateUtilityNoticeSchema = z.object({
  serviceType: z.enum(['bescom_power', 'internet_fiber']),
  authorityName: z.string().trim().min(3).max(120),
  feederOrProvider: z.string().trim().min(3).max(120),
  title: z.string().trim().min(5).max(140),
  affectedAreasText: z.string().trim().min(3).max(240),
  wardNumber: z.number().int().min(1).max(60),
  reason: z.string().trim().min(10).max(500),
  expectedFixLabel: z.string().trim().min(4).max(80),
  expectedFixHoursFromNow: z.number().min(0.5).max(48).default(3),
  status: z.enum(['scheduled', 'under_maintenance', 'fault_restoring']).default('under_maintenance'),
  helpline: z.string().trim().min(3).max(30).default('1912'),
});

export const PatchUtilityNoticeSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('corroborate'),
    id: z.string().min(3),
  }),
  z.object({
    action: z.literal('update_status'),
    id: z.string().min(3),
    status: z.enum(['scheduled', 'under_maintenance', 'fault_restoring', 'restored']),
    expectedFixLabel: z.string().trim().max(80).optional(),
  }),
]);

async function ensureStore(): Promise<UtilityOutageNotice[]> {
  try {
    const raw = await fs.readFile(STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as UtilityOutageNotice[];
    if (Array.isArray(parsed) && parsed.length > 0) return parsed;
  } catch {
    // seed demo notices
  }
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.writeFile(STORE_PATH, JSON.stringify(SEED_UTILITY_NOTICES, null, 2), 'utf8');
  return [...SEED_UTILITY_NOTICES];
}

export async function listUtilityNotices(): Promise<UtilityOutageNotice[]> {
  const notices = await ensureStore();
  return notices.sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
}

export async function createUtilityNotice(
  input: z.infer<typeof CreateUtilityNoticeSchema>
): Promise<UtilityOutageNotice> {
  const notices = await ensureStore();
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const fixIso = new Date(nowMs + input.expectedFixHoursFromNow * 3_600_000).toISOString();

  const wardStreet =
    DAVANGERE_WASTE_STREETS.find((s) => s.wardNumber === input.wardNumber) ??
    DAVANGERE_WASTE_STREETS[0]!;

  const notice: UtilityOutageNotice = {
    id: `util-${Date.now().toString(36)}`,
    serviceType: input.serviceType,
    authorityName: input.authorityName,
    feederOrProvider: input.feederOrProvider,
    title: input.title,
    affectedAreas: input.affectedAreasText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
    wardNumbers: [input.wardNumber],
    reason: input.reason,
    startTimeIso: nowIso,
    expectedFixTimeIso: fixIso,
    expectedFixLabel: input.expectedFixLabel,
    status: input.status,
    helpline: input.helpline,
    coordinate: wardStreet.coordinate,
    stillDownReports: 1,
    officialRefId:
      input.serviceType === 'bescom_power'
        ? `BESCOM-DVG-${String(nowMs).slice(-4)}`
        : `DVG-NET-${String(nowMs).slice(-4)}`,
    updatedAt: nowIso,
    statusLabel: 'MANUALLY_UPDATED',
    isDemo: false,
  };

  notices.unshift(notice);
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.writeFile(STORE_PATH, JSON.stringify(notices, null, 2), 'utf8');
  return notice;
}

export async function patchUtilityNotice(
  payload: z.infer<typeof PatchUtilityNoticeSchema>
): Promise<UtilityOutageNotice | null> {
  const notices = await ensureStore();
  const idx = notices.findIndex((n) => n.id === payload.id);
  if (idx === -1) return null;
  const target = { ...notices[idx]! };
  const nowIso = new Date().toISOString();

  if (payload.action === 'corroborate') {
    target.stillDownReports += 1;
    target.updatedAt = nowIso;
  } else if (payload.action === 'update_status') {
    target.status = payload.status;
    if (payload.expectedFixLabel) target.expectedFixLabel = payload.expectedFixLabel;
    target.updatedAt = nowIso;
  }

  notices[idx] = target;
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.writeFile(STORE_PATH, JSON.stringify(notices, null, 2), 'utf8');
  return target;
}
