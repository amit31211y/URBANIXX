import { NextResponse } from 'next/server';
import {
  createLostFound,
  CreateLostFoundSchema,
  listLostFound,
} from '@/lib/lostFoundStore';

export async function GET() {
  try {
    const items = await listLostFound();
    return NextResponse.json({ items });
  } catch {
    return NextResponse.json(
      { error: 'Unable to load Lost & Found records right now.' },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body: unknown = await request.json();
    const parsed = CreateLostFoundSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Please complete all required Lost & Found fields.' },
        { status: 400 }
      );
    }
    const { item, authorityNotice } = await createLostFound(parsed.data);
    return NextResponse.json({ item, authorityNotice }, { status: 201 });
  } catch {
    return NextResponse.json(
      { error: 'Unable to save Lost & Found submission.' },
      { status: 500 }
    );
  }
}
