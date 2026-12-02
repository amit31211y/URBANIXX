import { NextResponse } from 'next/server';
import { z } from 'zod';
import {
  appendAuditLog,
  canPerformOfficerReview,
  getServerAdminSession,
} from '@/lib/adminAuth';
import {
  createPartnerApiKey,
  getSanitizedApiKeysView,
  probeProviderApiReadiness,
  revokePartnerApiKey,
  saveProviderApiKeys,
} from '@/lib/adminApiKeys';

const ActionSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('save_providers'),
    geminiApiKey: z.string().max(240).optional(),
    openaiApiKey: z.string().max(240).optional(),
    googleMapsApiKey: z.string().max(240).optional(),
    transitGtfsFeedUrl: z.string().max(320).optional(),
    municipalWorkOrderKey: z.string().max(240).optional(),
  }),
  z.object({
    action: z.literal('verify_providers'),
  }),
  z.object({
    action: z.literal('create_partner_key'),
    label: z.string().trim().min(3).max(80),
    scope: z.enum(['read_public', 'civic_ingest', 'transit_feed', 'full_admin']),
    ownerRole: z.enum(['super_admin', 'civic_officer', 'transport_operator']).optional(),
  }),
  z.object({
    action: z.literal('revoke_partner_key'),
    keyId: z.string().min(3).max(60),
  }),
]);

export async function GET() {
  const session = await getServerAdminSession();
  if (!canPerformOfficerReview(session)) {
    return NextResponse.json({ error: '403 Forbidden: Officer session required.' }, { status: 403 });
  }
  const [view, probes] = await Promise.all([
    getSanitizedApiKeysView(),
    probeProviderApiReadiness(),
  ]);
  return NextResponse.json({ ...view, probes });
}

export async function POST(request: Request) {
  const session = await getServerAdminSession();
  if (!canPerformOfficerReview(session)) {
    await appendAuditLog({
      actor: session?.email ?? 'unauthenticated_browser',
      role: session?.role ?? 'citizen',
      action: 'blocked_api_key_mutation',
      targetId: 'admin_api_keys',
      outcome: 'blocked_403',
      details: 'Blocked unauthorized attempt to access or modify Admin API keys.',
    });
    return NextResponse.json({ error: '403 Forbidden: Officer session required.' }, { status: 403 });
  }

  try {
    const body: unknown = await request.json();
    const parsed = ActionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid API key payload.' }, { status: 400 });
    }
    const d = parsed.data;

    if (d.action === 'verify_providers') {
      const [view, probes] = await Promise.all([
        getSanitizedApiKeysView(),
        probeProviderApiReadiness(),
      ]);
      return NextResponse.json({ ...view, probes });
    }

    if (d.action === 'save_providers') {
      const updated = await saveProviderApiKeys(d, session!.email);
      const probes = await probeProviderApiReadiness();
      await appendAuditLog({
        actor: session!.email,
        role: session!.role,
        action: 'update_provider_api_keys',
        targetId: 'provider_vault',
        outcome: 'allowed',
        details: 'Updated external provider API configuration in server vault.',
      });
      return NextResponse.json({ ...updated, probes });
    }

    if (d.action === 'create_partner_key') {
      const created = await createPartnerApiKey(d.label, d.scope, session!.email, d.ownerRole);
      await appendAuditLog({
        actor: session!.email,
        role: session!.role,
        action: 'create_partner_api_key',
        targetId: created.record.id,
        outcome: 'allowed',
        details: `Issued scoped API key "${d.label}" (${d.scope}).`,
      });
      const view = await getSanitizedApiKeysView();
      return NextResponse.json({ ...view, newlyCreatedKey: created.plainKey }, { status: 201 });
    }

    const revoked = await revokePartnerApiKey(d.keyId);
    if (!revoked) {
      return NextResponse.json({ error: 'API key not found.' }, { status: 404 });
    }
    await appendAuditLog({
      actor: session!.email,
      role: session!.role,
      action: 'revoke_partner_api_key',
      targetId: d.keyId,
      outcome: 'allowed',
      details: `Revoked partner API key ${d.keyId}.`,
    });
    const view = await getSanitizedApiKeysView();
    return NextResponse.json(view);
  } catch {
    return NextResponse.json({ error: 'Unable to update API keys.' }, { status: 500 });
  }
}
