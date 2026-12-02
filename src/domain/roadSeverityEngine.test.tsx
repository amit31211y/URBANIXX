import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  classifyIrc82Severity,
  computeDlpWarrantyStatus,
  computeWardRoadAnalytics,
  findNearestRoadSection,
  formatOfficialComplaintText,
  normalizeDefectBoundingBox,
  OFFICIAL_DAVANGERE_CHANNELS,
} from './roadSeverityEngine';
import { DEMO_CONTRACTORS, DEMO_ROAD_SECTIONS } from './roadtraceEngine';
import {
  buildRtiPaperworkRequestText,
  computeContractTenureProtection,
  PUBLIC_DAVANGERE_CONTRACTORS,
} from './davangereContractorsRegistry';
import { evaluateEmergencyVoiceInput } from './emergencyVoiceGuard';
import { ThemeProvider } from '@/i18n/ThemeContext';
import { CityPulseIssueRadarMap } from '@/components/CityPulseIssueRadarMap';
import { ComplaintDossierCard } from '@/components/ComplaintDossierCard';
import { DavangereContractWatchPanel } from '@/components/DavangereContractWatchPanel';
import { WardAnalyticsPanel } from '@/components/WardAnalyticsPanel';
import { patchReportWithVoter } from '@/lib/communityStore';

const REF_DATE_MS = Date.parse('2026-12-02T00:00:00.000Z');

describe('ROADTRACE IRC:82 Severity, DLP Warranty, Dossier & Ward Analytics', () => {
  it('1. Classifies Small, Medium, and Large potholes strictly per IRC:82 dimensions', () => {
    const small = classifyIrc82Severity({ darkPocketRatio: 0.03, seriousnessScore: 48, boundingBoxAreaPct: 7 });
    expect(small.tier).toBe('small');
    expect(small.depthGuidelineMm).toBe('~25 mm');
    expect(small.diameterGuidelineMm).toBe('~200 mm');

    const medium = classifyIrc82Severity({ darkPocketRatio: 0.08, seriousnessScore: 70, boundingBoxAreaPct: 14 });
    expect(medium.tier).toBe('medium');
    expect(medium.depthGuidelineMm).toBe('25 – 50 mm');

    const large = classifyIrc82Severity({ darkPocketRatio: 0.18, seriousnessScore: 88, boundingBoxAreaPct: 28 });
    expect(large.tier).toBe('large');
    expect(large.depthGuidelineMm).toBe('> 50 mm');
    expect(large.repairMethod).toContain('base/sub-base');
  });

  it('2. Clamps and normalizes visual bounding boxes cleanly within 0..100 SVG space', () => {
    const box = normalizeDefectBoundingBox({
      rawBox: { xPct: 90, yPct: 92, wPct: 40, hPct: 30 },
      severity: 'large',
    });
    expect(box.xPct + box.wPct).toBeLessThanOrEqual(100);
    expect(box.yPct + box.hPct).toBeLessThanOrEqual(100);
    expect(box.severity).toBe('large');
  });

  it('3. Computes Active, Expired, and Unlinked Karnataka DLP warranty states honestly', () => {
    const active = computeDlpWarrantyStatus({
      completionDate: '2026-08-19',
      dlpMonths: 24,
      pavementType: 'BC',
      referenceDateMs: REF_DATE_MS,
    });
    expect(active.status).toBe('active');
    expect(active.monthsRemaining).toBeGreaterThanOrEqual(20);
    expect(active.recommendation).toContain('joint engineering inspection');

    const expired = computeDlpWarrantyStatus({
      completionDate: '2024-05-12',
      dlpMonths: 24,
      pavementType: 'BC',
      referenceDateMs: REF_DATE_MS,
    });
    expect(expired.status).toBe('expired');
    expect(expired.monthsRemaining).toBe(0);
    expect(expired.recommendation).toContain('routine DCC');

    const unlinked = computeDlpWarrantyStatus({
      completionDate: null,
      dlpMonths: null,
      pavementType: null,
      referenceDateMs: REF_DATE_MS,
    });
    expect(unlinked.status).toBe('unlinked');
  });

  it('4. Resolves nearest Davangere RoadSection & DLP status from dropped GPS coordinates', () => {
    const mccMatch = findNearestRoadSection(
      [75.91445, 14.45522],
      DEMO_ROAD_SECTIONS,
      DEMO_CONTRACTORS,
      2200,
      REF_DATE_MS
    );
    expect(mccMatch?.section.id).toBe('RS-DVG-001');
    expect(mccMatch?.warranty.status).toBe('active');
    expect(mccMatch?.contractor?.workOrderId).toBe('WO-DEMO-2026-104');

    const hadadiMatch = findNearestRoadSection(
      [75.91122, 14.44651],
      DEMO_ROAD_SECTIONS,
      DEMO_CONTRACTORS,
      2200,
      REF_DATE_MS
    );
    expect(hadadiMatch?.section.id).toBe('RS-DVG-005');
    expect(hadadiMatch?.warranty.status).toBe('expired');
  });

  it('5. Formats a complete Complaint Dossier with IRC:82, DLP warranty, DEMO notice & real Davangere channels', () => {
    const lookup = findNearestRoadSection(
      [75.9144, 14.4552],
      DEMO_ROAD_SECTIONS,
      DEMO_CONTRACTORS,
      2200,
      REF_DATE_MS
    );
    const irc = classifyIrc82Severity({ explicitTier: 'large' });
    const text = formatOfficialComplaintText({
      complaintId: 'URX-2026-091',
      timestampIso: '2026-12-02T00:00:00.000Z',
      title: 'Deep crater near water tank',
      description: 'Two-wheelers swerving across lane',
      coordinate: [75.9144, 14.4552],
      locationLabel: 'MCC A Block · Ring Road',
      photoCount: 2,
      irc,
      lookup,
    });
    expect(text).toContain('URX-2026-091');
    expect(text).toContain('IRC:82-LARGE');
    expect(text).toContain('ACTIVE DLP WARRANTY');
    expect(text).toContain('DEMO');
    expect(text).toContain(OFFICIAL_DAVANGERE_CHANNELS.dccHelplineWhatsapp);
    expect(text).toContain(OFFICIAL_DAVANGERE_CHANNELS.janaspandanaHelpline);
  });

  it('6. Aggregates ward-wise Road Health Analytics across all 8 Davangere corridors including active DLP count', () => {
    const analytics = computeWardRoadAnalytics(DEMO_ROAD_SECTIONS, [], DEMO_CONTRACTORS, REF_DATE_MS);
    expect(analytics.wards.length).toBeGreaterThanOrEqual(8);
    expect(analytics.activeWarrantyRoads).toBe(7);
    expect(analytics.expiredWarrantyRoads).toBe(1);
    expect(analytics.unlinkedRoads).toBe(0);
    expect(analytics.totalIdentified).toBe(analytics.totalRepaired + analytics.totalOpen);
  });

  it('8. Guarantees ALL 8 road sections use a UNIQUE non-blank before & after photo pair (zero blanks, zero duplicates)', () => {
    const withPhotos = DEMO_ROAD_SECTIONS.filter((s) => s.beforePhotoUrl && s.afterPhotoUrl);
    expect(withPhotos.length).toBe(8);
    const beforeSet = new Set(withPhotos.map((s) => s.beforePhotoUrl));
    const afterSet = new Set(withPhotos.map((s) => s.afterPhotoUrl));
    expect(beforeSet.size).toBe(8);
    expect(afterSet.size).toBe(8);
  });

  it('9. Evaluates Davangere active contract zero-extra-spend protection & 9 authentic public contractors', () => {
    expect(PUBLIC_DAVANGERE_CONTRACTORS.length).toBe(9);
    expect(PUBLIC_DAVANGERE_CONTRACTORS.some((p) => p.contractorName.includes('Udayshivakumar'))).toBe(true);
    expect(PUBLIC_DAVANGERE_CONTRACTORS.some((p) => p.contractorName.includes('KVR'))).toBe(true);
    expect(PUBLIC_DAVANGERE_CONTRACTORS.some((p) => p.contractorName.includes('PNC Infratech'))).toBe(true);
    expect(PUBLIC_DAVANGERE_CONTRACTORS.some((p) => p.contractorName.includes('IRCON International'))).toBe(true);
    expect(PUBLIC_DAVANGERE_CONTRACTORS.some((p) => p.contractorName.includes('Sri Laxmi Construction'))).toBe(true);

    const activeTenure = computeContractTenureProtection({
      section: DEMO_ROAD_SECTIONS[0]!,
      contractor: DEMO_CONTRACTORS[0]!,
      referenceDateMs: REF_DATE_MS,
    });
    expect(activeTenure.isUnderActiveContract).toBe(true);
    expect(activeTenure.status).toBe('under_contract_no_extra_spend');
    expect(activeTenure.taxpayerProtectionHeadline).toContain('ZERO EXTRA PUBLIC SPEND');

    const endedTenure = computeContractTenureProtection({
      section: DEMO_ROAD_SECTIONS[4]!,
      contractor: DEMO_CONTRACTORS[3]!,
      referenceDateMs: REF_DATE_MS,
    });
    expect(endedTenure.isUnderActiveContract).toBe(false);
    expect(endedTenure.status).toBe('tenure_ended_routine_budget');

    const panelHtml = renderToStaticMarkup(
      <ThemeProvider>
        <DavangereContractWatchPanel
          sections={DEMO_ROAD_SECTIONS}
          contractors={DEMO_CONTRACTORS}
          locale="kn"
          onFocusMap={() => {}}
          onReportUnderWarranty={() => {}}
        />
      </ThemeProvider>
    );
    expect(panelHtml).toContain('Udayshivakumar Infra Limited');
    expect(panelHtml).toContain('ಹೆಚ್ಚುವರಿ ಸರ್ಕಾರಿ ವೆಚ್ಚವಿಲ್ಲ');
  });

  it('10. Strictly enforces 1-confirmation-per-person limit (blocks duplicate confirms & allows clean undo)', async () => {
    const voter = {
      voterId: `v_test_${Date.now()}`,
      hadValidCookie: true,
      cookielessFallbackKey: 'fp_test_voter',
    };
    const reportId = 'rep-cag-mcc-footpath';

    const first = await patchReportWithVoter(reportId, { action: 'confirm' }, voter);
    expect(first?.changed).toBe(true);
    expect(first?.alreadyConfirmed).toBe(false);
    const countAfterFirst = first!.report.confirmations;

    // Second confirm from SAME citizen MUST be blocked with zero increment!
    const second = await patchReportWithVoter(reportId, { action: 'confirm' }, voter);
    expect(second?.changed).toBe(false);
    expect(second?.alreadyConfirmed).toBe(true);
    expect(second!.report.confirmations).toBe(countAfterFirst);

    // Cleanly toggle off (unconfirm) so test leaves store count clean
    const undo = await patchReportWithVoter(reportId, { action: 'unconfirm' }, voter);
    expect(undo?.changed).toBe(true);
    expect(undo!.report.confirmations).toBe(countAfterFirst - 1);
  });

  it('7. Renders ComplaintDossierCard & WardAnalyticsPanel cleanly in EN, Kannada & Hindi with SVG bounding box', () => {
    const lookup = findNearestRoadSection(
      [75.9144, 14.4552],
      DEMO_ROAD_SECTIONS,
      DEMO_CONTRACTORS,
      2200,
      REF_DATE_MS
    );
    const irc = classifyIrc82Severity({ explicitTier: 'medium' });
    const box = normalizeDefectBoundingBox({ severity: 'medium' });

    const htmlKn = renderToStaticMarkup(
      <ThemeProvider>
        <ComplaintDossierCard
          complaintId="DRAFT-RS-DVG-001"
          title="Pothole test"
          description="Near MCC water tank"
          coordinate={[75.9144, 14.4552]}
          locationLabel="MCC A Block · Ring Road"
          photoUrl="/real-media/roadtrace/pb-road-before.jpg"
          photoCount={1}
          ircSeverity={irc}
          boundingBox={box}
          roadLookup={lookup}
          locale="kn"
        />
        <WardAnalyticsPanel
          sections={DEMO_ROAD_SECTIONS}
          reports={[]}
          contractors={DEMO_CONTRACTORS}
          locale="kn"
          selectedWardFilter="all"
          onSelectWardFilter={() => {}}
        />
      </ThemeProvider>
    );

    expect(htmlKn).toContain('ದೂರು ಸಿದ್ಧವಾಗಿದೆ');
    expect(htmlKn).toContain('ವಾರ್ಡ್-ವಾರು ರಸ್ತೆ ಆರೋಗ್ಯ ವಿಶ್ಲೇಷಣೆ');
    expect(htmlKn).toContain('AI defect highlight overlay');
    expect(htmlKn).toContain('8277234444');
    expect(htmlKn).toContain('1902');
    expect(htmlKn).toContain('ವಾರ್ಡ್ 14');

    const htmlHi = renderToStaticMarkup(
      <ThemeProvider>
        <ComplaintDossierCard
          complaintId="DRAFT-RS-DVG-001"
          title="Pothole test"
          description="Near MCC water tank"
          coordinate={[75.9144, 14.4552]}
          locationLabel="MCC A Block · Ring Road"
          photoUrl="/real-media/roadtrace/pb-road-before.jpg"
          photoCount={1}
          ircSeverity={irc}
          boundingBox={box}
          roadLookup={lookup}
          locale="hi"
        />
        <WardAnalyticsPanel
          sections={DEMO_ROAD_SECTIONS}
          reports={[]}
          contractors={DEMO_CONTRACTORS}
          locale="hi"
          selectedWardFilter="all"
          onSelectWardFilter={() => {}}
        />
      </ThemeProvider>
    );

    expect(htmlHi).toContain('शिकायत तैयार');
    expect(htmlHi).toContain('वार्ड-वार सड़क स्वास्थ्य विश्लेषण');
  });

  it('11. Blocks prank/non-medical 108 Voice SOS, enforces rate-limit cooldown, and requires confirmation for valid speech', () => {
    const dvgCoord: [number, number] = [75.9154, 14.4581];
    const now = 1_796_155_000_000;

    const prank = evaluateEmergencyVoiceInput({
      transcript: 'haha prank order pizza testing 1 2 3',
      confidence: 0.92,
      coordinate: dvgCoord,
      recentAttemptTimestampsMs: [],
      nowMs: now,
    });
    expect(prank.verdict).toBe('blocked_prank');
    expect(prank.allowAutoGreenWave).toBe(false);

    const unclear = evaluateEmergencyVoiceInput({
      transcript: 'hello good evening',
      confidence: 0.9,
      coordinate: dvgCoord,
      recentAttemptTimestampsMs: [],
      nowMs: now,
    });
    expect(unclear.verdict).toBe('needs_clarification');

    const valid = evaluateEmergencyVoiceInput({
      transcript: 'severe chest pain near Jayadeva circle',
      confidence: 0.91,
      coordinate: dvgCoord,
      recentAttemptTimestampsMs: [],
      nowMs: now,
    });
    expect(valid.verdict).toBe('valid_pending_confirm');
    expect(valid.detectedClass).toBe('cardiac');
    expect(valid.requiresTapConfirmation).toBe(true);
    expect(valid.allowAutoGreenWave).toBe(false);

    const limited = evaluateEmergencyVoiceInput({
      transcript: 'accident bleeding',
      confidence: 0.95,
      coordinate: dvgCoord,
      recentAttemptTimestampsMs: [now - 10_000, now - 5_000],
      nowMs: now,
    });
    expect(limited.verdict).toBe('rate_limited');
  });

  it('12. Generates RTI / KPPP official paperwork request & renders CityPulse 2D Red-Dot Issue Radar Map', () => {
    const rtiText = buildRtiPaperworkRequestText(PUBLIC_DAVANGERE_CONTRACTORS[0]!);
    expect(rtiText).toContain('Udayshivakumar Infra Limited');
    expect(rtiText).toContain('₹46.31 Cr');
    expect(rtiText).toContain('Defect Liability Period');

    const mapHtml = renderToStaticMarkup(
      <ThemeProvider>
        <CityPulseIssueRadarMap
          reports={[]}
          sections={DEMO_ROAD_SECTIONS}
          locale="en"
          onFocusMap={() => {}}
          onOpenFull2DMap={() => {}}
        />
      </ThemeProvider>
    );
    expect(mapHtml).toContain('2D Issue Radar Map (Davangere)');
    expect(mapHtml).toContain('#E11D48');
    expect(mapHtml).toContain('Full 2D Map');
  });
});
