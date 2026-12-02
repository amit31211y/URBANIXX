import { describe, expect, it } from 'vitest';
import {
  getJudgeChallengePreset,
  resolveDeterministicDepartment,
  runFiveGateAiVerification,
} from './fiveGateAiVerifier';
import {
  authenticateOfficer,
  signAdminSession,
  verifyAdminSessionToken,
} from '@/lib/adminAuth';

describe('5-Gate Anti-Manipulation AI Verification Engine', () => {
  it('hard-rejects a selfie/portrait at Gate 2 (OOD Road-Scene Rejector) with 0% defect score', () => {
    const verdict = runFiveGateAiVerification(getJudgeChallengePreset('fool_selfie'));
    expect(verdict.overallAction).toBe('hard_reject');
    expect(verdict.calibratedConfidencePct).toBe(0);
    expect(verdict.detectedRddClass).toBe('NONE');
    expect(verdict.gates[1]?.status).toBe('reject');
    expect(verdict.gates[2]?.status).toBe('skipped');
  });

  it('hard-rejects an out-of-Davangere Google stock photo at Gate 1 (GPS Geofence)', () => {
    const verdict = runFiveGateAiVerification(getJudgeChallengePreset('fool_google_stock'));
    expect(verdict.overallAction).toBe('hard_reject');
    expect(verdict.gates[0]?.status).toBe('reject');
    expect(verdict.gates[1]?.status).toBe('skipped');
  });

  it('hard-rejects a blurry/pitch-dark photo at Gate 1', () => {
    const verdict = runFiveGateAiVerification(getJudgeChallengePreset('fool_blurry_dark'));
    expect(verdict.overallAction).toBe('hard_reject');
    expect(verdict.gates[0]?.status).toBe('reject');
  });

  it('abstains and escalates to Human Officer Review in the 45-74% uncertain shadow band', () => {
    const verdict = runFiveGateAiVerification(getJudgeChallengePreset('uncertain_shadow'));
    expect(verdict.overallAction).toBe('escalate_human_review');
    expect(verdict.confidenceBand).toBe('abstain_human_review');
    expect(verdict.calibratedConfidencePct).toBeGreaterThanOrEqual(45);
    expect(verdict.calibratedConfidencePct).toBeLessThan(75);
    expect(verdict.gates[2]?.status).toBe('warn_human_review');
  });

  it('passes a verified Davangere pothole across all 5 gates with deterministic GIS routing', () => {
    const verdict = runFiveGateAiVerification(getJudgeChallengePreset('real_pothole'));
    expect(verdict.overallAction).toBe('accept_suggested');
    expect(verdict.detectedRddClass).toBe('D40_POTHOLE');
    expect(verdict.gates.every((g) => g.status === 'pass')).toBe(true);
    expect(verdict.assignedDepartment).toContain('DCC');
  });

  it('routes NH-48 highway potholes deterministically to NHAI and streetlights to BESCOM', () => {
    const nh = resolveDeterministicDepartment('road_pothole', 'NH-48 Bypass', [75.91, 14.482]);
    expect(nh.department).toContain('NHAI');
    const light = resolveDeterministicDepartment('streetlight_out', 'PB Road', [75.9212, 14.4633]);
    expect(light.department).toContain('BESCOM');
  });
});

describe('Server-Side HMAC Admin Auth (Env-Configured)', () => {
  it('issues valid signed tokens for authorized officers and rejects tampered/forged tokens', () => {
    process.env.ADMIN_OFFICER_EMAIL = 'test-officer@example.gov.in';
    process.env.ADMIN_OFFICER_PASSWORD = 'TestOfficerPass!2026';
    const session = authenticateOfficer('test-officer@example.gov.in', 'TestOfficerPass!2026');
    expect(session).not.toBeNull();
    const token = signAdminSession(session!);
    expect(verifyAdminSessionToken(token)?.role).toBe('civic_officer');

    // Simulate DevTools tampering with base64 payload (elevating role to super_admin)
    const [payload, sig] = token.split('.');
    const forgedPayload = Buffer.from(
      JSON.stringify({ ...session, role: 'super_admin' }),
      'utf8'
    ).toString('base64url');
    expect(verifyAdminSessionToken(`${forgedPayload}.${sig}`)).toBeNull();
    expect(verifyAdminSessionToken(`${payload}.forgedsig`)).toBeNull();
    expect(authenticateOfficer('test-officer@example.gov.in', 'wrongpass')).toBeNull();
  });
});
