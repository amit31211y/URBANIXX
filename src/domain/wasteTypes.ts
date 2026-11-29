/**
 * Domain Types for WASTE RADAR (Smart Municipal Waste Collection Tracking)
 * and BESCOM & Utility Outage Hub (Electricity + Internet/Fiber Maintenance).
 *
 * Pure TypeScript — zero UI, database, or framework dependencies.
 */

import type { DataStatusLabel, LngLat } from './types';

export type WasteVehicleRole = 'door_to_door_tipper' | 'secondary_compactor';

export type WasteOperationalStatus =
  | 'scheduled'
  | 'active'
  | 'approaching'
  | 'delayed'
  | 'breakdown'
  | 'replacement_dispatched'
  | 'completed';

/**
 * Strict 5-state collection verification:
 * NEVER marks a household as served simply because a vehicle passed nearby.
 */
export type CollectionVerificationState =
  | 'unverified'
  | 'passed_locality'
  | 'stopped_at_street'
  | 'worker_confirmed'
  | 'household_confirmed';

export type WasteDataMode = 'live' | 'demo' | 'schedule_only';

export interface WasteWardStreet {
  id: string;
  wardNumber: number;
  wardName: string;
  locality: string;
  streetName: string;
  assignedVehicleId: string;
  routeId: string;
  coordinate: LngLat;
  /** Standard scheduled collection start window (24h HH:MM) */
  scheduledWindowStart: string;
  scheduledWindowEnd: string;
  wetWasteDays: string;
  dryWasteDays: string;
  sanitaryWasteDays: string;
  historicalAvgDwellMin: number;
  /** Fraction (0..1) along the assigned route where this street lies */
  routeProgressMark: number;
}

export interface WasteVehicleSeed {
  vehicleId: string;
  regNumber: string;
  role: WasteVehicleRole;
  serviceLabel: string;
  wardNumbers: number[];
  localityCoverage: string;
  routeId: string;
  routeName: string;
  destinationFacility: string;
  routeCoordinates: LngLat[];
  initialProgressRatio: number;
  cruiseSpeedKmh: number;
  operationalStatus: WasteOperationalStatus;
  historicalReliabilityPct: number;
  isDemo: true;
}

export interface WasteStopEvent {
  streetId: string;
  streetName: string;
  status: CollectionVerificationState;
  updatedIso: string | null;
}

export interface WasteVehicleState {
  vehicleId: string;
  regNumber: string;
  role: WasteVehicleRole;
  serviceLabel: string;
  wardNumbers: number[];
  localityCoverage: string;
  routeId: string;
  routeName: string;
  destinationFacility: string;
  coordinate: LngLat;
  headingDeg: number;
  speedKmh: number;
  direction: 'outbound' | 'inbound';
  progressRatio: number; // 0..1
  routeCoordinates: LngLat[];
  operationalStatus: WasteOperationalStatus;
  verificationState: CollectionVerificationState;
  lastGpsIso: string;
  gpsAgeSeconds: number;
  isStaleGps: boolean;
  routeDeviationMeters: number;
  observedStopDurationMin: number;
  historicalReliabilityPct: number;
  stopEvents: WasteStopEvent[];
  statusLabel: DataStatusLabel;
  isDemo: boolean;
}

export interface WasteEtaFactor {
  label: string;
  impactMinutes: number;
  detail: string;
}

export interface WasteEtaPrediction {
  available: boolean;
  mode: 'gps_baseline' | 'schedule_fallback';
  modelStageLabel: string;
  predictedWindowStart: string;
  predictedWindowEnd: string;
  etaMinLow: number;
  etaMinHigh: number;
  distanceMeters: number;
  confidence: 'high' | 'medium' | 'low';
  lastUpdatedIso: string;
  delayReasons: string[];
  factors: WasteEtaFactor[];
  approachingLocality: boolean;
  alreadyPassed: boolean;
}

export interface WasteNotificationPrefs {
  enteringLocality: boolean;
  etaWithin15Min: boolean;
  approachingStreet: boolean;
  collectionConfirmed: boolean;
  serviceDelayed: boolean;
  breakdownReplacement: boolean;
  browserPushEnabled: boolean;
}

export interface WasteNotificationItem {
  id: string;
  eventKey: string;
  title: string;
  body: string;
  severity: 'info' | 'success' | 'warning';
  createdIso: string;
  isDemo: boolean;
}

export interface MissedCollectionTicket {
  id: string;
  streetId: string;
  wardNumber: number;
  locality: string;
  streetName: string;
  assignedVehicleReg: string;
  notes: string;
  photoDataUrl: string | null;
  status: 'reported' | 'dispatched' | 'resolved';
  linkedCityPulseReportId: string | null;
  dateKey: string; // YYYY-MM-DD for anti-duplicate guard
  createdAt: string;
  updatedAt: string;
  isDemo: boolean;
}

export interface WasteHistoricalValidationRecord {
  date: string;
  wardNumber: number;
  predictedMin: number;
  actualMin: number;
  completedOnTime: boolean;
}

export interface WasteOpsOverrideState {
  vehicleBreakdowns: Record<string, 'breakdown' | 'replacement_dispatched' | 'active'>;
  workerConfirmations: Record<string, { confirmedIso: string; confirmedByRole: string }>;
  householdConfirmations: Record<string, { confirmedIso: string }>;
}

export type UtilityServiceType = 'bescom_power' | 'internet_fiber';

export type UtilityNoticeStatus =
  | 'scheduled'
  | 'under_maintenance'
  | 'fault_restoring'
  | 'restored';

export interface UtilityOutageNotice {
  id: string;
  serviceType: UtilityServiceType;
  authorityName: string;
  feederOrProvider: string;
  title: string;
  affectedAreas: string[];
  wardNumbers: number[];
  reason: string;
  startTimeIso: string;
  expectedFixTimeIso: string;
  expectedFixLabel: string;
  status: UtilityNoticeStatus;
  helpline: string;
  coordinate: LngLat;
  stillDownReports: number;
  officialRefId: string;
  updatedAt: string;
  statusLabel: DataStatusLabel;
  isDemo: boolean;
}

export interface MapLayerVisibility {
  buses: boolean;
  wasteVehicles: boolean;
  ambulances: boolean;
  busStops: boolean;
  hospitals: boolean;
  civicIssues: boolean;
}
