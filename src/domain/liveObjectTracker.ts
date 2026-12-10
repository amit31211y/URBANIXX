/**
 * URBANIX Real-Time Multi-Object IoU & Velocity Tracker (COCO-SSD Neural Detection Consumer).
 *
 * Pure deterministic TypeScript (runs identically in browser WebGL loop & Vitest unit tests):
 * - Consumes live TensorFlow.js COCO-SSD bounding boxes ([x, y, w, h], class, score)
 * - Associates detections across frames via Intersection-over-Union (IoU) + centroid gating
 * - Assigns persistent tracking IDs (TRK-01, TRK-02, ...), smooth velocity (px/sec),
 *   dwell duration (sec), and 18-point motion trajectory trails for live HUD rendering
 * - Computes real-time Women Safety, Traffic Congestion, and Street Monitoring indicators
 *   from genuine live neural detections + real frame illumination telemetry (zero fabricated boxes)
 */

export interface RawNeuralDetection {
  className: string;
  score: number; // 0..1
  /** Pixel coordinates in current video/canvas frame */
  bbox: [number, number, number, number]; // [x, y, width, height]
}

export interface TrackedLiveObject {
  trackId: string;
  numericId: number;
  className: string;
  category: 'person' | 'vehicle' | 'two_wheeler' | 'bag_object' | 'other';
  score: number;
  bbox: [number, number, number, number];
  cx: number;
  cy: number;
  vxPxPerSec: number;
  vyPxPerSec: number;
  speedPxPerSec: number;
  firstSeenMs: number;
  lastSeenMs: number;
  dwellSeconds: number;
  missedFrames: number;
  trail: Array<{ x: number; y: number }>;
}

export interface LiveTrackerSummary {
  activeTracks: TrackedLiveObject[];
  totalUniqueTracksSeen: number;
  counts: {
    persons: number;
    cars: number;
    buses: number;
    trucks: number;
    twoWheelers: number;
    bags: number;
    totalActive: number;
  };
  maxPersonSpeedPxPerSec: number;
  womenSafetyRisk: 'clear' | 'watch' | 'alert';
  womenSafetyNote: string;
  trafficDensity: 'free_flow' | 'moderate' | 'congested';
}

export function classifyCocoCategory(
  cls: string
): 'person' | 'vehicle' | 'two_wheeler' | 'bag_object' | 'other' {
  const c = cls.toLowerCase();
  if (c === 'person') return 'person';
  if (c === 'car' || c === 'bus' || c === 'truck' || c === 'train') return 'vehicle';
  if (c === 'motorcycle' || c === 'bicycle') return 'two_wheeler';
  if (c === 'backpack' || c === 'handbag' || c === 'suitcase') return 'bag_object';
  return 'other';
}

export function computeBboxIou(
  a: [number, number, number, number],
  b: [number, number, number, number]
): number {
  const ax1 = a[0];
  const ay1 = a[1];
  const ax2 = a[0] + a[2];
  const ay2 = a[1] + a[3];
  const bx1 = b[0];
  const by1 = b[1];
  const bx2 = b[0] + b[2];
  const by2 = b[1] + b[3];

  const ix1 = Math.max(ax1, bx1);
  const iy1 = Math.max(ay1, by1);
  const ix2 = Math.min(ax2, bx2);
  const iy2 = Math.min(ay2, by2);

  const iw = Math.max(0, ix2 - ix1);
  const ih = Math.max(0, iy2 - iy1);
  const inter = iw * ih;
  if (inter <= 0) return 0;
  const areaA = Math.max(1, a[2] * a[3]);
  const areaB = Math.max(1, b[2] * b[3]);
  return inter / (areaA + areaB - inter);
}

/**
 * Predicts a tracked bounding box's smooth 60 FPS display position between
 * neural inference updates using damped constant-velocity extrapolation.
 */
export function extrapolateTrackBboxForFrame(
  track: Pick<TrackedLiveObject, 'bbox' | 'vxPxPerSec' | 'vyPxPerSec' | 'lastSeenMs'>,
  nowMs: number,
  frameWidth: number,
  frameHeight: number,
  maxLeadMs = 220
): [number, number, number, number] {
  const elapsedMs = Math.max(0, Math.min(maxLeadMs, nowMs - track.lastSeenMs));
  const dtSec = elapsedMs / 1000;
  // Gentle damping prevents overshoot if an object stops abruptly
  const damp = 0.72;
  const [bx, by, bw, bh] = track.bbox;
  const maxDx = Math.max(24, bw * 0.65);
  const maxDy = Math.max(24, bh * 0.65);
  const dx = Math.max(-maxDx, Math.min(maxDx, track.vxPxPerSec * dtSec * damp));
  const dy = Math.max(-maxDy, Math.min(maxDy, track.vyPxPerSec * dtSec * damp));
  const nx = Math.max(0, Math.min(Math.max(0, frameWidth - bw), bx + dx));
  const ny = Math.max(0, Math.min(Math.max(0, frameHeight - bh), by + dy));
  return [nx, ny, bw, bh];
}

const RELEVANT_CLASSES = new Set([
  'person',
  'bicycle',
  'car',
  'motorcycle',
  'bus',
  'truck',
  'traffic light',
  'backpack',
  'handbag',
  'suitcase',
  'dog',
  'cow',
]);

export class MultiObjectIouTracker {
  private nextId = 1;
  private tracks = new Map<number, TrackedLiveObject>();
  private readonly maxMissedFrames: number;
  private readonly maxTrailPoints: number;

  constructor(opts?: { maxMissedFrames?: number; maxTrailPoints?: number }) {
    this.maxMissedFrames = opts?.maxMissedFrames ?? 6;
    this.maxTrailPoints = opts?.maxTrailPoints ?? 18;
  }

  reset(): void {
    this.nextId = 1;
    this.tracks.clear();
  }

  update(
    rawDetections: RawNeuralDetection[],
    nowMs: number,
    context?: { nightDarkRatio?: number; womenSafetyZone?: boolean }
  ): LiveTrackerSummary {
    const detections = rawDetections.filter(
      (d) => d.score >= 0.36 && RELEVANT_CLASSES.has(d.className.toLowerCase())
    );

    const existingList = Array.from(this.tracks.values());
    const matchedTrackIds = new Set<number>();
    const matchedDetIdx = new Set<number>();

    // Greedy best-IoU + centroid proximity matching between existing tracks and current detections
    const candidatePairs: Array<{ trackId: number; detIdx: number; score: number }> = [];
    for (const tr of existingList) {
      for (let i = 0; i < detections.length; i += 1) {
        const det = detections[i]!;
        if (classifyCocoCategory(det.className) !== tr.category) continue;
        const iou = computeBboxIou(tr.bbox, det.bbox);
        const dcx = det.bbox[0] + det.bbox[2] / 2;
        const dcy = det.bbox[1] + det.bbox[3] / 2;
        const dist = Math.hypot(dcx - tr.cx, dcy - tr.cy);
        const maxGate = Math.max(55, Math.max(tr.bbox[2], tr.bbox[3]) * 1.45);
        if (iou >= 0.16 || dist <= maxGate) {
          const proximityBonus = Math.max(0, 1 - dist / maxGate) * 0.45;
          candidatePairs.push({ trackId: tr.numericId, detIdx: i, score: iou + proximityBonus });
        }
      }
    }

    candidatePairs.sort((a, b) => b.score - a.score);

    for (const pair of candidatePairs) {
      if (matchedTrackIds.has(pair.trackId) || matchedDetIdx.has(pair.detIdx)) continue;
      const tr = this.tracks.get(pair.trackId);
      const det = detections[pair.detIdx]!;
      if (!tr) continue;

      const dtSec = Math.max(0.05, (nowMs - tr.lastSeenMs) / 1000);
      const ncx = det.bbox[0] + det.bbox[2] / 2;
      const ncy = det.bbox[1] + det.bbox[3] / 2;
      const instVx = (ncx - tr.cx) / dtSec;
      const instVy = (ncy - tr.cy) / dtSec;

      // Exponentially smoothed velocity for stable speed readout
      tr.vxPxPerSec = tr.vxPxPerSec * 0.55 + instVx * 0.45;
      tr.vyPxPerSec = tr.vyPxPerSec * 0.55 + instVy * 0.45;
      tr.speedPxPerSec = Number(Math.hypot(tr.vxPxPerSec, tr.vyPxPerSec).toFixed(1));
      tr.bbox = [...det.bbox];
      tr.cx = ncx;
      tr.cy = ncy;
      tr.score = det.score;
      tr.className = det.className;
      tr.lastSeenMs = nowMs;
      tr.dwellSeconds = Number(((nowMs - tr.firstSeenMs) / 1000).toFixed(1));
      tr.missedFrames = 0;
      tr.trail.push({ x: ncx, y: ncy });
      if (tr.trail.length > this.maxTrailPoints) tr.trail.shift();

      matchedTrackIds.add(pair.trackId);
      matchedDetIdx.add(pair.detIdx);
    }

    // Age unmatched tracks and prune expired ones
    for (const tr of existingList) {
      if (!matchedTrackIds.has(tr.numericId)) {
        tr.missedFrames += 1;
        if (tr.missedFrames > this.maxMissedFrames) {
          this.tracks.delete(tr.numericId);
        }
      }
    }

    // Spawn new persistent tracks for unmatched detections
    for (let i = 0; i < detections.length; i += 1) {
      if (matchedDetIdx.has(i)) continue;
      const det = detections[i]!;
      const id = this.nextId;
      this.nextId += 1;
      const cx = det.bbox[0] + det.bbox[2] / 2;
      const cy = det.bbox[1] + det.bbox[3] / 2;
      this.tracks.set(id, {
        trackId: `TRK-${String(id).padStart(2, '0')}`,
        numericId: id,
        className: det.className,
        category: classifyCocoCategory(det.className),
        score: det.score,
        bbox: [...det.bbox],
        cx,
        cy,
        vxPxPerSec: 0,
        vyPxPerSec: 0,
        speedPxPerSec: 0,
        firstSeenMs: nowMs,
        lastSeenMs: nowMs,
        dwellSeconds: 0,
        missedFrames: 0,
        trail: [{ x: cx, y: cy }],
      });
    }

    // Summarize live visible tracks (only currently active or 1-frame occluded)
    const activeTracks = Array.from(this.tracks.values()).filter((t) => t.missedFrames <= 2);
    const counts = {
      persons: 0,
      cars: 0,
      buses: 0,
      trucks: 0,
      twoWheelers: 0,
      bags: 0,
      totalActive: activeTracks.length,
    };

    let maxPersonSpeedPxPerSec = 0;
    for (const t of activeTracks) {
      const c = t.className.toLowerCase();
      if (c === 'person') {
        counts.persons += 1;
        if (t.speedPxPerSec > maxPersonSpeedPxPerSec) {
          maxPersonSpeedPxPerSec = t.speedPxPerSec;
        }
      } else if (c === 'car') {
        counts.cars += 1;
      } else if (c === 'bus') {
        counts.buses += 1;
      } else if (c === 'truck') {
        counts.trucks += 1;
      } else if (c === 'motorcycle' || c === 'bicycle') {
        counts.twoWheelers += 1;
      } else if (c === 'backpack' || c === 'handbag' || c === 'suitcase') {
        counts.bags += 1;
      }
    }

    const totalVehicles = counts.cars + counts.buses + counts.trucks + counts.twoWheelers;
    const trafficDensity: LiveTrackerSummary['trafficDensity'] =
      totalVehicles >= 7 ? 'congested' : totalVehicles >= 3 ? 'moderate' : 'free_flow';

    const nightDarkRatio = context?.nightDarkRatio ?? 0;
    const isSafeZone = context?.womenSafetyZone ?? true;
    let womenSafetyRisk: LiveTrackerSummary['womenSafetyRisk'] = 'clear';
    let womenSafetyNote =
      counts.persons > 0
        ? `${counts.persons} person(s) actively tracked in well-lit corridor.`
        : 'Live optical sweep active — monitoring pedestrian & corridor safety.';

    if (isSafeZone && nightDarkRatio >= 0.42 && counts.persons >= 1 && maxPersonSpeedPxPerSec >= 95) {
      womenSafetyRisk = 'alert';
      womenSafetyNote = `Dark corridor (${Math.round(nightDarkRatio * 100)}% unlit) + rapid tracked pedestrian motion (${Math.round(maxPersonSpeedPxPerSec)} px/s) — 112/108 check advised.`;
    } else if (isSafeZone && nightDarkRatio >= 0.45 && counts.persons === 1) {
      womenSafetyRisk = 'watch';
      womenSafetyNote = `Lone pedestrian tracked in low-light zone (${Math.round(nightDarkRatio * 100)}% dark) — streetlight inspection flagged.`;
    } else if (nightDarkRatio >= 0.52) {
      womenSafetyRisk = 'watch';
      womenSafetyNote = `Unlit dark corridor detected (${Math.round(nightDarkRatio * 100)}% dark pixels) — possible streetlight outage.`;
    }

    return {
      activeTracks,
      totalUniqueTracksSeen: this.nextId - 1,
      counts,
      maxPersonSpeedPxPerSec: Number(maxPersonSpeedPxPerSec.toFixed(1)),
      womenSafetyRisk,
      womenSafetyNote,
      trafficDensity,
    };
  }
}
