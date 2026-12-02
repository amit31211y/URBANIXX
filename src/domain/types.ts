/**
 * Core domain types for DAVANGERE ONE — 3D Digital Twin & Civic Intelligence Platform.
 * Pure TypeScript — no framework, UI, or database dependencies.
 */

export type Locale = 'en' | 'kn' | 'hi';

export type CityAiMode = 'normal' | 'smart_ai';

export type MapVisualMode = 'game3d' | 'night3d' | 'satellite' | 'daylight3d' | 'flat2d';

export type QualityTier = 'high' | 'balanced' | 'performance';

export type DataStatusLabel =
  | 'LIVE'
  | 'VERIFIED'
  | 'MANUALLY_UPDATED'
  | 'CITIZEN_SUBMITTED'
  | 'CACHED'
  | 'STALE'
  | 'UNAVAILABLE'
  | 'DEMO_SIMULATED';

export type VerificationStatus = 'unverified' | 'verified' | 'rejected';

export type ConfidenceLevel = 'low' | 'medium' | 'high';

export type LngLat = [number, number]; // [longitude, latitude] in WGS84 (EPSG:4326)

export interface CorridorNode {
  id: string;
  name: string;
  knName: string;
  hiName: string;
  type: 'bus_stop' | 'junction' | 'hospital' | 'landmark';
  coordinate: LngLat;
  busStopId?: string;
}

export interface RoadSegment {
  id: string;
  name: string;
  fromNodeId: string;
  toNodeId: string;
  coordinates: LngLat[];
  lengthMeters: number;
  surveyed: boolean;
  hasFootpath: boolean | null;
  hasRamp: boolean | null;
  hasSafeCrossing: boolean | null;
  hasObstruction: boolean | null;
  hasShade: boolean | null;
  hasLighting: boolean | null;
  surfaceNote: string;
  barrierNotes: string[];
  verifiedAt: string | null;
  verificationStatus: VerificationStatus;
  confidence: ConfidenceLevel;
  sourceName: string;
  isDemo: boolean;
}

export interface BusStopPassport {
  id: string;
  nodeId: string;
  name: string;
  knName: string;
  hiName: string;
  corridor: string;
  coordinate: LngLat;
  routeIds: string[];
  hasShelter: boolean | null;
  hasShade: boolean | null;
  hasSeating: boolean | null;
  hasLighting: boolean | null;
  hasFootpathToStop: boolean | null;
  hasRamp: boolean | null;
  hasSafeCrossing: boolean | null;
  surveyedAt: string | null;
  notes: string;
  statusLabel: DataStatusLabel;
  isDemo: boolean;
}

export interface BusRoute {
  id: string;
  routeNumber: string;
  name: string;
  origin: string;
  destination: string;
  color: string;
  fareInrRange: string;
  stopIds: string[];
  coordinates: LngLat[];
  timetableConfirmed: boolean;
  approximateFrequencyNote: string;
  sourceName: string;
  isDemo: boolean;
}

export interface BusStopProgress {
  stopId: string;
  stopName: string;
  coordinate: LngLat;
  distanceFromStartMeters: number;
  passed: boolean;
  isCurrent: boolean;
  isNext: boolean;
}

export type BusMotionState = 'moving' | 'approaching_stop' | 'dwelling_at_stop';

export interface BusVehicleState {
  vehicleId: string;
  busNumber: string;
  routeId: string;
  routeNumber: string;
  routeName: string;
  origin: string;
  destination: string;
  fareInrRange: string;
  direction: 'outbound' | 'inbound';
  coordinate: LngLat;
  trailCoordinates: LngLat[];
  headingDeg: number;
  speedKmh: number | null;
  motionState: BusMotionState;
  currentStopName: string | null;
  nextStopId: string | null;
  nextStopName: string | null;
  progressRatio: number; // 0..1 along the route polyline
  stopTimeline: BusStopProgress[];
  lastUpdateIso: string;
  statusLabel: DataStatusLabel;
  isDemo: boolean;
}

export interface BusPositionProvider {
  readonly providerName: string;
  readonly isAuthorisedLive: boolean;
  readonly statusLabel: DataStatusLabel;
  getVehicles(simulationSeconds: number): BusVehicleState[];
}

export type ReportStatus =
  | 'submitted'
  | 'under_review'
  | 'verified'
  | 'in_progress'
  | 'resolved'
  | 'rejected';

export type IssueCategory =
  | 'broken_footpath'
  | 'missing_crossing'
  | 'bus_stop_damage'
  | 'drainage_flooding'
  | 'streetlight_out'
  | 'road_pothole'
  | 'obstruction'
  | 'public_notice';

export interface PriorityInputs {
  severity: number;
  pedestrianImpact: number;
  safetyRisk: number;
  repeatHistory: number;
  locationImportance: number;
}

export interface PriorityFactorBreakdown {
  key: keyof PriorityInputs;
  input: number;
  weight: number;
  contribution: number;
}

export interface PriorityScoreResult {
  score: number;
  level: 'low' | 'medium' | 'high' | 'critical';
  breakdown: PriorityFactorBreakdown[];
  effectiveScore: number;
  overrideScore: number | null;
  overrideReason: string | null;
}

export interface CommunityComment {
  id: string;
  authorLabel: string;
  text: string;
  language: Locale;
  createdAt: string;
  isDemo: boolean;
}

export interface RepairEvidence {
  beforeDate: string;
  afterDate: string;
  beforeSummary: string;
  afterSummary: string;
  verifiedBy: string;
  walkabilityDelta: string;
  afterPhotoDataUrl?: string | null;
  isDemo: boolean;
}

export interface IndianRoadAiAssessment {
  predictedCategory: IssueCategory;
  detectedDefectLabel: string;
  severityBand: 'low' | 'moderate' | 'high' | 'critical';
  ircComplianceRisk: boolean;
  suggestedDepartment: string;
  suggestedSlaHours: number;
  confidencePct: number;
  modelDisclosure: string;
  signals: string[];
}

export interface GarbageVulnerablePoint {
  id: string;
  name: string;
  wardNumber: number;
  wardName: string;
  coordinate: LngLat;
  drainageBlockRisk: 'high' | 'medium' | 'low';
  recurrenceCount: number;
  status: 'active_hotspot' | 'scheduled_clearance' | 'cleared_verified';
  segregationGapNote: string;
  lastReportedIso: string;
  lastClearedIso: string | null;
  isDemo: boolean;
}

export interface ReportAiVerification {
  score: number; // 0..100 authenticity confidence
  verdict: 'verified_authentic' | 'needs_review' | 'flagged_prank';
  mediaChecked: 'none' | 'photo' | 'video';
  mediaQualityNote: string;
  reasons: string[];
  checkedAt: string;
}

export interface CivicReport {
  id: string;
  title: string;
  description: string;
  category: IssueCategory;
  locationLabel: string;
  corridor: string;
  coordinate: LngLat;
  status: ReportStatus;
  priorityInputs: PriorityInputs;
  overrideScore: number | null;
  overrideReason: string | null;
  confirmations: number;
  /** Server-side voter tokens enforcing strict 1-confirmation-per-person (stripped from public API output). */
  confirmedVoterIds?: string[];
  /** Server-side voter tokens for repair-worked feedback (stripped from public API output). */
  repairVoterIds?: string[];
  /** Computed per-request flag telling the client whether the current citizen already confirmed this report. */
  confirmedByMe?: boolean;
  followers: number;
  comments: CommunityComment[];
  repairEvidence: RepairEvidence | null;
  photoDataUrl: string | null;
  videoDataUrl?: string | null;
  mediaType?: 'none' | 'photo' | 'video';
  aiVerification?: ReportAiVerification | null;
  indianRoadAi?: IndianRoadAiAssessment | null;
  assignedDepartment?: string;
  slaHours?: number;
  slaDeadlineIso?: string;
  wardNumber?: number;
  cagReference?: string | null;
  citizenRepairConfirmed?: boolean;
  citizenRepairConfirmedAt?: string | null;
  reopenedCount?: number;
  linkedSegmentId?: string | null;
  isAuthorityNotice?: boolean;
  authorityRefId?: string | null;
  language: Locale;
  createdAt: string;
  updatedAt: string;
  statusLabel: DataStatusLabel;
  isDemo: boolean;
}

export type LostItemCategory = 'documents' | 'electronics' | 'bag' | 'keys' | 'other';

export interface LostFoundItem {
  id: string;
  itemType: 'lost' | 'found';
  category: LostItemCategory;
  title: string;
  routeOrStop: string;
  busNumber?: string | null;
  approximateTime: string;
  publicDescription: string;
  imageUrl?: string | null;
  foundInsideBus?: boolean;
  reportedToAuthority?: boolean;
  authorityRefId?: string | null;
  /** Private verification hint stored server-side; never exposed raw in public cards */
  verificationStatus: 'open' | 'matched_pending_verification' | 'returned';
  contactChannelLabel: string;
  createdAt: string;
  isDemo: boolean;
}

export interface EmergencyContact {
  id: string;
  name: string;
  knName: string;
  hiName: string;
  type:
    | 'ambulance'
    | 'police'
    | 'fire'
    | 'women_child'
    | 'disaster_power'
    | 'hospital'
    | 'civic_helpline';
  phone: string | null;
  address: string;
  coordinate: LngLat;
  sourceName: string;
  lastVerifiedDate: string;
  note: string;
  statusLabel: DataStatusLabel;
}
