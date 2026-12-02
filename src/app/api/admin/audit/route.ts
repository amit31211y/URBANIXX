import { NextResponse } from 'next/server';
import { getServerAdminSession, listAuditLogs } from '@/lib/adminAuth';

export async function GET() {
  const session = await getServerAdminSession();
  if (!session) {
    return NextResponse.json(
      {
        error: 'Forbidden: Officer HttpOnly session required to read municipal audit logs.',
        code: 'ADMIN_AUTH_REQUIRED',
      },
      { status: 403 }
    );
  }
  const logs = await listAuditLogs();
  return NextResponse.json({ logs });
}
