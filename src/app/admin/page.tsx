import React from 'react';
import { AdminLoginGate } from '@/components/AdminLoginGate';
import { AdminPortalClient } from '@/components/AdminPortalClient';
import { canPerformOfficerReview, getServerAdminSession, listAuditLogs } from '@/lib/adminAuth';
import { listReports } from '@/lib/communityStore';
import { getRoadtraceState } from '@/lib/roadtraceStore';

export const dynamic = 'force-dynamic';

/**
 * Server-Side Auth Boundary for `/admin`.
 * When no valid HMAC-SHA256 HttpOnly cookie exists, we NEVER fetch or serialize
 * citizen reports, audit logs, ROADTRACE records, or the dashboard UI — eliminating
 * any possibility of inspecting or unlocking admin data from Chrome DevTools.
 */
export default async function AdminPage() {
  const session = await getServerAdminSession();

  if (!session || !canPerformOfficerReview(session)) {
    return <AdminLoginGate />;
  }

  const [reports, logs, roadtrace] = await Promise.all([
    listReports(),
    listAuditLogs(),
    getRoadtraceState(),
  ]);

  return (
    <AdminPortalClient
      initialSession={session}
      initialReports={reports}
      initialLogs={logs}
      initialSections={roadtrace.sections}
    />
  );
}
