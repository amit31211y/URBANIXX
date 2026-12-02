import os from 'node:os';
import path from 'node:path';
import { promises as fs } from 'node:fs';
import { describe, expect, it } from 'vitest';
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

describe('URBANIX Admin Security, 3-Role RBAC & Multi-User Atomic Concurrency', () => {
  it('authenticates all 3 municipal portals (Super Admin, DCC Officer, Transit Admin) with HMAC-SHA256', () => {
    const superAdmin = authenticateOfficer('superadmin@davangere.gov.in', 'CodeOfDuty@2026');
    const dccOfficer = authenticateOfficer('officer@davangere.gov.in', 'DvgAdmin@2026');
    const transitAdmin = authenticateOfficer('transit@davangere.gov.in', 'Transit@2026');

    expect(superAdmin?.role).toBe('super_admin');
    expect(dccOfficer?.role).toBe('civic_officer');
    expect(transitAdmin?.role).toBe('transport_operator');

    expect(canPerformOfficerReview(superAdmin)).toBe(true);
    expect(canPerformOfficerReview(dccOfficer)).toBe(true);
    expect(canPerformOfficerReview(transitAdmin)).toBe(true);
    expect(canPerformOfficerReview(null)).toBe(false);
  });

  it('rejects wrong passwords, forged DevTools cookies, and revoked sessions after logout', () => {
    expect(authenticateOfficer('superadmin@davangere.gov.in', 'WrongPass')).toBeNull();

    const valid = authenticateOfficer('officer@davangere.gov.in', 'DvgAdmin@2026')!;
    const signed = signAdminSession(valid);
    expect(verifyAdminSessionToken(signed)?.email).toBe('officer@davangere.gov.in');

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
});
