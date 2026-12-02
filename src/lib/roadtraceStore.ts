/**
 * Persistent Runtime Store for ROADTRACE (RoadSections, RepairRecords,
 * RecurrenceInvestigations, Contractors & Disputes).
 *
 * Uses JSON persistence under `data/roadtrace-runtime.json`, keeping citizen PII
 * strictly separated from public road accountability records.
 */

import path from 'node:path';
import {
  DEMO_CONTRACTORS,
  DEMO_RECURRENCE_INVESTIGATIONS,
  DEMO_REPAIR_RECORDS,
  DEMO_ROAD_SECTIONS,
  type ContractorDisputeEntry,
  type ContractorRecord,
  type RecurrenceInvestigation,
  type RepairLifecycleStage,
  type RepairRecord,
  type RoadSection,
} from '@/domain/roadtraceEngine';
import { readJsonAtomic, withFileLock, writeJsonAtomic } from './atomicStore';
import { getRuntimeDataDir } from './runtimeDataDir';
import {
  isSupabaseConfigured,
  sbGetRoadtraceState,
  sbSaveRoadtraceState,
} from './supabaseDb';

const DATA_DIR = getRuntimeDataDir();
const STORE_PATH = path.join(DATA_DIR, 'roadtrace-runtime.json');

export interface RoadtraceState {
  sections: RoadSection[];
  repairs: RepairRecord[];
  investigations: RecurrenceInvestigation[];
  contractors: ContractorRecord[];
}

function createInitialState(): RoadtraceState {
  return {
    sections: structuredClone(DEMO_ROAD_SECTIONS),
    repairs: structuredClone(DEMO_REPAIR_RECORDS),
    investigations: structuredClone(DEMO_RECURRENCE_INVESTIGATIONS),
    contractors: structuredClone(DEMO_CONTRACTORS),
  };
}

export async function getRoadtraceState(): Promise<RoadtraceState> {
  const remoteParsed = isSupabaseConfigured()
    ? await sbGetRoadtraceState<Partial<RoadtraceState>>()
    : null;
  const parsed =
    remoteParsed ??
    (await readJsonAtomic<Partial<RoadtraceState>>(STORE_PATH, createInitialState, 1500));
  if (Array.isArray(parsed.sections) && parsed.sections.length > 0) {
    const demoById = new Map(DEMO_ROAD_SECTIONS.map((s) => [s.id, s]));
    const mergedSections: RoadSection[] = parsed.sections.map((sec) => {
      const seed = demoById.get(sec.id);
      if (!seed) return sec;
      return {
        ...sec,
        workOrderId:
          sec.workOrderId && !sec.workOrderId.startsWith('WO-DEMO-')
            ? sec.workOrderId
            : seed.workOrderId,
        conditionScore:
          sec.provenance === 'human_verified' ? sec.conditionScore : seed.conditionScore,
        beforePhotoUrl: seed.beforePhotoUrl ?? sec.beforePhotoUrl,
        afterPhotoUrl: seed.afterPhotoUrl ?? sec.afterPhotoUrl,
        pavementType: sec.pavementType !== undefined ? sec.pavementType : seed.pavementType,
        dlpMonths: seed.dlpMonths ?? sec.dlpMonths,
        dlpCompletionDate: seed.dlpCompletionDate ?? sec.dlpCompletionDate,
        responsibleOfficerRole: sec.responsibleOfficerRole ?? seed.responsibleOfficerRole,
      };
    });
    for (const seed of DEMO_ROAD_SECTIONS) {
      if (!mergedSections.some((s) => s.id === seed.id)) {
        mergedSections.push(structuredClone(seed));
      }
    }
    const existingContractors = Array.isArray(parsed.contractors)
      ? [...parsed.contractors]
      : structuredClone(DEMO_CONTRACTORS);
    for (const seedC of DEMO_CONTRACTORS) {
      if (!existingContractors.some((c) => c.id === seedC.id)) {
        existingContractors.push(structuredClone(seedC));
      }
    }
    return {
      sections: mergedSections,
      repairs: Array.isArray(parsed.repairs) ? parsed.repairs : structuredClone(DEMO_REPAIR_RECORDS),
      investigations: Array.isArray(parsed.investigations)
        ? parsed.investigations
        : structuredClone(DEMO_RECURRENCE_INVESTIGATIONS),
      contractors: existingContractors,
    };
  }
  const initial = createInitialState();
  await saveRoadtraceState(initial);
  return initial;
}

async function saveRoadtraceState(state: RoadtraceState): Promise<void> {
  await writeJsonAtomic(STORE_PATH, state);
  if (isSupabaseConfigured()) {
    await sbSaveRoadtraceState(state);
  }
}

export async function reportRecurrenceOnSection(params: {
  roadSectionId: string;
  description: string;
  currentPhotoUrl?: string | null;
}): Promise<{ investigation: RecurrenceInvestigation; section: RoadSection } | null> {
  return withFileLock(STORE_PATH, async () => {
  const state = await getRoadtraceState();
  const section = state.sections.find((s) => s.id === params.roadSectionId);
  if (!section) return null;

  const prevRepair = state.repairs.find((r) => r.roadSectionId === section.id);
  const prevMs = section.lastRepairDate ? Date.parse(section.lastRepairDate) : Date.now() - 86400_000 * 60;
  const daysSince = Math.max(1, Math.round((Date.now() - prevMs) / 86400_000));

  const investigation: RecurrenceInvestigation = {
    id: `INV-${Date.now().toString().slice(-5)}`,
    roadSectionId: section.id,
    previousRepairId: prevRepair?.id ?? 'RPR-PRIOR',
    newReportId: `REP-REC-${Date.now().toString().slice(-5)}`,
    workOrderId: section.workOrderId,
    contractorId: section.contractorId,
    detectedAtIso: new Date().toISOString(),
    daysSincePreviousRepair: daysSince,
    previousPhotoUrl: section.afterPhotoUrl ?? section.beforePhotoUrl,
    currentPhotoUrl: params.currentPhotoUrl ?? section.beforePhotoUrl,
    suspectedCauses: [
      `Citizen recurrence note (unconfirmed): ${params.description.slice(0, 140)}`,
    ],
    confirmedFindings: [],
    status: 'open_inspection_recommended',
    operatorRecommendation: `Possible recurring defect reported ${daysSince} days after previous repair on ${section.id}. Authorised site inspection recommended before approving another patch.`,
    provenance: 'citizen_submitted',
  };

  section.recurringDefectsCount += 1;
  section.currentStatus = 'inspection_pending';
  state.investigations = [investigation, ...state.investigations];
  await saveRoadtraceState(state);
  return { investigation, section };
  });
}

export async function submitContractorResponse(params: {
  contractorId: string;
  submittedBy: string;
  message: string;
  type: ContractorDisputeEntry['type'];
}): Promise<ContractorRecord | null> {
  return withFileLock(STORE_PATH, async () => {
  const state = await getRoadtraceState();
  const contractor = state.contractors.find((c) => c.id === params.contractorId);
  if (!contractor) return null;

  const entry: ContractorDisputeEntry = {
    id: `RESP-${Date.now().toString().slice(-5)}`,
    timestampIso: new Date().toISOString(),
    submittedBy: params.submittedBy,
    message: params.message,
    type: params.type,
    resolutionStatus: 'under_review',
  };
  contractor.contractorResponses = [entry, ...contractor.contractorResponses];
  await saveRoadtraceState(state);
  return contractor;
  });
}

export async function adminUpdateRoadtraceFinding(params: {
  roadSectionId: string;
  stage?: RepairLifecycleStage;
  findingNote?: string;
  workOrderId?: string;
  contractorId?: string;
  afterPhotoUrl?: string | null;
  investigationId?: string;
  investigationStatus?: RecurrenceInvestigation['status'];
}): Promise<RoadtraceState | null> {
  return withFileLock(STORE_PATH, async () => {
  const state = await getRoadtraceState();
  const section = state.sections.find((s) => s.id === params.roadSectionId);
  if (!section) return null;

  if (params.stage) section.currentStatus = params.stage;
  if (params.workOrderId) section.workOrderId = params.workOrderId;
  if (params.contractorId) section.contractorId = params.contractorId;
  if (params.afterPhotoUrl) {
    section.afterPhotoUrl = params.afterPhotoUrl;
    section.afterPhotoDate = new Date().toISOString().slice(0, 10);
  }
  if (params.findingNote) {
    section.confirmedInspectionFindings = [
      `${new Date().toISOString().slice(0, 10)}: ${params.findingNote}`,
      ...section.confirmedInspectionFindings,
    ];
    section.verifiedRecordCount += 1;
    section.provenance = 'human_verified';
  }
  if (params.stage === 'verified_resolved' || params.stage === 'monitoring') {
    section.conditionScore = Math.min(95, section.conditionScore + 12);
    section.resolutionQualityScore = Math.min(96, section.resolutionQualityScore + 10);
    section.lastRepairDate = new Date().toISOString().slice(0, 10);
  }
  if (params.investigationId) {
    const inv = state.investigations.find((i) => i.id === params.investigationId);
    if (inv) {
      if (params.investigationStatus) inv.status = params.investigationStatus;
      if (params.findingNote) {
        inv.confirmedFindings = [params.findingNote, ...inv.confirmedFindings];
        inv.provenance = 'human_verified';
      }
    }
  }

  await saveRoadtraceState(state);
  return state;
  });
}
