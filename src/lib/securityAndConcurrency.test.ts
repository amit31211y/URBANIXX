import os from 'node:os';
import path from 'node:path';
import { promises as fs } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { PATCH as patchReportApi } from '@/app/api/reports/[id]/route';
import { createReport, deleteReportById, patchReport } from './communityStore';
import {
  authenticateOfficer,
  canPerformOfficerReview,
  revokeAdminSession,
  signAdminSession,
  verifyAdminSessionToken,
} from './adminAuth';
import {
  createPartnerApiKey,
  getSanitizedApiKeysView,
  verifyPartnerApiKey,
} from './adminApiKeys';
import { clearAtomicStoreCache, readJsonAtomic, updateJsonAtomic } from './atomicStore';
import { parseJpegExifFromBuffer } from './exifParser';
import { PUBLIC_DAVANGERE_CONTRACTORS } from '@/domain/davangereContractorsRegistry';
import type { FiveGateImageSignals } from '@/domain/fiveGateAiVerifier';
import { runSixGateRepairProofVerification } from '@/domain/repairProofAi';
import {
  computeTruthfulConditionScore,
  DEMO_ROAD_SECTIONS,
} from '@/domain/roadtraceEngine';

describe('URBANIX Admin Security, 3-Role RBAC & Multi-User Atomic Concurrency', () => {
  beforeAll(() => {
    process.env.ADMIN_SESSION_SECRET = 'vitest-ephemeral-hmac-secret-at-least-32-chars';
    process.env.ADMIN_SUPER_EMAIL = 'test-super@example.gov.in';
    process.env.ADMIN_SUPER_PASSWORD = 'TestSuperPass!2026';
    process.env.ADMIN_OFFICER_EMAIL = 'test-officer@example.gov.in';
    process.env.ADMIN_OFFICER_PASSWORD = 'TestOfficerPass!2026';
    process.env.ADMIN_TRANSIT_EMAIL = 'test-transit@example.gov.in';
    process.env.ADMIN_TRANSIT_PASSWORD = 'TestTransitPass!2026';
  });

  it('authenticates all 3 municipal portals via env-only credentials with HMAC-SHA256', () => {
    const superAdmin = authenticateOfficer('test-super@example.gov.in', 'TestSuperPass!2026');
    const dccOfficer = authenticateOfficer('test-officer@example.gov.in', 'TestOfficerPass!2026');
    const transitAdmin = authenticateOfficer('test-transit@example.gov.in', 'TestTransitPass!2026');

    expect(superAdmin?.role).toBe('super_admin');
    expect(dccOfficer?.role).toBe('civic_officer');
    expect(transitAdmin?.role).toBe('transport_operator');

    expect(canPerformOfficerReview(superAdmin)).toBe(true);
    expect(canPerformOfficerReview(dccOfficer)).toBe(true);
    expect(canPerformOfficerReview(transitAdmin)).toBe(true);
    expect(canPerformOfficerReview(null)).toBe(false);
  });

  it('rejects wrong passwords, forged DevTools cookies, and revoked sessions after logout', () => {
    expect(authenticateOfficer('test-super@example.gov.in', 'WrongPass')).toBeNull();

    const valid = authenticateOfficer('test-officer@example.gov.in', 'TestOfficerPass!2026')!;
    const signed = signAdminSession(valid);
    expect(verifyAdminSessionToken(signed)?.email).toBe('test-officer@example.gov.in');

    // Attempt DevTools cookie payload tampering (escalating civic_officer -> super_admin)
    const [, sig] = signed.split('.');
    const forgedPayload = Buffer.from(
      JSON.stringify({ ...valid, role: 'super_admin' }),
      'utf8'
    ).toString('base64url');
    expect(verifyAdminSessionToken(`${forgedPayload}.${sig}`)).toBeNull();
    expect(verifyAdminSessionToken('fake.token')).toBeNull();
    expect(verifyAdminSessionToken(null)).toBeNull();

    // Server-side revocation on logout invalidates previously issued valid cookie immediately
    revokeAdminSession(valid);
    expect(verifyAdminSessionToken(signed)).toBeNull();
  });

  it('pre-provisions active scoped API keys for all 3 roles and verifies freshly issued bearer tokens', async () => {
    const view = await getSanitizedApiKeysView();
    const roles = new Set(view.partnerKeys.map((k) => k.ownerRole));
    expect(roles.has('super_admin')).toBe(true);
    expect(roles.has('civic_officer')).toBe(true);
    expect(roles.has('transport_operator')).toBe(true);

    const issued = await createPartnerApiKey(
      'Vitest Transit Telemetry Verification Key',
      'transit_feed',
      'transit@davangere.gov.in',
      'transport_operator'
    );
    expect(issued.plainKey.startsWith('urx_live_trn_')).toBe(true);

    const verified = await verifyPartnerApiKey(issued.plainKey);
    expect(verified?.ownerRole).toBe('transport_operator');
    expect(verified?.scope).toBe('transit_feed');
    expect(await verifyPartnerApiKey('urx_live_invalid_forged')).toBeNull();
  });

  it('handles 30 concurrent parallel writes atomically with zero lost updates or JSON corruption', async () => {
    const tmpFile = path.join(os.tmpdir(), `urbanix-stress-${Date.now()}.json`);
    clearAtomicStoreCache(tmpFile);

    const tasks = Array.from({ length: 30 }, (_, idx) =>
      updateJsonAtomic<{ entries: number[] }, number>(
        tmpFile,
        () => ({ entries: [] }),
        async (curr) => {
          // Simulate brief async work inside critical section
          await new Promise((r) => setTimeout(r, idx % 3));
          const next = { entries: [...curr.entries, idx] };
          return { next, result: next.entries.length };
        }
      )
    );

    const results = await Promise.all(tasks);
    expect(results.length).toBe(30);

    clearAtomicStoreCache(tmpFile);
    const persisted = await readJsonAtomic<{ entries: number[] }>(
      tmpFile,
      () => ({ entries: [] }),
      0
    );
    expect(persisted.entries.length).toBe(30);
    expect(new Set(persisted.entries).size).toBe(30);

    await fs.unlink(tmpFile).catch(() => {});
  });

  it('enforces 6-Gate On-Site Repair Proof AI (blocks portal uploads, wrong GPS, selfies & duplicate Before photos; approves Live Camera & DSLR Witness)', () => {
    const cleanRoadSignals: FiveGateImageSignals = {
      width: 1280,
      height: 720,
      sharpnessScore: 54,
      meanBrightness: 132,
      pixelVariance: 42,
      asphaltToneRatio: 0.62,
      skinToneRatio: 0.02,
      syntheticColorRatio: 0.04,
      darkPocketRatio: 0.03,
      dHash: '0123456789abcdef',
      captureSource: 'live_camera',
      privacyBlurApplied: true,
    };

    const defectCoord: [number, number] = [75.9212, 14.4633];

    // 1. Direct unverified portal upload MUST be blocked
    const blockedPortal = runSixGateRepairProofVerification({
      reportId: 'rep-test-1',
      reportTitle: 'Pothole near Jayadeva Circle',
      reportCoordinate: defectCoord,
      reportCreatedAtIso: '2026-11-20T08:00:00Z',
      captureMode: 'unverified_portal_upload',
      proofCoordinate: defectCoord,
      proofCapturedAtIso: '2026-12-01T10:00:00Z',
      hasValidSiteWitness: false,
      afterSignals: { ...cleanRoadSignals, captureSource: 'gallery_upload' },
    });
    expect(blockedPortal.approved).toBe(false);

    // 2. Live camera taken ~450m away from exact defect coordinates MUST be blocked
    const blockedFarGps = runSixGateRepairProofVerification({
      reportId: 'rep-test-2',
      reportTitle: 'Pothole near Jayadeva Circle',
      reportCoordinate: defectCoord,
      reportCreatedAtIso: '2026-11-20T08:00:00Z',
      captureMode: 'live_field_camera',
      proofCoordinate: [75.9255, 14.4633],
      proofCapturedAtIso: '2026-12-01T10:00:00Z',
      hasValidSiteWitness: false,
      afterSignals: cleanRoadSignals,
    });
    expect(blockedFarGps.approved).toBe(false);
    expect((blockedFarGps.distanceFromDefectM ?? 0) > 75).toBe(true);

    // 3. Re-uploading the exact same Before photo (dHash identical) MUST be blocked
    const blockedSamePhoto = runSixGateRepairProofVerification({
      reportId: 'rep-test-3',
      reportTitle: 'Pothole near Jayadeva Circle',
      reportCoordinate: defectCoord,
      reportCreatedAtIso: '2026-11-20T08:00:00Z',
      captureMode: 'live_field_camera',
      proofCoordinate: [75.92122, 14.46331],
      proofCapturedAtIso: '2026-12-01T10:00:00Z',
      hasValidSiteWitness: false,
      afterSignals: cleanRoadSignals,
      beforePhotoDHash: cleanRoadSignals.dHash,
    });
    expect(blockedSamePhoto.approved).toBe(false);

    // 4. Selfie / indoor skin-tone photo MUST be blocked
    const blockedSelfie = runSixGateRepairProofVerification({
      reportId: 'rep-test-4',
      reportTitle: 'Pothole near Jayadeva Circle',
      reportCoordinate: defectCoord,
      reportCreatedAtIso: '2026-11-20T08:00:00Z',
      captureMode: 'live_field_camera',
      proofCoordinate: [75.92121, 14.46331],
      proofCapturedAtIso: '2026-12-01T10:00:00Z',
      hasValidSiteWitness: false,
      afterSignals: { ...cleanRoadSignals, skinToneRatio: 0.48, asphaltToneRatio: 0.08 },
    });
    expect(blockedSelfie.approved).toBe(false);

    // 5. Genuine On-Site Live Camera (<= 75m) MUST pass
    const approvedLive = runSixGateRepairProofVerification({
      reportId: 'rep-test-5',
      reportTitle: 'Pothole near Jayadeva Circle',
      reportCoordinate: defectCoord,
      reportCreatedAtIso: '2026-11-20T08:00:00Z',
      captureMode: 'live_field_camera',
      proofCoordinate: [75.92125, 14.46332],
      proofCapturedAtIso: '2026-12-01T10:00:00Z',
      hasValidSiteWitness: false,
      afterSignals: cleanRoadSignals,
      beforePhotoDHash: 'fedcba9876543210',
    });
    expect(approvedLive.approved).toBe(true);

    // 6. External DSLR without built-in GPS + Valid 15-min On-Site GPS Witness MUST pass
    const approvedDslrWitness = runSixGateRepairProofVerification({
      reportId: 'rep-test-6',
      reportTitle: 'Pothole near Jayadeva Circle',
      reportCoordinate: defectCoord,
      reportCreatedAtIso: '2026-11-20T08:00:00Z',
      captureMode: 'dslr_onsite_witness',
      proofCoordinate: null,
      proofCapturedAtIso: '2026-12-01T10:05:00Z',
      hasValidSiteWitness: true,
      siteWitnessDistanceM: 18,
      exifHasHeader: true,
      exifCameraModel: 'Canon EOS 1500D',
      afterSignals: { ...cleanRoadSignals, captureSource: 'gallery_upload' },
      beforePhotoDHash: 'fedcba9876543210',
    });
    expect(approvedDslrWitness.approved).toBe(true);
  });

  it('safely handles non-JPEG buffers in EXIF parser and validates truthful Road Condition Scores + official Contractor Phones', () => {
    const empty = parseJpegExifFromBuffer(new Uint8Array([0x89, 0x50, 0x4e, 0x47]).buffer);
    expect(empty.hasExif).toBe(false);
    expect(empty.gpsCoordinate).toBeNull();

    const worstSection = DEMO_ROAD_SECTIONS.find((s) => s.id === 'RS-DVG-001')!;
    const bestSection = DEMO_ROAD_SECTIONS.find((s) => s.id === 'RS-DVG-006')!;
    const worstCond = computeTruthfulConditionScore(worstSection);
    const bestCond = computeTruthfulConditionScore(bestSection);

    expect(worstCond.score).toBeLessThan(35);
    expect(worstCond.band).toBe('critical');
    expect(bestCond.score).toBeGreaterThanOrEqual(85);
    expect(worstCond.score).toBeLessThan(bestCond.score);

    for (const c of PUBLIC_DAVANGERE_CONTRACTORS) {
      expect(c.adminContactPhone.trim().length).toBeGreaterThanOrEqual(4);
      expect(c.authorityLogoUrl.startsWith('/real-media/logos/')).toBe(true);
      expect(c.contractorName.startsWith('Contractor ')).toBe(true);
    }
  });

  it('E2E lifecycle: report -> verify -> repair -> citizen Not Fixed auto-reopen -> Fixed confirm + blocks direct API call without session token', async () => {
    // Valid 1x1 PNG data URL so no broken image stub ever touches storage
    const VALID_1X1_PNG =
      'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
    const created = await createReport({
      title: 'E2E Test Pothole on Shamanur Road',
      description: 'Deep asphalt edge break tested end-to-end across verify, repair and reopen.',
      category: 'road_pothole',
      locationLabel: 'Shamanur Road E2E Pin',
      corridor: 'Shamanur Corridor',
      coordinate: [75.9065, 14.4482],
      language: 'en',
      photoDataUrl: null,
      privacyConsentAccepted: true,
    });
    expect(created.id).toBeTruthy();

    try {
      // Direct PATCH without admin session cookie MUST be blocked with HTTP 403
      const unauthRes = await patchReportApi(
        new Request(`http://127.0.0.1:3000/api/reports/${created.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'resolve_with_evidence',
            afterSummary: 'Attempting unauthorized direct API close without token',
            verifiedBy: 'Attacker',
            afterPhotoDataUrl: VALID_1X1_PNG,
          }),
        }),
        { params: Promise.resolve({ id: created.id }) }
      );
      expect(unauthRes.status).toBe(403);

      // Officer verifies & resolves with after photo
      const verified = await patchReport(created.id, { action: 'review', status: 'verified' });
      expect(verified?.status).toBe('verified');

      const resolved = await patchReport(created.id, {
        action: 'resolve_with_evidence',
        afterSummary: 'Re-compacted sub-base and laid fresh BC patch.',
        verifiedBy: 'DCC Field Engineer',
        walkabilityDelta: 'Restored flush carriageway',
        afterPhotoDataUrl: VALID_1X1_PNG,
      });
      expect(resolved?.status).toBe('resolved');

      // Citizen reports "Not Fixed" -> MUST automatically reopen ticket & increment reopenedCount
      const reopened = await patchReport(created.id, {
        action: 'citizen_confirm_repair',
        worked: false,
        note: 'Edge crater still present after rain.',
      });
      expect(reopened?.status).toBe('under_review');
      expect(reopened?.citizenRepairConfirmed).toBe(false);
      expect(reopened?.reopenedCount).toBe(1);

      // After genuine rework, citizen confirms "Fixed"
      const confirmed = await patchReport(created.id, {
        action: 'citizen_confirm_repair',
        worked: true,
        note: 'Fixed properly now.',
      });
      expect(confirmed?.citizenRepairConfirmed).toBe(true);
    } finally {
      await deleteReportById(created.id);
    }
  });
});
