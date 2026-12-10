import type { IssueCategory, LngLat } from '@/domain/types';

export type CctvDetectionClass =
  | 'women_safety_distress'
  | 'pothole_road_damage'
  | 'streetlight_outage'
  | 'broken_footpath_obstruction'
  | 'waterlogging_waste'
  | 'camera_tamper_attempt'
  | 'normal_clear';

export type CctvNodeAlertState = 'monitoring' | 'civic_defect' | 'women_safety_alert' | 'tamper_alert';

export interface DavangereCctvNode {
  id: string;
  poleCode: string;
  name: string;
  wardNumber: number;
  wardLabel: string;
  corridor: string;
  coordinate: LngLat;
  /** Compass azimuth in degrees (0 = North, 90 = East, 180 = South, 270 = West) */
  azimuthDeg: number;
  /** Horizontal field-of-view opening in degrees */
  fovDeg: number;
  /** Effective optical analysis range in meters */
  rangeMeters: number;
  mountHeightMeters: number;
  womenSafetyZone: boolean;
  monitoredCapabilities: CctvDetectionClass[];
  defaultScenario: Exclude<CctvDetectionClass, 'normal_clear' | 'camera_tamper_attempt'>;
  /** Primary High-Resolution Continuous Live HLS stream (Statens Vegvesen Norway Open Traffic HLS) */
  liveHlsUrl: string;
  liveHlsLabel: string;
  liveHlsProvider: string;
  /** Secondary Fallback Live Public Traffic MP4 feed ID (TfL JamCams Open Data) */
  livePublicTflId: string;
  livePublicFeedLabel: string;
  livePublicProvider: string;
  referenceNormalImage: string;
  referenceIssueImage: string;
  linkedIssueCategory: IssueCategory;
  assignedDepartment: string;
  sourceDisclosure: string;
}

export const DAVANGERE_CCTV_NODES: DavangereCctvNode[] = [
  {
    id: 'cam-dvg-01',
    poleCode: 'CAM-DVG-01',
    name: 'Jayadeva Circle — PB Road Smart Pole',
    wardNumber: 11,
    wardLabel: 'Ward 11 · Central Hub',
    corridor: 'PB Road Central · CCTV Zone',
    coordinate: [75.9212, 14.4633],
    azimuthDeg: 215,
    fovDeg: 68,
    rangeMeters: 95,
    mountHeightMeters: 7.5,
    womenSafetyZone: true,
    monitoredCapabilities: [
      'pothole_road_damage',
      'waterlogging_waste',
      'streetlight_outage',
      'women_safety_distress',
    ],
    defaultScenario: 'waterlogging_waste',
    liveHlsUrl: 'https://kamera.vegvesen.no/public/0329007_1/manifest.m3u8',
    liveHlsLabel: 'E18 Fiskevollbukta Oslo Live HD HLS (800×600)',
    liveHlsProvider: 'Statens Vegvesen Open Traffic HLS (Keyless)',
    livePublicTflId: '00001.07450',
    livePublicFeedLabel: 'Piccadilly Circus Live Junction (TfL Fallback)',
    livePublicProvider: 'Transport for London JamCams (Keyless Open Data)',
    referenceNormalImage: '/real-media/roadtrace/dvg-real/dscl-ksrtc-pb-road.jpg',
    referenceIssueImage: '/real-media/feed-road-waterlogging.jpg',
    linkedIssueCategory: 'drainage_flooding',
    assignedDepartment: 'DCC Stormwater & UGD Drainage Wing',
    sourceDisclosure:
      'Live continuous high-resolution HLS traffic video (Statens Vegvesen Open Data) + 1080p 60fps WebRTC device camera',
  },
  {
    id: 'cam-dvg-02',
    poleCode: 'CAM-DVG-02',
    name: 'AVK Women’s College & Hostel Safe Corridor',
    wardNumber: 15,
    wardLabel: 'Ward 15 · PJ Extension',
    corridor: 'AVK College Road · Women Safety CCTV',
    coordinate: [75.9154, 14.4581],
    azimuthDeg: 145,
    fovDeg: 72,
    rangeMeters: 105,
    mountHeightMeters: 7.0,
    womenSafetyZone: true,
    monitoredCapabilities: [
      'women_safety_distress',
      'streetlight_outage',
      'pothole_road_damage',
      'broken_footpath_obstruction',
    ],
    defaultScenario: 'women_safety_distress',
    liveHlsUrl: 'https://kamera.vegvesen.no/public/0329004_1/manifest.m3u8',
    liveHlsLabel: 'E6 Furuset Oslo Live HD HLS (800×600)',
    liveHlsProvider: 'Statens Vegvesen Open Traffic HLS (Keyless)',
    livePublicTflId: '00001.06600',
    livePublicFeedLabel: 'Cromwell Rd / Earls Court Live Crossing (TfL Fallback)',
    livePublicProvider: 'Transport for London JamCams (Keyless Open Data)',
    referenceNormalImage: '/real-media/roadtrace/dvg-real/dscl-chowkipete-2024.jpg',
    referenceIssueImage: '/real-media/roadtrace/avk-road-before.jpg',
    linkedIssueCategory: 'streetlight_out',
    assignedDepartment: 'Davangere Police 112 Safe-City Desk & BESCOM Streetlighting',
    sourceDisclosure:
      'Live continuous high-resolution HLS traffic video (Statens Vegvesen Open Data) + 1080p 60fps WebRTC device camera',
  },
  {
    id: 'cam-dvg-03',
    poleCode: 'CAM-DVG-03',
    name: 'MCC A Block Water Tank Footpath Pole',
    wardNumber: 14,
    wardLabel: 'Ward 14 · MCC A Block',
    corridor: 'MCC A Block · Hospital Spine CCTV',
    coordinate: [75.9144, 14.4552],
    azimuthDeg: 52,
    fovDeg: 66,
    rangeMeters: 90,
    mountHeightMeters: 6.8,
    womenSafetyZone: true,
    monitoredCapabilities: [
      'broken_footpath_obstruction',
      'pothole_road_damage',
      'streetlight_outage',
      'women_safety_distress',
    ],
    defaultScenario: 'broken_footpath_obstruction',
    liveHlsUrl: 'https://kamera.vegvesen.no/public/3000061_1/manifest.m3u8',
    liveHlsLabel: 'E39 Fjøsangerveien Bergen Live HD HLS (800×600)',
    liveHlsProvider: 'Statens Vegvesen Open Traffic HLS (Keyless)',
    livePublicTflId: '00001.03675',
    livePublicFeedLabel: 'Blackheath Rd / Greenwich High Rd Live Feed (TfL Fallback)',
    livePublicProvider: 'Transport for London JamCams (Keyless Open Data)',
    referenceNormalImage: '/real-media/roadtrace/dvg-real/dscl-mandipet-alt.jpg',
    referenceIssueImage: '/real-media/feed-damaged-footpath.jpg',
    linkedIssueCategory: 'broken_footpath',
    assignedDepartment: 'DCC Engineering & Smart Roads (DSCL ABD)',
    sourceDisclosure:
      'Live continuous high-resolution HLS traffic video (Statens Vegvesen Open Data) + 1080p 60fps WebRTC device camera',
  },
  {
    id: 'cam-dvg-04',
    poleCode: 'CAM-DVG-04',
    name: 'KSRTC Bus Stand — Chigateri Hospital Spine',
    wardNumber: 14,
    wardLabel: 'Ward 14 · Hospital Road East',
    corridor: 'KSRTC – Chigateri Safe Corridor CCTV',
    coordinate: [75.9228, 14.4595],
    azimuthDeg: 310,
    fovDeg: 70,
    rangeMeters: 100,
    mountHeightMeters: 7.5,
    womenSafetyZone: true,
    monitoredCapabilities: [
      'women_safety_distress',
      'broken_footpath_obstruction',
      'pothole_road_damage',
      'streetlight_outage',
    ],
    defaultScenario: 'women_safety_distress',
    liveHlsUrl: 'https://kamera.vegvesen.no/public/1229029_2/manifest.m3u8',
    liveHlsLabel: 'E39 Fjøsangerveien Toll Corridor Live HD HLS (800×600)',
    liveHlsProvider: 'Statens Vegvesen Open Traffic HLS (Keyless)',
    livePublicTflId: '00001.02151',
    livePublicFeedLabel: 'Romford Rd / Tennyson Rd Bus Corridor (TfL Fallback)',
    livePublicProvider: 'Transport for London JamCams (Keyless Open Data)',
    referenceNormalImage: '/real-media/feed-bus-shelter.jpg',
    referenceIssueImage: '/real-media/roadtrace/pb-road-before.jpg',
    linkedIssueCategory: 'bus_stop_damage',
    assignedDepartment: 'Davangere Police 112 Safe-City Desk & KSRTC Ops',
    sourceDisclosure:
      'Live continuous high-resolution HLS traffic video (Statens Vegvesen Open Data) + 1080p 60fps WebRTC device camera',
  },
  {
    id: 'cam-dvg-05',
    poleCode: 'CAM-DVG-05',
    name: 'Shamanur Road — BIET College Gate Pole',
    wardNumber: 22,
    wardLabel: 'Ward 22 · Vidyanagara',
    corridor: 'Shamanur – BIET Student Corridor CCTV',
    coordinate: [75.9035, 14.4428],
    azimuthDeg: 28,
    fovDeg: 68,
    rangeMeters: 105,
    mountHeightMeters: 7.2,
    womenSafetyZone: true,
    monitoredCapabilities: [
      'streetlight_outage',
      'pothole_road_damage',
      'women_safety_distress',
      'waterlogging_waste',
    ],
    defaultScenario: 'streetlight_outage',
    liveHlsUrl: 'https://kamera.vegvesen.no/public/3000858_1/manifest.m3u8',
    liveHlsLabel: 'E18 Varoddbrua Bridge Live HD HLS (800×600)',
    liveHlsProvider: 'Statens Vegvesen Open Traffic HLS (Keyless)',
    livePublicTflId: '00001.09747',
    livePublicFeedLabel: 'Edgware Way / Broadfields Ave Arterial (TfL Fallback)',
    livePublicProvider: 'Transport for London JamCams (Keyless Open Data)',
    referenceNormalImage: '/real-media/roadtrace/dvg-real/dscl-mg-road-2024.jpg',
    referenceIssueImage: '/real-media/roadtrace/shamanur-road-before.jpg',
    linkedIssueCategory: 'streetlight_out',
    assignedDepartment: 'BESCOM / DCC Streetlighting & Roads Wing',
    sourceDisclosure:
      'Live continuous high-resolution HLS traffic video (Statens Vegvesen Open Data) + 1080p 60fps WebRTC device camera',
  },
  {
    id: 'cam-dvg-06',
    poleCode: 'CAM-DVG-06',
    name: 'Hadadi Road — SS Layout Arterial Pole',
    wardNumber: 18,
    wardLabel: 'Ward 18 · SS Layout',
    corridor: 'Hadadi Road Arterial · CCTV Zone',
    coordinate: [75.9112, 14.4465],
    azimuthDeg: 282,
    fovDeg: 66,
    rangeMeters: 95,
    mountHeightMeters: 7.0,
    womenSafetyZone: true,
    monitoredCapabilities: [
      'pothole_road_damage',
      'waterlogging_waste',
      'streetlight_outage',
      'women_safety_distress',
    ],
    defaultScenario: 'pothole_road_damage',
    liveHlsUrl: 'https://kamera.vegvesen.no/public/0529004_1/manifest.m3u8',
    liveHlsLabel: 'E6 Vingnes Highway Live HD HLS (800×600)',
    liveHlsProvider: 'Statens Vegvesen Open Traffic HLS (Keyless)',
    livePublicTflId: '00002.00865',
    livePublicFeedLabel: 'A406 Billet Underpass Live Highway (TfL Fallback)',
    livePublicProvider: 'Transport for London JamCams (Keyless Open Data)',
    referenceNormalImage: '/real-media/roadtrace/dvg-real/dscl-mandipet-2024.jpg',
    referenceIssueImage: '/real-media/roadtrace/dvg-real/wm-driving-potholes.jpg',
    linkedIssueCategory: 'road_pothole',
    assignedDepartment: 'DCC Roads & Utility Restoration Cell',
    sourceDisclosure:
      'Live continuous high-resolution HLS traffic video (Statens Vegvesen Open Data) + 1080p 60fps WebRTC device camera',
  },
];

/**
 * Builds an accurate WGS84 GeoJSON polygon wedge representing a CCTV camera's
 * ground field-of-view cone for MapLibre 2D rendering.
 */
export function buildCctvFovPolygon(
  origin: LngLat,
  azimuthDeg: number,
  fovDeg: number,
  rangeMeters: number,
  steps = 10
): LngLat[] {
  const [lng, lat] = origin;
  const metersPerDegLat = 111_132;
  const metersPerDegLng = 111_320 * Math.cos((lat * Math.PI) / 180);
  const startAngle = azimuthDeg - fovDeg / 2;
  const ring: LngLat[] = [[lng, lat]];
  for (let i = 0; i <= steps; i += 1) {
    const bearingDeg = startAngle + (fovDeg * i) / steps;
    const rad = (bearingDeg * Math.PI) / 180;
    const dxMeters = Math.sin(rad) * rangeMeters;
    const dyMeters = Math.cos(rad) * rangeMeters;
    ring.push([lng + dxMeters / metersPerDegLng, lat + dyMeters / metersPerDegLat]);
  }
  ring.push([lng, lat]);
  return ring;
}
