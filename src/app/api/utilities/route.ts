import { NextResponse } from 'next/server';
import {
  createUtilityNotice,
  CreateUtilityNoticeSchema,
  listUtilityNotices,
  patchUtilityNotice,
  PatchUtilityNoticeSchema,
} from '@/lib/utilityOutageStore';

export async function GET() {
  try {
    const notices = await listUtilityNotices();
    return NextResponse.json({ notices });
  } catch {
    return NextResponse.json({ error: 'Unable to load BESCOM & utility outage notices.' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const body: unknown = await request.json();
    const parsed = CreateUtilityNoticeSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Please complete all required authority maintenance notice fields.' },
        { status: 400 }
      );
    }
    const notice = await createUtilityNotice(parsed.data);
    return NextResponse.json({ notice }, { status: 201 });
  } catch {
    return NextResponse.json({ error: 'Unable to publish utility notice.' }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  try {
    const body: unknown = await request.json();
    const parsed = PatchUtilityNoticeSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid utility status update.' }, { status: 400 });
    }
    const updated = await patchUtilityNotice(parsed.data);
    if (!updated) return NextResponse.json({ error: 'Notice not found.' }, { status: 404 });
    return NextResponse.json({ notice: updated });
  } catch {
    return NextResponse.json({ error: 'Unable to update utility notice.' }, { status: 500 });
  }
}
