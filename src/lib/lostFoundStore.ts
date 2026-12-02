import { promises as fs } from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import { SEED_LOST_FOUND } from '@/data/davangereGeo';
import type { CivicReport, LostFoundItem } from '@/domain/types';
import { createAuthorityLostFoundNotice } from './communityStore';
import { getRuntimeDataDir } from './runtimeDataDir';

const DATA_DIR = getRuntimeDataDir();
const STORE_PATH = path.join(DATA_DIR, 'lost-found-runtime.json');

export const CreateLostFoundSchema = z.object({
  itemType: z.enum(['lost', 'found']),
  category: z.enum(['documents', 'electronics', 'bag', 'keys', 'other']),
  title: z.string().trim().min(5, 'Title must be at least 5 characters').max(120),
  routeOrStop: z.string().trim().min(3).max(120),
  busNumber: z.string().trim().max(32).nullable().optional(),
  approximateTime: z.string().trim().min(3).max(80),
  publicDescription: z.string().trim().min(10).max(400),
  foundInsideBus: z.boolean().optional().default(false),
  imageUrl: z
    .string()
    .max(2_500_000, 'Photo exceeds safe size limit')
    .refine(
      (val) =>
        val.startsWith('data:image/jpeg;base64,') ||
        val.startsWith('data:image/png;base64,') ||
        val.startsWith('data:image/webp;base64,') ||
        val.startsWith('/demo-media/') ||
        val.startsWith('/real-media/'),
      'Only JPEG, PNG, or WebP photos are allowed'
    )
    .nullable()
    .optional(),
  /** Private contact is accepted for server-side moderation only and NEVER returned publicly */
  privateContact: z.string().trim().min(5).max(120),
  website: z.string().max(0).optional(),
});

interface StoredLostFoundRecord extends LostFoundItem {
  privateContactRedactedServerOnly?: string;
}

async function ensureStore(): Promise<StoredLostFoundRecord[]> {
  try {
    const raw = await fs.readFile(STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as StoredLostFoundRecord[];
    if (Array.isArray(parsed) && parsed.length > 0) {
      const seedMap = new Map(SEED_LOST_FOUND.map((item) => [item.id, item]));
      let dirty = false;
      const hydrated = parsed.map((rec) => {
        const seed = seedMap.get(rec.id);
        if (seed && seed.imageUrl && rec.imageUrl !== seed.imageUrl) {
          dirty = true;
          return {
            ...rec,
            title: seed.title,
            publicDescription: seed.publicDescription,
            imageUrl: seed.imageUrl,
            busNumber: rec.busNumber ?? seed.busNumber ?? null,
            foundInsideBus: rec.foundInsideBus ?? seed.foundInsideBus ?? false,
            reportedToAuthority: rec.reportedToAuthority ?? seed.reportedToAuthority ?? false,
            authorityRefId: rec.authorityRefId ?? seed.authorityRefId ?? null,
          };
        }
        return rec;
      });
      for (const seed of SEED_LOST_FOUND) {
        if (!hydrated.some((r) => r.id === seed.id)) {
          hydrated.push(seed);
          dirty = true;
        }
      }
      if (dirty) {
        await fs.mkdir(DATA_DIR, { recursive: true });
        await fs.writeFile(STORE_PATH, JSON.stringify(hydrated, null, 2), 'utf8');
      }
      return hydrated;
    }
  } catch {
    // Seed initial demo items
  }
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.writeFile(STORE_PATH, JSON.stringify(SEED_LOST_FOUND, null, 2), 'utf8');
  return [...SEED_LOST_FOUND];
}

function toPublicItem(record: StoredLostFoundRecord): LostFoundItem {
  const { privateContactRedactedServerOnly: _hidden, ...publicPart } = record;
  void _hidden;
  return publicPart;
}

export async function listLostFound(): Promise<LostFoundItem[]> {
  const items = await ensureStore();
  return items
    .map(toPublicItem)
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
}

export async function createLostFound(
  input: z.infer<typeof CreateLostFoundSchema>
): Promise<{ item: LostFoundItem; authorityNotice: CivicReport | null }> {
  const items = await ensureStore();
  const isBusFound = Boolean(input.foundInsideBus && input.itemType === 'found');
  const authorityRefId = isBusFound
    ? `DVG-AUTH-LF-${String(Date.now()).slice(-4)}`
    : null;
  const cleanBusNo = input.busNumber?.trim() || 'Davangere City Bus';

  const record: StoredLostFoundRecord = {
    id: `lf-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    itemType: input.itemType,
    category: input.category,
    title: input.title,
    routeOrStop: input.routeOrStop,
    busNumber: isBusFound ? cleanBusNo : input.busNumber ?? null,
    approximateTime: input.approximateTime,
    publicDescription: input.publicDescription,
    imageUrl: input.imageUrl ?? null,
    foundInsideBus: isBusFound,
    reportedToAuthority: isBusFound,
    authorityRefId,
    verificationStatus: 'open',
    contactChannelLabel: isBusFound
      ? `Transit Authority Desk #${authorityRefId} (Community Notice Sent)`
      : 'Private relay via Moderator (contact hidden)',
    createdAt: new Date().toISOString(),
    isDemo: false,
    privateContactRedactedServerOnly: input.privateContact,
  };
  items.unshift(record);
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.writeFile(STORE_PATH, JSON.stringify(items, null, 2), 'utf8');

  let authorityNotice: CivicReport | null = null;
  if (isBusFound && authorityRefId) {
    authorityNotice = await createAuthorityLostFoundNotice({
      itemTitle: input.title,
      busNumber: cleanBusNo,
      routeOrStop: input.routeOrStop,
      approximateTime: input.approximateTime,
      publicDescription: input.publicDescription,
      authorityRefId,
      imageUrl: input.imageUrl ?? null,
    });
  }

  return { item: toPublicItem(record), authorityNotice };
}
