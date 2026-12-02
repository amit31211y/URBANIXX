/**
 * Signed HttpOnly Citizen Voter Identity Cookie for 1-Confirmation-Per-Person Enforcement.
 *
 * Prevents single-person like/confirmation inflation both in the browser (across refreshes)
 * and via direct API replay (with IP + User-Agent fallback for stateless cookie-less requests).
 */

import crypto from 'node:crypto';

const VOTER_COOKIE_NAME = 'urx_voter';
const VOTER_SECRET =
  process.env.URBANIX_VOTER_SECRET ||
  process.env.DAVANGERE_ADMIN_SECRET ||
  'urbanix-dvg-citizen-voter-hmac-2026';

export interface VoterIdentityResult {
  /** Primary voter token persisted in report.confirmedVoterIds */
  voterId: string;
  /** True when the client presented an existing, HMAC-verified cookie */
  hadValidCookie: boolean;
  /** Deterministic fallback fingerprint used ONLY when client sent no valid cookie */
  cookielessFallbackKey: string;
  /** Set-Cookie header to attach to the response if a new cookie was minted */
  setCookieHeader: string | null;
}

function signVoterId(voterId: string): string {
  return crypto.createHmac('sha256', VOTER_SECRET).update(voterId).digest('hex').slice(0, 24);
}

function parseCookieHeader(header: string | null): Record<string, string> {
  const map: Record<string, string> = {};
  if (!header) return map;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    if (k) map[k] = decodeURIComponent(v);
  }
  return map;
}

function verifySignedToken(raw: string | undefined): string | null {
  if (!raw) return null;
  const dot = raw.lastIndexOf('.');
  if (dot <= 2) return null;
  const id = raw.slice(0, dot);
  const sig = raw.slice(dot + 1);
  if (!/^v_[a-f0-9]{16,32}$/.test(id) || !/^[a-f0-9]{24}$/.test(sig)) return null;
  const expected = signVoterId(id);
  try {
    const a = Buffer.from(sig, 'hex');
    const b = Buffer.from(expected, 'hex');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
    return id;
  } catch {
    return null;
  }
}

export function resolveVoterIdentity(request: Request): VoterIdentityResult {
  const cookies = parseCookieHeader(request.headers.get('cookie'));
  const existingId = verifySignedToken(cookies[VOTER_COOKIE_NAME]);

  const ip = (request.headers.get('x-forwarded-for') ?? request.headers.get('x-real-ip') ?? 'local')
    .split(',')[0]!
    .trim();
  const ua = request.headers.get('user-agent') ?? 'unknown';
  const cookielessFallbackKey =
    'fp_' + crypto.createHash('sha256').update(`${ip}|${ua}`).digest('hex').slice(0, 20);

  if (existingId) {
    return {
      voterId: existingId,
      hadValidCookie: true,
      cookielessFallbackKey,
      setCookieHeader: null,
    };
  }

  const freshId = `v_${crypto.randomBytes(10).toString('hex')}`;
  const signed = `${freshId}.${signVoterId(freshId)}`;
  const setCookieHeader = `${VOTER_COOKIE_NAME}=${encodeURIComponent(signed)}; HttpOnly; Path=/; SameSite=Lax; Max-Age=31536000`;

  return {
    voterId: freshId,
    hadValidCookie: false,
    cookielessFallbackKey,
    setCookieHeader,
  };
}
