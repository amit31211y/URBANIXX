/**
 * Supabase (Postgres + PostGIS + Storage) Persistence Adapter for URBANIX.
 *
 * Uses Supabase's official PostgREST & Storage HTTP APIs (zero native binaries,
 * 100% compatible with Node.js & Vercel Serverless Functions).
 *
 * Activates automatically whenever `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`
 * are present in server environment variables. Falls back cleanly to atomic local
 * JSON storage in local development / unit tests when not configured.
 */

import crypto from 'node:crypto';
import type { CivicReport } from '@/domain/types';
import type { AuditLogEntry } from './adminAuth';

function getSupabaseConfig(): { url: string; key: string; bucket: string } | null {
  const url = process.env.SUPABASE_URL?.trim().replace(/\/+$/, '');
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !key) return null;
  const bucket = process.env.SUPABASE_STORAGE_BUCKET?.trim() || 'urbanix-evidence';
  return { url, key, bucket };
}

export function isSupabaseConfigured(): boolean {
  return getSupabaseConfig() !== null;
}

export function getPersistenceBackendLabel(): 'supabase_postgres_postgis' | 'local_dev_fallback' {
  return isSupabaseConfigured() ? 'supabase_postgres_postgis' : 'local_dev_fallback';
}

function sbHeaders(key: string, extra?: Record<string, string>): Record<string, string> {
  return {
    apikey: key,
    Authorization: `Bearer ${key}`,
    'Content-Type': 'application/json',
    ...extra,
  };
}

/**
 * Uploads a `data:image/...;base64,...` data URL to Supabase Storage (`urbanix-evidence`)
 * and returns its durable public URL so large photos live in object storage rather than DB JSON.
 */
export async function uploadEvidencePhotoToSupabase(
  dataUrl: string,
  folder: 'before' | 'after' | 'roadtrace',
  entityId: string
): Promise<string> {
  const cfg = getSupabaseConfig();
  if (!cfg || !dataUrl.startsWith('data:image/')) {
    return dataUrl;
  }

  const match = dataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
  if (!match) return dataUrl;

  const mime = match[1]!;
  const b64 = match[2]!;
  const ext = mime.includes('png') ? 'png' : mime.includes('webp') ? 'webp' : 'jpg';
  const buf = Buffer.from(b64, 'base64');
  const hash = crypto.createHash('sha256').update(buf).digest('hex').slice(0, 12);
  const safeId = entityId.replace(/[^a-zA-Z0-9_-]/g, '_');
  const objectPath = `${folder}/${safeId}-${Date.now()}-${hash}.${ext}`;

  try {
    const res = await fetch(`${cfg.url}/storage/v1/object/${cfg.bucket}/${objectPath}`, {
      method: 'POST',
      headers: {
        apikey: cfg.key,
        Authorization: `Bearer ${cfg.key}`,
        'Content-Type': mime,
        'x-upsert': 'true',
      },
      body: buf,
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) return dataUrl;
    return `${cfg.url}/storage/v1/object/public/${cfg.bucket}/${objectPath}`;
  } catch {
    return dataUrl;
  }
}

/** List all civic reports from Supabase Postgres ordered newest-first. */
export async function sbListReports(): Promise<CivicReport[] | null> {
  const cfg = getSupabaseConfig();
  if (!cfg) return null;
  try {
    const res = await fetch(
      `${cfg.url}/rest/v1/civic_reports?select=payload&order=created_at.desc&limit=200`,
      {
        method: 'GET',
        headers: sbHeaders(cfg.key),
        cache: 'no-store',
        signal: AbortSignal.timeout(8_000),
      }
    );
    if (!res.ok) return null;
    const rows = (await res.json()) as Array<{ payload: CivicReport }>;
    return rows.map((r) => r.payload);
  } catch {
    return null;
  }
}

/** Upsert a single civic report into Supabase Postgres + PostGIS `civic_reports`. */
export async function sbUpsertReport(report: CivicReport): Promise<boolean> {
  const cfg = getSupabaseConfig();
  if (!cfg) return false;
  try {
    const row = {
      id: report.id,
      status: report.status,
      category: report.category,
      corridor: report.corridor,
      location_label: report.locationLabel,
      lat: report.coordinate[1],
      lng: report.coordinate[0],
      photo_url: report.photoDataUrl ?? null,
      after_photo_url: report.repairEvidence?.afterPhotoDataUrl ?? null,
      citizen_confirmed: report.citizenRepairConfirmed ?? false,
      reopened_count: report.reopenedCount ?? 0,
      payload: report,
      created_at: report.createdAt,
      updated_at: report.updatedAt,
    };
    const res = await fetch(`${cfg.url}/rest/v1/civic_reports`, {
      method: 'POST',
      headers: sbHeaders(cfg.key, { Prefer: 'resolution=merge-duplicates,return=minimal' }),
      body: JSON.stringify(row),
      signal: AbortSignal.timeout(8_000),
    });
    return res.ok;
  } catch {
    return false;
  }
}

/** PostGIS ST_DWithin query to find open reports within `radiusMeters`. */
export async function sbFindNearbyOpenReports(
  lat: number,
  lng: number,
  radiusMeters = 120
): Promise<Array<{ id: string; distance_meters: number; payload: CivicReport }> | null> {
  const cfg = getSupabaseConfig();
  if (!cfg) return null;
  try {
    const res = await fetch(`${cfg.url}/rest/v1/rpc/find_nearby_open_reports`, {
      method: 'POST',
      headers: sbHeaders(cfg.key),
      body: JSON.stringify({
        target_lat: lat,
        target_lng: lng,
        radius_meters: radiusMeters,
      }),
      signal: AbortSignal.timeout(6_000),
    });
    if (!res.ok) return null;
    return (await res.json()) as Array<{
      id: string;
      distance_meters: number;
      payload: CivicReport;
    }>;
  } catch {
    return null;
  }
}

/** Load / save ROADTRACE runtime snapshot in Supabase Postgres. */
export async function sbGetRoadtraceState<T>(): Promise<T | null> {
  const cfg = getSupabaseConfig();
  if (!cfg) return null;
  try {
    const res = await fetch(
      `${cfg.url}/rest/v1/roadtrace_state?id=eq.davangere_main&select=payload&limit=1`,
      {
        method: 'GET',
        headers: sbHeaders(cfg.key),
        cache: 'no-store',
        signal: AbortSignal.timeout(8_000),
      }
    );
    if (!res.ok) return null;
    const rows = (await res.json()) as Array<{ payload: T }>;
    return rows[0]?.payload ?? null;
  } catch {
    return null;
  }
}

export async function sbSaveRoadtraceState<T>(state: T): Promise<boolean> {
  const cfg = getSupabaseConfig();
  if (!cfg) return false;
  try {
    const res = await fetch(`${cfg.url}/rest/v1/roadtrace_state`, {
      method: 'POST',
      headers: sbHeaders(cfg.key, { Prefer: 'resolution=merge-duplicates,return=minimal' }),
      body: JSON.stringify({
        id: 'davangere_main',
        payload: state,
        updated_at: new Date().toISOString(),
      }),
      signal: AbortSignal.timeout(8_000),
    });
    return res.ok;
  } catch {
    return false;
  }
}

/** Append & list Admin Audit Trail rows in Supabase Postgres. */
export async function sbInsertAuditLog(entry: AuditLogEntry): Promise<boolean> {
  const cfg = getSupabaseConfig();
  if (!cfg) return false;
  try {
    const res = await fetch(`${cfg.url}/rest/v1/admin_audit_logs`, {
      method: 'POST',
      headers: sbHeaders(cfg.key, { Prefer: 'return=minimal' }),
      body: JSON.stringify({
        id: entry.id,
        ts: entry.timestamp,
        actor: entry.actor,
        role: entry.role,
        action: entry.action,
        target_id: entry.targetId,
        outcome: entry.outcome,
        details: entry.details,
      }),
      signal: AbortSignal.timeout(6_000),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function sbListAuditLogs(limit = 60): Promise<AuditLogEntry[] | null> {
  const cfg = getSupabaseConfig();
  if (!cfg) return null;
  try {
    const res = await fetch(
      `${cfg.url}/rest/v1/admin_audit_logs?select=id,ts,actor,role,action,target_id,outcome,details&order=ts.desc&limit=${limit}`,
      {
        method: 'GET',
        headers: sbHeaders(cfg.key),
        cache: 'no-store',
        signal: AbortSignal.timeout(6_000),
      }
    );
    if (!res.ok) return null;
    const rows = (await res.json()) as Array<{
      id: string;
      ts: string;
      actor: string;
      role: string;
      action: string;
      target_id: string;
      outcome: AuditLogEntry['outcome'];
      details: string;
    }>;
    return rows.map((r) => ({
      id: r.id,
      timestamp: r.ts,
      actor: r.actor,
      role: r.role,
      action: r.action,
      targetId: r.target_id,
      outcome: r.outcome,
      details: r.details,
    }));
  } catch {
    return null;
  }
}

export async function sbHealthCheck(): Promise<{
  mode: 'supabase_postgres_postgis' | 'local_dev_fallback';
  connected: boolean;
  latencyMs?: number;
}> {
  const cfg = getSupabaseConfig();
  if (!cfg) return { mode: 'local_dev_fallback', connected: false };
  const start = Date.now();
  try {
    const res = await fetch(`${cfg.url}/rest/v1/civic_reports?select=id&limit=1`, {
      method: 'GET',
      headers: sbHeaders(cfg.key),
      signal: AbortSignal.timeout(4_000),
    });
    return {
      mode: 'supabase_postgres_postgis',
      connected: res.ok,
      latencyMs: Date.now() - start,
    };
  } catch {
    return { mode: 'supabase_postgres_postgis', connected: false };
  }
}
