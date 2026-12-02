import { describe, expect, it } from 'vitest';
import { CreateReportSchema, PatchReportSchema } from './communityStore';

describe('Community report validation schemas', () => {
  it('accepts a valid citizen report payload', () => {
    const res = CreateReportSchema.safeParse({
      title: 'Broken footpath outside Vidyanagara stop',
      description: 'Concrete slabs are uneven and missing a ramp near the bus bay.',
      category: 'broken_footpath',
      locationLabel: 'Vidyanagara Bus Stop',
      corridor: 'Vidyanagara – Shamanur',
      coordinate: [75.9082, 14.4535],
      language: 'en',
      photoDataUrl: null,
      website: '',
    });
    expect(res.success).toBe(true);
  });

  it('rejects honeypot bot submissions and coordinates outside Davangere', () => {
    const bot = CreateReportSchema.safeParse({
      title: 'Spam submission title',
      description: 'This is a long enough description for schema validation.',
      category: 'road_pothole',
      locationLabel: 'PB Road',
      coordinate: [75.91, 14.46],
      website: 'https://spam.example',
    });
    expect(bot.success).toBe(false);

    const outOfBounds = CreateReportSchema.safeParse({
      title: 'Out of bounds report',
      description: 'Coordinates are far outside Davangere district.',
      category: 'road_pothole',
      locationLabel: 'Far away',
      coordinate: [77.5946, 12.9716], // Bengaluru
    });
    expect(outOfBounds.success).toBe(false);
  });

  it('validates discriminated PATCH actions', () => {
    expect(PatchReportSchema.safeParse({ action: 'confirm' }).success).toBe(true);
    expect(
      PatchReportSchema.safeParse({
        action: 'comment',
        text: 'Confirmed this morning on PB Road.',
        language: 'en',
      }).success
    ).toBe(true);
    expect(
      PatchReportSchema.safeParse({
        action: 'review',
        status: 'verified',
        overrideScore: 85,
        overrideReason: 'Hospital entrance safety priority',
      }).success
    ).toBe(true);

    // Rejects resolve_with_evidence without an authentic data:image after photo
    expect(
      PatchReportSchema.safeParse({
        action: 'resolve_with_evidence',
        afterSummary: 'Repaired without proof photo',
        verifiedBy: 'Officer',
      }).success
    ).toBe(false);

    expect(
      PatchReportSchema.safeParse({
        action: 'resolve_with_evidence',
        afterSummary: 'Restored storm-drain slab and verified flush kerb ramp on-site.',
        verifiedBy: 'DCC Field Officer',
        afterPhotoDataUrl: 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAA==',
      }).success
    ).toBe(true);
  });
});
