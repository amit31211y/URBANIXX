'use client';

import React, { useState } from 'react';
import {
  Camera,
  CheckCircle2,
  MapPin,
  MessageSquare,
  PlusCircle,
  Send,
  ThumbsUp,
} from 'lucide-react';
import { CORRIDOR_NODES } from '@/data/davangereGeo';
import type { CivicReport, IssueCategory } from '@/domain/types';
import { useLocale } from '@/i18n/LocaleContext';
import { DataStatusBadge, ReportStatusBadge } from './ui/StatusBadge';

interface CommunityViewProps {
  reports: CivicReport[];
  onReportCreated: (created: CivicReport) => void;
  onReportUpdated: (updated: CivicReport) => void;
}

export function CommunityView({
  reports,
  onReportCreated,
  onReportUpdated,
}: CommunityViewProps) {
  const { locale, t } = useLocale();
  const [tab, setTab] = useState<'feed' | 'report' | 'repairs'>('feed');
  const [confirmedIds, setConfirmedIds] = useState<Set<string>>(() => {
    const initial = new Set<string>(reports.filter((r) => r.confirmedByMe).map((r) => r.id));
    if (typeof window !== 'undefined') {
      try {
        const stored = JSON.parse(window.localStorage.getItem('urx_confirmed_reports_v1') || '[]');
        if (Array.isArray(stored)) stored.forEach((id: string) => initial.add(id));
      } catch {
        // ignore storage errors
      }
    }
    return initial;
  });
  const [busyConfirmId, setBusyConfirmId] = useState<string | null>(null);
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>({});
  const [postingCommentId, setPostingCommentId] = useState<string | null>(null);

  // New report form state
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<IssueCategory>('broken_footpath');
  const [locationNodeId, setLocationNodeId] = useState(CORRIDOR_NODES[0]?.id ?? 'node-railway');
  const [description, setDescription] = useState('');
  const [photoDataUrl, setPhotoDataUrl] = useState<string | null>(null);
  const [honeypot, setHoneypot] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitSuccess, setSubmitSuccess] = useState<string | null>(null);

  const handleConfirm = async (reportId: string) => {
    if (busyConfirmId === reportId) return;
    const alreadyLiked = confirmedIds.has(reportId);
    setBusyConfirmId(reportId);
    try {
      const res = await fetch(`/api/reports/${reportId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: alreadyLiked ? 'unconfirm' : 'confirm' }),
      });
      const json = (await res.json()) as {
        report?: CivicReport;
        alreadyConfirmed?: boolean;
        confirmedByMe?: boolean;
      };
      if (json.report) {
        onReportUpdated(json.report);
      }
      if (res.ok || res.status === 409) {
        setConfirmedIds((prev) => {
          const next = new Set(prev);
          if (res.status === 409 || json.confirmedByMe) {
            next.add(reportId);
          } else {
            next.delete(reportId);
          }
          try {
            window.localStorage.setItem('urx_confirmed_reports_v1', JSON.stringify(Array.from(next)));
          } catch {
            // ignore
          }
          return next;
        });
      }
    } catch {
      // Non-fatal UI feedback handled gracefully
    } finally {
      setBusyConfirmId(null);
    }
  };

  const handleAddComment = async (reportId: string) => {
    const text = (commentDrafts[reportId] ?? '').trim();
    if (text.length < 3) return;
    setPostingCommentId(reportId);
    try {
      const res = await fetch(`/api/reports/${reportId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'comment',
          authorLabel: 'Davangere Citizen',
          text,
          language: locale,
        }),
      });
      const json = (await res.json()) as { report?: CivicReport };
      if (res.ok && json.report) {
        onReportUpdated(json.report);
        setCommentDrafts((prev) => ({ ...prev, [reportId]: '' }));
      }
    } finally {
      setPostingCommentId(null);
    }
  };

  const handlePhotoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) {
      setPhotoDataUrl(null);
      return;
    }
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setSubmitError('Please upload a JPEG, PNG, or WebP image.');
      return;
    }
    if (file.size > 1_400_000) {
      setSubmitError('Image is larger than 1.4 MB. Please choose a smaller photo.');
      return;
    }
    setSubmitError(null);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setPhotoDataUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSubmitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setSubmitError(null);
    setSubmitSuccess(null);

    const node = CORRIDOR_NODES.find((n) => n.id === locationNodeId) ?? CORRIDOR_NODES[0]!;

    try {
      const res = await fetch('/api/reports', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title,
          category,
          locationLabel: node.name,
          corridor: 'Davangere Pilot Corridor',
          coordinate: node.coordinate,
          description,
          language: locale,
          photoDataUrl,
          website: honeypot,
        }),
      });
      const json = (await res.json()) as { report?: CivicReport; error?: string };
      if (!res.ok || !json.report) {
        setSubmitError(json.error ?? 'Could not submit report. Check your inputs.');
      } else {
        onReportCreated(json.report);
        setTitle('');
        setDescription('');
        setPhotoDataUrl(null);
        setSubmitSuccess(t.community.submitSuccess);
        setTab('feed');
      }
    } catch {
      setSubmitError('Network error while submitting report.');
    } finally {
      setSubmitting(false);
    }
  };

  const repairedReports = reports.filter((r) => r.repairEvidence !== null || r.status === 'resolved');

  return (
    <section className="mx-auto max-w-[1440px] px-4 py-6 lg:px-6">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#172B3A]">
            {t.community.title}
          </h1>
          <p className="mt-1 text-sm text-[#4A5B68]">{t.community.subtitle}</p>
        </div>

        {/* Sub-navigation Tabs */}
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setTab('feed')}
            className={`min-h-[44px] rounded-xl px-4 py-2 text-sm font-semibold ${
              tab === 'feed'
                ? 'bg-[#172B3A] text-white'
                : 'border border-[#D5DBD6] bg-white text-[#172B3A] hover:bg-[#E3F1EE]'
            }`}
          >
            {t.community.feedTab} ({reports.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('report')}
            className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-4 py-2 text-sm font-semibold ${
              tab === 'report'
                ? 'bg-[#14705F] text-white'
                : 'border border-[#14705F] bg-[#E3F1EE] text-[#14705F] hover:bg-[#14705F] hover:text-white'
            }`}
          >
            <PlusCircle className="h-4 w-4" />
            <span>{t.community.reportTab}</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('repairs')}
            className={`min-h-[44px] rounded-xl px-4 py-2 text-sm font-semibold ${
              tab === 'repairs'
                ? 'bg-[#172B3A] text-white'
                : 'border border-[#D5DBD6] bg-white text-[#172B3A] hover:bg-[#E3F1EE]'
            }`}
          >
            {t.community.repairsTab} ({repairedReports.length})
          </button>
        </div>
      </div>

      {/* Honest Demo / Persistence Notice */}
      <div className="mb-5 rounded-xl border border-[#D5DBD6] bg-white px-4 py-3 text-xs text-[#4A5B68]">
        {t.community.demoDataNote}
      </div>

      {submitSuccess && (
        <div className="mb-5 flex items-center gap-2 rounded-xl border border-[#14705F] bg-[#E3F1EE] px-4 py-3 text-sm font-semibold text-[#14705F]">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{submitSuccess}</span>
        </div>
      )}

      {/* TAB 1: LOCAL FEED */}
      {tab === 'feed' && (
        <div className="grid gap-5 lg:grid-cols-2">
          {reports.map((rep) => {
            const isConfirmed = confirmedIds.has(rep.id);
            return (
              <article
                key={rep.id}
                className="flex flex-col justify-between rounded-2xl border border-[#D5DBD6] bg-white p-5 shadow-sm"
              >
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <ReportStatusBadge status={rep.status} />
                    <div className="flex items-center gap-2">
                      <span className="rounded-md bg-[#F4F5F1] px-2 py-0.5 text-[11px] font-semibold uppercase text-[#4A5B68]">
                        {rep.language}
                      </span>
                      <DataStatusBadge status={rep.statusLabel} compact />
                    </div>
                  </div>

                  <h2 className="mt-3 text-base font-bold text-[#172B3A]">{rep.title}</h2>
                  <p className="mt-1 flex items-center gap-1.5 text-xs font-medium text-[#4A5B68]">
                    <MapPin className="h-3.5 w-3.5 text-[#14705F]" />
                    <span>
                      {rep.locationLabel} · {t.categories[rep.category]}
                    </span>
                  </p>
                  <p className="mt-2.5 text-sm leading-relaxed text-[#172B3A]">
                    {rep.description}
                  </p>

                  {rep.photoDataUrl && (
                    <div className="mt-3 overflow-hidden rounded-xl border border-[#D5DBD6]">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={rep.photoDataUrl}
                        alt={`Submitted observation at ${rep.locationLabel}`}
                        className="max-h-56 w-full object-cover"
                      />
                    </div>
                  )}
                </div>

                {/* Interactions: Confirm + Comments */}
                <div className="mt-4 border-t border-[#D5DBD6] pt-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => handleConfirm(rep.id)}
                      disabled={isConfirmed}
                      className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                        isConfirmed
                          ? 'bg-[#E3F1EE] text-[#14705F]'
                          : 'border border-[#D5DBD6] bg-[#F4F5F1] text-[#172B3A] hover:bg-[#E3F1EE]'
                      }`}
                    >
                      <ThumbsUp className="h-3.5 w-3.5" />
                      <span>
                        {isConfirmed ? t.community.confirmed : t.community.confirmHelpful} (
                        {rep.confirmations})
                      </span>
                    </button>

                    <span className="inline-flex items-center gap-1 text-xs text-[#4A5B68]">
                      <MessageSquare className="h-3.5 w-3.5" />
                      {rep.comments.length} {t.community.commentsTitle}
                    </span>
                  </div>

                  {/* Comment List */}
                  {rep.comments.length > 0 && (
                    <ul className="mt-3 space-y-2">
                      {rep.comments.map((c) => (
                        <li
                          key={c.id}
                          className="rounded-xl bg-[#F4F5F1] px-3 py-2 text-xs text-[#172B3A]"
                        >
                          <div className="flex items-center justify-between font-semibold text-[#4A5B68]">
                            <span>{c.authorLabel}</span>
                            <span className="uppercase">{c.language}</span>
                          </div>
                          <p className="mt-0.5">{c.text}</p>
                        </li>
                      ))}
                    </ul>
                  )}

                  {/* Add Comment */}
                  <div className="mt-3 flex gap-2">
                    <input
                      type="text"
                      value={commentDrafts[rep.id] ?? ''}
                      onChange={(e) =>
                        setCommentDrafts((prev) => ({ ...prev, [rep.id]: e.target.value }))
                      }
                      placeholder={t.community.addCommentPlaceholder}
                      aria-label={t.community.addCommentPlaceholder}
                      className="min-h-[40px] flex-1 rounded-xl border border-[#6B7782] bg-white px-3 text-xs text-[#172B3A]"
                    />
                    <button
                      type="button"
                      disabled={postingCommentId === rep.id}
                      onClick={() => handleAddComment(rep.id)}
                      className="inline-flex min-h-[40px] items-center gap-1 rounded-xl bg-[#172B3A] px-3.5 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50"
                    >
                      <Send className="h-3.5 w-3.5" />
                      <span>{t.community.postComment}</span>
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* TAB 2: REPORT AN ISSUE */}
      {tab === 'report' && (
        <form
          onSubmit={handleSubmitReport}
          className="mx-auto max-w-2xl space-y-4 rounded-2xl border border-[#D5DBD6] bg-white p-6 shadow-sm"
        >
          <h2 className="text-lg font-bold text-[#172B3A]">{t.community.formTitle}</h2>

          {/* Hidden honeypot field against automated spam */}
          <input
            type="text"
            tabIndex={-1}
            autoComplete="off"
            value={honeypot}
            onChange={(e) => setHoneypot(e.target.value)}
            className="hidden"
            aria-hidden="true"
          />

          <label className="block text-sm font-semibold text-[#172B3A]">
            {t.community.titleLabel}
            <input
              type="text"
              required
              minLength={5}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Broken footpath slab outside Vidyanagara Bus Stop"
              className="mt-1.5 block min-h-[46px] w-full rounded-xl border border-[#6B7782] bg-[#F4F5F1] px-3.5 text-sm text-[#172B3A]"
            />
          </label>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block text-sm font-semibold text-[#172B3A]">
              {t.community.categoryLabel}
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as IssueCategory)}
                className="mt-1.5 block min-h-[46px] w-full rounded-xl border border-[#6B7782] bg-[#F4F5F1] px-3 text-sm text-[#172B3A]"
              >
                {(Object.keys(t.categories) as IssueCategory[]).map((cat) => (
                  <option key={cat} value={cat}>
                    {t.categories[cat]}
                  </option>
                ))}
              </select>
            </label>

            <label className="block text-sm font-semibold text-[#172B3A]">
              {t.community.locationLabel}
              <select
                value={locationNodeId}
                onChange={(e) => setLocationNodeId(e.target.value)}
                className="mt-1.5 block min-h-[46px] w-full rounded-xl border border-[#6B7782] bg-[#F4F5F1] px-3 text-sm text-[#172B3A]"
              >
                {CORRIDOR_NODES.map((n) => (
                  <option key={n.id} value={n.id}>
                    {n.name}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <label className="block text-sm font-semibold text-[#172B3A]">
            {t.community.descriptionLabel}
            <textarea
              required
              minLength={10}
              rows={4}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe the barrier, lighting issue, or bus stop condition clearly..."
              className="mt-1.5 block w-full rounded-xl border border-[#6B7782] bg-[#F4F5F1] p-3.5 text-sm text-[#172B3A]"
            />
          </label>

          <label className="block text-sm font-semibold text-[#172B3A]">
            <span className="inline-flex items-center gap-1.5">
              <Camera className="h-4 w-4 text-[#14705F]" />
              {t.community.photoLabel}
            </span>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={handlePhotoChange}
              className="mt-1.5 block w-full rounded-xl border border-dashed border-[#6B7782] bg-[#F4F5F1] p-3 text-xs text-[#172B3A]"
            />
          </label>

          <p className="text-xs text-[#4A5B68]">{t.community.photoPrivacyNote}</p>

          {submitError && (
            <p className="rounded-xl bg-[#FDECEA] px-3.5 py-2.5 text-xs font-semibold text-[#B42318]">
              {submitError}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="inline-flex min-h-[48px] w-full items-center justify-center rounded-xl bg-[#14705F] px-5 py-3 text-sm font-bold text-white hover:bg-[#0F594B] disabled:opacity-60"
          >
            {submitting ? t.community.submitting : t.community.submitReport}
          </button>
        </form>
      )}

      {/* TAB 3: VERIFIED REPAIRS */}
      {tab === 'repairs' && (
        <div className="grid gap-5 lg:grid-cols-2">
          {repairedReports.map((rep) => (
            <article
              key={rep.id}
              className="rounded-2xl border-2 border-[#14705F] bg-white p-5 shadow-sm"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <ReportStatusBadge status={rep.status} />
                <DataStatusBadge status={rep.statusLabel} compact />
              </div>
              <h2 className="mt-3 text-lg font-bold text-[#172B3A]">{rep.title}</h2>
              <p className="mt-1 text-xs text-[#4A5B68]">{rep.locationLabel}</p>

              {rep.repairEvidence && (
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  <div className="rounded-xl border border-[#B42318]/30 bg-[#FDECEA]/60 p-3.5 text-xs">
                    <div className="font-bold text-[#B42318]">
                      Before ({rep.repairEvidence.beforeDate})
                    </div>
                    <p className="mt-1 text-[#172B3A]">{rep.repairEvidence.beforeSummary}</p>
                  </div>
                  <div className="rounded-xl border border-[#14705F]/30 bg-[#E3F1EE]/70 p-3.5 text-xs">
                    <div className="font-bold text-[#14705F]">
                      After ({rep.repairEvidence.afterDate})
                    </div>
                    <p className="mt-1 text-[#172B3A]">{rep.repairEvidence.afterSummary}</p>
                  </div>
                </div>
              )}

              {rep.repairEvidence && (
                <p className="mt-3 rounded-xl bg-[#F4F5F1] px-3.5 py-2.5 text-xs font-semibold text-[#172B3A]">
                  Outcome: {rep.repairEvidence.walkabilityDelta}
                </p>
              )}
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
