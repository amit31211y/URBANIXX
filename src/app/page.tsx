import React from 'react';
import { DavangereOnePlatform } from '@/components/DavangereOnePlatform';
import { listReports } from '@/lib/communityStore';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const initialReports = await listReports();
  return <DavangereOnePlatform initialReports={initialReports} />;
}
