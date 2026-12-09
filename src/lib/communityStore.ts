import { promises as fs } from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import { withFileLock, writeJsonAtomic } from './atomicStore';
import { getRuntimeDataDir } from './runtimeDataDir';
import {
  isSupabaseConfigured,
  sbListReports,
  sbUpsertReport,
  uploadEvidencePhotoToSupabase,
} from './supabaseDb';
import { DAVANGERE_CENTER, SEED_DEMO_REPORTS } from '@/data/davangereGeo';
import {
  classifyIndianRoadDefect,
  detectNearbyDuplicateReport,
} from '@/domain/indianRoadAi';
import { calculatePriorityScore } from '@/domain/priorityScore';
import { verifyReportSubmission } from '@/domain/reportAiVerifier';
import type {
  CivicReport,
  IssueCategory,
  LngLat,
  Locale,
  ReportAiVerification,
  ReportStatus,
} from '@/domain/types';

const DATA_DIR = getRuntimeDataDir();
const STORE_PATH = path.join(DATA_DIR, 'community-runtime.json');

export const MediaTelemetrySchema = z
  .object({
    mediaType: z.enum(['none', 'photo', 'video']),
    width: z.number().min(0).max(12000).optional(),
    height: z.number().min(0).max(12000).optional(),
    durationSec: z.number().min(0).max(300).optional(),
    sizeBytes: z.number().min(0).max(20_000_000).optional(),
    pixelVariance: z.number().min(0).max(255).optional(),
    extremePixelRatio: z.number().min(0).max(1).optional(),
  })
  .nullable()
  .optional();

export const CreateReportSchema = z.object({
  title: z.string().trim().min(5, 'Title must be at least 5 characters').max(140),
  description: z.string().trim().min(10, 'Description must be at least 10 characters').max(1200),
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
  locationLabel: z.string().trim().min(3).max(160),
  corridor: z.string().trim().min(2).max(100).default('Davangere Pilot Corridor'),
  coordinate: z.tuple([
    z.number().min(75.8).max(76.05),
    z.number().min(14.35).max(14.58),
  ]),
  language: z.enum(['en', 'kn', 'hi']).default('en'),
  photoDataUrl: z
    .string()
    .max(2_500_000, 'Image exceeds safe size limit')
    .refine(
      (val) =>
        val.startsWith('data:image/jpeg;base64,') ||
        val.startsWith('data:image/png;base64,') ||
        val.startsWith('data:image/webp;base64,') ||
        val.startsWith('/demo-media/') ||
        val.startsWith('/real-media/'),
      'Only JPEG, PNG, or WebP images are allowed'
    )
    .nullable()
    .optional(),
  videoDataUrl: z
    .string()
    .max(6_500_000, 'Video clip exceeds safe 4.5MB limit — please trim to 5–15 seconds')
    .refine(
      (val) =>
        val.startsWith('data:video/mp4;base64,') ||
        val.startsWith('data:video/webm;base64,') ||
        val.startsWith('data:video/quicktime;base64,') ||
        val.startsWith('data:video/ogg;base64,'),
      'Only MP4, WebM, MOV, or OGG video clips are allowed'
    )
    .nullable()
    .optional(),
  mediaTelemetry: MediaTelemetrySchema,
  allowDuplicate: z.boolean().optional(),
  privacyConsentAccepted: z.boolean().optional(),
  website: z.string().max(0, 'Bot submission rejected').optional(), // honeypot
});

export const PatchReportSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('confirm'),
  }),
  z.object({
    action: z.literal('unconfirm'),
  }),
  z.object({
    action: z.literal('comment'),
    authorLabel: z.string().trim().min(2).max(60).default('Davangere Resident'),
    text: z.string().trim().min(3).max(500),
    language: z.enum(['en', 'kn', 'hi']).default('en'),
  }),
  z.object({
    action: z.literal('review'),
    status: z.enum([
      'submitted',
      'under_review',
      'verified',
      'in_progress',
      'resolved',
      'rejected',
    ]),
    overrideScore: z.number().min(0).max(100).nullable().optional(),
    overrideReason: z.string().trim().max(300).nullable().optional(),
  }),
  z.object({
    action: z.literal('resolve_with_evidence'),
    afterSummary: z.string().trim().min(8).max(400),
    verifiedBy: z.string().trim().min(2).max(100).default('DCC Field Engineer'),
    walkabilityDelta: z
      .string()
      .trim()
      .min(4)
      .max(200)
      .default('Restored >= 1.2m clear IRC-103 walkway & removed obstruction'),
    afterPhotoDataUrl: z
      .string()
      .min(40, 'On-site After-Repair photo is strictly required before resolving')
      .max(2_500_000)
      .refine(
        (val) =>
          val.startsWith('data:image/jpeg;base64,') ||
          val.startsWith('data:image/png;base64,') ||
          val.startsWith('data:image/webp;base64,'),
        'Only real-time captured or verified DSLR JPEG/PNG/WebP proof images are allowed'
      ),
    proofApprovalToken: z.string().min(20).max(1600).optional(),
  }),
  z.object({
    action: z.literal('citizen_confirm_repair'),
    worked: z.boolean(),
    note: z.string().trim().max(300).optional(),
  }),
  z.object({
    action: z.literal('assign_department'),
    assignedDepartment: z.string().trim().min(2).max(120),
    slaHours: z.number().min(4).max(336).default(24),
  }),
  z.object({
    action: z.literal('merge_duplicate'),
    primaryReportId: z.string().trim().min(3).max(80),
    officerNote: z.string().trim().max(300).optional(),
  }),
]);

async function ensureStore(): Promise<CivicReport[]> {
  try {
    const raw = await fs.readFile(STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as CivicReport[];
    if (Array.isArray(parsed) && parsed.length > 0) {
      // Hydrate latest demo media paths onto seed demo records & scrub any truncated test data URLs
      const seedMap = new Map(SEED_DEMO_REPORTS.map((r) => [r.id, r]));
      let dirty = false;
      const isTruncatedDataUrl = (val: string | null | undefined) =>
        typeof val === 'string' && val.startsWith('data:image/') && val.length < 96;

      const hydrated = parsed.map((rep) => {
          const seed = seedMap.get(rep.id);
          let nextRep = rep;
          if (isTruncatedDataUrl(nextRep.photoDataUrl)) {
            dirty = true;
            nextRep = { ...nextRep, photoDataUrl: null };
          }
          if (
            nextRep.repairEvidence &&
            isTruncatedDataUrl(nextRep.repairEvidence.afterPhotoDataUrl)
          ) {
            dirty = true;
            nextRep = {
              ...nextRep,
              repairEvidence: {
                ...nextRep.repairEvidence,
                afterPhotoDataUrl: '/real-media/roadtrace/dvg-real/dscl-mandipet-2024.jpg',
              },
            };
          }
          if (seed && (nextRep.photoDataUrl !== seed.photoDataUrl || !nextRep.assignedDepartment)) {
            dirty = true;
            return {
              ...nextRep,
              photoDataUrl: seed.photoDataUrl,
              mediaType: seed.mediaType ?? 'photo',
              aiVerification: seed.aiVerification ?? nextRep.aiVerification ?? null,
              indianRoadAi: seed.indianRoadAi ?? nextRep.indianRoadAi ?? null,
              assignedDepartment: nextRep.assignedDepartment ?? seed.assignedDepartment,
              slaHours: nextRep.slaHours ?? seed.slaHours,
              slaDeadlineIso: nextRep.slaDeadlineIso ?? seed.slaDeadlineIso,
              wardNumber: nextRep.wardNumber ?? seed.wardNumber,
              cagReference: nextRep.cagReference ?? seed.cagReference ?? null,
            };
          }
          return nextRep;
        });
      for (const seed of SEED_DEMO_REPORTS) {
        if (!hydrated.some((r) => r.id === seed.id)) {
          hydrated.push(seed);
          dirty = true;
        }
      }
      if (dirty) {
        await saveStore(hydrated);
      }
      return hydrated;
    }
  } catch {
    // Store not yet initialized; seed with clearly marked DEMO records.
  }

  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.writeFile(STORE_PATH, JSON.stringify(SEED_DEMO_REPORTS, null, 2), 'utf8');
  return [...SEED_DEMO_REPORTS];
}

const inMemoryConfirmedVoters = new Map<string, Set<string>>();

async function saveStore(reports: CivicReport[]): Promise<void> {
  await writeJsonAtomic(STORE_PATH, reports);
}

export async function listReports(): Promise<CivicReport[]> {
  if (isSupabaseConfigured()) {
    const remote = await sbListReports();
    if (remote && remote.length > 0) {
      return remote.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
    }
  }
  const reports = await ensureStore();
  return reports.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
}

function defaultPriorityForCategory(category: IssueCategory) {
  switch (category) {
    case 'broken_footpath':
      return { severity: 0.75, pedestrianImpact: 0.75, safetyRisk: 0.75, repeatHistory: 0.25, locationImportance: 0.75 };
    case 'missing_crossing':
      return { severity: 0.75, pedestrianImpact: 1.0, safetyRisk: 1.0, repeatHistory: 0.25, locationImportance: 0.75 };
    case 'bus_stop_damage':
      return { severity: 0.5, pedestrianImpact: 0.75, safetyRisk: 0.5, repeatHistory: 0.25, locationImportance: 0.75 };
    case 'drainage_flooding':
      return { severity: 0.75, pedestrianImpact: 0.75, safetyRisk: 0.75, repeatHistory: 0.5, locationImportance: 0.5 };
    case 'streetlight_out':
      return { severity: 0.5, pedestrianImpact: 0.5, safetyRisk: 0.75, repeatHistory: 0.25, locationImportance: 0.5 };
    default:
      return { severity: 0.5, pedestrianImpact: 0.5, safetyRisk: 0.5, repeatHistory: 0.25, locationImportance: 0.5 };
  }
}

export async function checkDuplicateReport(
  coordinate: LngLat,
  category: IssueCategory
) {
  const reports = await ensureStore();
  return detectNearbyDuplicateReport(coordinate, category, reports, 120);
}

export async function createReport(
  input: z.infer<typeof CreateReportSchema>,
  precomputedAi?: ReportAiVerification
): Promise<CivicReport> {
  return withFileLock(STORE_PATH, async () => {
  const reports = await ensureStore();
  const nowMs = Date.now();
  const now = new Date(nowMs).toISOString();
  const aiResult =
    precomputedAi ??
    verifyReportSubmission({
      title: input.title,
      description: input.description,
      category: input.category,
      locationLabel: input.locationLabel,
      photoDataUrl: input.photoDataUrl,
      videoDataUrl: input.videoDataUrl,
      mediaTelemetry: input.mediaTelemetry,
    });

  const roadAi = classifyIndianRoadDefect({
    title: input.title,
    description: input.description,
    selectedCategory: input.category,
    locationLabel: input.locationLabel,
    hasPhoto: Boolean(input.photoDataUrl),
    hasVideo: Boolean(input.videoDataUrl),
    mediaTelemetry: input.mediaTelemetry,
  });

  const mediaType: 'none' | 'photo' | 'video' = input.videoDataUrl
    ? 'video'
    : input.photoDataUrl
    ? 'photo'
    : 'none';

  const reportId = `rep-${nowMs}-${Math.random().toString(36).slice(2, 6)}`;
  const storedPhotoUrl =
    input.photoDataUrl && isSupabaseConfigured()
      ? await uploadEvidencePhotoToSupabase(input.photoDataUrl, 'before', reportId)
      : input.photoDataUrl ?? null;

  const report: CivicReport = {
    id: reportId,
    title: input.title,
    description: input.description,
    category: input.category,
    locationLabel: input.locationLabel,
    corridor: input.corridor,
    coordinate: input.coordinate,
    status: aiResult.verdict === 'verified_authentic' ? 'under_review' : 'submitted',
    priorityInputs: defaultPriorityForCategory(input.category),
    overrideScore: null,
    overrideReason: null,
    confirmations: 1,
    followers: 1,
    comments: [],
    repairEvidence: null,
    photoDataUrl: storedPhotoUrl,
    videoDataUrl: input.videoDataUrl ?? null,
    mediaType,
    aiVerification: aiResult,
    indianRoadAi: roadAi,
    assignedDepartment: roadAi.suggestedDepartment,
    slaHours: roadAi.suggestedSlaHours,
    slaDeadlineIso: new Date(nowMs + roadAi.suggestedSlaHours * 3_600_000).toISOString(),
    citizenRepairConfirmed: false,
    reopenedCount: 0,
    language: input.language as Locale,
    createdAt: now,
    updatedAt: now,
    statusLabel: 'CITIZEN_SUBMITTED',
    isDemo: false,
  };

  reports.unshift(report);
  await saveStore(reports);
  if (isSupabaseConfigured()) {
    await sbUpsertReport(report);
  }
  return report;
  });
}

/**
 * Automatically publishes an Official Transit Authority Community Notice when a
 * citizen or bus crew reports an item found inside a Davangere city bus.
 */
export async function createAuthorityLostFoundNotice(params: {
  itemTitle: string;
  busNumber: string;
  routeOrStop: string;
  approximateTime: string;
  publicDescription: string;
  authorityRefId: string;
  imageUrl?: string | null;
  coordinate?: LngLat;
}): Promise<CivicReport> {
  const reports = await ensureStore();
  const now = new Date().toISOString();
  const notice: CivicReport = {
    id: `notice-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    title: `AUTHORITY NOTICE (${params.authorityRefId}): Found Inside Bus ${params.busNumber} — ${params.itemTitle}`,
    description: `Davangere Transit Lost-Property Desk has logged a found item reported inside ${params.busNumber} (${params.routeOrStop}, ${params.approximateTime}). ${params.publicDescription} Citizens claiming this item can verify ownership via the Lost & Found Desk quoting Ref #${params.authorityRefId}.`,
    category: 'public_notice',
    locationLabel: `${params.busNumber} · ${params.routeOrStop}`,
    corridor: 'Davangere Transit Lost-Property Desk',
    coordinate: params.coordinate ?? DAVANGERE_CENTER,
    status: 'verified',
    priorityInputs: {
      severity: 0.5,
      pedestrianImpact: 0.75,
      safetyRisk: 0.5,
      repeatHistory: 0.25,
      locationImportance: 0.75,
    },
    overrideScore: null,
    overrideReason: null,
    confirmations: 1,
    followers: 1,
    comments: [],
    repairEvidence: null,
    photoDataUrl: params.imageUrl ?? null,
    videoDataUrl: null,
    mediaType: params.imageUrl ? 'photo' : 'none',
    aiVerification: {
      score: 98,
      verdict: 'verified_authentic',
      mediaChecked: params.imageUrl ? 'photo' : 'none',
      mediaQualityNote: `Dispatched automatically by Transit Authority Desk (${params.authorityRefId}).`,
      reasons: ['Verified bus lost-property intake alert.'],
      checkedAt: now,
    },
    isAuthorityNotice: true,
    authorityRefId: params.authorityRefId,
    language: 'en',
    createdAt: now,
    updatedAt: now,
    statusLabel: 'VERIFIED',
    isDemo: false,
  };

  reports.unshift(notice);
  await saveStore(reports);
  return notice;
}

export interface VoterPatchContext {
  voterId: string;
  hadValidCookie: boolean;
  cookielessFallbackKey: string;
}

export interface PatchReportResult {
  report: CivicReport;
  changed: boolean;
  alreadyConfirmed?: boolean;
  confirmedByMe?: boolean;
}

/** Strips server-only voter ID arrays from public API responses and computes `confirmedByMe`. */
export function sanitizeReportForVoter(
  report: CivicReport,
  voter?: VoterPatchContext | null
): CivicReport {
  const voterIds = report.confirmedVoterIds ?? [];
  const confirmedByMe = voter
    ? voterIds.includes(voter.voterId) ||
      (!voter.hadValidCookie && voterIds.includes(voter.cookielessFallbackKey))
    : false;
  const clone: CivicReport = { ...report, confirmedByMe };
  delete clone.confirmedVoterIds;
  delete clone.repairVoterIds;
  return clone;
}

export async function patchReportWithVoter(
  id: string,
  payload: z.infer<typeof PatchReportSchema>,
  voter?: VoterPatchContext | null
): Promise<PatchReportResult | null> {
  return withFileLock(STORE_PATH, async () => {
  const reports = await ensureStore();
  const index = reports.findIndex((r) => r.id === id);
  if (index === -1) return null;

  const target = reports[index]!;
  const now = new Date().toISOString();

  if (payload.action === 'confirm') {
    const memSet = inMemoryConfirmedVoters.get(id) ?? new Set<string>();
    const voters = Array.isArray(target.confirmedVoterIds) ? target.confirmedVoterIds : [];
    const combinedVoters = new Set<string>([...voters, ...memSet]);
    const already =
      voter !== null &&
      voter !== undefined &&
      (combinedVoters.has(voter.voterId) ||
        (!voter.hadValidCookie && combinedVoters.has(voter.cookielessFallbackKey)));

    if (already) {
      return {
        report: target,
        changed: false,
        alreadyConfirmed: true,
        confirmedByMe: true,
      };
    }

    target.confirmations += 1;
    if (voter) {
      combinedVoters.add(voter.voterId);
      if (!voter.hadValidCookie) {
        combinedVoters.add(voter.cookielessFallbackKey);
      }
      target.confirmedVoterIds = Array.from(combinedVoters);
      inMemoryConfirmedVoters.set(id, combinedVoters);
    }
    target.updatedAt = now;
    reports[index] = target;
    await saveStore(reports);
    return {
      report: target,
      changed: true,
      alreadyConfirmed: false,
      confirmedByMe: true,
    };
  }

  if (payload.action === 'unconfirm') {
    const memSet = inMemoryConfirmedVoters.get(id) ?? new Set<string>();
    const voters = Array.isArray(target.confirmedVoterIds) ? target.confirmedVoterIds : [];
    const combinedVoters = new Set<string>([...voters, ...memSet]);
    if (!voter) {
      return { report: target, changed: false, confirmedByMe: false };
    }
    const hadVote =
      combinedVoters.has(voter.voterId) ||
      (!voter.hadValidCookie && combinedVoters.has(voter.cookielessFallbackKey));
    if (!hadVote) {
      return { report: target, changed: false, confirmedByMe: false };
    }
    combinedVoters.delete(voter.voterId);
    if (!voter.hadValidCookie) {
      combinedVoters.delete(voter.cookielessFallbackKey);
    }
    target.confirmedVoterIds = Array.from(combinedVoters);
    inMemoryConfirmedVoters.set(id, combinedVoters);
    target.confirmations = Math.max(0, target.confirmations - 1);
    target.updatedAt = now;
    reports[index] = target;
    await saveStore(reports);
    return {
      report: target,
      changed: true,
      alreadyConfirmed: false,
      confirmedByMe: false,
    };
  }

  if (payload.action === 'comment') {
    target.comments.push({
      id: `cmt-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      authorLabel: payload.authorLabel,
      text: payload.text,
      language: payload.language,
      createdAt: now,
      isDemo: false,
    });
    target.updatedAt = now;
  } else if (payload.action === 'review') {
    if (payload.overrideScore !== undefined && payload.overrideScore !== null) {
      // Validates range and mandatory written reason through pure domain engine
      calculatePriorityScore(target.priorityInputs, {
        score: payload.overrideScore,
        reason: payload.overrideReason ?? '',
      });
      target.overrideScore = payload.overrideScore;
      target.overrideReason = (payload.overrideReason ?? '').trim();
    }
    target.status = payload.status as ReportStatus;
    if (payload.status === 'verified' && !target.isDemo) {
      target.statusLabel = 'VERIFIED';
    }
    target.updatedAt = now;
  } else if (payload.action === 'resolve_with_evidence') {
    const storedAfterUrl = isSupabaseConfigured()
      ? await uploadEvidencePhotoToSupabase(payload.afterPhotoDataUrl, 'after', target.id)
      : payload.afterPhotoDataUrl;
    target.status = 'resolved';
    target.repairEvidence = {
      beforeDate: target.createdAt.slice(0, 10),
      afterDate: now.slice(0, 10),
      beforeSummary: target.description.slice(0, 140),
      afterSummary: payload.afterSummary,
      verifiedBy: payload.verifiedBy,
      walkabilityDelta: payload.walkabilityDelta,
      afterPhotoDataUrl: storedAfterUrl,
      isDemo: target.isDemo,
    };
    if (!target.isDemo) target.statusLabel = 'VERIFIED';
    target.updatedAt = now;
  } else if (payload.action === 'citizen_confirm_repair') {
    const repairVoters = Array.isArray(target.repairVoterIds) ? target.repairVoterIds : [];
    const alreadyRepairVoted =
      voter !== null &&
      voter !== undefined &&
      (repairVoters.includes(voter.voterId) ||
        (!voter.hadValidCookie && repairVoters.includes(voter.cookielessFallbackKey)));

    if (payload.worked) {
      target.citizenRepairConfirmed = true;
      target.citizenRepairConfirmedAt = now;
      if (!alreadyRepairVoted) {
        target.confirmations += 1;
        if (voter) {
          const nextRV = new Set(repairVoters);
          nextRV.add(voter.voterId);
          if (!voter.hadValidCookie) nextRV.add(voter.cookielessFallbackKey);
          target.repairVoterIds = Array.from(nextRV);
        }
      }
      target.comments.push({
        id: `cmt-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        authorLabel: 'Davangere Resident (Repair Confirmed)',
        text: payload.note?.trim() || 'Citizen verified on-site: repair resolved the obstruction cleanly.',
        language: 'en',
        createdAt: now,
        isDemo: false,
      });
    } else {
      target.citizenRepairConfirmed = false;
      target.reopenedCount = (target.reopenedCount ?? 0) + 1;
      target.status = 'under_review';
      target.comments.push({
        id: `cmt-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        authorLabel: 'Davangere Resident (Reopened)',
        text: payload.note?.trim() || 'Issue still persists on site — reopened for department re-inspection.',
        language: 'en',
        createdAt: now,
        isDemo: false,
      });
    }
    target.updatedAt = now;
  } else if (payload.action === 'assign_department') {
    target.assignedDepartment = payload.assignedDepartment;
    target.slaHours = payload.slaHours;
    target.slaDeadlineIso = new Date(Date.now() + payload.slaHours * 3_600_000).toISOString();
    if (target.status === 'submitted' || target.status === 'under_review' || target.status === 'verified') {
      target.status = 'in_progress';
    }
    target.comments.push({
      id: `cmt-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      authorLabel: 'Municipal Dispatch',
      text: `Assigned to ${payload.assignedDepartment} with ${payload.slaHours}h SLA.`,
      language: 'en',
      createdAt: now,
      isDemo: target.isDemo,
    });
    target.updatedAt = now;
  } else if (payload.action === 'merge_duplicate') {
    const primaryIdx = reports.findIndex((r) => r.id === payload.primaryReportId);
    if (primaryIdx >= 0 && primaryIdx !== index) {
      const primary = { ...reports[primaryIdx]! };
      primary.confirmations += Math.max(1, target.confirmations);
      primary.updatedAt = now;
      primary.comments = [
        ...primary.comments,
        {
          id: `cmt-${Date.now()}-m1`,
          authorLabel: 'Officer Duplicate Merge',
          text:
            payload.officerNote?.trim() ||
            `Merged duplicate report ${target.id} into this primary ticket.`,
          language: 'en',
          createdAt: now,
          isDemo: false,
        },
      ];
      reports[primaryIdx] = primary;
      if (isSupabaseConfigured()) {
        await sbUpsertReport(primary);
      }
    }
    target.status = 'rejected';
    target.comments.push({
      id: `cmt-${Date.now()}-m2`,
      authorLabel: 'Officer Duplicate Merge',
      text: `Marked as duplicate of ${payload.primaryReportId} by reviewing officer.`,
      language: 'en',
      createdAt: now,
      isDemo: false,
    });
    target.updatedAt = now;
  }

  reports[index] = target;
  await saveStore(reports);
  if (isSupabaseConfigured()) {
    await sbUpsertReport(target);
  }
  return { report: target, changed: true };
  });
}

export async function patchReport(
  id: string,
  payload: z.infer<typeof PatchReportSchema>
): Promise<CivicReport | null> {
  const res = await patchReportWithVoter(id, payload, null);
  return res ? res.report : null;
}

/**
 * Persists a server-verified Smart CCTV Edge AI detection directly into the live municipal
 * queue so all 3 Admin Portals (Super Admin, DCC Officer, Transit & 108) receive it immediately.
 */
export async function createCctvAiReport(params: {
  poleCode: string;
  cameraName: string;
  corridor: string;
  wardNumber: number;
  coordinate: LngLat;
  title: string;
  description: string;
  category: IssueCategory;
  priorityScore: number;
  deterministicScore: number;
  severityBand: 'low' | 'moderate' | 'high' | 'critical';
  assignedDepartment: string;
  slaHours: number;
  photoDataUrl: string | null;
  authorityRefId: string;
  feedDisclosure: string;
  hmacSignature: string;
  isDemoFeed: boolean;
}): Promise<CivicReport> {
  return withFileLock(STORE_PATH, async () => {
    const reports = await ensureStore();
    const nowMs = Date.now();
    const now = new Date(nowMs).toISOString();
    const reportId = `cctv-${nowMs}-${Math.random().toString(36).slice(2, 6)}`;

    const storedPhotoUrl =
      params.photoDataUrl &&
      params.photoDataUrl.startsWith('data:image/') &&
      isSupabaseConfigured()
        ? await uploadEvidencePhotoToSupabase(params.photoDataUrl, 'before', reportId)
        : params.photoDataUrl ?? null;

    const pNorm = Math.max(0.4, Math.min(1, params.priorityScore / 100));
    const report: CivicReport = {
      id: reportId,
      title: params.title,
      description: `${params.description} [Verified HMAC Digest: ${params.hmacSignature.slice(0, 16)}…]`,
      category: params.category,
      locationLabel: `${params.poleCode} · ${params.cameraName}`,
      corridor: params.corridor,
      coordinate: params.coordinate,
      status: 'verified',
      priorityInputs: {
        severity: pNorm,
        pedestrianImpact: pNorm,
        safetyRisk: pNorm,
        repeatHistory: 0.5,
        locationImportance: 1,
      },
      overrideScore: params.priorityScore,
      overrideReason: `Server-verified 3-Frame CCTV Edge AI consensus (${params.poleCode})`,
      confirmations: 1,
      followers: 1,
      comments: [
        {
          id: `cmt-${nowMs}-cctv`,
          authorLabel: `URBANIX CCTV Edge AI (${params.poleCode})`,
          text: `${params.feedDisclosure} · Server HMAC-SHA256 verified (${params.hmacSignature.slice(0, 12)}…).`,
          language: 'en',
          createdAt: now,
          isDemo: params.isDemoFeed,
        },
      ],
      repairEvidence: null,
      photoDataUrl: storedPhotoUrl,
      videoDataUrl: null,
      mediaType: storedPhotoUrl ? 'photo' : 'none',
      aiVerification: {
        score: params.deterministicScore,
        verdict: 'verified_authentic',
        mediaChecked: storedPhotoUrl ? 'photo' : 'none',
        mediaQualityNote: `3-Frame Anti-Tamper Edge AI (${params.poleCode} · ${params.feedDisclosure})`,
        reasons: [
          `3-frame temporal consensus verified server-side (${params.deterministicScore}/100 signal).`,
          `HMAC-SHA256 frame digest bound: ${params.hmacSignature.slice(0, 14)}…`,
        ],
        checkedAt: now,
      },
      indianRoadAi: {
        predictedCategory: params.category,
        detectedDefectLabel: params.title.replace(/^\[CCTV AI[^\]]*\]\s*/i, ''),
        severityBand: params.severityBand,
        ircComplianceRisk: params.severityBand === 'critical' || params.severityBand === 'high',
        suggestedDepartment: params.assignedDepartment,
        suggestedSlaHours: params.slaHours,
        confidencePct: params.deterministicScore,
        modelDisclosure:
          'URBANIX Anti-Tamper 3-Frame Edge Vision Engine (deterministic pixel telemetry + server-side consensus re-evaluation).',
        signals: [params.description],
      },
      assignedDepartment: params.assignedDepartment,
      slaHours: params.slaHours,
      slaDeadlineIso: new Date(nowMs + params.slaHours * 3_600_000).toISOString(),
      wardNumber: params.wardNumber,
      authorityRefId: params.authorityRefId,
      isAuthorityNotice: false,
      citizenRepairConfirmed: false,
      reopenedCount: 0,
      language: 'en',
      createdAt: now,
      updatedAt: now,
      statusLabel: params.isDemoFeed ? 'DEMO_SIMULATED' : 'VERIFIED',
      isDemo: params.isDemoFeed,
    };

    reports.unshift(report);
    await saveStore(reports);
    if (isSupabaseConfigured()) {
      await sbUpsertReport(report);
    }
    return report;
  });
}

export async function deleteReportById(id: string): Promise<boolean> {
  return withFileLock(STORE_PATH, async () => {
    const reports = await ensureStore();
    const filtered = reports.filter((r) => r.id !== id);
    if (filtered.length === reports.length) return false;
    await saveStore(filtered);
    return true;
  });
}

/**
 * Cleanly removes temporary `[JUDGE DEMO]` incidents generated by the repeatable
 * demonstration workflow while preserving all base seed records and real resident submissions.
 */
export async function resetJudgeDemoReports(): Promise<CivicReport[]> {
  const reports = await ensureStore();
  const cleaned = reports.filter((r) => !r.title.startsWith('[JUDGE DEMO]'));
  await saveStore(cleaned);
  return cleaned.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
}
