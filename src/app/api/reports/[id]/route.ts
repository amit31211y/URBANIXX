import { NextResponse } from 'next/server';
import { patchReport, PatchReportSchema } from '@/lib/communityStore';

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body: unknown = await request.json();
    const parsed = PatchReportSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          error: 'Invalid update request.',
          issues: parsed.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    const updated = await patchReport(id, parsed.data);
    if (!updated) {
      return NextResponse.json({ error: 'Report not found.' }, { status: 404 });
    }

    return NextResponse.json({ report: updated });
  } catch (err) {
    const message =
      err instanceof Error
        ? err.message
        : 'Unable to update report. Please check your input and try again.';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
