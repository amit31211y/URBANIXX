'use client';

import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  Activity,
  Bus,
  Move3d,
  Recycle,
  Siren,
} from 'lucide-react';

export type DioramaMode = 'transit' | 'greenwave' | 'waste' | 'cag';

interface DavangereHero3DSceneProps {
  mode: DioramaMode;
  onChangeMode: (mode: DioramaMode) => void;
}

const MODE_META: Record<
  DioramaMode,
  {
    label: string;
    short: string;
    caption: string;
    accentHex: string;
    icon: React.ComponentType<{ className?: string }>;
  }
> = {
  transit: {
    label: 'Transit AI & Rail',
    short: 'Transit',
    caption: 'Live PB Road buses, Jayadeva Circle & Davangere Railway express corridor',
    accentHex: '#0F766E',
    icon: Bus,
  },
  greenwave: {
    label: '108 Green-Wave',
    short: '108 Wave',
    caption: 'Priority emerald-crimson corridor clearing Jayadeva → CG Hospital',
    accentHex: '#C83E3B',
    icon: Siren,
  },
  waste: {
    label: 'Morning Waste-AI',
    short: 'Waste AM',
    caption: 'Karnataka 6:30–11:00 AM tipper sweeps across Vidyanagara & MCC wards',
    accentHex: '#22C58B',
    icon: Recycle,
  },
  cag: {
    label: 'CAG Audit Proof',
    short: 'CAG Audit',
    caption: 'MCC A Block footpath benchmark beacon · CAG Report No. 11 of 2025',
    accentHex: '#C2572D',
    icon: Activity,
  },
};

/**
 * Museum-Grade Interactive 3D Architectural Diorama of Davangere.
 * Sculpted limestone blocks, faceted Glass House pavilion, Kundavada Lake water shimmer,
 * animated Indian Railways express train, gliding city buses, 108 Green-Wave corridor,
 * and glowing civic telemetry arcs — responsive to drag orbit & live mode switching.
 */
export function DavangereHero3DScene({ mode, onChangeMode }: DavangereHero3DSceneProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const modeRef = useRef<DioramaMode>(mode);
  modeRef.current = mode;

  const [webglReady, setWebglReady] = useState(true);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglReady(false);
      return;
    }

    const width = Math.max(320, container.clientWidth);
    const height = Math.max(320, container.clientHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();

    const camera = new THREE.PerspectiveCamera(34, width / height, 0.5, 160);
    camera.position.set(17.5, 13.5, 19.5);
    camera.lookAt(0, 0.5, 0);

    // Three-point Architectural Studio Lighting
    const hemiLight = new THREE.HemisphereLight(0xfffaf2, 0x26323c, 1.05);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff6e8, 1.55);
    keyLight.position.set(16, 26, 14);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 4;
    keyLight.shadow.camera.far = 65;
    keyLight.shadow.camera.left = -16;
    keyLight.shadow.camera.right = 16;
    keyLight.shadow.camera.top = 16;
    keyLight.shadow.camera.bottom = -16;
    keyLight.shadow.bias = -0.0008;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x67e8f9, 0.55);
    rimLight.position.set(-18, 11, -15);
    scene.add(rimLight);

    const warmFill = new THREE.PointLight(0xe5a93b, 0.5, 36);
    warmFill.position.set(0, 6, 0);
    scene.add(warmFill);

    // Root Diorama Table Group (rotates smoothly with user drag & gentle drift)
    const world = new THREE.Group();
    scene.add(world);

    // 1. Sculptural Obsidian Plinth + Warm Travertine Top Slab
    const plinthBase = new THREE.Mesh(
      new THREE.BoxGeometry(19.6, 1.25, 19.6),
      new THREE.MeshStandardMaterial({ color: 0x15181d, roughness: 0.72, metalness: 0.22 })
    );
    plinthBase.position.y = -0.78;
    plinthBase.receiveShadow = true;
    world.add(plinthBase);

    const topPlate = new THREE.Mesh(
      new THREE.BoxGeometry(18.9, 0.24, 18.9),
      new THREE.MeshStandardMaterial({ color: 0x1e242b, roughness: 0.85, metalness: 0.08 })
    );
    topPlate.position.y = -0.06;
    topPlate.receiveShadow = true;
    world.add(topPlate);

    // Subtle brass-hairline architectural perimeter inlay
    const borderGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(19.0, 0.28, 19.0));
    const borderLines = new THREE.LineSegments(
      borderGeo,
      new THREE.LineBasicMaterial({ color: 0xc2935b, transparent: true, opacity: 0.45 })
    );
    borderLines.position.y = -0.04;
    world.add(borderLines);

    // Fine Architectural Coordinate Grid
    const grid = new THREE.GridHelper(18.4, 20, 0x35404b, 0x28313a);
    grid.position.y = 0.075;
    world.add(grid);

    // 2. Kundavada Lake (West Basin — Translucent Rippling Teal Water)
    const lakeShape = new THREE.Shape();
    lakeShape.moveTo(-8.2, -2.5);
    lakeShape.quadraticCurveTo(-8.4, 1.4, -5.6, 2.2);
    lakeShape.quadraticCurveTo(-3.9, 1.8, -4.1, -1.6);
    lakeShape.quadraticCurveTo(-4.8, -3.6, -8.2, -2.5);
    const lakeMat = new THREE.MeshStandardMaterial({
      color: 0x0f766e,
      emissive: 0x093b37,
      emissiveIntensity: 0.4,
      roughness: 0.16,
      metalness: 0.35,
    });
    const lakeMesh = new THREE.Mesh(new THREE.ShapeGeometry(lakeShape), lakeMat);
    lakeMesh.rotation.x = -Math.PI / 2;
    lakeMesh.position.y = 0.09;
    world.add(lakeMesh);

    const lakeRippleMat = new THREE.MeshBasicMaterial({
      color: 0x5eead4,
      transparent: true,
      opacity: 0.35,
      side: THREE.DoubleSide,
    });
    const lakeRipple = new THREE.Mesh(new THREE.RingGeometry(0.45, 0.58, 32), lakeRippleMat);
    lakeRipple.rotation.x = -Math.PI / 2;
    lakeRipple.position.set(-6.1, 0.11, 0.2);
    world.add(lakeRipple);

    // 3. Iconic Davangere Glass House (Faceted Crystal Pavilion beside Kundavada Lake)
    const glassHouseGrp = new THREE.Group();
    glassHouseGrp.position.set(-5.0, 0.1, 3.2);
    const ghLawn = new THREE.Mesh(
      new THREE.CylinderGeometry(1.85, 1.95, 0.1, 28),
      new THREE.MeshStandardMaterial({ color: 0x1d4d3e, roughness: 0.9 })
    );
    const ghPavilion = new THREE.Mesh(
      new THREE.CylinderGeometry(1.15, 1.38, 1.45, 8),
      new THREE.MeshStandardMaterial({
        color: 0xdcfce7,
        emissive: 0x22c58b,
        emissiveIntensity: 0.25,
        roughness: 0.12,
        metalness: 0.45,
        transparent: true,
        opacity: 0.84,
      })
    );
    ghPavilion.position.y = 0.78;
    ghPavilion.castShadow = true;
    const ghRoof = new THREE.Mesh(
      new THREE.ConeGeometry(1.32, 0.78, 8),
      new THREE.MeshStandardMaterial({
        color: 0xecfdf5,
        emissive: 0x10b981,
        emissiveIntensity: 0.22,
        roughness: 0.15,
        metalness: 0.5,
        transparent: true,
        opacity: 0.9,
      })
    );
    ghRoof.position.y = 1.88;
    const ghWire = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.CylinderGeometry(1.18, 1.4, 1.47, 8)),
      new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.65 })
    );
    ghWire.position.y = 0.78;
    glassHouseGrp.add(ghLawn, ghPavilion, ghRoof, ghWire);
    world.add(glassHouseGrp);

    // 4. Arterial Road Spine (PB Road + Jayadeva Circle + Vidyanagara + Hospital Link)
    const roadMat = new THREE.MeshStandardMaterial({ color: 0x2d3540, roughness: 0.88 });
    const makeRoadBar = (w: number, d: number, x: number, z: number, rotY = 0) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.05, d), roadMat);
      m.position.set(x, 0.085, z);
      m.rotation.y = rotY;
      m.receiveShadow = true;
      world.add(m);
    };
    makeRoadBar(17.8, 0.95, 0, -0.4, 0.12); // PB Road East-West
    makeRoadBar(0.85, 16.8, 0.4, 0.2, -0.04); // Vidyanagara–Jayadeva–Old Town North-South
    makeRoadBar(9.2, 0.65, -2.5, 3.2, 0.28); // MCC A Block – Glass House link

    // Jayadeva Circle Sculptural Roundabout
    const jayadevaPad = new THREE.Mesh(
      new THREE.CylinderGeometry(1.3, 1.38, 0.16, 36),
      new THREE.MeshStandardMaterial({ color: 0x374151, roughness: 0.7 })
    );
    jayadevaPad.position.set(0.4, 0.12, -0.4);
    const jayadevaCrown = new THREE.Mesh(
      new THREE.CylinderGeometry(0.55, 0.62, 0.32, 24),
      new THREE.MeshStandardMaterial({ color: 0xe6e1d6, roughness: 0.55 })
    );
    jayadevaCrown.position.set(0.4, 0.28, -0.4);
    const jayadevaRingMat = new THREE.MeshBasicMaterial({
      color: 0x22c58b,
      transparent: true,
      opacity: 0.7,
      side: THREE.DoubleSide,
    });
    const jayadevaRing = new THREE.Mesh(new THREE.RingGeometry(1.36, 1.54, 36), jayadevaRingMat);
    jayadevaRing.rotation.x = -Math.PI / 2;
    jayadevaRing.position.set(0.4, 0.15, -0.4);
    world.add(jayadevaPad, jayadevaCrown, jayadevaRing);

    // 5. Davangere Railway Station & Twin Steel Tracks + Animated Express Train!
    const railZ = -5.6;
    const railMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.8, roughness: 0.25 });
    for (const offset of [-0.22, 0.22]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(18.2, 0.04, 0.06), railMat);
      rail.position.set(0, 0.11, railZ + offset);
      world.add(rail);
    }
    const sleeperMat = new THREE.MeshStandardMaterial({ color: 0x3b424c, roughness: 0.9 });
    for (let sx = -8.6; sx <= 8.6; sx += 0.52) {
      const sleeper = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.025, 0.74), sleeperMat);
      sleeper.position.set(sx, 0.095, railZ);
      world.add(sleeper);
    }

    // Colonnaded Architectural Railway Station Terminal (Warm Sandstone + Curved Steel Canopy — ZERO green block!)
    const stnGrp = new THREE.Group();
    stnGrp.position.set(3.2, 0.1, railZ + 1.35);
    const stnBase = new THREE.Mesh(
      new THREE.BoxGeometry(4.4, 0.85, 1.4),
      new THREE.MeshStandardMaterial({ color: 0xe6dfd1, roughness: 0.58 })
    );
    stnBase.position.y = 0.45;
    stnBase.castShadow = true;
    const stnCanopy = new THREE.Mesh(
      new THREE.BoxGeometry(4.9, 0.16, 1.95),
      new THREE.MeshStandardMaterial({ color: 0xc2572d, roughness: 0.42, metalness: 0.18 })
    );
    stnCanopy.position.set(0, 1.0, -0.32);
    stnCanopy.castShadow = true;
    const stnPortico = new THREE.Mesh(
      new THREE.BoxGeometry(1.3, 1.25, 1.55),
      new THREE.MeshStandardMaterial({ color: 0xf4efe6, roughness: 0.48 })
    );
    stnPortico.position.set(0, 0.65, 0.08);
    stnPortico.castShadow = true;
    stnGrp.add(stnBase, stnCanopy, stnPortico);
    world.add(stnGrp);

    // Animated 4-Coach Silver & Sapphire Express Train gliding continuously along the Davangere rail corridor
    const trainGroup = new THREE.Group();
    const coachBodyMat = new THREE.MeshStandardMaterial({
      color: 0xeef2f6,
      metalness: 0.5,
      roughness: 0.25,
    });
    const coachStripeMat = new THREE.MeshStandardMaterial({
      color: 0x0284c7,
      emissive: 0x0369a1,
      emissiveIntensity: 0.35,
      roughness: 0.3,
    });
    for (let c = 0; c < 4; c++) {
      const coach = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.42, 0.44), coachBodyMat);
      coach.position.set(-c * 1.48, 0.32, 0);
      coach.castShadow = true;
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.11, 0.46), coachStripeMat);
      stripe.position.set(-c * 1.48, 0.34, 0);
      trainGroup.add(coach, stripe);
    }
    const headlamp = new THREE.Mesh(
      new THREE.SphereGeometry(0.08, 12, 12),
      new THREE.MeshBasicMaterial({ color: 0xfef08a })
    );
    headlamp.position.set(0.68, 0.3, 0);
    trainGroup.add(headlamp);
    trainGroup.position.set(-5, 0.05, railZ);
    world.add(trainGroup);

    // 6. Davangere Clock Tower + CG & Bapuji Hospital Wing + Warm Limestone Urban Maquette Blocks
    const limestoneLight = new THREE.MeshStandardMaterial({ color: 0xe6e1d6, roughness: 0.78 });
    const limestoneMid = new THREE.MeshStandardMaterial({ color: 0xcfc8b8, roughness: 0.82 });
    const limestoneWarm = new THREE.MeshStandardMaterial({ color: 0xbeb5a4, roughness: 0.85 });

    // Clock Tower Spire (North-West Historic Center)
    const clockGrp = new THREE.Group();
    clockGrp.position.set(-2.6, 0.1, -3.0);
    const ctBase = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.5, 0.9), limestoneLight);
    ctBase.position.y = 0.75;
    ctBase.castShadow = true;
    const ctShaft = new THREE.Mesh(new THREE.BoxGeometry(0.62, 1.6, 0.62), limestoneLight);
    ctShaft.position.y = 2.2;
    ctShaft.castShadow = true;
    const ctCrown = new THREE.Mesh(
      new THREE.ConeGeometry(0.45, 0.72, 4),
      new THREE.MeshStandardMaterial({ color: 0xc2572d, roughness: 0.45 })
    );
    ctCrown.position.y = 3.32;
    ctCrown.rotation.y = Math.PI / 4;
    clockGrp.add(ctBase, ctShaft, ctCrown);
    world.add(clockGrp);

    // CG & Bapuji Hospital Campus (Sculpted Alabaster Wings + Clean Rooftop Medical Cross)
    const hospGrp = new THREE.Group();
    hospGrp.position.set(-2.3, 0.1, 1.5);
    const hMain = new THREE.Mesh(new THREE.BoxGeometry(2.3, 1.2, 1.0), limestoneLight);
    hMain.position.y = 0.6;
    hMain.castShadow = true;
    const hWing = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.95, 1.8), limestoneMid);
    hWing.position.set(0.75, 0.48, 0.4);
    hWing.castShadow = true;
    const crossMat = new THREE.MeshBasicMaterial({ color: 0xe5484d });
    const hCross1 = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.05, 0.16), crossMat);
    hCross1.position.set(-0.2, 1.24, 0);
    const hCross2 = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.05, 0.55), crossMat);
    hCross2.position.set(-0.2, 1.24, 0);
    hospGrp.add(hMain, hWing, hCross1, hCross2);
    world.add(hospGrp);

    // Deterministic Architectural City Maquette Blocks (No random flicker, balanced museum composition)
    const maquetteBlocks: Array<[number, number, number, number, number, number]> = [
      // [x, z, w, h, d, matIdx]
      [2.6, -2.5, 1.5, 1.15, 1.2, 0],
      [4.7, -2.2, 1.8, 0.85, 1.4, 1],
      [6.8, -1.8, 1.4, 1.4, 1.3, 0],
      [2.8, 1.6, 1.6, 1.65, 1.2, 0],
      [5.0, 1.4, 2.0, 1.1, 1.5, 2],
      [7.0, 2.0, 1.5, 0.95, 1.2, 1],
      [2.5, 4.4, 1.7, 1.35, 1.3, 1],
      [4.8, 4.7, 2.1, 1.05, 1.4, 0],
      [6.9, 5.2, 1.6, 0.8, 1.5, 2],
      [-0.8, 4.8, 1.5, 1.45, 1.2, 0], // MCC A Block / Vidyanagara
      [-2.8, 5.4, 1.9, 1.0, 1.3, 1],
      [-0.6, 7.0, 1.7, 0.9, 1.4, 2],
      [2.2, 7.1, 1.9, 1.2, 1.3, 0],
      [-4.9, -3.5, 1.6, 0.95, 1.4, 1],
      [-6.8, -4.1, 1.5, 0.75, 1.2, 2],
      [-0.9, -3.2, 1.3, 1.15, 1.1, 0],
      [6.3, -4.2, 1.7, 0.9, 1.1, 1],
      [-6.6, 5.8, 1.8, 0.85, 1.3, 1],
    ];
    const mats = [limestoneLight, limestoneMid, limestoneWarm];
    for (const [bx, bz, bw, bh, bd, mi] of maquetteBlocks) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), mats[mi]!);
      b.position.set(bx, 0.08 + bh / 2, bz);
      b.castShadow = true;
      b.receiveShadow = true;
      world.add(b);
    }

    // 7. Moving Sculpted 3D Transit Buses + 108 Ambulance + Morning Waste Tipper
    const pbCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-8.4, 0.22, 0.6),
      new THREE.Vector3(-3.5, 0.22, 0.0),
      new THREE.Vector3(0.4, 0.22, -0.4),
      new THREE.Vector3(4.2, 0.22, -0.9),
      new THREE.Vector3(8.2, 0.22, -1.4),
    ]);
    const nsCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.2, 0.22, -7.8),
      new THREE.Vector3(0.3, 0.22, -3.5),
      new THREE.Vector3(0.4, 0.22, -0.4),
      new THREE.Vector3(0.5, 0.22, 3.6),
      new THREE.Vector3(0.7, 0.22, 7.8),
    ]);
    const greenWaveCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(4.5, 0.24, -1.0),
      new THREE.Vector3(0.4, 0.24, -0.4),
      new THREE.Vector3(-1.4, 0.24, 0.6),
      new THREE.Vector3(-2.3, 0.24, 1.5),
    ]);
    const wasteSweepCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(2.2, 0.22, 7.2),
      new THREE.Vector3(-0.8, 0.22, 4.8),
      new THREE.Vector3(-2.8, 0.22, 5.4),
      new THREE.Vector3(-5.0, 0.22, 3.2),
      new THREE.Vector3(0.5, 0.22, 3.6),
    ], true);

    const makeVehicle = (colorHex: number, emissiveHex: number, length = 0.65) => {
      const g = new THREE.Group();
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(0.32, 0.26, length),
        new THREE.MeshStandardMaterial({
          color: colorHex,
          emissive: emissiveHex,
          emissiveIntensity: 0.45,
          roughness: 0.3,
        })
      );
      body.position.y = 0.14;
      body.castShadow = true;
      g.add(body);
      world.add(g);
      return g;
    };

    const buses = [
      { mesh: makeVehicle(0x0f766e, 0x14b8a6, 0.72), curve: pbCurve, offset: 0.05, speed: 0.07 },
      { mesh: makeVehicle(0x0f766e, 0x14b8a6, 0.72), curve: pbCurve, offset: 0.55, speed: 0.065 },
      { mesh: makeVehicle(0xc2572d, 0xe5a93b, 0.72), curve: nsCurve, offset: 0.2, speed: 0.075 },
      { mesh: makeVehicle(0x0f766e, 0x22c58b, 0.72), curve: nsCurve, offset: 0.72, speed: 0.068 },
    ];
    const ambulanceMesh = makeVehicle(0xffffff, 0xe5484d, 0.64);
    const wasteTipperMesh = makeVehicle(0x22c58b, 0x10b981, 0.58);

    // Luminous Corridor Ribbon for 108 Green-Wave
    const gwRibbonGeo = new THREE.TubeGeometry(greenWaveCurve, 40, 0.11, 8, false);
    const gwRibbonMat = new THREE.MeshBasicMaterial({
      color: 0xe5484d,
      transparent: true,
      opacity: 0.22,
    });
    const gwRibbon = new THREE.Mesh(gwRibbonGeo, gwRibbonMat);
    world.add(gwRibbon);

    // Luminous Corridor Ribbon for Morning Waste Sweep
    const wasteRibbonGeo = new THREE.TubeGeometry(wasteSweepCurve, 56, 0.08, 8, true);
    const wasteRibbonMat = new THREE.MeshBasicMaterial({
      color: 0x22c58b,
      transparent: true,
      opacity: 0.16,
    });
    const wasteRibbon = new THREE.Mesh(wasteRibbonGeo, wasteRibbonMat);
    world.add(wasteRibbon);

    // 8. MCC A Block CAG Footpath Audit Beacon (Golden Architectural Pulse Ring)
    const cagPos = new THREE.Vector3(-0.8, 0.16, 4.8);
    const cagRingMat = new THREE.MeshBasicMaterial({
      color: 0xc2572d,
      transparent: true,
      opacity: 0.65,
      side: THREE.DoubleSide,
    });
    const cagRing = new THREE.Mesh(new THREE.RingGeometry(0.95, 1.18, 36), cagRingMat);
    cagRing.rotation.x = -Math.PI / 2;
    cagRing.position.copy(cagPos);
    world.add(cagRing);

    // 9. Graceful 3D Civic Telemetry Arcs + Moving Light Packets
    const arcSpecs: Array<{
      from: THREE.Vector3;
      to: THREE.Vector3;
      peakY: number;
      color: number;
      phase: number;
    }> = [
      {
        from: new THREE.Vector3(3.2, 1.1, railZ + 1.35),
        to: new THREE.Vector3(0.4, 0.6, -0.4),
        peakY: 3.9,
        color: 0x0f766e,
        phase: 0.0,
      },
      {
        from: new THREE.Vector3(0.4, 0.6, -0.4),
        to: new THREE.Vector3(-2.3, 1.3, 1.5),
        peakY: 3.5,
        color: 0xe5484d,
        phase: 0.25,
      },
      {
        from: new THREE.Vector3(0.4, 0.6, -0.4),
        to: new THREE.Vector3(-0.8, 1.5, 4.8),
        peakY: 4.3,
        color: 0xc2572d,
        phase: 0.5,
      },
      {
        from: new THREE.Vector3(-5.0, 2.0, 3.2),
        to: new THREE.Vector3(-2.6, 3.2, -3.0),
        peakY: 5.0,
        color: 0x22c58b,
        phase: 0.75,
      },
    ];

    const telemetryPackets: Array<{
      curve: THREE.QuadraticBezierCurve3;
      dot: THREE.Mesh;
      phase: number;
    }> = [];
    for (const spec of arcSpecs) {
      const mid = spec.from.clone().lerp(spec.to, 0.5);
      mid.y = spec.peakY;
      const curve = new THREE.QuadraticBezierCurve3(spec.from, mid, spec.to);
      const pts = curve.getPoints(36);
      const lineGeo = new THREE.BufferGeometry().setFromPoints(pts);
      const lineMat = new THREE.LineBasicMaterial({
        color: spec.color,
        transparent: true,
        opacity: 0.36,
      });
      world.add(new THREE.Line(lineGeo, lineMat));

      const dot = new THREE.Mesh(
        new THREE.SphereGeometry(0.13, 12, 12),
        new THREE.MeshBasicMaterial({ color: spec.color })
      );
      world.add(dot);
      telemetryPackets.push({ curve, dot, phase: spec.phase });
    }

    // Pointer Drag Orbit + Gentle Parallax
    let isDragging = false;
    let lastX = 0;
    let targetRotY = -0.35;
    let currentRotY = -0.35;
    let targetTiltX = 0.0;
    let currentTiltX = 0.0;

    const onPointerDown = (e: PointerEvent) => {
      isDragging = true;
      lastX = e.clientX;
      renderer.domElement.setPointerCapture(e.pointerId);
    };
    const onPointerMove = (e: PointerEvent) => {
      if (isDragging) {
        const dx = e.clientX - lastX;
        lastX = e.clientX;
        targetRotY += dx * 0.0065;
      } else {
        const rect = renderer.domElement.getBoundingClientRect();
        const ny = (e.clientY - rect.top) / Math.max(1, rect.height) - 0.5;
        targetTiltX = THREE.MathUtils.clamp(ny * 0.14, -0.09, 0.09);
      }
    };
    const onPointerUp = () => {
      isDragging = false;
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);

    const onResize = () => {
      if (!container) return;
      const w = Math.max(320, container.clientWidth);
      const h = Math.max(320, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    // 60 FPS Studio Animation Loop
    let rafId = 0;
    const startTime = performance.now();

    const animate = (now: number) => {
      rafId = requestAnimationFrame(animate);
      const t = (now - startTime) * 0.001;
      const activeMode = modeRef.current;

      // Gentle autonomous architectural drift when not dragging
      if (!isDragging) {
        targetRotY += 0.0016;
      }
      currentRotY += (targetRotY - currentRotY) * 0.06;
      currentTiltX += (targetTiltX - currentTiltX) * 0.06;
      world.rotation.y = currentRotY;
      world.rotation.x = currentTiltX;
      world.position.y = Math.sin(t * 1.1) * 0.12;

      // Smoothly glide Express Train along Davangere rail corridor
      const trainCycle = ((t * 0.14) % 1) * 20 - 8;
      trainGroup.position.x = trainCycle;

      // Smoothly move Transit Buses
      for (const b of buses) {
        const u = (t * b.speed + b.offset) % 1;
        const pos = b.curve.getPointAt(u);
        const nextPos = b.curve.getPointAt((u + 0.015) % 1);
        b.mesh.position.copy(pos);
        b.mesh.lookAt(nextPos.x, pos.y, nextPos.z);
      }

      // 108 Ambulance Green-Wave animation
      const ambU = (t * (activeMode === 'greenwave' ? 0.24 : 0.12)) % 1;
      const ambPos = greenWaveCurve.getPointAt(ambU);
      const ambLook = greenWaveCurve.getPointAt(Math.min(0.995, ambU + 0.02));
      ambulanceMesh.position.copy(ambPos);
      ambulanceMesh.lookAt(ambLook.x, ambPos.y, ambLook.z);
      gwRibbonMat.opacity = activeMode === 'greenwave' ? 0.58 + Math.sin(t * 6) * 0.2 : 0.12;
      gwRibbonMat.color.setHex(activeMode === 'greenwave' ? 0x22c58b : 0xe5484d);

      // Morning Waste-AI Tipper Sweep animation
      const wasteU = (t * (activeMode === 'waste' ? 0.16 : 0.07)) % 1;
      const wastePos = wasteSweepCurve.getPointAt(wasteU);
      const wasteLook = wasteSweepCurve.getPointAt((wasteU + 0.02) % 1);
      wasteTipperMesh.position.copy(wastePos);
      wasteTipperMesh.lookAt(wasteLook.x, wastePos.y, wasteLook.z);
      wasteRibbonMat.opacity = activeMode === 'waste' ? 0.62 : 0.12;

      // Breathing Lake Ripple + Jayadeva Pulse + CAG MCC A Block Beacon
      const rippleCycle = (t * 0.45) % 1;
      lakeRipple.scale.setScalar(1 + rippleCycle * 3.1);
      lakeRippleMat.opacity = (1 - rippleCycle) * 0.42;

      const jPulse = 1 + Math.sin(t * 2.6) * 0.12;
      jayadevaRing.scale.setScalar(jPulse);
      jayadevaRingMat.color.setHex(
        activeMode === 'greenwave'
          ? 0xe5484d
          : activeMode === 'cag'
          ? 0xc2572d
          : 0x22c58b
      );

      const cagCycle = (t * (activeMode === 'cag' ? 0.85 : 0.42)) % 1;
      cagRing.scale.setScalar(1 + cagCycle * (activeMode === 'cag' ? 2.4 : 1.3));
      cagRingMat.opacity = (1 - cagCycle) * (activeMode === 'cag' ? 0.9 : 0.35);

      // Glowing Telemetry Packets gliding along 3D arcs
      for (const p of telemetryPackets) {
        const u = (t * 0.32 + p.phase) % 1;
        p.dot.position.copy(p.curve.getPoint(u));
      }

      renderer.render(scene, camera);
    };

    rafId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(rafId);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('resize', onResize);
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  const currentMeta = MODE_META[mode];

  return (
    <div className="relative flex flex-col overflow-hidden rounded-[28px] border border-[#111316]/10 bg-gradient-to-b from-[#15191F] via-[#101419] to-[#0C0F13] shadow-[0_32px_90px_-24px_rgba(17,19,22,0.42)]">
      {/* Subtle Architectural Coordinate Corner Markers */}
      <div className="pointer-events-none absolute inset-x-5 top-4 z-10 flex items-center justify-between text-[10.5px] text-[#9DA4AE]">
        <div className="inline-flex items-center gap-2 rounded-full border border-white/[0.1] bg-black/45 px-3 py-1 backdrop-blur-md">
          <span
            className="h-1.5 w-1.5 rounded-full"
            style={{ backgroundColor: currentMeta.accentHex }}
          />
          <span className="hud-mono tracking-wider text-[#F2F4F6]">
            LIVE 3D TWIN · 14.4644°N 75.9218°E
          </span>
        </div>
        <div className="hidden items-center gap-1.5 rounded-full border border-white/[0.08] bg-black/40 px-2.5 py-1 text-[10px] text-[#9DA4AE] backdrop-blur-md sm:inline-flex">
          <Move3d className="h-3 w-3 text-[#22C58B]" />
          <span>Drag to orbit 360°</span>
        </div>
      </div>

      {/* Interactive WebGL 3D Architectural Canvas */}
      <div className="relative h-[380px] w-full sm:h-[460px] lg:h-[510px]">
        {webglReady ? (
          <div
            ref={mountRef}
            className="h-full w-full cursor-grab active:cursor-grabbing"
            aria-label="Interactive 3D Architectural Diorama of Davangere"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center p-8 text-center text-sm text-[#9DA4AE]">
            Interactive 3D Davangere Twin active on WebGL-enabled browsers.
          </div>
        )}
      </div>

      {/* Bottom Interactive 3D Simulation Mode Dock */}
      <div className="border-t border-white/[0.08] bg-[#0D1014]/90 px-4 py-3.5 backdrop-blur-md sm:px-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {(Object.keys(MODE_META) as DioramaMode[]).map((key) => {
              const item = MODE_META[key];
              const Icon = item.icon;
              const active = mode === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => onChangeMode(key)}
                  className={`inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-[11.5px] font-medium transition-all ${
                    active
                      ? 'bg-[#F6F4EF] font-semibold text-[#111316] shadow-sm'
                      : 'border border-white/[0.09] bg-white/[0.04] text-[#9DA4AE] hover:bg-white/[0.1] hover:text-white'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{item.short}</span>
                </button>
              );
            })}
          </div>
          <p className="text-[11px] text-[#9DA4AE]">{currentMeta.caption}</p>
        </div>
      </div>
    </div>
  );
}
