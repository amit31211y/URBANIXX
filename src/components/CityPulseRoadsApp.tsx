'use client';
/* eslint-disable @next/next/no-img-element */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Award,
  CalendarClock,
  Camera,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Crosshair,
  Download,
  History,
  MapPin,
  Medal,
  Plus,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  ThumbsUp,
  X,
  XCircle,
} from 'lucide-react';
import {
  getJudgeChallengePreset,
  runFiveGateAiVerification,
  type FiveGateImageSignals,
  type FiveGateVerdict,
} from '@/domain/fiveGateAiVerifier';
import { calculatePriorityScore } from '@/domain/priorityScore';
import {
  computeContractorPerformanceIndex,
  computeRoadReliabilityIndex,
  DEMO_CONTRACTORS,
  DEMO_RECURRENCE_INVESTIGATIONS,
  DEMO_ROAD_SECTIONS,
  generateEarlyWarnings,
  type ContractorRecord,
  type RecurrenceInvestigation,
  type RoadSection,
} from '@/domain/roadtraceEngine';
import {
  classifyIrc82Severity,
  computeDlpWarrantyStatus,
  findNearestRoadSection,
  normalizeDefectBoundingBox,
  type DefectBoundingBox,
  type IrcSeverityAssessment,
  type NearestRoadLookup,
} from '@/domain/roadSeverityEngine';
import type { SceneIdentificationResult } from '@/app/api/ai-verify/route';
import { ComplaintDossierCard } from '@/components/ComplaintDossierCard';
import { CityPulseIssueRadarMap } from '@/components/CityPulseIssueRadarMap';
import { DavangereContractWatchPanel } from '@/components/DavangereContractWatchPanel';
import {
  LiveGeoCameraModal,
  type LiveGeoCameraCaptureResult,
} from '@/components/LiveGeoCameraModal';
import { WardAnalyticsPanel } from '@/components/WardAnalyticsPanel';
import type { GeoTagMetadata } from '@/lib/geoTagPhoto';
import type { CivicReport, IssueCategory, LngLat, Locale } from '@/domain/types';
import { useTheme } from '@/i18n/ThemeContext';
import { getUrbanixCopy, localizeDomainText } from '@/i18n/urbanixUiCopy';

interface CityPulseRoadsAppProps {
  reports: CivicReport[];
  locale: Locale;
  dropPinMode: boolean;
  droppedPin: { coordinate: LngLat; label: string } | null;
  onToggleDropPinMode: (active: boolean) => void;
  onUseCurrentGpsForReport: () => void;
  onSetDroppedPin?: (pin: { coordinate: LngLat; label: string } | null) => void;
  onFocusMap: (coord: LngLat) => void;
  onOpenFull2DIssueMap?: (coord?: LngLat) => void;
  onOpenFullLeaderboard?: () => void;
  onReportCreated: (report: CivicReport) => void;
  onReportUpdated: (report: CivicReport) => void;
  initialTab?: RoadsWorkspaceTab;
  tabRequest?: { tab: RoadsWorkspaceTab; seq: number } | null;
}

type RoadsWorkspaceTab = 'roadtrace' | 'report' | 'leaderboard' | 'track';

interface UploadedPhotoItem {
  id: string;
  name: string;
  dataUrl: string;
  signals: FiveGateImageSignals;
  scene: SceneIdentificationResult | null;
  verdict: FiveGateVerdict | null;
  geoTag?: GeoTagMetadata | null;
}

const CORRIDOR_OPTIONS: Array<{ label: string; coord: LngLat; sectionId: string }> = [
  { label: 'MCC A Block · Ring Road', coord: [75.9144, 14.4552], sectionId: 'RS-DVG-001' },
  { label: 'PB Road · Jayadeva Circle', coord: [75.9212, 14.4633], sectionId: 'RS-DVG-002' },
  { label: 'Shamanur Road · BIET Frontage', coord: [75.9022, 14.4426], sectionId: 'RS-DVG-003' },
  { label: 'AVK College Road · PJ Extension', coord: [75.9154, 14.4581], sectionId: 'RS-DVG-004' },
  { label: 'Hadadi Road · SS Layout Link', coord: [75.9112, 14.4465], sectionId: 'RS-DVG-005' },
  { label: 'Mandipet & Ashoka Road · Smart Corridor', coord: [75.9255, 14.4678], sectionId: 'RS-DVG-006' },
  { label: 'Kundavada Lake Perimeter · Ring Road', coord: [75.8958, 14.4518], sectionId: 'RS-DVG-007' },
  { label: 'NH-48 Davangere Bypass · Harihar Service Lane', coord: [75.9082, 14.4815], sectionId: 'RS-DVG-008' },
];

function computeDaysSinceDate(dateStr: string | null): number | null {
  if (!dateStr) return null;
  const ms = Date.parse(dateStr);
  if (Number.isNaN(ms)) return null;
  return Math.max(1, Math.round((Date.now() - ms) / 86_400_000));
}

async function analyzeImageLocal(
  file: File,
  captureSource: 'live_camera' | 'gallery_upload' = 'gallery_upload'
): Promise<{ signals: FiveGateImageSignals; previewDataUrl: string }> {
  const bitmap = await createImageBitmap(file);
  const w = Math.min(640, bitmap.width);
  const h = Math.max(1, Math.round((bitmap.height / Math.max(1, bitmap.width)) * w));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(bitmap, 0, 0, w, h);

  const imgData = ctx.getImageData(0, 0, w, h).data;
  // Exclude bottom 15% geo-tag watermark strip on live camera captures from pixel defect scoring
  const maxSampleY = captureSource === 'live_camera' ? Math.max(2, Math.floor(h * 0.84)) : h - 1;
  const step = 4;
  let count = 0;
  let sumLum = 0;
  let sumLumSq = 0;
  let edgeAccum = 0;
  let asphaltCount = 0;
  let skinCount = 0;
  let synthCount = 0;
  let darkPocketCount = 0;
  let lowerRoadCount = 0;
  let pocketMinX = w;
  let pocketMaxX = 0;
  let pocketMinY = h;
  let pocketMaxY = 0;

  for (let y = 1; y < maxSampleY; y += step) {
    for (let x = 1; x < w - 1; x += step) {
      const idx = (y * w + x) * 4;
      const r = imgData[idx]!;
      const g = imgData[idx + 1]!;
      const b = imgData[idx + 2]!;
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      sumLum += lum;
      sumLumSq += lum * lum;

      const idxR = (y * w + Math.min(w - 1, x + 1)) * 4;
      const idxD = (Math.min(h - 1, y + 1) * w + x) * 4;
      const lumR =
        0.299 * imgData[idxR]! + 0.587 * imgData[idxR + 1]! + 0.114 * imgData[idxR + 2]!;
      const lumD =
        0.299 * imgData[idxD]! + 0.587 * imgData[idxD + 1]! + 0.114 * imgData[idxD + 2]!;
      edgeAccum += Math.abs(lum - lumR) + Math.abs(lum - lumD);

      const maxC = Math.max(r, g, b);
      const minC = Math.min(r, g, b);
      const sat = maxC === 0 ? 0 : (maxC - minC) / maxC;
      if (sat < 0.26 && lum > 30 && lum < 205) {
        asphaltCount++;
        if (y > h * 0.4) lowerRoadCount++;
      }
      if (r > 95 && g > 40 && b > 20 && maxC - minC > 15 && r > g && r > b && Math.abs(r - g) > 12) {
        skinCount++;
      }
      if (sat > 0.68 && maxC > 170) synthCount++;
      if (y > h * 0.35 && lum < 65 && sat < 0.28) {
        darkPocketCount++;
        if (x < pocketMinX) pocketMinX = x;
        if (x > pocketMaxX) pocketMaxX = x;
        if (y < pocketMinY) pocketMinY = y;
        if (y > pocketMaxY) pocketMaxY = y;
      }
      count++;
    }
  }

  const detectedBox =
    darkPocketCount >= 18 && pocketMaxX > pocketMinX && pocketMaxY > pocketMinY
      ? {
          xPct: Math.round((pocketMinX / Math.max(1, w)) * 100),
          yPct: Math.round((pocketMinY / Math.max(1, h)) * 100),
          wPct: Math.round(((pocketMaxX - pocketMinX) / Math.max(1, w)) * 100),
          hPct: Math.round(((pocketMaxY - pocketMinY) / Math.max(1, h)) * 100),
        }
      : null;

  const meanLum = sumLum / Math.max(1, count);
  const variance = Math.max(0, sumLumSq / Math.max(1, count) - meanLum * meanLum);

  const hc = document.createElement('canvas');
  hc.width = 9;
  hc.height = 8;
  const hctx = hc.getContext('2d')!;
  hctx.drawImage(canvas, 0, 0, 9, 8);
  const hd = hctx.getImageData(0, 0, 9, 8).data;
  let hex = '';
  let nibble = 0;
  let bitCount = 0;
  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 8; col++) {
      const i1 = (row * 9 + col) * 4;
      const i2 = (row * 9 + col + 1) * 4;
      const l1 = 0.299 * hd[i1]! + 0.587 * hd[i1 + 1]! + 0.114 * hd[i1 + 2]!;
      const l2 = 0.299 * hd[i2]! + 0.587 * hd[i2 + 1]! + 0.114 * hd[i2 + 2]!;
      nibble = (nibble << 1) | (l1 > l2 ? 1 : 0);
      bitCount++;
      if (bitCount === 4) {
        hex += nibble.toString(16);
        nibble = 0;
        bitCount = 0;
      }
    }
  }

  return {
    signals: {
      width: bitmap.width,
      height: bitmap.height,
      sharpnessScore: Math.min(100, Math.round((edgeAccum / Math.max(1, count)) * 2.4)),
      meanBrightness: Math.round(meanLum),
      pixelVariance: Math.min(255, Math.round(Math.sqrt(variance))),
      asphaltToneRatio: Number(((asphaltCount + lowerRoadCount * 0.35) / Math.max(1, count)).toFixed(3)),
      skinToneRatio: Number((skinCount / Math.max(1, count)).toFixed(3)),
      syntheticColorRatio: Number((synthCount / Math.max(1, count)).toFixed(3)),
      darkPocketRatio: Number((darkPocketCount / Math.max(1, count)).toFixed(3)),
      dHash: hex,
      captureSource,
      privacyBlurApplied: true,
      fileName: file.name,
      detectedBox,
    },
    previewDataUrl: canvas.toDataURL('image/jpeg', 0.85),
  };
}

export const CityPulseRoadsApp = React.memo(function CityPulseRoadsApp({
  reports,
  locale,
  dropPinMode,
  droppedPin,
  onToggleDropPinMode,
  onUseCurrentGpsForReport,
  onSetDroppedPin,
  onFocusMap,
  onOpenFull2DIssueMap,
  onReportCreated,
  onReportUpdated,
  initialTab = 'roadtrace',
  tabRequest = null,
}: CityPulseRoadsAppProps) {
  const copy = getUrbanixCopy(locale);
  const { isDark } = useTheme();
  const [tab, setTab] = useState<RoadsWorkspaceTab>(initialTab);

  useEffect(() => {
    if (tabRequest?.tab) {
      setTab(tabRequest.tab);
    }
  }, [tabRequest]);
  const [sections, setSections] = useState<RoadSection[]>(DEMO_ROAD_SECTIONS);
  const [investigations, setInvestigations] = useState<RecurrenceInvestigation[]>(
    DEMO_RECURRENCE_INVESTIGATIONS
  );
  const [contractors, setContractors] = useState<ContractorRecord[]>(DEMO_CONTRACTORS);
  const [wardFilter, setWardFilter] = useState<string>('all');
  const [roadTypeFilter, setRoadTypeFilter] = useState<string>('all');
  const [recurrenceDraft, setRecurrenceDraft] = useState<Record<string, string>>({});
  const [recurrenceNotice, setRecurrenceNotice] = useState<string | null>(null);
  const [disputeDraft, setDisputeDraft] = useState<Record<string, string>>({});
  const [selectedContractorId, setSelectedContractorId] = useState<string | null>(null);
  const [leaderboardMode, setLeaderboardMode] = useState<'contractors' | 'contracts' | 'roads'>(
    'contractors'
  );
  const [confirmedReportIds, setConfirmedReportIds] = useState<Set<string>>(() => {
    const set = new Set<string>(reports.filter((r) => r.confirmedByMe).map((r) => r.id));
    if (typeof window !== 'undefined') {
      try {
        const stored = JSON.parse(window.localStorage.getItem('urx_confirmed_reports_v1') || '[]');
        if (Array.isArray(stored)) stored.forEach((id: string) => set.add(id));
      } catch {
        // ignore storage errors
      }
    }
    return set;
  });
  const [busyConfirmId, setBusyConfirmId] = useState<string | null>(null);
  const [confirmLimitNote, setConfirmLimitNote] = useState<string | null>(null);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [privacyConsent, setPrivacyConsent] = useState(false);
  const [busyRepairFeedbackId, setBusyRepairFeedbackId] = useState<string | null>(null);
  const [category, setCategory] = useState<IssueCategory>('road_pothole');
  const [corridorIdx, setCorridorIdx] = useState(0);
  const [uploadedPhotos, setUploadedPhotos] = useState<UploadedPhotoItem[]>([]);
  const [cameraModalOpen, setCameraModalOpen] = useState(false);
  const [aiBusy, setAiBusy] = useState(false);
  const [visionProviderNote, setVisionProviderNote] = useState<string | null>(null);
  const [showSampleTester, setShowSampleTester] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitBanner, setSubmitBanner] = useState<string | null>(null);
  const [showDossierPreview, setShowDossierPreview] = useState(false);
  const [lastFiledDossier, setLastFiledDossier] = useState<{
    complaintId: string;
    title: string;
    description: string;
    coordinate: LngLat;
    locationLabel: string;
    photoUrl: string | null;
    photoCount: number;
    ircSeverity: IrcSeverityAssessment;
    boundingBox: DefectBoundingBox | null;
    roadLookup: NearestRoadLookup | null;
  } | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const loadRoadtrace = useCallback(async () => {
    try {
      const res = await fetch('/api/roadtrace');
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.sections)) setSections(data.sections);
        if (Array.isArray(data.investigations)) setInvestigations(data.investigations);
        if (Array.isArray(data.contractors)) setContractors(data.contractors);
      }
    } catch {
      // keep demo seed
    }
  }, []);

  useEffect(() => {
    loadRoadtrace();
  }, [loadRoadtrace]);

  // Hydrate server-verified confirmations (`confirmedByMe`) whenever reports load
  useEffect(() => {
    const serverConfirmed = reports.filter((r) => r.confirmedByMe).map((r) => r.id);
    if (serverConfirmed.length === 0) return;
    setConfirmedReportIds((prev) => {
      let changed = false;
      const next = new Set(prev);
      for (const id of serverConfirmed) {
        if (!next.has(id)) {
          next.add(id);
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [reports]);

  const handleToggleConfirmReport = useCallback(
    async (reportId: string, serverConfirmedByMe?: boolean) => {
      if (busyConfirmId === reportId) return;
      const alreadyConfirmed = confirmedReportIds.has(reportId) || Boolean(serverConfirmedByMe);
      setBusyConfirmId(reportId);
      setConfirmLimitNote(null);
      try {
        const res = await fetch(`/api/reports/${reportId}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: alreadyConfirmed ? 'unconfirm' : 'confirm' }),
        });
        const data = (await res.json()) as {
          report?: CivicReport;
          confirmedByMe?: boolean;
          alreadyConfirmed?: boolean;
          error?: string;
        };
        if (data.report) onReportUpdated(data.report);
        if (res.status === 409) {
          setConfirmLimitNote(data.error ?? copy.cpOneLikeLimitNote);
        }
        if (res.ok || res.status === 409) {
          setConfirmedReportIds((prev) => {
            const next = new Set(prev);
            if (res.status === 409 || data.confirmedByMe) next.add(reportId);
            else next.delete(reportId);
            try {
              window.localStorage.setItem(
                'urx_confirmed_reports_v1',
                JSON.stringify(Array.from(next))
              );
            } catch {
              // ignore
            }
            return next;
          });
        }
      } finally {
        setBusyConfirmId(null);
      }
    },
    [busyConfirmId, confirmedReportIds, copy.cpOneLikeLimitNote, onReportUpdated]
  );

  const handleReportUnderWarranty = useCallback(
    (section: RoadSection) => {
      const idx = CORRIDOR_OPTIONS.findIndex((c) => c.sectionId === section.id);
      if (idx >= 0) setCorridorIdx(idx);
      onToggleDropPinMode(false);
      onFocusMap(section.coordinate);
      setTitle(`Defect on ${section.name} (Active DLP Warranty Check)`);
      setShowDossierPreview(true);
      setTab('report');
    },
    [onFocusMap, onToggleDropPinMode]
  );

  useEffect(() => {
    if (tab !== 'report' && dropPinMode) {
      onToggleDropPinMode(false);
    }
  }, [dropPinMode, onToggleDropPinMode, tab]);

  const filteredSections = useMemo(
    () =>
      sections.filter((s) => {
        if (wardFilter !== 'all' && String(s.wardNumber) !== wardFilter) return false;
        if (roadTypeFilter !== 'all' && s.roadType !== roadTypeFilter) return false;
        return true;
      }),
    [roadTypeFilter, sections, wardFilter]
  );

  const rankedRoadSections = useMemo(() => {
    return [...sections]
      .map((s) => ({ section: s, rri: computeRoadReliabilityIndex(s) }))
      .sort((a, b) => (b.rri.score ?? -1) - (a.rri.score ?? -1));
  }, [sections]);

  const rankedContractors = useMemo(() => {
    return [...contractors]
      .map((c) => ({ contractor: c, cpi: computeContractorPerformanceIndex(c) }))
      .sort((a, b) => (b.cpi.score ?? -1) - (a.cpi.score ?? -1));
  }, [contractors]);

  const selectedContractor = useMemo(
    () => contractors.find((c) => c.id === selectedContractorId) ?? null,
    [contractors, selectedContractorId]
  );

  const earlyWarnings = useMemo(() => generateEarlyWarnings(sections), [sections]);

  const activeCorridor = CORRIDOR_OPTIONS[corridorIdx] ?? CORRIDOR_OPTIONS[0]!;
  const effectiveReportCoord: LngLat = droppedPin?.coordinate ?? activeCorridor.coord;
  const effectiveReportLocationLabel: string = droppedPin?.label ?? activeCorridor.label;

  const nearestRoadLookup = useMemo(
    () => findNearestRoadSection(effectiveReportCoord, sections, contractors),
    [contractors, effectiveReportCoord, sections]
  );

  const primaryVerifiedPhoto = useMemo(() => {
    for (let i = uploadedPhotos.length - 1; i >= 0; i -= 1) {
      const ph = uploadedPhotos[i]!;
      const blocked = ph.scene?.prankOrFakeFlag || ph.verdict?.overallAction === 'hard_reject';
      if (!blocked) return ph;
    }
    return null;
  }, [uploadedPhotos]);

  const liveIrcSeverity = useMemo<IrcSeverityAssessment>(() => {
    if (primaryVerifiedPhoto?.scene?.ircSeverity) {
      return primaryVerifiedPhoto.scene.ircSeverity;
    }
    return classifyIrc82Severity({
      darkPocketRatio: primaryVerifiedPhoto?.signals.darkPocketRatio ?? 0.09,
      seriousnessScore: primaryVerifiedPhoto?.scene?.seriousnessScore ?? 72,
    });
  }, [primaryVerifiedPhoto]);

  const liveBoundingBox = useMemo<DefectBoundingBox | null>(() => {
    if (!primaryVerifiedPhoto) return null;
    if (primaryVerifiedPhoto.scene?.boundingBox) {
      return primaryVerifiedPhoto.scene.boundingBox;
    }
    return normalizeDefectBoundingBox({
      rawBox: primaryVerifiedPhoto.signals.detectedBox ?? null,
      severity: liveIrcSeverity.tier,
    });
  }, [liveIrcSeverity.tier, primaryVerifiedPhoto]);

  const verifySinglePhoto = async (
    signals: FiveGateImageSignals,
    dataUrl: string,
    fileName: string,
    coordOverride?: LngLat,
    labelOverride?: string,
    geoTag?: GeoTagMetadata | null
  ): Promise<UploadedPhotoItem> => {
    const useCoord = coordOverride ?? effectiveReportCoord;
    const useLabel = labelOverride ?? effectiveReportLocationLabel;
    const safeTitle = title.trim() || 'Citizen field road defect photo';
    const safeDesc = description.trim() || 'Submitted via URBANIX CityPulse field report';

    try {
      const res = await fetch('/api/ai-verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: safeTitle,
          description: safeDesc,
          selectedCategory: category,
          corridor: useLabel,
          coordinate: useCoord,
          imageSignals: signals,
          photoDataUrl: dataUrl,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.configuredVisionModel) setVisionProviderNote(data.configuredVisionModel);
        return {
          id: `ph-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          name: fileName,
          dataUrl,
          signals,
          verdict: data.verdict,
          scene: data.sceneIdentification,
          geoTag: geoTag ?? null,
        };
      }
    } catch {
      // fallback
    }
    const localVerdict = runFiveGateAiVerification({
      title: safeTitle,
      description: safeDesc,
      selectedCategory: category,
      corridor: useLabel,
      coordinate: useCoord,
      imageSignals: signals,
    });
    return {
      id: `ph-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: fileName,
      dataUrl,
      signals,
      verdict: localVerdict,
      scene: null,
      geoTag: geoTag ?? null,
    };
  };

  const handleMultiFileUpload = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setAiBusy(true);
    setSubmitBanner(null);
    const nextItems: UploadedPhotoItem[] = [];
    for (const file of Array.from(files).slice(0, 5)) {
      const { signals, previewDataUrl } = await analyzeImageLocal(file, 'gallery_upload');
      const verified = await verifySinglePhoto(signals, previewDataUrl, file.name);
      nextItems.push(verified);
    }
    setUploadedPhotos((prev) => [...prev, ...nextItems].slice(0, 6));
    setAiBusy(false);
  };

  const handleLiveGeoPhotoCaptured = async (result: LiveGeoCameraCaptureResult) => {
    setCameraModalOpen(false);
    setAiBusy(true);
    setSubmitBanner(null);

    // Automatically pin the report location to the exact captured GPS coordinates
    onToggleDropPinMode(false);
    onSetDroppedPin?.({
      coordinate: result.meta.coordinate,
      label: result.meta.wardLabel,
    });
    onFocusMap(result.meta.coordinate);

    try {
      const { signals } = await analyzeImageLocal(result.file, 'live_camera');
      const verified = await verifySinglePhoto(
        signals,
        result.dataUrl,
        result.file.name,
        result.meta.coordinate,
        result.meta.wardLabel,
        result.meta
      );
      setUploadedPhotos((prev) => [...prev, verified].slice(0, 6));
    } finally {
      setAiBusy(false);
    }
  };

  const handleRunOptionalSample = async (scenario: 'real_pothole' | 'fool_selfie') => {
    setAiBusy(true);
    try {
      const preset = getJudgeChallengePreset(scenario);
      const res = await fetch('/api/ai-verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ testScenario: scenario }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.configuredVisionModel) setVisionProviderNote(data.configuredVisionModel);
        setUploadedPhotos([
          {
            id: `sample-${Date.now()}`,
            name: scenario === 'real_pothole' ? 'sample-road-pothole.jpg' : 'sample-selfie-test.jpg',
            dataUrl:
              scenario === 'real_pothole'
                ? '/real-media/roadtrace/pb-road-before.jpg'
                : '/real-media/landmarks/benne-dosa.jpg',
            signals: preset.imageSignals!,
            verdict: data.verdict,
            scene: data.sceneIdentification,
          },
        ]);
      }
    } finally {
      setAiBusy(false);
    }
  };

  const hasBlockedPrankPhoto = uploadedPhotos.some(
    (p) => p.scene?.prankOrFakeFlag || p.verdict?.overallAction === 'hard_reject'
  );

  const handleCreateReport = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    const cleanDescription = description.trim();
    if (!cleanTitle || !cleanDescription) {
      setSubmitBanner('Please enter an issue title and description before submitting.');
      return;
    }
    if (hasBlockedPrankPhoto) {
      setSubmitBanner('Remove flagged non-road photos before submitting.');
      return;
    }
    if (!privacyConsent) {
      setSubmitBanner('Please accept the DPDP privacy & 90-day media retention notice before submitting.');
      return;
    }
    setSubmitting(true);
    setSubmitBanner(null);
    try {
      const primaryPhoto = uploadedPhotos[0]?.dataUrl ?? null;
      const geoTaggedCount = uploadedPhotos.filter((p) => Boolean(p.geoTag)).length;
      const res = await fetch('/api/reports', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: cleanTitle,
          description: `${cleanDescription} [${uploadedPhotos.length} photo(s)${geoTaggedCount > 0 ? ' • Auto Geo-Tagged' : ''}]`,
          category,
          corridor: effectiveReportLocationLabel,
          coordinate: effectiveReportCoord,
          photoDataUrl: primaryPhoto?.startsWith('data:image/') ? primaryPhoto : null,
          privacyConsentAccepted: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setSubmitBanner(data.error || 'Could not submit report.');
      } else if (data.report) {
        onReportCreated(data.report);
        onToggleDropPinMode(false);
        setLastFiledDossier({
          complaintId: data.report.id,
          title: cleanTitle,
          description: cleanDescription,
          coordinate: effectiveReportCoord,
          locationLabel: effectiveReportLocationLabel,
          photoUrl: primaryVerifiedPhoto?.dataUrl ?? null,
          photoCount: uploadedPhotos.length,
          ircSeverity: liveIrcSeverity,
          boundingBox: liveBoundingBox,
          roadLookup: nearestRoadLookup,
        });
        setSubmitBanner(`✓ ${data.report.id} · ${localizeDomainText(effectiveReportLocationLabel, locale)}`);
        setTitle('');
        setDescription('');
        setPrivacyConsent(false);
        setUploadedPhotos([]);
      }
    } catch {
      setSubmitBanner('Network error while submitting report.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCitizenRepairFeedback = async (reportId: string, worked: boolean) => {
    setBusyRepairFeedbackId(reportId);
    try {
      const res = await fetch(`/api/reports/${reportId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'citizen_confirm_repair',
          worked,
          note: worked
            ? 'Citizen confirmed on-site that the road defect is fixed.'
            : 'Citizen reported the defect is NOT fixed — automatically reopened for re-inspection.',
        }),
      });
      const data = (await res.json()) as { report?: CivicReport; error?: string };
      if (res.ok && data.report) {
        onReportUpdated?.(data.report);
        setConfirmLimitNote(
          worked
            ? `Thank you — confirmed repair on ${reportId}.`
            : `Reopened ${reportId} automatically for officer re-inspection.`
        );
      }
    } finally {
      setBusyRepairFeedbackId(null);
    }
  };

  const handleReportRecurrence = async (section: RoadSection) => {
    const note =
      recurrenceDraft[section.id]?.trim() ||
      `Citizen reports defect returning on ${section.name} after previous repair.`;
    const res = await fetch('/api/roadtrace', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'report_recurrence',
        roadSectionId: section.id,
        description: note,
      }),
    });
    if (res.ok) {
      setRecurrenceDraft((prev) => ({ ...prev, [section.id]: '' }));
      setRecurrenceNotice(`✓ ${section.id} — ${copy.cpReportRecurrence}`);
      await loadRoadtrace();
    }
  };

  const handleSubmitDispute = async (contractorId: string) => {
    const msg = disputeDraft[contractorId]?.trim();
    if (!msg || msg.length < 8) return;
    const res = await fetch('/api/roadtrace', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'contractor_response',
        contractorId,
        submittedBy: 'Contractor Representative (Demo)',
        message: msg,
        type: 'dispute_attribution',
      }),
    });
    if (res.ok) {
      setDisputeDraft((prev) => ({ ...prev, [contractorId]: '' }));
      await loadRoadtrace();
    }
  };

  const handleExportCsv = () => {
    const rows = [
      ['SectionID', 'Road', 'Ward', 'RRI_Score', 'Status', 'RecurringDefects', 'WorkOrder', 'Provenance'],
      ...sections.map((s) => {
        const rri = computeRoadReliabilityIndex(s);
        return [
          s.id,
          `"${s.name}"`,
          String(s.wardNumber),
          rri.score === null ? 'Insufficient verified data' : String(rri.score),
          s.currentStatus,
          String(s.recurringDefectsCount),
          s.workOrderId ?? 'None',
          s.provenance,
        ];
      }),
    ];
    const blob = new Blob([rows.map((r) => r.join(',')).join('\n')], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'urbanix-roadtrace-rri.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  // Theme tokens for real Dark & Light switching
  const shellBg = isDark ? 'bg-[#0B1413] text-[#EEF5F3]' : 'bg-[#F6F5F0] text-[#14201E]';
  const headerBg = isDark ? 'border-white/10 bg-[#101D1B]' : 'border-[#DCD9CE] bg-white';
  const cardBg = isDark ? 'border-white/10 bg-[#12211F]' : 'border-[#DCD9CE] bg-white shadow-xs';
  const subBoxBg = isDark ? 'bg-[#0C1716] border-white/10' : 'bg-[#F8F7F3] border-[#E5E2D9]';
  const inputBg = isDark
    ? 'border-white/12 bg-[#0B1413] text-white placeholder:text-slate-500'
    : 'border-[#D4D0C5] bg-[#FAF9F6] text-[#14201E] placeholder:text-slate-400';
  const titleText = isDark ? 'text-white' : 'text-[#14201E]';
  const mutedText = isDark ? 'text-slate-400' : 'text-[#5B6B68]';

  return (
    <div className={`flex h-full flex-col ${shellBg}`}>
      {/* Header */}
      <div className={`shrink-0 border-b px-4 py-3 ${headerBg}`}>
        <div className="flex items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <span className="inline-flex h-2.5 w-2.5 rounded-full bg-[#0F766E]" />
              <h2 className={`text-base font-bold tracking-tight ${titleText}`}>
                {copy.roadsTitle}
              </h2>
            </div>
            <p className={`text-[11px] ${mutedText}`}>{copy.cpSubtitle}</p>
          </div>
          <button
            type="button"
            onClick={handleExportCsv}
            className={`inline-flex h-8 items-center gap-1 rounded-lg border px-2.5 text-[11px] font-semibold ${
              isDark
                ? 'border-white/15 bg-white/5 text-slate-200 hover:bg-white/10'
                : 'border-[#D4D0C5] bg-[#F6F5F0] text-[#1E3330] hover:bg-[#ECEAE2]'
            }`}
          >
            <Download className="h-3.5 w-3.5 text-[#0F766E]" />
            CSV
          </button>
        </div>

        {/* Workspace Tabs */}
        <div
          className={`mt-3 grid grid-cols-4 gap-1 rounded-xl p-1 text-[11px] font-bold ${
            isDark ? 'bg-black/30' : 'bg-[#EFEDE6]'
          }`}
        >
          {(
            [
              { id: 'roadtrace', label: copy.cpTabMemory },
              { id: 'report', label: copy.cpTabReport },
              { id: 'leaderboard', label: 'Packages' },
              { id: 'track', label: `${copy.cpTabReports} (${reports.length})` },
            ] as Array<{ id: RoadsWorkspaceTab; label: string }>
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`rounded-lg py-1.5 text-center transition ${
                tab === t.id
                  ? 'bg-[#0F766E] text-white shadow-xs'
                  : isDark
                  ? 'text-slate-400 hover:text-white'
                  : 'text-[#4B5C59] hover:text-[#14201E]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* Scrollable Body */}
      <div className="fast-scroll flex-1 space-y-3.5 p-4">
        {/* TAB 1: ROAD MEMORY */}
        {tab === 'roadtrace' && (
          <>
            {earlyWarnings.length > 0 && (
              <div className={`rounded-2xl border p-3.5 space-y-2 ${cardBg}`}>
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#14B8A6]">
                    <AlertTriangle className="h-3.5 w-3.5 text-rose-500" />
                    {copy.cpEarlyWarnings}
                  </span>
                  <span className="rounded-full bg-[#0F766E]/20 px-2 py-0.5 text-[10px] font-bold text-[#14B8A6]">
                    {earlyWarnings.length} {copy.cpActiveLabel}
                  </span>
                </div>
                {earlyWarnings.map((w) => (
                  <div
                    key={w.roadSectionId}
                    className={`rounded-xl border p-2.5 text-xs ${
                      isDark
                        ? 'border-rose-500/30 bg-rose-950/35 text-rose-100'
                        : 'border-rose-200 bg-rose-50/70 text-rose-950'
                    }`}
                  >
                    <div className="font-bold">
                      {localizeDomainText(w.roadName, locale)} · {localizeDomainText(w.wardName, locale)}
                    </div>
                    <p className="mt-0.5 text-[11px] opacity-90">{w.recommendation}</p>
                  </div>
                ))}
              </div>
            )}

            {/* 2D Issue Radar Map with Tiny Red Dots for Every Raised Civic Issue */}
            <CityPulseIssueRadarMap
              reports={reports}
              sections={sections}
              locale={locale}
              onFocusMap={onFocusMap}
              onOpenFull2DMap={onOpenFull2DIssueMap}
            />

            {/* Ward-Wise Road Health Analytics (Identified vs. Repaired + Active DLP Share) */}
            <WardAnalyticsPanel
              sections={sections}
              reports={reports}
              contractors={contractors}
              locale={locale}
              selectedWardFilter={wardFilter}
              onSelectWardFilter={setWardFilter}
            />

            {/* Filters */}
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={wardFilter}
                onChange={(e) => setWardFilter(e.target.value)}
                className={`h-8 rounded-lg border px-2 text-xs font-medium ${inputBg}`}
              >
                <option value="all">{copy.cpAllWards}</option>
                <option value="8">{localizeDomainText('Ward 8 (Mandipet)', locale)}</option>
                <option value="11">{localizeDomainText('Ward 11 (Central Hub)', locale)}</option>
                <option value="14">{localizeDomainText('Ward 14 (MCC A Block)', locale)}</option>
                <option value="15">{localizeDomainText('Ward 15 (PJ Extension)', locale)}</option>
                <option value="18">{localizeDomainText('Ward 18 (SS Layout)', locale)}</option>
                <option value="22">{localizeDomainText('Ward 22 (Vidyanagara)', locale)}</option>
                <option value="24">{localizeDomainText('Ward 24 (Kundavada)', locale)}</option>
                <option value="31">{localizeDomainText('Ward 31 (Industrial Area)', locale)}</option>
              </select>
              <select
                value={roadTypeFilter}
                onChange={(e) => setRoadTypeFilter(e.target.value)}
                className={`h-8 rounded-lg border px-2 text-xs font-medium ${inputBg}`}
              >
                <option value="all">{copy.cpAllRoadTypes}</option>
                <option value="smart_road">{copy.cpSmartRoad}</option>
                <option value="arterial">{copy.cpArterial}</option>
                <option value="ward_street">{copy.cpWardStreet}</option>
                <option value="highway">{copy.cpHighway}</option>
              </select>
            </div>

            {recurrenceNotice && (
              <div className="rounded-xl border border-[#0F766E]/40 bg-[#0F766E]/15 p-3 text-xs font-semibold text-teal-500">
                {recurrenceNotice}
              </div>
            )}

            {/* Road Cards */}
            <div className="space-y-3">
              {filteredSections.map((sec) => {
                const rri = computeRoadReliabilityIndex(sec);
                const daysSince = computeDaysSinceDate(sec.lastRepairDate);
                const linkedContractor = sec.contractorId
                  ? contractors.find((c) => c.id === sec.contractorId) ?? null
                  : null;
                const dlpWarranty = computeDlpWarrantyStatus({
                  completionDate:
                    sec.dlpCompletionDate ?? linkedContractor?.completionDate ?? sec.lastRepairDate,
                  dlpMonths: sec.dlpMonths ?? linkedContractor?.defectLiabilityMonths ?? null,
                  pavementType: sec.pavementType ?? null,
                });
                return (
                  <div key={sec.id} className={`rounded-2xl border p-3.5 space-y-3 ${cardBg}`}>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="hud-mono rounded bg-[#0F766E]/20 px-1.5 py-0.5 text-[10px] font-bold text-[#14B8A6]">
                            {sec.id}
                          </span>
                          <span
                            className={`rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase ${
                              isDark ? 'bg-white/10 text-slate-300' : 'bg-[#F1F0EA] text-[#566663]'
                            }`}
                          >
                            {localizeDomainText(sec.currentStatus.replace(/_/g, ' '), locale)}
                          </span>
                          <span
                            className={`rounded px-1.5 py-0.5 text-[10px] font-extrabold ${
                              dlpWarranty.status === 'active'
                                ? isDark
                                  ? 'bg-emerald-500/20 text-emerald-300'
                                  : 'bg-emerald-100 text-emerald-800'
                                : dlpWarranty.status === 'expired'
                                ? isDark
                                  ? 'bg-slate-700/70 text-slate-300'
                                  : 'bg-slate-200 text-slate-700'
                                : isDark
                                ? 'bg-amber-500/20 text-amber-300'
                                : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            {dlpWarranty.status === 'active'
                              ? `${copy.cpWarrantyActive} · ${dlpWarranty.monthsRemaining} ${copy.cpMonthsLeft}`
                              : dlpWarranty.status === 'expired'
                              ? copy.cpWarrantyExpired
                              : copy.cpWarrantyUnlinked}
                          </span>
                          {daysSince !== null && (
                            <span
                              className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                                isDark ? 'bg-white/10 text-slate-200' : 'bg-slate-100 text-slate-700'
                              }`}
                            >
                              {daysSince} {copy.cpDaysSinceRepair}
                            </span>
                          )}
                        </div>
                        <h3 className={`mt-1 text-sm font-bold ${titleText}`}>
                          {localizeDomainText(sec.name, locale)}
                        </h3>
                        <p className={`text-[11px] ${mutedText}`}>
                          {localizeDomainText(`Ward ${sec.wardNumber}`, locale)} ({localizeDomainText(sec.wardName, locale)}) • {sec.authority}
                        </p>
                      </div>

                      <div className="shrink-0 text-right">
                        {rri.score !== null ? (
                          <div className="rounded-xl bg-[#0F766E] px-2.5 py-1.5 text-white">
                            <div className="text-[9px] font-semibold uppercase opacity-80">RRI</div>
                            <div className="hud-mono text-base font-extrabold leading-none">
                              {rri.score}
                            </div>
                          </div>
                        ) : (
                          <div
                            className={`rounded-xl border px-2 py-1 text-[10px] font-bold ${
                              isDark
                                ? 'border-white/15 bg-white/5 text-slate-300'
                                : 'border-slate-300 bg-slate-100 text-slate-600'
                            }`}
                          >
                            {copy.cpInsufficientData}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Matched Before & After Photos */}
                    {sec.beforePhotoUrl && sec.afterPhotoUrl ? (
                      <div className="grid grid-cols-2 gap-2">
                        <div
                          className={`overflow-hidden rounded-xl border ${
                            isDark ? 'border-white/10' : 'border-[#DCD9CE]'
                          }`}
                        >
                          <img
                            src={sec.beforePhotoUrl}
                            alt={`Before repair on ${sec.name}`}
                            className="h-28 w-full object-cover"
                          />
                          <div
                            className={`flex items-center justify-between px-2 py-1 text-[10px] ${
                              isDark ? 'bg-[#0C1716]' : 'bg-[#F7F6F1]'
                            }`}
                          >
                            <span className="font-bold text-rose-500">{copy.cpBefore}</span>
                            <span className={`hud-mono ${mutedText}`}>{sec.beforePhotoDate}</span>
                          </div>
                        </div>
                        <div className="overflow-hidden rounded-xl border border-[#0F766E]/45">
                          <img
                            src={sec.afterPhotoUrl}
                            alt={`After repair on ${sec.name}`}
                            className="h-28 w-full object-cover"
                          />
                          <div
                            className={`flex items-center justify-between px-2 py-1 text-[10px] ${
                              isDark ? 'bg-[#0F2A27]' : 'bg-[#E6F4F1]'
                            }`}
                          >
                            <span className="font-bold text-[#14B8A6]">{copy.cpAfter}</span>
                            <span className="hud-mono text-[#14B8A6]">{sec.afterPhotoDate}</span>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div
                        className={`rounded-xl border border-dashed px-3 py-2 text-[11px] ${
                          isDark
                            ? 'border-white/15 bg-white/[0.02] text-slate-400'
                            : 'border-slate-300 bg-slate-50 text-slate-600'
                        }`}
                      >
                        {copy.cpNoPhotoYet}
                      </div>
                    )}

                    {/* Metrics */}
                    <div
                      className={`grid grid-cols-3 gap-1.5 rounded-xl border p-2 text-center text-[10.5px] ${subBoxBg}`}
                    >
                      <div>
                        <div className={mutedText}>{copy.cpCondition}</div>
                        <div className={`hud-mono font-bold ${titleText}`}>{sec.conditionScore}</div>
                      </div>
                      <div>
                        <div className={mutedText}>{copy.cpDurability}</div>
                        <div className={`hud-mono font-bold ${titleText}`}>{sec.durabilityScore}</div>
                      </div>
                      <div>
                        <div className={mutedText}>{copy.cpRecurring}</div>
                        <div className="hud-mono font-bold text-rose-500">
                          {sec.recurringDefectsCount}
                        </div>
                      </div>
                    </div>

                    {/* Actions */}
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onFocusMap(sec.coordinate)}
                        className="inline-flex h-8 items-center gap-1 rounded-lg bg-[#0F766E] px-2.5 text-[11px] font-bold text-white hover:bg-[#0D625B]"
                      >
                        <MapPin className="h-3.5 w-3.5" />
                        {copy.cpLocateMap}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleReportRecurrence(sec)}
                        className={`inline-flex h-8 items-center gap-1 rounded-lg border px-2.5 text-[11px] font-bold ${
                          isDark
                            ? 'border-teal-500/40 bg-teal-500/10 text-teal-300 hover:bg-teal-500/20'
                            : 'border-[#0F766E]/40 bg-white text-[#0F766E] hover:bg-[#E6F4F1]'
                        }`}
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        {copy.cpReportRecurrence}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {investigations.length > 0 && (
              <div className={`rounded-2xl border p-3.5 space-y-2 ${cardBg}`}>
                <div className={`flex items-center gap-1.5 text-xs font-bold ${titleText}`}>
                  <History className="h-4 w-4 text-[#14B8A6]" />
                  {copy.cpActiveInvestigations} ({investigations.length})
                </div>
                {investigations.slice(0, 3).map((inv) => (
                  <div key={inv.id} className={`rounded-xl border p-2.5 text-[11px] space-y-1 ${subBoxBg}`}>
                    <div className={`flex items-center justify-between font-bold ${titleText}`}>
                      <span>
                        {inv.id} • {inv.roadSectionId}
                      </span>
                      <span className="hud-mono text-rose-500">
                        {inv.daysSincePreviousRepair} {copy.cpAfterRepair}
                      </span>
                    </div>
                    <p className={mutedText}>{inv.operatorRecommendation}</p>
                    <div className={`text-[10px] ${mutedText}`}>
                      <strong>{copy.cpSuspectedUnconfirmed}:</strong> {inv.suspectedCauses.join(' · ')}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </>
        )}

        {/* TAB 2: REPORT ISSUE */}
        {tab === 'report' && (
          <form
            onSubmit={handleCreateReport}
            className={`rounded-2xl border p-4 space-y-3.5 ${cardBg}`}
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className={`text-sm font-extrabold ${titleText}`}>{copy.cpTabReport}</h3>
                <p className={`text-[11px] ${mutedText}`}>{copy.cpReportSub}</p>
              </div>
              <span className="inline-flex items-center gap-1 rounded-full bg-[#0F766E]/20 px-2.5 py-0.5 text-[10px] font-bold text-[#14B8A6]">
                <ShieldCheck className="h-3 w-3" />
                {copy.cpAiPhotoCheck}
              </span>
            </div>

            <div>
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                multiple
                className="hidden"
                onChange={(e) => {
                  void handleMultiFileUpload(e.target.files);
                  e.target.value = '';
                }}
              />
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setCameraModalOpen(true)}
                  className="flex min-h-11 min-w-[210px] flex-1 items-center justify-center gap-2 rounded-xl bg-[#0F766E] px-3 py-2.5 text-xs font-extrabold text-white shadow-sm transition hover:bg-[#0D625B]"
                >
                  <Camera className="h-4 w-4 shrink-0" />
                  <span className="whitespace-nowrap">Live Geo-Tag Camera</span>
                  <span className="shrink-0 rounded bg-white/20 px-1.5 py-0.5 text-[9px] font-black tracking-wide">
                    AUTO GPS
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className={`flex min-h-11 min-w-[190px] flex-1 items-center justify-center gap-2 rounded-xl border-2 border-dashed px-3 py-2 text-xs font-bold transition ${
                    isDark
                      ? 'border-teal-500/45 bg-teal-950/30 text-teal-300 hover:bg-teal-950/50'
                      : 'border-[#0F766E]/45 bg-[#F4FAF9] text-[#0F766E] hover:bg-[#E6F4F1]'
                  }`}
                >
                  {uploadedPhotos.length > 0 ? (
                    <>
                      <Plus className="h-4 w-4 shrink-0" />
                      <span className="whitespace-nowrap">
                        {copy.cpAddMorePhotos} ({uploadedPhotos.length}/6)
                      </span>
                    </>
                  ) : (
                    <>
                      <Plus className="h-4 w-4 shrink-0" />
                      <span className="whitespace-nowrap">Upload Gallery Photos</span>
                    </>
                  )}
                </button>
              </div>
              <p className={`mt-1.5 text-[10.5px] ${mutedText}`}>
                Live Camera automatically locks your GPS coordinates, nearest Davangere ward &amp; IST
                timestamp directly onto the photo.
              </p>

              {aiBusy && (
                <div className="mt-2 rounded-lg bg-[#0F766E]/15 px-3 py-2 text-[11px] font-semibold text-[#14B8A6]">
                  AI...
                </div>
              )}

              {uploadedPhotos.length > 0 && (
                <div className="mt-2.5 space-y-2">
                  <div className="grid grid-cols-3 gap-2">
                    {uploadedPhotos.map((ph) => {
                      const blocked =
                        ph.scene?.prankOrFakeFlag || ph.verdict?.overallAction === 'hard_reject';
                      return (
                        <div
                          key={ph.id}
                          className={`relative overflow-hidden rounded-xl border ${
                            blocked ? 'border-rose-400' : 'border-[#0F766E]/40'
                          }`}
                        >
                          <img src={ph.dataUrl} alt={ph.name} className="h-20 w-full object-cover" />
                          {ph.geoTag && (
                            <span className="hud-mono absolute left-1 top-1 rounded bg-black/80 px-1.5 py-0.5 text-[8.5px] font-bold text-teal-300">
                              GPS STAMPED
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              setUploadedPhotos((prev) => prev.filter((item) => item.id !== ph.id))
                            }
                            aria-label={`Remove ${ph.name}`}
                            className="absolute right-1 top-1 flex h-5 w-5 items-center justify-center rounded-full bg-black/70 text-white hover:bg-rose-600"
                          >
                            <X className="h-3 w-3" />
                          </button>
                          <div
                            className={`truncate px-1.5 py-0.5 text-[9.5px] font-bold ${
                              blocked ? 'bg-rose-600 text-white' : 'bg-[#0F766E] text-white'
                            }`}
                          >
                            {blocked
                              ? 'Rejected'
                              : ph.geoTag
                              ? `${ph.geoTag.coordinate[1].toFixed(4)}°N, ${ph.geoTag.coordinate[0].toFixed(4)}°E`
                              : ph.scene?.ircSeverity
                              ? `IRC:82 ${ph.scene.ircSeverity.tier.toUpperCase()}`
                              : 'Verified'}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {uploadedPhotos[uploadedPhotos.length - 1]?.scene && (
                    <div
                      className={`rounded-xl border p-2.5 text-xs ${
                        uploadedPhotos[uploadedPhotos.length - 1]!.scene!.prankOrFakeFlag
                          ? 'border-rose-400/50 bg-rose-500/15 text-rose-500'
                          : 'border-[#0F766E]/35 bg-[#0F766E]/15 text-[#14B8A6]'
                      }`}
                    >
                      <div className="flex items-center justify-between font-bold">
                        <span className="flex items-center gap-1">
                          {uploadedPhotos[uploadedPhotos.length - 1]!.scene!.prankOrFakeFlag ? (
                            <XCircle className="h-3.5 w-3.5 text-rose-500" />
                          ) : (
                            <CheckCircle2 className="h-3.5 w-3.5 text-[#14B8A6]" />
                          )}
                          {uploadedPhotos[uploadedPhotos.length - 1]!.scene!.detectedObjectOrScene}
                        </span>
                        <span className="hud-mono text-[10.5px]">
                          {uploadedPhotos[uploadedPhotos.length - 1]!.scene!.seriousnessScore}/100
                        </span>
                      </div>
                      <p className="mt-1 text-[11px] opacity-90">
                        {uploadedPhotos[uploadedPhotos.length - 1]!.scene!.problemExplanation}
                      </p>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Location Picker */}
            <div className={`rounded-xl border p-3 space-y-2.5 ${subBoxBg}`}>
              <div className={`flex items-center justify-between text-xs font-bold ${titleText}`}>
                <span className="flex items-center gap-1.5">
                  <MapPin className="h-3.5 w-3.5 text-[#14B8A6]" />
                  {copy.cpExactLocation}
                </span>
                <span className="hud-mono text-[10px] text-[#14B8A6]">
                  {effectiveReportCoord[1].toFixed(5)}°N, {effectiveReportCoord[0].toFixed(5)}°E
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onToggleDropPinMode(false);
                    onUseCurrentGpsForReport();
                  }}
                  className={`inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border px-2.5 text-[11px] font-bold ${
                    isDark
                      ? 'border-white/15 bg-white/5 text-white hover:bg-white/10'
                      : 'border-[#D4D0C5] bg-white text-[#14201E] hover:bg-[#ECEAE2]'
                  }`}
                >
                  <Crosshair className="h-3.5 w-3.5 text-[#14B8A6]" />
                  {copy.cpUseMyGps}
                </button>
                <button
                  type="button"
                  onClick={() => onToggleDropPinMode(!dropPinMode)}
                  className={`inline-flex h-9 items-center justify-center gap-1.5 rounded-lg px-2.5 text-[11px] font-bold transition ${
                    dropPinMode
                      ? 'bg-[#0F766E] text-white'
                      : 'border border-[#0F766E]/50 bg-[#0F766E]/15 text-[#14B8A6] hover:bg-[#0F766E]/25'
                  }`}
                >
                  <MapPin className="h-3.5 w-3.5" />
                  {dropPinMode ? copy.cpClickMapNow : copy.cpDropPinOnMap}
                </button>
              </div>

              {droppedPin ? (
                <div className="rounded-lg bg-[#0F766E]/20 px-2.5 py-1.5 text-[11px] font-semibold text-[#14B8A6]">
                  ✓ {copy.cpPinDropped}: <strong>{localizeDomainText(droppedPin.label, locale)}</strong>
                </div>
              ) : (
                <select
                  value={corridorIdx}
                  onChange={(e) => {
                    const idx = Number(e.target.value);
                    setCorridorIdx(idx);
                    onFocusMap(CORRIDOR_OPTIONS[idx]!.coord);
                  }}
                  className={`h-9 w-full rounded-lg border px-2.5 text-xs ${inputBg}`}
                >
                  {CORRIDOR_OPTIONS.map((c, idx) => (
                    <option key={c.label} value={idx}>
                      {localizeDomainText(c.label, locale)}
                    </option>
                  ))}
                </select>
              )}

              {/* Automatic Road Construction Warranty (DLP) & KPPP Lookup Strip */}
              {nearestRoadLookup && (
                <div
                  className={`rounded-lg border px-2.5 py-2 text-[10.5px] space-y-0.5 ${
                    nearestRoadLookup.warranty.status === 'active'
                      ? isDark
                        ? 'border-emerald-500/40 bg-emerald-950/40 text-emerald-200'
                        : 'border-emerald-300 bg-emerald-50 text-emerald-900'
                      : nearestRoadLookup.warranty.status === 'expired'
                      ? isDark
                        ? 'border-slate-500/35 bg-slate-800/50 text-slate-200'
                        : 'border-slate-300 bg-slate-100 text-slate-800'
                      : isDark
                      ? 'border-amber-500/35 bg-amber-950/35 text-amber-200'
                      : 'border-amber-200 bg-amber-50 text-amber-900'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-1 font-extrabold">
                    <span>
                      {nearestRoadLookup.section.id} ·{' '}
                      {nearestRoadLookup.warranty.status === 'active'
                        ? `${copy.cpWarrantyActive} (${nearestRoadLookup.warranty.monthsRemaining} ${copy.cpMonthsLeft})`
                        : nearestRoadLookup.warranty.status === 'expired'
                        ? copy.cpWarrantyExpired
                        : copy.cpWarrantyUnlinked}
                    </span>
                    {nearestRoadLookup.contractor && (
                      <span className="hud-mono text-[9.5px] opacity-90">
                        {nearestRoadLookup.contractor.workOrderId}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center justify-between gap-2 text-[10px] opacity-90">
                    <span>{nearestRoadLookup.warranty.recommendation}</span>
                    {!primaryVerifiedPhoto && (
                      <button
                        type="button"
                        onClick={() => setShowDossierPreview((v) => !v)}
                        className="shrink-0 rounded-md bg-[#0F766E] px-2 py-0.5 text-[9.5px] font-bold text-white hover:bg-[#0D625B]"
                      >
                        {showDossierPreview ? 'Hide Dossier' : copy.cpDossierReadyBadge}
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>

            <div className="space-y-2.5">
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as IssueCategory)}
                className={`h-9 w-full rounded-xl border px-3 text-xs font-medium ${inputBg}`}
              >
                <option value="road_pothole">{copy.cpCatPothole}</option>
                <option value="broken_footpath">{copy.cpCatFootpath}</option>
                <option value="drainage_flooding">{copy.cpCatDrainage}</option>
                <option value="bus_stop_damage">{copy.cpCatBusStop}</option>
                <option value="streetlight_out">{copy.cpCatStreetlight}</option>
              </select>

              <input
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={copy.cpTitlePlaceholder}
                className={`h-9 w-full rounded-xl border px-3 text-xs ${inputBg}`}
              />
              <textarea
                required
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder={copy.cpDescPlaceholder}
                className={`w-full rounded-xl border p-2.5 text-xs ${inputBg}`}
              />
            </div>

            {/* Instant "Complaint Ready" Official Record Card (Live Preview or Filed Record) */}
            {!hasBlockedPrankPhoto && (primaryVerifiedPhoto || showDossierPreview) && (
              <ComplaintDossierCard
                complaintId={`DRAFT-${nearestRoadLookup?.section.id ?? 'DVG'}`}
                title={title}
                description={description}
                coordinate={effectiveReportCoord}
                locationLabel={effectiveReportLocationLabel}
                photoUrl={primaryVerifiedPhoto?.dataUrl ?? null}
                photoCount={uploadedPhotos.length}
                ircSeverity={liveIrcSeverity}
                boundingBox={liveBoundingBox}
                roadLookup={nearestRoadLookup}
                locale={locale}
              />
            )}

            {submitBanner && (
              <div className="rounded-xl border border-[#0F766E]/40 bg-[#0F766E]/15 p-2.5 text-xs font-semibold text-[#14B8A6]">
                {submitBanner}
              </div>
            )}

            {!primaryVerifiedPhoto && lastFiledDossier && (
              <ComplaintDossierCard
                complaintId={lastFiledDossier.complaintId}
                title={lastFiledDossier.title}
                description={lastFiledDossier.description}
                coordinate={lastFiledDossier.coordinate}
                locationLabel={lastFiledDossier.locationLabel}
                photoUrl={lastFiledDossier.photoUrl}
                photoCount={lastFiledDossier.photoCount}
                ircSeverity={lastFiledDossier.ircSeverity}
                boundingBox={lastFiledDossier.boundingBox}
                roadLookup={lastFiledDossier.roadLookup}
                locale={locale}
              />
            )}

            {/* DPDP Privacy & Consent Notice (90-day retention, face/plate blur, no public phone numbers) */}
            <label
              className={`flex cursor-pointer items-start gap-2 rounded-xl border p-2.5 text-[10.5px] leading-snug ${subBoxBg} ${mutedText}`}
            >
              <input
                type="checkbox"
                checked={privacyConsent}
                onChange={(e) => setPrivacyConsent(e.target.checked)}
                className="mt-0.5 h-3.5 w-3.5 shrink-0 accent-[#0F766E]"
              />
              <span>
                <strong className={titleText}>Privacy &amp; Consent (DPDP Ready):</strong> I consent
                to storing this civic photo &amp; corridor location for road verification. Uploaded
                photos are privacy-blurred for faces/plates, raw media is retained up to 90 days,
                and exact home coordinates / phone numbers are never published.
              </span>
            </label>

            <button
              type="submit"
              disabled={submitting || hasBlockedPrankPhoto || !privacyConsent}
              className="h-11 w-full rounded-xl bg-[#0F766E] text-xs font-extrabold text-white hover:bg-[#0D625B] disabled:opacity-50"
            >
              {submitting ? copy.cpSubmitting : copy.cpSubmitReport}
            </button>

            <div className={`border-t pt-2 ${isDark ? 'border-white/10' : 'border-[#ECEAE2]'}`}>
              <button
                type="button"
                onClick={() => setShowSampleTester((s) => !s)}
                className={`inline-flex items-center gap-1 text-[11px] font-semibold ${mutedText} hover:text-[#14B8A6]`}
              >
                <Sparkles className="h-3 w-3" />
                <span>{copy.cpOptionalSample}</span>
                <ChevronDown
                  className={`h-3 w-3 transition-transform ${showSampleTester ? 'rotate-180' : ''}`}
                />
              </button>
              {showSampleTester && (
                <div className="mt-2 space-y-1.5">
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => handleRunOptionalSample('real_pothole')}
                      className="rounded-lg border border-[#0F766E]/40 bg-[#0F766E]/15 py-1.5 text-[11px] font-bold text-[#14B8A6]"
                    >
                      Sample: Road Pothole
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRunOptionalSample('fool_selfie')}
                      className="rounded-lg border border-rose-400/40 bg-rose-500/15 py-1.5 text-[11px] font-bold text-rose-500"
                    >
                      Sample: Selfie Reject
                    </button>
                  </div>
                  {visionProviderNote && <div className={`text-[10px] ${mutedText}`}>{visionProviderNote}</div>}
                </div>
              )}
            </div>
          </form>
        )}

        {/* TAB 3: ANONYMISED ROAD PACKAGES & RELIABILITY (NO PUBLIC NAMED-FIRM LEADERBOARD) */}
        {tab === 'leaderboard' && (
          <div className="space-y-3.5">
            <div className="overflow-hidden rounded-2xl bg-gradient-to-br from-[#0F2422] via-[#132E2B] to-[#0B1918] p-4 text-white shadow-md">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="h-5 w-5 text-emerald-300" />
                  <div>
                    <h3 className="text-sm font-extrabold tracking-tight">
                      Anonymised Road Packages &amp; Work-Order DLP
                    </h3>
                    <p className="text-[10.5px] text-emerald-200/80">
                      Contractors are anonymised (Contractor A–I) until linked to signed KPPP work orders.
                    </p>
                  </div>
                </div>
                <span className="rounded-full bg-white/10 px-2 py-0.5 text-[9.5px] font-bold uppercase text-emerald-300">
                  DEMO
                </span>
              </div>

              <div className="mt-3 grid grid-cols-3 gap-1 rounded-xl bg-black/30 p-1 text-[10.5px] font-bold">
                <button
                  type="button"
                  onClick={() => setLeaderboardMode('contractors')}
                  className={`rounded-lg py-1.5 transition ${
                    leaderboardMode === 'contractors'
                      ? 'bg-emerald-500 text-slate-950'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {copy.cpContractorsRank}
                </button>
                <button
                  type="button"
                  onClick={() => setLeaderboardMode('contracts')}
                  className={`rounded-lg py-1.5 transition ${
                    leaderboardMode === 'contracts'
                      ? 'bg-emerald-500 text-slate-950'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {copy.cpContractsTab}
                </button>
                <button
                  type="button"
                  onClick={() => setLeaderboardMode('roads')}
                  className={`rounded-lg py-1.5 transition ${
                    leaderboardMode === 'roads'
                      ? 'bg-emerald-500 text-slate-950'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {copy.cpRoadsRank}
                </button>
              </div>

              {leaderboardMode === 'contractors' && (
                <div className="mt-3.5 grid grid-cols-3 items-end gap-2 text-center">
                  {[1, 0, 2].map((orderIdx) => {
                    const entry = rankedContractors[orderIdx];
                    if (!entry) return null;
                    const rank = orderIdx + 1;
                    const tierBg =
                      rank === 1
                        ? 'border-amber-300/60 bg-amber-400/15'
                        : rank === 2
                        ? 'border-slate-300/40 bg-white/10'
                        : 'border-white/15 bg-white/5';
                    return (
                      <button
                        key={entry.contractor.id}
                        type="button"
                        onClick={() => setSelectedContractorId(entry.contractor.id)}
                        className={`rounded-xl border p-2.5 transition ${tierBg} ${
                          rank === 1 ? 'pb-4' : ''
                        }`}
                      >
                        <div className="flex items-center justify-center gap-1 text-[10px] font-black uppercase">
                          <Medal
                            className={`h-3.5 w-3.5 ${
                              rank === 1
                                ? 'text-amber-300'
                                : rank === 2
                                ? 'text-slate-200'
                                : 'text-teal-300'
                            }`}
                          />
                          <span>#{rank}</span>
                        </div>
                        <div className="mt-1 truncate text-[11px] font-extrabold text-white">
                          {localizeDomainText(entry.contractor.businessName, locale)}
                        </div>
                        <div className="hud-mono mt-1 text-base font-black text-emerald-300">
                          {entry.cpi.score !== null ? entry.cpi.score : 'N/A'}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {leaderboardMode === 'contracts' ? (
              <DavangereContractWatchPanel
                sections={sections}
                contractors={contractors}
                locale={locale}
                onFocusMap={onFocusMap}
                onReportUnderWarranty={handleReportUnderWarranty}
              />
            ) : leaderboardMode === 'contractors' ? (
              <div className="space-y-2.5">
                {rankedContractors.map(({ contractor: c, cpi }, index) => {
                  const isOpen = selectedContractor?.id === c.id;
                  const daysSinceCompletion = computeDaysSinceDate(c.completionDate);
                  const linkedSections = sections.filter(
                    (s) => c.roadSectionIds.includes(s.id) || s.contractorId === c.id
                  );

                  return (
                    <div
                      key={c.id}
                      className={`overflow-hidden rounded-2xl border transition ${cardBg} ${
                        isOpen ? 'border-[#14B8A6] ring-2 ring-[#14B8A6]/20' : ''
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setSelectedContractorId(isOpen ? null : c.id)}
                        className="flex w-full items-center gap-3 p-3.5 text-left"
                      >
                        <div
                          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-xs font-black ${
                            index === 0
                              ? 'bg-amber-400 text-slate-950'
                              : index === 1
                              ? 'bg-slate-200 text-slate-900'
                              : 'bg-slate-700 text-slate-200'
                          }`}
                        >
                          #{index + 1}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className={`truncate text-xs font-extrabold ${titleText}`}>
                            {localizeDomainText(c.businessName, locale)}
                          </div>
                          <div className={`mt-1 flex flex-wrap items-center gap-2 text-[10.5px] ${mutedText}`}>
                            <span className="inline-flex items-center gap-0.5 font-semibold text-[#14B8A6]">
                              <CalendarClock className="h-3 w-3" />
                              {daysSinceCompletion ?? 0} {copy.cpDaysSinceCompletion}
                            </span>
                            <span>•</span>
                            <span>
                              {copy.cpRecurring}: {c.verifiedRepeatDefects}
                            </span>
                          </div>
                          <div
                            className={`mt-1.5 h-1.5 w-full overflow-hidden rounded-full ${
                              isDark ? 'bg-white/10' : 'bg-slate-200'
                            }`}
                          >
                            <div
                              className={`h-full rounded-full ${
                                (cpi.score ?? 0) >= 80
                                  ? 'bg-[#14B8A6]'
                                  : (cpi.score ?? 0) >= 50
                                  ? 'bg-amber-500'
                                  : 'bg-slate-400'
                              }`}
                              style={{ width: `${Math.max(8, cpi.score ?? 12)}%` }}
                            />
                          </div>
                        </div>

                        <div className="shrink-0 text-right">
                          <div className={`hud-mono text-sm font-black ${titleText}`}>
                            {cpi.score !== null ? cpi.score : '—'}
                          </div>
                          <ChevronRight
                            className={`ml-auto mt-0.5 h-4 w-4 text-slate-400 transition-transform ${
                              isOpen ? 'rotate-90 text-[#14B8A6]' : ''
                            }`}
                          />
                        </div>
                      </button>

                      {isOpen && (() => {
                        const cDlp = computeDlpWarrantyStatus({
                          completionDate: c.completionDate,
                          dlpMonths: c.defectLiabilityMonths,
                        });
                        return (
                        <div
                          className={`border-t p-3.5 space-y-3 ${
                            isDark ? 'border-white/10 bg-[#0D1918]' : 'border-[#ECEAE2] bg-[#FAF9F5]'
                          }`}
                        >
                          <div
                            className={`rounded-xl border px-3 py-2 text-[10.5px] font-bold ${
                              cDlp.status === 'active'
                                ? isDark
                                  ? 'border-emerald-500/40 bg-emerald-950/40 text-emerald-200'
                                  : 'border-emerald-300 bg-emerald-50 text-emerald-900'
                                : isDark
                                ? 'border-slate-500/40 bg-slate-800/60 text-slate-300'
                                : 'border-slate-300 bg-slate-100 text-slate-800'
                            }`}
                          >
                            <div className="flex flex-wrap items-center justify-between gap-1">
                              <span>
                                {cDlp.status === 'active'
                                  ? `${copy.cpUnderActiveContract} · ${cDlp.monthsRemaining} ${copy.cpMonthsLeft}`
                                  : copy.cpTenureEnded}
                              </span>
                              {cDlp.expiryDateIso && (
                                <span className="hud-mono text-[9.5px] opacity-85">
                                  {c.completionDate} → {cDlp.expiryDateIso}
                                </span>
                              )}
                            </div>
                          </div>

                          <div
                            className={`grid grid-cols-3 gap-2 rounded-xl border p-2.5 text-center text-[10.5px] ${subBoxBg}`}
                          >
                            <div>
                              <div className={mutedText}>{copy.cpWorkOrder}</div>
                              <div className={`hud-mono font-bold ${titleText}`}>{c.workOrderId}</div>
                            </div>
                            <div>
                              <div className={mutedText}>{copy.cpContractValue}</div>
                              <div className={`font-bold ${titleText}`}>{c.contractValueInr}</div>
                            </div>
                            <div>
                              <div className={mutedText}>{copy.cpDlpWarranty}</div>
                              <div className="font-bold text-[#14B8A6]">{c.defectLiabilityMonths}m</div>
                            </div>
                          </div>

                          <div className="space-y-2">
                            <div className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-[#14B8A6]">
                              <Award className="h-3.5 w-3.5" />
                              {copy.cpSolvedWorks}
                            </div>
                            {linkedSections.length > 0 ? (
                              linkedSections.map((sec) => {
                                const days = computeDaysSinceDate(sec.lastRepairDate);
                                return (
                                  <div key={sec.id} className={`rounded-xl border p-2.5 space-y-2 ${cardBg}`}>
                                    <div className="flex items-start justify-between gap-2">
                                      <div>
                                        <div className={`text-xs font-bold ${titleText}`}>
                                          {sec.id} · {localizeDomainText(sec.name, locale)}
                                        </div>
                                        <div className={`text-[10.5px] ${mutedText}`}>
                                          {sec.lastRepairDate ?? c.completionDate}
                                        </div>
                                      </div>
                                      <span
                                        className={`shrink-0 rounded-lg px-2 py-1 text-[10px] font-extrabold ${
                                          sec.recurringDefectsCount === 0
                                            ? 'bg-emerald-500/20 text-emerald-500'
                                            : 'bg-rose-500/20 text-rose-500'
                                        }`}
                                      >
                                        {days !== null ? `${days}d` : '—'} •{' '}
                                        {sec.recurringDefectsCount === 0
                                          ? copy.cpHoldingStrong
                                          : `${sec.recurringDefectsCount} ${copy.cpReopened}`}
                                      </span>
                                    </div>
                                    {sec.beforePhotoUrl && sec.afterPhotoUrl && (
                                      <div className="grid grid-cols-2 gap-1.5">
                                        <img
                                          src={sec.beforePhotoUrl}
                                          alt="Before"
                                          className="h-20 w-full rounded-lg object-cover"
                                        />
                                        <img
                                          src={sec.afterPhotoUrl}
                                          alt="After"
                                          className="h-20 w-full rounded-lg object-cover"
                                        />
                                      </div>
                                    )}
                                    <button
                                      type="button"
                                      onClick={() => onFocusMap(sec.coordinate)}
                                      className="inline-flex items-center gap-1 text-[11px] font-bold text-[#14B8A6] hover:underline"
                                    >
                                      <MapPin className="h-3 w-3" />
                                      {copy.cpLocateMap}
                                    </button>
                                  </div>
                                );
                              })
                            ) : (
                              <div className={`rounded-xl border border-dashed p-2.5 text-[11px] ${mutedText}`}>
                                {copy.cpInsufficientData}
                              </div>
                            )}
                          </div>

                          <div className={`rounded-xl border p-2.5 text-[11px] space-y-1.5 ${subBoxBg}`}>
                            <div className={`text-[10px] font-bold uppercase ${mutedText}`}>
                              {copy.cpOfficialDisputeLog}
                            </div>
                            {c.contractorResponses.map((resp) => (
                              <div key={resp.id} className={titleText}>
                                <strong>{resp.submittedBy}:</strong> {resp.message}
                              </div>
                            ))}
                            <div className="flex gap-1.5 pt-1">
                              <input
                                value={disputeDraft[c.id] ?? ''}
                                onChange={(e) =>
                                  setDisputeDraft((prev) => ({ ...prev, [c.id]: e.target.value }))
                                }
                                placeholder={copy.cpDisputePlaceholder}
                                className={`h-8 flex-1 rounded-lg border px-2.5 text-xs ${inputBg}`}
                              />
                              <button
                                type="button"
                                onClick={() => handleSubmitDispute(c.id)}
                                className="h-8 rounded-lg bg-[#0F766E] px-3 text-[11px] font-bold text-white"
                              >
                                {copy.cpSubmitBtn}
                              </button>
                            </div>
                          </div>
                        </div>
                        );
                      })()}
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="space-y-2">
                {rankedRoadSections.map(({ section, rri }, index) => (
                  <button
                    key={section.id}
                    type="button"
                    onClick={() => onFocusMap(section.coordinate)}
                    className={`flex w-full items-center gap-3 rounded-2xl border p-3 text-left ${cardBg}`}
                  >
                    <div
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-xs font-black ${
                        rri.score === null
                          ? 'bg-slate-600/30 text-slate-400'
                          : index === 0
                          ? 'bg-amber-400 text-slate-950'
                          : 'bg-[#0F766E]/20 text-[#14B8A6]'
                      }`}
                    >
                      {rri.score !== null ? `#${index + 1}` : '—'}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className={`truncate text-xs font-extrabold ${titleText}`}>
                        {localizeDomainText(section.name, locale)}
                      </div>
                      <div className={`text-[10.5px] ${mutedText}`}>
                        {localizeDomainText(`Ward ${section.wardNumber}`, locale)} • {copy.cpRecurring}:{' '}
                        {section.recurringDefectsCount}
                      </div>
                    </div>
                    <div className="shrink-0 text-right">
                      <div className="hud-mono text-sm font-black text-[#14B8A6]">
                        {rri.score !== null ? rri.score : '—'}
                      </div>
                      <div className={`text-[9.5px] ${mutedText}`}>
                        {rri.score !== null ? 'RRI / 100' : copy.cpInsufficientData}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB 4: REPORTS */}
        {tab === 'track' && (
          <div className="space-y-2.5">
            <CityPulseIssueRadarMap
              reports={reports}
              sections={sections}
              locale={locale}
              onFocusMap={onFocusMap}
              onOpenFull2DMap={onOpenFull2DIssueMap}
            />

            <div
              className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-[10.5px] font-semibold ${subBoxBg} ${mutedText}`}
            >
              <span className="flex items-center gap-1.5">
                <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[#14B8A6]" />
                {confirmLimitNote ?? copy.cpOneLikeLimitNote}
              </span>
            </div>

            {reports.map((r) => {
              const priority =
                r.overrideScore ?? calculatePriorityScore(r.priorityInputs).effectiveScore;
              const isConfirmedByMe = confirmedReportIds.has(r.id) || Boolean(r.confirmedByMe);
              const isBusy = busyConfirmId === r.id;
              return (
                <div key={r.id} className={`rounded-2xl border p-3.5 space-y-2 ${cardBg}`}>
                  <div className="flex items-center justify-between gap-2">
                    <span className="hud-mono text-[10.5px] font-bold text-[#14B8A6]">{r.id}</span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                        isDark ? 'bg-white/10 text-slate-200' : 'bg-[#F1F0EA] text-[#14201E]'
                      }`}
                    >
                      {localizeDomainText(r.status.replace('_', ' '), locale)}
                    </span>
                  </div>
                  <h3 className={`text-xs font-bold ${titleText}`}>{r.title}</h3>
                  <p className={`text-[11px] ${mutedText}`}>
                    {localizeDomainText(r.corridor, locale)} • {copy.cpPriority} {priority}/100
                    {(r.reopenedCount ?? 0) > 0 && (
                      <span className="ml-1.5 rounded bg-rose-500/15 px-1.5 py-0.5 text-[10px] font-bold text-rose-500">
                        Reopened ×{r.reopenedCount}
                      </span>
                    )}
                  </p>

                  {/* CLOSE THE FRAUD LOOP: CITIZEN POST-REPAIR CONFIRMATION & AUTO-REOPEN */}
                  {r.status === 'resolved' && (
                    <div
                      className={`rounded-xl border p-2.5 text-[11px] space-y-1.5 ${
                        r.citizenRepairConfirmed
                          ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                          : 'border-amber-500/35 bg-amber-500/10 text-amber-800 dark:text-amber-200'
                      }`}
                    >
                      {r.citizenRepairConfirmed ? (
                        <div className="flex items-center gap-1.5 font-bold">
                          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                          <span>Citizen Confirmed Fixed on Site</span>
                        </div>
                      ) : (
                        <>
                          <div className="font-bold">
                            Did the repair actually fix this issue on site?
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            <button
                              type="button"
                              disabled={busyRepairFeedbackId === r.id}
                              onClick={() => handleCitizenRepairFeedback(r.id, true)}
                              className="rounded-lg bg-emerald-600 px-2.5 py-1 text-[10.5px] font-bold text-white hover:bg-emerald-500 disabled:opacity-50"
                            >
                              ✓ Yes — Fixed
                            </button>
                            <button
                              type="button"
                              disabled={busyRepairFeedbackId === r.id}
                              onClick={() => handleCitizenRepairFeedback(r.id, false)}
                              className="rounded-lg bg-rose-600 px-2.5 py-1 text-[10.5px] font-bold text-white hover:bg-rose-500 disabled:opacity-50"
                            >
                              ✗ Not Fixed (Auto-Reopen)
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  )}

                  <div className="flex items-center justify-between pt-1">
                    <button
                      type="button"
                      onClick={() => onFocusMap(r.coordinate)}
                      className="inline-flex items-center gap-1 text-[11px] font-bold text-[#14B8A6] hover:underline"
                    >
                      <MapPin className="h-3.5 w-3.5" />
                      {copy.cpLocateMap}
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      aria-pressed={isConfirmedByMe}
                      title={copy.cpOneLikeLimitNote}
                      onClick={() => handleToggleConfirmReport(r.id, r.confirmedByMe)}
                      className={`inline-flex h-7 items-center gap-1.5 rounded-lg border px-2.5 text-[11px] font-bold transition disabled:opacity-60 ${
                        isConfirmedByMe
                          ? 'border-[#0F766E] bg-[#0F766E] text-white'
                          : `${subBoxBg} ${titleText} hover:border-[#14B8A6]`
                      }`}
                    >
                      <ThumbsUp className={`h-3 w-3 ${isConfirmedByMe ? 'fill-current' : 'text-[#14B8A6]'}`} />
                      <span>
                        {isConfirmedByMe ? copy.cpConfirmedOneOfOne : copy.cpConfirmIssueBtn}
                      </span>
                      <span className="hud-mono">({r.confirmations})</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Real-Time Live Geo-Tagged Camera Modal */}
      <LiveGeoCameraModal
        open={cameraModalOpen}
        fallbackCoordinate={effectiveReportCoord}
        onClose={() => setCameraModalOpen(false)}
        onCaptured={(result) => void handleLiveGeoPhotoCaptured(result)}
      />
    </div>
  );
});
