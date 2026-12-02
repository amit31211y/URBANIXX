import { NextResponse } from 'next/server';
import { getServerAdminSession } from '@/lib/adminAuth';

export async function GET() {
  const session = await getServerAdminSession();
  if (!session) {
    return NextResponse.json({ authenticated: false, session: null }, { status: 200 });
  }
  return NextResponse.json({ authenticated: true, session }, { status: 200 });
}
