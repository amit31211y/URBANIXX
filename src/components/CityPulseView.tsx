'use client';

import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  MapPin,
  SlidersHorizontal,
  Wrench,
} from 'lucide-react';
import { calculatePriorityScore } from '@/domain/priorityScore';
import type {
  BusVehicleState,
  CivicReport,
  IssueCategory,
  LngLat,
  ReportStatus,
} from '@/domain/types';
import { useLocale } from '@/i18n/LocaleContext';
import { Davangere3DMap } from './Davangere3DMap';
import { DataStatusBadge, ReportStatusBadge } from './ui/StatusBadge';

interface CityPulseViewProps {
  vehicles: BusVehicleState[];
  reports: CivicReport[];
  onReportUpdated: (updated: CivicReport) => void;
}

const FACTOR_LABELS: Record<string, string> = {
  severity: 'Severity (30%)',
  pedestrianImpact: 'Pedestrian Impact (20%)',
  safetyRisk: 'Safety Risk (20%)',
  repeatHistory: 'Repeat History (15%)',
  locationImportance: 'Location Importance (15%)',
};

export function CityPulseView({
  vehicles,
  reports,
  onReportUpdated,
}: CityPulseViewProps) {
  const { t } = useLocale();
  const [categoryFilter, setCategoryFilter] = useState<IssueCategory | 'all'>('all');
  const [selectedId, setSelectedId] = useState<string>(reports[0]?.id ?? '');
  const [focusCoord, setFocusCoord] = useState<LngLat | null>(null);

  // Admin review state
  const [nextStatus, setNextStatus] = useState<ReportStatus>('verified');
  const [overrideScore, setOverrideScore] = useState<string>('');
  const [overrideReason, setOverrideReason] = useState<string>('');
  const [reviewMessage, setReviewMessage] = useState<string | null>(null);
  const [reviewError, setReviewError] = useState<string | null>(null);
  const [savingReview, setSavingReview] = useState(false);

  const filteredReports = useMemo(() => {
    if (categoryFilter === 'all') return reports;
    return reports.filter((r) => r.category === categoryFilter);
  }, [reports, categoryFilter]);

  const selectedReport =
    filteredReports.find((r) => r.id === selectedId) ?? filteredReports[0] ?? null;

  const priorityResult = useMemo(() => {
    if (!selectedReport) return null;
    const override =
      selectedReport.overrideScore !== null && selectedReport.overrideReason
        ? { score: selectedReport.overrideScore, reason: selectedReport.overrideReason }
        : null;
    return calculatePriorityScore(selectedReport.priorityInputs, override);
  }, [selectedReport]);

  const selectReport = (rep: CivicReport) => {
    setSelectedId(rep.id);
    setFocusCoord(rep.coordinate);
    setNextStatus(rep.status);
    setOverrideScore(rep.overrideScore !== null ? String(rep.overrideScore) : '');
    setOverrideReason(rep.overrideReason ?? '');
    setReviewMessage(null);
    setReviewError(null);
  };

  const handleSaveReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedReport) return;
    setSavingReview(true);
    setReviewMessage(null);
    setReviewError(null);

    try {
      const parsedOverride =
        overrideScore.trim() === '' ? null : Number(overrideScore.trim());
      const res = await fetch(`/api/reports/${selectedReport.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'review',
          status: nextStatus,
          overrideScore: parsedOverride,
          overrideReason: parsedOverride !== null ? overrideReason : null,
        }),
      });
      const json = (await res.json()) as { report?: CivicReport; error?: string };
      if (!res.ok || !json.report) {
        setReviewError(json.error ?? 'Could not save review update.');
      } else {
        onReportUpdated(json.report);
        setReviewMessage('Review status and priority saved.');
      }
    } catch {
      setReviewError('Network error while saving review.');
    } finally {
      setSavingReview(false);
    }
  };

  const resolvedCount = reports.filter((r) => r.status === 'resolved').length;
  const openCount = reports.filter((r) => r.status !== 'resolved' && r.status !== 'rejected').length;

  return (
    <section className="mx-auto max-w-[1440px] px-4 py-6 lg:px-6">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#172B3A]">
            {t.cityPulse.title}
          </h1>
          <p className="mt-1 text-sm text-[#4A5B68]">{t.cityPulse.subtitle}</p>
        </div>

        {/* Real record counts (no fabricated statistics) */}
        <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
          <span className="rounded-lg border border-[#D5DBD6] bg-white px-3 py-1.5 text-[#172B3A]">
            Open Records: {openCount}
          </span>
          <span className="rounded-lg border border-[#14705F] bg-[#E3F1EE] px-3 py-1.5 text-[#14705F]">
            Resolved with Evidence: {resolvedCount}
          </span>
          <DataStatusBadge status="DEMO_SIMULATED" />
        </div>
      </div>

      {/* Category Filter Pills */}
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <SlidersHorizontal className="h-4 w-4 text-[#4A5B68]" aria-hidden="true" />
        <button
          type="button"
          onClick={() => setCategoryFilter('all')}
          className={`min-h-[38px] rounded-full px-3.5 py-1.5 text-xs font-semibold ${
            categoryFilter === 'all'
              ? 'bg-[#172B3A] text-white'
              : 'border border-[#D5DBD6] bg-white text-[#172B3A] hover:bg-[#E3F1EE]'
          }`}
        >
          {t.cityPulse.filterAll} ({reports.length})
        </button>
        {(
          [
            'broken_footpath',
            'bus_stop_damage',
            'missing_crossing',
            'drainage_flooding',
            'streetlight_out',
          ] as IssueCategory[]
        ).map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setCategoryFilter(cat)}
            className={`min-h-[38px] rounded-full px-3.5 py-1.5 text-xs font-semibold ${
              categoryFilter === cat
                ? 'bg-[#14705F] text-white'
                : 'border border-[#D5DBD6] bg-white text-[#172B3A] hover:bg-[#E3F1EE]'
            }`}
          >
            {t.categories[cat]}
          </button>
        ))}
      </div>

      <div className="grid gap-5 lg:grid-cols-12">
        {/* Map + Issue List */}
        <div className="space-y-4 lg:col-span-7">
          <Davangere3DMap
            vehicles={vehicles}
            reports={filteredReports}
            selectedBusId={null}
            followBusId={null}
            selectedStopId={null}
            selectedReportId={selectedReport?.id ?? null}
            focusCoordinate={focusCoord}
            compact
            initialLayers={{
              buildings: true,
              buses: false,
              routes: true,
              stops: true,
              walkability: true,
              issues: true,
              hospitals: true,
            }}
            onSelectReport={selectReport}
          />

          {/* Compact Issue Selector Strip */}
          <div className="grid gap-2.5 sm:grid-cols-2">
            {filteredReports.map((rep) => {
              const score = calculatePriorityScore(
                rep.priorityInputs,
                rep.overrideScore !== null && rep.overrideReason
                  ? { score: rep.overrideScore, reason: rep.overrideReason }
                  : null
              );
              const active = rep.id === selectedReport?.id;
              return (
                <button
                  key={rep.id}
                  type="button"
                  onClick={() => selectReport(rep)}
                  className={`rounded-xl border p-3.5 text-left transition-colors ${
                    active
                      ? 'border-2 border-[#14705F] bg-[#E3F1EE]/70'
                      : 'border-[#D5DBD6] bg-white hover:bg-[#F4F5F1]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <ReportStatusBadge status={rep.status} />
                    <span className="rounded-md bg-[#172B3A] px-2 py-0.5 text-xs font-bold text-white">
                      {score.effectiveScore}/100
                    </span>
                  </div>
                  <h3 className="mt-2 text-sm font-bold text-[#172B3A]">{rep.title}</h3>
                  <p className="mt-1 flex items-center gap-1 text-xs text-[#4A5B68]">
                    <MapPin className="h-3.5 w-3.5 shrink-0" /> {rep.locationLabel}
                  </p>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right Intelligence & Explainable Priority Detail Panel */}
        <div className="lg:col-span-5">
          {selectedReport && priorityResult ? (
            <div className="space-y-4 rounded-2xl border border-[#D5DBD6] bg-white p-5 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <ReportStatusBadge status={selectedReport.status} />
                <DataStatusBadge status={selectedReport.statusLabel} compact />
              </div>

              <div>
                <h2 className="text-lg font-bold text-[#172B3A]">{selectedReport.title}</h2>
                <p className="mt-1 text-xs text-[#4A5B68]">
                  {selectedReport.locationLabel} · {t.categories[selectedReport.category]}
                </p>
                <p className="mt-2.5 text-sm leading-relaxed text-[#172B3A]">
                  {selectedReport.description}
                </p>
              </div>

              {/* Explainable Priority Score Breakdown */}
              <div className="rounded-xl border border-[#D5DBD6] bg-[#F4F5F1] p-4">
                <div className="flex items-center justify-between">
                  <div>
                    <span className="text-xs font-bold uppercase tracking-wider text-[#4A5B68]">
                      {t.cityPulse.whyThisScore}
                    </span>
                    <div className="mt-0.5 text-2xl font-bold text-[#172B3A]">
                      {priorityResult.effectiveScore}{' '}
                      <span className="text-sm font-medium text-[#4A5B68]">/ 100</span>
                    </div>
                  </div>
                  <span className="rounded-lg bg-[#E9A23B] px-2.5 py-1 text-xs font-bold uppercase text-[#172B3A]">
                    {priorityResult.level}
                  </span>
                </div>

                {priorityResult.overrideScore !== null && (
                  <div className="mt-2 rounded-lg bg-[#FCF1DE] p-2.5 text-xs text-[#172B3A]">
                    <strong>Admin Override Active:</strong> Original formula score was{' '}
                    <strong>{priorityResult.score}</strong>. Reason: {priorityResult.overrideReason}
                  </div>
                )}

                <div className="mt-3 space-y-2">
                  {priorityResult.breakdown.map((row) => (
                    <div key={row.key} className="text-xs">
                      <div className="flex justify-between text-[#172B3A]">
                        <span>{FACTOR_LABELS[row.key] ?? row.key}</span>
                        <span className="font-semibold">
                          {row.input.toFixed(2)} × {Math.round(row.weight * 100)} ={' '}
                          <strong>+{row.contribution}</strong>
                        </span>
                      </div>
                      <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-[#D5DBD6]">
                        <div
                          className="h-full rounded-full bg-[#14705F]"
                          style={{ width: `${Math.round(row.input * 100)}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>

                <p className="mt-3 text-[11px] text-[#4A5B68]">
                  {t.cityPulse.weightsDisclaimer}
                </p>
              </div>

              {/* Before / After Repair Evidence */}
              {selectedReport.repairEvidence && (
                <div className="rounded-xl border-2 border-[#14705F] bg-[#E3F1EE]/60 p-4">
                  <div className="flex items-center gap-2 text-sm font-bold text-[#14705F]">
                    <CheckCircle2 className="h-4 w-4" />
                    <span>{t.cityPulse.beforeAfterTitle}</span>
                  </div>
                  <div className="mt-3 grid gap-3 sm:grid-cols-2">
                    <div className="rounded-lg bg-white p-3 text-xs">
                      <div className="font-bold text-[#B42318]">
                        {t.cityPulse.beforeLabel} ({selectedReport.repairEvidence.beforeDate})
                      </div>
                      <p className="mt-1 text-[#172B3A]">
                        {selectedReport.repairEvidence.beforeSummary}
                      </p>
                    </div>
                    <div className="rounded-lg bg-white p-3 text-xs">
                      <div className="font-bold text-[#14705F]">
                        {t.cityPulse.afterLabel} ({selectedReport.repairEvidence.afterDate})
                      </div>
                      <p className="mt-1 text-[#172B3A]">
                        {selectedReport.repairEvidence.afterSummary}
                      </p>
                    </div>
                  </div>
                  <div className="mt-2.5 flex items-center gap-1.5 text-xs font-semibold text-[#172B3A]">
                    <ArrowRight className="h-3.5 w-3.5 text-[#14705F]" />
                    <span>
                      {t.cityPulse.walkabilityGain}: {selectedReport.repairEvidence.walkabilityDelta}
                    </span>
                  </div>
                </div>
              )}

              {/* Civic Review & Status Update Workflow */}
              <form
                onSubmit={handleSaveReview}
                className="rounded-xl border border-[#D5DBD6] bg-[#F4F5F1] p-4 space-y-3"
              >
                <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#172B3A]">
                  <Wrench className="h-3.5 w-3.5 text-[#14705F]" />
                  <span>{t.cityPulse.adminWorkflow}</span>
                </div>

                <label className="block text-xs font-semibold text-[#172B3A]">
                  {t.cityPulse.updateStatus}
                  <select
                    value={nextStatus}
                    onChange={(e) => setNextStatus(e.target.value as ReportStatus)}
                    className="mt-1 block min-h-[42px] w-full rounded-lg border border-[#6B7782] bg-white px-3 text-xs text-[#172B3A]"
                  >
                    {(
                      [
                        'submitted',
                        'under_review',
                        'verified',
                        'in_progress',
                        'resolved',
                        'rejected',
                      ] as ReportStatus[]
                    ).map((st) => (
                      <option key={st} value={st}>
                        {t.reportStatuses[st]}
                      </option>
                    ))}
                  </select>
                </label>

                <div className="grid gap-2 sm:grid-cols-2">
                  <label className="block text-xs font-semibold text-[#172B3A]">
                    {t.cityPulse.overridePriority}
                    <input
                      type="number"
                      min={0}
                      max={100}
                      step={0.5}
                      value={overrideScore}
                      onChange={(e) => setOverrideScore(e.target.value)}
                      placeholder="Leave blank for formula"
                      className="mt-1 block min-h-[40px] w-full rounded-lg border border-[#6B7782] bg-white px-2.5 text-xs"
                    />
                  </label>
                  <label className="block text-xs font-semibold text-[#172B3A]">
                    Override Reason
                    <input
                      type="text"
                      value={overrideReason}
                      onChange={(e) => setOverrideReason(e.target.value)}
                      placeholder={t.cityPulse.overrideReasonPlaceholder}
                      className="mt-1 block min-h-[40px] w-full rounded-lg border border-[#6B7782] bg-white px-2.5 text-xs"
                    />
                  </label>
                </div>

                {reviewError && <p className="text-xs font-semibold text-[#B42318]">{reviewError}</p>}
                {reviewMessage && (
                  <p className="text-xs font-semibold text-[#14705F]">{reviewMessage}</p>
                )}

                <button
                  type="submit"
                  disabled={savingReview}
                  className="inline-flex min-h-[42px] w-full items-center justify-center rounded-xl bg-[#14705F] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0F594B] disabled:opacity-60"
                >
                  {savingReview ? 'Saving...' : t.cityPulse.applyUpdate}
                </button>
              </form>
            </div>
          ) : (
            <div className="rounded-2xl border border-[#D5DBD6] bg-white p-6 text-sm text-[#4A5B68]">
              Select an issue on the map or list to inspect its priority score and repair status.
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
