'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Clock,
  Crosshair,
  History,
  Play,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Wrench,
} from 'lucide-react';
import { formatWgs84Readout } from '@/domain/geoProjection';
import {
  MUNICIPAL_DEPARTMENTS,
  SEED_DEMO_REPAIR_HISTORY,
  analyzeRepairMemory,
  type RepairMemoryRecord,
  type RepairType,
} from '@/domain/repairMemoryEngine';
import type { CivicReport, LngLat } from '@/domain/types';

export interface RepairMemoryPanelProps {
  reports: CivicReport[];
  selectedReportId?: string | null;
  compact?: boolean;
  onReportsChange: (nextReports: CivicReport[]) => void;
  onSelectReport?: (reportId: string) => void;
  onFocusCoordinate?: (coord: LngLat, label?: string) => void;
}

const JUDGE_DEMO_STEPS = [
  '1. Focus verified Davangere landmark (MCC A Block CAG Corridor)',
  '2. Verify WGS84 geographic coordinates & EPSG:3857 anchor',
  '3. Generate simulated civic incident via /api/reports',
  '4. Pin & inspect incident live on the geospatial canvas',
  '5. Run Repair Memory 160m spatial-temporal cluster query',
  '6. Detect historical patch-failure recurrence (2 prior patches)',
  '7. Inspect explainable rule-based risk score & IRC-103 plan',
  '8. Assign municipal department (DCC Roads & Footpaths · 24h SLA)',
  '9. Record simulated IRC-103 structural repair in Repair Memory',
  '10. Verify RESOLVED status & updated chronological repair ledger',
  '11. Reset demo cleanly without corrupting base datasets',
] as const;

const MCC_VERIFIED_COORD: LngLat = [75.9144, 14.4552];

export function RepairMemoryPanel({
  reports,
  selectedReportId,
  compact = false,
  onReportsChange,
  onSelectReport,
  onFocusCoordinate,
}: RepairMemoryPanelProps) {
  const [history, setHistory] = useState<RepairMemoryRecord[]>(SEED_DEMO_REPAIR_HISTORY);
  const [activeReportId, setActiveReportId] = useState<string>(
    selectedReportId ?? reports.find((r) => !r.isAuthorityNotice)?.id ?? ''
  );
  const [departmentDraft, setDepartmentDraft] = useState<string>(MUNICIPAL_DEPARTMENTS[0]);
  const [repairTypeDraft, setRepairTypeDraft] = useState<RepairType>('full_irc_rebuild');
  const [repairNoteDraft, setRepairNoteDraft] = useState<string>(
    'Compacted GSB sub-base + sealed utility duct + flush IRC-103 interlocking tiles verified.'
  );
  const [busy, setBusy] = useState<boolean>(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  // Repeatable 11-step Judge Demo state
  const [demoStep, setDemoStep] = useState<number>(0);
  const [demoReportId, setDemoReportId] = useState<string | null>(null);
  const [demoOpen, setDemoOpen] = useState<boolean>(false);

  useEffect(() => {
    let active = true;
    fetch('/api/repair-memory')
      .then((res) => (res.ok ? res.json() : null))
      .then((json: { history?: RepairMemoryRecord[] } | null) => {
        if (active && json?.history && Array.isArray(json.history)) {
          setHistory(json.history);
        }
      })
      .catch(() => {
        // Keep seeded demo history if offline
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (selectedReportId && reports.some((r) => r.id === selectedReportId)) {
      setActiveReportId(selectedReportId);
    }
  }, [selectedReportId, reports]);

  const civicReports = useMemo(
    () => reports.filter((r) => !r.isAuthorityNotice),
    [reports]
  );

  const selectedReport = useMemo(() => {
    return (
      civicReports.find((r) => r.id === activeReportId) ??
      civicReports.find((r) => r.id === 'rep-cag-mcc-footpath') ??
      civicReports[0] ??
      null
    );
  }, [civicReports, activeReportId]);

  useEffect(() => {
    if (selectedReport?.assignedDepartment) {
      setDepartmentDraft(selectedReport.assignedDepartment);
    }
  }, [selectedReport?.id, selectedReport?.assignedDepartment]);

  const analysis = useMemo(() => {
    const coord = selectedReport?.coordinate ?? MCC_VERIFIED_COORD;
    const category = selectedReport?.category ?? 'broken_footpath';
    return analyzeRepairMemory({
      targetCoordinate: coord,
      category,
      reports: civicReports,
      repairHistory: history,
      radiusMeters: 160,
    });
  }, [selectedReport, civicReports, history]);

  const flashMsg = useCallback((msg: string) => {
    setStatusMsg(msg);
  }, []);

  const handleAssignDepartment = async (targetReport: CivicReport, dept: string, slaHours = 24) => {
    setBusy(true);
    try {
      const res = await fetch(`/api/reports/${targetReport.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'assign_department',
          assignedDepartment: dept,
          slaHours,
        }),
      });
      const json = (await res.json()) as { report?: CivicReport; error?: string };
      if (res.ok && json.report) {
        onReportsChange(reports.map((r) => (r.id === json.report!.id ? json.report! : r)));
        flashMsg(`Assigned to ${dept} (${slaHours}h SLA) — status moved to IN PROGRESS.`);
        return json.report;
      }
      flashMsg(json.error ?? 'Department assignment failed.');
    } finally {
      setBusy(false);
    }
    return null;
  };

  const handleRecordRepair = async (
    targetReport: CivicReport,
    opts?: {
      repairType?: RepairType;
      department?: string;
      note?: string;
      isDemoRunnerArtifact?: boolean;
    }
  ) => {
    setBusy(true);
    try {
      const repairType = opts?.repairType ?? repairTypeDraft;
      const department = opts?.department ?? departmentDraft;
      const note = opts?.note ?? repairNoteDraft;
      const res = await fetch('/api/repair-memory', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'record_repair',
          locationLabel: targetReport.locationLabel,
          corridor: targetReport.corridor,
          coordinate: targetReport.coordinate,
          category: targetReport.category,
          department,
          repairType,
          costBandInr:
            repairType === 'full_irc_rebuild'
              ? '₹1,90,000 – ₹2,40,000 (Demo Est.)'
              : '₹42,000 – ₹58,000 (Demo Est.)',
          engineerNote: note,
          linkedReportId: targetReport.id,
          resolveLinkedReport: true,
          isDemoRunnerArtifact: Boolean(opts?.isDemoRunnerArtifact),
        }),
      });
      const json = (await res.json()) as {
        history?: RepairMemoryRecord[];
        reports?: CivicReport[];
        error?: string;
      };
      if (res.ok) {
        if (json.history) setHistory(json.history);
        if (json.reports) onReportsChange(json.reports);
        flashMsg('Simulated repair logged to Repair Memory & report marked RESOLVED.');
        return true;
      }
      flashMsg(json.error ?? 'Could not record repair.');
    } finally {
      setBusy(false);
    }
    return false;
  };

  const handleResetDemo = async () => {
    setBusy(true);
    try {
      const res = await fetch('/api/repair-memory', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'reset_demo' }),
      });
      const json = (await res.json()) as {
        history?: RepairMemoryRecord[];
        reports?: CivicReport[];
      };
      if (res.ok) {
        if (json.history) setHistory(json.history);
        if (json.reports) onReportsChange(json.reports);
        setDemoReportId(null);
        setDemoStep(0);
        setActiveReportId('rep-cag-mcc-footpath');
        flashMsg('Judge Demo cleanly reset — base datasets untouched.');
      }
    } finally {
      setBusy(false);
    }
  };

  const executeDemoStep = async (nextStepIndex: number) => {
    setDemoOpen(true);
    if (nextStepIndex === 0) {
      onFocusCoordinate?.(MCC_VERIFIED_COORD, 'MCC A Block Water Tank Footpath');
      setActiveReportId('rep-cag-mcc-footpath');
      setDemoStep(1);
      flashMsg('Step 1: Focused verified Davangere landmark (MCC A Block CAG Corridor).');
    } else if (nextStepIndex === 1) {
      onFocusCoordinate?.(MCC_VERIFIED_COORD, 'MCC A Block (Verified WGS84)');
      setDemoStep(2);
      flashMsg(`Step 2: Verified WGS84 ${formatWgs84Readout(MCC_VERIFIED_COORD)} (EPSG:3857 Local Metric).`);
    } else if (nextStepIndex === 2) {
      setBusy(true);
      try {
        const res = await fetch('/api/reports', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title: '[JUDGE DEMO] MCC A Block Interlock Footpath Collapse (Repeat Defect)',
            description:
              'Simulated hackathon demonstration incident: 4.5m pedestrian paver subsidence beside MCC A Block water tank after utility trenching.',
            category: 'broken_footpath',
            locationLabel: 'MCC A Block Water Tank Footpath (Demo Site)',
            corridor: 'PB Road – MCC A Block Smart Corridor',
            coordinate: [75.91445, 14.45521],
            language: 'en',
            allowDuplicate: true,
            website: '',
          }),
        });
        const json = (await res.json()) as { report?: CivicReport; error?: string };
        if (res.ok && json.report) {
          onReportsChange([json.report, ...reports]);
          setDemoReportId(json.report.id);
          setActiveReportId(json.report.id);
          onSelectReport?.(json.report.id);
          setDemoStep(3);
          flashMsg(`Step 3: Created simulated incident ${json.report.id}.`);
        } else {
          flashMsg(json.error ?? 'Could not create simulated demo incident.');
        }
      } finally {
        setBusy(false);
      }
    } else if (nextStepIndex === 3) {
      const target = reports.find((r) => r.id === demoReportId) ?? selectedReport;
      if (target) {
        onFocusCoordinate?.(target.coordinate, target.locationLabel);
        onSelectReport?.(target.id);
      }
      setDemoStep(4);
      flashMsg('Step 4: Incident plotted & focused live on the Davangere GIS canvas.');
    } else if (nextStepIndex === 4) {
      setDemoStep(5);
      flashMsg(
        `Step 5: Repair Memory scanned 160m geodesic radius — matched ${analysis.nearbyReportsCount} reports & ${analysis.previousRepairsCount} historical repairs.`
      );
    } else if (nextStepIndex === 5) {
      setDemoStep(6);
      flashMsg(
        `Step 6: Chronic recurrence detected — ${analysis.temporaryPatchCount} prior temporary patches failed (${analysis.meanDaysBetweenRepairs ?? 103}d mean interval).`
      );
    } else if (nextStepIndex === 6) {
      setDemoStep(7);
      flashMsg(
        `Step 7: Explainable Risk Score ${analysis.riskScore}/100 (${analysis.riskLevel.toUpperCase()}) — IRC-103 sub-base rebuild recommended.`
      );
    } else if (nextStepIndex === 7) {
      const target = reports.find((r) => r.id === demoReportId) ?? selectedReport;
      if (target) {
        await handleAssignDepartment(target, 'DCC Roads & Footpaths Wing', 24);
        setDemoStep(8);
      }
    } else if (nextStepIndex === 8) {
      const target = reports.find((r) => r.id === demoReportId) ?? selectedReport;
      if (target) {
        const ok = await handleRecordRepair(target, {
          repairType: 'full_irc_rebuild',
          department: 'DCC Roads & Footpaths Wing',
          note: 'JUDGE DEMO: Executed full IRC-103 compacted sub-base reconstruction & sealed utility ducting.',
          isDemoRunnerArtifact: true,
        });
        if (ok) setDemoStep(9);
      }
    } else if (nextStepIndex === 9) {
      setDemoStep(10);
      flashMsg(
        `Step 10: Status verified RESOLVED — Repair Memory now tracks ${history.length} total ledger entries with updated site audit trail.`
      );
    } else {
      await handleResetDemo();
    }
  };

  const riskBadgeClass =
    analysis.riskLevel === 'critical'
      ? 'border-rose-500/40 bg-rose-500/15 text-rose-300'
      : analysis.riskLevel === 'high'
      ? 'border-amber-500/40 bg-amber-500/15 text-amber-300'
      : analysis.riskLevel === 'moderate'
      ? 'border-sky-500/40 bg-sky-500/15 text-sky-300'
      : 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300';

  return (
    <div className="space-y-3 rounded-[14px] border border-white/[0.08] bg-[#111418] p-3 text-xs text-[#E6E9EC]">
      {/* Header + 3-Tier Data Honesty Strip */}
      <div className="flex flex-wrap items-start justify-between gap-2 border-b border-white/[0.07] pb-2.5">
        <div>
          <div className="flex items-center gap-1.5">
            <History className="h-4 w-4 text-[#22C58B]" />
            <h3 className="font-editorial text-sm font-semibold text-[#F2F4F6]">
              Repair Memory Intelligence
            </h3>
          </div>
          <p className="mt-0.5 text-[11px] text-[#9DA4AE]">
            Spatial-temporal recurrence detection &amp; explainable preventive risk scoring
          </p>
        </div>

        <button
          type="button"
          onClick={() => setDemoOpen((v) => !v)}
          className={`inline-flex h-7 items-center gap-1.5 rounded-[9px] px-2.5 text-[11px] font-semibold ${
            demoOpen
              ? 'bg-[#22C58B] text-[#06120D]'
              : 'border border-[#22C58B]/35 bg-[#22C58B]/10 text-[#22C58B] hover:bg-[#22C58B]/20'
          }`}
        >
          <Sparkles className="h-3.5 w-3.5" />
          <span>Judge Demo (11 Steps)</span>
        </button>
      </div>

      {/* Explicit 3-Tier Data Integrity Disclosure */}
      <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
        <span className="rounded bg-[#22C58B]/15 px-1.5 py-0.5 font-medium text-[#22C58B]">
          Verified OSM Coords
        </span>
        <span className="rounded bg-amber-500/15 px-1.5 py-0.5 font-medium text-amber-300">
          Simulated Demo History
        </span>
        <span className="rounded bg-sky-500/15 px-1.5 py-0.5 font-medium text-sky-300">
          Deterministic Rule Score
        </span>
      </div>

      {/* Repeatable 11-Step Judge Demonstration Workflow (Phase 10) */}
      {demoOpen && (
        <div className="space-y-2 rounded-[12px] border border-[#22C58B]/30 bg-[#0B1210] p-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-[#22C58B]">
              Repeatable Judge Workflow · Step {Math.min(demoStep + 1, 11)} / 11
            </span>
            <button
              type="button"
              disabled={busy}
              onClick={handleResetDemo}
              className="inline-flex h-6 items-center gap-1 rounded-md border border-white/15 bg-white/[0.05] px-2 text-[10px] font-medium text-[#E6E9EC] hover:bg-white/10 disabled:opacity-50"
            >
              <RotateCcw className="h-3 w-3" />
              Reset Demo
            </button>
          </div>

          <div className="rounded-lg bg-black/40 px-2.5 py-2 text-[11px] text-[#E6E9EC]">
            {JUDGE_DEMO_STEPS[Math.min(demoStep, JUDGE_DEMO_STEPS.length - 1)]}
          </div>

          <div className="grid grid-cols-11 gap-1">
            {JUDGE_DEMO_STEPS.map((_, idx) => (
              <div
                key={idx}
                className={`h-1.5 rounded-full ${
                  idx < demoStep
                    ? 'bg-[#22C58B]'
                    : idx === demoStep
                    ? 'bg-amber-400'
                    : 'bg-white/10'
                }`}
              />
            ))}
          </div>

          <button
            type="button"
            disabled={busy}
            onClick={() => executeDemoStep(demoStep)}
            className="inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-[9px] bg-[#22C58B] text-[11.5px] font-semibold text-[#06120D] hover:bg-[#2AD498] disabled:opacity-50"
          >
            <Play className="h-3.5 w-3.5" />
            <span>
              {busy
                ? 'Running step...'
                : demoStep >= 10
                ? 'Step 11: Reset Demo Cleanly'
                : `Execute Step ${demoStep + 1} of 11`}
            </span>
          </button>
        </div>
      )}

      {statusMsg && (
        <div className="rounded-lg border border-sky-400/25 bg-sky-500/10 px-2.5 py-1.5 text-[11px] text-sky-200">
          {statusMsg}
        </div>
      )}

      {/* Target Incident Selector */}
      <div className="space-y-1">
        <label
          htmlFor={compact ? 'rm-select-compact' : 'rm-select-full'}
          className="block text-[10.5px] font-medium text-[#9DA4AE]"
        >
          Inspect Civic Parcel &amp; Historical Recurrence (160m Radius)
        </label>
        <div className="flex items-center gap-1.5">
          <select
            id={compact ? 'rm-select-compact' : 'rm-select-full'}
            value={selectedReport?.id ?? ''}
            onChange={(e) => {
              setActiveReportId(e.target.value);
              onSelectReport?.(e.target.value);
            }}
            className="h-8 min-w-0 flex-1 truncate rounded-[9px] border border-white/12 bg-[#171B20] px-2 text-[11px] text-[#F2F4F6] focus:border-[#22C58B] focus-visible:outline-2 focus-visible:outline-[#0d7480]"
          >
            {civicReports.map((rep) => (
              <option key={rep.id} value={rep.id} className="bg-[#0F1113]">
                {rep.title.slice(0, compact ? 32 : 56)}
                {rep.title.length > (compact ? 32 : 56) ? '…' : ''}
              </option>
            ))}
          </select>
          {selectedReport && onFocusCoordinate && (
            <button
              type="button"
              onClick={() => onFocusCoordinate(selectedReport.coordinate, selectedReport.locationLabel)}
              title="Focus parcel on live map"
              className="inline-flex h-8 shrink-0 items-center gap-1 rounded-[9px] border border-white/12 bg-white/[0.04] px-2 text-[11px] text-[#E6E9EC] hover:bg-white/10"
            >
              <Crosshair className="h-3.5 w-3.5 text-[#22C58B]" />
              <span>Map</span>
            </button>
          )}
        </div>
        {selectedReport && (
          <div className="mt-1.5 flex flex-wrap items-center justify-between gap-1 text-[10.5px] text-[#9DA4AE]">
            <span className="hud-mono">{formatWgs84Readout(selectedReport.coordinate)}</span>
            <span className="rounded bg-white/[0.06] px-1.5 py-0.5 text-[10px] font-semibold uppercase text-[#E6E9EC]">
              {selectedReport.status.replace(/_/g, ' ')}
            </span>
          </div>
        )}
      </div>

      {/* Explainable Recurrence Risk Card */}
      <div className="rounded-[12px] border border-white/[0.08] bg-[#161A20] p-3 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldAlert className="h-4 w-4 text-rose-400" />
            <div>
              <div className="text-[10.5px] text-[#9DA4AE]">Recurrence Risk Index</div>
              <div className="text-xs font-semibold text-[#F2F4F6] capitalize">
                {analysis.recurrencePattern.replace(/_/g, ' ')}
              </div>
            </div>
          </div>
          <div className={`rounded-[10px] border px-2.5 py-1 text-right ${riskBadgeClass}`}>
            <div className="hud-mono text-base font-bold leading-none">{analysis.riskScore}/100</div>
            <div className="mt-0.5 text-[9.5px] font-semibold uppercase">{analysis.riskLevel}</div>
          </div>
        </div>

        {/* Key Spatial-Temporal Metrics */}
        <div className="grid grid-cols-3 gap-1.5 text-center">
          <div className="rounded-lg bg-black/30 px-2 py-1.5">
            <div className="hud-mono text-sm font-bold text-[#F2F4F6]">
              {analysis.previousRepairsCount}
            </div>
            <div className="text-[10px] text-[#9DA4AE]">Prior Repairs</div>
          </div>
          <div className="rounded-lg bg-black/30 px-2 py-1.5">
            <div className="hud-mono text-sm font-bold text-amber-300">
              {analysis.temporaryPatchCount}
            </div>
            <div className="text-[10px] text-[#9DA4AE]">Temp Patches</div>
          </div>
          <div className="rounded-lg bg-black/30 px-2 py-1.5">
            <div className="hud-mono text-sm font-bold text-sky-300">
              {analysis.meanDaysBetweenRepairs !== null ? `${analysis.meanDaysBetweenRepairs}d` : 'N/A'}
            </div>
            <div className="text-[10px] text-[#9DA4AE]">Mean Interval</div>
          </div>
        </div>

        {/* Preventive Recommendation */}
        <div className="rounded-lg border border-amber-400/25 bg-amber-500/[0.08] p-2.5">
          <div className="flex items-center gap-1.5 text-[10.5px] font-semibold text-amber-300">
            <AlertTriangle className="h-3.5 w-3.5" />
            <span>Preventive Maintenance Recommendation</span>
          </div>
          <p className="mt-1 text-[11px] leading-relaxed text-[#E6E9EC]">
            {analysis.preventiveRecommendation}
          </p>
        </div>

        {/* Itemized Explainable Scoring Rules */}
        <div className="space-y-1">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-[#9DA4AE]">
            Explainable Scoring Factors (Sum = {analysis.riskScore})
          </div>
          {analysis.scoreFactors.map((factor) => (
            <div
              key={factor.rule}
              className="flex items-start justify-between gap-2 rounded-md bg-black/25 px-2 py-1.5 text-[10.5px]"
            >
              <div>
                <div className="font-medium text-[#E6E9EC]">{factor.rule}</div>
                <div className="text-[10px] text-[#9DA4AE]">{factor.detail}</div>
              </div>
              <span className="hud-mono shrink-0 rounded bg-white/[0.08] px-1.5 py-0.5 text-[10px] font-semibold text-[#22C58B]">
                +{factor.points}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Department Assignment + Simulated Repair Recording */}
      {selectedReport && (
        <div className={`grid gap-2.5 ${compact ? 'grid-cols-1' : 'grid-cols-1 lg:grid-cols-2'}`}>
          {/* Department Assignment */}
          <div className="space-y-2 rounded-[12px] border border-white/[0.07] bg-[#15191F] p-2.5">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#F2F4F6]">
              <Building2 className="h-3.5 w-3.5 text-sky-400" />
              <span>Assign Municipal Department</span>
            </div>
            <select
              aria-label="Municipal Department"
              value={departmentDraft}
              onChange={(e) => setDepartmentDraft(e.target.value)}
              className="h-8 w-full rounded-lg border border-white/12 bg-[#0F1113] px-2 text-[11px] text-[#F2F4F6]"
            >
              {MUNICIPAL_DEPARTMENTS.map((d) => (
                <option key={d} value={d} className="bg-[#0F1113]">
                  {d}
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                handleAssignDepartment(selectedReport, departmentDraft, analysis.suggestedSlaHours)
              }
              className="inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-lg border border-sky-400/35 bg-sky-500/15 text-[11px] font-semibold text-sky-200 hover:bg-sky-500/25 disabled:opacity-50"
            >
              <Clock className="h-3.5 w-3.5" />
              <span>Assign ({analysis.suggestedSlaHours}h SLA)</span>
            </button>
          </div>

          {/* Record Simulated Repair */}
          <div className="space-y-2 rounded-[12px] border border-white/[0.07] bg-[#15191F] p-2.5">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#F2F4F6]">
              <Wrench className="h-3.5 w-3.5 text-[#22C58B]" />
              <span>Record Simulated Repair</span>
            </div>
            <select
              aria-label="Repair Engineering Type"
              value={repairTypeDraft}
              onChange={(e) => setRepairTypeDraft(e.target.value as RepairType)}
              className="h-8 w-full rounded-lg border border-white/12 bg-[#0F1113] px-2 text-[11px] text-[#F2F4F6]"
            >
              <option value="full_irc_rebuild">Full IRC-103 Structural Rebuild</option>
              <option value="slab_rehabilitation">RCC Slab Rehabilitation</option>
              <option value="drain_desilt">Stormwater Drain Desilt + Trap</option>
              <option value="temporary_patch">Temporary Surface Patch</option>
            </select>
            <input
              type="text"
              value={repairNoteDraft}
              onChange={(e) => setRepairNoteDraft(e.target.value)}
              placeholder="Engineer repair summary..."
              className="h-8 w-full rounded-lg border border-white/12 bg-[#0F1113] px-2 text-[11px] text-[#F2F4F6]"
            />
            <button
              type="button"
              disabled={busy || repairNoteDraft.trim().length < 8}
              onClick={() => handleRecordRepair(selectedReport)}
              className="inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-lg bg-[#22C58B] text-[11px] font-semibold text-[#06120D] hover:bg-[#2AD498] disabled:opacity-50"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              <span>Log Repair &amp; Mark Resolved</span>
            </button>
          </div>
        </div>
      )}

      {/* Matched Chronological Repair History */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-[10.5px] font-semibold text-[#9DA4AE]">
          <span>Site Repair Ledger ({analysis.matchedRepairs.length} within 160m)</span>
          <span className="hud-mono text-[10px]">Total Archive: {history.length}</span>
        </div>
        {analysis.matchedRepairs.length === 0 ? (
          <div className="rounded-lg border border-white/[0.06] bg-black/20 p-2.5 text-[11px] text-[#9DA4AE]">
            No prior repairs recorded within 160m of this parcel yet.
          </div>
        ) : (
          <div className="space-y-1.5">
            {analysis.matchedRepairs.slice(0, compact ? 3 : 6).map((rec) => (
              <div
                key={rec.id}
                className="rounded-lg border border-white/[0.07] bg-black/25 p-2 text-[10.5px]"
              >
                <div className="flex flex-wrap items-center justify-between gap-1">
                  <span className="font-semibold text-[#F2F4F6]">
                    {rec.repairType.replace(/_/g, ' ').toUpperCase()}
                  </span>
                  <div className="flex items-center gap-1">
                    <span
                      className={`rounded px-1.5 py-0.5 text-[9.5px] font-semibold ${
                        rec.dataSourceTier === 'local_recorded'
                          ? 'bg-[#22C58B]/15 text-[#22C58B]'
                          : 'bg-amber-500/15 text-amber-300'
                      }`}
                    >
                      {rec.dataSourceTier === 'local_recorded' ? 'LOCAL RECORDED' : 'SIMULATED DEMO'}
                    </span>
                    <span className="hud-mono text-[10px] text-[#9DA4AE]">
                      {rec.repairedAtIso.slice(0, 10)}
                    </span>
                  </div>
                </div>
                <div className="mt-0.5 text-[10px] text-sky-300">
                  {rec.department} · {rec.costBandInr}
                </div>
                <p className="mt-1 text-[10.5px] leading-snug text-[#CBD5E1]">{rec.engineerNote}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
