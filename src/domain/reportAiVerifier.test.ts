import { describe, expect, it } from 'vitest';
import { verifyReportSubmission } from './reportAiVerifier';

describe('AI Civic Report & Media Anti-Prank Verifier', () => {
  it('blocks prank, troll, and keyboard-smash fake civic reports', () => {
    const prank = verifyReportSubmission({
      title: 'Prank fake issue haha lololol',
      description: 'Just kidding testing 123 nothing here asdf qwerty',
      category: 'road_pothole',
      locationLabel: 'Jayadeva Circle',
    });
    expect(prank.verdict).toBe('flagged_prank');
    expect(prank.score).toBeLessThan(40);

    const smash = verifyReportSubmission({
      title: 'aaaaaaaaaaaa broken',
      description: 'xxxxxxxxxxxxxxxxx yyyyyyyyyyyy',
      category: 'broken_footpath',
      locationLabel: 'Vidyanagara',
    });
    expect(smash.verdict).toBe('flagged_prank');
  });

  it('blocks blank or solid-color prank photo frames detected via low pixel variance', () => {
    const blankPhoto = verifyReportSubmission({
      title: 'Waterlogging near PB Road bus stop',
      description: 'Heavy rainwater pooling along the kerbside lane near Jayadeva Circle shelter.',
      category: 'drainage_flooding',
      locationLabel: 'Jayadeva Circle Smart Shelter',
      mediaTelemetry: {
        mediaType: 'photo',
        width: 800,
        height: 600,
        sizeBytes: 24000,
        pixelVariance: 2.1,
        extremePixelRatio: 0.99,
      },
    });
    expect(blankPhoto.verdict).toBe('flagged_prank');
    expect(blankPhoto.mediaQualityNote).toContain('Blank / solid-color');
  });

  it('verifies authentic civic street reports with high-entropy photo or video evidence', () => {
    const photoReport = verifyReportSubmission({
      title: 'Broken footpath drain slab near KSRTC exit',
      description: 'Collapsed concrete slab on Hospital Road footpath forcing pedestrians onto the bus lane.',
      category: 'broken_footpath',
      locationLabel: 'KSRTC Central Bus Stand',
      mediaTelemetry: {
        mediaType: 'photo',
        width: 1280,
        height: 720,
        sizeBytes: 340000,
        pixelVariance: 44.6,
        extremePixelRatio: 0.04,
      },
    });
    expect(photoReport.verdict).toBe('verified_authentic');
    expect(photoReport.score).toBeGreaterThanOrEqual(80);

    const videoReport = verifyReportSubmission({
      title: 'Monsoon waterlogging flooding bus stop shelter',
      description: 'Rainwater blocking the bus shelter curb ramp on Vidyanagara main road during evening rush.',
      category: 'drainage_flooding',
      locationLabel: 'Vidyanagara Main Stop',
      mediaTelemetry: {
        mediaType: 'video',
        width: 1280,
        height: 720,
        durationSec: 6.4,
        sizeBytes: 1850000,
        pixelVariance: 39.2,
        extremePixelRatio: 0.06,
      },
    });
    expect(videoReport.verdict).toBe('verified_authentic');
    expect(videoReport.score).toBeGreaterThanOrEqual(85);
  });
});
