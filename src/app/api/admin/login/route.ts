import { NextResponse } from 'next/server';
import { z } from 'zod';
import {
  ADMIN_COOKIE_NAME,
  appendAuditLog,
  authenticateOfficer,
  getConfiguredOfficerCount,
  signAdminSession,
} from '@/lib/adminAuth';

const LoginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(4).max(120),
});

const LOGIN_WINDOW_MS = 60_000;
const MAX_FAILED_ATTEMPTS = 5;
const failedAttemptsByIp = new Map<string, number[]>();

function isLoginRateLimited(ip: string): boolean {
  const now = Date.now();
  const recent = (failedAttemptsByIp.get(ip) ?? []).filter((ts) => now - ts < LOGIN_WINDOW_MS);
  failedAttemptsByIp.set(ip, recent);
  return recent.length >= MAX_FAILED_ATTEMPTS;
}

function recordFailedAttempt(ip: string): void {
  const now = Date.now();
  const recent = (failedAttemptsByIp.get(ip) ?? []).filter((ts) => now - ts < LOGIN_WINDOW_MS);
  recent.push(now);
  failedAttemptsByIp.set(ip, recent);
}

export async function POST(request: Request) {
  try {
    const clientIp = request.headers.get('x-forwarded-for') ?? 'local-admin-client';
    if (isLoginRateLimited(clientIp)) {
      await appendAuditLog({
        actor: clientIp,
        role: 'rate_limited',
        action: 'admin_login_rate_limited',
        targetId: '/admin',
        outcome: 'blocked_403',
        details: 'Too many failed officer login attempts within 60 seconds (HTTP 429).',
      });
      return NextResponse.json(
        { error: 'Too many failed login attempts. Please wait 60 seconds before trying again.' },
        { status: 429 }
      );
    }

    const body: unknown = await request.json();
    const parsed = LoginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Please provide a valid officer email and password.' },
        { status: 400 }
      );
    }

    if (getConfiguredOfficerCount() === 0) {
      return NextResponse.json(
        {
          error:
            'Admin credentials are not configured on this server. Set ADMIN_SUPER_EMAIL, ADMIN_SUPER_PASSWORD, and ADMIN_SESSION_SECRET in environment variables and redeploy.',
        },
        { status: 503 }
      );
    }

    const session = authenticateOfficer(parsed.data.email, parsed.data.password);
    if (!session) {
      recordFailedAttempt(clientIp);
      await appendAuditLog({
        actor: parsed.data.email,
        role: 'unauthenticated',
        action: 'admin_login_failed',
        targetId: '/admin',
        outcome: 'auth_failed',
        details: 'Invalid officer credentials rejected by server-side scrypt check.',
      });
      return NextResponse.json(
        { error: 'Invalid officer credentials. Access denied.' },
        { status: 401 }
      );
    }

    failedAttemptsByIp.delete(clientIp);
    const signed = signAdminSession(session);
    await appendAuditLog({
      actor: session.email,
      role: session.role,
      action: 'admin_login',
      targetId: '/admin',
      outcome: 'allowed',
      details: `Issued HMAC-SHA256 HttpOnly cookie for ${session.displayName} (${session.department}).`,
    });

    const response = NextResponse.json({
      authenticated: true,
      session,
    });

    const isHttps =
      request.url.startsWith('https://') ||
      request.headers.get('x-forwarded-proto') === 'https';

    response.cookies.set({
      name: ADMIN_COOKIE_NAME,
      value: signed,
      httpOnly: true,
      sameSite: 'lax',
      secure: isHttps,
      path: '/',
      maxAge: 60 * 60 * 4,
    });

    return response;
  } catch {
    return NextResponse.json({ error: 'Unable to process login request.' }, { status: 500 });
  }
}
