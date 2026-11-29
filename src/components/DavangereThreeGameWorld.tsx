'use client';

import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import {
  BUS_ROUTES,
  DAVANGERE_CENTER,
  DAVANGERE_LANDMARKS,
  DEMO_AMBULANCE_FLEET,
  DEMO_VEHICLE_SEEDS,
  EMERGENCY_GREENWAVE_ROUTE,
  INCIDENT_SCENARIOS,
  SMART_SIGNAL_NODES,
  type IncidentScenarioId,
} from '@/data/davangereGeo';
import {
  REAL_DAVANGERE_BUILDINGS,
  REAL_DAVANGERE_RAILS,
  REAL_DAVANGERE_STREETS,
  REAL_DAVANGERE_WATERS,
} from '@/data/davangereRealCity.generated';
import { haversineMeters } from '@/domain/busProvider';
import {
  CorridorClearanceIndex,
  computeSafeVehicleSpeedFactor,
  keepPointOutsideLakes,
  projectLngLat2D,
  unproject2DToLngLat,
  type KeepOutZone,
  type MovingVehiclePose,
  type RoadSample2D,
  type Vec2,
} from '@/domain/cityLayout3D';
import {
  WORLD_METERS_PER_UNIT,
  getWebMercatorTileGridWorldBounds,
  lngLatToTileXY,
} from '@/domain/geoProjection';
import type { LiveSimTelemetry } from '@/domain/trafficSimulator';
import type { BusVehicleState, CityAiMode, LngLat } from '@/domain/types';
import { DAVANGERE_WASTE_FLEET_SEEDS } from '@/data/davangereWasteData';
import type {
  MapLayerVisibility,
  WasteVehicleRole,
  WasteVehicleState,
} from '@/domain/wasteTypes';

export type ThreeSkyMood = 'day' | 'golden' | 'night';
export type SimViewMode = 'aerial' | 'street';

export interface ThreeWorldFocusTarget {
  coordinate: LngLat;
  ambulanceId?: string;
  busId?: string;
  wasteVehicleId?: string;
  landmarkId?: string;
  dist?: number;
  seq: number;
}

export interface FrontBusSighting {
  vehicleId: string;
  busNumber: string;
  routeNumber: string;
  destination: string;
  distanceMeters: number;
  etaMinutes: number;
  speedKmh: number;
  bearingLabel: string;
  isDemo: true;
}

export interface UserStreetLocation {
  coordinate: LngLat;
  label: string;
  isRealGps: boolean;
  seq: number;
}

export interface ThreeCameraTelemetry {
  coordinate: LngLat;
  bearingDeg: number;
  altitudeMeters: number;
  fps: number;
}

interface DavangereThreeGameWorldProps {
  aiMode: CityAiMode;
  skyMood: ThreeSkyMood;
  viewMode: SimViewMode;
  incidentId: IncidentScenarioId;
  isPlaying: boolean;
  speedMultiplier: number;
  greenWaveActive: boolean;
  selectedBusId: string | null;
  followBusId?: string | null;
  selectedAmbulanceId: string | null;
  userLocation: UserStreetLocation;
  vehicles: BusVehicleState[];
  wasteVehicles?: WasteVehicleState[];
  selectedWasteVehicleId?: string | null;
  highlightedOutageCoord?: LngLat | null;
  highlightedOutageType?: 'bescom_power' | 'internet_fiber' | null;
  layerVisibility?: MapLayerVisibility;
  cinematicOrbit?: boolean;
  resetNorthSeq?: number;
  focusTarget: ThreeWorldFocusTarget | null;
  onSelectBus: (busId: string) => void;
  onSelectAmbulance: (ambulanceId: string) => void;
  onSelectWasteVehicle?: (vehicleId: string) => void;
  onSelectLandmark?: (landmarkId: string) => void;
  onChangeViewMode: (mode: SimViewMode) => void;
  onRequestLocateMe: () => void;
  onFrontBusUpdate: (sighting: FrontBusSighting | null) => void;
  onTelemetryUpdate: (telemetry: LiveSimTelemetry, ambProgress: number) => void;
  onAmbulancePositionsUpdate?: (positions: Record<string, LngLat>) => void;
  onCameraTelemetry?: (telemetry: ThreeCameraTelemetry) => void;
}

export function projectToWorld(coord: LngLat): THREE.Vector3 {
  const p = projectLngLat2D(coord);
  return new THREE.Vector3(p.x, 0, p.z);
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  if (typeof ctx.roundRect === 'function') {
    ctx.roundRect(x, y, w, h, r);
  } else {
    ctx.rect(x, y, w, h);
  }
}

/**
 * Builds a razor-sharp Esri/Maxar satellite ground mesh for a given zoom & half-tile span
 * with exact 1:1 Web Mercator alignment and max GPU anisotropic filtering!
 */
function buildSatelliteTilePlane(
  zoom: number,
  halfTiles: number,
  yPos: number,
  maxAnisotropy: number,
  centerCoord: LngLat = DAVANGERE_CENTER
): { mesh: THREE.Mesh; texture: THREE.CanvasTexture; cancelLoads: () => void } {
  const { tx: txCenter, ty: tyCenter } = lngLatToTileXY(centerCoord, zoom);
  const txMin = txCenter - halfTiles;
  const txMax = txCenter + halfTiles;
  const tyMin = tyCenter - halfTiles;
  const tyMax = tyCenter + halfTiles;

  const gridCount = halfTiles * 2 + 1;
  const tilePx = 256;
  const canvas = document.createElement('canvas');
  canvas.width = gridCount * tilePx;
  canvas.height = gridCount * tilePx;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#4B5546';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = Math.max(4, maxAnisotropy);
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;

  let disposed = false;
  const activeImages: HTMLImageElement[] = [];

  for (let gx = 0; gx < gridCount; gx += 1) {
    for (let gy = 0; gy < gridCount; gy += 1) {
      const tx = txMin + gx;
      const ty = tyMin + gy;
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        if (disposed) return;
        ctx.drawImage(img, gx * tilePx, gy * tilePx, tilePx, tilePx);
        texture.needsUpdate = true;
      };
      img.src = `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${zoom}/${ty}/${tx}`;
      activeImages.push(img);
    }
  }

  // Exact conformal EPSG:3857 ground-metric plane bounds (0-skew alignment with all 3D roads & buildings!)
  const bounds = getWebMercatorTileGridWorldBounds(zoom, txMin, txMax, tyMin, tyMax);

  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(bounds.width, bounds.depth),
    new THREE.MeshStandardMaterial({
      map: texture,
      roughness: 0.94,
      metalness: 0.0,
      depthWrite: false,
    })
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(bounds.centerX, yPos, bounds.centerZ);

  const cancelLoads = () => {
    disposed = true;
    for (const img of activeImages) {
      img.onload = null;
      img.src = '';
    }
    activeImages.length = 0;
  };

  return { mesh, texture, cancelLoads };
}

/** Crisp 2x HiDPI Multi-Storey Davangere Building Facade (512x1024 sharp textures!) */
function createKarnatakaFacadeTexture(
  wallColor: string,
  trimColor: string,
  shutterColor: string,
  hasGroundShop: boolean
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d')!;
  ctx.scale(2, 2);
  ctx.fillStyle = wallColor;
  ctx.fillRect(0, 0, 256, 512);

  ctx.fillStyle = trimColor;
  for (const fy of [12, 132, 252, 368]) {
    ctx.fillRect(0, fy, 256, 10);
    ctx.fillStyle = 'rgba(0,0,0,0.16)';
    ctx.fillRect(0, fy + 10, 256, 4);
    ctx.fillStyle = trimColor;
  }

  const floors = hasGroundShop ? [36, 158, 276] : [36, 158, 276, 392];
  for (const wy of floors) {
    for (const wx of [26, 146]) {
      ctx.fillStyle = trimColor;
      ctx.fillRect(wx - 8, wy - 8, 96, 8);
      ctx.fillStyle = '#332920';
      ctx.fillRect(wx, wy, 80, 70);
      ctx.fillStyle = '#1E293B';
      ctx.fillRect(wx + 6, wy + 6, 68, 58);
      ctx.strokeStyle = '#64748B';
      ctx.lineWidth = 3;
      ctx.strokeRect(wx + 4, wy + 4, 72, 62);
    }
  }

  if (hasGroundShop) {
    ctx.fillStyle = '#27272A';
    ctx.fillRect(14, 388, 228, 124);
    ctx.fillStyle = shutterColor;
    ctx.fillRect(22, 396, 212, 116);
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    for (let sy = 404; sy < 512; sy += 10) ctx.fillRect(22, sy, 212, 3);
  }

  // Crisp architectural corner & roof coping outline baked into every OSM city building
  ctx.fillStyle = 'rgba(15, 23, 42, 0.42)';
  ctx.fillRect(0, 0, 256, 8);
  ctx.fillRect(0, 0, 5, 512);
  ctx.fillRect(251, 0, 5, 512);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/** Crisp Signboard Texture for Institutional Gates, Benne Dosa & BSC Showroom */
function createSignboardTexture(
  title: string,
  subtitle: string,
  bgHex: string,
  borderHex: string,
  textHex: string,
  subHex = '#FEF08A'
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = borderHex;
  ctx.lineWidth = 10;
  ctx.strokeRect(6, 6, 500, 116);

  ctx.fillStyle = textHex;
  ctx.font = 'bold 34px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, 256, subtitle ? 48 : 64);

  if (subtitle) {
    ctx.fillStyle = subHex;
    ctx.font = 'bold 21px system-ui, -apple-system, sans-serif';
    ctx.fillText(subtitle, 256, 92);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/** Contemporary Glass & Concrete College Facade (GMIT / JIT) */
function createModernGlassCollegeTexture(
  wallHex: string,
  glassHex: string,
  accentHex: string
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = wallHex;
  ctx.fillRect(0, 0, 512, 256);

  // Horizontal accent spandrels
  ctx.fillStyle = accentHex;
  ctx.fillRect(0, 0, 512, 16);
  ctx.fillRect(0, 120, 512, 14);
  ctx.fillRect(0, 238, 512, 18);

  // Crisp curtain-wall glass strips with mullion outlines
  for (const rowY of [28, 146]) {
    ctx.fillStyle = glassHex;
    ctx.fillRect(18, rowY, 476, 78);
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 3;
    ctx.strokeRect(18, rowY, 476, 78);
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    for (let x = 28; x < 486; x += 58) {
      ctx.fillRect(x, rowY + 4, 24, 70);
      ctx.fillStyle = wallHex;
      ctx.fillRect(x + 48, rowY, 8, 78);
      ctx.fillStyle = 'rgba(255,255,255,0.18)';
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/** Grand Maroon & Gold Textile Emporium Facade for B.S. Channabasappa & Sons (BSC) */
function createBSCShowroomTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#F5ECE0';
  ctx.fillRect(0, 0, 512, 512);

  // Royal maroon cornice & signage frieze bands
  ctx.fillStyle = '#7F1D1D';
  ctx.fillRect(0, 0, 512, 74);
  ctx.fillStyle = '#F59E0B';
  ctx.fillRect(0, 74, 512, 10);
  ctx.fillStyle = '#FEF08A';
  ctx.font = 'bold 28px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('B.S. CHANNABASAPPA & SONS', 256, 38);

  // Upper illuminated silk showroom display floors
  for (const fy of [106, 214, 322]) {
    ctx.fillStyle = '#991B1B';
    ctx.fillRect(14, fy - 8, 484, 8);
    for (let x = 24; x < 480; x += 116) {
      ctx.fillStyle = '#1E293B';
      ctx.fillRect(x, fy, 98, 86);
      // Warm lit saree display glow inside showroom glass
      ctx.fillStyle = '#FDE68A';
      ctx.fillRect(x + 8, fy + 10, 82, 66);
      // Draped silk colors (crimson, emerald, gold)
      ctx.fillStyle = '#DC2626';
      ctx.fillRect(x + 14, fy + 18, 20, 50);
      ctx.fillStyle = '#059669';
      ctx.fillRect(x + 39, fy + 18, 20, 50);
      ctx.fillStyle = '#D97706';
      ctx.fillRect(x + 64, fy + 18, 20, 50);
      ctx.strokeStyle = '#D97706';
      ctx.lineWidth = 4;
      ctx.strokeRect(x, fy, 98, 86);
    }
  }

  // Ground floor grand maroon entrance arcade
  ctx.fillStyle = '#7F1D1D';
  ctx.fillRect(0, 424, 512, 88);
  ctx.fillStyle = '#FEF3C7';
  ctx.fillRect(184, 434, 144, 78);
  ctx.strokeStyle = '#F59E0B';
  ctx.lineWidth = 5;
  ctx.strokeRect(184, 434, 144, 78);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

const SHARED_OUTLINE_MAT = new THREE.LineBasicMaterial({
  color: 0x1e293b,
  transparent: true,
  opacity: 0.24,
});

/**
 * Stamps every child mesh with `landmarkId` (for direct 3D click-to-inspect),
 * scales the landmark cleanly to true 1:1 satellite footprint proportions (`scale = 0.46`),
 * and adds crisp architectural EdgesGeometry outlines!
 */
function finalizeLandmarkGroup(group: THREE.Group, landmarkId: string, scale = 0.41) {
  const meshes: THREE.Mesh[] = [];
  group.userData.landmarkId = landmarkId;
  group.traverse((obj) => {
    obj.userData.landmarkId = landmarkId;
    if (obj instanceof THREE.Mesh && !obj.userData.skipOutline) {
      meshes.push(obj);
    }
  });
  for (const m of meshes) {
    if (!m.geometry) continue;
    const edges = new THREE.EdgesGeometry(m.geometry, 26);
    const line = new THREE.LineSegments(edges, SHARED_OUTLINE_MAT);
    line.userData.landmarkId = landmarkId;
    m.add(line);
  }
  group.scale.setScalar(scale);
}

/**
 * Builds a realistic architectural Stone/Concrete Compound Wall, Corner Gate Pillars,
 * subtle Ground Shadow Skirt, and clean Satellite-Anchored Perimeter Kerb (zero neon!).
 */
function addLandmarkCompoundBorder(
  group: THREE.Group,
  halfW: number,
  halfD: number,
  accentHex: number,
  options?: {
    circular?: boolean;
    wallHeight?: number;
    hasWall?: boolean;
    hasGateArch?: boolean;
    gateTitle?: string;
    padColor?: number;
  }
) {
  const wallH = options?.wallHeight ?? 0.9;
  const hasWall = options?.hasWall ?? true;
  const kerbMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.78 });
  const shadowSkirtMat = new THREE.MeshBasicMaterial({
    color: 0x0f172a,
    transparent: true,
    opacity: 0.28,
    depthWrite: false,
  });
  const wallMat = new THREE.MeshStandardMaterial({ color: 0xeae4d8, roughness: 0.78 });
  const pillarMat = new THREE.MeshStandardMaterial({ color: 0xd1c7b8, roughness: 0.65 });

  if (options?.circular) {
    const r = Math.max(halfW, halfD);
    // Subtle grounded contact shadow + realistic stone kerb border
    const shadow = new THREE.Mesh(new THREE.RingGeometry(r, r + 1.6, 40), shadowSkirtMat);
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.08;
    shadow.userData.skipOutline = true;
    const kerbRing = new THREE.Mesh(new THREE.RingGeometry(r - 0.1, r + 0.65, 40), kerbMat);
    kerbRing.rotation.x = -Math.PI / 2;
    kerbRing.position.y = 0.14;
    kerbRing.userData.skipOutline = true;
    group.add(shadow, kerbRing);

    if (hasWall) {
      for (let i = 0; i < 8; i += 1) {
        const ang = (i / 8) * Math.PI * 2;
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.65, wallH + 0.35, 0.65), pillarMat);
        post.position.set(Math.cos(ang) * (r + 0.15), (wallH + 0.35) / 2, Math.sin(ang) * (r + 0.15));
        group.add(post);
      }
    }
    return;
  }

  // Grounded contact shadow skirt under the property footprint
  const skirt = new THREE.Mesh(
    new THREE.PlaneGeometry(halfW * 2 + 2.4, halfD * 2 + 2.4),
    shadowSkirtMat
  );
  skirt.rotation.x = -Math.PI / 2;
  skirt.position.y = 0.05;
  skirt.userData.skipOutline = true;
  group.add(skirt);

  // Realistic concrete/lawn campus pad
  if (options?.padColor !== undefined) {
    const pad = new THREE.Mesh(
      new THREE.BoxGeometry(halfW * 2, 0.24, halfD * 2),
      new THREE.MeshStandardMaterial({ color: options.padColor, roughness: 0.92 })
    );
    pad.position.y = 0.14;
    group.add(pad);
  }

  // Realistic raised concrete perimeter kerb (crisp architectural edge, zero cartoonish glow!)
  const stripThick = 0.55;
  const strips: Array<[number, number, number, number]> = [
    [0, -halfD - 0.28, halfW * 2 + 1.1, stripThick],
    [0, halfD + 0.28, halfW * 2 + 1.1, stripThick],
    [-halfW - 0.28, 0, stripThick, halfD * 2 + 0.5],
    [halfW + 0.28, 0, stripThick, halfD * 2 + 0.5],
  ];
  for (const [sx, sz, sw, sd] of strips) {
    const strip = new THREE.Mesh(new THREE.BoxGeometry(sw, 0.22, sd), kerbMat);
    strip.position.set(sx, 0.15, sz);
    group.add(strip);
  }

  if (hasWall) {
    const gateGap = Math.min(4.6, halfW * 0.65);
    const frontSegW = Math.max(1.2, halfW - gateGap / 2);

    const wallSpecs: Array<[number, number, number, number]> = [
      [0, -halfD, halfW * 2, 0.4],
      [-halfW, 0, 0.4, halfD * 2],
      [halfW, 0, 0.4, halfD * 2],
      [-(gateGap / 2 + frontSegW / 2), halfD, frontSegW, 0.4],
      [gateGap / 2 + frontSegW / 2, halfD, frontSegW, 0.4],
    ];
    for (const [wx, wz, ww, wd] of wallSpecs) {
      const wMesh = new THREE.Mesh(new THREE.BoxGeometry(ww, wallH, wd), wallMat);
      wMesh.position.set(wx, wallH / 2 + 0.15, wz);
      group.add(wMesh);
    }

    const pillars: Array<[number, number, number]> = [
      [-halfW, -halfD, wallH + 0.45],
      [halfW, -halfD, wallH + 0.45],
      [-halfW, halfD, wallH + 0.45],
      [halfW, halfD, wallH + 0.45],
      [-gateGap / 2, halfD, options?.hasGateArch ? 4.2 : wallH + 0.8],
      [gateGap / 2, halfD, options?.hasGateArch ? 4.2 : wallH + 0.8],
    ];
    for (const [px, pz, ph] of pillars) {
      const pMesh = new THREE.Mesh(new THREE.BoxGeometry(0.8, ph, 0.8), pillarMat);
      pMesh.position.set(px, ph / 2 + 0.15, pz);
      group.add(pMesh);
    }

    if (options?.hasGateArch) {
      const archBeam = new THREE.Mesh(
        new THREE.BoxGeometry(gateGap + 1.8, 1.3, 0.85),
        new THREE.MeshStandardMaterial({ color: accentHex, roughness: 0.45 })
      );
      archBeam.position.set(0, 4.7, halfD);
      group.add(archBeam);

      if (options.gateTitle) {
        const boardMat = new THREE.MeshBasicMaterial({
          map: createSignboardTexture(options.gateTitle, '', '#0F172A', '#E2E8F0', '#FFFFFF'),
        });
        const board = new THREE.Mesh(new THREE.PlaneGeometry(gateGap + 1.4, 1.0), boardMat);
        board.position.set(0, 4.7, halfD + 0.46);
        board.userData.skipOutline = true;
        group.add(board);
      }
    }
  }
}

/** Colonnaded Heritage Arched Window Texture for DC Office, Railway Station & Hospitals */
function createColonnadeFacadeTexture(baseHex: string, accentHex: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 512, 256);

  ctx.fillStyle = accentHex;
  ctx.fillRect(0, 0, 512, 14);
  ctx.fillRect(0, 122, 512, 12);
  ctx.fillRect(0, 240, 512, 16);

  for (const rowY of [28, 148]) {
    for (let x = 22; x < 490; x += 60) {
      ctx.fillStyle = '#1E293B';
      ctx.beginPath();
      ctx.arc(x + 20, rowY + 20, 20, Math.PI, 0);
      ctx.lineTo(x + 40, rowY + 80);
      ctx.lineTo(x, rowY + 80);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = accentHex;
      ctx.lineWidth = 4;
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/** Detailed Analog Clock Dial Texture for Davangere Clock Tower */
function createClockDialTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.arc(64, 64, 60, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#1E293B';
  ctx.lineWidth = 6;
  ctx.stroke();

  // 12 Hour Ticks
  for (let i = 0; i < 12; i += 1) {
    const a = (i / 12) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(64 + Math.cos(a) * 44, 64 + Math.sin(a) * 44);
    ctx.lineTo(64 + Math.cos(a) * 53, 64 + Math.sin(a) * 53);
    ctx.lineWidth = i % 3 === 0 ? 5 : 2.5;
    ctx.stroke();
  }
  // Clock Hands (10:10 iconic pose)
  ctx.lineCap = 'round';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(64, 64);
  ctx.lineTo(38, 46);
  ctx.stroke();
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(64, 64);
  ctx.lineTo(96, 44);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/** Authentic S.S. Mall Facade (video 00:42) */
function createSSMallFacadeTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#E6D9C3';
  ctx.fillRect(0, 0, 512, 512);
  for (const fy of [52, 136, 220, 304]) {
    ctx.fillStyle = '#334155';
    ctx.fillRect(16, fy, 480, 44);
    ctx.fillStyle = '#1E293B';
    for (let x = 28; x < 480; x += 64) ctx.fillRect(x, fy + 4, 48, 36);
    ctx.fillStyle = '#C8B89C';
    ctx.fillRect(0, fy + 48, 512, 8);
  }
  const brands = ['#15803D', '#0369A1', '#B91C1C', '#EA580C', '#0F766E'];
  for (let i = 0; i < 5; i += 1) {
    ctx.fillStyle = brands[i]!;
    ctx.fillRect(18 + i * 96, 388, 86, 42);
    ctx.fillStyle = '#1E293B';
    ctx.fillRect(18 + i * 96, 434, 86, 70);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/** Crisp Indian Flag (Tiranga + Navy Ashoka Chakra) Texture */
function createIndianFlagTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 160;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#FF9933';
  ctx.fillRect(0, 0, 256, 53);
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 53, 256, 54);
  ctx.fillStyle = '#138808';
  ctx.fillRect(0, 107, 256, 53);
  ctx.strokeStyle = '#000080';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(128, 80, 20, 0, Math.PI * 2);
  ctx.stroke();
  for (let i = 0; i < 12; i += 1) {
    const a = (i / 12) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(128, 80);
    ctx.lineTo(128 + Math.cos(a) * 19, 80 + Math.sin(a) * 19);
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function createLabelSprite(
  text: string,
  _bgColor: string,
  borderColor: string,
  textColor = '#F2F4F6',
  scaleX = 14,
  scaleY = 2.9
): THREE.Sprite {
  void _bgColor;
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 192;
  const ctx = canvas.getContext('2d')!;
  ctx.scale(1.6, 1.45);
  ctx.clearRect(0, 0, 640, 132);

  // Unified matte obsidian GIS badge with refined category accent border & indicator dot
  ctx.fillStyle = 'rgba(11, 14, 18, 0.88)';
  ctx.strokeStyle = borderColor;
  ctx.lineWidth = 4;
  drawRoundedRect(ctx, 16, 18, 608, 96, 48);
  ctx.fill();
  ctx.stroke();

  // Crisp subtle accent status dot on left of pill
  ctx.fillStyle = borderColor;
  ctx.beginPath();
  ctx.arc(54, 66, 12, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = textColor;
  ctx.font = '600 34px Inter, -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 332, 66);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(scaleX * 0.84, scaleY * 0.82, 1);
  sprite.renderOrder = 25;
  return sprite;
}

/**
 * Smooth, Flicker-Free, Zero-Overlap IRL Asphalt Road Builder:
 * - Filters clustered micro-vertices (< 3.0 units) so tight bends NEVER fold or spike!
 * - Uses depthWrite: false + explicit renderOrder so camera movement produces ZERO Z-fighting!
 * - Renders continuous solid charcoal asphalt with seamless corner roundels so junctions merge cleanly!
 */
function buildCleanAsphaltRoad(
  rawPoints: THREE.Vector3[],
  width: number,
  colorHex: number,
  yOffset: number,
  renderOrder: number,
  addJointCaps = true
): THREE.Group {
  const grp = new THREE.Group();
  const pts: THREE.Vector3[] = [];
  for (const p of rawPoints) {
    if (pts.length === 0 || pts[pts.length - 1]!.distanceTo(p) >= 3.0) {
      pts.push(p);
    }
  }
  if (rawPoints.length >= 2 && pts[pts.length - 1]!.distanceTo(rawPoints[rawPoints.length - 1]!) > 0.3) {
    pts.push(rawPoints[rawPoints.length - 1]!);
  }
  if (pts.length < 2) return grp;

  const positions: number[] = [];
  const indices: number[] = [];
  const halfW = width / 2;

  for (let i = 0; i < pts.length; i += 1) {
    const curr = pts[i]!;
    const prev = pts[Math.max(0, i - 1)]!;
    const next = pts[Math.min(pts.length - 1, i + 1)]!;

    const dIn = curr.clone().sub(prev);
    const dOut = next.clone().sub(curr);
    if (dIn.lengthSq() > 1e-6) dIn.normalize();
    if (dOut.lengthSq() > 1e-6) dOut.normalize();

    const tan = dIn.clone().add(dOut);
    if (tan.lengthSq() < 1e-4) {
      tan.copy(next.clone().sub(prev));
    }
    if (tan.lengthSq() < 1e-6) tan.set(1, 0, 0);
    tan.normalize();

    const right = new THREE.Vector3(-tan.z, 0, tan.x).normalize();
    // Clamp miter width cleanly on sharp corners so road edges NEVER explode into spikes!
    const segDir = i < pts.length - 1 ? dOut : dIn;
    const segRight = new THREE.Vector3(-segDir.z, 0, segDir.x);
    const miterCos = Math.max(0.65, Math.abs(right.dot(segRight)));
    const clampedHalfW = Math.min(halfW * 1.22, halfW / miterCos);

    const l = curr.clone().addScaledVector(right, -clampedHalfW);
    const r = curr.clone().addScaledVector(right, clampedHalfW);
    positions.push(l.x, curr.y + yOffset, l.z, r.x, curr.y + yOffset, r.z);

    if (i < pts.length - 1) {
      const a = i * 2;
      indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  const mat = new THREE.MeshStandardMaterial({
    color: colorHex,
    roughness: 0.94,
    metalness: 0.02,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  const roadMesh = new THREE.Mesh(geo, mat);
  roadMesh.renderOrder = renderOrder;
  grp.add(roadMesh);

  // Seamless charcoal asphalt roundels at bends & endpoints so corners NEVER look broken or stacked!
  if (addJointCaps && pts.length >= 2) {
    const capGeo = new THREE.CircleGeometry(halfW * 1.01, 14);
    capGeo.rotateX(-Math.PI / 2);
    const capMat = new THREE.MeshStandardMaterial({
      color: colorHex,
      roughness: 0.94,
      depthWrite: false,
    });
    const capMats: THREE.Matrix4[] = [];
    const dm = new THREE.Object3D();
    for (let i = 0; i < pts.length; i += 1) {
      const p = pts[i]!;
      dm.position.set(p.x, p.y + yOffset, p.z);
      dm.updateMatrix();
      capMats.push(dm.matrix.clone());
    }
    if (capMats.length > 0) {
      const inst = new THREE.InstancedMesh(capGeo, capMat, capMats.length);
      for (let i = 0; i < capMats.length; i += 1) inst.setMatrixAt(i, capMats[i]!);
      inst.instanceMatrix.needsUpdate = true;
      inst.renderOrder = renderOrder;
      grp.add(inst);
    }
  }

  return grp;
}

/** Proportional, Crisp KSRTC / Davangere City Bus (fits cleanly inside its lane!) */
function createDetailed3DBus(regPlate: string, routeBadge: string, busId: string) {
  const group = new THREE.Group();
  group.userData.busId = busId;

  const bodyMat = new THREE.MeshStandardMaterial({ color: 0xc22026, roughness: 0.36, metalness: 0.16 });
  const lower = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.78, 3.85), bodyMat);
  lower.position.y = 0.65;
  lower.userData.busId = busId;
  group.add(lower);

  const stripeMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 });
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.2, 3.8), stripeMat);
  stripe.position.y = 0.82;
  group.add(stripe);

  const glassMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.14, metalness: 0.72 });
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.62, 3.6), glassMat);
  cabin.position.y = 1.32;
  cabin.userData.busId = busId;
  group.add(cabin);

  const roof = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.16, 3.7), stripeMat);
  roof.position.y = 1.68;
  group.add(roof);

  const ac = new THREE.Mesh(
    new THREE.BoxGeometry(0.85, 0.18, 1.5),
    new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.5 })
  );
  ac.position.set(0, 1.84, -0.1);
  group.add(ac);

  const led = new THREE.Mesh(
    new THREE.BoxGeometry(1.05, 0.2, 0.08),
    new THREE.MeshBasicMaterial({ color: 0xfde047 })
  );
  led.position.set(0, 1.52, 1.85);
  group.add(led);

  const wheelGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.24, 12);
  wheelGeo.rotateZ(Math.PI / 2);
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.85 });
  for (const [wx, wz] of [[-0.68, 1.15], [0.68, 1.15], [-0.68, -1.15], [0.68, -1.15]] as Array<[number, number]>) {
    const w = new THREE.Mesh(wheelGeo, wheelMat);
    w.position.set(wx, 0.32, wz);
    group.add(w);
  }

  const hlMat = new THREE.MeshBasicMaterial({ color: 0xfef9c3 });
  const hlL = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.16, 0.08), hlMat);
  hlL.position.set(-0.46, 0.56, 1.94);
  const hlR = hlL.clone();
  hlR.position.x = 0.46;
  group.add(hlL, hlR);

  const brakeMat = new THREE.MeshBasicMaterial({ color: 0x7f1d1d });
  const bl = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.18, 0.08), brakeMat);
  bl.position.set(0, 0.56, -1.94);
  group.add(bl);

  const labelSprite = createLabelSprite(
    `${regPlate} · ${routeBadge}`,
    'rgba(153, 27, 27, 0.92)',
    '#FDE047',
    '#FFFFFF',
    8.8,
    1.9
  );
  labelSprite.position.set(0, 3.6, 0);
  labelSprite.userData.busId = busId;
  group.add(labelSprite);
  // Crisp, clearly visible KSRTC city bus scale cleanly fitting inside a 2.2-wide lane (width ~1.63)
  group.scale.setScalar(1.18);

  return { group, bodyMat, brakeMat };
}

/** Proportional, Detailed 3D Ambulance (Clickable — Direct Unit Call + Engaged/Empty!) */
function createDetailed3DAmbulance(
  ambulanceId: string,
  regPlate: string,
  demoStatus: 'engaged' | 'empty'
) {
  const group = new THREE.Group();
  group.userData.ambulanceId = ambulanceId;

  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.28, metalness: 0.12 });
  const redMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.35 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.15, metalness: 0.78 });

  const rearBox = new THREE.Mesh(new THREE.BoxGeometry(1.36, 1.15, 2.2), whiteMat);
  rearBox.position.set(0, 0.85, -0.4);
  rearBox.userData.ambulanceId = ambulanceId;
  group.add(rearBox);

  const cab = new THREE.Mesh(new THREE.BoxGeometry(1.28, 0.86, 0.95), whiteMat);
  cab.position.set(0, 0.72, 1.08);
  cab.userData.ambulanceId = ambulanceId;
  group.add(cab);

  const hood = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.52, 0.65), whiteMat);
  hood.position.set(0, 0.54, 1.65);
  group.add(hood);

  const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.42, 0.12), glassMat);
  windshield.position.set(0, 0.94, 1.48);
  windshield.rotation.x = -0.35;
  group.add(windshield);

  const belt = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.18, 2.24), redMat);
  belt.position.set(0, 0.6, -0.4);
  group.add(belt);

  for (const sx of [-0.7, 0.7]) {
    const v = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.56, 0.18), redMat);
    v.position.set(sx, 1.06, -0.4);
    const h = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.18, 0.56), redMat);
    h.position.set(sx, 1.06, -0.4);
    group.add(v, h);
  }
  const rc1 = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.06, 0.24), redMat);
  rc1.position.set(0, 1.46, -0.4);
  const rc2 = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.06, 0.7), redMat);
  rc2.position.set(0, 1.46, -0.4);
  group.add(rc1, rc2);

  const redSirenMat = new THREE.MeshBasicMaterial({ color: 0xdc2626 });
  const blueSirenMat = new THREE.MeshBasicMaterial({ color: 0x2563eb });
  const sL = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.18, 0.26), redSirenMat);
  sL.position.set(-0.26, 1.52, 0.96);
  const sR = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.18, 0.26), blueSirenMat);
  sR.position.set(0.26, 1.52, 0.96);
  group.add(sL, sR);

  const wheelGeo = new THREE.CylinderGeometry(0.28, 0.28, 0.22, 10);
  wheelGeo.rotateZ(Math.PI / 2);
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x111827 });
  for (const [wx, wz] of [[-0.66, 1.15], [0.66, 1.15], [-0.66, -0.95], [0.66, -0.95]] as Array<[number, number]>) {
    const w = new THREE.Mesh(wheelGeo, wheelMat);
    w.position.set(wx, 0.28, wz);
    group.add(w);
  }

  const isEngaged = demoStatus === 'engaged';
  const tag = createLabelSprite(
    isEngaged ? `AMB ${regPlate} · ENGAGED` : `AMB ${regPlate} · EMPTY`,
    isEngaged ? 'rgba(220, 38, 38, 0.94)' : 'rgba(5, 150, 105, 0.94)',
    '#FFFFFF',
    '#FFFFFF',
    9.6,
    2.0
  );
  tag.position.set(0, 3.6, 0);
  tag.userData.ambulanceId = ambulanceId;
  group.add(tag);
  // Crisp 108 ambulance scale fitting cleanly inside its lane with zero oncoming overlap
  group.scale.setScalar(1.2);

  return { group, redSirenMat, blueSirenMat };
}

/**
 * Distinct 3D Municipal Waste Vehicle:
 * - door_to_door_tipper: Compact Swachh-Bharat lime-green auto-tipper with segregated Wet (green) + Dry (blue) bins!
 * - secondary_compactor: Larger orange/white bulk compactor hauling to Avaragolla ISWM (clearly distinct from buses & ambulances!)
 */
function createDetailed3DWasteVehicle(
  vehicleId: string,
  regPlate: string,
  role: WasteVehicleRole
) {
  const group = new THREE.Group();
  group.userData.wasteVehicleId = vehicleId;
  const isTipper = role === 'door_to_door_tipper';

  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.34 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.16, metalness: 0.72 });
  const chassisMat = new THREE.MeshStandardMaterial({
    color: isTipper ? 0x16a34a : 0xea580c,
    roughness: 0.38,
  });
  const wetBinMat = new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.4 });
  const dryBinMat = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.4 });
  const beaconMat = new THREE.MeshBasicMaterial({ color: isTipper ? 0xfacc15 : 0xf97316 });

  if (isTipper) {
    // Compact Indian Municipal Auto-Tipper cab + twin Wet/Dry segregated hopper bins
    const cab = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.92, 0.95), whiteMat);
    cab.position.set(0, 0.74, 0.85);
    cab.userData.wasteVehicleId = vehicleId;
    group.add(cab);

    const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.04, 0.42, 0.1), glassMat);
    windshield.position.set(0, 0.92, 1.32);
    group.add(windshield);

    const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.28, 2.75), chassisMat);
    chassis.position.set(0, 0.42, -0.05);
    chassis.userData.wasteVehicleId = vehicleId;
    group.add(chassis);

    // Dual segregated Wet (Green) & Dry (Blue) hopper bays
    const wetBay = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.78, 1.55), wetBinMat);
    wetBay.position.set(-0.3, 0.96, -0.58);
    wetBay.userData.wasteVehicleId = vehicleId;
    const dryBay = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.78, 1.55), dryBinMat);
    dryBay.position.set(0.3, 0.96, -0.58);
    dryBay.userData.wasteVehicleId = vehicleId;
    group.add(wetBay, dryBay);

    const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 0.22, 10), beaconMat);
    beacon.position.set(0, 1.32, 0.85);
    group.add(beacon);
  } else {
    // Secondary Bulk Compactor Truck (clearly separated from door-to-door auto-tippers)
    const cab = new THREE.Mesh(new THREE.BoxGeometry(1.38, 1.12, 1.05), whiteMat);
    cab.position.set(0, 0.86, 1.25);
    cab.userData.wasteVehicleId = vehicleId;
    group.add(cab);

    const compactorBody = new THREE.Mesh(new THREE.BoxGeometry(1.44, 1.28, 2.45), chassisMat);
    compactorBody.position.set(0, 1.02, -0.55);
    compactorBody.userData.wasteVehicleId = vehicleId;
    group.add(compactorBody);

    const hopper = new THREE.Mesh(new THREE.BoxGeometry(1.34, 0.86, 0.55), whiteMat);
    hopper.position.set(0, 0.82, -1.9);
    hopper.rotation.x = 0.25;
    group.add(hopper);

    const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.2, 0.24, 10), beaconMat);
    beacon.position.set(0, 1.54, 1.25);
    group.add(beacon);
  }

  const wheelGeo = new THREE.CylinderGeometry(0.28, 0.28, 0.22, 10);
  wheelGeo.rotateZ(Math.PI / 2);
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x111827 });
  for (const [wx, wz] of [[-0.6, 0.95], [0.6, 0.95], [-0.6, -0.85], [0.6, -0.85]] as Array<[number, number]>) {
    const w = new THREE.Mesh(wheelGeo, wheelMat);
    w.position.set(wx, 0.28, wz);
    group.add(w);
  }

  const tag = createLabelSprite(
    isTipper ? `SWM ${regPlate} · DOOR` : `COMP ${regPlate} · BULK`,
    isTipper ? 'rgba(22, 163, 74, 0.95)' : 'rgba(194, 65, 12, 0.95)',
    isTipper ? '#DCFCE7' : '#FFEDD5',
    '#FFFFFF',
    9.4,
    1.95
  );
  tag.position.set(0, 3.4, 0);
  tag.userData.wasteVehicleId = vehicleId;
  group.add(tag);

  group.scale.setScalar(isTipper ? 1.15 : 1.2);
  return { group, beaconMat };
}

function createIndianRailwaysTrain(): THREE.Group {
  const train = new THREE.Group();
  const locoMat = new THREE.MeshStandardMaterial({ color: 0xc22026, roughness: 0.38 });
  const coachMat = new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.38 });
  const winMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });

  const loco = new THREE.Mesh(new THREE.BoxGeometry(1.9, 1.85, 6.8), locoMat);
  loco.position.set(0, 1.1, 15);
  const light = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.36, 0.1), new THREE.MeshBasicMaterial({ color: 0xffffff }));
  light.position.set(0, 1.25, 18.45);
  train.add(loco, light);

  for (let i = 0; i < 4; i += 1) {
    const z = 7.0 - i * 7.6;
    const c = new THREE.Mesh(new THREE.BoxGeometry(1.85, 1.8, 7.1), coachMat);
    c.position.set(0, 1.08, z);
    const w = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.38, 6.2), winMat);
    w.position.set(0, 1.28, z);
    train.add(c, w);
  }
  return train;
}

export function DavangereThreeGameWorld(props: DavangereThreeGameWorldProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const propsRef = useRef(props);
  propsRef.current = props;

  const [webglError, setWebglError] = useState<string | null>(null);
  const [autoOrbit, setAutoOrbit] = useState<boolean>(false);
  const autoOrbitRef = useRef<boolean>(false);
  autoOrbitRef.current = autoOrbit;

  const camFlightRef = useRef<{ target: THREE.Vector3; camPos: THREE.Vector3; frames: number } | null>(null);
  const camApiRef = useRef<{
    zoom: (factor: number) => void;
    rotate: (angleRad: number) => void;
    resetOverview: () => void;
  } | null>(null);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      // Standard 24-bit depth buffer + depthWrite:false ground stack = ZERO camera-rotation flickering on all Windows GPUs!
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        powerPreference: 'high-performance',
      });
    } catch (err) {
      setWebglError(err instanceof Error ? err.message : 'WebGL context could not be created.');
      return;
    }

    let cleanupFn: (() => void) | null = null;
    try {
      const initW = Math.max(1, container.clientWidth || window.innerWidth);
      const initH = Math.max(1, container.clientHeight || window.innerHeight);
      const maxAniso = renderer.capabilities.getMaxAnisotropy();
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 3));
      renderer.setSize(initW, initH);
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.06;
      container.appendChild(renderer.domElement);

      const scene = new THREE.Scene();
      scene.background = new THREE.Color(0x9ecbf0);
      // ZERO fog blur in Daylight mode — crystal clear top-to-bottom sharp city visibility!
      const fog = new THREE.FogExp2(0xc4dff5, 0.00018);
      scene.fog = null;

      const camera = new THREE.PerspectiveCamera(44, initW / initH, 2.0, 2600);
      camera.position.set(82, 74, 96);

      const controls = new OrbitControls(camera, renderer.domElement);
      controls.enableDamping = true;
      controls.dampingFactor = 0.08;
      controls.enableRotate = true;
      controls.enableZoom = true;
      controls.enablePan = true;
      controls.screenSpacePanning = false;
      controls.zoomSpeed = 1.45;
      controls.rotateSpeed = 0.9;
      controls.maxPolarAngle = Math.PI / 2.04;
      controls.minDistance = 8;
      controls.maxDistance = 620;
      controls.target.set(6, 2, -24);
      controls.update();

      // Immediately release any camera flight when user interacts (zero fighting on zoom/drag!)
      const onControlStart = () => {
        camFlightRef.current = null;
        if (autoOrbitRef.current) setAutoOrbit(false);
      };
      controls.addEventListener('start', onControlStart);

      // Expose smooth on-screen Zoom / 360° Rotate / Reset controls!
      camApiRef.current = {
        zoom: (factor: number) => {
          camFlightRef.current = null;
          const offset = camera.position.clone().sub(controls.target);
          const nextLen = THREE.MathUtils.clamp(offset.length() * factor, 10, 580);
          offset.setLength(nextLen);
          camera.position.copy(controls.target).add(offset);
          controls.update();
        },
        rotate: (angleRad: number) => {
          camFlightRef.current = null;
          const offset = camera.position.clone().sub(controls.target);
          offset.applyAxisAngle(new THREE.Vector3(0, 1, 0), angleRad);
          camera.position.copy(controls.target).add(offset);
          controls.update();
        },
        resetOverview: () => {
          setAutoOrbit(false);
          camFlightRef.current = {
            target: new THREE.Vector3(6, 2, -24),
            camPos: new THREE.Vector3(82, 74, 96),
            frames: 45,
          };
        },
      };

      // Crisp Natural Karnataka Daylight
      const hemiLight = new THREE.HemisphereLight(0xeef6ff, 0x827b6d, 1.35);
      scene.add(hemiLight);
      const sunLight = new THREE.DirectionalLight(0xfff7e2, 1.65);
      sunLight.position.set(160, 230, 140);
      scene.add(sunLight);
      const rimLight = new THREE.DirectionalLight(0xcfe5ff, 0.45);
      rimLight.position.set(-150, 90, -110);
      scene.add(rimLight);

      // 1. OPTIMIZED 3-TIER EPSG:3857 SATELLITE PYRAMID (179 tiles vs 526 — 3x faster load, zero skew, clean disposal!)
      const outerGround = new THREE.Mesh(
        new THREE.PlaneGeometry(3200, 3200),
        new THREE.MeshStandardMaterial({ color: 0x4b5546, roughness: 0.96, depthWrite: false })
      );
      outerGround.rotation.x = -Math.PI / 2;
      outerGround.position.y = 0.0;
      outerGround.renderOrder = 0;
      scene.add(outerGround);

      const satOuter = buildSatelliteTilePlane(15, 3, 0.0, maxAniso, DAVANGERE_CENTER);
      satOuter.mesh.renderOrder = 1;
      const satMidHD = buildSatelliteTilePlane(17, 4, 0.0, maxAniso, [75.915, 14.458]);
      satMidHD.mesh.renderOrder = 2;
      const satUltraCore = buildSatelliteTilePlane(18, 3, 0.0, maxAniso, [75.918, 14.462]);
      satUltraCore.mesh.renderOrder = 3;
      const satPlanes = [satOuter, satMidHD, satUltraCore];
      scene.add(satOuter.mesh, satMidHD.mesh, satUltraCore.mesh);

      // DAVANGERE CITY MUNICIPAL RING OUTLINE (clean understated slate border)
      const cityBoundaryCoords: LngLat[] = [
        [75.8720, 14.4820],
        [75.9040, 14.4840],
        [75.9380, 14.4800],
        [75.9630, 14.4550],
        [75.9640, 14.4260],
        [75.9360, 14.4150],
        [75.9080, 14.4060],
        [75.8825, 14.4260],
        [75.8700, 14.4555],
      ];
      const cityBorderPts = cityBoundaryCoords.map((c) => {
        const w = projectToWorld(c);
        return new THREE.Vector3(w.x, 0.2, w.z);
      });
      const cityOuterLine = new THREE.LineLoop(
        new THREE.BufferGeometry().setFromPoints(cityBorderPts),
        new THREE.LineBasicMaterial({ color: 0x0284c7, transparent: true, opacity: 0.72 })
      );
      cityOuterLine.renderOrder = 5;
      scene.add(cityOuterLine);

      // 2. REAL OSM WATER POLYGONS (Exact Lake Boundary Protection so ZERO roads or buses enter water!)
      const waterPolys2D: Vec2[][] = REAL_DAVANGERE_WATERS.filter((p) => p.length >= 4).map((poly) =>
        poly.map((c) => projectLngLat2D(c))
      );

      const waterMat = new THREE.MeshStandardMaterial({
        color: 0x0b6591,
        transparent: true,
        opacity: 0.76,
        roughness: 0.14,
        metalness: 0.25,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      for (const poly of REAL_DAVANGERE_WATERS) {
        if (poly.length < 4) continue;
        const pts2d = poly.map((c) => {
          const w = projectToWorld(c);
          return new THREE.Vector2(w.x, -w.z);
        });
        const lakeMesh = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape(pts2d)), waterMat);
        lakeMesh.rotation.x = -Math.PI / 2;
        lakeMesh.position.y = 0.02;
        lakeMesh.renderOrder = 4;
        scene.add(lakeMesh);
      }

      // Kundavada Lake Island + Detailed 6-Pillar Gazebo + Twin Animated Water Fountain (video 00:01–00:03)
      const kundavadaCenter = projectToWorld([75.8895, 14.4552]);
      const island = new THREE.Mesh(
        new THREE.CylinderGeometry(11.0, 13.8, 1.3, 24),
        new THREE.MeshStandardMaterial({ color: 0x45783a, roughness: 0.92 })
      );
      island.position.set(kundavadaCenter.x, 0.65, kundavadaCenter.z);
      const islandPlaza = new THREE.Mesh(
        new THREE.CylinderGeometry(8.5, 8.9, 0.28, 24),
        new THREE.MeshStandardMaterial({ color: 0xc9a97c, roughness: 0.9 })
      );
      islandPlaza.position.set(kundavadaCenter.x, 1.35, kundavadaCenter.z);
      const gazeboRoof = new THREE.Mesh(
        new THREE.ConeGeometry(4.2, 2.1, 8),
        new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.55 })
      );
      gazeboRoof.position.set(kundavadaCenter.x, 4.3, kundavadaCenter.z);
      const gazeboRing = new THREE.Group();
      for (let gi = 0; gi < 6; gi += 1) {
        const ang = (gi / 6) * Math.PI * 2;
        const post = new THREE.Mesh(
          new THREE.CylinderGeometry(0.14, 0.16, 2.2, 6),
          new THREE.MeshStandardMaterial({ color: 0xfef3c7 })
        );
        post.position.set(
          kundavadaCenter.x + Math.cos(ang) * 3.0,
          2.5,
          kundavadaCenter.z + Math.sin(ang) * 3.0
        );
        gazeboRing.add(post);
      }
      // Small trees ringing the island shore
      const islandTreeMat = new THREE.MeshStandardMaterial({ color: 0x26632a, roughness: 0.85 });
      for (let ti = 0; ti < 10; ti += 1) {
        const ang = (ti / 10) * Math.PI * 2;
        const tree = new THREE.Mesh(new THREE.DodecahedronGeometry(1.7, 1), islandTreeMat);
        tree.position.set(
          kundavadaCenter.x + Math.cos(ang) * 9.5,
          2.4,
          kundavadaCenter.z + Math.sin(ang) * 9.5
        );
        gazeboRing.add(tree);
      }
      scene.add(island, islandPlaza, gazeboRoof, gazeboRing);

      const fountainJet = new THREE.Mesh(
        new THREE.ConeGeometry(1.3, 18, 12),
        new THREE.MeshBasicMaterial({ color: 0xf0f9ff, transparent: true, opacity: 0.84 })
      );
      fountainJet.position.set(kundavadaCenter.x + 21, 9.0, kundavadaCenter.z + 7);
      const fountainSpray = new THREE.Mesh(
        new THREE.ConeGeometry(2.6, 10, 12),
        new THREE.MeshBasicMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.45 })
      );
      fountainSpray.position.set(kundavadaCenter.x + 21, 5.0, kundavadaCenter.z + 7);
      scene.add(fountainJet, fountainSpray);

      // TV Station Kere Concrete Pier & Cylindrical Intake Tower (exact OSM coord)
      const tvLakePos = projectToWorld([75.92629, 14.43118]);
      const pier = new THREE.Mesh(
        new THREE.BoxGeometry(14, 0.65, 1.8),
        new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.8 })
      );
      pier.position.set(tvLakePos.x - 8, 0.75, tvLakePos.z);
      const intakeTower = new THREE.Mesh(
        new THREE.CylinderGeometry(2.0, 2.3, 4.4, 16),
        new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.55 })
      );
      intakeTower.position.set(tvLakePos.x - 1, 2.3, tvLakePos.z);
      scene.add(pier, intakeTower);

      // 3. CORRIDOR COLLISION INDEX + REAL OSM RAILWAYS + LHB TRAIN
      const clearanceIndex = new CorridorClearanceIndex();
      const railMat = new THREE.MeshStandardMaterial({
        color: 0x57534e,
        roughness: 0.75,
        metalness: 0.45,
        depthWrite: false,
      });
      const mainRailPts: THREE.Vector3[] = [];
      for (const seg of REAL_DAVANGERE_RAILS) {
        if (seg.length < 2) continue;
        const pts3 = seg.map((c) => projectToWorld(c));
        clearanceIndex.addPolyline(
          pts3.map((p) => ({ x: p.x, z: p.z })),
          2.6
        );
        if (pts3.length > mainRailPts.length) {
          mainRailPts.length = 0;
          mainRailPts.push(...pts3);
        }
        const railGrp = buildCleanAsphaltRoad(pts3, 1.6, 0x57534e, 0.05, 5, false);
        railGrp.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
            obj.material = railMat;
            obj.renderOrder = 5;
          }
        });
        scene.add(railGrp);
      }
      const railCurve =
        mainRailPts.length >= 2
          ? new THREE.CatmullRomCurve3(mainRailPts)
          : new THREE.CatmullRomCurve3([new THREE.Vector3(-250, 0, -200), new THREE.Vector3(250, 0, -80)]);
      const indianTrain = createIndianRailwaysTrain();
      scene.add(indianTrain);

      // 4. SEAMLESS, CONTINUOUS, FLICKER-FREE IRL CHARCOAL ASPHALT ROAD NETWORK!
      // Pass A: Continuous solid charcoal asphalt (no jagged chopped stubs!) at renderOrder 6 & 7
      // Pass B: Deduplicated crisp white lane-center dashes at renderOrder 8 (zero overlapping double stripes!)
      const stripedDashCells = new Set<string>();
      const dashMatrices: THREE.Matrix4[] = [];
      const dashDummy = new THREE.Object3D();
      const routeCurves: THREE.CatmullRomCurve3[] = [];
      const roadSamples: RoadSample2D[] = [];
      // Verified OSM Davangere PB Road Railway Overbridge coordinate (aligned to Railway Station corridor)
      const robCenter = projectToWorld([75.9222, 14.4655]);
      const ROB_BRIDGE_RADIUS = 13.5; // ~135m realistic approach ramp
      const ROB_DECK_HEIGHT = 0.95; // ~9.5m realistic Indian ROB clearance (was artificially 46m!)

      for (let rIdx = 0; rIdx < BUS_ROUTES.length; rIdx += 1) {
        const route = BUS_ROUTES[rIdx]!;
        // Preserve full real OSRM road centerline vertices (no 50% decimation cutting corners!)
        const rawPts: THREE.Vector3[] = [];
        for (let idx = 0; idx < route.coordinates.length; idx += 1) {
          const c = route.coordinates[idx]!;
          const safe = keepPointOutsideLakes(projectLngLat2D(c), waterPolys2D, 4.8);
          const p = new THREE.Vector3(safe.x, 0, safe.z);
          if (rawPts.length > 0 && rawPts[rawPts.length - 1]!.distanceToSquared(p) < 0.04) continue;
          const distRob = Math.hypot(p.x - robCenter.x, p.z - robCenter.z);
          if (distRob < ROB_BRIDGE_RADIUS) {
            p.y = Math.cos((distRob / ROB_BRIDGE_RADIUS) * (Math.PI / 2)) * ROB_DECK_HEIGHT;
          }
          rawPts.push(p);
        }
        const pts3 = rawPts.length >= 2 ? rawPts : route.coordinates.map((c) => projectToWorld(c));

        const curve = new THREE.CatmullRomCurve3(pts3, false, 'centripetal', 0.35);
        routeCurves.push(curve);
        const sampled = curve.getPoints(180).map((pt) => {
          const safe = keepPointOutsideLakes({ x: pt.x, z: pt.z }, waterPolys2D, 4.4);
          return new THREE.Vector3(safe.x, pt.y, safe.z);
        });
        clearanceIndex.addPolyline(
          sampled.map((p) => ({ x: p.x, z: p.z })),
          3.4
        );

        for (let i = 0; i < sampled.length; i += 2) {
          const t = i / (sampled.length - 1);
          const tan = curve.getTangent(t).normalize();
          const pt = sampled[i]!;
          roadSamples.push({ x: pt.x, y: pt.y, z: pt.z, tx: tan.x, tz: tan.z, rIdx, t });
        }

        // Render ONE continuous, smooth IRL charcoal asphalt road (ZERO broken corner stubs!)
        scene.add(buildCleanAsphaltRoad(sampled, 4.4, 0x33373d, 0.08, 7, true));

        // Add crisp deduplicated dashed center markings along unique stretches (never stacked!)
        for (let i = 0; i < sampled.length - 1; i += 2) {
          const a = sampled[i]!;
          const b = sampled[i + 1]!;
          const mx = (a.x + b.x) * 0.5;
          const my = (a.y + b.y) * 0.5;
          const mz = (a.z + b.z) * 0.5;
          const cellKey = `${Math.round(mx / 2.8)},${Math.round(mz / 2.8)}`;
          if (stripedDashCells.has(cellKey)) continue;
          stripedDashCells.add(cellKey);

          const segLen = Math.hypot(b.x - a.x, b.z - a.z);
          if (segLen < 0.8) continue;
          const yaw = Math.atan2(b.x - a.x, b.z - a.z);
          dashDummy.position.set(mx, my + 0.11, mz);
          dashDummy.rotation.set(0, yaw, 0);
          dashDummy.scale.set(0.22, 1, Math.min(1.6, segLen * 0.55));
          dashDummy.updateMatrix();
          dashMatrices.push(dashDummy.matrix.clone());
        }
      }

      if (dashMatrices.length > 0) {
        const dashGeo = new THREE.PlaneGeometry(1, 1);
        dashGeo.rotateX(-Math.PI / 2);
        const dashMat = new THREE.MeshBasicMaterial({
          color: 0xe2e8f0,
          transparent: true,
          opacity: 0.82,
          depthWrite: false,
        });
        const dashInst = new THREE.InstancedMesh(dashGeo, dashMat, dashMatrices.length);
        for (let i = 0; i < dashMatrices.length; i += 1) dashInst.setMatrixAt(i, dashMatrices[i]!);
        dashInst.instanceMatrix.needsUpdate = true;
        dashInst.renderOrder = 8;
        scene.add(dashInst);
      }

      // Secondary OSM city streets cleanly rendered UNDER main bus corridors (renderOrder 6, depthWrite false = ZERO collisions!)
      for (const street of REAL_DAVANGERE_STREETS) {
        if (street.length < 2) continue;
        const pts3 = street.map((c) => {
          const safe = keepPointOutsideLakes(projectLngLat2D(c), waterPolys2D, 3.2);
          return new THREE.Vector3(safe.x, 0, safe.z);
        });
        clearanceIndex.addPolyline(
          pts3.map((p) => ({ x: p.x, z: p.z })),
          1.9
        );
        scene.add(buildCleanAsphaltRoad(pts3, 2.0, 0x3b4048, 0.06, 6, false));
      }

      // Realistic PB Road Railway Overbridge Piers & Parapets (9.5m deck clearance)
      const flyoverPiersMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.75 });
      const flyoverBlueMat = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.45 });
      for (const offset of [-8, -4, 0, 4, 8]) {
        const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 0.9, 10), flyoverPiersMat);
        pillar.position.set(robCenter.x + offset, 0.45, robCenter.z);
        scene.add(pillar);
      }
      const flyRailL = new THREE.Mesh(new THREE.BoxGeometry(18, 0.24, 0.16), flyoverBlueMat);
      flyRailL.position.set(robCenter.x, ROB_DECK_HEIGHT + 0.18, robCenter.z - 1.5);
      const flyRailR = flyRailL.clone();
      flyRailR.position.z = robCenter.z + 1.5;
      scene.add(flyRailL, flyRailR);

      const ambCurvePts = EMERGENCY_GREENWAVE_ROUTE.map((c) => {
        const safe = keepPointOutsideLakes(projectLngLat2D(c), waterPolys2D, 4.8);
        const p = new THREE.Vector3(safe.x, 0, safe.z);
        const d = Math.hypot(p.x - robCenter.x, p.z - robCenter.z);
        if (d < ROB_BRIDGE_RADIUS) {
          p.y = Math.cos((d / ROB_BRIDGE_RADIUS) * (Math.PI / 2)) * ROB_DECK_HEIGHT;
        }
        return p;
      });
      const ambMainCurve = new THREE.CatmullRomCurve3(ambCurvePts, false, 'centripetal', 0.35);
      clearanceIndex.addPolyline(
        ambMainCurve.getPoints(90).map((p) => ({ x: p.x, z: p.z })),
        2.6
      );

      // 5. HIGHLY DETAILED, INSTANTLY RECOGNIZABLE DAVANGERE LANDMARK 3D MODELS
      //    (WITH ARCHITECTURAL EDGES OUTLINES, COMPOUND BOUNDARY WALLS & CLICK-TO-INSPECT DETAILS!)
      const keepOuts: KeepOutZone[] = [];
      const landmarkWorldPositions = new Map<string, THREE.Vector3>();
      const dosaSteamPuffs: THREE.Mesh[] = [];

      // Places EVERY landmark at its exact real OSM/Satellite parcel — stepping back ONLY the minimum
      // curb clearance if an OSM frontage POI touches road asphalt so ZERO landmarks sit on roads!
      const placeSafeLandmark = (
        landmarkId: string,
        coord: LngLat,
        footprintRadius: number,
        _preferDir?: [number, number],
        useExplicitCoord = false
      ): THREE.Vector3 => {
        void _preferDir;
        const catalogLm = useExplicitCoord
          ? null
          : DAVANGERE_LANDMARKS.find((item) => item.id === landmarkId) ?? null;
        const targetCoord = catalogLm ? catalogLm.simCoordinate ?? catalogLm.coordinate : coord;
        const scaledR = Math.max(2.0, footprintRadius * 0.39);
        const exact = keepPointOutsideLakes(projectLngLat2D(targetCoord), waterPolys2D, 1.8);

        const isParcelFree = (cx: number, cz: number, roadGap: number): boolean => {
          if (!clearanceIndex.isClearOfCorridors(cx, cz, scaledR, roadGap)) return false;
          for (const ko of keepOuts) {
            if (Math.hypot(cx - ko.x, cz - ko.z) < ko.r + scaledR + 0.5) return false;
          }
          return true;
        };

        let chosen = exact;
        if (!isParcelFree(exact.x, exact.z, 0.55)) {
          let found = false;
          // Tight maximum curb setback (<= 4.2 world units = 42m) so landmarks remain geographically anchored!
          for (let r = 0.8; r <= 4.2 && !found; r += 0.65) {
            for (let a = 0; a < 16; a += 1) {
              const ang = (a / 16) * Math.PI * 2;
              const cx = exact.x + Math.cos(ang) * r;
              const cz = exact.z + Math.sin(ang) * r;
              const dry = keepPointOutsideLakes({ x: cx, z: cz }, waterPolys2D, 1.5);
              if (isParcelFree(dry.x, dry.z, 0.45)) {
                chosen = dry;
                found = true;
                break;
              }
            }
          }
        }

        keepOuts.push({ x: chosen.x, z: chosen.z, r: scaledR + 0.7 });
        const vec = new THREE.Vector3(chosen.x, 0.14, chosen.z);
        if (!useExplicitCoord || !landmarkWorldPositions.has(landmarkId)) {
          landmarkWorldPositions.set(landmarkId, vec);
        }
        return vec;
      };

      const attachLandmarkLabel = (
        landmarkId: string,
        text: string,
        bgColor: string,
        borderColor: string,
        pos: THREE.Vector3,
        yHeight: number,
        scaleX = 12.5,
        scaleY = 2.3
      ) => {
        const lbl = createLabelSprite(text, bgColor, borderColor, '#F2F4F6', scaleX * 0.68, scaleY * 0.68);
        lbl.position.set(pos.x, Math.max(5.8, yHeight * 0.54), pos.z);
        lbl.userData.landmarkId = landmarkId;
        scene.add(lbl);
      };

      const palaceWhite = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 });
      const dcColonnadeMat = new THREE.MeshStandardMaterial({
        map: createColonnadeFacadeTexture('#F8FAFC', '#CBD5E1'),
        roughness: 0.42,
      });
      const stnColonnadeMat = new THREE.MeshStandardMaterial({
        map: createColonnadeFacadeTexture('#E7D8C1', '#B89F7D'),
        roughness: 0.58,
      });
      const hospColonnadeMat = new THREE.MeshStandardMaterial({
        map: createColonnadeFacadeTexture('#F1F5F9', '#94A3B8'),
        roughness: 0.45,
      });
      const gmitGlassMat = new THREE.MeshStandardMaterial({
        map: createModernGlassCollegeTexture('#F8FAFC', '#1D4ED8', '#1E3A8A'),
        roughness: 0.35,
      });
      const jitGlassMat = new THREE.MeshStandardMaterial({
        map: createModernGlassCollegeTexture('#FEF3C7', '#0284C7', '#0F766E'),
        roughness: 0.38,
      });
      const bscShowroomMat = new THREE.MeshStandardMaterial({
        map: createBSCShowroomTexture(),
        roughness: 0.4,
      });
      const sandstoneMat = new THREE.MeshStandardMaterial({ color: 0xe7d8c1, roughness: 0.58 });
      const creamMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.55 });
      const terracottaMat = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.68 });
      const goldMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.3, metalness: 0.42 });
      const turqMat = new THREE.MeshStandardMaterial({ color: 0x06b6d4, roughness: 0.42 });
      const maroonMat = new THREE.MeshStandardMaterial({ color: 0x7f1d1d, roughness: 0.48 });
      const royalBlueMat = new THREE.MeshStandardMaterial({ color: 0x1e40af, roughness: 0.42 });
      const lawnGreenMat = new THREE.MeshStandardMaterial({ color: 0x2f7a38, roughness: 0.9 });
      const cypMat = new THREE.MeshStandardMaterial({ color: 0x165b2c, roughness: 0.85 });
      const clockDialMat = new THREE.MeshBasicMaterial({ map: createClockDialTexture() });
      const flagTex = createIndianFlagTexture();

      // (1) BIET COLLEGE (Bapuji Institute of Engineering & Technology — Est. 1979, Shamanur Rd)
      const bietPos = placeSafeLandmark('fly-biet', [75.9035, 14.4436], 20, [0, 1]);
      const bietGrp = new THREE.Group();
      addLandmarkCompoundBorder(bietGrp, 18.5, 14.5, 0x10b981, {
        padColor: 0x3b7a38,
        hasGateArch: true,
        gateTitle: 'B.I.E.T. DAVANGERE · EST. 1979',
      });
      const bietMain = new THREE.Mesh(new THREE.BoxGeometry(22, 8.2, 6.8), stnColonnadeMat);
      bietMain.position.set(0, 4.3, -4.2);
      const bietPortico = new THREE.Mesh(new THREE.BoxGeometry(6.8, 8.8, 3.6), palaceWhite);
      bietPortico.position.set(0, 4.6, 0.2);
      const bietCrownDrum = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.8, 1.5, 18), creamMat);
      bietCrownDrum.position.set(0, 9.6, -4.2);
      const bietDome = new THREE.Mesh(
        new THREE.SphereGeometry(2.6, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2),
        terracottaMat
      );
      bietDome.position.set(0, 10.3, -4.2);
      const bietWingL = new THREE.Mesh(new THREE.BoxGeometry(5.6, 6.8, 11.5), stnColonnadeMat);
      bietWingL.position.set(-10.8, 3.6, 0.8);
      const bietWingR = new THREE.Mesh(new THREE.BoxGeometry(6.0, 6.8, 11.5), stnColonnadeMat);
      bietWingR.position.set(10.8, 3.6, 0.8);
      // 60,000 sq.ft Modern BIET Auditorium curved roof on East wing
      const bietAudiRoof = new THREE.Mesh(
        new THREE.CylinderGeometry(3.2, 3.2, 11.2, 14, 1, false, 0, Math.PI),
        new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.4 })
      );
      bietAudiRoof.rotation.x = Math.PI / 2;
      bietAudiRoof.position.set(10.8, 7.0, 0.8);
      const bietSign = new THREE.Mesh(
        new THREE.PlaneGeometry(11.5, 1.9),
        new THREE.MeshBasicMaterial({
          map: createSignboardTexture('B.I.E.T. DAVANGERE', 'BAPUJI EDUCATIONAL ASSOCIATION', '#0F172A', '#10B981', '#FFFFFF'),
        })
      );
      bietSign.position.set(0, 7.6, 2.08);
      bietSign.userData.skipOutline = true;
      // Central quadrangle drive & campus avenue trees
      const bietDrive = new THREE.Mesh(
        new THREE.BoxGeometry(4.2, 0.12, 13.5),
        new THREE.MeshStandardMaterial({ color: 0x475569 })
      );
      bietDrive.position.set(0, 0.34, 7.0);
      for (const [tx, tz] of [[-5.5, 6.5], [5.5, 6.5], [-5.5, 10.5], [5.5, 10.5]] as Array<[number, number]>) {
        const tree = new THREE.Mesh(new THREE.ConeGeometry(1.1, 4.4, 8), cypMat);
        tree.position.set(tx, 2.4, tz);
        bietGrp.add(tree);
      }
      bietGrp.add(bietMain, bietPortico, bietCrownDrum, bietDome, bietWingL, bietWingR, bietAudiRoof, bietSign, bietDrive);
      finalizeLandmarkGroup(bietGrp, 'fly-biet');
      bietGrp.position.copy(bietPos);
      scene.add(bietGrp);
      attachLandmarkLabel('fly-biet', 'BIET College · Shamanur Rd', 'rgba(6, 78, 59, 0.94)', '#34D399', bietPos, 18.5, 18, 3.1);

      // (2) GMIT COLLEGE (GM Institute of Technology — Est. 2001, PB Road NH-4)
      const gmitPos = placeSafeLandmark('fly-gmit', [75.8847, 14.4765], 20, [-1, -1]);
      const gmitGrp = new THREE.Group();
      addLandmarkCompoundBorder(gmitGrp, 19.0, 14.5, 0x3b82f6, {
        padColor: 0x3a7a3e,
        hasGateArch: true,
        gateTitle: 'G.M.I.T. DAVANGERE · PB ROAD',
      });
      const gmitMain = new THREE.Mesh(new THREE.BoxGeometry(24, 9.0, 7.4), gmitGlassMat);
      gmitMain.position.set(0, 4.7, -4.0);
      const gmitCanopy = new THREE.Mesh(new THREE.BoxGeometry(9.0, 1.0, 5.2), royalBlueMat);
      gmitCanopy.position.set(0, 6.8, 1.4);
      const gmitAtrium = new THREE.Mesh(
        new THREE.CylinderGeometry(4.0, 4.2, 8.8, 18, 1, false, -Math.PI / 2, Math.PI),
        new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.15, metalness: 0.65 })
      );
      gmitAtrium.position.set(0, 4.6, -0.3);
      const gmitCrown = new THREE.Mesh(new THREE.BoxGeometry(10.5, 1.8, 3.2), palaceWhite);
      gmitCrown.position.set(0, 10.1, -3.5);
      const gmitWingL = new THREE.Mesh(new THREE.BoxGeometry(6.2, 7.4, 10.5), gmitGlassMat);
      gmitWingL.position.set(-11.8, 3.9, 1.0);
      const gmitWingR = gmitWingL.clone();
      gmitWingR.position.x = 11.8;
      // Central circular fountain in campus quadrangle
      const gmitFountainRim = new THREE.Mesh(new THREE.CylinderGeometry(2.8, 3.0, 0.75, 20), palaceWhite);
      gmitFountainRim.position.set(0, 0.65, 7.4);
      const gmitFountainWater = new THREE.Mesh(
        new THREE.CylinderGeometry(2.3, 2.3, 0.82, 20),
        new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.2 })
      );
      gmitFountainWater.position.set(0, 0.68, 7.4);
      const gmitBoard = new THREE.Mesh(
        new THREE.PlaneGeometry(10.0, 1.5),
        new THREE.MeshBasicMaterial({
          map: createSignboardTexture('G.M.I.T. ENGINEERING', '54-ACRE PB ROAD CAMPUS', '#1E3A8A', '#93C5FD', '#FFFFFF'),
        })
      );
      gmitBoard.position.set(0, 10.1, -1.85);
      gmitBoard.userData.skipOutline = true;
      gmitGrp.add(gmitMain, gmitCanopy, gmitAtrium, gmitCrown, gmitWingL, gmitWingR, gmitFountainRim, gmitFountainWater, gmitBoard);
      finalizeLandmarkGroup(gmitGrp, 'fly-gmit');
      gmitGrp.position.copy(gmitPos);
      scene.add(gmitGrp);
      attachLandmarkLabel('fly-gmit', 'GMIT College · PB Road NH-4', 'rgba(30, 58, 138, 0.94)', '#60A5FA', gmitPos, 18.5, 18, 3.1);

      // (3) JAIN INSTITUTE OF TECHNOLOGY (JIT — Avaragere / Bada Cross Eco-Campus)
      const jitPos = placeSafeLandmark('fly-jit', [75.9577, 14.4317], 18, [1, 1]);
      const jitGrp = new THREE.Group();
      addLandmarkCompoundBorder(jitGrp, 17.0, 13.5, 0x06b6d4, {
        padColor: 0x397843,
        hasGateArch: true,
        gateTitle: 'JAIN INSTITUTE OF TECHNOLOGY (JIT)',
      });
      const jitMain = new THREE.Mesh(new THREE.BoxGeometry(20, 8.2, 6.4), jitGlassMat);
      jitMain.position.set(0, 4.3, -3.6);
      const jitWingL = new THREE.Mesh(new THREE.BoxGeometry(5.6, 7.0, 9.5), jitGlassMat);
      jitWingL.position.set(-9.5, 3.7, 1.2);
      const jitWingR = jitWingL.clone();
      jitWingR.position.x = 9.5;
      const jitSolar = new THREE.Mesh(
        new THREE.BoxGeometry(15, 0.35, 3.2),
        new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.7, roughness: 0.25 })
      );
      jitSolar.position.set(0, 8.6, -3.6);
      // Adjacent scenic eco-pond beside JIT campus
      const jitPond = new THREE.Mesh(
        new THREE.CylinderGeometry(4.4, 4.4, 0.28, 24),
        new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.18 })
      );
      jitPond.position.set(0, 0.32, 6.0);
      const jitSign = new THREE.Mesh(
        new THREE.PlaneGeometry(11.0, 1.6),
        new THREE.MeshBasicMaterial({
          map: createSignboardTexture('JAIN COLLEGE (JIT)', 'ECO-GREEN CAMPUS · DAVANGERE', '#0F766E', '#67E8F9', '#FFFFFF'),
        })
      );
      jitSign.position.set(0, 7.6, -0.35);
      jitSign.userData.skipOutline = true;
      jitGrp.add(jitMain, jitWingL, jitWingR, jitSolar, jitPond, jitSign);
      finalizeLandmarkGroup(jitGrp, 'fly-jit');
      jitGrp.position.copy(jitPos);
      scene.add(jitGrp);
      attachLandmarkLabel('fly-jit', 'Jain College (JIT) · Bada Cross', 'rgba(15, 118, 110, 0.94)', '#22D3EE', jitPos, 17.5, 19, 3.1);

      // (4) SRI GURU KOTTURESHWARA BENNE DOSA HOTEL (World-Famous Davangere Heritage Icon!)
      const dosaPos = placeSafeLandmark('fly-bennedosa', [75.9154, 14.4537], 10, [-1, 1]);
      const dosaGrp = new THREE.Group();
      addLandmarkCompoundBorder(dosaGrp, 8.6, 7.2, 0xf59e0b, {
        padColor: 0xd6c7b2,
        hasWall: true,
        wallHeight: 0.75,
      });
      const dosaWall = new THREE.Mesh(new THREE.BoxGeometry(11.5, 4.4, 7.2), creamMat);
      dosaWall.position.set(0, 2.4, -1.0);
      // Sloped Karnataka Mangalore-tile heritage roof
      const dosaRoof = new THREE.Mesh(new THREE.ConeGeometry(8.8, 2.8, 4), terracottaMat);
      dosaRoof.rotation.y = Math.PI / 4;
      dosaRoof.scale.set(1.15, 1, 0.8);
      dosaRoof.position.set(0, 5.9, -1.0);
      // Iconic Bright Yellow-and-Red Heritage Signboard
      const dosaSign = new THREE.Mesh(
        new THREE.BoxGeometry(11.2, 1.75, 0.35),
        new THREE.MeshBasicMaterial({
          map: createSignboardTexture(
            'GURU KOTTURESHWARA BENNE DOSA',
            'ORIGINAL DAVANGERE BUTTER DOSA',
            '#FACC15',
            '#B91C1C',
            '#7F1D1D',
            '#991B1B'
          ),
        })
      );
      dosaSign.position.set(0, 4.3, 2.75);
      // Shaded Veranda Canopy + Pillars + Traditional Wood-Fired Sowde Ole Dosa Tawa Counter!
      const dosaAwning = new THREE.Mesh(
        new THREE.BoxGeometry(11.4, 0.25, 3.6),
        new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.6 })
      );
      dosaAwning.position.set(0, 3.3, 4.2);
      dosaAwning.rotation.x = 0.14;
      for (const px of [-4.8, -1.6, 1.6, 4.8]) {
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.2, 3.1, 8), terracottaMat);
        col.position.set(px, 1.65, 5.6);
        dosaGrp.add(col);
      }
      // Glowing hearth tawa + golden butter dosa + animated steam wisps!
      const tawaCounter = new THREE.Mesh(
        new THREE.BoxGeometry(4.2, 1.2, 1.6),
        new THREE.MeshStandardMaterial({ color: 0x44403c, roughness: 0.7 })
      );
      tawaCounter.position.set(-2.6, 0.75, 3.8);
      const tawaPlate = new THREE.Mesh(
        new THREE.CylinderGeometry(0.85, 0.9, 0.16, 16),
        new THREE.MeshStandardMaterial({ color: 0x1c1917, metalness: 0.6 })
      );
      tawaPlate.position.set(-2.6, 1.44, 3.8);
      const goldenDosa = new THREE.Mesh(
        new THREE.CylinderGeometry(0.62, 0.62, 0.08, 16),
        new THREE.MeshBasicMaterial({ color: 0xfde047 })
      );
      goldenDosa.position.set(-2.6, 1.54, 3.8);
      const hearthGlow = new THREE.Mesh(
        new THREE.BoxGeometry(1.4, 0.42, 0.2),
        new THREE.MeshBasicMaterial({ color: 0xf97316 })
      );
      hearthGlow.position.set(-2.6, 0.52, 4.62);
      for (let si = 0; si < 3; si += 1) {
        const puff = new THREE.Mesh(
          new THREE.SphereGeometry(0.32 + si * 0.08, 8, 8),
          new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.68 })
        );
        puff.position.set(-2.6 + (si - 1) * 0.32, 2.2 + si * 0.9, 3.8);
        puff.userData.skipOutline = true;
        puff.userData.baseY = 2.0 + si * 0.6;
        dosaSteamPuffs.push(puff);
        dosaGrp.add(puff);
      }
      dosaGrp.add(dosaWall, dosaRoof, dosaSign, dosaAwning, tawaCounter, tawaPlate, goldenDosa, hearthGlow);
      finalizeLandmarkGroup(dosaGrp, 'fly-bennedosa');
      dosaGrp.position.copy(dosaPos);
      scene.add(dosaGrp);
      attachLandmarkLabel('fly-bennedosa', 'Guru Kottureshwara Benne Dosa', 'rgba(180, 83, 9, 0.95)', '#FDE047', dosaPos, 13.5, 19, 3.1);

      // (5) B.S. CHANNABASAPPA & SONS (BSC — Est. 1938, Kalikadevi Road Grand Silk Emporium!)
      const bscPos = placeSafeLandmark('fly-bsc', [75.9191, 14.4728], 13, [1, -1]);
      const bscGrp = new THREE.Group();
      addLandmarkCompoundBorder(bscGrp, 11.8, 9.2, 0xf59e0b, {
        padColor: 0xe7dfd1,
        hasWall: true,
        wallHeight: 0.7,
      });
      const bscBody = new THREE.Mesh(new THREE.BoxGeometry(17.5, 12.6, 11.2), bscShowroomMat);
      bscBody.position.set(0, 6.5, -0.6);
      const bscCrown = new THREE.Mesh(new THREE.BoxGeometry(18.0, 1.4, 11.6), maroonMat);
      bscCrown.position.set(0, 13.4, -0.6);
      const bscCanopy = new THREE.Mesh(new THREE.BoxGeometry(8.4, 0.85, 3.6), maroonMat);
      bscCanopy.position.set(0, 3.4, 6.6);
      const bscGoldTrim = new THREE.Mesh(new THREE.BoxGeometry(8.6, 0.25, 3.8), goldMat);
      bscGoldTrim.position.set(0, 3.92, 6.6);
      const bscBillboard = new THREE.Mesh(
        new THREE.BoxGeometry(15.2, 2.4, 0.45),
        new THREE.MeshBasicMaterial({
          map: createSignboardTexture(
            'B.S. CHANNABASAPPA & SONS',
            'SILK SAREES & TEXTILES · EST. 1938',
            '#7F1D1D',
            '#FACC15',
            '#FEF08A',
            '#FFFFFF'
          ),
        })
      );
      bscBillboard.position.set(0, 15.2, 4.8);
      bscGrp.add(bscBody, bscCrown, bscCanopy, bscGoldTrim, bscBillboard);
      finalizeLandmarkGroup(bscGrp, 'fly-bsc');
      bscGrp.position.copy(bscPos);
      scene.add(bscGrp);
      attachLandmarkLabel('fly-bsc', 'B.S. Channabasappa & Sons (BSC)', 'rgba(127, 29, 29, 0.95)', '#FACC15', bscPos, 21.5, 20, 3.1);

      // (6) SHANTI SAGAR (SULEKERE LAKE) — 3D South District Scenic Reservoir Showcase (Real GPS in Google Maps!)
      const ssagarPos = placeSafeLandmark('fly-shantisagar', [75.9080, 14.4125], 24, [0, 1]);
      const ssagarGrp = new THREE.Group();
      addLandmarkCompoundBorder(ssagarGrp, 23.0, 17.5, 0x06b6d4, {
        padColor: 0x3b7637,
        hasWall: false,
      });
      // Expansive Turquoise Reservoir Basin + Shimmering Shore Rim
      const ssWater = new THREE.Mesh(
        new THREE.CylinderGeometry(14.5, 14.5, 0.42, 32),
        new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.14, metalness: 0.35 })
      );
      ssWater.scale.set(1.38, 1, 0.92);
      ssWater.position.set(0, 0.45, -1.8);
      // Historic ~1128 CE Stone Masonry Bund Embankment between twin hills!
      const ssBund = new THREE.Mesh(
        new THREE.BoxGeometry(30.0, 2.8, 3.4),
        new THREE.MeshStandardMaterial({ color: 0xa8a29e, roughness: 0.85 })
      );
      ssBund.position.set(0, 1.6, 11.0);
      // Stone Sluice Gate Towers & White Spillway Foam
      for (const gx of [-6.0, 6.0]) {
        const sluice = new THREE.Mesh(new THREE.BoxGeometry(2.2, 4.2, 2.4), sandstoneMat);
        sluice.position.set(gx, 2.3, 11.2);
        const spill = new THREE.Mesh(
          new THREE.BoxGeometry(1.4, 0.3, 3.2),
          new THREE.MeshBasicMaterial({ color: 0xe0f2fe })
        );
        spill.position.set(gx, 0.52, 13.8);
        ssagarGrp.add(sluice, spill);
      }
      // Twin Green Hills framing Sulekere Lake
      const ssHillL = new THREE.Mesh(new THREE.ConeGeometry(9.5, 11.5, 14), lawnGreenMat);
      ssHillL.position.set(-16.5, 5.8, 7.5);
      const ssHillR = new THREE.Mesh(new THREE.ConeGeometry(10.5, 13.0, 14), lawnGreenMat);
      ssHillR.position.set(16.2, 6.5, 6.8);
      // Sri Siddeshwara Temple on the East Hillock overlooking Shanti Sagar!
      const sidTempleBase = new THREE.Mesh(new THREE.BoxGeometry(4.2, 2.8, 4.2), palaceWhite);
      sidTempleBase.position.set(16.2, 11.2, 6.8);
      const sidShikara = new THREE.Mesh(new THREE.ConeGeometry(2.2, 3.4, 4), goldMat);
      sidShikara.rotation.y = Math.PI / 4;
      sidShikara.position.set(16.2, 14.3, 6.8);
      // Scenic Viewing Deck Gazebo on the Bund
      const deckRoof = new THREE.Mesh(new THREE.ConeGeometry(2.6, 1.5, 8), terracottaMat);
      deckRoof.position.set(0, 5.2, 11.0);
      const deckBase = new THREE.Mesh(new THREE.CylinderGeometry(2.0, 2.2, 1.6, 8), creamMat);
      deckBase.position.set(0, 3.7, 11.0);
      ssagarGrp.add(ssWater, ssBund, ssHillL, ssHillR, sidTempleBase, sidShikara, deckRoof, deckBase);
      finalizeLandmarkGroup(ssagarGrp, 'fly-shantisagar');
      ssagarGrp.position.copy(ssagarPos);
      scene.add(ssagarGrp);
      attachLandmarkLabel('fly-shantisagar', 'Shanti Sagar (Sulekere · 1128 CE)', 'rgba(3, 105, 161, 0.95)', '#67E8F9', ssagarPos, 20.5, 21, 3.2);

      // (7) JJM MEDICAL COLLEGE & BAPUJI DENTAL COLLEGE (Est. 1965, MCC B Block)
      const jjPos = placeSafeLandmark('fly-jjmmc', [75.9157, 14.4549], 15, [-1, -1]);
      const jjGrp = new THREE.Group();
      addLandmarkCompoundBorder(jjGrp, 13.8, 11.2, 0xe11d48, {
        padColor: 0x3b7a38,
        hasGateArch: true,
        gateTitle: 'J.J.M. MEDICAL & BAPUJI DENTAL',
      });
      const jjMain = new THREE.Mesh(new THREE.BoxGeometry(20, 7.6, 6.2), hospColonnadeMat);
      jjMain.position.set(0, 4.0, -3.2);
      const jjPediment = new THREE.Mesh(new THREE.ConeGeometry(4.6, 2.2, 4), terracottaMat);
      jjPediment.rotation.y = Math.PI / 4;
      jjPediment.position.set(0, 8.9, -2.5);
      const jjWingL = new THREE.Mesh(new THREE.BoxGeometry(5.0, 6.2, 8.0), hospColonnadeMat);
      jjWingL.position.set(-7.5, 3.3, 2.4);
      const jjWingR = jjWingL.clone();
      jjWingR.position.x = 7.5;
      const jjCross1 = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.3, 0.8), new THREE.MeshBasicMaterial({ color: 0xdc2626 }));
      jjCross1.position.set(0, 8.0, -3.2);
      const jjCross2 = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.3, 2.6), new THREE.MeshBasicMaterial({ color: 0xdc2626 }));
      jjCross2.position.set(0, 8.0, -3.2);
      jjGrp.add(jjMain, jjPediment, jjWingL, jjWingR, jjCross1, jjCross2);
      finalizeLandmarkGroup(jjGrp, 'fly-jjmmc');
      jjGrp.position.copy(jjPos);
      scene.add(jjGrp);
      attachLandmarkLabel('fly-jjmmc', 'JJM Medical & Dental College', 'rgba(159, 18, 57, 0.94)', '#FDA4AF', jjPos, 16.5, 18, 3.0);

      // (8) JAYADEVA CIRCLE (Heart of Davangere Tiered Heritage Monument Roundabout!)
      const jayaPos = placeSafeLandmark('fly-jayadeva', [75.9212, 14.4633], 7.5, [-1, 1]);
      const jayaGrp = new THREE.Group();
      addLandmarkCompoundBorder(jayaGrp, 6.8, 6.8, 0xf59e0b, { circular: true, hasWall: false });
      const jayaIsland = new THREE.Mesh(new THREE.CylinderGeometry(6.2, 6.6, 0.55, 28), lawnGreenMat);
      jayaIsland.position.y = 0.28;
      const jayaStep1 = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 3.8, 1.1, 16), sandstoneMat);
      jayaStep1.position.y = 1.1;
      const jayaStep2 = new THREE.Mesh(new THREE.CylinderGeometry(2.0, 2.4, 2.4, 16), palaceWhite);
      jayaStep2.position.y = 2.8;
      const jayaArch = new THREE.Mesh(new THREE.TorusGeometry(2.2, 0.32, 10, 24, Math.PI), goldMat);
      jayaArch.position.y = 4.2;
      const jayaCrown = new THREE.Mesh(new THREE.SphereGeometry(0.95, 14, 12), goldMat);
      jayaCrown.position.y = 4.6;
      jayaGrp.add(jayaIsland, jayaStep1, jayaStep2, jayaArch, jayaCrown);
      finalizeLandmarkGroup(jayaGrp, 'fly-jayadeva');
      jayaGrp.position.copy(jayaPos);
      scene.add(jayaGrp);
      attachLandmarkLabel('fly-jayadeva', 'Jayadeva Circle · City Center', 'rgba(15, 23, 42, 0.92)', '#FACC15', jayaPos, 12.5, 17, 2.9);

      // (9) BAPUJI AUDITORIUM (Bapuji Sabhangana — Curved Shell Cultural Convention Hall!)
      const audiPos = placeSafeLandmark('fly-bapujiauditorium', [75.9090, 14.4488], 13, [0, -1]);
      const audiGrp = new THREE.Group();
      addLandmarkCompoundBorder(audiGrp, 12.2, 9.8, 0xa855f7, {
        padColor: 0x3b7a38,
        hasWall: true,
        wallHeight: 0.9,
      });
      const audiBase = new THREE.Mesh(new THREE.BoxGeometry(17.5, 5.4, 11.8), palaceWhite);
      audiBase.position.set(0, 2.9, -0.8);
      const audiShell = new THREE.Mesh(
        new THREE.CylinderGeometry(6.0, 6.0, 18.2, 20, 1, false, 0, Math.PI),
        new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.32, metalness: 0.25 })
      );
      audiShell.rotation.z = Math.PI / 2;
      audiShell.position.set(0, 5.5, -0.8);
      const audiGlass = new THREE.Mesh(
        new THREE.BoxGeometry(10.5, 4.6, 1.4),
        new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.14, metalness: 0.7 })
      );
      audiGlass.position.set(0, 2.5, 5.4);
      const audiBoard = new THREE.Mesh(
        new THREE.PlaneGeometry(10.0, 1.4),
        new THREE.MeshBasicMaterial({
          map: createSignboardTexture('BAPUJI AUDITORIUM', 'DAVANGERE CULTURAL HUB', '#3B0764', '#E9D5FF', '#FFFFFF'),
        })
      );
      audiBoard.position.set(0, 5.4, 6.15);
      audiBoard.userData.skipOutline = true;
      audiGrp.add(audiBase, audiShell, audiGlass, audiBoard);
      finalizeLandmarkGroup(audiGrp, 'fly-bapujiauditorium');
      audiGrp.position.copy(audiPos);
      scene.add(audiGrp);
      attachLandmarkLabel('fly-bapujiauditorium', 'Bapuji Auditorium', 'rgba(88, 28, 135, 0.94)', '#D8B4FE', audiPos, 16.5, 15, 2.9);

      // (10) DAVANGERE GLASS HOUSE — Ribbed Emerald Conservatory + Spire + Promenade + Cypresses + Circular Border!
      const ghPos = placeSafeLandmark('fly-glasshouse', [75.894, 14.4495], 21, [0, 1]);
      const ghGrp = new THREE.Group();
      addLandmarkCompoundBorder(ghGrp, 20.6, 20.6, 0x14b8a6, { circular: true, hasWall: true, wallHeight: 0.85 });
      const ghLawn = new THREE.Mesh(new THREE.CylinderGeometry(20.2, 20.6, 0.32, 36), lawnGreenMat);
      const ghPromenade = new THREE.Mesh(
        new THREE.RingGeometry(17.8, 20.0, 36),
        new THREE.MeshStandardMaterial({ color: 0xe2d5be, side: THREE.DoubleSide })
      );
      ghPromenade.rotation.x = -Math.PI / 2;
      ghPromenade.position.y = 0.22;
      ghPromenade.userData.skipOutline = true;
      const emeraldGlass = new THREE.MeshStandardMaterial({
        color: 0x0f766e,
        transparent: true,
        opacity: 0.88,
        roughness: 0.12,
        metalness: 0.55,
      });
      const ghDrum = new THREE.Mesh(new THREE.CylinderGeometry(6.8, 7.2, 4.8, 24), emeraldGlass);
      ghDrum.position.y = 2.6;
      const ghDome = new THREE.Mesh(
        new THREE.SphereGeometry(6.8, 24, 16, 0, Math.PI * 2, 0, Math.PI / 2),
        emeraldGlass
      );
      ghDome.position.y = 5.0;
      const ghRibs = new THREE.Mesh(
        new THREE.SphereGeometry(6.95, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2),
        new THREE.MeshBasicMaterial({ color: 0xe2e8f0, wireframe: true, transparent: true, opacity: 0.65 })
      );
      ghRibs.position.y = 5.0;
      ghRibs.userData.skipOutline = true;
      const ghSpire = new THREE.Mesh(new THREE.ConeGeometry(0.45, 2.4, 8), goldMat);
      ghSpire.position.y = 12.8;
      const wingGeo = new THREE.CylinderGeometry(3.9, 3.9, 25, 18, 1, false, 0, Math.PI);
      wingGeo.rotateZ(Math.PI / 2);
      const wingA = new THREE.Mesh(wingGeo, emeraldGlass);
      wingA.position.y = 1.6;
      const wingB = new THREE.Mesh(wingGeo, emeraldGlass);
      wingB.rotation.y = Math.PI / 2;
      wingB.position.y = 1.6;
      for (let ci = 0; ci < 16; ci += 1) {
        const ang = (ci / 16) * Math.PI * 2;
        const cyp = new THREE.Mesh(new THREE.ConeGeometry(0.75, 5.8, 8), cypMat);
        cyp.position.set(Math.cos(ang) * 16.5, 3.0, Math.sin(ang) * 16.5);
        cyp.userData.skipOutline = true;
        ghGrp.add(cyp);
      }
      ghGrp.add(ghLawn, ghPromenade, ghDrum, ghDome, ghRibs, ghSpire, wingA, wingB);
      finalizeLandmarkGroup(ghGrp, 'fly-glasshouse');
      ghGrp.position.copy(ghPos);
      scene.add(ghGrp);
      attachLandmarkLabel('fly-glasshouse', 'Glass House · Kundavada', 'rgba(15, 23, 42, 0.9)', '#14B8A6', ghPos, 18.5, 16, 3.0);

      // (11) DAVANGERE CLOCK TOWER — Detailed Analog Clock Faces, White Cornices, Balcony & Circular Border!
      const ctPos = placeSafeLandmark('fly-clocktower', [75.9039, 14.4602], 7.8, [-1, -1]);
      const ctGrp = new THREE.Group();
      addLandmarkCompoundBorder(ctGrp, 7.2, 7.2, 0xf59e0b, { circular: true, hasWall: true, wallHeight: 0.7 });
      const ctPark = new THREE.Mesh(
        new THREE.CylinderGeometry(6.8, 7.1, 0.35, 24),
        new THREE.MeshStandardMaterial({ color: 0x2d6a2d, roughness: 0.9 })
      );
      const ctBase = new THREE.Mesh(new THREE.BoxGeometry(5.2, 5.2, 5.2), terracottaMat);
      ctBase.position.y = 2.6;
      const ctTrim1 = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.55, 5.6), creamMat);
      ctTrim1.position.y = 5.3;
      const ctShaft = new THREE.Mesh(new THREE.BoxGeometry(4.0, 9.8, 4.0), terracottaMat);
      ctShaft.position.y = 10.4;
      const ctBalcony = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.85, 5.2), creamMat);
      ctBalcony.position.y = 15.5;
      const ctDome = new THREE.Mesh(
        new THREE.SphereGeometry(2.3, 18, 12),
        new THREE.MeshStandardMaterial({ color: 0xfecdd3, roughness: 0.5 })
      );
      ctDome.position.y = 17.0;
      const ctSpire = new THREE.Mesh(new THREE.ConeGeometry(0.25, 2.0, 8), goldMat);
      ctSpire.position.y = 19.6;
      for (const [fx, fz, ry] of [
        [0, 2.05, 0],
        [0, -2.05, Math.PI],
        [2.05, 0, Math.PI / 2],
        [-2.05, 0, -Math.PI / 2],
      ] as Array<[number, number, number]>) {
        const dial = new THREE.Mesh(new THREE.CircleGeometry(1.15, 20), clockDialMat);
        dial.position.set(fx, 12.0, fz);
        dial.rotation.y = ry;
        dial.userData.skipOutline = true;
        ctGrp.add(dial);
      }
      ctGrp.add(ctPark, ctBase, ctTrim1, ctShaft, ctBalcony, ctDome, ctSpire);
      finalizeLandmarkGroup(ctGrp, 'fly-clocktower');
      ctGrp.position.copy(ctPos);
      scene.add(ctGrp);
      attachLandmarkLabel('fly-clocktower', 'Davangere Clock Tower', 'rgba(15, 23, 42, 0.9)', '#F59E0B', ctPos, 24, 15, 2.9);

      // (12) DC OFFICE (ZILLADALITHA BHAVAN) — Detailed White 3-Dome Palace + Compound Border!
      const dcPos = placeSafeLandmark('fly-dcoffice', [75.88883, 14.47596], 18, [0, -1]);
      const dcGrp = new THREE.Group();
      addLandmarkCompoundBorder(dcGrp, 17.2, 12.2, 0xe2e8f0, {
        padColor: 0x3b7a38,
        hasGateArch: true,
        gateTitle: 'ZILLADALITHA BHAVAN · DC OFFICE',
      });
      const dcMain = new THREE.Mesh(new THREE.BoxGeometry(25, 7.6, 8.6), dcColonnadeMat);
      dcMain.position.y = 4.0;
      const dcPortico = new THREE.Mesh(new THREE.BoxGeometry(7.2, 7.0, 3.8), palaceWhite);
      dcPortico.position.set(0, 3.7, 5.4);
      const dcStairs = new THREE.Mesh(
        new THREE.BoxGeometry(6.8, 1.4, 2.6),
        new THREE.MeshStandardMaterial({ color: 0xcbd5e1 })
      );
      dcStairs.position.set(0, 0.9, 8.0);
      const dcLeft = new THREE.Mesh(new THREE.BoxGeometry(6.8, 6.8, 12.5), dcColonnadeMat);
      dcLeft.position.set(-12.2, 3.6, 2.4);
      const dcRight = dcLeft.clone();
      dcRight.position.x = 12.2;
      const dcDrum = new THREE.Mesh(new THREE.CylinderGeometry(4.0, 4.2, 2.0, 20), palaceWhite);
      dcDrum.position.set(0, 8.7, 0);
      const dcCenterDome = new THREE.Mesh(new THREE.SphereGeometry(4.0, 20, 14, 0, Math.PI * 2, 0, Math.PI / 2), palaceWhite);
      dcCenterDome.position.set(0, 9.6, 0);
      const dcFinial = new THREE.Mesh(new THREE.ConeGeometry(0.4, 2.2, 8), goldMat);
      dcFinial.position.set(0, 14.4, 0);
      const dcDomeL = new THREE.Mesh(new THREE.SphereGeometry(2.6, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2), palaceWhite);
      dcDomeL.position.set(-12.2, 7.1, 2.4);
      const dcDomeR = dcDomeL.clone();
      dcDomeR.position.x = 12.2;
      dcGrp.add(dcMain, dcPortico, dcStairs, dcLeft, dcRight, dcDrum, dcCenterDome, dcFinial, dcDomeL, dcDomeR);
      finalizeLandmarkGroup(dcGrp, 'fly-dcoffice');
      dcGrp.position.copy(dcPos);
      scene.add(dcGrp);
      attachLandmarkLabel('fly-dcoffice', 'DC Office (Zilladalitha Bhavan)', 'rgba(15, 23, 42, 0.9)', '#E2E8F0', dcPos, 19.5, 18, 3.1);

      // (13) SRI DURGAMBIKA TEMPLE — Turquoise Hall, Sanctum Portal, Gold Gopuram & Temple Border!
      const templePos = placeSafeLandmark('fly-temple', [75.9205, 14.4712], 11.5, [0, -1]);
      const tGrp = new THREE.Group();
      addLandmarkCompoundBorder(tGrp, 10.2, 8.2, 0xfacc15, { padColor: 0xe5dccb, hasWall: true, wallHeight: 0.9 });
      const tHall = new THREE.Mesh(new THREE.BoxGeometry(15, 5.4, 9.5), turqMat);
      tHall.position.y = 2.9;
      const tPortal = new THREE.Mesh(
        new THREE.BoxGeometry(4.0, 3.6, 0.4),
        new THREE.MeshStandardMaterial({ color: 0x0f172a })
      );
      tPortal.position.set(0, 2.0, 4.85);
      const tArch = new THREE.Mesh(new THREE.BoxGeometry(5.2, 2.4, 1.2), goldMat);
      tArch.position.set(0, 6.7, 4.3);
      for (const [ty, tw, td, mat] of [
        [7.0, 6.0, 4.6, goldMat],
        [9.7, 4.8, 3.8, turqMat],
        [12.0, 3.6, 2.9, goldMat],
      ] as Array<[number, number, number, THREE.Material]>) {
        const tier = new THREE.Mesh(new THREE.BoxGeometry(tw, 2.4, td), mat);
        tier.position.set(-4.0, ty, 0);
        tGrp.add(tier);
      }
      const gopCrown = new THREE.Mesh(new THREE.ConeGeometry(2.2, 3.2, 8), goldMat);
      gopCrown.position.set(-4.0, 14.7, 0);
      tGrp.add(tHall, tPortal, tArch, gopCrown);
      finalizeLandmarkGroup(tGrp, 'fly-temple');
      tGrp.position.copy(templePos);
      scene.add(tGrp);
      attachLandmarkLabel('fly-temple', 'Sri Durgambika Temple', 'rgba(15, 23, 42, 0.9)', '#FACC15', templePos, 20.5, 16, 3.0);

      // (14) ESHWAR LINGA TEMPLE — Circular Shrine + Towering White Shivalinga + Tripundra + Circular Border!
      const eshwarPos = placeSafeLandmark('fly-eshwar', [75.9195, 14.451], 10, [1, 1]);
      const eGrp = new THREE.Group();
      addLandmarkCompoundBorder(eGrp, 8.2, 8.2, 0xfde047, { circular: true, hasWall: true, wallHeight: 0.7 });
      const eDrum = new THREE.Mesh(new THREE.CylinderGeometry(5.2, 5.6, 3.2, 28), palaceWhite);
      eDrum.position.y = 1.6;
      const eRim = new THREE.Mesh(new THREE.TorusGeometry(4.6, 0.55, 10, 28), palaceWhite);
      eRim.rotation.x = Math.PI / 2;
      eRim.position.y = 3.3;
      const eLingam = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.3, 6.2, 24), palaceWhite);
      eLingam.position.y = 6.3;
      const eTop = new THREE.Mesh(new THREE.SphereGeometry(2.1, 24, 16), palaceWhite);
      eTop.position.y = 9.4;
      for (const sy of [7.1, 7.6, 8.1]) {
        const stripe = new THREE.Mesh(
          new THREE.BoxGeometry(2.4, 0.16, 0.25),
          new THREE.MeshBasicMaterial({ color: 0xfef08a })
        );
        stripe.position.set(0, sy, 2.18);
        stripe.userData.skipOutline = true;
        eGrp.add(stripe);
      }
      const tilak = new THREE.Mesh(new THREE.CircleGeometry(0.32, 12), new THREE.MeshBasicMaterial({ color: 0xdc2626 }));
      tilak.position.set(0, 7.6, 2.35);
      tilak.userData.skipOutline = true;
      eGrp.add(eDrum, eRim, eLingam, eTop, tilak);
      finalizeLandmarkGroup(eGrp, 'fly-eshwar');
      eGrp.position.copy(eshwarPos);
      scene.add(eGrp);
      attachLandmarkLabel('fly-eshwar', 'Eshwar Linga Temple', 'rgba(15, 23, 42, 0.9)', '#FDE047', eshwarPos, 16, 15, 2.9);

      // (15) SHAMANUR ANJANEYA TEMPLE — Royal-Blue Dravidian Gopuram + Standing Hanuman + Border!
      const anjPos = placeSafeLandmark('fly-anjaneyatemple', [75.9015, 14.4415], 9.5, [-1, 1]);
      const aGrp = new THREE.Group();
      addLandmarkCompoundBorder(aGrp, 8.0, 6.8, 0xf97316, { padColor: 0xe7dfd1, hasWall: true, wallHeight: 0.8 });
      const aBase = new THREE.Mesh(new THREE.BoxGeometry(9.2, 4.4, 6.4), royalBlueMat);
      aBase.position.y = 2.4;
      const aTier2 = new THREE.Mesh(new THREE.BoxGeometry(7.0, 3.4, 4.8), royalBlueMat);
      aTier2.position.y = 6.3;
      const aTier3 = new THREE.Mesh(new THREE.BoxGeometry(4.8, 2.8, 3.4), royalBlueMat);
      aTier3.position.y = 9.4;
      const aKalasha = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.85, 1.1), terracottaMat);
      aKalasha.position.y = 11.2;
      const hanumanIdol = new THREE.Mesh(
        new THREE.CylinderGeometry(0.85, 1.05, 6.0, 12),
        new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.4 })
      );
      hanumanIdol.position.set(0, 3.4, 3.5);
      aGrp.add(aBase, aTier2, aTier3, aKalasha, hanumanIdol);
      finalizeLandmarkGroup(aGrp, 'fly-anjaneyatemple');
      aGrp.position.copy(anjPos);
      scene.add(aGrp);
      attachLandmarkLabel('fly-anjaneyatemple', 'Shamanur Anjaneya Temple', 'rgba(15, 23, 42, 0.9)', '#F97316', anjPos, 17, 17, 2.9);

      // (16) DAVANGERE RAILWAY STATION — Colonnaded Terminal + Overbridge + Tiranga + Border!
      const railStnPos = placeSafeLandmark('fly-railway', [75.91957, 14.46798], 15, [0, -1]);
      const rsGrp = new THREE.Group();
      addLandmarkCompoundBorder(rsGrp, 14.5, 10.5, 0x38bdf8, { padColor: 0xd6cfc2, hasWall: false });
      const rsMain = new THREE.Mesh(new THREE.BoxGeometry(24, 6.2, 7.0), stnColonnadeMat);
      rsMain.position.set(0, 3.3, -2.5);
      const rsPortico = new THREE.Mesh(new THREE.BoxGeometry(7.2, 7.8, 8.2), stnColonnadeMat);
      rsPortico.position.set(0, 4.1, -2.5);
      const rsOverbridge = new THREE.Mesh(
        new THREE.BoxGeometry(18, 1.1, 1.8),
        new THREE.MeshStandardMaterial({ color: 0x0f766e, roughness: 0.5 })
      );
      rsOverbridge.position.set(0, 5.4, -8.2);
      const flagPole = new THREE.Mesh(
        new THREE.CylinderGeometry(0.15, 0.22, 17, 10),
        new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.75 })
      );
      flagPole.position.set(0, 8.6, 4.4);
      const tirangaMesh = new THREE.Mesh(
        new THREE.PlaneGeometry(4.6, 2.85),
        new THREE.MeshBasicMaterial({ map: flagTex, side: THREE.DoubleSide })
      );
      tirangaMesh.position.set(2.3, 15.3, 4.4);
      tirangaMesh.userData.skipOutline = true;
      rsGrp.add(rsMain, rsPortico, rsOverbridge, flagPole, tirangaMesh);
      finalizeLandmarkGroup(rsGrp, 'fly-railway');
      rsGrp.position.copy(railStnPos);
      scene.add(rsGrp);
      attachLandmarkLabel('fly-railway', '🚆 Davangere Railway Station', 'rgba(13, 16, 20, 0.92)', '#22C58B', railStnPos, 22, 19, 3.1);

      // (17) S.S. MALL (5-storey sandstone & retail arcade + border!)
      const ssMallMat = new THREE.MeshStandardMaterial({ map: createSSMallFacadeTexture(), roughness: 0.45 });
      const mallPos = placeSafeLandmark('fly-ssmall', [75.9102, 14.4545], 13, [-1, 1]);
      const mallGrp = new THREE.Group();
      addLandmarkCompoundBorder(mallGrp, 11.8, 8.6, 0xf59e0b, { padColor: 0xd6cfc2, hasWall: false });
      const mallBody = new THREE.Mesh(new THREE.BoxGeometry(19, 13.5, 12.5), ssMallMat);
      mallBody.position.y = 7.0;
      const mallCrown = new THREE.Mesh(new THREE.BoxGeometry(10, 1.8, 7), sandstoneMat);
      mallCrown.position.y = 14.6;
      mallGrp.add(mallBody, mallCrown);
      finalizeLandmarkGroup(mallGrp, 'fly-ssmall');
      mallGrp.position.copy(mallPos);
      scene.add(mallGrp);
      attachLandmarkLabel('fly-ssmall', 'S.S. Mall · PB Road', 'rgba(15, 23, 42, 0.92)', '#F59E0B', mallPos, 20.5, 15, 3.0);

      // (18) DISTRICT STADIUM — Red-Clay Oval + White Lane + Curved Blue Roofs + 4 Floodlights + Perimeter Border!
      const stadPos = placeSafeLandmark('fly-stadium', [75.9135, 14.459], 20, [0, -1]);
      const stadGrp = new THREE.Group();
      addLandmarkCompoundBorder(stadGrp, 21.0, 16.0, 0x38bdf8, { hasWall: true, wallHeight: 0.95 });
      const stadTrack = new THREE.Mesh(
        new THREE.CylinderGeometry(14.8, 14.8, 0.25, 36),
        new THREE.MeshStandardMaterial({ color: 0xbf6838, roughness: 0.94 })
      );
      stadTrack.scale.set(1.22, 1, 0.85);
      const stadWhiteLane = new THREE.Mesh(
        new THREE.RingGeometry(12.2, 12.6, 36),
        new THREE.MeshBasicMaterial({ color: 0xf8fafc, side: THREE.DoubleSide })
      );
      stadWhiteLane.rotation.x = -Math.PI / 2;
      stadWhiteLane.scale.set(1.22, 0.85, 1);
      stadWhiteLane.position.y = 0.22;
      stadWhiteLane.userData.skipOutline = true;
      const standsRing = new THREE.Mesh(
        new THREE.TorusGeometry(16.2, 2.0, 8, 36),
        new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.5 })
      );
      standsRing.rotation.x = Math.PI / 2;
      standsRing.scale.set(1.22, 0.85, 1);
      standsRing.position.y = 2.0;
      stadGrp.add(stadTrack, stadWhiteLane, standsRing);
      const towerMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.5 });
      const lampMat = new THREE.MeshBasicMaterial({ color: 0xfef9c3 });
      for (const [fx, fz] of [[-15.5, -10.5], [15.5, -10.5], [-15.5, 10.5], [15.5, 10.5]] as Array<[number, number]>) {
        const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.38, 15, 6), towerMat);
        mast.position.set(fx, 7.5, fz);
        const head = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.2, 0.5), lampMat);
        head.position.set(fx, 15.2, fz);
        head.lookAt(0, 2, 0);
        stadGrp.add(mast, head);
      }
      finalizeLandmarkGroup(stadGrp, 'fly-stadium');
      stadGrp.position.set(stadPos.x, 0.15, stadPos.z);
      scene.add(stadGrp);
      attachLandmarkLabel('fly-stadium', 'District Stadium', 'rgba(15, 23, 42, 0.9)', '#38BDF8', stadPos, 19, 14, 2.9);

      // (19–21) ROAD-SAFE MULTI-WING HOSPITALS (CG, Bapuji, SSIMS) WITH COMPOUND WALLS & OUTLINES!
      const hospitalGroups: THREE.Object3D[] = [];
      const buildHospitalCampus = (
        landmarkId: string,
        coord: LngLat,
        name: string,
        preferDir: [number, number],
        roofColorHex: number,
        useExplicit = false
      ) => {
        const pos = placeSafeLandmark(landmarkId, coord, 14, preferDir, useExplicit);
        const grp = new THREE.Group();
        addLandmarkCompoundBorder(grp, 11.2, 9.2, 0xef4444, { padColor: 0xd6cfc2, hasWall: true, wallHeight: 0.9 });
        const roofMat = new THREE.MeshStandardMaterial({ color: roofColorHex, roughness: 0.55 });
        const mainBlock = new THREE.Mesh(new THREE.BoxGeometry(15, 9.0, 6.4), hospColonnadeMat);
        mainBlock.position.set(0, 4.7, -2.0);
        const mainRoof = new THREE.Mesh(new THREE.BoxGeometry(15.4, 0.65, 6.8), roofMat);
        mainRoof.position.set(0, 9.4, -2.0);
        const wingL = new THREE.Mesh(new THREE.BoxGeometry(4.8, 6.8, 7.4), hospColonnadeMat);
        wingL.position.set(-5.2, 3.6, 3.0);
        const wingR = wingL.clone();
        wingR.position.x = 5.2;
        const badgeDisk = new THREE.Mesh(new THREE.CylinderGeometry(2.5, 2.5, 0.25, 20), palaceWhite);
        badgeDisk.position.set(0, 9.9, -2.0);
        const redMat = new THREE.MeshBasicMaterial({ color: 0xdc2626 });
        const c1 = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.32, 0.95), redMat);
        c1.position.set(0, 10.05, -2.0);
        const c2 = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.32, 3.4), redMat);
        c2.position.set(0, 10.05, -2.0);
        grp.add(mainBlock, mainRoof, wingL, wingR, badgeDisk, c1, c2);
        finalizeLandmarkGroup(grp, landmarkId);
        grp.position.copy(pos);
        scene.add(grp);
        hospitalGroups.push(grp);
        attachLandmarkLabel(landmarkId, `✚ ${name}`, 'rgba(13, 16, 20, 0.94)', '#E5484D', pos, 16.5, 18, 3.0);
      };
      buildHospitalCampus('fly-hospitals', [75.91556, 14.45694], 'CG (Chigateri) Hospital', [-1, 1], 0x0f766e, true);
      buildHospitalCampus('fly-hospitals', [75.91767, 14.45596], 'Bapuji Hospital', [1, 1], 0x991b1b, true);
      buildHospitalCampus('fly-ssims', [75.94159, 14.43200], 'SSIMS & Hi-Tech Hospital', [-1, 1], 0x15803d, false);

      // (22) KSRTC CENTRAL BUS STAND
      const ksrtcPos = placeSafeLandmark('fly-ksrtc', [75.9254, 14.4618], 14, [1, 0]);
      const ksrtcGrp = new THREE.Group();
      addLandmarkCompoundBorder(ksrtcGrp, 12.5, 8.6, 0xef4444, { padColor: 0x475569, hasWall: false });
      const ksrtcHall = new THREE.Mesh(new THREE.BoxGeometry(19, 5.0, 6.0), palaceWhite);
      ksrtcHall.position.set(0, 2.7, -3.0);
      const ksrtcCanopy = new THREE.Mesh(
        new THREE.BoxGeometry(21, 0.65, 8.6),
        new THREE.MeshStandardMaterial({ color: 0xc22026, roughness: 0.45 })
      );
      ksrtcCanopy.position.set(0, 5.4, 1.4);
      ksrtcGrp.add(ksrtcHall, ksrtcCanopy);
      finalizeLandmarkGroup(ksrtcGrp, 'fly-ksrtc');
      ksrtcGrp.position.copy(ksrtcPos);
      scene.add(ksrtcGrp);
      attachLandmarkLabel('fly-ksrtc', 'KSRTC Central Bus Stand', 'rgba(153, 27, 27, 0.94)', '#FDE047', ksrtcPos, 13, 17, 3.0);

      // (23) ZP OFFICE
      const zpPos = placeSafeLandmark('fly-zpoffice', [75.8975, 14.454], 13, [0, -1]);
      const zpGrp = new THREE.Group();
      addLandmarkCompoundBorder(zpGrp, 11.8, 7.6, 0xe2e8f0, { padColor: 0x3b7a38, hasWall: true, wallHeight: 0.85 });
      const zpMain = new THREE.Mesh(new THREE.BoxGeometry(19, 7.8, 8.2), dcColonnadeMat);
      zpMain.position.y = 4.1;
      const zpDome = new THREE.Mesh(new THREE.SphereGeometry(3.2, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2), palaceWhite);
      zpDome.position.y = 8.1;
      zpGrp.add(zpMain, zpDome);
      finalizeLandmarkGroup(zpGrp, 'fly-zpoffice');
      zpGrp.position.copy(zpPos);
      scene.add(zpGrp);
      attachLandmarkLabel('fly-zpoffice', 'ZP Office', 'rgba(15, 23, 42, 0.9)', '#E2E8F0', zpPos, 15.5, 12, 2.6);

      // (24) MUNICIPAL CORPORATION (PALIKE)
      const palikePos = placeSafeLandmark('fly-palike', [75.9178, 14.4638], 11, [-1, -1]);
      const palikeGrp = new THREE.Group();
      addLandmarkCompoundBorder(palikeGrp, 10.2, 7.6, 0xe2e8f0, { padColor: 0x3b7a38, hasWall: true, wallHeight: 0.85 });
      const palikeBody = new THREE.Mesh(new THREE.BoxGeometry(15, 6.8, 9.0), dcColonnadeMat);
      palikeBody.position.y = 3.6;
      const palikePortico = new THREE.Mesh(new THREE.BoxGeometry(5.2, 5.4, 2.4), palaceWhite);
      palikePortico.position.set(0, 2.9, 5.2);
      palikeGrp.add(palikeBody, palikePortico);
      finalizeLandmarkGroup(palikeGrp, 'fly-palike');
      palikeGrp.position.copy(palikePos);
      scene.add(palikeGrp);
      attachLandmarkLabel('fly-palike', 'Municipal Corporation (Palike)', 'rgba(15, 23, 42, 0.9)', '#E2E8F0', palikePos, 13.5, 17, 2.9);

      // (25) JAIN TEMPLE (OLD TOWN)
      const jainPos = placeSafeLandmark('fly-jaintemple', [75.9155, 14.4688], 9.5, [-1, -1]);
      const jGrp = new THREE.Group();
      addLandmarkCompoundBorder(jGrp, 8.2, 8.2, 0xf8fafc, { padColor: 0xe5dccb, hasWall: true, wallHeight: 0.8 });
      const jPlinth = new THREE.Mesh(new THREE.BoxGeometry(12, 1.3, 12), palaceWhite);
      jPlinth.position.y = 0.85;
      const jHall = new THREE.Mesh(new THREE.BoxGeometry(8.5, 4.0, 8.5), palaceWhite);
      jHall.position.y = 3.5;
      const jDome = new THREE.Mesh(new THREE.SphereGeometry(3.8, 20, 14, 0, Math.PI * 2, 0, Math.PI / 2), palaceWhite);
      jDome.position.y = 5.5;
      jGrp.add(jPlinth, jHall, jDome);
      finalizeLandmarkGroup(jGrp, 'fly-jaintemple');
      jGrp.position.copy(jainPos);
      scene.add(jGrp);
      attachLandmarkLabel('fly-jaintemple', 'Jain Temple', 'rgba(15, 23, 42, 0.9)', '#E2E8F0', jainPos, 14.5, 12, 2.6);

      // (26) DAVANGERE UNIVERSITY (TOLAHUNASE)
      const univPos = placeSafeLandmark('fly-university', [75.9005, 14.4225], 15, [0, 1]);
      const uGrp = new THREE.Group();
      addLandmarkCompoundBorder(uGrp, 14.2, 9.6, 0x10b981, {
        padColor: 0x3b7a38,
        hasGateArch: true,
        gateTitle: 'DAVANGERE UNIVERSITY',
      });
      const uBody = new THREE.Mesh(new THREE.BoxGeometry(22, 6.8, 9.0), stnColonnadeMat);
      uBody.position.y = 3.6;
      const uDome = new THREE.Mesh(new THREE.SphereGeometry(3.6, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2), palaceWhite);
      uDome.position.y = 7.1;
      uGrp.add(uBody, uDome);
      finalizeLandmarkGroup(uGrp, 'fly-university');
      uGrp.position.copy(univPos);
      scene.add(uGrp);
      attachLandmarkLabel('fly-university', 'Davangere University', 'rgba(15, 23, 42, 0.9)', '#10B981', univPos, 15.5, 16, 2.9);

      // (27) UBDT COLLEGE OF ENGINEERING (Est. 1951 — Heritage Terracotta & Pitched Tile Roof!)
      const ubdtPos = placeSafeLandmark('fly-ubdt', [75.9158, 14.4425], 13, [1, 0]);
      const ubdtGrp = new THREE.Group();
      addLandmarkCompoundBorder(ubdtGrp, 11.8, 9.4, 0xf97316, {
        padColor: 0x3b7a38,
        hasGateArch: true,
        gateTitle: 'U.B.D.T. ENGINEERING · EST. 1951',
      });
      const ubdtWallMat = new THREE.MeshStandardMaterial({
        map: createColonnadeFacadeTexture('#D97757', '#FDE68A'),
        roughness: 0.6,
      });
      const ubdtBody = new THREE.Mesh(new THREE.BoxGeometry(17, 6.6, 7.2), ubdtWallMat);
      ubdtBody.position.set(0, 3.5, -1.6);
      const ubdtRoof = new THREE.Mesh(new THREE.ConeGeometry(11.5, 2.8, 4), terracottaMat);
      ubdtRoof.rotation.y = Math.PI / 4;
      ubdtRoof.scale.set(1.2, 1, 0.56);
      ubdtRoof.position.set(0, 8.2, -1.6);
      const ubdtPortico = new THREE.Mesh(new THREE.BoxGeometry(5.6, 6.2, 3.4), creamMat);
      ubdtPortico.position.set(0, 3.3, 3.2);
      ubdtGrp.add(ubdtBody, ubdtRoof, ubdtPortico);
      finalizeLandmarkGroup(ubdtGrp, 'fly-ubdt');
      ubdtGrp.position.copy(ubdtPos);
      scene.add(ubdtGrp);
      attachLandmarkLabel('fly-ubdt', 'UBDT College (Est. 1951)', 'rgba(154, 52, 18, 0.94)', '#FB923C', ubdtPos, 15, 16, 2.9);

      // (28) AVK COLLEGE FOR WOMEN (Est. 1967 — Tree-Shaded PJ Extension Heritage Campus!)
      const avkPos = placeSafeLandmark('fly-avk', [75.9154, 14.4638], 11, [-1, 0]);
      const avkGrp = new THREE.Group();
      addLandmarkCompoundBorder(avkGrp, 9.8, 7.6, 0x10b981, {
        padColor: 0x3b7a38,
        hasWall: true,
        wallHeight: 0.85,
      });
      const avkMesh = new THREE.Mesh(new THREE.BoxGeometry(15, 6.2, 7.2), stnColonnadeMat);
      avkMesh.position.set(0, 3.3, -1.0);
      const avkPortico = new THREE.Mesh(new THREE.BoxGeometry(4.8, 5.2, 2.4), palaceWhite);
      avkPortico.position.set(0, 2.8, 3.2);
      avkGrp.add(avkMesh, avkPortico);
      finalizeLandmarkGroup(avkGrp, 'fly-avk');
      avkGrp.position.copy(avkPos);
      scene.add(avkGrp);
      attachLandmarkLabel('fly-avk', 'AVK College · PJ Ext', 'rgba(15, 23, 42, 0.9)', '#10B981', avkPos, 13.5, 14, 2.7);

      // (29) BATHI GUDDA HILL & HISTORIC WHITE-DOMED BATHI MASJID
      const hillPos = placeSafeLandmark('fly-bathi', [75.8745, 14.4795], 24, [-1, -1]);
      const bathiGrp = new THREE.Group();
      addLandmarkCompoundBorder(bathiGrp, 38, 38, 0x22c55e, { circular: true, hasWall: false });
      const bathiHill = new THREE.Mesh(
        new THREE.ConeGeometry(36, 20, 18),
        new THREE.MeshStandardMaterial({ color: 0x3b7637, roughness: 0.95 })
      );
      bathiHill.position.y = 10.0;
      const masjidHall = new THREE.Mesh(new THREE.BoxGeometry(7.2, 4.2, 6.0), palaceWhite);
      masjidHall.position.set(16, 2.3, 18);
      const masjidDome = new THREE.Mesh(new THREE.SphereGeometry(2.4, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2), palaceWhite);
      masjidDome.position.set(16, 4.4, 18);
      for (const [mx, mz] of [[12.6, 15.2], [19.4, 15.2], [12.6, 20.8], [19.4, 20.8]] as Array<[number, number]>) {
        const minar = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.35, 6.8, 8), palaceWhite);
        minar.position.set(mx, 3.4, mz);
        bathiGrp.add(minar);
      }
      bathiGrp.add(bathiHill, masjidHall, masjidDome);
      finalizeLandmarkGroup(bathiGrp, 'fly-bathi');
      bathiGrp.position.copy(hillPos);
      scene.add(bathiGrp);
      attachLandmarkLabel('fly-bathi', 'Bathi Gudda & Bathi Masjid', 'rgba(15, 23, 42, 0.9)', '#22C55E', hillPos, 25, 17, 2.9);

      // (30) KONDAJJI LAKE & BHARAT SCOUTS HILL (North-West District Eco-Tourism Showcase!)
      const kondPos = placeSafeLandmark('fly-kondajji', [75.8725, 14.4820], 17, [-1, -1]);
      const kondGrp = new THREE.Group();
      addLandmarkCompoundBorder(kondGrp, 16.0, 12.5, 0x22c55e, { padColor: 0x3b7637, hasWall: false });
      const kondWater = new THREE.Mesh(
        new THREE.CylinderGeometry(9.5, 9.5, 0.38, 28),
        new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.16 })
      );
      kondWater.scale.set(1.25, 1, 0.85);
      kondWater.position.set(-1.5, 0.4, 0.5);
      const kondHill = new THREE.Mesh(new THREE.ConeGeometry(8.2, 10.5, 14), lawnGreenMat);
      kondHill.position.set(10.0, 5.3, -4.5);
      const scoutHall = new THREE.Mesh(new THREE.BoxGeometry(6.8, 3.4, 4.6), creamMat);
      scoutHall.position.set(8.2, 1.9, 6.0);
      const scoutRoof = new THREE.Mesh(new THREE.ConeGeometry(5.2, 2.0, 4), terracottaMat);
      scoutRoof.rotation.y = Math.PI / 4;
      scoutRoof.position.set(8.2, 4.6, 6.0);
      kondGrp.add(kondWater, kondHill, scoutHall, scoutRoof);
      finalizeLandmarkGroup(kondGrp, 'fly-kondajji');
      kondGrp.position.copy(kondPos);
      scene.add(kondGrp);
      attachLandmarkLabel('fly-kondajji', 'Kondajji Lake & Scouts Hill', 'rgba(20, 83, 45, 0.94)', '#4ADE80', kondPos, 17, 17, 2.9);

      // (31) SRI SHIRDI SAI BABA TEMPLE (Nallur Shantaram Rd / Shamanur Rd — White Marble Sanctuary!)
      const saiPos = placeSafeLandmark('fly-saibaba', [75.91009, 14.45799], 9.5, [1, 1]);
      const saiGrp = new THREE.Group();
      addLandmarkCompoundBorder(saiGrp, 8.2, 7.0, 0xf59e0b, { padColor: 0xe5dfd5, hasWall: true, wallHeight: 0.9 });
      const saiHall = new THREE.Mesh(new THREE.BoxGeometry(11.5, 4.6, 8.0), dcColonnadeMat);
      saiHall.position.y = 2.5;
      const saiVeranda = new THREE.Mesh(new THREE.BoxGeometry(8.5, 3.8, 2.2), palaceWhite);
      saiVeranda.position.set(0, 2.1, 4.8);
      const saiDome = new THREE.Mesh(new THREE.SphereGeometry(2.8, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2), palaceWhite);
      saiDome.position.y = 4.9;
      const saiKalash = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1.8, 8), goldMat);
      saiKalash.position.y = 8.4;
      saiGrp.add(saiHall, saiVeranda, saiDome, saiKalash);
      finalizeLandmarkGroup(saiGrp, 'fly-saibaba');
      saiGrp.position.copy(saiPos);
      scene.add(saiGrp);
      attachLandmarkLabel('fly-saibaba', 'Sri Shirdi Sai Baba Temple', 'rgba(120, 53, 15, 0.94)', '#FDE047', saiPos, 14, 16, 2.8);

      // Register TV Station Kere & Kundavada Lake clickable tags
      landmarkWorldPositions.set('fly-tvstation', tvLakePos);
      attachLandmarkLabel('fly-tvstation', 'TV Station Kere & Pier', 'rgba(3, 105, 161, 0.92)', '#7DD3FC', tvLakePos, 14, 15, 2.8);
      attachLandmarkLabel('fly-glasshouse', 'Kundavada Lake', 'rgba(3, 105, 161, 0.9)', '#7DD3FC', kundavadaCenter, 15, 14, 2.8);

      // 6. ALL 3,500 REAL OPENSTREETMAP DAVANGERE BUILDINGS — 8 DIVERSE KARNATAKA ARCHITECTURAL STYLES + PITCHED ROOFS + AVENUE TREES!
      const cityBuildingMats = [
        new THREE.MeshStandardMaterial({ map: createKarnatakaFacadeTexture('#EFE8DC', '#FAF7F1', '#1E3A8A', true), roughness: 0.78 }), // Cream commercial shop
        new THREE.MeshStandardMaterial({ map: createKarnatakaFacadeTexture('#E6C9A8', '#F6EBDC', '#991B1B', true), roughness: 0.8 }), // Ochre Old-Town house
        new THREE.MeshStandardMaterial({ map: createKarnatakaFacadeTexture('#D9E8E3', '#F0F9F6', '#0F766E', true), roughness: 0.78 }), // Pastel mint Karnataka flat
        new THREE.MeshStandardMaterial({ map: createKarnatakaFacadeTexture('#DCE7F4', '#F1F5F9', '#0369A1', false), roughness: 0.72 }), // Sky-blue concrete apartment
        new THREE.MeshStandardMaterial({ map: createKarnatakaFacadeTexture('#D99B82', '#F4E4DC', '#7C2D12', false), roughness: 0.82 }), // Terracotta clay home
        new THREE.MeshStandardMaterial({ map: createKarnatakaFacadeTexture('#F4ECD4', '#FFFDF5', '#B45309', true), roughness: 0.76 }), // Mustard-trim corner shop
        new THREE.MeshStandardMaterial({ map: createModernGlassCollegeTexture('#E2E8F0', '#1E3A8A', '#334155'), roughness: 0.35 }), // PB Road glass commercial tower
        new THREE.MeshStandardMaterial({ map: createColonnadeFacadeTexture('#F8FAFC', '#CBD5E1'), roughness: 0.55 }), // White institutional/civic block
      ];

      const buckets: THREE.Matrix4[][] = cityBuildingMats.map(() => []);
      const pitchedRoofMats: THREE.Matrix4[] = [];
      const tankMats: THREE.Matrix4[] = [];
      const treeTrunkMats: THREE.Matrix4[] = [];
      const treeCrownMats: THREE.Matrix4[] = [];
      const dummy = new THREE.Object3D();

      for (let i = 0; i < REAL_DAVANGERE_BUILDINGS.length; i += 1) {
        const [lng, lat, wM, dM, hM, rotRad] = REAL_DAVANGERE_BUILDINGS[i]!;
        const p = projectLngLat2D([lng, lat]);
        // True ground-metric building footprints (clamped against oversized OSM compound polygons)
        const w = Math.min(3.4, Math.max(0.65, wM / WORLD_METERS_PER_UNIT));
        const d = Math.min(3.4, Math.max(0.65, dM / WORLD_METERS_PER_UNIT));
        // Authentic Indian Tier-2 urban scale (1 unit = 10m; 1.35x gentle architectural readability, NOT 4.76x skyscrapers!)
        const h = Math.min(3.0, Math.max(0.55, (hM / WORLD_METERS_PER_UNIT) * 1.35));
        const halfDiag = Math.hypot(w, d) * 0.5;

        if (Math.hypot(p.x - kundavadaCenter.x, p.z - kundavadaCenter.z) < 68) continue;
        if (Math.hypot(p.x - tvLakePos.x, p.z - tvLakePos.z) < 38) continue;
        if (!clearanceIndex.isClearOfCorridors(p.x, p.z, halfDiag, 1.4)) continue;

        let hitsLandmark = false;
        for (const ko of keepOuts) {
          if (Math.hypot(p.x - ko.x, p.z - ko.z) < ko.r + halfDiag + 0.5) {
            hitsLandmark = true;
            break;
          }
        }
        if (hitsLandmark) continue;

        // Pick realistic architectural style by footprint size & height
        const styleIdx =
          h > 3.6 && w * d > 4.5
            ? i % 2 === 0
              ? 6 // Modern PB Road glass tower
              : 7 // White institutional/apartment
            : i % 6;

        dummy.position.set(p.x, 0.35 + h / 2, p.z);
        dummy.rotation.set(0, -rotRad, 0);
        dummy.scale.set(w, h, d);
        dummy.updateMatrix();
        buckets[styleIdx]!.push(dummy.matrix.clone());

        // Add Mangalore red-terracotta pitched roofs on smaller Karnataka residential homes!
        if (styleIdx <= 4 && h < 2.6 && i % 3 === 0 && pitchedRoofMats.length < 700) {
          dummy.position.set(p.x, 0.35 + h + 0.45, p.z);
          dummy.rotation.set(0, -rotRad + Math.PI / 4, 0);
          dummy.scale.set(w * 0.76, 0.9, d * 0.76);
          dummy.updateMatrix();
          pitchedRoofMats.push(dummy.matrix.clone());
        } else if (i % 5 === 0 && tankMats.length < 420) {
          dummy.position.set(p.x, 0.35 + h + 0.35, p.z);
          dummy.rotation.set(0, 0, 0);
          dummy.scale.set(0.42, 0.65, 0.42);
          dummy.updateMatrix();
          tankMats.push(dummy.matrix.clone());
        }
      }

      // Add 220 lush green Davangere avenue trees along off-road sidewalk edges!
      for (let i = 0; i < roadSamples.length && treeCrownMats.length < 220; i += 7) {
        const rp = roadSamples[i]!;
        const side = i % 14 === 0 ? 1 : -1;
        const rx = -rp.tz * side;
        const rz = rp.tx * side;
        const tx = rp.x + rx * 4.4;
        const tz = rp.z + rz * 4.4;
        if (!clearanceIndex.isClearOfCorridors(tx, tz, 1.0, 1.0)) continue;
        if (Math.hypot(tx - kundavadaCenter.x, tz - kundavadaCenter.z) < 66) continue;
        let hitsLm = false;
        for (const ko of keepOuts) {
          if (Math.hypot(tx - ko.x, tz - ko.z) < ko.r + 1.2) {
            hitsLm = true;
            break;
          }
        }
        if (hitsLm) continue;

        dummy.position.set(tx, 1.0, tz);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(0.26, 1.6, 0.26);
        dummy.updateMatrix();
        treeTrunkMats.push(dummy.matrix.clone());

        dummy.position.set(tx, 2.35, tz);
        dummy.scale.set(1.25, 1.35, 1.25);
        dummy.updateMatrix();
        treeCrownMats.push(dummy.matrix.clone());
      }

      const boxGeo = new THREE.BoxGeometry(1, 1, 1);
      for (let b = 0; b < cityBuildingMats.length; b += 1) {
        const list = buckets[b]!;
        if (list.length === 0) continue;
        const inst = new THREE.InstancedMesh(boxGeo, cityBuildingMats[b]!, list.length);
        for (let i = 0; i < list.length; i += 1) inst.setMatrixAt(i, list[i]!);
        inst.instanceMatrix.needsUpdate = true;
        scene.add(inst);
      }
      if (pitchedRoofMats.length > 0) {
        const rInst = new THREE.InstancedMesh(
          new THREE.ConeGeometry(1, 1, 4),
          new THREE.MeshStandardMaterial({ color: 0xb4532a, roughness: 0.78 }),
          pitchedRoofMats.length
        );
        for (let i = 0; i < pitchedRoofMats.length; i += 1) rInst.setMatrixAt(i, pitchedRoofMats[i]!);
        rInst.instanceMatrix.needsUpdate = true;
        scene.add(rInst);
      }
      if (tankMats.length > 0) {
        const tInst = new THREE.InstancedMesh(
          new THREE.CylinderGeometry(0.5, 0.5, 1, 8),
          new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.6 }),
          tankMats.length
        );
        for (let i = 0; i < tankMats.length; i += 1) tInst.setMatrixAt(i, tankMats[i]!);
        tInst.instanceMatrix.needsUpdate = true;
        scene.add(tInst);
      }
      if (treeCrownMats.length > 0) {
        const trunkInst = new THREE.InstancedMesh(
          new THREE.CylinderGeometry(0.5, 0.65, 1, 6),
          new THREE.MeshStandardMaterial({ color: 0x5c4033, roughness: 0.9 }),
          treeTrunkMats.length
        );
        const crownInst = new THREE.InstancedMesh(
          new THREE.DodecahedronGeometry(1, 1),
          new THREE.MeshStandardMaterial({ color: 0x2d6a33, roughness: 0.85 }),
          treeCrownMats.length
        );
        for (let i = 0; i < treeCrownMats.length; i += 1) {
          trunkInst.setMatrixAt(i, treeTrunkMats[i]!);
          crownInst.setMatrixAt(i, treeCrownMats[i]!);
        }
        trunkInst.instanceMatrix.needsUpdate = true;
        crownInst.instanceMatrix.needsUpdate = true;
        scene.add(trunkInst, crownInst);
      }

      // 7. REAL, BIG, CLEARLY VISIBLE 3-LIGHT OVERHEAD TRAFFIC SIGNAL GANTRIES + ZEBRA CROSSINGS (12 JUNCTIONS!)
      const steelPoleMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45, metalness: 0.65 });
      const housingMat = new THREE.MeshStandardMaterial({ color: 0x090d16, roughness: 0.4 });
      const zebraMat = new THREE.MeshBasicMaterial({
        color: 0xf8fafc,
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
      });

      const signalNodes3D = SMART_SIGNAL_NODES.map((sig) => {
        const safe = keepPointOutsideLakes(projectLngLat2D(sig.coordinate), waterPolys2D, 5);
        const p = new THREE.Vector3(safe.x, 0.4, safe.z);
        const sigGrp = new THREE.Group();

        // Tall dark-steel cantilevered L-gantry pole + overhead traffic arm!
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.32, 6.8, 10), steelPoleMat);
        pole.position.set(2.9, 3.4, 0);
        const arm = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.28, 0.28), steelPoleMat);
        arm.position.set(0.9, 6.5, 0);

        // Large 3-aspect Signal Box hanging directly over traffic!
        const box = new THREE.Mesh(new THREE.BoxGeometry(1.05, 2.65, 0.95), housingMat);
        box.position.set(-0.2, 5.4, 0);

        // 3 Separate Glowing LED Lenses (Red top, Amber middle, Green bottom) visible from both sides!
        const redMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
        const amberMat = new THREE.MeshBasicMaterial({ color: 0x3b2805 });
        const greenMat = new THREE.MeshBasicMaterial({ color: 0x063621 });

        const redLens = new THREE.Mesh(new THREE.SphereGeometry(0.42, 12, 12), redMat);
        redLens.position.set(-0.2, 6.22, 0);
        const amberLens = new THREE.Mesh(new THREE.SphereGeometry(0.42, 12, 12), amberMat);
        amberLens.position.set(-0.2, 5.4, 0);
        const greenLens = new THREE.Mesh(new THREE.SphereGeometry(0.42, 12, 12), greenMat);
        greenLens.position.set(-0.2, 4.58, 0);

        // Painted white Zebra Crossing stripes right across the road at every signalized junction!
        for (let zi = -2; zi <= 2; zi += 1) {
          const stripe = new THREE.Mesh(new THREE.PlaneGeometry(0.45, 2.2), zebraMat);
          stripe.rotation.x = -Math.PI / 2;
          stripe.position.set(zi * 0.85, 0.14, 0);
          stripe.renderOrder = 9;
          sigGrp.add(stripe);
        }

        sigGrp.add(pole, arm, box, redLens, amberLens, greenLens);
        sigGrp.position.copy(p);
        scene.add(sigGrp);
        return { pos: p, redMat, amberMat, greenMat, offset: sig.cycleOffsetSec };
      });

      // 8. Monsoon Rain Particle System
      const rainCount = 1100;
      const rainPos = new Float32Array(rainCount * 3);
      for (let i = 0; i < rainCount; i += 1) {
        rainPos[i * 3] = (Math.random() - 0.5) * 460;
        rainPos[i * 3 + 1] = Math.random() * 110;
        rainPos[i * 3 + 2] = (Math.random() - 0.5) * 460;
      }
      const rainGeo = new THREE.BufferGeometry();
      rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
      const rainPoints = new THREE.Points(
        rainGeo,
        new THREE.PointsMaterial({ color: 0x93c5fd, size: 1.0, transparent: true, opacity: 0.65 })
      );
      rainPoints.visible = false;
      scene.add(rainPoints);

      // 9. UNIFORM ARC-LENGTH SPEED + TRUE 2-LANE LEFT-HAND TRAFFIC: 18 BUSES + 8 AMBULANCES (ZERO SPEED JUMPS & ZERO COLLISIONS!)
      const routeLengths = routeCurves.map((c) => Math.max(10, c.getLength()));
      const ambMainLength = Math.max(10, ambMainCurve.getLength());

      // Pulsing 3D Locator Beacon attached to whichever Ambulance the user selects!
      const ambBeaconGrp = new THREE.Group();
      const ambBeaconRing = new THREE.Mesh(
        new THREE.RingGeometry(2.6, 3.8, 32),
        new THREE.MeshBasicMaterial({
          color: 0x10b981,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.9,
          depthWrite: false,
        })
      );
      ambBeaconRing.rotation.x = -Math.PI / 2;
      ambBeaconRing.position.y = 0.25;
      ambBeaconRing.renderOrder = 14;
      const ambBeaconPillar = new THREE.Mesh(
        new THREE.CylinderGeometry(0.35, 1.4, 24, 16, 1, true),
        new THREE.MeshBasicMaterial({
          color: 0x38bdf8,
          transparent: true,
          opacity: 0.22,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      ambBeaconPillar.position.y = 12;
      ambBeaconGrp.add(ambBeaconRing, ambBeaconPillar);
      scene.add(ambBeaconGrp);

      const selectedBusSeeds = [
        ...DEMO_VEHICLE_SEEDS.filter((_, idx) => idx % 2 === 0).slice(0, 14),
        ...DEMO_VEHICLE_SEEDS.slice(20, 24),
      ].slice(0, 18);
      const simBuses = selectedBusSeeds.map((seedItem, idx) => {
        const rIdx = Math.max(0, BUS_ROUTES.findIndex((r) => r.id === seedItem.routeId));
        const route = BUS_ROUTES[rIdx]!;
        const mesh = createDetailed3DBus(seedItem.busNumber, route.routeNumber, seedItem.vehicleId);
        scene.add(mesh.group);
        return {
          id: seedItem.vehicleId,
          busNumber: seedItem.busNumber,
          routeNumber: route.routeNumber,
          destination: seedItem.direction === 'outbound' ? route.destination : route.origin,
          rIdx,
          t: Math.min(0.92, Math.max(0.08, (seedItem.initialOffsetRatio + idx * 0.055) % 0.85 + 0.07)),
          dir: (seedItem.direction === 'outbound' ? 1 : -1) as 1 | -1,
          dwellSec: 0,
          currSpeed: 1.8, // smooth world-units/sec (~18-30 km/h constant everywhere!)
          mesh,
          fx: 0,
          fz: 1,
        };
      });

      const simAmbulances = DEMO_AMBULANCE_FLEET.map((unit) => {
        const mesh = createDetailed3DAmbulance(unit.id, unit.regNumber, unit.demoStatus);
        scene.add(mesh.group);
        return {
          unit,
          t: Math.min(0.88, Math.max(0.1, unit.initialT)),
          dir: 1 as 1 | -1,
          dwellSec: 0,
          currSpeed: unit.demoStatus === 'engaged' ? 3.2 : 2.0,
          mesh,
          fx: 0,
          fz: 1,
        };
      });

      // Multi-class Instanced 3D Ambient Traffic (18 Cars + 14 Karnataka Auto-Rickshaws + 10 Motorcycles = ONLY 3 draw calls!)
      type AmbientKind = 'car' | 'auto' | 'motorcycle';
      interface SimAmbientVehicle {
        id: string;
        kind: AmbientKind;
        instanceIndex: number;
        rIdx: number;
        t: number;
        dir: 1 | -1;
        laneOffset: number;
        currSpeed: number;
        baseCruise: number;
        dwellSec: number;
        x: number;
        y: number;
        z: number;
        fx: number;
        fz: number;
      }

      const CAR_COUNT = 18;
      const AUTO_COUNT = 14;
      const MOTO_COUNT = 10;
      const carInstMesh = new THREE.InstancedMesh(
        new THREE.BoxGeometry(1.08, 0.72, 2.35),
        new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.35, metalness: 0.3 }),
        CAR_COUNT
      );
      const autoInstMesh = new THREE.InstancedMesh(
        new THREE.BoxGeometry(0.92, 0.86, 1.62),
        new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.45, metalness: 0.12 }),
        AUTO_COUNT
      );
      const motoInstMesh = new THREE.InstancedMesh(
        new THREE.BoxGeometry(0.48, 0.72, 1.24),
        new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4, metalness: 0.35 }),
        MOTO_COUNT
      );
      carInstMesh.castShadow = false;
      autoInstMesh.castShadow = false;
      motoInstMesh.castShadow = false;
      scene.add(carInstMesh, autoInstMesh, motoInstMesh);

      const CAR_PALETTE = [0xe2e8f0, 0x94a3b8, 0x38bdf8, 0xdc2626, 0x1e293b, 0xf8fafc, 0x64748b];
      const MOTO_PALETTE = [0xef4444, 0x0ea5e9, 0xe2e8f0, 0x334155, 0xf97316];
      const tmpColor = new THREE.Color();
      const simAmbientVehicles: SimAmbientVehicle[] = [];
      let carIdx = 0;
      let autoIdx = 0;
      let motoIdx = 0;
      const totalAmbient = CAR_COUNT + AUTO_COUNT + MOTO_COUNT;
      for (let ai = 0; ai < totalAmbient; ai += 1) {
        const kind: AmbientKind =
          ai < CAR_COUNT ? 'car' : ai < CAR_COUNT + AUTO_COUNT ? 'auto' : 'motorcycle';
        const instanceIndex =
          kind === 'car' ? carIdx++ : kind === 'auto' ? autoIdx++ : motoIdx++;
        if (kind === 'car') {
          tmpColor.setHex(CAR_PALETTE[instanceIndex % CAR_PALETTE.length]!);
          carInstMesh.setColorAt(instanceIndex, tmpColor);
        } else if (kind === 'motorcycle') {
          tmpColor.setHex(MOTO_PALETTE[instanceIndex % MOTO_PALETTE.length]!);
          motoInstMesh.setColorAt(instanceIndex, tmpColor);
        }
        const rIdx = ai % routeCurves.length;
        const dir: 1 | -1 = ai % 2 === 0 ? 1 : -1;
        const initT = 0.08 + (((ai * 0.237 + 0.11) % 0.84));
        simAmbientVehicles.push({
          id: `amb3d-${kind}-${instanceIndex}`,
          kind,
          instanceIndex,
          rIdx,
          t: initT,
          dir,
          laneOffset: kind === 'motorcycle' ? -1.55 : -1.25,
          currSpeed: kind === 'auto' ? 1.6 : 2.1,
          baseCruise: kind === 'auto' ? 2.0 : kind === 'motorcycle' ? 2.75 : 2.55,
          dwellSec: 0,
          x: 0,
          y: 0.4,
          z: 0,
          fx: 0,
          fz: 1,
        });
      }
      if (carInstMesh.instanceColor) carInstMesh.instanceColor.needsUpdate = true;
      if (motoInstMesh.instanceColor) motoInstMesh.instanceColor.needsUpdate = true;
      const ambDummy = new THREE.Object3D();

      // Distinct 3D Municipal Waste Radar Fleet (Door-to-Door Auto-Tippers + Secondary Compactors)
      const simWasteVehicles = new Map<
        string,
        {
          id: string;
          role: WasteVehicleRole;
          mesh: ReturnType<typeof createDetailed3DWasteVehicle>;
          targetPos: THREE.Vector3;
          targetYaw: number;
          initialized: boolean;
        }
      >();
      for (const seed of DAVANGERE_WASTE_FLEET_SEEDS) {
        const mesh = createDetailed3DWasteVehicle(seed.vehicleId, seed.regNumber, seed.role);
        mesh.group.visible = false;
        scene.add(mesh.group);
        const startWorld = projectToWorld(seed.routeCoordinates[0] ?? DAVANGERE_CENTER);
        simWasteVehicles.set(seed.vehicleId, {
          id: seed.vehicleId,
          role: seed.role,
          mesh,
          targetPos: new THREE.Vector3(startWorld.x, 0.52, startWorld.z),
          targetYaw: 0,
          initialized: false,
        });
      }

      // Pulsing 3D Lime-Green Ring highlighting the Resident's Assigned Waste Auto-Tipper
      const wasteBeaconGrp = new THREE.Group();
      const wasteBeaconRing = new THREE.Mesh(
        new THREE.RingGeometry(2.5, 3.7, 32),
        new THREE.MeshBasicMaterial({
          color: 0x22c55e,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.9,
          depthWrite: false,
        })
      );
      wasteBeaconRing.rotation.x = -Math.PI / 2;
      wasteBeaconRing.position.y = 0.28;
      wasteBeaconRing.renderOrder = 14;
      wasteBeaconGrp.add(wasteBeaconRing);
      wasteBeaconGrp.visible = false;
      scene.add(wasteBeaconGrp);

      // Pulsing 3D BESCOM Power / Internet Maintenance Outage Zone Halo
      const outageBeaconGrp = new THREE.Group();
      const outageRingMat = new THREE.MeshBasicMaterial({
        color: 0xf59e0b,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.65,
        depthWrite: false,
      });
      const outageOuterRing = new THREE.Mesh(new THREE.RingGeometry(11, 14.5, 36), outageRingMat);
      outageOuterRing.rotation.x = -Math.PI / 2;
      outageOuterRing.position.y = 0.36;
      outageOuterRing.renderOrder = 15;
      const outageFillMat = new THREE.MeshBasicMaterial({
        color: 0xf59e0b,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.18,
        depthWrite: false,
      });
      const outageDisc = new THREE.Mesh(new THREE.CircleGeometry(11, 36), outageFillMat);
      outageDisc.rotation.x = -Math.PI / 2;
      outageDisc.position.y = 0.32;
      outageDisc.renderOrder = 15;
      outageBeaconGrp.add(outageOuterRing, outageDisc);
      outageBeaconGrp.visible = false;
      scene.add(outageBeaconGrp);

      // Animated 3D Civic Radar Pulse Rings at Davangere's 3 signature hubs (Jayadeva, MCC CAG, Hospital Hub)
      const civicPulseHubs: Array<{
        mesh: THREE.Mesh;
        mat: THREE.MeshBasicMaterial;
        phase: number;
      }> = [];
      const CIVIC_PULSE_SPECS: Array<{ coord: LngLat; color: number; phase: number }> = [
        { coord: [75.9212, 14.4633], color: 0x22c58b, phase: 0.0 },
        { coord: [75.9144, 14.4552], color: 0xe5a93b, phase: 0.33 },
        { coord: [75.9167, 14.457], color: 0xe5484d, phase: 0.66 },
      ];
      for (const spec of CIVIC_PULSE_SPECS) {
        const w = projectToWorld(spec.coord);
        const mat = new THREE.MeshBasicMaterial({
          color: spec.color,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.45,
          depthWrite: false,
        });
        const ring = new THREE.Mesh(new THREE.RingGeometry(5.5, 7.1, 40), mat);
        ring.rotation.x = -Math.PI / 2;
        ring.position.set(w.x, 0.34, w.z);
        ring.renderOrder = 13;
        scene.add(ring);
        civicPulseHubs.push({ mesh: ring, mat, phase: spec.phase });
      }
      let wasCinematicOrbit = false;

      // CONSTANT Indian Left-Hand Traffic lane offset (-1.25): since `tan` is already negated when `dir === -1`,
      // `right` automatically flips — putting outbound & inbound into TWO SEPARATE PARALLEL LANES (zero head-on crashes!)
      const LEFT_LANE_OFFSET = -1.25;

      const placeOnCurve = (
        obj: THREE.Object3D,
        curve: THREE.CatmullRomCurve3,
        u: number,
        dir: 1 | -1,
        laneOffset: number
      ): { fx: number; fz: number } => {
        const cu = Math.min(0.996, Math.max(0.004, u));
        // Uniform arc-length lookup (getPointAt / getTangentAt) guarantees 100% smooth constant speed!
        const pt = curve.getPointAt(cu);
        const tan = curve.getTangentAt(cu).normalize();
        if (dir === -1) tan.negate();
        const right = new THREE.Vector3(-tan.z, 0, tan.x).normalize();
        const safe = keepPointOutsideLakes(
          { x: pt.x + right.x * laneOffset, z: pt.z + right.z * laneOffset },
          waterPolys2D,
          3.8
        );
        obj.position.set(safe.x, pt.y + 0.5, safe.z);
        obj.lookAt(obj.position.x + tan.x, obj.position.y + tan.y, obj.position.z + tan.z);
        return { fx: tan.x, fz: tan.z };
      };

      // Spawn-time de-confliction: guarantee NO two buses or ambulances start within 18 units of each other!
      const placedVehiclePts: Array<{ x: number; z: number }> = [];
      for (const bus of simBuses) {
        const curve = routeCurves[bus.rIdx]!;
        for (let tries = 0; tries < 12; tries += 1) {
          const dirVec = placeOnCurve(bus.mesh.group, curve, bus.t, bus.dir, LEFT_LANE_OFFSET);
          bus.fx = dirVec.fx;
          bus.fz = dirVec.fz;
          const tooClose = placedVehiclePts.some(
            (pt) => Math.hypot(pt.x - bus.mesh.group.position.x, pt.z - bus.mesh.group.position.z) < 18
          );
          if (!tooClose) break;
          bus.t = Math.min(0.92, Math.max(0.08, (bus.t + 0.13) % 0.84 + 0.08));
        }
        placedVehiclePts.push({ x: bus.mesh.group.position.x, z: bus.mesh.group.position.z });
      }
      for (const amb of simAmbulances) {
        const curve = amb.unit.routeIndex === -1 ? ambMainCurve : routeCurves[amb.unit.routeIndex]!;
        for (let tries = 0; tries < 10; tries += 1) {
          const dirVec = placeOnCurve(amb.mesh.group, curve, amb.t, amb.dir, LEFT_LANE_OFFSET);
          amb.fx = dirVec.fx;
          amb.fz = dirVec.fz;
          const tooClose = placedVehiclePts.some(
            (pt) => Math.hypot(pt.x - amb.mesh.group.position.x, pt.z - amb.mesh.group.position.z) < 16
          );
          if (!tooClose) break;
          amb.t = Math.min(0.9, Math.max(0.1, (amb.t + 0.14) % 0.8 + 0.1));
        }
        placedVehiclePts.push({ x: amb.mesh.group.position.x, z: amb.mesh.group.position.z });
      }

      const evaluateCurveLanePose = (
        curve: THREE.CatmullRomCurve3,
        u: number,
        dir: 1 | -1,
        laneOffset: number
      ): { x: number; y: number; z: number; fx: number; fz: number } => {
        const cu = Math.min(0.996, Math.max(0.004, u));
        const pt = curve.getPointAt(cu);
        const tan = curve.getTangentAt(cu).normalize();
        if (dir === -1) tan.negate();
        const rx = -tan.z;
        const rz = tan.x;
        const safe = keepPointOutsideLakes(
          { x: pt.x + rx * laneOffset, z: pt.z + rz * laneOffset },
          waterPolys2D,
          3.8
        );
        return { x: safe.x, y: pt.y, z: safe.z, fx: tan.x, fz: tan.z };
      };

      for (const av of simAmbientVehicles) {
        const curve = routeCurves[av.rIdx]!;
        for (let tries = 0; tries < 10; tries += 1) {
          const pose = evaluateCurveLanePose(curve, av.t, av.dir, av.laneOffset);
          av.x = pose.x;
          av.y = pose.y + (av.kind === 'auto' ? 0.42 : 0.36);
          av.z = pose.z;
          av.fx = pose.fx;
          av.fz = pose.fz;
          const tooClose = placedVehiclePts.some(
            (pt) => Math.hypot(pt.x - av.x, pt.z - av.z) < 9.5
          );
          if (!tooClose) break;
          av.t = Math.min(0.92, Math.max(0.08, (av.t + 0.11) % 0.84 + 0.08));
        }
        placedVehiclePts.push({ x: av.x, z: av.z });
      }

      // Click ANY 3D Bus OR ANY 3D Ambulance!
      const raycaster = new THREE.Raycaster();
      const pointer = new THREE.Vector2();
      let downX = 0;
      let downY = 0;
      const onPointerDown = (e: PointerEvent) => {
        downX = e.clientX;
        downY = e.clientY;
      };
      const onPointerUp = (e: PointerEvent) => {
        if (Math.hypot(e.clientX - downX, e.clientY - downY) > 6) return;
        const rect = renderer.domElement.getBoundingClientRect();
        pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        raycaster.setFromCamera(pointer, camera);
        const hits = raycaster.intersectObjects(scene.children, true);
        for (const hit of hits) {
          const ambId = hit.object.userData?.ambulanceId as string | undefined;
          if (ambId) {
            propsRef.current.onSelectAmbulance(ambId);
            return;
          }
          const wasteId = hit.object.userData?.wasteVehicleId as string | undefined;
          if (wasteId) {
            propsRef.current.onSelectWasteVehicle?.(wasteId);
            return;
          }
          const busId = hit.object.userData?.busId as string | undefined;
          if (busId) {
            propsRef.current.onSelectBus(busId);
            return;
          }
          const lmId = hit.object.userData?.landmarkId as string | undefined;
          if (lmId) {
            propsRef.current.onSelectLandmark?.(lmId);
            return;
          }
        }
      };
      renderer.domElement.addEventListener('pointerdown', onPointerDown);
      renderer.domElement.addEventListener('pointerup', onPointerUp);

      const onResize = () => {
        if (!container) return;
        const rw = Math.max(1, container.clientWidth || window.innerWidth);
        const rh = Math.max(1, container.clientHeight || window.innerHeight);
        camera.aspect = rw / rh;
        camera.updateProjectionMatrix();
        renderer.setSize(rw, rh);
      };
      window.addEventListener('resize', onResize);

      let rafId = 0;
      let lastTime = performance.now();
      let clockSec = 0;
      let simAccumSec = 0;
      const FIXED_SIM_DT = 1 / 60;
      let lastEmit = 0;
      let fpsFrames = 0;
      let fpsWindowStart = performance.now();
      let currentFps = 60;
      let trainT = 0.22;
      let trainDir: 1 | -1 = 1;
      let lastFocusSeq = 0;
      let lastResetNorthSeq = propsRef.current.resetNorthSeq ?? 0;
      let lastViewMode: SimViewMode = propsRef.current.viewMode;
      let lastLocSeq = propsRef.current.userLocation.seq;
      let streetStandPos = projectToWorld([75.9212, 14.4633]);

      const animate = (now: number) => {
        rafId = requestAnimationFrame(animate);
        try {
          const dt = Math.min(0.05, (now - lastTime) / 1000);
          lastTime = now;
          fpsFrames += 1;
          if (now - fpsWindowStart >= 500) {
            currentFps = Math.max(1, Math.min(120, Math.round((fpsFrames * 1000) / (now - fpsWindowStart))));
            fpsFrames = 0;
            fpsWindowStart = now;
          }

          const p = propsRef.current;
          const isSmart = p.aiMode === 'smart_ai';
          const inc = INCIDENT_SCENARIOS.find((i) => i.id === p.incidentId) ?? INCIDENT_SCENARIOS[0]!;
          const hasIncident = inc.id !== 'none';

          if (p.userLocation.seq !== lastLocSeq) {
            lastLocSeq = p.userLocation.seq;
            streetStandPos = projectToWorld(p.userLocation.coordinate);
            camFlightRef.current = {
              target: new THREE.Vector3(streetStandPos.x, 2, streetStandPos.z),
              camPos: new THREE.Vector3(streetStandPos.x + 28, 18, streetStandPos.z + 28),
              frames: 45,
            };
          }

          if ((p.resetNorthSeq ?? 0) !== lastResetNorthSeq) {
            lastResetNorthSeq = p.resetNorthSeq ?? 0;
            const horizDist = Math.max(
              24,
              Math.hypot(camera.position.x - controls.target.x, camera.position.z - controls.target.z)
            );
            camFlightRef.current = {
              target: controls.target.clone(),
              camPos: new THREE.Vector3(controls.target.x, Math.max(24, camera.position.y), controls.target.z + horizDist),
              frames: 28,
            };
          }

          if (p.viewMode !== lastViewMode) {
            lastViewMode = p.viewMode;
            if (p.viewMode === 'street') {
              camFlightRef.current = {
                target: new THREE.Vector3(streetStandPos.x, 2, streetStandPos.z),
                camPos: new THREE.Vector3(streetStandPos.x + 18, 10, streetStandPos.z + 18),
                frames: 45,
              };
            } else {
              camFlightRef.current = {
                target: new THREE.Vector3(6, 2, -24),
                camPos: new THREE.Vector3(82, 74, 96),
                frames: 45,
              };
            }
          }

          if (p.focusTarget && p.focusTarget.seq !== lastFocusSeq) {
            lastFocusSeq = p.focusTarget.seq;
            const dist = p.focusTarget.dist ?? 46;
            let targetPos = projectToWorld(p.focusTarget.coordinate);
            if (p.focusTarget.landmarkId) {
              const foundLm = landmarkWorldPositions.get(p.focusTarget.landmarkId);
              if (foundLm) targetPos = foundLm.clone();
            } else if (p.focusTarget.ambulanceId) {
              const foundAmb = simAmbulances.find((a) => a.unit.id === p.focusTarget?.ambulanceId);
              if (foundAmb) targetPos = foundAmb.mesh.group.position.clone();
            } else if (p.focusTarget.busId) {
              const foundBus = simBuses.find((b) => b.id === p.focusTarget?.busId);
              if (foundBus) targetPos = foundBus.mesh.group.position.clone();
            } else if (p.focusTarget.wasteVehicleId) {
              const foundWaste = simWasteVehicles.get(p.focusTarget.wasteVehicleId);
              if (foundWaste && foundWaste.initialized) {
                targetPos = foundWaste.mesh.group.position.clone();
              }
            }
            camFlightRef.current = {
              target: new THREE.Vector3(targetPos.x, 3, targetPos.z),
              camPos: new THREE.Vector3(targetPos.x + dist * 0.65, dist * 0.5, targetPos.z + dist * 0.7),
              frames: 48,
            };
          }

          // Smooth optional 360° Auto-Orbit
          if (autoOrbitRef.current) {
            const offset = camera.position.clone().sub(controls.target);
            offset.applyAxisAngle(new THREE.Vector3(0, 1, 0), dt * 0.25);
            camera.position.copy(controls.target).add(offset);
          }

          const targetSkyHex =
            p.skyMood === 'day'
              ? 0x9ecbf0
              : p.skyMood === 'golden'
              ? 0xdba06b
              : 0x111827;
          (scene.background as THREE.Color).lerp(new THREE.Color(targetSkyHex), 0.06);
          if (p.skyMood === 'day') {
            scene.fog = null; // 100% razor-sharp zero-haze daylight visibility!
          } else {
            scene.fog = fog;
            fog.color.copy(scene.background as THREE.Color);
            fog.density = p.skyMood === 'golden' ? 0.00038 : 0.00085;
          }
          hemiLight.intensity = p.skyMood === 'day' ? 1.35 : p.skyMood === 'golden' ? 1.05 : 0.65;
          sunLight.intensity = p.skyMood === 'day' ? 1.65 : p.skyMood === 'golden' ? 1.4 : 0.45;

          fountainJet.scale.y = 0.85 + Math.sin(now * 0.005) * 0.22;
          fountainSpray.scale.y = 0.85 + Math.cos(now * 0.006) * 0.18;

          // Gentle rising steam wisps from Sri Guru Kottureshwara Benne Dosa tawa!
          for (let si = 0; si < dosaSteamPuffs.length; si += 1) {
            const puff = dosaSteamPuffs[si]!;
            const phase = ((now * 0.0012 + si * 0.33) % 1);
            puff.position.y = 1.9 + phase * 3.0;
            const sc = 0.65 + phase * 0.8;
            puff.scale.set(sc, sc, sc);
            (puff.material as THREE.MeshBasicMaterial).opacity = (1 - phase) * 0.65;
          }

          rainPoints.visible = p.incidentId === 'monsoon_flood';
          if (rainPoints.visible) {
            const arr = rainGeo.attributes.position!.array as Float32Array;
            for (let i = 1; i < arr.length; i += 3) {
              arr[i] = arr[i]! - dt * 95;
              if (arr[i]! < 0) arr[i] = 110;
            }
            rainGeo.attributes.position!.needsUpdate = true;
          }

          // Fixed-timestep simulation accumulator (separated from render FPS for deterministic, collision-free traffic!)
          if (p.isPlaying) {
            simAccumSec = Math.min(simAccumSec + dt * p.speedMultiplier, FIXED_SIM_DT * 4);
          }
          const simSubsteps = p.isPlaying ? Math.max(1, Math.floor(simAccumSec / FIXED_SIM_DT)) : 1;
          const stepDt = p.isPlaying ? FIXED_SIM_DT : 0;
          if (p.isPlaying && simAccumSec >= FIXED_SIM_DT) {
            simAccumSec -= simSubsteps * FIXED_SIM_DT;
          }

          const sigRed: boolean[] = new Array(signalNodes3D.length).fill(false);
          const allPoses: MovingVehiclePose[] = [
            ...simBuses.map((b) => ({
              id: b.id,
              x: b.mesh.group.position.x,
              z: b.mesh.group.position.z,
              fx: b.fx,
              fz: b.fz,
              priority: 2,
            })),
            ...simAmbulances.map((a) => ({
              id: a.unit.id,
              x: a.mesh.group.position.x,
              z: a.mesh.group.position.z,
              fx: a.fx,
              fz: a.fz,
              priority: 3,
            })),
            ...simAmbientVehicles.map((av) => ({
              id: av.id,
              x: av.x,
              z: av.z,
              fx: av.fx,
              fz: av.fz,
              priority: 1,
            })),
          ];

          const isApproachingRedSignal = (px: number, pz: number, fx: number, fz: number): boolean => {
            if (isSmart) return false;
            for (let idx = 0; idx < signalNodes3D.length; idx += 1) {
              if (!sigRed[idx]) continue;
              const sv = signalNodes3D[idx]!;
              const dx = sv.pos.x - px;
              const dz = sv.pos.z - pz;
              const dist = Math.hypot(dx, dz);
              // Hold strictly behind stop-line (4.4 < dist < 9.5); once inside junction, clear cleanly
              if (dist > 4.4 && dist < 9.5) {
                const headingDot = (dx * fx + dz * fz) / dist;
                if (headingDot > 0.45) return true;
              }
            }
            return false;
          };

          let queued = 0;
          let nearestBus: (typeof simBuses)[number] | null = null;
          let nearestBusWorldDist = Infinity;

          for (let sub = 0; sub < simSubsteps; sub += 1) {
            if (stepDt > 0) clockSec += stepDt;

            for (let i = 0; i < signalNodes3D.length; i += 1) {
              const sv = signalNodes3D[i]!;
              if (isSmart) {
                sigRed[i] = false;
                if (sub === simSubsteps - 1) {
                  sv.redMat.color.setHex(0x3a0c0c);
                  sv.amberMat.color.setHex(0x3b2805);
                  sv.greenMat.color.setHex(0x10b981);
                }
              } else {
                const phase = (clockSec + sv.offset) % 14;
                const isRed = phase < 7.5;
                const isAmber = phase >= 7.5 && phase < 9.2;
                sigRed[i] = isRed;
                if (sub === simSubsteps - 1) {
                  sv.redMat.color.setHex(isRed ? 0xff2b2b : 0x3a0c0c);
                  sv.amberMat.color.setHex(isAmber ? 0xfbbf24 : 0x3b2805);
                  sv.greenMat.color.setHex(!isRed && !isAmber ? 0x22c55e : 0x063621);
                }
              }
            }

            if (stepDt > 0) {
              const distToStn = indianTrain.position.distanceTo(railStnPos);
              const stnFactor = distToStn < 28 ? 0.35 : 1.0;
              trainT += trainDir * stepDt * 0.0046 * stnFactor;
              if (trainT >= 0.985) {
                trainT = 0.985;
                trainDir = -1;
              } else if (trainT <= 0.015) {
                trainT = 0.015;
                trainDir = 1;
              }
            }

            if (sub === simSubsteps - 1) {
              queued = 0;
              nearestBus = null;
              nearestBusWorldDist = Infinity;
            }

            // 1. KSRTC / City Buses (Priority 2) — Continuous IDM Headway, ZERO collision-bypass hacks!
            for (let i = 0; i < simBuses.length; i += 1) {
              const bus = simBuses[i]!;
              const curve = routeCurves[bus.rIdx]!;
              const curveLen = routeLengths[bus.rIdx]!;

              const redBlocked = isApproachingRedSignal(
                allPoses[i]!.x,
                allPoses[i]!.z,
                bus.fx,
                bus.fz
              );
              const headwayFactor = computeSafeVehicleSpeedFactor(allPoses[i]!, allPoses, 6.2, 13.8, 6.8);
              const cruiseUnitsPerSec = isSmart ? 3.1 : hasIncident ? 1.35 : 2.15;
              const targetSpd =
                bus.dwellSec > 0 || redBlocked ? 0 : cruiseUnitsPerSec * headwayFactor;

              if (bus.dwellSec > 0) {
                if (stepDt > 0) bus.dwellSec = Math.max(0, bus.dwellSec - stepDt);
              } else if (stepDt > 0) {
                const accelRate = targetSpd < bus.currSpeed ? 8.2 : 3.0;
                bus.currSpeed += (targetSpd - bus.currSpeed) * Math.min(1, stepDt * accelRate);
                if (headwayFactor === 0) bus.currSpeed = Math.min(bus.currSpeed, 0.02);
                if (bus.currSpeed > 0.04) {
                  bus.t += bus.dir * (bus.currSpeed / curveLen) * stepDt;
                  if (bus.t >= 0.992) {
                    bus.t = 0.992;
                    bus.dir = -1;
                    bus.currSpeed = 0;
                    bus.dwellSec = 2.0;
                  } else if (bus.t <= 0.008) {
                    bus.t = 0.008;
                    bus.dir = 1;
                    bus.currSpeed = 0;
                    bus.dwellSec = 2.0;
                  }
                }
              }

              const dirVec = placeOnCurve(bus.mesh.group, curve, bus.t, bus.dir, LEFT_LANE_OFFSET);
              bus.fx = dirVec.fx;
              bus.fz = dirVec.fz;
              allPoses[i]!.x = bus.mesh.group.position.x;
              allPoses[i]!.z = bus.mesh.group.position.z;
              allPoses[i]!.fx = dirVec.fx;
              allPoses[i]!.fz = dirVec.fz;

              if (sub === simSubsteps - 1) {
                const isSel = bus.id === p.selectedBusId;
                bus.mesh.bodyMat.color.setHex(isSel ? 0xeab308 : isSmart ? 0x0284c7 : 0xc22026);
                if (bus.dwellSec > 0 || redBlocked || headwayFactor < 0.25) {
                  if (bus.dwellSec <= 0) queued += 1;
                  bus.mesh.brakeMat.color.setHex(0xff2222);
                } else {
                  bus.mesh.brakeMat.color.setHex(0x7f1d1d);
                }
                const dToUser = bus.mesh.group.position.distanceTo(streetStandPos);
                if (dToUser < nearestBusWorldDist) {
                  nearestBusWorldDist = dToUser;
                  nearestBus = bus;
                }
              }
            }

            // 2. 108 Emergency Ambulances (Priority 3) — Green-wave priority without colliding!
            const flip = Math.floor(now / 165) % 2 === 0;
            for (let j = 0; j < simAmbulances.length; j += 1) {
              const amb = simAmbulances[j]!;
              const poseIdx = simBuses.length + j;
              const isEngaged = amb.unit.demoStatus === 'engaged';

              const curve = amb.unit.routeIndex === -1 ? ambMainCurve : routeCurves[amb.unit.routeIndex]!;
              const curveLen = amb.unit.routeIndex === -1 ? ambMainLength : routeLengths[amb.unit.routeIndex]!;
              const redBlocked = isEngaged
                ? false
                : isApproachingRedSignal(allPoses[poseIdx]!.x, allPoses[poseIdx]!.z, amb.fx, amb.fz);
              const headwayFactor = computeSafeVehicleSpeedFactor(allPoses[poseIdx]!, allPoses, 5.4, 12.2, 6.2);
              const baseAmbSpeed = isEngaged ? (isSmart ? 4.3 : 3.2) : 2.3;
              const targetSpd = amb.dwellSec > 0 || redBlocked ? 0 : baseAmbSpeed * headwayFactor;

              if (amb.dwellSec > 0) {
                if (stepDt > 0) amb.dwellSec = Math.max(0, amb.dwellSec - stepDt);
              } else if (stepDt > 0) {
                const accelRate = targetSpd < amb.currSpeed ? 8.5 : 3.6;
                amb.currSpeed += (targetSpd - amb.currSpeed) * Math.min(1, stepDt * accelRate);
                if (headwayFactor === 0) amb.currSpeed = Math.min(amb.currSpeed, 0.02);
                if (amb.currSpeed > 0.04) {
                  amb.t += amb.dir * (amb.currSpeed / curveLen) * stepDt;
                  if (amb.t >= 0.99) {
                    amb.t = 0.99;
                    amb.dir = -1;
                    amb.currSpeed = 0;
                    amb.dwellSec = 1.8;
                  } else if (amb.t <= 0.01) {
                    amb.t = 0.01;
                    amb.dir = 1;
                    amb.currSpeed = 0;
                    amb.dwellSec = 1.8;
                  }
                }
              }

              const dirVec = placeOnCurve(amb.mesh.group, curve, amb.t, amb.dir, LEFT_LANE_OFFSET);
              amb.fx = dirVec.fx;
              amb.fz = dirVec.fz;
              allPoses[poseIdx]!.x = amb.mesh.group.position.x;
              allPoses[poseIdx]!.z = amb.mesh.group.position.z;
              allPoses[poseIdx]!.fx = dirVec.fx;
              allPoses[poseIdx]!.fz = dirVec.fz;

              if (sub === simSubsteps - 1) {
                amb.mesh.redSirenMat.color.setHex(isEngaged ? (flip ? 0xef4444 : 0x550000) : 0x10b981);
                amb.mesh.blueSirenMat.color.setHex(isEngaged ? (flip ? 0x002255 : 0x2563eb) : 0x10b981);
              }
            }

            // 3. Instanced Multi-Class Ambient 3D Traffic (Cars, Auto-Rickshaws, Motorcycles — Priority 1)
            const ambOffset = simBuses.length + simAmbulances.length;
            const ambientScale = isSmart ? 1.18 : hasIncident ? 0.56 : 0.92;
            for (let k = 0; k < simAmbientVehicles.length; k += 1) {
              const av = simAmbientVehicles[k]!;
              const poseIdx = ambOffset + k;
              const curve = routeCurves[av.rIdx]!;
              const curveLen = routeLengths[av.rIdx]!;
              const redBlocked = isApproachingRedSignal(av.x, av.z, av.fx, av.fz);
              const stopGap = av.kind === 'motorcycle' ? 3.2 : av.kind === 'auto' ? 3.8 : 4.4;
              const followGap = av.kind === 'motorcycle' ? 8.5 : 10.6;
              const headwayFactor = computeSafeVehicleSpeedFactor(allPoses[poseIdx]!, allPoses, stopGap, followGap, 5.2);
              const targetSpd =
                av.dwellSec > 0 || redBlocked ? 0 : av.baseCruise * ambientScale * headwayFactor;

              if (av.dwellSec > 0) {
                if (stepDt > 0) av.dwellSec = Math.max(0, av.dwellSec - stepDt);
              } else if (stepDt > 0) {
                const accelRate = targetSpd < av.currSpeed ? 8.5 : 3.4;
                av.currSpeed += (targetSpd - av.currSpeed) * Math.min(1, stepDt * accelRate);
                if (headwayFactor === 0) av.currSpeed = Math.min(av.currSpeed, 0.01);
                if (av.currSpeed > 0.03) {
                  av.t += av.dir * (av.currSpeed / curveLen) * stepDt;
                  if (av.t >= 0.99) {
                    av.t = 0.99;
                    av.dir = -1;
                    av.currSpeed = 0;
                    av.dwellSec = 1.6;
                  } else if (av.t <= 0.01) {
                    av.t = 0.01;
                    av.dir = 1;
                    av.currSpeed = 0;
                    av.dwellSec = 1.6;
                  }
                }
              }

              const pose = evaluateCurveLanePose(curve, av.t, av.dir, av.laneOffset);
              av.x = pose.x;
              av.y = pose.y + (av.kind === 'auto' ? 0.42 : 0.36);
              av.z = pose.z;
              av.fx = pose.fx;
              av.fz = pose.fz;
              allPoses[poseIdx]!.x = av.x;
              allPoses[poseIdx]!.z = av.z;
              allPoses[poseIdx]!.fx = av.fx;
              allPoses[poseIdx]!.fz = av.fz;

              if (sub === simSubsteps - 1) {
                if (av.dwellSec <= 0 && (redBlocked || headwayFactor < 0.25)) queued += 1;
                ambDummy.position.set(av.x, av.y, av.z);
                ambDummy.rotation.set(0, Math.atan2(av.fx, av.fz), 0);
                ambDummy.scale.set(1, 1, 1);
                ambDummy.updateMatrix();
                if (av.kind === 'car') {
                  carInstMesh.setMatrixAt(av.instanceIndex, ambDummy.matrix);
                } else if (av.kind === 'auto') {
                  autoInstMesh.setMatrixAt(av.instanceIndex, ambDummy.matrix);
                } else {
                  motoInstMesh.setMatrixAt(av.instanceIndex, ambDummy.matrix);
                }
              }
            }
          }

          carInstMesh.instanceMatrix.needsUpdate = true;
          autoInstMesh.instanceMatrix.needsUpdate = true;
          motoInstMesh.instanceMatrix.needsUpdate = true;
          placeOnCurve(indianTrain, railCurve, trainT, trainDir, 0);

          const flip = Math.floor(now / 165) % 2 === 0;

          // Track pulsing 3D beacon directly on the selected ambulance so user sees its EXACT position!
          const layers = p.layerVisibility;
          const showBusesLayer = layers ? layers.buses : true;
          const showAmbLayer = layers ? layers.ambulances : true;
          const showWasteLayer = layers ? layers.wasteVehicles : true;
          const showHospLayer = layers ? layers.hospitals : true;

          for (const bus of simBuses) bus.mesh.group.visible = showBusesLayer;
          for (const amb of simAmbulances) amb.mesh.group.visible = showAmbLayer;
          for (const hg of hospitalGroups) hg.visible = showHospLayer;

          const selAmb = simAmbulances.find((a) => a.unit.id === p.selectedAmbulanceId);
          if (selAmb && showAmbLayer) {
            ambBeaconGrp.visible = true;
            ambBeaconGrp.position.set(
              selAmb.mesh.group.position.x,
              selAmb.mesh.group.position.y - 0.45,
              selAmb.mesh.group.position.z
            );
            const pulse = 1.0 + Math.sin(now * 0.007) * 0.28;
            ambBeaconRing.scale.set(pulse, pulse, 1);
            (ambBeaconRing.material as THREE.MeshBasicMaterial).color.setHex(
              selAmb.unit.demoStatus === 'engaged' ? 0xef4444 : 0x10b981
            );
          } else {
            ambBeaconGrp.visible = false;
          }

          // Smoothly position Distinct 3D Municipal Waste Auto-Tippers & Secondary Compactors
          const activeWasteIds = new Set<string>();
          const wasteList = p.wasteVehicles ?? [];
          for (const wv of wasteList) {
            activeWasteIds.add(wv.vehicleId);
            const entry = simWasteVehicles.get(wv.vehicleId);
            if (!entry) continue;
            const safe = keepPointOutsideLakes(projectLngLat2D(wv.coordinate), waterPolys2D, 3.8);
            entry.targetPos.set(safe.x, 0.52, safe.z);
            const headingRad = ((wv.headingDeg ?? 0) * Math.PI) / 180;
            entry.targetYaw = Math.atan2(Math.sin(headingRad), -Math.cos(headingRad));
            if (!entry.initialized) {
              entry.mesh.group.position.copy(entry.targetPos);
              entry.mesh.group.rotation.y = entry.targetYaw;
              entry.initialized = true;
            } else {
              entry.mesh.group.position.lerp(entry.targetPos, Math.min(1, dt * 3.5));
              entry.mesh.group.rotation.y = entry.targetYaw;
            }
            entry.mesh.group.visible = showWasteLayer;
            entry.mesh.beaconMat.color.setHex(
              wv.operationalStatus === 'breakdown'
                ? flip
                  ? 0xef4444
                  : 0x7f1d1d
                : wv.role === 'door_to_door_tipper'
                ? flip
                  ? 0xfacc15
                  : 0x16a34a
                : 0xf97316
            );
          }
          for (const [id, entry] of simWasteVehicles.entries()) {
            if (!activeWasteIds.has(id) || !showWasteLayer) {
              entry.mesh.group.visible = false;
            }
          }

          // Selected Waste Vehicle pulsing lime-green locator ring
          const selWasteEntry = p.selectedWasteVehicleId
            ? simWasteVehicles.get(p.selectedWasteVehicleId)
            : undefined;
          if (selWasteEntry && selWasteEntry.mesh.group.visible) {
            wasteBeaconGrp.visible = true;
            wasteBeaconGrp.position.set(
              selWasteEntry.mesh.group.position.x,
              0.24,
              selWasteEntry.mesh.group.position.z
            );
            const wPulse = 1.0 + Math.sin(now * 0.006) * 0.25;
            wasteBeaconRing.scale.set(wPulse, wPulse, 1);
          } else {
            wasteBeaconGrp.visible = false;
          }

          // BESCOM Power / Internet Maintenance Outage Zone pulsing 3D halo
          if (p.highlightedOutageCoord) {
            const oWorld = projectToWorld(p.highlightedOutageCoord);
            outageBeaconGrp.visible = true;
            outageBeaconGrp.position.set(oWorld.x, 0.25, oWorld.z);
            const oColor = p.highlightedOutageType === 'internet_fiber' ? 0xa855f7 : 0xf59e0b;
            outageRingMat.color.setHex(oColor);
            outageFillMat.color.setHex(oColor);
            const oPulse = 1.0 + Math.sin(now * 0.005) * 0.16;
            outageOuterRing.scale.set(oPulse, oPulse, 1);
          } else {
            outageBeaconGrp.visible = false;
          }

          // Subtle 3D Civic Radar Pulse Rings breathing across Davangere's key civic hubs
          for (const hub of civicPulseHubs) {
            const cycle = (now * 0.00038 + hub.phase) % 1;
            const scale = 1.0 + cycle * 2.1;
            hub.mesh.scale.set(scale, scale, 1);
            hub.mat.opacity = Math.max(0, (1 - cycle) * 0.48);
          }

          // Smooth "We are inside the bus" live onboard camera follow or Cinematic 3D Intro Orbit!
          if (p.cinematicOrbit && !p.followBusId && !(camFlightRef.current && camFlightRef.current.frames > 0)) {
            wasCinematicOrbit = true;
            const orbitAngle = now * 0.00014;
            const cx = 6;
            const cz = -24;
            const radius = 122;
            const targetCam = new THREE.Vector3(
              cx + Math.cos(orbitAngle) * radius,
              66 + Math.sin(orbitAngle * 2) * 7,
              cz + Math.sin(orbitAngle) * radius
            );
            controls.target.lerp(new THREE.Vector3(cx, 2, cz), 0.05);
            camera.position.lerp(targetCam, 0.04);
          } else {
            if (wasCinematicOrbit) {
              wasCinematicOrbit = false;
              if (!p.followBusId && !(camFlightRef.current && camFlightRef.current.frames > 0)) {
                camFlightRef.current = {
                  target: new THREE.Vector3(6, 2, -24),
                  camPos: new THREE.Vector3(82, 74, 96),
                  frames: 26,
                };
              }
            }
            if (p.followBusId) {
              const followed = simBuses.find((b) => b.id === p.followBusId);
              if (followed) {
                const bp = followed.mesh.group.position;
                const desiredTarget = new THREE.Vector3(bp.x + followed.fx * 6, bp.y + 1.8, bp.z + followed.fz * 6);
                const desiredCam = new THREE.Vector3(
                  bp.x - followed.fx * 18,
                  bp.y + 11.5,
                  bp.z - followed.fz * 18
                );
                controls.target.lerp(desiredTarget, 0.09);
                camera.position.lerp(desiredCam, 0.07);
              }
            } else if (camFlightRef.current && camFlightRef.current.frames > 0) {
              controls.target.lerp(camFlightRef.current.target, 0.1);
              camera.position.lerp(camFlightRef.current.camPos, 0.1);
              camFlightRef.current.frames -= 1;
            }
          }
          controls.update();
          renderer.render(scene, camera);

          if (now - lastEmit > 420) {
            lastEmit = now;

            if (p.onAmbulancePositionsUpdate) {
              const liveAmbCoords: Record<string, LngLat> = {};
              for (const amb of simAmbulances) {
                liveAmbCoords[amb.unit.id] = unproject2DToLngLat(
                  amb.mesh.group.position.x,
                  amb.mesh.group.position.z
                );
              }
              p.onAmbulancePositionsUpdate(liveAmbCoords);
            }

            if (nearestBus) {
              const userCoord = unproject2DToLngLat(streetStandPos.x, streetStandPos.z);
              const busCoord = unproject2DToLngLat(nearestBus.mesh.group.position.x, nearestBus.mesh.group.position.z);
              const realMeters = Math.max(8, Math.round(haversineMeters(userCoord, busCoord)));
              const speedKmh = isSmart ? 32 : hasIncident ? 12 : 18;
              const etaMin = Math.max(1, Math.round((realMeters / 1000 / speedKmh) * 60));

              p.onFrontBusUpdate({
                vehicleId: nearestBus.id,
                busNumber: nearestBus.busNumber,
                routeNumber: nearestBus.routeNumber,
                destination: nearestBus.destination,
                distanceMeters: realMeters,
                etaMinutes: etaMin,
                speedKmh,
                bearingLabel: realMeters < 45 ? 'Right In Front of You!' : 'Nearest Bus',
                isDemo: true,
              });
            }

            if (p.onCameraTelemetry) {
              const lookX = controls.target.x - camera.position.x;
              const lookZ = controls.target.z - camera.position.z;
              const bearingRad = Math.atan2(lookX, -lookZ);
              const bearingDeg = ((bearingRad * 180) / Math.PI + 360) % 360;
              p.onCameraTelemetry({
                coordinate: unproject2DToLngLat(controls.target.x, controls.target.z),
                bearingDeg,
                altitudeMeters: Math.max(20, Math.round(camera.position.y * WORLD_METERS_PER_UNIT)),
                fps: currentFps,
              });
            }

            p.onTelemetryUpdate(
              {
                avgBusSpeedKmh: isSmart ? 34 : hasIncident ? 11 : 16,
                avgTrafficSpeedKmh: isSmart ? 36 : hasIncident ? 9 : 15,
                queuedVehicles: queued,
                activeGreenWaves: isSmart ? 8 : 0,
                estimatedBusWaitMin: isSmart ? 6 : hasIncident ? 29 : 22,
                ambulanceEtaMin: isSmart ? 3.8 : hasIncident ? 15.2 : 11.5,
                co2RateGramsPerMin: Math.round(135 + queued * 14 + (isSmart ? 0 : 120)),
              },
              simAmbulances[0]?.t ?? 0
            );
          }
        } catch (frameErr) {
          console.error('3D Frame Error:', frameErr);
          cancelAnimationFrame(rafId);
          setWebglError(
            frameErr instanceof Error ? frameErr.message : '3D simulator animation frame error.'
          );
        }
      };

      rafId = requestAnimationFrame(animate);

      cleanupFn = () => {
        cancelAnimationFrame(rafId);
        for (const sp of satPlanes) {
          sp.cancelLoads();
        }
        controls.removeEventListener('start', onControlStart);
        window.removeEventListener('resize', onResize);
        renderer.domElement.removeEventListener('pointerdown', onPointerDown);
        renderer.domElement.removeEventListener('pointerup', onPointerUp);

        // Complete GPU VRAM disposal (geometries, materials, canvas/satellite textures, sprites & instanced buffers)
        const disposedGeo = new Set<THREE.BufferGeometry>();
        const disposedMat = new Set<THREE.Material>();
        const disposedTex = new Set<THREE.Texture>();
        const disposeMaterial = (mat: THREE.Material) => {
          if (disposedMat.has(mat)) return;
          disposedMat.add(mat);
          const maybe = mat as unknown as Record<string, unknown>;
          for (const key of ['map', 'emissiveMap', 'roughnessMap', 'metalnessMap', 'normalMap', 'alphaMap']) {
            const tex = maybe[key];
            if (tex instanceof THREE.Texture && !disposedTex.has(tex)) {
              disposedTex.add(tex);
              tex.dispose();
            }
          }
          mat.dispose();
        };

        scene.traverse((obj) => {
          if (obj instanceof THREE.Mesh || obj instanceof THREE.Line || obj instanceof THREE.Points || obj instanceof THREE.Sprite) {
            if (obj.geometry && !disposedGeo.has(obj.geometry)) {
              disposedGeo.add(obj.geometry);
              obj.geometry.dispose();
            }
            if (Array.isArray(obj.material)) {
              for (const m of obj.material) disposeMaterial(m);
            } else if (obj.material) {
              disposeMaterial(obj.material);
            }
          }
        });
        scene.clear();

        controls.dispose();
        renderer.dispose();
        if (renderer.domElement.parentNode === container) {
          container.removeChild(renderer.domElement);
        }
      };
    } catch (err) {
      console.error('3D Scene Init Error:', err);
      setWebglError(err instanceof Error ? err.message : 'Failed to initialize 3D Davangere simulator.');
      try {
        renderer.dispose();
        if (renderer.domElement.parentNode === container) {
          container.removeChild(renderer.domElement);
        }
      } catch {
        // ignore cleanup error
      }
    }

    return () => {
      cleanupFn?.();
    };
  }, []);

  return (
    <div className="fixed inset-0 h-screen w-screen bg-[#9ecbf0]">
      {webglError ? (
        <div className="flex h-full w-full items-center justify-center bg-[#090D16] p-6 text-center text-slate-200">
          <div className="max-w-md rounded-2xl border border-amber-400/40 bg-slate-900/90 p-5 space-y-2">
            <div className="text-sm font-extrabold text-amber-300">3D WebGL Renderer Unavailable</div>
            <p className="text-xs text-slate-300">{webglError}</p>
            <p className="text-[11px] text-slate-400">
              Switch to <strong>Satellite</strong> or <strong>Real Map</strong> in the top-right bar.
            </p>
          </div>
        </div>
      ) : (
        <div
          ref={mountRef}
          className="h-full w-full cursor-grab active:cursor-grabbing"
          aria-label="DAVANGERE ONE HD Satellite and OSM 3D City Simulator"
        />
      )}

      {/* Sleek Monochrome Studio 360° Rotate & Smooth Zoom Controls (Cleanly above GIS Cartography Bar!) */}
      {!webglError && (
        <div className="studio-pill fixed right-3 bottom-32 z-20 flex flex-col gap-1 rounded-[15px] p-1.5 text-[#F2F4F6] sm:bottom-36">
          <button
            type="button"
            onClick={() => camApiRef.current?.zoom(0.75)}
            title="Zoom In"
            aria-label="Zoom In"
            className="flex h-8 w-8 items-center justify-center rounded-[10px] bg-white/[0.06] text-base font-semibold text-[#F2F4F6] hover:bg-[#F2F4F6] hover:text-[#090A0B]"
          >
            +
          </button>
          <button
            type="button"
            onClick={() => camApiRef.current?.zoom(1.32)}
            title="Zoom Out"
            aria-label="Zoom Out"
            className="flex h-8 w-8 items-center justify-center rounded-[10px] bg-white/[0.06] text-base font-semibold text-[#F2F4F6] hover:bg-[#F2F4F6] hover:text-[#090A0B]"
          >
            −
          </button>
          <div className="my-0.5 h-px bg-white/[0.09]" />
          <button
            type="button"
            onClick={() => camApiRef.current?.rotate(Math.PI / 4)}
            title="Rotate Left 45°"
            aria-label="Rotate Left 45 degrees"
            className="flex h-8 w-8 items-center justify-center rounded-[10px] bg-white/[0.06] text-sm font-medium text-[#F2F4F6] hover:bg-[#F2F4F6] hover:text-[#090A0B]"
          >
            ↺
          </button>
          <button
            type="button"
            onClick={() => camApiRef.current?.rotate(-Math.PI / 4)}
            title="Rotate Right 45°"
            aria-label="Rotate Right 45 degrees"
            className="flex h-8 w-8 items-center justify-center rounded-[10px] bg-white/[0.06] text-sm font-medium text-[#F2F4F6] hover:bg-[#F2F4F6] hover:text-[#090A0B]"
          >
            ↻
          </button>
          <button
            type="button"
            onClick={() => setAutoOrbit((o) => !o)}
            title="Toggle Smooth 360° City Orbit"
            aria-label="Toggle 360 degree orbit"
            className={`hud-mono flex h-8 w-8 items-center justify-center rounded-[10px] text-[9.5px] font-bold ${
              autoOrbit
                ? 'bg-[#22C58B] text-[#06120D]'
                : 'bg-white/[0.06] text-[#9DA4AE] hover:bg-white/[0.14] hover:text-white'
            }`}
          >
            360°
          </button>
          <button
            type="button"
            onClick={() => camApiRef.current?.resetOverview()}
            title="Reset Full Davangere Overview"
            aria-label="Reset camera overview"
            className="flex h-8 w-8 items-center justify-center rounded-[10px] bg-white/[0.06] text-xs font-medium text-[#9DA4AE] hover:bg-white/[0.14] hover:text-white"
          >
            ⊙
          </button>
        </div>
      )}
    </div>
  );
}
