'use client';

import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import {
  BUS_ROUTES,
  BUS_STOP_PASSPORTS,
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
  REAL_DAVANGERE_RAILS,
  REAL_DAVANGERE_STREETS,
  REAL_DAVANGERE_WATERS,
} from '@/data/davangereRealCity.generated';
import { DAVANGERE_LANDMARK_FOOTPRINTS } from '@/data/davangereLandmarkPolygons.generated';
import {
  buildBatchedRealOsmBuildings,
  buildExactDistrictStadium,
  buildGisAuditOverlayGroup,
  buildRealOsmParksLayer,
  createExtrudedOsmPolygonGeometry,
  createOsmPolygonOutline,
} from '@/domain/davangere3DArchitecture';
import { haversineMeters } from '@/domain/busProvider';
import {
  CorridorClearanceIndex,
  computeSafeVehicleSpeedFactor,
  keepPointOutsideLakes,
  projectLngLat2D,
  unproject2DToLngLat,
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
import {
  DAVANGERE_CCTV_NODES,
  type CctvNodeAlertState,
  type DavangereCctvNode,
} from '@/data/davangereCctvNodes';
import type {
  LiveOverheadAircraft,
  TacticalOpticalMode,
} from '@/domain/godsEyeIntel';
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
  /** When set, ONLY buses matching these route IDs remain visible in the 3D simulator */
  filteredBusRouteIds?: string[] | null;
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
  selectedLandmarkId?: string | null;
  gisAuditOverlay?: boolean;
  onToggleGisAuditOverlay?: (next: boolean) => void;
  topDownViewSeq?: number;
  watchPlace?: { coordinate: LngLat; label: string; radiusMeters: number } | null;
  focusTarget: ThreeWorldFocusTarget | null;
  minimalHud?: boolean;
  embedded?: boolean;
  allowWheelZoom?: boolean;
  dropPinMode?: boolean;
  droppedPinCoord?: LngLat | null;
  onMapClickCoordinate?: (coord: LngLat) => void;
  showBusStops?: boolean;
  selectedBusStopId?: string | null;
  onSelectBusStop?: (stopId: string) => void;
  showRoadDefects?: boolean;
  roadDefectPins?: Array<{ id: string; title: string; coordinate: LngLat; isCritical?: boolean }>;
  /** Working 3D Smart CCTV Poles + sweeping FOV vision cones inside the 3D City Simulator */
  cctvNodes?: DavangereCctvNode[];
  cctvAlertStates?: Record<string, CctvNodeAlertState>;
  showCctvPoles?: boolean;
  onSelectCctvNode?: (nodeId: string) => void;
  /** God's-Eye-View Tactical Optical Mode (STD / OPS / NVG / FLIR) */
  opticalMode?: TacticalOpticalMode;
  /** Real live ADS-B overhead aircraft around Davangere/Karnataka from /api/live-intel */
  liveAircraft?: LiveOverheadAircraft[];
  showAirspace?: boolean;
  zoomInSeq?: number;
  zoomOutSeq?: number;
  onSelectBus: (busId: string) => void;
  onSelectAmbulance: (ambulanceId: string) => void;
  onSelectWasteVehicle?: (vehicleId: string) => void;
  onSelectLandmark?: (landmarkId: string) => void;
  onChangeViewMode: (mode: SimViewMode) => void;
  onRequestLocateMe: () => void;
  onFrontBusUpdate: (sighting: FrontBusSighting | null) => void;
  onTelemetryUpdate: (telemetry: LiveSimTelemetry, ambProgress: number) => void;
  onAmbulancePositionsUpdate?: (positions: Record<string, LngLat>) => void;
  onBusPositionsUpdate?: (positions: Record<string, LngLat>) => void;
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
  centerCoord: LngLat = DAVANGERE_CENTER,
  transparentBg = false,
  startDelayMs = 0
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
  if (transparentBg) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
  } else {
    ctx.fillStyle = '#4B5546';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = Math.min(4, Math.max(1, maxAnisotropy));
  // Disable repeated mipmap regeneration on dynamic tile canvas to prevent startup GPU stalls
  texture.generateMipmaps = false;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;

  let disposed = false;
  let flushTimer: ReturnType<typeof setTimeout> | null = null;
  let startTimer: ReturnType<typeof setTimeout> | null = null;
  const activeImages: HTMLImageElement[] = [];

  const scheduleTextureFlush = () => {
    if (disposed || flushTimer !== null) return;
    flushTimer = setTimeout(() => {
      flushTimer = null;
      if (!disposed) texture.needsUpdate = true;
    }, 280);
  };

  const beginLoadingTiles = () => {
    if (disposed) return;
    for (let gx = 0; gx < gridCount; gx += 1) {
      for (let gy = 0; gy < gridCount; gy += 1) {
        const tx = txMin + gx;
        const ty = tyMin + gy;
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.decoding = 'async';
        img.onload = () => {
          if (disposed) return;
          ctx.drawImage(img, gx * tilePx, gy * tilePx, tilePx, tilePx);
          scheduleTextureFlush();
        };
        img.src = `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${zoom}/${ty}/${tx}`;
        activeImages.push(img);
      }
    }
  };

  if (startDelayMs > 0) {
    startTimer = setTimeout(beginLoadingTiles, startDelayMs);
  } else {
    beginLoadingTiles();
  }

  // Exact conformal EPSG:3857 ground-metric plane bounds (0.000m alignment with all 3D roads & buildings!)
  const bounds = getWebMercatorTileGridWorldBounds(zoom, txMin, txMax, tyMin, tyMax);

  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(bounds.width, bounds.depth),
    new THREE.MeshStandardMaterial({
      map: texture,
      roughness: 0.94,
      metalness: 0.0,
      transparent: transparentBg,
      depthWrite: false,
    })
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(bounds.centerX, yPos, bounds.centerZ);

  const cancelLoads = () => {
    disposed = true;
    if (flushTimer !== null) {
      clearTimeout(flushTimer);
      flushTimer = null;
    }
    if (startTimer !== null) {
      clearTimeout(startTimer);
      startTimer = null;
    }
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
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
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
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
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
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  return tex;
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
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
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
  addJointCaps = true,
  edgeLineHex?: number
): THREE.Group {
  const grp = new THREE.Group();
  const pts: THREE.Vector3[] = [];
  for (const p of rawPoints) {
    if (pts.length === 0 || pts[pts.length - 1]!.distanceTo(p) >= 0.6) {
      pts.push(p);
    }
  }
  if (rawPoints.length >= 2 && pts[pts.length - 1]!.distanceTo(rawPoints[rawPoints.length - 1]!) > 0.3) {
    pts.push(rawPoints[rawPoints.length - 1]!);
  }
  if (pts.length < 2) return grp;

  const positions: number[] = [];
  const indices: number[] = [];
  const leftEdgePts: THREE.Vector3[] = [];
  const rightEdgePts: THREE.Vector3[] = [];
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
    if (edgeLineHex !== undefined) {
      leftEdgePts.push(new THREE.Vector3(l.x, curr.y + yOffset + 0.015, l.z));
      rightEdgePts.push(new THREE.Vector3(r.x, curr.y + yOffset + 0.015, r.z));
    }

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
    roughness: 0.9,
    metalness: 0.04,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  const roadMesh = new THREE.Mesh(geo, mat);
  roadMesh.renderOrder = renderOrder;
  grp.add(roadMesh);

  if (edgeLineHex !== undefined && leftEdgePts.length >= 2) {
    const edgeMat = new THREE.LineBasicMaterial({
      color: edgeLineHex,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    });
    const leftLine = new THREE.Line(new THREE.BufferGeometry().setFromPoints(leftEdgePts), edgeMat);
    const rightLine = new THREE.Line(new THREE.BufferGeometry().setFromPoints(rightEdgePts), edgeMat);
    leftLine.renderOrder = renderOrder + 1;
    rightLine.renderOrder = renderOrder + 1;
    grp.add(leftLine, rightLine);
  }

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

/** Crisp Blue Teardrop Bus Stop Pin matching the reference 3D City View (high-DPI canvas sprite) */
function createBusTeardropPinSprite(stopName: string, stopId: string) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 256);

  // Subtle ground shadow glow
  const grd = ctx.createRadialGradient(128, 226, 4, 128, 226, 36);
  grd.addColorStop(0, 'rgba(37, 99, 235, 0.55)');
  grd.addColorStop(1, 'rgba(37, 99, 235, 0)');
  ctx.fillStyle = grd;
  ctx.beginPath();
  ctx.arc(128, 226, 36, 0, Math.PI * 2);
  ctx.fill();

  // Blue teardrop pin body with crisp white border
  ctx.beginPath();
  ctx.moveTo(128, 224);
  ctx.bezierCurveTo(96, 174, 58, 134, 58, 94);
  ctx.arc(128, 94, 70, Math.PI, 0, false);
  ctx.bezierCurveTo(198, 134, 160, 174, 128, 224);
  ctx.closePath();
  const pinGrad = ctx.createLinearGradient(128, 24, 128, 224);
  pinGrad.addColorStop(0, '#38BDF8');
  pinGrad.addColorStop(0.55, '#2563EB');
  pinGrad.addColorStop(1, '#1D4ED8');
  ctx.fillStyle = pinGrad;
  ctx.fill();
  ctx.lineWidth = 8;
  ctx.strokeStyle = '#FFFFFF';
  ctx.stroke();

  // Crisp white bus glyph inside teardrop
  ctx.fillStyle = '#FFFFFF';
  drawRoundedRect(ctx, 94, 56, 68, 66, 14);
  ctx.fill();
  ctx.fillStyle = '#1D4ED8';
  drawRoundedRect(ctx, 102, 66, 52, 28, 6);
  ctx.fill();
  ctx.fillStyle = '#1D4ED8';
  ctx.beginPath();
  ctx.arc(108, 108, 6, 0, Math.PI * 2);
  ctx.arc(148, 108, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  drawRoundedRect(ctx, 102, 122, 12, 10, 4);
  ctx.fill();
  drawRoundedRect(ctx, 142, 122, 12, 10, 4);
  ctx.fill();

  // Compact readable dark frosted stop tag at very top
  const shortName = stopName.length > 18 ? `${stopName.slice(0, 16)}…` : stopName;
  ctx.font = '700 22px Inter, system-ui, sans-serif';
  const tw = Math.min(244, ctx.measureText(shortName).width + 22);
  ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
  drawRoundedRect(ctx, (256 - tw) / 2, 0, tw, 30, 10);
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(147, 197, 253, 0.65)';
  ctx.stroke();
  ctx.fillStyle = '#F8FAFC';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(shortName, 128, 15);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false })
  );
  sprite.scale.set(5.4, 5.4, 1);
  sprite.renderOrder = 22;
  sprite.userData.busStopId = stopId;
  return sprite;
}

/** Crisp Red '+' Hospital Teardrop Pin + Dark Distance Card matching the reference screenshot */
function createHospitalDistancePinSprite(name: string, distKm: string, landmarkId: string) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 192;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 512, 192);

  // Dark glass info pill on right
  ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
  drawRoundedRect(ctx, 118, 22, 376, 98, 22);
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.stroke();

  const shortTitle = name.length > 22 ? `${name.slice(0, 20)}…` : name;
  ctx.fillStyle = '#F8FAFC';
  ctx.font = '700 30px Inter, system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(shortTitle, 162, 56);

  ctx.fillStyle = '#CBD5E1';
  ctx.font = '500 24px Inter, system-ui, sans-serif';
  ctx.fillText(distKm, 162, 94);

  // Bold red teardrop '+' pin on left
  ctx.beginPath();
  ctx.moveTo(92, 184);
  ctx.bezierCurveTo(64, 144, 34, 112, 34, 74);
  ctx.arc(92, 74, 58, Math.PI, 0, false);
  ctx.bezierCurveTo(150, 112, 120, 144, 92, 184);
  ctx.closePath();
  ctx.fillStyle = '#EF4444';
  ctx.fill();
  ctx.lineWidth = 7;
  ctx.strokeStyle = '#FFFFFF';
  ctx.stroke();

  // White medical cross
  ctx.fillStyle = '#FFFFFF';
  drawRoundedRect(ctx, 82, 46, 20, 56, 4);
  ctx.fill();
  drawRoundedRect(ctx, 64, 64, 56, 20, 4);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false })
  );
  sprite.scale.set(16.8, 6.3, 1);
  sprite.renderOrder = 25;
  sprite.userData.landmarkId = landmarkId;
  return sprite;
}

/** Architectural 3D Davangere Bus Shelter (roof canopy, columns, bench, glass back wall, sign pole + teardrop pin) */
function create3DBusStopShelter(stopId: string, stopName: string) {
  const grp = new THREE.Group();
  grp.userData.busStopId = stopId;

  const padMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.85 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.35, metalness: 0.7 });
  const canopyMat = new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.32, metalness: 0.25 });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x93c5fd,
    roughness: 0.12,
    metalness: 0.45,
    transparent: true,
    opacity: 0.55,
  });
  const benchMat = new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.65 });

  // Concrete boarding plinth
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.14, 1.3), padMat);
  plinth.position.y = 0.07;
  plinth.userData.busStopId = stopId;
  grp.add(plinth);

  // Twin steel shelter columns
  for (const sx of [-1.05, 1.05]) {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.35, 8), steelMat);
    col.position.set(sx, 0.78, -0.35);
    col.userData.busStopId = stopId;
    grp.add(col);
  }

  // Tinted glass rear wind-screen + passenger bench
  const backGlass = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.95, 0.06), glassMat);
  backGlass.position.set(0, 0.72, -0.36);
  backGlass.userData.busStopId = stopId;
  const bench = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.12, 0.38), benchMat);
  bench.position.set(0, 0.36, -0.14);
  bench.userData.busStopId = stopId;
  grp.add(backGlass, bench);

  // Angled architectural blue shelter roof canopy
  const roof = new THREE.Mesh(new THREE.BoxGeometry(2.75, 0.1, 1.32), canopyMat);
  roof.position.set(0, 1.48, 0.02);
  roof.rotation.x = 0.08;
  roof.userData.busStopId = stopId;
  grp.add(roof);

  // Side illuminated bus-stop totem pole
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 1.9, 8), steelMat);
  pole.position.set(1.52, 0.95, 0.12);
  const signHead = new THREE.Mesh(
    new THREE.BoxGeometry(0.42, 0.42, 0.09),
    new THREE.MeshBasicMaterial({ color: 0x2563eb })
  );
  signHead.position.set(1.52, 1.82, 0.12);
  signHead.userData.busStopId = stopId;
  grp.add(pole, signHead);

  // Crisp floating blue teardrop bus pin directly above the shelter
  const pin = createBusTeardropPinSprite(stopName, stopId);
  pin.position.set(0, 4.9, 0);
  grp.add(pin);

  return { group: grp, pin };
}

/** Proportional, Enlarged Royal-Blue & White Davangere City Bus matching the reference 3D City View */
function createDetailed3DBus(regPlate: string, routeBadge: string, busId: string) {
  const group = new THREE.Group();
  group.userData.busId = busId;

  const bodyMat = new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.3, metalness: 0.22 });
  const lower = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.84, 4.15), bodyMat);
  lower.position.y = 0.68;
  lower.userData.busId = busId;
  group.add(lower);

  const stripeMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35 });
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.18, 4.12), stripeMat);
  stripe.position.y = 0.88;
  group.add(stripe);

  const glassMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.12, metalness: 0.82 });
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.68, 3.88), glassMat);
  cabin.position.y = 1.38;
  cabin.userData.busId = busId;
  group.add(cabin);

  const roof = new THREE.Mesh(new THREE.BoxGeometry(1.46, 0.16, 4.02), new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.32 }));
  roof.position.y = 1.76;
  group.add(roof);

  const ac = new THREE.Mesh(
    new THREE.BoxGeometry(0.9, 0.2, 1.65),
    new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.45 })
  );
  ac.position.set(0, 1.94, -0.1);
  group.add(ac);

  const led = new THREE.Mesh(
    new THREE.BoxGeometry(1.12, 0.22, 0.08),
    new THREE.MeshBasicMaterial({ color: 0xfde047 })
  );
  led.position.set(0, 1.56, 2.02);
  group.add(led);

  const wheelGeo = new THREE.CylinderGeometry(0.35, 0.35, 0.26, 12);
  wheelGeo.rotateZ(Math.PI / 2);
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.85 });
  for (const [wx, wz] of [[-0.72, 1.25], [0.72, 1.25], [-0.72, -1.25], [0.72, -1.25]] as Array<[number, number]>) {
    const w = new THREE.Mesh(wheelGeo, wheelMat);
    w.position.set(wx, 0.35, wz);
    group.add(w);
  }

  const hlMat = new THREE.MeshBasicMaterial({ color: 0xfef9c3 });
  const hlL = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.18, 0.08), hlMat);
  hlL.position.set(-0.48, 0.58, 2.1);
  const hlR = hlL.clone();
  hlR.position.x = 0.48;
  group.add(hlL, hlR);

  const brakeMat = new THREE.MeshBasicMaterial({ color: 0x991b1b });
  const bl = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.18, 0.08), brakeMat);
  bl.position.set(0, 0.58, -2.1);
  group.add(bl);

  const labelSprite = createLabelSprite(
    `${routeBadge} · ${regPlate}`,
    'rgba(15, 23, 42, 0.9)',
    '#60A5FA',
    '#F8FAFC',
    9.2,
    2.0
  );
  labelSprite.position.set(0, 3.8, 0);
  labelSprite.userData.busId = busId;
  group.add(labelSprite);
  // Modestly enlarged, crystal-clear blue city bus matching the reference screenshot
  group.scale.setScalar(1.24);

  return { group, bodyMat, brakeMat };
}

/** Proportional, Detailed 3D Ambulance with Overhead Emergency Spotlight (Clickable — Direct Unit Call + Engaged/Empty!) */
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

  // Overhead Mini Emergency Spotlight Cone + Glowing Beacon Orb + Asphalt Spotlight Pool!
  const spotColor = isEngaged ? 0xf87171 : 0x34d399;
  const spotConeMat = new THREE.MeshBasicMaterial({
    color: spotColor,
    transparent: true,
    opacity: isEngaged ? 0.26 : 0.18,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const spotCone = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 2.25, 4.9, 18, 1, true), spotConeMat);
  spotCone.position.set(0, 2.65, 0.1);
  spotCone.renderOrder = 16;

  const spotOrbMat = new THREE.MeshBasicMaterial({ color: isEngaged ? 0xff4d4f : 0x34d399 });
  const spotOrb = new THREE.Mesh(new THREE.SphereGeometry(0.32, 14, 12), spotOrbMat);
  spotOrb.position.set(0, 5.1, 0.1);
  spotOrb.userData.ambulanceId = ambulanceId;

  const spotPoolMat = new THREE.MeshBasicMaterial({
    color: spotColor,
    transparent: true,
    opacity: isEngaged ? 0.34 : 0.22,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const spotPool = new THREE.Mesh(new THREE.CircleGeometry(2.15, 22), spotPoolMat);
  spotPool.rotation.x = -Math.PI / 2;
  spotPool.position.set(0, 0.08, 0.05);
  spotPool.renderOrder = 11;
  group.add(spotCone, spotOrb, spotPool);

  const tag = createLabelSprite(
    isEngaged ? `AMB ${regPlate} · ENGAGED` : `AMB ${regPlate} · EMPTY`,
    isEngaged ? 'rgba(220, 38, 38, 0.94)' : 'rgba(5, 150, 105, 0.94)',
    '#FFFFFF',
    '#FFFFFF',
    10.4,
    2.2
  );
  tag.position.set(0, 6.2, 0);
  tag.userData.ambulanceId = ambulanceId;
  group.add(tag);
  // Crisp enlarged 108 ambulance clearly visible from aerial & street camera angles
  group.scale.setScalar(1.26);

  return { group, redSirenMat, blueSirenMat, spotConeMat, spotOrbMat, spotPoolMat };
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
    color: isTipper ? 0x10b981 : 0x0284c7,
    roughness: 0.34,
  });
  const wetBinMat = new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.38 });
  const dryBinMat = new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.38 });
  const beaconMat = new THREE.MeshBasicMaterial({ color: isTipper ? 0x34d399 : 0x38bdf8 });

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
    isTipper ? `TIPPER ${regPlate}` : `COMPACTOR ${regPlate}`,
    isTipper ? 'rgba(5, 150, 105, 0.96)' : 'rgba(2, 132, 199, 0.96)',
    isTipper ? '#D1FAE5' : '#E0F2FE',
    '#FFFFFF',
    10.2,
    2.2
  );
  tag.position.set(0, 4.1, 0);
  tag.userData.wasteVehicleId = vehicleId;
  group.add(tag);

  group.scale.setScalar(isTipper ? 1.24 : 1.32);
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
  train.scale.setScalar(0.62);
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

  const [localGisAudit, setLocalGisAudit] = useState<boolean>(false);
  const gisAuditEffective = props.gisAuditOverlay ?? localGisAudit;
  const gisAuditRef = useRef<boolean>(gisAuditEffective);
  gisAuditRef.current = gisAuditEffective;

  const [isTopDown, setIsTopDown] = useState<boolean>(false);

  const camFlightRef = useRef<{ target: THREE.Vector3; camPos: THREE.Vector3; frames: number } | null>(null);
  const camApiRef = useRef<{
    zoom: (factor: number) => void;
    rotate: (angleRad: number) => void;
    toggleTopDown: () => void;
    enterTopDown: () => void;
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
      const maxAniso = Math.min(4, renderer.capabilities.getMaxAnisotropy());
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.25));
      renderer.setSize(initW, initH);
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.06;
      container.appendChild(renderer.domElement);

      const scene = new THREE.Scene();
      scene.background = new THREE.Color(0x9ecbf0);
      // ZERO fog blur in Daylight mode — crystal clear top-to-bottom sharp city visibility!
      const fog = new THREE.FogExp2(0xc4dff5, 0.00018);
      scene.fog = null;

      const camera = new THREE.PerspectiveCamera(44, initW / initH, 1.2, 2800);
      camera.position.set(124, 68, 54);

      const controls = new OrbitControls(camera, renderer.domElement);
      controls.enableDamping = true;
      controls.dampingFactor = 0.08;
      controls.enableRotate = true;
      controls.enableZoom = propsRef.current.allowWheelZoom ?? true;
      controls.enablePan = true;
      controls.screenSpacePanning = false;
      controls.zoomSpeed = 1.45;
      controls.rotateSpeed = 0.9;
      controls.maxPolarAngle = Math.PI / 2.04;
      controls.minDistance = 8;
      controls.maxDistance = 620;
      controls.target.set(60, 1.5, -36);
      controls.update();

      // Immediately release any camera flight when user interacts (zero fighting on zoom/drag!)
      const onControlStart = () => {
        camFlightRef.current = null;
        setIsTopDown(false);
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
          setIsTopDown(false);
          const offset = camera.position.clone().sub(controls.target);
          offset.applyAxisAngle(new THREE.Vector3(0, 1, 0), angleRad);
          camera.position.copy(controls.target).add(offset);
          controls.update();
        },
        toggleTopDown: () => {
          setAutoOrbit(false);
          setIsTopDown((prev) => {
            const next = !prev;
            const curDist = Math.max(28, Math.min(240, camera.position.distanceTo(controls.target)));
            if (next) {
              // True North-Up Nadir Top-Down Verification View (90° straight down!)
              camFlightRef.current = {
                target: new THREE.Vector3(controls.target.x, 0, controls.target.z),
                camPos: new THREE.Vector3(controls.target.x, curDist, controls.target.z + 0.08),
                frames: 26,
              };
            } else {
              camFlightRef.current = {
                target: new THREE.Vector3(controls.target.x, 1.5, controls.target.z),
                camPos: new THREE.Vector3(
                  controls.target.x + curDist * 0.55,
                  curDist * 0.58,
                  controls.target.z + curDist * 0.62
                ),
                frames: 26,
              };
            }
            return next;
          });
        },
        enterTopDown: () => {
          setAutoOrbit(false);
          setIsTopDown(true);
          const curDist = Math.max(28, Math.min(240, camera.position.distanceTo(controls.target)));
          camFlightRef.current = {
            target: new THREE.Vector3(controls.target.x, 0, controls.target.z),
            camPos: new THREE.Vector3(controls.target.x, curDist, controls.target.z + 0.08),
            frames: 26,
          };
        },
        resetOverview: () => {
          setAutoOrbit(false);
          setIsTopDown(false);
          camFlightRef.current = {
            target: new THREE.Vector3(60, 1.5, -36),
            camPos: new THREE.Vector3(124, 68, 54),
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

      // 1. COMPLETE COVERAGE EPSG:3857 SATELLITE PYRAMID (z=15 full city incl. JIT/Jain Temple + transparent z=17/18 HD tiers!)
      const outerGround = new THREE.Mesh(
        new THREE.PlaneGeometry(3600, 3600),
        new THREE.MeshStandardMaterial({ color: 0x4b5546, roughness: 0.96, depthWrite: false })
      );
      outerGround.rotation.x = -Math.PI / 2;
      outerGround.position.y = 0.0;
      outerGround.renderOrder = 0;
      scene.add(outerGround);

      const satOuter = buildSatelliteTilePlane(15, 2, 0.0, maxAniso, [75.915, 14.453], false, 0);
      satOuter.mesh.renderOrder = 1;
      const satMidHD = buildSatelliteTilePlane(17, 2, 0.0, maxAniso, [75.915, 14.456], true, 900);
      satMidHD.mesh.renderOrder = 2;
      const satUltraCore = buildSatelliteTilePlane(18, 1, 0.0, maxAniso, [75.918, 14.458], true, 2000);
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
        return new THREE.Vector3(w.x, 0.14, w.z);
      });
      const cityOuterLine = new THREE.LineLoop(
        new THREE.BufferGeometry().setFromPoints(cityBorderPts),
        new THREE.LineBasicMaterial({ color: 0x0284c7, transparent: true, opacity: 0.65 })
      );
      cityOuterLine.renderOrder = 5;
      scene.add(cityOuterLine);

      // 2. ALL 7 REAL OSM WATER POLYGONS + 37 REAL OSM PARKS & SPORTS GROUNDS (EXACT SHORELINE ALIGNMENT!)
      const waterPolys2D: Vec2[][] = REAL_DAVANGERE_WATERS.filter((p) => p.length >= 4).map((poly) =>
        poly.map((c) => projectLngLat2D(c))
      );

      const waterMat = new THREE.MeshStandardMaterial({
        color: 0x0b6591,
        transparent: true,
        opacity: 0.62,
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

      // Subtle natural OSM parks & recreation grounds (zero opacity washout)
      scene.add(buildRealOsmParksLayer());

      // Exact OSM Lake Anchors (Kundavada Lake way/132997457 & TV Station Kere way/127993863)
      const kundavadaCenter = projectToWorld([75.89000, 14.45546]);
      const tvLakePos = projectToWorld([75.92940, 14.43257]);

      // 3. CORRIDOR CLEARANCE INDEX + REAL OSM RAILWAYS + LHB TRAIN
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
          0.65
        );
        if (pts3.length > mainRailPts.length) {
          mainRailPts.length = 0;
          mainRailPts.push(...pts3);
        }
        const railGrp = buildCleanAsphaltRoad(pts3, 0.72, 0x57534e, 0.04, 5, false);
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

      // 4. REALISTIC TRUE-SCALE CHARCOAL ASPHALT ROAD NETWORK (15m bus arterials, 9m city streets, zero 30m chord-cutting!)
      const stripedDashCells = new Set<string>();
      const dashMatrices: THREE.Matrix4[] = [];
      const dashDummy = new THREE.Object3D();
      const routeCurves: THREE.CatmullRomCurve3[] = [];
      const roadSamples: RoadSample2D[] = [];
      // Verified OSM PB Road - Railway Overbridge crossing coordinate & exact diagonal bearing (-0.74 rad)
      const robCenter = projectToWorld([75.92309, 14.46745]);
      const ROB_BRIDGE_RADIUS = 8.5; // ~85m realistic approach ramp
      const ROB_DECK_HEIGHT = 0.72; // ~7.2m realistic Indian ROB clearance

      for (let rIdx = 0; rIdx < BUS_ROUTES.length; rIdx += 1) {
        const route = BUS_ROUTES[rIdx]!;
        const rawPts: THREE.Vector3[] = [];
        for (let idx = 0; idx < route.coordinates.length; idx += 1) {
          const c = route.coordinates[idx]!;
          const safe = keepPointOutsideLakes(projectLngLat2D(c), waterPolys2D, 0.8);
          const p = new THREE.Vector3(safe.x, 0, safe.z);
          if (rawPts.length > 0 && rawPts[rawPts.length - 1]!.distanceToSquared(p) < 0.02) continue;
          const distRob = Math.hypot(p.x - robCenter.x, p.z - robCenter.z);
          if (distRob < ROB_BRIDGE_RADIUS) {
            p.y = Math.cos((distRob / ROB_BRIDGE_RADIUS) * (Math.PI / 2)) * ROB_DECK_HEIGHT;
          }
          rawPts.push(p);
        }
        const pts3 = rawPts.length >= 2 ? rawPts : route.coordinates.map((c) => projectToWorld(c));

        const curve = new THREE.CatmullRomCurve3(pts3, false, 'centripetal', 0.3);
        routeCurves.push(curve);
        const sampleCount = Math.min(420, Math.max(180, Math.round(curve.getLength() * 0.9)));
        const sampled = curve.getPoints(sampleCount).map((pt) => {
          const safe = keepPointOutsideLakes({ x: pt.x, z: pt.z }, waterPolys2D, 0.7);
          return new THREE.Vector3(safe.x, pt.y, safe.z);
        });
        clearanceIndex.addPolyline(
          sampled.map((p) => ({ x: p.x, z: p.z })),
          1.0
        );

        for (let i = 0; i < sampled.length; i += 3) {
          const t = i / (sampled.length - 1);
          const tan = curve.getTangent(t).normalize();
          const pt = sampled[i]!;
          roadSamples.push({ x: pt.x, y: pt.y, z: pt.z, tx: tan.x, tz: tan.z, rIdx, t });
        }

        // Expanded 23.5m (2.35 world units) high-contrast arterial carriageway with bright white shoulder lane lines so buses & ambulances pop cleanly!
        scene.add(buildCleanAsphaltRoad(sampled, 2.35, 0x22272f, 0.06, 7, true, 0xe2e8f0));

        // Crisp deduplicated amber-yellow dashed center lane divider
        for (let i = 0; i < sampled.length - 1; i += 2) {
          const a = sampled[i]!;
          const b = sampled[i + 1]!;
          const mx = (a.x + b.x) * 0.5;
          const my = (a.y + b.y) * 0.5;
          const mz = (a.z + b.z) * 0.5;
          const cellKey = `${Math.round(mx / 1.8)},${Math.round(mz / 1.8)}`;
          if (stripedDashCells.has(cellKey)) continue;
          stripedDashCells.add(cellKey);

          const segLen = Math.hypot(b.x - a.x, b.z - a.z);
          if (segLen < 0.4) continue;
          const yaw = Math.atan2(b.x - a.x, b.z - a.z);
          dashDummy.position.set(mx, my + 0.088, mz);
          dashDummy.rotation.set(0, yaw, 0);
          dashDummy.scale.set(0.16, 1, Math.min(1.05, segLen * 0.56));
          dashDummy.updateMatrix();
          dashMatrices.push(dashDummy.matrix.clone());
        }
      }

      if (dashMatrices.length > 0) {
        const dashGeo = new THREE.PlaneGeometry(1, 1);
        dashGeo.rotateX(-Math.PI / 2);
        const dashMat = new THREE.MeshBasicMaterial({
          color: 0xfbbf24,
          transparent: true,
          opacity: 0.92,
          depthWrite: false,
        });
        const dashInst = new THREE.InstancedMesh(dashGeo, dashMat, dashMatrices.length);
        for (let i = 0; i < dashMatrices.length; i += 1) dashInst.setMatrixAt(i, dashMatrices[i]!);
        dashInst.instanceMatrix.needsUpdate = true;
        dashInst.renderOrder = 8;
        scene.add(dashInst);
      }

      // All 270 real OSM Davangere Atlas arterial & neighborhood streets rendered clearly at 14.5m with crisp slate-white curb trim!
      for (const street of REAL_DAVANGERE_STREETS) {
        if (street.length < 2) continue;
        const pts3 = street.map((c) => {
          const safe = keepPointOutsideLakes(projectLngLat2D(c), waterPolys2D, 0.6);
          return new THREE.Vector3(safe.x, 0, safe.z);
        });
        clearanceIndex.addPolyline(
          pts3.map((p) => ({ x: p.x, z: p.z })),
          0.8
        );
        scene.add(buildCleanAsphaltRoad(pts3, 1.45, 0x2f3640, 0.045, 6, false, 0x94a3b8));
      }

      // Realistic PB Road Railway Overbridge Piers & Parapets aligned along actual PB Road crossing bearing!
      const robGroup = new THREE.Group();
      robGroup.position.set(robCenter.x, 0, robCenter.z);
      robGroup.rotation.y = -0.74;
      const flyoverPiersMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.75 });
      const flyoverBlueMat = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.45 });
      for (const offset of [-4.5, -2.2, 0, 2.2, 4.5]) {
        const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, ROB_DECK_HEIGHT, 10), flyoverPiersMat);
        pillar.position.set(offset, ROB_DECK_HEIGHT * 0.5, 0);
        robGroup.add(pillar);
      }
      const flyRailL = new THREE.Mesh(new THREE.BoxGeometry(11.0, 0.16, 0.12), flyoverBlueMat);
      flyRailL.position.set(0, ROB_DECK_HEIGHT + 0.12, -0.82);
      const flyRailR = flyRailL.clone();
      flyRailR.position.z = 0.82;
      robGroup.add(flyRailL, flyRailR);
      scene.add(robGroup);

      const ambCurvePts = EMERGENCY_GREENWAVE_ROUTE.map((c) => {
        const safe = keepPointOutsideLakes(projectLngLat2D(c), waterPolys2D, 0.8);
        const p = new THREE.Vector3(safe.x, 0, safe.z);
        const d = Math.hypot(p.x - robCenter.x, p.z - robCenter.z);
        if (d < ROB_BRIDGE_RADIUS) {
          p.y = Math.cos((d / ROB_BRIDGE_RADIUS) * (Math.PI / 2)) * ROB_DECK_HEIGHT;
        }
        return p;
      });
      const ambMainCurve = new THREE.CatmullRomCurve3(ambCurvePts, false, 'centripetal', 0.3);
      clearanceIndex.addPolyline(
        ambMainCurve.getPoints(90).map((p) => ({ x: p.x, z: p.z })),
        1.0
      );

      // 5. GEOGRAPHICALLY EXACT DAVANGERE 3D LANDMARKS (0.000m ANCHOR DRIFT — ZERO FAKE RELOCATION!)
      //    Every urban landmark anchors strictly at its verified OSM coordinate and fits its real OSM footprint!
      const landmarkWorldPositions = new Map<string, THREE.Vector3>();
      const dosaSteamPuffs: THREE.Mesh[] = [];
      const hospitalGroups: THREE.Object3D[] = [];

      const anchorExactLandmark = (landmarkId: string): THREE.Vector3 => {
        const catalogLm = DAVANGERE_LANDMARKS.find((item) => item.id === landmarkId);
        const targetCoord = catalogLm ? catalogLm.coordinate : DAVANGERE_CENTER;
        const exact = projectLngLat2D(targetCoord);
        const vec = new THREE.Vector3(exact.x, 0.02, exact.z);
        landmarkWorldPositions.set(landmarkId, vec);
        return vec;
      };

      const attachLandmarkLabel = (
        landmarkId: string,
        text: string,
        bgColor: string,
        borderColor: string,
        pos: THREE.Vector3,
        yHeight: number,
        scaleX = 11.5,
        scaleY = 2.1
      ) => {
        const lbl = createLabelSprite(text, bgColor, borderColor, '#F2F4F6', scaleX * 0.56, scaleY * 0.56);
        lbl.position.set(pos.x, Math.max(2.8, yHeight), pos.z);
        lbl.userData.landmarkId = landmarkId;
        scene.add(lbl);
      };

      const tagLandmarkInteractive = (group: THREE.Group, landmarkId: string) => {
        group.userData.landmarkId = landmarkId;
        group.traverse((obj) => {
          obj.userData.landmarkId = landmarkId;
        });
      };

      const palaceWhite = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.42 });
      const dcColonnadeMat = new THREE.MeshStandardMaterial({
        map: createColonnadeFacadeTexture('#F8FAFC', '#CBD5E1'),
        roughness: 0.44,
      });
      const stnColonnadeMat = new THREE.MeshStandardMaterial({
        map: createColonnadeFacadeTexture('#E7D8C1', '#B89F7D'),
        roughness: 0.58,
      });
      const hospColonnadeMat = new THREE.MeshStandardMaterial({
        map: createColonnadeFacadeTexture('#F1F5F9', '#94A3B8'),
        roughness: 0.46,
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
      const ssMallMat = new THREE.MeshStandardMaterial({
        map: createSSMallFacadeTexture(),
        roughness: 0.45,
      });
      const ubdtWallMat = new THREE.MeshStandardMaterial({
        map: createColonnadeFacadeTexture('#D97757', '#FDE68A'),
        roughness: 0.6,
      });
      const sandstoneMat = new THREE.MeshStandardMaterial({ color: 0xe7d8c1, roughness: 0.58 });
      const creamMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.55 });
      const terracottaMat = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.68 });
      const goldMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.3, metalness: 0.42 });
      const turqMat = new THREE.MeshStandardMaterial({ color: 0x06b6d4, roughness: 0.42 });
      const maroonMat = new THREE.MeshStandardMaterial({ color: 0x7f1d1d, roughness: 0.48 });
      const royalBlueMat = new THREE.MeshStandardMaterial({ color: 0x1e40af, roughness: 0.42 });
      const slateRoofMat = new THREE.MeshStandardMaterial({ color: 0xd8dee6, roughness: 0.82 });
      const clockDialMat = new THREE.MeshBasicMaterial({ map: createClockDialTexture() });
      const flagTex = createIndianFlagTexture();

      // Helper: Extrude an exact OSM polygon landmark with realistic roof + wall materials & crisp roofline outline
      const addExtrudedLandmarkFootprint = (
        grp: THREE.Group,
        ring: LngLat[],
        anchor: { x: number; z: number },
        heightUnits: number,
        wallMat: THREE.Material,
        roofMat: THREE.Material = slateRoofMat,
        outlineHex = 0x1e293b
      ) => {
        const geo = createExtrudedOsmPolygonGeometry(ring, heightUnits, anchor);
        if (!geo) return;
        const mesh = new THREE.Mesh(geo, [roofMat, wallMat]);
        mesh.position.y = 0.02;
        grp.add(mesh);
        const outline = createOsmPolygonOutline(ring, outlineHex, heightUnits + 0.04, anchor, 0.45);
        grp.add(outline);
      };

      // (1) DISTRICT STADIUM — EXACT 18-VERTEX OSM WAY/611985719 OVAL + WAY/611985716 INNER PITCH!
      const stadPos = anchorExactLandmark('fly-stadium');
      const stadFp = DAVANGERE_LANDMARK_FOOTPRINTS['fly-stadium'];
      if (stadFp) {
        const stadGrp = buildExactDistrictStadium('fly-stadium', stadFp);
        scene.add(stadGrp);
      }
      attachLandmarkLabel('fly-stadium', 'District Stadium', 'rgba(15, 23, 42, 0.92)', '#38BDF8', stadPos, 4.4, 13, 2.5);

      // (2) DAVANGERE RAILWAY STATION — EXACT 12-VERTEX OSM WAY/176172016 (120m×29m ALONG TRACKS) + TIRANGA!
      const railStnPos = anchorExactLandmark('fly-railway');
      const railFp = DAVANGERE_LANDMARK_FOOTPRINTS['fly-railway'];
      const rsGrp = new THREE.Group();
      rsGrp.position.copy(railStnPos);
      if (railFp) {
        addExtrudedLandmarkFootprint(rsGrp, railFp.polygon, { x: railStnPos.x, z: railStnPos.z }, 1.15, stnColonnadeMat, sandstoneMat, 0x38bdf8);
        // Central station portico arch aligned to exact track bearing (angRad = 2.907)
        const portico = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.45, 1.8), palaceWhite);
        portico.position.set(0, 0.74, 0);
        portico.rotation.y = railFp.angRad;
        rsGrp.add(portico);
      }
      // Monumental Forecourt Tiranga Flagpole on south plaza side
      const flagPole = new THREE.Mesh(
        new THREE.CylinderGeometry(0.05, 0.08, 3.6, 10),
        new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.75 })
      );
      flagPole.position.set(0.4, 1.8, 2.2);
      const tirangaMesh = new THREE.Mesh(
        new THREE.PlaneGeometry(1.35, 0.85),
        new THREE.MeshBasicMaterial({ map: flagTex, side: THREE.DoubleSide })
      );
      tirangaMesh.position.set(1.08, 3.15, 2.2);
      rsGrp.add(flagPole, tirangaMesh);
      tagLandmarkInteractive(rsGrp, 'fly-railway');
      scene.add(rsGrp);
      attachLandmarkLabel('fly-railway', '🚆 Davangere Railway Station', 'rgba(13, 16, 20, 0.92)', '#22C58B', railStnPos, 4.6, 16, 2.6);

      // (3) DAVANGERE GLASS HOUSE — EXACT 17-VERTEX OSM WAY/1016039868 CONSERVATORY FOOTPRINT!
      const ghPos = anchorExactLandmark('fly-glasshouse');
      const ghFp = DAVANGERE_LANDMARK_FOOTPRINTS['fly-glasshouse'];
      const ghGrp = new THREE.Group();
      ghGrp.position.copy(ghPos);
      const emeraldGlass = new THREE.MeshStandardMaterial({
        color: 0x0f766e,
        transparent: true,
        opacity: 0.84,
        roughness: 0.14,
        metalness: 0.55,
      });
      if (ghFp) {
        addExtrudedLandmarkFootprint(ghGrp, ghFp.polygon, { x: ghPos.x, z: ghPos.z }, 0.95, emeraldGlass, emeraldGlass, 0x14b8a6);
      }
      const ghDome = new THREE.Mesh(new THREE.SphereGeometry(1.65, 22, 14, 0, Math.PI * 2, 0, Math.PI / 2), emeraldGlass);
      ghDome.position.y = 0.96;
      const ghRibs = new THREE.Mesh(
        new THREE.SphereGeometry(1.7, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2),
        new THREE.MeshBasicMaterial({ color: 0xe2e8f0, wireframe: true, transparent: true, opacity: 0.65 })
      );
      ghRibs.position.y = 0.96;
      const ghSpire = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.75, 8), goldMat);
      ghSpire.position.y = 2.95;
      ghGrp.add(ghDome, ghRibs, ghSpire);
      tagLandmarkInteractive(ghGrp, 'fly-glasshouse');
      scene.add(ghGrp);
      attachLandmarkLabel('fly-glasshouse', 'Glass House · Kundavada', 'rgba(15, 23, 42, 0.92)', '#14B8A6', ghPos, 4.2, 14, 2.5);

      // (4) BIET COLLEGE — EXACT 4 REAL OSM CAMPUS BLOCKS (ADMIN 37-VERTEX + TEXTILE + MECH + WORKSHOP)!
      const bietPos = anchorExactLandmark('fly-biet');
      const bietFp = DAVANGERE_LANDMARK_FOOTPRINTS['fly-biet'];
      const bietGrp = new THREE.Group();
      bietGrp.position.copy(bietPos);
      if (bietFp) {
        addExtrudedLandmarkFootprint(bietGrp, bietFp.polygon, { x: bietPos.x, z: bietPos.z }, 1.35, stnColonnadeMat, slateRoofMat, 0x10b981);
        for (const ex of bietFp.extras) {
          addExtrudedLandmarkFootprint(bietGrp, ex.polygon, { x: bietPos.x, z: bietPos.z }, 1.15, stnColonnadeMat, slateRoofMat, 0x10b981);
        }
      }
      const bietDome = new THREE.Mesh(new THREE.SphereGeometry(0.85, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2), terracottaMat);
      bietDome.position.set(0, 1.38, 0);
      bietGrp.add(bietDome);
      tagLandmarkInteractive(bietGrp, 'fly-biet');
      scene.add(bietGrp);
      attachLandmarkLabel('fly-biet', 'BIET College · Shamanur Rd', 'rgba(6, 78, 59, 0.94)', '#34D399', bietPos, 3.8, 15, 2.6);

      // (5) CHIGATERI GOVT DISTRICT HOSPITAL — EXACT OSM COMPOUND OUTLINE + ALIGNED MULTI-WING HOSPITAL!
      const buildCampusHospital = (
        landmarkId: string,
        label: string,
        roofHex: number
      ) => {
        const pos = anchorExactLandmark(landmarkId);
        const fp = DAVANGERE_LANDMARK_FOOTPRINTS[landmarkId];
        const grp = new THREE.Group();
        grp.position.copy(pos);
        const roofMat = new THREE.MeshStandardMaterial({ color: roofHex, roughness: 0.52 });

        if (fp && landmarkId === 'fly-ssims') {
          // SSIMS has a real 92-vertex multi-wing hospital building polygon in OSM!
          addExtrudedLandmarkFootprint(grp, fp.polygon, { x: pos.x, z: pos.z }, 1.45, hospColonnadeMat, slateRoofMat, 0xef4444);
        } else if (fp) {
          // Render crisp OSM campus boundary outline (NO opaque slab hiding satellite roads/courtyards!)
          grp.add(createOsmPolygonOutline(fp.polygon, 0xef4444, 0.12, { x: pos.x, z: pos.z }, 0.72));
          // True-to-scale H-wing hospital architecture rotated to exact OSM parcel orientation (+angRad)
          const sub = new THREE.Group();
          sub.rotation.y = fp.angRad;
          const mainW = Math.min(8.2, (fp.lenM / WORLD_METERS_PER_UNIT) * 0.56);
          const mainD = Math.min(2.6, (fp.widM / WORLD_METERS_PER_UNIT) * 0.28);
          const wingW = Math.min(2.2, mainW * 0.28);
          const wingD = Math.min(5.2, (fp.widM / WORLD_METERS_PER_UNIT) * 0.54);
          const mainBlock = new THREE.Mesh(new THREE.BoxGeometry(mainW, 1.35, mainD), hospColonnadeMat);
          mainBlock.position.set(0, 0.7, 0);
          const mainRoof = new THREE.Mesh(new THREE.BoxGeometry(mainW + 0.12, 0.14, mainD + 0.12), roofMat);
          mainRoof.position.set(0, 1.44, 0);
          const wingL = new THREE.Mesh(new THREE.BoxGeometry(wingW, 1.1, wingD), hospColonnadeMat);
          wingL.position.set(-mainW * 0.36, 0.57, 0);
          const wingR = wingL.clone();
          wingR.position.x = mainW * 0.36;
          sub.add(mainBlock, mainRoof, wingL, wingR);
          grp.add(sub);
        }

        // Rooftop Medical Red Cross helipad emblem + illuminated Hospital Spotlight Cone + Original Institutional Crest!
        const badgeDisk = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 0.08, 22), palaceWhite);
        badgeDisk.position.set(0, 1.56, 0);
        const redMat = new THREE.MeshBasicMaterial({ color: 0xdc2626 });
        const c1 = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.1, 0.34), redMat);
        c1.position.set(0, 1.6, 0);
        const c2 = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.1, 1.25), redMat);
        c2.position.set(0, 1.6, 0);
        const hospSpotlight = new THREE.Mesh(
          new THREE.CylinderGeometry(0.55, 3.6, 6.2, 20, 1, true),
          new THREE.MeshBasicMaterial({
            color: 0xf87171,
            transparent: true,
            opacity: 0.14,
            side: THREE.DoubleSide,
            depthWrite: false,
          })
        );
        hospSpotlight.position.set(0, 4.5, 0);
        hospSpotlight.renderOrder = 14;
        const hospHalo = new THREE.Mesh(
          new THREE.RingGeometry(1.3, 1.7, 28),
          new THREE.MeshBasicMaterial({
            color: 0xef4444,
            transparent: true,
            opacity: 0.65,
            side: THREE.DoubleSide,
            depthWrite: false,
          })
        );
        hospHalo.rotation.x = -Math.PI / 2;
        hospHalo.position.set(0, 1.62, 0);
        grp.add(badgeDisk, c1, c2, hospSpotlight, hospHalo);

        // Mount authentic official Hospital Logo Crest directly above the hospital roof!
        const lmEntry = DAVANGERE_LANDMARKS.find((l) => l.id === landmarkId);
        if (lmEntry?.emblem?.url) {
          const logoCanvas = document.createElement('canvas');
          logoCanvas.width = 512;
          logoCanvas.height = 256;
          const lctx = logoCanvas.getContext('2d')!;
          const drawLogoCard = (img?: HTMLImageElement) => {
            lctx.clearRect(0, 0, 512, 256);
            lctx.fillStyle = 'rgba(255, 255, 255, 0.96)';
            lctx.strokeStyle = '#DC2626';
            lctx.lineWidth = 10;
            drawRoundedRect(lctx, 14, 14, 484, 228, 36);
            lctx.fill();
            lctx.stroke();
            if (img && img.naturalWidth > 0) {
              const pad = 28;
              const maxW = 484 - pad * 2;
              const maxH = 228 - pad * 2;
              const scale = Math.min(maxW / img.naturalWidth, maxH / img.naturalHeight);
              const dw = img.naturalWidth * scale;
              const dh = img.naturalHeight * scale;
              lctx.drawImage(img, (512 - dw) / 2, (256 - dh) / 2, dw, dh);
            } else {
              lctx.fillStyle = '#DC2626';
              lctx.font = 'bold 42px Inter, sans-serif';
              lctx.textAlign = 'center';
              lctx.textBaseline = 'middle';
              lctx.fillText(`✚ ${label}`, 256, 128);
            }
          };
          drawLogoCard();
          const logoTex = new THREE.CanvasTexture(logoCanvas);
          logoTex.colorSpace = THREE.SRGBColorSpace;
          const logoImg = new Image();
          logoImg.crossOrigin = 'anonymous';
          logoImg.onload = () => {
            drawLogoCard(logoImg);
            logoTex.needsUpdate = true;
          };
          logoImg.src = lmEntry.emblem.url;
          const logoSprite = new THREE.Sprite(
            new THREE.SpriteMaterial({ map: logoTex, transparent: true, depthTest: false })
          );
          logoSprite.position.set(0, 7.2, 0);
          logoSprite.scale.set(8.2, 4.1, 1);
          logoSprite.renderOrder = 26;
          logoSprite.userData.landmarkId = landmarkId;
          grp.add(logoSprite);
        }

        // Crisp Red '+' Teardrop Hospital Pin + Live Distance Badge matching the reference 3D City View
        const distFromOriginKm = lmEntry
          ? `${(haversineMeters(DAVANGERE_CENTER, lmEntry.coordinate) / 1000).toFixed(1)} km`
          : '2.1 km';
        const shortHospTitle =
          landmarkId === 'fly-hospitals'
            ? 'District Hospital'
            : landmarkId === 'fly-bapujihospital'
            ? 'Bapuji Hospital'
            : 'SSIMS Hospital';
        const hospPin = createHospitalDistancePinSprite(shortHospTitle, distFromOriginKm, landmarkId);
        hospPin.position.set(0, 10.6, 0);
        grp.add(hospPin);

        tagLandmarkInteractive(grp, landmarkId);
        scene.add(grp);
        hospitalGroups.push(grp);
      };

      buildCampusHospital('fly-hospitals', 'CG (Chigateri) Hospital', 0x0f766e);
      buildCampusHospital('fly-bapujihospital', 'Bapuji Hospital', 0x991b1b);
      buildCampusHospital('fly-ssims', 'SSIMS & Hi-Tech Hospital', 0x15803d);

      // (6) JJM MEDICAL COLLEGE & BAPUJI DENTAL — EXACT OSM WAY/133125153 & WAY/133125250!
      const jjPos = anchorExactLandmark('fly-jjmmc');
      const jjFp = DAVANGERE_LANDMARK_FOOTPRINTS['fly-jjmmc'];
      const jjGrp = new THREE.Group();
      jjGrp.position.copy(jjPos);
      if (jjFp) {
        jjGrp.add(createOsmPolygonOutline(jjFp.polygon, 0xe11d48, 0.12, { x: jjPos.x, z: jjPos.z }, 0.65));
        const sub = new THREE.Group();
        sub.rotation.y = jjFp.angRad;
        const main = new THREE.Mesh(new THREE.BoxGeometry(7.2, 1.25, 2.2), hospColonnadeMat);
        main.position.set(0, 0.64, 0);
        const pediment = new THREE.Mesh(new THREE.ConeGeometry(1.4, 0.65, 4), terracottaMat);
        pediment.rotation.y = Math.PI / 4;
        pediment.position.set(0, 1.55, 0);
        sub.add(main, pediment);
        jjGrp.add(sub);
        if (jjFp.extras[0]) {
          jjGrp.add(createOsmPolygonOutline(jjFp.extras[0].polygon, 0xf43f5e, 0.12, { x: jjPos.x, z: jjPos.z }, 0.55));
        }
      }
      tagLandmarkInteractive(jjGrp, 'fly-jjmmc');
      scene.add(jjGrp);
      attachLandmarkLabel('fly-jjmmc', 'JJM Medical & Dental', 'rgba(159, 18, 57, 0.94)', '#FDA4AF', jjPos, 3.5, 14, 2.5);

      // (7) UBDT COLLEGE OF ENGINEERING — EXACT 3 OSM TERRACOTTA ACADEMIC WINGS!
      const ubdtPos = anchorExactLandmark('fly-ubdt');
      const ubdtFp = DAVANGERE_LANDMARK_FOOTPRINTS['fly-ubdt'];
      const ubdtGrp = new THREE.Group();
      ubdtGrp.position.copy(ubdtPos);
      if (ubdtFp) {
        addExtrudedLandmarkFootprint(ubdtGrp, ubdtFp.polygon, { x: ubdtPos.x, z: ubdtPos.z }, 1.1, ubdtWallMat, terracottaMat, 0xf97316);
        for (const ex of ubdtFp.extras) {
          addExtrudedLandmarkFootprint(ubdtGrp, ex.polygon, { x: ubdtPos.x, z: ubdtPos.z }, 0.95, ubdtWallMat, terracottaMat, 0xf97316);
        }
      }
      tagLandmarkInteractive(ubdtGrp, 'fly-ubdt');
      scene.add(ubdtGrp);
      attachLandmarkLabel('fly-ubdt', 'UBDT College (Est. 1951)', 'rgba(154, 52, 18, 0.94)', '#FB923C', ubdtPos, 3.4, 14, 2.5);

      // (8) AVK COLLEGE FOR WOMEN — EXACT OSM WAY/133167479 ALIGNMENT!
      const avkPos = anchorExactLandmark('fly-avk');
      const avkFp = DAVANGERE_LANDMARK_FOOTPRINTS['fly-avk'];
      const avkGrp = new THREE.Group();
      avkGrp.position.copy(avkPos);
      if (avkFp) {
        avkGrp.add(createOsmPolygonOutline(avkFp.polygon, 0x10b981, 0.12, { x: avkPos.x, z: avkPos.z }, 0.65));
        const sub = new THREE.Group();
        sub.rotation.y = avkFp.angRad;
        const body = new THREE.Mesh(new THREE.BoxGeometry(5.2, 1.05, 2.2), stnColonnadeMat);
        body.position.set(0, 0.55, 0);
        const wing = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.95, 4.4), stnColonnadeMat);
        wing.position.set(-1.6, 0.5, 0.8);
        sub.add(body, wing);
        avkGrp.add(sub);
      }
      tagLandmarkInteractive(avkGrp, 'fly-avk');
      scene.add(avkGrp);
      attachLandmarkLabel('fly-avk', 'AVK College · PJ Ext', 'rgba(15, 23, 42, 0.92)', '#10B981', avkPos, 3.3, 13, 2.4);

      // (9) GMIT & (10) JIT COLLEGES — EXACT OSM CAMPUS BOUNDARY + NON-OVERLAPPING CAMPUS MARKER!
      // Actual campus academic buildings are extruded verbatim from REAL_DAVANGERE_BUILDING_POLYS (zero procedural overlap!).
      const buildModernCollegeCampus = (
        landmarkId: string,
        label: string,
        accentHex: number,
        borderStr: string,
        glassMat: THREE.Material
      ) => {
        const pos = anchorExactLandmark(landmarkId);
        const fp = DAVANGERE_LANDMARK_FOOTPRINTS[landmarkId];
        const grp = new THREE.Group();
        grp.position.copy(pos);
        if (fp) {
          grp.add(createOsmPolygonOutline(fp.polygon, accentHex, 0.14, { x: pos.x, z: pos.z }, 0.78));
          // Invisible click volume over campus + subtle non-overlapping architectural campus beacon disc
          const campusBeacon = new THREE.Mesh(
            new THREE.RingGeometry(1.1, 1.55, 24),
            glassMat
          );
          campusBeacon.rotation.x = -Math.PI / 2;
          campusBeacon.position.y = 0.12;
          grp.add(campusBeacon);
        }
        tagLandmarkInteractive(grp, landmarkId);
        scene.add(grp);
        attachLandmarkLabel(landmarkId, label, 'rgba(15, 23, 42, 0.94)', borderStr, pos, 3.8, 15, 2.5);
      };
      buildModernCollegeCampus('fly-gmit', 'GMIT College · PB Road', 0x3b82f6, '#60A5FA', gmitGlassMat);
      buildModernCollegeCampus('fly-jit', 'Jain College (JIT) · Bada Cross', 0x06b6d4, '#22D3EE', jitGlassMat);

      // (11) DC OFFICE (ZILLADALITHA BHAVAN) — EXACT OSM WAY/173575900 ORIENTED 3-DOME WHITE PALACE!
      const dcPos = anchorExactLandmark('fly-dcoffice');
      const dcFp = DAVANGERE_LANDMARK_FOOTPRINTS['fly-dcoffice'];
      const dcGrp = new THREE.Group();
      dcGrp.position.copy(dcPos);
      if (dcFp) {
        dcGrp.add(createOsmPolygonOutline(dcFp.polygon, 0xe2e8f0, 0.12, { x: dcPos.x, z: dcPos.z }, 0.68));
        const sub = new THREE.Group();
        sub.rotation.y = dcFp.angRad;
        const dcMain = new THREE.Mesh(new THREE.BoxGeometry(9.6, 1.35, 3.2), dcColonnadeMat);
        dcMain.position.y = 0.7;
        const dcLeft = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.15, 4.8), dcColonnadeMat);
        dcLeft.position.set(-4.2, 0.6, 0.9);
        const dcRight = dcLeft.clone();
        dcRight.position.x = 4.2;
        const dcDome = new THREE.Mesh(new THREE.SphereGeometry(1.4, 20, 14, 0, Math.PI * 2, 0, Math.PI / 2), palaceWhite);
        dcDome.position.y = 1.4;
        const dcFinial = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.65, 8), goldMat);
        dcFinial.position.y = 3.0;
        const dcDomeL = new THREE.Mesh(new THREE.SphereGeometry(0.85, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2), palaceWhite);
        dcDomeL.position.set(-4.2, 1.2, 0.9);
        const dcDomeR = dcDomeL.clone();
        dcDomeR.position.x = 4.2;
        sub.add(dcMain, dcLeft, dcRight, dcDome, dcFinial, dcDomeL, dcDomeR);
        dcGrp.add(sub);
      }
      tagLandmarkInteractive(dcGrp, 'fly-dcoffice');
      scene.add(dcGrp);
      attachLandmarkLabel('fly-dcoffice', 'DC Office (Zilladalitha Bhavan)', 'rgba(15, 23, 42, 0.92)', '#E2E8F0', dcPos, 4.2, 16, 2.5);

      // (12) ZP OFFICE — EXACT 16-VERTEX OSM WAY/389131527 ON LOKIKERE RD NEAR TV STATION KERE!
      const zpPos = anchorExactLandmark('fly-zpoffice');
      const zpFp = DAVANGERE_LANDMARK_FOOTPRINTS['fly-zpoffice'];
      const zpGrp = new THREE.Group();
      zpGrp.position.copy(zpPos);
      if (zpFp) {
        addExtrudedLandmarkFootprint(zpGrp, zpFp.polygon, { x: zpPos.x, z: zpPos.z }, 1.15, dcColonnadeMat, palaceWhite, 0xe2e8f0);
      }
      const zpDome = new THREE.Mesh(new THREE.SphereGeometry(0.95, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2), palaceWhite);
      zpDome.position.y = 1.18;
      zpGrp.add(zpDome);
      tagLandmarkInteractive(zpGrp, 'fly-zpoffice');
      scene.add(zpGrp);
      attachLandmarkLabel('fly-zpoffice', 'ZP Office (Zilla Panchayat)', 'rgba(15, 23, 42, 0.92)', '#E2E8F0', zpPos, 3.4, 14, 2.4);

      // (13) MUNICIPAL CORPORATION (PALIKE) — EXACT OSM WAY/238030545 (45m×42m OPP. RAILWAY STATION)!
      const palikePos = anchorExactLandmark('fly-palike');
      const palikeFp = DAVANGERE_LANDMARK_FOOTPRINTS['fly-palike'];
      const palikeGrp = new THREE.Group();
      palikeGrp.position.copy(palikePos);
      if (palikeFp) {
        addExtrudedLandmarkFootprint(palikeGrp, palikeFp.polygon, { x: palikePos.x, z: palikePos.z }, 1.2, dcColonnadeMat, palaceWhite, 0xe2e8f0);
      }
      tagLandmarkInteractive(palikeGrp, 'fly-palike');
      scene.add(palikeGrp);
      attachLandmarkLabel('fly-palike', 'Mahanagara Palike HQ', 'rgba(15, 23, 42, 0.92)', '#E2E8F0', palikePos, 3.4, 14, 2.4);

      // (14) B.S. CHANNABASAPPA & SONS (BSC) — EXACT OSM WAY/407688017 (31m×21m 3-STOREY SILK EMPORIUM)!
      const bscPos = anchorExactLandmark('fly-bsc');
      const bscFp = DAVANGERE_LANDMARK_FOOTPRINTS['fly-bsc'];
      const bscGrp = new THREE.Group();
      bscGrp.position.copy(bscPos);
      if (bscFp) {
        addExtrudedLandmarkFootprint(bscGrp, bscFp.polygon, { x: bscPos.x, z: bscPos.z }, 1.45, bscShowroomMat, maroonMat, 0xfacc15);
      }
      tagLandmarkInteractive(bscGrp, 'fly-bsc');
      scene.add(bscGrp);
      attachLandmarkLabel('fly-bsc', 'B.S. Channabasappa (BSC)', 'rgba(127, 29, 29, 0.95)', '#FACC15', bscPos, 3.5, 15, 2.4);

      // (15) BAPUJI AUDITORIUM — EXACT OSM WAY/133165486 CURVED CONVENTION SHELL!
      const audiPos = anchorExactLandmark('fly-bapujiauditorium');
      const audiFp = DAVANGERE_LANDMARK_FOOTPRINTS['fly-bapujiauditorium'];
      const audiGrp = new THREE.Group();
      audiGrp.position.copy(audiPos);
      if (audiFp) {
        audiGrp.add(createOsmPolygonOutline(audiFp.polygon, 0xa855f7, 0.12, { x: audiPos.x, z: audiPos.z }, 0.65));
        const sub = new THREE.Group();
        sub.rotation.y = audiFp.angRad;
        const base = new THREE.Mesh(new THREE.BoxGeometry(6.8, 1.0, 4.4), palaceWhite);
        base.position.y = 0.52;
        const shell = new THREE.Mesh(
          new THREE.CylinderGeometry(2.2, 2.2, 7.0, 18, 1, false, 0, Math.PI),
          new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.34, metalness: 0.2 })
        );
        shell.rotation.z = Math.PI / 2;
        shell.position.y = 1.0;
        sub.add(base, shell);
        audiGrp.add(sub);
      }
      tagLandmarkInteractive(audiGrp, 'fly-bapujiauditorium');
      scene.add(audiGrp);
      attachLandmarkLabel('fly-bapujiauditorium', 'Bapuji Auditorium', 'rgba(88, 28, 135, 0.94)', '#D8B4FE', audiPos, 3.6, 13, 2.4);

      // (16) KSRTC CENTRAL BUS STAND — EXACT 3 OSM BOARDING BAY FOOTPRINTS ON PB ROAD!
      const ksrtcPos = anchorExactLandmark('fly-ksrtc');
      const ksrtcFp = DAVANGERE_LANDMARK_FOOTPRINTS['fly-ksrtc'];
      const ksrtcGrp = new THREE.Group();
      ksrtcGrp.position.copy(ksrtcPos);
      const ksrtcRedRoof = new THREE.MeshStandardMaterial({ color: 0xc22026, roughness: 0.45 });
      if (ksrtcFp) {
        addExtrudedLandmarkFootprint(ksrtcGrp, ksrtcFp.polygon, { x: ksrtcPos.x, z: ksrtcPos.z }, 0.9, palaceWhite, ksrtcRedRoof, 0xef4444);
        for (const ex of ksrtcFp.extras) {
          addExtrudedLandmarkFootprint(ksrtcGrp, ex.polygon, { x: ksrtcPos.x, z: ksrtcPos.z }, 0.78, palaceWhite, ksrtcRedRoof, 0xef4444);
        }
      }
      tagLandmarkInteractive(ksrtcGrp, 'fly-ksrtc');
      scene.add(ksrtcGrp);
      attachLandmarkLabel('fly-ksrtc', 'KSRTC Central Bus Stand', 'rgba(153, 27, 27, 0.94)', '#FDE047', ksrtcPos, 3.4, 15, 2.5);

      // (17) SRI DURGAMBIKA TEMPLE — EXACT OSM WAY/133480865 (17m×14m) + GILDED RAJAGOPURAM!
      const templePos = anchorExactLandmark('fly-temple');
      const templeFp = DAVANGERE_LANDMARK_FOOTPRINTS['fly-temple'];
      const tGrp = new THREE.Group();
      tGrp.position.copy(templePos);
      if (templeFp) {
        addExtrudedLandmarkFootprint(tGrp, templeFp.polygon, { x: templePos.x, z: templePos.z }, 0.95, turqMat, goldMat, 0xfacc15);
      }
      const gopTier1 = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.45, 0.75), goldMat);
      gopTier1.position.y = 1.18;
      const gopTier2 = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.4, 0.55), turqMat);
      gopTier2.position.y = 1.6;
      const gopCrown = new THREE.Mesh(new THREE.ConeGeometry(0.4, 0.55, 8), goldMat);
      gopCrown.position.y = 2.08;
      tGrp.add(gopTier1, gopTier2, gopCrown);
      tagLandmarkInteractive(tGrp, 'fly-temple');
      scene.add(tGrp);
      attachLandmarkLabel('fly-temple', 'Sri Durgambika Temple', 'rgba(15, 23, 42, 0.92)', '#FACC15', templePos, 3.6, 14, 2.4);

      // (18–25) EXACT NODE-ANCHORED TRUE-TO-SCALE LANDMARKS (1 unit = 10m, 0.000m offset!)
      // (18) DAVANGERE CLOCK TOWER (node/1463709446 — realistic 7m×7m base, 24m height!)
      const ctPos = anchorExactLandmark('fly-clocktower');
      const ctGrp = new THREE.Group();
      ctGrp.position.copy(ctPos);
      const ctBase = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.7, 0.75), terracottaMat);
      ctBase.position.y = 0.37;
      const ctShaft = new THREE.Mesh(new THREE.BoxGeometry(0.56, 1.35, 0.56), terracottaMat);
      ctShaft.position.y = 1.4;
      const ctBalcony = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.14, 0.74), creamMat);
      ctBalcony.position.y = 2.12;
      const ctDome = new THREE.Mesh(new THREE.SphereGeometry(0.32, 16, 10), creamMat);
      ctDome.position.y = 2.35;
      const ctSpire = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.35, 8), goldMat);
      ctSpire.position.y = 2.75;
      for (const [fx, fz, ry] of [
        [0, 0.29, 0],
        [0, -0.29, Math.PI],
        [0.29, 0, Math.PI / 2],
        [-0.29, 0, -Math.PI / 2],
      ] as Array<[number, number, number]>) {
        const dial = new THREE.Mesh(new THREE.CircleGeometry(0.18, 16), clockDialMat);
        dial.position.set(fx, 1.65, fz);
        dial.rotation.y = ry;
        ctGrp.add(dial);
      }
      ctGrp.add(ctBase, ctShaft, ctBalcony, ctDome, ctSpire);
      tagLandmarkInteractive(ctGrp, 'fly-clocktower');
      scene.add(ctGrp);
      attachLandmarkLabel('fly-clocktower', 'Davangere Clock Tower', 'rgba(15, 23, 42, 0.92)', '#F59E0B', ctPos, 3.8, 14, 2.4);

      // (19) JAYADEVA CIRCLE (City Center roundabout monument — compact 12m diameter!)
      const jayaPos = anchorExactLandmark('fly-jayadeva');
      const jayaGrp = new THREE.Group();
      jayaGrp.position.copy(jayaPos);
      const jayaIsland = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.78, 0.12, 24), new THREE.MeshStandardMaterial({ color: 0x2f7a38, roughness: 0.9 }));
      jayaIsland.position.y = 0.08;
      const jayaPillar = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.35, 0.65, 16), palaceWhite);
      jayaPillar.position.y = 0.45;
      const jayaCrown = new THREE.Mesh(new THREE.SphereGeometry(0.2, 14, 10), goldMat);
      jayaCrown.position.y = 0.9;
      jayaGrp.add(jayaIsland, jayaPillar, jayaCrown);
      tagLandmarkInteractive(jayaGrp, 'fly-jayadeva');
      scene.add(jayaGrp);
      attachLandmarkLabel('fly-jayadeva', 'Jayadeva Circle', 'rgba(15, 23, 42, 0.92)', '#FACC15', jayaPos, 3.0, 12, 2.3);

      // (20) SRI GURU KOTTURESHWARA BENNE DOSA HOTEL (node/4270222491 — compact 16m×11m heritage shop + animated steam!)
      const dosaPos = anchorExactLandmark('fly-bennedosa');
      const dosaGrp = new THREE.Group();
      dosaGrp.position.copy(dosaPos);
      const dosaWall = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.72, 1.05), creamMat);
      dosaWall.position.y = 0.38;
      const dosaRoof = new THREE.Mesh(new THREE.ConeGeometry(1.15, 0.42, 4), terracottaMat);
      dosaRoof.rotation.y = Math.PI / 4;
      dosaRoof.position.y = 0.94;
      const dosaSign = new THREE.Mesh(
        new THREE.BoxGeometry(1.45, 0.24, 0.08),
        new THREE.MeshBasicMaterial({
          map: createSignboardTexture('GURU KOTTURESHWARA', 'ORIGINAL BENNE DOSA', '#FACC15', '#B91C1C', '#7F1D1D', '#991B1B'),
        })
      );
      dosaSign.position.set(0, 0.68, 0.56);
      for (let si = 0; si < 3; si += 1) {
        const puff = new THREE.Mesh(
          new THREE.SphereGeometry(0.08 + si * 0.02, 8, 8),
          new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.65 })
        );
        puff.position.set(-0.3 + (si - 1) * 0.1, 0.95 + si * 0.25, 0.55);
        dosaSteamPuffs.push(puff);
        dosaGrp.add(puff);
      }
      dosaGrp.add(dosaWall, dosaRoof, dosaSign);
      tagLandmarkInteractive(dosaGrp, 'fly-bennedosa');
      scene.add(dosaGrp);
      attachLandmarkLabel('fly-bennedosa', 'Guru Kottureshwara Benne Dosa', 'rgba(180, 83, 9, 0.95)', '#FDE047', dosaPos, 3.0, 16, 2.4);

      // (21) S.S. MALL & MULTIPLEX (node/5749715123 — realistic 42m×28m 5-storey retail landmark!)
      const mallPos = anchorExactLandmark('fly-ssmall');
      const mallGrp = new THREE.Group();
      mallGrp.position.copy(mallPos);
      const mallBody = new THREE.Mesh(new THREE.BoxGeometry(4.2, 2.0, 2.8), ssMallMat);
      mallBody.position.y = 1.02;
      const mallCrown = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.3, 1.5), sandstoneMat);
      mallCrown.position.y = 2.15;
      mallGrp.add(mallBody, mallCrown);
      tagLandmarkInteractive(mallGrp, 'fly-ssmall');
      scene.add(mallGrp);
      attachLandmarkLabel('fly-ssmall', 'S.S. Mall · Shamanur Rd', 'rgba(15, 23, 42, 0.92)', '#F59E0B', mallPos, 3.6, 14, 2.4);

      // (22–25) Compact True-Scale Temple Landmarks (Eshwar Linga, Shamanur Anjaneya, Jain Temple, Sai Baba)
      const buildCompactTemple = (
        landmarkId: string,
        label: string,
        borderColor: string,
        bodyMat: THREE.Material,
        domeMat: THREE.Material,
        isLingam = false
      ) => {
        const pos = anchorExactLandmark(landmarkId);
        const grp = new THREE.Group();
        grp.position.copy(pos);
        if (isLingam) {
          const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.85, 0.45, 20), palaceWhite);
          drum.position.y = 0.24;
          const lingam = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.38, 1.05, 18), palaceWhite);
          lingam.position.y = 0.98;
          const top = new THREE.Mesh(new THREE.SphereGeometry(0.35, 18, 12), palaceWhite);
          top.position.y = 1.5;
          grp.add(drum, lingam, top);
        } else {
          const hall = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.72, 1.3), bodyMat);
          hall.position.y = 0.38;
          const dome = new THREE.Mesh(new THREE.SphereGeometry(0.5, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2), domeMat);
          dome.position.y = 0.76;
          const kalash = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.32, 8), goldMat);
          kalash.position.y = 1.4;
          grp.add(hall, dome, kalash);
        }
        tagLandmarkInteractive(grp, landmarkId);
        scene.add(grp);
        attachLandmarkLabel(landmarkId, label, 'rgba(15, 23, 42, 0.92)', borderColor, pos, 3.1, 14, 2.3);
      };
      buildCompactTemple('fly-eshwar', 'Eshwar Linga Temple', '#FDE047', palaceWhite, palaceWhite, true);
      buildCompactTemple('fly-anjaneyatemple', 'Shamanur Anjaneya Temple', '#F97316', royalBlueMat, terracottaMat);
      buildCompactTemple('fly-jaintemple', 'Davangere Jain Temple', '#E2E8F0', palaceWhite, palaceWhite);
      buildCompactTemple('fly-saibaba', 'Sri Shirdi Sai Baba Temple', '#FDE047', dcColonnadeMat, palaceWhite);

      // Exact OSM Lake Clickable Labels (Kundavada Lake & TV Station Kere — ZERO displaced dry-land pier!)
      landmarkWorldPositions.set('fly-tvstation', tvLakePos);
      attachLandmarkLabel('fly-tvstation', 'TV Station Kere', 'rgba(3, 105, 161, 0.92)', '#7DD3FC', tvLakePos, 3.2, 12, 2.3);
      attachLandmarkLabel('fly-glasshouse', 'Kundavada Lake', 'rgba(3, 105, 161, 0.92)', '#7DD3FC', kundavadaCenter, 3.2, 12, 2.3);

      // Selected Landmark Pulsing Highlight Ring (synced smoothly with clicked landmark!)
      const selectedLandmarkRingMat = new THREE.MeshBasicMaterial({
        color: 0x22d3ee,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.92,
        depthWrite: false,
      });
      const selectedLandmarkRing = new THREE.Mesh(
        new THREE.RingGeometry(2.2, 3.0, 36),
        selectedLandmarkRingMat
      );
      selectedLandmarkRing.rotation.x = -Math.PI / 2;
      selectedLandmarkRing.position.y = 0.16;
      selectedLandmarkRing.renderOrder = 16;
      selectedLandmarkRing.visible = false;
      scene.add(selectedLandmarkRing);

      // 6. ALL 10,766 REAL OPENSTREETMAP POLYGONAL DAVANGERE BUILDINGS (BATCHED INTO 10 GPU DRAW CALLS!)
      //    Zero AABB box error, zero -rotRad mirror bug, flush at y = 0.02 directly on Esri satellite roofs!
      const cityBuildingMats = [
        new THREE.MeshStandardMaterial({ map: createKarnatakaFacadeTexture('#EFE8DC', '#FAF7F1', '#1E3A8A', true), roughness: 0.78 }),
        new THREE.MeshStandardMaterial({ map: createKarnatakaFacadeTexture('#E6C9A8', '#F6EBDC', '#991B1B', true), roughness: 0.8 }),
        new THREE.MeshStandardMaterial({ map: createKarnatakaFacadeTexture('#D9E8E3', '#F0F9F6', '#0F766E', true), roughness: 0.78 }),
        new THREE.MeshStandardMaterial({ map: createKarnatakaFacadeTexture('#DCE7F4', '#F1F5F9', '#0369A1', false), roughness: 0.72 }),
        new THREE.MeshStandardMaterial({ map: createKarnatakaFacadeTexture('#D99B82', '#F4E4DC', '#7C2D12', false), roughness: 0.82 }),
        new THREE.MeshStandardMaterial({ map: createKarnatakaFacadeTexture('#F4ECD4', '#FFFDF5', '#B45309', true), roughness: 0.76 }),
        new THREE.MeshStandardMaterial({ map: createModernGlassCollegeTexture('#E2E8F0', '#1E3A8A', '#334155'), roughness: 0.35 }),
        new THREE.MeshStandardMaterial({ map: createColonnadeFacadeTexture('#F8FAFC', '#CBD5E1'), roughness: 0.55 }),
      ];

      const { group: realOsmBuildingsGroup } = buildBatchedRealOsmBuildings(cityBuildingMats);
      scene.add(realOsmBuildingsGroup);

      // Toggleable Live GIS Verification Alignment Overlay (OSM footprint wireframes, water shores, road lines & GPS crosshairs!)
      const gisAuditGroup = buildGisAuditOverlayGroup();
      scene.add(gisAuditGroup);

      // 7. REALISTIC TRUE-SCALE GROUNDED 3-LIGHT TRAFFIC SIGNAL GANTRIES + FLUSH ZEBRA CROSSINGS (12 JUNCTIONS!)
      const steelPoleMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45, metalness: 0.65 });
      const housingMat = new THREE.MeshStandardMaterial({ color: 0x090d16, roughness: 0.4 });
      const zebraMat = new THREE.MeshBasicMaterial({
        color: 0xf8fafc,
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
      });

      const signalNodes3D = SMART_SIGNAL_NODES.map((sig) => {
        const safe = keepPointOutsideLakes(projectLngLat2D(sig.coordinate), waterPolys2D, 1.0);
        const p = new THREE.Vector3(safe.x, 0.06, safe.z);
        const sigGrp = new THREE.Group();

        // Compact true-scale Indian intersection gantry (~7.5m tall, not 68m!)
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.85, 8), steelPoleMat);
        pole.position.set(0.75, 0.42, 0);
        const arm = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.07, 0.07), steelPoleMat);
        arm.position.set(0.22, 0.82, 0);

        const box = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.62, 0.24), housingMat);
        box.position.set(-0.08, 0.66, 0);

        const redMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
        const amberMat = new THREE.MeshBasicMaterial({ color: 0x3b2805 });
        const greenMat = new THREE.MeshBasicMaterial({ color: 0x063621 });

        const redLens = new THREE.Mesh(new THREE.SphereGeometry(0.095, 10, 10), redMat);
        redLens.position.set(-0.08, 0.85, 0);
        const amberLens = new THREE.Mesh(new THREE.SphereGeometry(0.095, 10, 10), amberMat);
        amberLens.position.set(-0.08, 0.66, 0);
        const greenLens = new THREE.Mesh(new THREE.SphereGeometry(0.095, 10, 10), greenMat);
        greenLens.position.set(-0.08, 0.47, 0);

        // Flush painted white Zebra Crossing stripes right on road surface (y = 0.09 world, zero floating!)
        for (let zi = -2; zi <= 2; zi += 1) {
          const stripe = new THREE.Mesh(new THREE.PlaneGeometry(0.14, 0.65), zebraMat);
          stripe.rotation.x = -Math.PI / 2;
          stripe.position.set(zi * 0.26, 0.03, 0);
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
      ambBeaconRing.position.y = 0.08;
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

      // Render ALL 42 live KSRTC & Smart City buses across all 14 Davangere corridors!
      const selectedBusSeeds = DEMO_VEHICLE_SEEDS;
      const simBuses = selectedBusSeeds.map((seedItem, idx) => {
        const rIdx = Math.max(0, BUS_ROUTES.findIndex((r) => r.id === seedItem.routeId));
        const route = BUS_ROUTES[rIdx]!;
        const mesh = createDetailed3DBus(seedItem.busNumber, route.routeNumber, seedItem.vehicleId);
        scene.add(mesh.group);
        return {
          id: seedItem.vehicleId,
          routeId: seedItem.routeId,
          busNumber: seedItem.busNumber,
          routeNumber: route.routeNumber,
          destination: seedItem.direction === 'outbound' ? route.destination : route.origin,
          rIdx,
          t: Math.min(0.92, Math.max(0.08, (seedItem.initialOffsetRatio + (idx % 3) * 0.035) % 0.85 + 0.07)),
          dir: (seedItem.direction === 'outbound' ? 1 : -1) as 1 | -1,
          dwellSec: 0,
          currSpeed: 1.9, // smooth world-units/sec (~18-30 km/h constant everywhere!)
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
        new THREE.BoxGeometry(0.56, 0.36, 1.18),
        new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.35, metalness: 0.3 }),
        CAR_COUNT
      );
      const autoInstMesh = new THREE.InstancedMesh(
        new THREE.BoxGeometry(0.46, 0.44, 0.82),
        new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.45, metalness: 0.12 }),
        AUTO_COUNT
      );
      const motoInstMesh = new THREE.InstancedMesh(
        new THREE.BoxGeometry(0.24, 0.36, 0.62),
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
          laneOffset: kind === 'motorcycle' ? -0.52 : -0.38,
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

      // Glowing Emerald 3D Waste Collection Route Lines along Ward Streets
      const wasteRoutesGrp = new THREE.Group();
      for (const seed of DAVANGERE_WASTE_FLEET_SEEDS) {
        if (seed.routeCoordinates.length < 2) continue;
        const pts3d = seed.routeCoordinates.map((c) => {
          const p2 = projectLngLat2D(c);
          return new THREE.Vector3(p2.x, 0.42, p2.z);
        });
        const geo = new THREE.BufferGeometry().setFromPoints(pts3d);
        const mat = new THREE.LineBasicMaterial({
          color: seed.role === 'door_to_door_tipper' ? 0x10b981 : 0x0ea5e9,
          transparent: true,
          opacity: 0.92,
        });
        wasteRoutesGrp.add(new THREE.Line(geo, mat));
      }
      wasteRoutesGrp.visible = false;
      scene.add(wasteRoutesGrp);

      // Interactive 3D Dropped Defect Pin (for CityPulse Exact Pin Drop)
      const droppedPinGrp = new THREE.Group();
      const droppedStem = new THREE.Mesh(
        new THREE.CylinderGeometry(0.18, 0.08, 3.4, 12),
        new THREE.MeshBasicMaterial({ color: 0x0f766e })
      );
      droppedStem.position.y = 1.7;
      const droppedHead = new THREE.Mesh(
        new THREE.SphereGeometry(0.85, 18, 18),
        new THREE.MeshBasicMaterial({ color: 0x14b8a6 })
      );
      droppedHead.position.y = 3.7;
      const droppedRing = new THREE.Mesh(
        new THREE.RingGeometry(1.4, 2.5, 32),
        new THREE.MeshBasicMaterial({
          color: 0x14b8a6,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.85,
          depthWrite: false,
        })
      );
      droppedRing.rotation.x = -Math.PI / 2;
      droppedRing.position.y = 0.25;
      droppedPinGrp.add(droppedStem, droppedHead, droppedRing);
      droppedPinGrp.visible = false;
      scene.add(droppedPinGrp);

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

      // 26 Real Architectural 3D Davangere Bus Shelters + Blue Teardrop Bus Pins (NO color blocks!)
      const busStopsGroup = new THREE.Group();
      const busStopPins: Array<{ id: string; pin: THREE.Sprite; baseY: number; phase: number }> = [];
      for (let si = 0; si < BUS_STOP_PASSPORTS.length; si += 1) {
        const stop = BUS_STOP_PASSPORTS[si]!;
        const w = projectToWorld(stop.coordinate);
        const safe = keepPointOutsideLakes({ x: w.x, z: w.z }, waterPolys2D, 1.4);
        const shelter = create3DBusStopShelter(stop.id, stop.name);
        shelter.group.position.set(safe.x, 0.04, safe.z);
        busStopsGroup.add(shelter.group);
        busStopPins.push({ id: stop.id, pin: shelter.pin, baseY: 4.9, phase: si * 0.45 });
      }
      scene.add(busStopsGroup);

      // Lush Instanced 3D Broadleaf Trees around Davangere avenues, parks & Kundavada Lake (strictly road/lake cleared!)
      const treeTrunkMatrices: THREE.Matrix4[] = [];
      const treeCrownMatrices: THREE.Matrix4[] = [];
      const treeDummy = new THREE.Object3D();
      for (let ti = 0; ti < 240; ti += 1) {
        const angle = ti * 2.39996;
        const rad = 14 + Math.sqrt(ti) * 10.5;
        const tx = 6 + Math.cos(angle) * rad;
        const tz = -22 + Math.sin(angle) * rad;
        if (!clearanceIndex.isClearOfCorridors(tx, tz, 1.4, 2.2)) continue;
        const safePt = keepPointOutsideLakes({ x: tx, z: tz }, waterPolys2D, 2.6);
        if (Math.hypot(safePt.x - tx, safePt.z - tz) > 0.3) continue;
        const sc = 0.72 + ((ti * 37) % 10) * 0.055;
        treeDummy.position.set(tx, 0.65 * sc, tz);
        treeDummy.scale.set(sc, sc, sc);
        treeDummy.rotation.set(0, angle, 0);
        treeDummy.updateMatrix();
        treeTrunkMatrices.push(treeDummy.matrix.clone());

        treeDummy.position.set(tx, 1.85 * sc, tz);
        treeDummy.scale.set(sc * 1.15, sc * 0.92, sc * 1.15);
        treeDummy.updateMatrix();
        treeCrownMatrices.push(treeDummy.matrix.clone());
      }
      if (treeTrunkMatrices.length > 0) {
        const trunkInst = new THREE.InstancedMesh(
          new THREE.CylinderGeometry(0.14, 0.22, 1.3, 6),
          new THREE.MeshStandardMaterial({ color: 0x5c4033, roughness: 0.92 }),
          treeTrunkMatrices.length
        );
        const crownInst = new THREE.InstancedMesh(
          new THREE.DodecahedronGeometry(1.1, 1),
          new THREE.MeshStandardMaterial({ color: 0x2d6a3e, roughness: 0.84 }),
          treeCrownMatrices.length
        );
        for (let i = 0; i < treeTrunkMatrices.length; i += 1) {
          trunkInst.setMatrixAt(i, treeTrunkMatrices[i]!);
          crownInst.setMatrixAt(i, treeCrownMatrices[i]!);
        }
        trunkInst.instanceMatrix.needsUpdate = true;
        crownInst.instanceMatrix.needsUpdate = true;
        scene.add(trunkInst, crownInst);
      }

      // Dedicated CityPulse Orange 3D Road-Defect Pins (shown ONLY in CityPulse Roads mode!)
      const roadDefectGroup = new THREE.Group();
      const buildRoadDefectMarkers = () => {
        while (roadDefectGroup.children.length > 0) {
          roadDefectGroup.remove(roadDefectGroup.children[0]!);
        }
        const pins = propsRef.current.roadDefectPins ?? [];
        for (const pin of pins) {
          const pw = projectToWorld(pin.coordinate);
          const cone = new THREE.Mesh(
            new THREE.ConeGeometry(1.05, 2.8, 12),
            new THREE.MeshStandardMaterial({
              color: pin.isCritical ? 0xef4444 : 0xea580c,
              emissive: pin.isCritical ? 0x991b1b : 0x9a3412,
              emissiveIntensity: 0.4,
            })
          );
          cone.rotation.x = Math.PI;
          cone.position.set(pw.x, 2.4, pw.z);
          const halo = new THREE.Mesh(
            new THREE.RingGeometry(1.4, 2.1, 24),
            new THREE.MeshBasicMaterial({
              color: pin.isCritical ? 0xef4444 : 0xf97316,
              side: THREE.DoubleSide,
              transparent: true,
              opacity: 0.78,
              depthWrite: false,
            })
          );
          halo.rotation.x = -Math.PI / 2;
          halo.position.set(pw.x, 0.25, pw.z);
          const lbl = createLabelSprite(
            pin.title.length > 26 ? `${pin.title.slice(0, 24)}…` : pin.title,
            'rgba(124, 45, 18, 0.94)',
            '#FB923C',
            '#FFFFFF',
            12.0,
            2.2
          );
          lbl.position.set(pw.x, 5.6, pw.z);
          roadDefectGroup.add(cone, halo, lbl);
        }
      };
      buildRoadDefectMarkers();
      scene.add(roadDefectGroup);

      // Working 3D Smart CCTV Poles (galvanized mast + sweeping pan-tilt dome + translucent 3D FOV cone + click inspection!)
      const cctvPolesGroup = new THREE.Group();
      const cctvPoleRefs: Array<{
        id: string;
        headGrp: THREE.Group;
        baseYaw: number;
        phase: number;
        ledMat: THREE.MeshBasicMaterial;
        coneMat: THREE.MeshBasicMaterial;
        groundRingMat: THREE.MeshBasicMaterial;
      }> = [];
      const cctvNodesList = propsRef.current.cctvNodes ?? DAVANGERE_CCTV_NODES;
      const poleSteelMat = new THREE.MeshStandardMaterial({
        color: 0xdbe4ee,
        metalness: 0.65,
        roughness: 0.35,
      });
      const poleDarkMat = new THREE.MeshStandardMaterial({
        color: 0x0f172a,
        metalness: 0.4,
        roughness: 0.5,
      });
      const domeLensMat = new THREE.MeshStandardMaterial({
        color: 0x0891b2,
        emissive: 0x06b6d4,
        emissiveIntensity: 0.55,
        roughness: 0.15,
        metalness: 0.8,
      });

      for (let ci = 0; ci < cctvNodesList.length; ci += 1) {
        const node = cctvNodesList[ci]!;
        const pw = projectToWorld(node.coordinate);
        const safe = keepPointOutsideLakes({ x: pw.x, z: pw.z }, waterPolys2D, 1.6);

        const poleGrp = new THREE.Group();
        poleGrp.position.set(safe.x, 0.04, safe.z);

        // Base plinth + mast + cantilevered camera arm
        const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.58, 0.65, 10), poleDarkMat);
        plinth.position.y = 0.32;
        const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 6.6, 10), poleSteelMat);
        mast.position.y = 3.6;
        const solarPanel = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.08, 0.8), poleDarkMat);
        solarPanel.position.set(0, 7.05, 0);
        solarPanel.rotation.x = 0.28;

        // Rotating Pan-Tilt Dome Camera Head + Glowing 3D FOV Scan Cone
        const headGrp = new THREE.Group();
        headGrp.position.set(0, 6.25, 0);
        const arm = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 1.05), poleSteelMat);
        arm.position.set(0, 0, 0.52);
        const housing = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.28, 0.44, 14), poleSteelMat);
        housing.position.set(0, -0.22, 0.96);
        const dome = new THREE.Mesh(
          new THREE.SphereGeometry(0.28, 14, 10, 0, Math.PI * 2, Math.PI * 0.45, Math.PI * 0.55),
          domeLensMat
        );
        dome.position.set(0, -0.38, 0.96);

        const ledMat = new THREE.MeshBasicMaterial({ color: 0x22d3ee });
        const statusLed = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 10), ledMat);
        statusLed.position.set(0, 0.14, 0.96);

        // Semi-transparent 3D Vision Cone projecting downward onto the road surface
        const coneMat = new THREE.MeshBasicMaterial({
          color: 0x06b6d4,
          transparent: true,
          opacity: 0.2,
          side: THREE.DoubleSide,
          depthWrite: false,
        });
        const fovCone = new THREE.Mesh(new THREE.ConeGeometry(4.6, 11.5, 18, 1, true), coneMat);
        fovCone.position.set(0, -3.2, 5.4);
        fovCone.rotation.x = -Math.PI / 2.6;
        fovCone.renderOrder = 14;

        headGrp.add(arm, housing, dome, statusLed, fovCone);
        const baseYaw = ((node.azimuthDeg * Math.PI) / 180);
        headGrp.rotation.y = baseYaw;

        // Ground radar halo around Smart Pole
        const groundRingMat = new THREE.MeshBasicMaterial({
          color: 0x06b6d4,
          transparent: true,
          opacity: 0.72,
          side: THREE.DoubleSide,
          depthWrite: false,
        });
        const groundRing = new THREE.Mesh(new THREE.RingGeometry(1.5, 2.2, 28), groundRingMat);
        groundRing.rotation.x = -Math.PI / 2;
        groundRing.position.y = 0.26;
        groundRing.renderOrder = 15;

        const poleLabel = createLabelSprite(
          `${node.poleCode} · CCTV AI`,
          'rgba(8, 25, 38, 0.94)',
          '#22D3EE',
          '#ECFEFF',
          11.2,
          2.1
        );
        poleLabel.position.set(0, 8.9, 0);

        // Larger invisible click hitbox so tapping a 3D CCTV pole is effortless
        const hitBox = new THREE.Mesh(
          new THREE.CylinderGeometry(2.2, 2.2, 9.5, 8),
          new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.0, depthWrite: false })
        );
        hitBox.position.y = 4.75;

        poleGrp.add(plinth, mast, solarPanel, headGrp, groundRing, poleLabel, hitBox);
        poleGrp.traverse((child) => {
          child.userData.cctvNodeId = node.id;
        });

        cctvPolesGroup.add(poleGrp);
        cctvPoleRefs.push({
          id: node.id,
          headGrp,
          baseYaw,
          phase: ci * 1.15,
          ledMat,
          coneMat,
          groundRingMat,
        });
      }
      scene.add(cctvPolesGroup);

      // GOD'S-EYE-VIEW 3D LIVE ADS-B AIRSPACE LAYER (Real Overhead Flights around Davangere/Karnataka!)
      const airspaceGroup = new THREE.Group();
      const jetBodyMat = new THREE.MeshStandardMaterial({
        color: 0xe2e8f0,
        emissive: 0x0ea5e9,
        emissiveIntensity: 0.55,
        roughness: 0.25,
        metalness: 0.7,
      });
      const jetWingMat = new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0284c7,
        emissiveIntensity: 0.45,
        roughness: 0.3,
        metalness: 0.6,
      });
      const jetContrailMat = new THREE.MeshBasicMaterial({
        color: 0x7dd3fc,
        transparent: true,
        opacity: 0.42,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const jetDropLineMat = new THREE.LineBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.28,
      });

      const airspaceSlots: Array<{
        root: THREE.Group;
        jet: THREE.Group;
        dropLine: THREE.Line;
        label: THREE.Sprite;
        headingRad: number;
        speedUnitsPerSec: number;
        altitudeY: number;
        callsign: string;
        active: boolean;
      }> = [];

      const MAX_3D_AIRCRAFT = 10;
      let lastAircraftSignature = '';

      for (let ai = 0; ai < MAX_3D_AIRCRAFT; ai += 1) {
        const root = new THREE.Group();
        root.visible = false;

        const jet = new THREE.Group();
        const fuselage = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.32, 3.6, 8), jetBodyMat);
        fuselage.rotation.x = Math.PI / 2;
        const mainWings = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.08, 0.9), jetWingMat);
        mainWings.position.set(0, 0, -0.15);
        const tailWings = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.07, 0.5), jetWingMat);
        tailWings.position.set(0, 0.05, -1.55);
        const tailFin = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.85, 0.65), jetWingMat);
        tailFin.position.set(0, 0.42, -1.52);
        const contrail = new THREE.Mesh(new THREE.PlaneGeometry(0.45, 16), jetContrailMat);
        contrail.rotation.x = -Math.PI / 2;
        contrail.position.set(0, 0, -9.8);
        jet.add(fuselage, mainWings, tailWings, tailFin, contrail);

        const dropGeo = new THREE.BufferGeometry().setFromPoints([
          new THREE.Vector3(0, 0, 0),
          new THREE.Vector3(0, -45, 0),
        ]);
        const dropLine = new THREE.Line(dropGeo, jetDropLineMat);

        const label = createLabelSprite(
          `FLT-${ai + 1}`,
          'rgba(5, 18, 32, 0.92)',
          '#38BDF8',
          '#E0F2FE',
          10.8,
          1.95
        );
        label.position.set(0, 3.2, 0);

        root.add(jet, dropLine, label);
        airspaceGroup.add(root);
        airspaceSlots.push({
          root,
          jet,
          dropLine,
          label,
          headingRad: 0,
          speedUnitsPerSec: 3.4,
          altitudeY: 42,
          callsign: '',
          active: false,
        });
      }
      scene.add(airspaceGroup);

      // Glowing Blue Teardrop User / Home Location Pin + Concentric Cyan/Blue Radar Rings (matching reference image!)
      const homeWatchGrp = new THREE.Group();
      const homeRadiusRingMat = new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.78,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const homeRadiusRing = new THREE.Mesh(new THREE.RingGeometry(0.95, 1.0, 64), homeRadiusRingMat);
      homeRadiusRing.rotation.x = -Math.PI / 2;
      homeRadiusRing.position.y = 0.28;
      homeRadiusRing.renderOrder = 16;

      const homeInnerRingMat = new THREE.MeshBasicMaterial({
        color: 0x60a5fa,
        transparent: true,
        opacity: 0.85,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const homeInnerRing = new THREE.Mesh(new THREE.RingGeometry(2.6, 3.2, 48), homeInnerRingMat);
      homeInnerRing.rotation.x = -Math.PI / 2;
      homeInnerRing.position.y = 0.34;
      homeInnerRing.renderOrder = 17;

      const homeRadiusFillMat = new THREE.MeshBasicMaterial({
        color: 0x2563eb,
        transparent: true,
        opacity: 0.14,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const homeRadiusFill = new THREE.Mesh(new THREE.CircleGeometry(1.0, 64), homeRadiusFillMat);
      homeRadiusFill.rotation.x = -Math.PI / 2;
      homeRadiusFill.position.y = 0.24;
      homeRadiusFill.renderOrder = 15;

      // Crisp Blue Teardrop Location Pin Canvas Sprite
      const bluePinCanvas = document.createElement('canvas');
      bluePinCanvas.width = 256;
      bluePinCanvas.height = 256;
      const bctx = bluePinCanvas.getContext('2d')!;
      bctx.beginPath();
      bctx.moveTo(128, 236);
      bctx.bezierCurveTo(88, 178, 52, 134, 52, 92);
      bctx.arc(128, 92, 76, Math.PI, 0, false);
      bctx.bezierCurveTo(204, 134, 168, 178, 128, 236);
      bctx.closePath();
      const bGrad = bctx.createLinearGradient(128, 16, 128, 236);
      bGrad.addColorStop(0, '#60A5FA');
      bGrad.addColorStop(1, '#1D4ED8');
      bctx.fillStyle = bGrad;
      bctx.fill();
      bctx.lineWidth = 10;
      bctx.strokeStyle = '#FFFFFF';
      bctx.stroke();
      bctx.beginPath();
      bctx.arc(128, 92, 28, 0, Math.PI * 2);
      bctx.fillStyle = '#FFFFFF';
      bctx.fill();
      const bluePinTex = new THREE.CanvasTexture(bluePinCanvas);
      bluePinTex.colorSpace = THREE.SRGBColorSpace;
      const homePinOrb = new THREE.Sprite(
        new THREE.SpriteMaterial({ map: bluePinTex, transparent: true, depthTest: false })
      );
      homePinOrb.scale.set(6.4, 6.4, 1);
      homePinOrb.position.set(0, 4.8, 0);
      homePinOrb.renderOrder = 26;

      homeWatchGrp.add(homeRadiusFill, homeRadiusRing, homeInnerRing, homePinOrb);
      homeWatchGrp.visible = true;
      scene.add(homeWatchGrp);

      // CONSTANT Indian Left-Hand Traffic lane offset (-0.60 units = 6.0m inside 23.5m expanded two-lane arterial!)
      const LEFT_LANE_OFFSET = -0.60;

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
          0.9
        );
        // Ground vehicle wheels cleanly atop expanded asphalt carriageway (y = 0.10, zero floating!)
        obj.position.set(safe.x, pt.y + 0.1, safe.z);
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
            0.9
          );
          return { x: safe.x, y: pt.y, z: safe.z, fx: tan.x, fz: tan.z };
        };

      for (const av of simAmbientVehicles) {
        const curve = routeCurves[av.rIdx]!;
        for (let tries = 0; tries < 10; tries += 1) {
          const pose = evaluateCurveLanePose(curve, av.t, av.dir, av.laneOffset);
          av.x = pose.x;
          av.y = pose.y + (av.kind === 'auto' ? 0.25 : 0.22);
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

        // Pin Drop Mode: click anywhere on the 3D terrain to return exact [lng, lat]
        if (propsRef.current.dropPinMode && propsRef.current.onMapClickCoordinate) {
          const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
          const hitPt = new THREE.Vector3();
          if (raycaster.ray.intersectPlane(groundPlane, hitPt)) {
            const coord = unproject2DToLngLat(hitPt.x, hitPt.z);
            propsRef.current.onMapClickCoordinate(coord);
            return;
          }
        }

        const isChainVisible = (obj: THREE.Object3D | null): boolean => {
          let cur: THREE.Object3D | null = obj;
          while (cur) {
            if (!cur.visible) return false;
            cur = cur.parent;
          }
          return true;
        };
        const hits = raycaster.intersectObjects(scene.children, true);
        for (const hit of hits) {
          if (!isChainVisible(hit.object)) continue;
          const cctvId = hit.object.userData?.cctvNodeId as string | undefined;
          if (cctvId) {
            propsRef.current.onSelectCctvNode?.(cctvId);
            return;
          }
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
          const busStopId = hit.object.userData?.busStopId as string | undefined;
          if (busStopId) {
            propsRef.current.onSelectBusStop?.(busStopId);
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
        const rw = container.clientWidth;
        const rh = container.clientHeight;
        if (rw < 2 || rh < 2) return;
        camera.aspect = rw / rh;
        camera.updateProjectionMatrix();
        renderer.setSize(rw, rh);
      };
      window.addEventListener('resize', onResize);
      let resizeObserver: ResizeObserver | null = null;
      if (typeof ResizeObserver !== 'undefined') {
        resizeObserver = new ResizeObserver(() => onResize());
        resizeObserver.observe(container);
      }

      let rafId = 0;
      let renderedFrames = 0;
      let isInViewport = true;
      const intersectionObserver =
        typeof IntersectionObserver !== 'undefined'
          ? new IntersectionObserver(
              (entries) => {
                isInViewport = entries[0]?.isIntersecting ?? true;
              },
              { rootMargin: '120px' }
            )
          : null;
      intersectionObserver?.observe(container);
      let lastTime = performance.now();
      let lastRenderMs = 0;
      let lastAmbEmitMs = 0;
      let lastCamEmitBearing = -999;
      let interactionBoostUntil = performance.now() + 1800;
      const boostFps = () => {
        interactionBoostUntil = performance.now() + 1500;
      };
      renderer.domElement.addEventListener('pointerdown', boostFps, { passive: true });
      renderer.domElement.addEventListener('wheel', boostFps, { passive: true });
      renderer.domElement.addEventListener('touchstart', boostFps, { passive: true });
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
      let lastTopDownSeq = propsRef.current.topDownViewSeq ?? 0;
      let lastZoomInSeq = propsRef.current.zoomInSeq ?? 0;
      let lastZoomOutSeq = propsRef.current.zoomOutSeq ?? 0;
      let lastDefectCount = (propsRef.current.roadDefectPins ?? []).length;
      let lastViewMode: SimViewMode = propsRef.current.viewMode;
      let lastLocSeq = propsRef.current.userLocation.seq;
      let streetStandPos = projectToWorld([75.9212, 14.4633]);

      const animate = (now: number) => {
        rafId = requestAnimationFrame(animate);
        try {
          // Keep enableZoom synced with embedded vs full-screen mode so page scrolling never gets hijacked
          controls.enableZoom = propsRef.current.allowWheelZoom ?? true;
          // Render initial frames immediately so embedded viewports are never blank, then pause off-screen
          if (
            document.hidden ||
            (renderedFrames >= 4 && !isInViewport) ||
            !container ||
            container.clientWidth < 4 ||
            container.clientHeight < 4
          ) {
            lastTime = now;
            return;
          }
          renderedFrames += 1;
          // Locked 60fps whenever visible and playing (no choppy 24fps cap!)
          const isFlying = Boolean(camFlightRef.current && camFlightRef.current.frames > 0);
          const isBoosted = now < interactionBoostUntil || isFlying || propsRef.current.isPlaying;
          if (!isBoosted && now - lastRenderMs < 33) {
            return;
          }
          lastRenderMs = now;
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

          if ((p.topDownViewSeq ?? 0) !== lastTopDownSeq) {
            lastTopDownSeq = p.topDownViewSeq ?? 0;
            camApiRef.current?.enterTopDown();
          }

          if ((p.zoomInSeq ?? 0) !== lastZoomInSeq) {
            lastZoomInSeq = p.zoomInSeq ?? 0;
            camApiRef.current?.zoom(0.75);
          }

          if ((p.zoomOutSeq ?? 0) !== lastZoomOutSeq) {
            lastZoomOutSeq = p.zoomOutSeq ?? 0;
            camApiRef.current?.zoom(1.32);
          }

          if ((p.roadDefectPins?.length ?? 0) !== lastDefectCount) {
            lastDefectCount = p.roadDefectPins?.length ?? 0;
            buildRoadDefectMarkers();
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

          // Sync live GIS Alignment Audit Overlay & Selected Landmark Highlight Ring
          gisAuditGroup.visible = gisAuditRef.current;
          const selLmPos = p.selectedLandmarkId ? landmarkWorldPositions.get(p.selectedLandmarkId) : undefined;
          if (selLmPos) {
            selectedLandmarkRing.visible = true;
            selectedLandmarkRing.position.set(selLmPos.x, 0.16, selLmPos.z);
            const ringPulse = 1.0 + Math.sin(now * 0.005) * 0.14;
            selectedLandmarkRing.scale.set(ringPulse, ringPulse, 1);
          } else {
            selectedLandmarkRing.visible = false;
          }

          // Gentle rising steam wisps from Sri Guru Kottureshwara Benne Dosa tawa!
          for (let si = 0; si < dosaSteamPuffs.length; si += 1) {
            const puff = dosaSteamPuffs[si]!;
            const phase = ((now * 0.0012 + si * 0.33) % 1);
            puff.position.y = 0.82 + phase * 0.95;
            const sc = 0.65 + phase * 0.7;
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
                const spotPulse = 0.5 + 0.5 * Math.sin(now * (isEngaged ? 0.011 : 0.0045) + j);
                amb.mesh.spotConeMat.color.setHex(
                  isEngaged ? (flip ? 0xf87171 : 0x60a5fa) : 0x34d399
                );
                amb.mesh.spotConeMat.opacity = isEngaged
                  ? 0.2 + spotPulse * 0.16
                  : 0.14 + spotPulse * 0.08;
                amb.mesh.spotOrbMat.color.setHex(
                  isEngaged ? (flip ? 0xffffff : 0xff3b30) : 0x6ee7b7
                );
                amb.mesh.spotPoolMat.opacity = isEngaged
                  ? 0.28 + spotPulse * 0.18
                  : 0.18 + spotPulse * 0.1;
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
              av.y = pose.y + (av.kind === 'auto' ? 0.25 : 0.22);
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

          const routeFilter = p.filteredBusRouteIds;
          for (const bus of simBuses) {
            bus.mesh.group.visible =
              showBusesLayer &&
              (!routeFilter || routeFilter.length === 0 || routeFilter.includes(bus.routeId));
          }
          for (const amb of simAmbulances) amb.mesh.group.visible = showAmbLayer;
          for (const hg of hospitalGroups) hg.visible = showHospLayer;
          const showBusStopsLayer = p.showBusStops ?? showBusesLayer;
          busStopsGroup.visible = showBusStopsLayer;
          if (showBusStopsLayer) {
            for (const bp of busStopPins) {
              const isSelectedStop = bp.id === p.selectedBusStopId;
              const bob = Math.sin(now * 0.004 + bp.phase) * (isSelectedStop ? 0.55 : 0.22);
              bp.pin.position.y = bp.baseY + bob;
              const sc = isSelectedStop ? 7.2 : 5.2;
              bp.pin.scale.set(sc, sc, 1);
            }
          }
          roadDefectGroup.visible = Boolean(p.showRoadDefects);

          // Animate sweeping 3D Smart CCTV Poles + Alert LED & FOV Cone colors
          cctvPolesGroup.visible = p.showCctvPoles ?? true;
          if (cctvPolesGroup.visible) {
            const alertMap = p.cctvAlertStates ?? {};
            for (const pole of cctvPoleRefs) {
              const st = alertMap[pole.id] ?? 'monitoring';
              pole.headGrp.rotation.y = pole.baseYaw + Math.sin(now * 0.00085 + pole.phase) * 0.36;
              if (st === 'women_safety_alert' || st === 'tamper_alert') {
                const alertHex = flip ? 0xff2b2b : 0x991b1b;
                pole.ledMat.color.setHex(alertHex);
                pole.coneMat.color.setHex(0xef4444);
                pole.coneMat.opacity = flip ? 0.38 : 0.2;
                pole.groundRingMat.color.setHex(0xef4444);
              } else if (st === 'civic_defect') {
                pole.ledMat.color.setHex(0xf59e0b);
                pole.coneMat.color.setHex(0xf59e0b);
                pole.coneMat.opacity = 0.28;
                pole.groundRingMat.color.setHex(0xf59e0b);
              } else {
                pole.ledMat.color.setHex(flip ? 0x22d3ee : 0x10b981);
                pole.coneMat.color.setHex(0x06b6d4);
                pole.coneMat.opacity = 0.18;
                pole.groundRingMat.color.setHex(0x06b6d4);
              }
            }
          }

          // Animate God's-Eye-View 3D Live ADS-B Overhead Aircraft across Davangere sky
          const showAir = p.showAirspace ?? true;
          const livePlanes = p.liveAircraft ?? [];
          airspaceGroup.visible = showAir && livePlanes.length > 0;
          if (airspaceGroup.visible) {
            const sig = livePlanes
              .slice(0, MAX_3D_AIRCRAFT)
              .map((a) => `${a.hex}:${a.altitudeFt}`)
              .join('|');
            if (sig !== lastAircraftSignature) {
              lastAircraftSignature = sig;
              for (let ai = 0; ai < MAX_3D_AIRCRAFT; ai += 1) {
                const slot = airspaceSlots[ai]!;
                const ac = livePlanes[ai];
                if (!ac) {
                  slot.active = false;
                  slot.root.visible = false;
                  continue;
                }
                // Project bearing from Davangere center into visible 3D airspace dome (radius 26..140 units)
                const dLon = ac.lon - DAVANGERE_CENTER[0];
                const dLat = ac.lat - DAVANGERE_CENTER[1];
                const bearingRad = Math.atan2(dLon, dLat);
                const scaledRadius = Math.max(22, Math.min(138, 22 + (ac.distanceKm / 300) * 116));
                const startX = Math.sin(bearingRad) * scaledRadius;
                const startZ = -Math.cos(bearingRad) * scaledRadius;
                const altY = Math.max(28, Math.min(68, 28 + (ac.altitudeFt / 40000) * 38));
                const hdgRad = ((ac.headingDeg || 135) * Math.PI) / 180;

                slot.root.position.set(startX, altY, startZ);
                slot.jet.rotation.y = Math.atan2(Math.sin(hdgRad), -Math.cos(hdgRad));
                slot.headingRad = hdgRad;
                slot.altitudeY = altY;
                slot.speedUnitsPerSec = Math.max(2.2, Math.min(6.2, (ac.speedKt || 350) / 85));

                const posAttr = slot.dropLine.geometry.getAttribute('position') as THREE.BufferAttribute;
                posAttr.setXYZ(1, 0, -altY + 0.3, 0);
                posAttr.needsUpdate = true;

                const flLabel = `${ac.callsign} · FL${Math.round(ac.altitudeFt / 100)}`;
                if (slot.callsign !== flLabel) {
                  slot.callsign = flLabel;
                  const nextSprite = createLabelSprite(
                    flLabel,
                    'rgba(5, 18, 32, 0.92)',
                    '#38BDF8',
                    '#E0F2FE',
                    10.8,
                    1.95
                  );
                  const oldMat = slot.label.material as THREE.SpriteMaterial;
                  oldMat.map?.dispose();
                  oldMat.dispose();
                  slot.label.material = nextSprite.material;
                }
                slot.active = true;
                slot.root.visible = true;
              }
            }

            for (const slot of airspaceSlots) {
              if (!slot.active) continue;
              if (p.isPlaying) {
                const vx = Math.sin(slot.headingRad) * slot.speedUnitsPerSec;
                const vz = -Math.cos(slot.headingRad) * slot.speedUnitsPerSec;
                slot.root.position.x += vx * dt;
                slot.root.position.z += vz * dt;
                // Wrap smoothly across Davangere 3D airspace dome so jets stay overhead
                const distFromCenter = Math.hypot(slot.root.position.x, slot.root.position.z);
                if (distFromCenter > 165) {
                  slot.root.position.x = -slot.root.position.x * 0.85;
                  slot.root.position.z = -slot.root.position.z * 0.85;
                }
              }
            }
          }

          const selAmb = simAmbulances.find((a) => a.unit.id === p.selectedAmbulanceId);
          if (selAmb && showAmbLayer) {
            ambBeaconGrp.visible = true;
            ambBeaconGrp.position.set(
              selAmb.mesh.group.position.x,
              0.04,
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
            const safe = keepPointOutsideLakes(projectLngLat2D(wv.coordinate), waterPolys2D, 0.9);
            entry.targetPos.set(safe.x, 0.08, safe.z);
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

          // Selected Waste Vehicle pulsing lime-green locator ring & Waste Routes visibility
          wasteRoutesGrp.visible = showWasteLayer;
          if (p.droppedPinCoord) {
            const dp = projectLngLat2D(p.droppedPinCoord);
            droppedPinGrp.visible = true;
            droppedPinGrp.position.set(dp.x, 0.15, dp.z);
            const dPulse = 1.0 + Math.sin(now * 0.008) * 0.22;
            droppedRing.scale.set(dPulse, dPulse, 1);
          } else {
            droppedPinGrp.visible = false;
          }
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

          // Live Glowing Blue User / Home Location Pin + Expanding Concentric Radar Rings
          const activePinCoord = p.watchPlace?.coordinate ?? p.userLocation.coordinate;
          const wpWorld = projectToWorld(activePinCoord);
          const radiusUnits = Math.max(
            6,
            (p.watchPlace?.radiusMeters ?? 450) / WORLD_METERS_PER_UNIT
          );
          homeWatchGrp.visible = true;
          homeWatchGrp.position.set(wpWorld.x, 0, wpWorld.z);
          const rPulse = 1.0 + Math.sin(now * 0.004) * 0.05;
          homeRadiusRing.scale.set(radiusUnits * rPulse, radiusUnits * rPulse, 1);
          homeRadiusRing.visible = Boolean(p.watchPlace);
          homeRadiusFill.scale.set(radiusUnits, radiusUnits, 1);
          homeRadiusFill.visible = Boolean(p.watchPlace);
          const innerWave = 1.0 + ((now * 0.0012) % 1) * 2.2;
          homeInnerRing.scale.set(innerWave, innerWave, 1);
          homeInnerRingMat.opacity = Math.max(0.05, (1 - ((now * 0.0012) % 1)) * 0.85);
          homePinOrb.position.y = 4.8 + Math.sin(now * 0.0045) * 0.45;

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

          if (now - lastEmit > 900) {
            lastEmit = now;

            if (p.onAmbulancePositionsUpdate && now - lastAmbEmitMs > 4000) {
              lastAmbEmitMs = now;
              const liveAmbCoords: Record<string, LngLat> = {};
              for (const amb of simAmbulances) {
                liveAmbCoords[amb.unit.id] = unproject2DToLngLat(
                  amb.mesh.group.position.x,
                  amb.mesh.group.position.z
                );
              }
              p.onAmbulancePositionsUpdate(liveAmbCoords);
            }

            if (p.onBusPositionsUpdate) {
              const liveBusCoords: Record<string, LngLat> = {};
              for (const bus of simBuses) {
                liveBusCoords[bus.id] = unproject2DToLngLat(
                  bus.mesh.group.position.x,
                  bus.mesh.group.position.z
                );
              }
              p.onBusPositionsUpdate(liveBusCoords);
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
              if (Math.abs(bearingDeg - lastCamEmitBearing) >= 2) {
                lastCamEmitBearing = bearingDeg;
                p.onCameraTelemetry({
                  coordinate: unproject2DToLngLat(controls.target.x, controls.target.z),
                  bearingDeg,
                  altitudeMeters: Math.max(20, Math.round(camera.position.y * WORLD_METERS_PER_UNIT)),
                  fps: currentFps,
                });
              }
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
        resizeObserver?.disconnect();
        intersectionObserver?.disconnect();
        renderer.domElement.removeEventListener('pointerdown', onPointerDown);
        renderer.domElement.removeEventListener('pointerup', onPointerUp);
        renderer.domElement.removeEventListener('pointerdown', boostFps);
        renderer.domElement.removeEventListener('wheel', boostFps);
        renderer.domElement.removeEventListener('touchstart', boostFps);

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

  const optMode: TacticalOpticalMode = props.opticalMode ?? 'std';
  const opticalFilterCss =
    optMode === 'ops'
      ? 'contrast(1.18) saturate(0.72) brightness(0.86) hue-rotate(175deg)'
      : optMode === 'nvg'
      ? 'contrast(1.36) brightness(1.08) sepia(0.9) hue-rotate(84deg) saturate(1.95)'
      : optMode === 'flir'
      ? 'contrast(1.48) saturate(2.35) hue-rotate(196deg) brightness(0.95)'
      : 'none';

  return (
    <div
      className={
        props.embedded
          ? 'relative h-full w-full overflow-hidden bg-[#9ecbf0]'
          : 'fixed inset-0 h-screen w-screen bg-[#9ecbf0]'
      }
    >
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
          style={{ filter: opticalFilterCss, transition: 'filter 220ms ease' }}
          className="h-full w-full cursor-grab active:cursor-grabbing"
          aria-label="DAVANGERE ONE HD Satellite and OSM 3D City Simulator"
        />
      )}

      {/* GOD'S-EYE-VIEW TACTICAL OPTICAL RETICLE & SCANLINE FRAME (GPU-ZERO OVERLAY IN OPS / NVG / FLIR) */}
      {!webglError && optMode !== 'std' && (
        <div className="pointer-events-none absolute inset-0 z-10 overflow-hidden">
          <div
            className="absolute inset-0 opacity-20"
            style={{
              backgroundImage:
                'repeating-linear-gradient(0deg, rgba(0,0,0,0.45) 0px, rgba(0,0,0,0.45) 1px, transparent 1px, transparent 4px)',
            }}
          />
          <div
            className="absolute inset-0"
            style={{
              boxShadow:
                optMode === 'nvg'
                  ? 'inset 0 0 110px rgba(6, 78, 59, 0.72)'
                  : optMode === 'flir'
                  ? 'inset 0 0 110px rgba(124, 45, 18, 0.65)'
                  : 'inset 0 0 100px rgba(8, 47, 73, 0.68)',
            }}
          />
          {/* Subtle Center Crosshair Reticle */}
          <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
            <div
              className={`h-14 w-14 rounded-full border ${
                optMode === 'nvg'
                  ? 'border-emerald-400/50'
                  : optMode === 'flir'
                  ? 'border-amber-400/55'
                  : 'border-cyan-400/50'
              }`}
            />
            <div
              className={`absolute left-1/2 top-[-10px] h-4 w-px -translate-x-1/2 ${
                optMode === 'nvg'
                  ? 'bg-emerald-400/60'
                  : optMode === 'flir'
                  ? 'bg-amber-400/65'
                  : 'bg-cyan-400/60'
              }`}
            />
            <div
              className={`absolute bottom-[-10px] left-1/2 h-4 w-px -translate-x-1/2 ${
                optMode === 'nvg'
                  ? 'bg-emerald-400/60'
                  : optMode === 'flir'
                  ? 'bg-amber-400/65'
                  : 'bg-cyan-400/60'
              }`}
            />
            <div
              className={`absolute left-[-10px] top-1/2 h-px w-4 -translate-y-1/2 ${
                optMode === 'nvg'
                  ? 'bg-emerald-400/60'
                  : optMode === 'flir'
                  ? 'bg-amber-400/65'
                  : 'bg-cyan-400/60'
              }`}
            />
            <div
              className={`absolute right-[-10px] top-1/2 h-px w-4 -translate-y-1/2 ${
                optMode === 'nvg'
                  ? 'bg-emerald-400/60'
                  : optMode === 'flir'
                  ? 'bg-amber-400/65'
                  : 'bg-cyan-400/60'
              }`}
            />
          </div>
        </div>
      )}

      {/* Sleek Monochrome Studio 360° Rotate & Smooth Zoom Controls (hidden in Minimal Reference-Image HUD mode) */}
      {!webglError && !props.minimalHud && (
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
            onClick={() => camApiRef.current?.toggleTopDown()}
            title="Toggle 90° Top-Down Nadir Satellite Alignment View"
            aria-label="Toggle top-down nadir view"
            className={`hud-mono flex h-8 w-8 items-center justify-center rounded-[10px] text-[9.5px] font-bold ${
              isTopDown
                ? 'bg-[#22C58B] text-[#06120D]'
                : 'bg-white/[0.06] text-[#9DA4AE] hover:bg-white/[0.14] hover:text-white'
            }`}
          >
            90°
          </button>
          <button
            type="button"
            onClick={() => {
              const next = !gisAuditEffective;
              setLocalGisAudit(next);
              props.onToggleGisAuditOverlay?.(next);
            }}
            title="Toggle GIS Footprint & GPS Alignment Verification Overlay"
            aria-label="Toggle GIS alignment audit overlay"
            className={`hud-mono flex h-8 w-8 items-center justify-center rounded-[10px] text-[9px] font-bold ${
              gisAuditEffective
                ? 'bg-cyan-400 text-slate-950'
                : 'bg-white/[0.06] text-[#9DA4AE] hover:bg-white/[0.14] hover:text-white'
            }`}
          >
            GIS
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
