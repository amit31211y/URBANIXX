import { NextResponse } from 'next/server';
import { ADMIN_COOKIE_NAME, appendAuditLog, getServerAdminSession } from '@/lib/adminAuth';

export async function POST() {
  const session = await getServerAdminSession();
  if (session) {
    await appendAuditLog({
      actor: session.email,
      role: session.role,
      action: 'admin_logout',
      targetId: '/admin',
      outcome: 'allowed',
      details: 'Officer signed out; HttpOnly cookie cleared.',
    });
  }

  const response = NextResponse.json({ authenticated: false });
  response.cookies.set({
    name: ADMIN_COOKIE_NAME,
    value: '',
    httpOnly: true,
    sameSite: 'strict',
    path: '/',
    maxAge: 0,
  });
  return response;
}
