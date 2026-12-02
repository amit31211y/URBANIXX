import React from 'react';
import { AdminPortalClient } from '@/components/AdminPortalClient';
import { getServerAdminSession, listAuditLogs } from '@/lib/adminAuth';
import { listReports } from '@/lib/communityStore';

export const dynamic = 'force-dynamic';

export default async function AdminPage() {
  const [session, reports] = await Promise.all([getServerAdminSession(), listReports()]);
  const logs = session ? await listAuditLogs() : [];

  return (
    <AdminPortalClient
      initialSession={session}
      initialReports={reports}
      initialLogs={logs}
    />
  );
}
