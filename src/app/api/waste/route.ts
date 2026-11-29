import { NextResponse } from 'next/server';
import {
  applyWasteOpsPatch,
  CreateMissedCollectionSchema,
  getWasteRuntimeState,
  PatchWasteOpsSchema,
  reportMissedCollection,
} from '@/lib/wasteStore';

export async function GET() {
  try {
    const data = await getWasteRuntimeState();
    return NextResponse.json(data);
  } catch {
    return NextResponse.json({ error: 'Unable to load Waste Radar runtime state.' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const body: unknown = await request.json();
    const parsed = CreateMissedCollectionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Please complete the missed collection location and description (min 10 characters).' },
        { status: 400 }
      );
    }
    const result = await reportMissedCollection(parsed.data);
    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }
    return NextResponse.json(
      { ticket: result.ticket, cityPulseReport: result.cityPulseReport },
      { status: 201 }
    );
  } catch {
    return NextResponse.json({ error: 'Unable to file missed-collection report.' }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  try {
    const body: unknown = await request.json();
    const parsed = PatchWasteOpsSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid Waste Operations update payload.' }, { status: 400 });
    }
    const updated = await applyWasteOpsPatch(parsed.data);
    return NextResponse.json(updated);
  } catch {
    return NextResponse.json({ error: 'Unable to update Waste Operations state.' }, { status: 500 });
  }
}
