import { describe, expect, it } from 'vitest';
import { NextRequest } from 'next/server';
import * as THREE from 'three';
import { GET as streetViewGet } from '@/app/api/streetview/route';
import { DAVANGERE_LANDMARKS } from '@/data/davangereGeo';
import { DAVANGERE_LANDMARK_FOOTPRINTS } from '@/data/davangereLandmarkPolygons.generated';
import { REAL_DAVANGERE_BUILDING_POLYS } from '@/data/davangereRealCity.generated';
import { buildBatchedRealOsmBuildings, buildExactDistrictStadium } from './davangere3DArchitecture';
import { computeGeographicalAlignmentAudit, formatAlignmentReportMarkdown } from './geoAlignmentAudit';
import { geodesicDistanceMeters } from './geoProjection';
import {
  buildEsriSatelliteTileUrl,
  buildExactSatelliteEmbedUrl,
  buildGoogleStreetViewEmbedUrl,
  buildOfficialGoogleStreetViewUrl,
  computeCompassBearingDeg,
  validateWgs84Coordinate,
} from './streetViewResolver';
import { parseSwaramCommand } from './swaramCommandParser';

describe('Geographical Alignment Audit & Regression Suite', () => {
  const audit = computeGeographicalAlignmentAudit();

  it('anchors ALL urban Davangere landmarks at 0.000 m projection error inside satellite bounds with zero fake simCoordinate', () => {
    expect(audit.urbanLandmarkCount).toBeGreaterThanOrEqual(28);
    expect(audit.outerDistrictLandmarkCount).toBe(4);
    expect(audit.maxUrbanLandmarkErrorMeters).toBeLessThan(0.01);
    expect(audit.allUrbanLandmarksInsideSatBounds).toBe(true);
    expect(audit.satOuterBounds.cornerRoundTripErrorMeters).toBeLessThan(0.01);

    for (const lm of DAVANGERE_LANDMARKS) {
      expect(lm.simCoordinate, `${lm.id} must not use fake urban simCoordinate`).toBeUndefined();
    }
  });

  it('aligns District Stadium directly to OSM way/611985719 outer track and way/611985716 inner pitch', () => {
    expect(audit.districtStadium.osmOuterId).toBe('way/611985719');
    expect(audit.districtStadium.osmPitchId).toBe('way/611985716');
    expect(audit.districtStadium.centroidErrorMeters).toBeLessThan(5);
    expect(audit.districtStadium.pitchCentroidInsideOuter).toBe(true);

    const stadiumGroup = buildExactDistrictStadium(
      'fly-stadium',
      DAVANGERE_LANDMARK_FOOTPRINTS['fly-stadium']!
    );
    expect(stadiumGroup.children.length).toBeGreaterThan(5);
  });

  it('separates CG Hospital and Bapuji Hospital at their distinct verified OSM campuses', () => {
    const cg = DAVANGERE_LANDMARKS.find((l) => l.id === 'fly-hospitals')!;
    const bapuji = DAVANGERE_LANDMARKS.find((l) => l.id === 'fly-bapujihospital')!;
    expect(cg).toBeDefined();
    expect(bapuji).toBeDefined();
    const separation = geodesicDistanceMeters(cg.coordinate, bapuji.coordinate);
    expect(separation).toBeGreaterThan(150);
    expect(separation).toBeLessThan(500);
  });

  it('verifies all 10,766+ real OSM building polygons have valid geometry, zero lake/stadium overlaps, and upward +Y roof normals', () => {
    expect(audit.buildings.totalPolygons).toBeGreaterThan(10000);
    expect(audit.buildings.validPolygons).toBe(audit.buildings.totalPolygons);
    expect(audit.buildings.insideWaterCount).toBe(0);
    expect(audit.buildings.insideStadiumPitchCount).toBe(0);
    expect(audit.buildings.maxSampleRoundTripErrorMeters).toBeLessThan(0.01);

    // Verify roof triangle normals point straight UP (+Y) and bases are grounded at y = 0.02
    const sampleBuildings = REAL_DAVANGERE_BUILDING_POLYS.slice(0, 60);
    const dummyMat = new THREE.MeshStandardMaterial();
    const { group } = buildBatchedRealOsmBuildings([dummyMat], sampleBuildings);
    const roofMesh = group.children.find(
      (c): c is THREE.Mesh => c instanceof THREE.Mesh && c.name === 'osm-building-roofs'
    );
    expect(roofMesh).toBeDefined();
    const normals = roofMesh!.geometry.getAttribute('normal');
    expect(normals.count).toBeGreaterThan(0);
    for (let i = 0; i < normals.count; i += 1) {
      expect(normals.getY(i)).toBeGreaterThan(0.99);
    }
    const wallMesh = group.children.find(
      (c): c is THREE.Mesh => c instanceof THREE.Mesh && c.name.startsWith('osm-building-walls-')
    );
    expect(wallMesh).toBeDefined();
    wallMesh!.geometry.computeBoundingBox();
    expect(wallMesh!.geometry.boundingBox!.min.y).toBeCloseTo(0.02, 3);
  });

  it('keeps TV Station Kere landmark inside real OSM water polygon and route-101 terminated at SSIMS main gate road', () => {
    expect(audit.waterBodies.totalPolygons).toBeGreaterThanOrEqual(7);
    expect(audit.waterBodies.tvStationLandmarkInsideLake).toBe(true);
    expect(audit.waterBodies.kundavadaDistanceToShoreMeters).toBeLessThan(650);
    // SSIMS building polygon spans ~200 m across; OSRM bus route terminates at the main gate service road (~140 m from building centroid vs 5,180 m before fix)
    expect(audit.transport.route101EndToSsimsMeters).toBeLessThan(180);
  });

  it('formats a complete, non-empty markdown Geographical Alignment Verification Report', () => {
    const md = formatAlignmentReportMarkdown(audit);
    expect(md).toContain('| Landmark | OSM ID | Source GPS | Rendered GPS | Error metres | Footprint status |');
    expect(md).toContain('District Stadium');
    expect(md).toContain('way/611985719');
    expect(md).toContain('0.000 m');
  });

  it('validates Street View resolver coordinate order, heading math, and zero legacy svembed fallback', () => {
    expect(validateWgs84Coordinate(75.91903, 14.45531)).toEqual([75.91903, 14.45531]);
    expect(validateWgs84Coordinate(0, 0)).toBeNull();
    expect(validateWgs84Coordinate(Number.NaN, 14.45)).toBeNull();
    expect(validateWgs84Coordinate(75.91, 95)).toBeNull();

    // Bearing from south to north = 0°, west to east = 90°, north to south = 180°, east to west = 270°
    expect(computeCompassBearingDeg([75.919, 14.454], [75.919, 14.456])).toBe(0);
    expect(computeCompassBearingDeg([75.918, 14.455], [75.920, 14.455])).toBe(90);
    expect(computeCompassBearingDeg([75.919, 14.456], [75.919, 14.454])).toBe(180);
    expect(computeCompassBearingDeg([75.920, 14.455], [75.918, 14.455])).toBe(270);

    const officialUrl = buildOfficialGoogleStreetViewUrl([75.91903, 14.45531], 103);
    expect(officialUrl).toContain('viewpoint=14.455310%2C75.919030');
    expect(officialUrl).toContain('heading=103');
    expect(officialUrl).not.toContain('svembed');

    const embedUrl = buildGoogleStreetViewEmbedUrl('TEST_KEY', [75.91903, 14.45531], 103, 'PANO_123');
    expect(embedUrl).toContain('maps/embed/v1/streetview');
    expect(embedUrl).toContain('pano=PANO_123');
    expect(embedUrl).not.toContain('svembed');

    const satUrl = buildExactSatelliteEmbedUrl([75.91903, 14.45531]);
    expect(satUrl).toContain('q=14.455310,75.919030');
    expect(satUrl).toContain('t=k');

    // Verify Esri tile crosshair computes exact fractional offset inside tile (not hardcoded 50%/50%)
    const tileInfo = buildEsriSatelliteTileUrl([75.91903, 14.45531], 18);
    expect(tileInfo.offsetXPercent).toBeGreaterThanOrEqual(4);
    expect(tileInfo.offsetXPercent).toBeLessThanOrEqual(96);
    expect(tileInfo.offsetYPercent).toBeGreaterThanOrEqual(4);
    expect(tileInfo.offsetYPercent).toBeLessThanOrEqual(96);
    expect(Math.abs(tileInfo.offsetXPercent - 50) + Math.abs(tileInfo.offsetYPercent - 50)).toBeGreaterThan(1);
  });

  it('resolves SWARAM commands strictly to verified Davangere landmarks or UI controls without inventing coordinates', () => {
    const stadium = parseSwaramCommand('Fly to District Stadium');
    expect(stadium.type).toBe('inspect_landmark');
    if (stadium.type === 'inspect_landmark') {
      expect(stadium.landmark.id).toBe('fly-stadium');
      expect(stadium.openStreetView).toBe(false);
    }

    const svRail = parseSwaramCommand('Open Street View Railway Station');
    expect(svRail.type).toBe('inspect_landmark');
    if (svRail.type === 'inspect_landmark') {
      expect(svRail.landmark.id).toBe('fly-railway');
      expect(svRail.openStreetView).toBe(true);
    }

    const bapuji = parseSwaramCommand('Show Bapuji Hospital');
    expect(bapuji.type).toBe('inspect_landmark');
    if (bapuji.type === 'inspect_landmark') {
      expect(bapuji.landmark.id).toBe('fly-bapujihospital');
    }

    expect(parseSwaramCommand('Top-Down 90°')).toEqual({ type: 'top_down_view' });
    expect(parseSwaramCommand('Enable GIS Audit overlay')).toEqual({
      type: 'toggle_gis_audit',
      value: true,
    });
    // Regression checks from GRAVITAS verifier: "day" must NOT match "Samudaya Bhavana"; "small" must NOT match "mall"
    expect(parseSwaramCommand('day')).toEqual({ type: 'set_sky_mood', mood: 'day' });
    expect(parseSwaramCommand('night')).toEqual({ type: 'set_sky_mood', mood: 'night' });
    expect(parseSwaramCommand('golden hour')).toEqual({ type: 'set_sky_mood', mood: 'golden' });
    expect(parseSwaramCommand('small random trail')).toEqual({
      type: 'unrecognized',
      rawText: 'small random trail',
    });
    expect(parseSwaramCommand('open street view')).toEqual({ type: 'open_street_view_current' });
    expect(parseSwaramCommand('xyzzy unknown place 999')).toEqual({
      type: 'unrecognized',
      rawText: 'xyzzy unknown place 999',
    });
  });

  it('rejects missing lat/lng query parameters in /api/streetview with HTTP 400 instead of coercing to 0', async () => {
    const resMissingLng = await streetViewGet(
      new NextRequest('http://localhost:3000/api/streetview?lat=14.45531')
    );
    expect(resMissingLng.status).toBe(400);

    const resMissingLat = await streetViewGet(
      new NextRequest('http://localhost:3000/api/streetview?lng=75.91903')
    );
    expect(resMissingLat.status).toBe(400);

    const resEmpty = await streetViewGet(
      new NextRequest('http://localhost:3000/api/streetview?lat=&lng=75.91903')
    );
    expect(resEmpty.status).toBe(400);
  });
});
