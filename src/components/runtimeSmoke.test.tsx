import React from 'react';
import { renderToString } from 'react-dom/server';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  BUS_ROUTES,
  BUS_STOP_PASSPORTS,
  CORRIDOR_NODES,
  DAVANGERE_LANDMARKS,
  DEMO_AMBULANCE_FLEET,
  DEMO_VEHICLE_SEEDS,
  EMERGENCY_GREENWAVE_ROUTE,
  ROAD_SEGMENTS,
  SEED_DEMO_REPORTS,
  SEED_LOST_FOUND,
} from '@/data/davangereGeo';
import { REAL_DAVANGERE_RAILS, REAL_DAVANGERE_WATERS } from '@/data/davangereRealCity.generated';
import {
  DAVANGERE_WASTE_FLEET_SEEDS,
  DAVANGERE_WASTE_STREETS,
  SEED_GVP_HOTSPOTS,
  SEED_MISSED_COLLECTIONS,
  SEED_UTILITY_NOTICES,
} from '@/data/davangereWasteData';
import { DemoBusSimulationProvider } from '@/domain/busProvider';
import { findCorridorRoute } from '@/domain/routing';
import { planTransitJourneys } from '@/domain/transitPlanner';
import { DemoWasteSimulationProvider } from '@/domain/wasteProvider';
import AmbulancePortalPage from '@/app/ambulance/page';
import { CityPulseDashboardClient } from './CityPulseDashboardClient';
import { FlagshipOverviewClient } from './FlagshipOverviewClient';
import { PitchDeckClient } from './PitchDeckClient';
import { WastePortalClient } from './WastePortalClient';
import { projectToWorld } from './DavangereThreeGameWorld';
import { HudTelemetryDrawer, type CivicSubTab, type SimpleTab } from './HudTelemetryDrawer';
import { SpatialHudShell } from './SpatialHudShell';
import { DavangereFlagshipSite } from './DavangereFlagshipSite';
import { GisCartographyOverlay } from './GisCartographyOverlay';
import { RepairMemoryPanel } from './RepairMemoryPanel';
import { StudioCinemaHero } from './StudioCinemaHero';
import { LocaleProvider } from '@/i18n/LocaleContext';

describe('DAVANGERE ONE Client & 3D Scene Runtime Smoke Tests', () => {
  it('renders SpatialHudShell cleanly without throwing on initial mount', () => {
    const html = renderToString(
      <LocaleProvider>
        <SpatialHudShell
          initialReports={SEED_DEMO_REPORTS}
          initialLostFound={SEED_LOST_FOUND}
        />
      </LocaleProvider>
    );
    expect(html).toContain('DAVANGERE ONE');
    expect(html).toContain('VIEW');
    expect(html).toContain('PORTALS');
    expect(html).toContain('REGION');
    expect(html).toContain('CityPulse Audit');
    expect(html).toContain('1st-Place Pitch');
    expect(html).toContain('MCC A Block');
    expect(html).toContain('DAVANGERE HD 3D SIMULATOR');
    expect(html).toContain('City Overview 3D');
    expect(html).toContain('Real Map');
    expect(html).toContain('BIET College');
    expect(html).toContain('GMIT College');
    expect(html).toContain('Jain Institute of Technology');
    expect(html).toContain('Sri Guru Kottureshwara Benne Dosa Hotel');
    expect(html).toContain('B.S. Channabasappa &amp; Sons');
    expect(html).toContain('Shanti Sagar (Sulekere Lake)');
    expect(html).toContain('Sri Shirdi Sai Baba Temple');
    expect(html).toContain('JJM Medical College');
    expect(html).toContain('Jayadeva Circle');
    expect(html).toContain('Bapuji Auditorium');
    expect(html).toContain('KSRTC Central Bus Stand');
    expect(html).toContain('S.S. Mall');
    expect(html).toContain('Eshwar Linga Temple');
    expect(html).toContain('Shamanur Anjaneya Temple');
    expect(html).toContain('DC Office (Zilladalitha Bhavan)');
    expect(html).toContain('Sri Durgambika Temple');
  });

  it('switches the entire website UI cleanly into Kannada (kn) and Hindi (hi)', () => {
    const knHtml = renderToString(
      <LocaleProvider initialLocale="kn">
        <SpatialHudShell
          initialReports={SEED_DEMO_REPORTS}
          initialLostFound={SEED_LOST_FOUND}
        />
      </LocaleProvider>
    );
    expect(knHtml).toContain('ದಾವಣಗೆರೆ ಒನ್');
    expect(knHtml).toContain('ಸ್ಮಾರ್ಟ್ AI');
    expect(knHtml).toContain('ಪ್ರಯಾಣ');
    expect(knHtml).toContain('ನೈಜ ನಕ್ಷೆ');
    expect(knHtml).toContain('ದಾವಣಗೆರೆ HD 3D ಸಿಮ್ಯುಲೇಟರ್');

    const hiHtml = renderToString(
      <LocaleProvider initialLocale="hi">
        <SpatialHudShell
          initialReports={SEED_DEMO_REPORTS}
          initialLostFound={SEED_LOST_FOUND}
        />
      </LocaleProvider>
    );
    expect(hiHtml).toContain('दावणगेरे वन');
    expect(hiHtml).toContain('स्मार्ट AI');
    expect(hiHtml).toContain('यात्रा योजना');
    expect(hiHtml).toContain('असली मैप');
    expect(hiHtml).toContain('दावणगेरे HD 3D सिम्युलेटर');
  });

  it('renders ALL 6 HUD drawer tabs (including separate Waste Radar & BESCOM Power/Net) and all 4 civic sub-tabs cleanly', () => {
    const provider = new DemoBusSimulationProvider(BUS_ROUTES, BUS_STOP_PASSPORTS, DEMO_VEHICLE_SEEDS);
    const vehicles = provider.getVehicles(25);
    expect(vehicles.length).toBe(DEMO_VEHICLE_SEEDS.length);
    const wasteProvider = new DemoWasteSimulationProvider(
      DAVANGERE_WASTE_FLEET_SEEDS,
      DAVANGERE_WASTE_STREETS
    );
    const wasteVehicles = wasteProvider.getVehicles(45, Date.UTC(2026, 10, 28, 2, 15, 0));
    expect(wasteVehicles.length).toBe(DAVANGERE_WASTE_FLEET_SEEDS.length);
    const itineraries = planTransitJourneys({
      originLabel: 'Railway Station',
      originCoord: [75.9235, 14.4663],
      destLabel: 'Glass House',
      destCoord: [75.894, 14.4495],
      routes: BUS_ROUTES,
      stops: BUS_STOP_PASSPORTS,
      aiMode: 'normal',
    });
    const routeResult = findCorridorRoute(
      CORRIDOR_NODES,
      ROAD_SEGMENTS,
      'node-ksrtc',
      'node-chigateri',
      'easier_walking'
    );

    const tabs: Array<[SimpleTab, CivicSubTab]> = [
      ['atlas', 'emergency'],
      ['trip', 'emergency'],
      ['insideBus', 'emergency'],
      ['sim', 'emergency'],
      ['waste', 'emergency'],
      ['utilities', 'emergency'],
      ['civic', 'emergency'],
      ['civic', 'walkSafe'],
      ['civic', 'cityPulse'],
      ['civic', 'community'],
    ];

    for (const [tab, sub] of tabs) {
      const html = renderToString(
        <LocaleProvider>
          <HudTelemetryDrawer
            open
            onClose={() => {}}
            activeTab={tab}
            onChangeTab={() => {}}
            civicSubTab={sub}
            onChangeCivicSubTab={() => {}}
            tripOriginId="stop-railway"
            tripDestId="stop-glasshouse"
            onChangeTripOrigin={() => {}}
            onChangeTripDest={() => {}}
            onSwapTripEnds={() => {}}
            itineraries={itineraries}
            selectedItineraryId={itineraries[0]?.id ?? null}
            onSelectItinerary={() => {}}
            vehicles={vehicles}
            selectedBusId={vehicles[0]?.vehicleId ?? null}
            followBusId={null}
            chaseCam={false}
            selectedStop={BUS_STOP_PASSPORTS[0] ?? null}
            onClearStop={() => {}}
            onSelectBus={() => {}}
            onToggleFollow={() => {}}
            aiMode="normal"
            onChangeAiMode={() => {}}
            skyMood="day"
            onChangeSkyMood={() => {}}
            simViewMode="street"
            onChangeSimViewMode={() => {}}
            userLocation={{
              coordinate: [75.9212, 14.4633],
              label: 'Jayadeva Circle Smart Shelter',
              isRealGps: false,
              seq: 1,
            }}
            onPickStreetStop={() => {}}
            onPreviewStreetCoord={() => {}}
            frontBus={{
              vehicleId: 'demo-bus-1',
              busNumber: 'KA-17-F-101',
              routeNumber: 'DVG-101',
              destination: 'SSIMS & Hi-Tech Hospital',
              distanceMeters: 120,
              etaMinutes: 1,
              speedKmh: 24,
              bearingLabel: 'Approaching Straight Ahead',
              isDemo: true,
            }}
            incidentId="none"
            onChangeIncident={() => {}}
            isPlaying
            speedMultiplier={1}
            onTogglePlay={() => {}}
            onReplay={() => {}}
            onChangeSpeed={() => {}}
            telemetry={{
              avgBusSpeedKmh: 16,
              avgTrafficSpeedKmh: 15,
              queuedVehicles: 12,
              activeGreenWaves: 0,
              estimatedBusWaitMin: 22,
              ambulanceEtaMin: 11.5,
              co2RateGramsPerMin: 420,
            }}
            greenWaveActive
            onToggleGreenWave={() => {}}
            ambulanceProgress={0.3}
            selectedAmbulanceId="amb-108-1"
            customAmbulancePhones={{}}
            onUpdateAmbulancePhone={() => {}}
            onSelectAmbulance={() => {}}
            onLocateAmbulance={() => {}}
            onLocateBus={() => {}}
            fromNodeId="node-ksrtc"
            toNodeId="node-chigateri"
            routingMode="easier_walking"
            routeResult={routeResult}
            onChangeFromNode={() => {}}
            onChangeToNode={() => {}}
            onChangeRoutingMode={() => {}}
            reports={SEED_DEMO_REPORTS}
            selectedReportId={SEED_DEMO_REPORTS[0]?.id ?? null}
            onSelectReport={() => {}}
            onReportCreated={() => {}}
            onReportUpdated={() => {}}
            lostFoundItems={SEED_LOST_FOUND}
            onLostFoundCreated={() => {}}
            commuterPin={null}
            dropPinMode={false}
            onToggleDropPin={() => {}}
            nearestStopInfo={null}
            gpsNotice={null}
            onRequestGps={() => {}}
            onSetPresetPin={() => {}}
            onFlyTo={() => {}}
            wasteVehicles={wasteVehicles}
            wasteDataMode="demo"
            selectedWasteStreetId="st-vidya-4th"
            savedHomeStreetId="st-vidya-4th"
            wasteMissedTickets={SEED_MISSED_COLLECTIONS}
            utilityNotices={SEED_UTILITY_NOTICES}
            layerVisibility={{
              buses: true,
              wasteVehicles: true,
              ambulances: true,
              busStops: true,
              hospitals: true,
              civicIssues: true,
            }}
            onToggleMapLayer={() => {}}
          />
        </LocaleProvider>
      );
      expect(html.length).toBeGreaterThan(200);
      if (tab === 'atlas') {
        expect(html).toContain('COMPLETE DVG CITY ATLAS');
        expect(html).toContain('S. Nijalingappa Layout');
        expect(html).toContain('Taralabalu Badavane');
        expect(html).toContain('KTJ Nagar');
        expect(html).toContain('360° Street');
      }
      if (tab === 'insideBus') {
        expect(html).not.toContain('line-through');
        expect(html).toContain('Conveyance');
        expect(html).toContain('We are inside the bus');
        expect(html).toContain('Bus Timings');
        expect(html).toContain('Boarding &amp; Destination Stop');
      }
      if (tab === 'sim') {
        expect(html).toContain('3D &amp; Map Layer Toggles');
        expect(html).not.toContain('Waste Trucks'); // Waste strictly separated into /waste morning-shift portal!
        expect(html).toContain('href="/waste"');
      }
      if (tab === 'waste') {
        expect(html).toContain('WASTE RADAR');
        expect(html).toContain('DEMO DATA');
        expect(html).toContain('KA-17-G-5501');
        expect(html).toContain('/real-media/waste-auto-tipper.jpg');
      }
      if (tab === 'utilities') {
        expect(html).toContain('BESCOM');
        expect(html).toContain('1912');
        expect(html).toContain('9483191212');
        expect(html).toContain('F-04');
      }
      if (tab === 'civic' && sub === 'emergency') {
        expect(html).toContain('KA-17-G-0108');
        expect(html).toContain('KA-17-G-0808');
        expect(html).toContain('Core Emergency Portals (In-Panel)');
        expect(html).toContain('/real-media/portal-108-ambulance.jpg');
        expect(html).toContain('ENGAGED');
        expect(html).toContain('EMPTY');
      }
      if (tab === 'civic' && sub === 'cityPulse') {
        expect(html).toContain('CITYPULSE Live Outcome Index');
        expect(html).toContain('/citypulse');
        expect(html).toContain('CAG Report No. 11 of 2025');
        expect(html).toContain('Lake &amp; Stormwater Flood Sentinel');
        expect(html).toContain('DSCL Bin-less Waste (DWCC)');
        expect(html).toContain('Davangere Smart AI Daily Impact');
      }
      if (tab === 'civic' && sub === 'community') {
        expect(html).toContain('/real-media/');
      }
    }

    // Verify dedicated 8-Unit Ambulance Command Portal page renders cleanly
    const ambPortalHtml = renderToString(<AmbulancePortalPage />);
    expect(ambPortalHtml).toContain('DAVANGERE 108 AMBULANCE COMMAND PORTAL');
    expect(ambPortalHtml).toContain('KA-17-G-0108');
    expect(ambPortalHtml).toContain('KA-17-G-0808');
    expect(ambPortalHtml).toContain('360° Street View');
    expect(ambPortalHtml).toContain('Satellite + Lanes');

    // Verify dedicated /citypulse Open-Data Executive Outcome Dashboard renders cleanly
    const cityPulseHtml = renderToString(
      <CityPulseDashboardClient
        initialReports={SEED_DEMO_REPORTS}
        initialMissedTickets={SEED_MISSED_COLLECTIONS}
        initialOpsState={{
          vehicleBreakdowns: {},
          workerConfirmations: {},
          householdConfirmations: {},
        }}
        initialGvpHotspots={SEED_GVP_HOTSPOTS}
        initialUtilityNotices={SEED_UTILITY_NOTICES}
        initialNowEpochMs={Date.UTC(2026, 10, 28, 9, 0, 0)}
      />
    );
    expect(cityPulseHtml).toContain('CITYPULSE Open-Data Intelligence');
    expect(cityPulseHtml).toContain('360° Street View');
    expect(cityPulseHtml).toContain('Satellite + Lanes');
    expect(cityPulseHtml).toContain('CAG Report No. 11 of 2025');
    expect(cityPulseHtml).toContain('MCC A Block Water Tank Footpath Obstruction');
    expect(cityPulseHtml).toContain('Department SLA Accountability');
    expect(cityPulseHtml).toContain('Garbage Vulnerable Points (GVP)');
    expect(cityPulseHtml).toContain('/api/citypulse?format=csv');

    // Verify the Flagship Landing & Command Hub (/) renders cleanly in EN, KN & HI with interactive Before/After slider
    const flagshipEn = renderToString(
      <LocaleProvider initialLocale="en">
        <FlagshipOverviewClient
          initialReports={SEED_DEMO_REPORTS}
          initialMissedTickets={SEED_MISSED_COLLECTIONS}
          initialOpsState={{
            vehicleBreakdowns: {},
            workerConfirmations: {},
            householdConfirmations: {},
          }}
          initialGvpHotspots={SEED_GVP_HOTSPOTS}
          initialUtilityNotices={SEED_UTILITY_NOTICES}
          initialNowEpochMs={Date.UTC(2026, 10, 28, 9, 0, 0)}
        />
      </LocaleProvider>
    );
    expect(flagshipEn).toContain('Know Davangere. Fix what breaks.');
    expect(flagshipEn).toContain('Prove the impact.');
    expect(flagshipEn).toContain('Interactive Before / After Evidence Slider');
    expect(flagshipEn).toContain('Launch Live 3D City Map');
    expect(flagshipEn).toContain('The 5-Minute 1st-Place Demonstration Flow');
    expect(flagshipEn).toContain('Zero Fabricated Government APIs');

    const flagshipKn = renderToString(
      <LocaleProvider initialLocale="kn">
        <FlagshipOverviewClient
          initialReports={SEED_DEMO_REPORTS}
          initialMissedTickets={SEED_MISSED_COLLECTIONS}
          initialOpsState={{
            vehicleBreakdowns: {},
            workerConfirmations: {},
            householdConfirmations: {},
          }}
          initialGvpHotspots={SEED_GVP_HOTSPOTS}
          initialUtilityNotices={SEED_UTILITY_NOTICES}
          initialNowEpochMs={Date.UTC(2026, 10, 28, 9, 0, 0)}
        />
      </LocaleProvider>
    );
    expect(flagshipKn).toContain('ಪರಿಣಾಮವನ್ನು ಸಾಬೀತುಪಡಿಸಿ.');

    // Verify dedicated Karnataka Morning-Shift Waste Radar portal (/waste) renders cleanly (separate from Buses & Ambulances!)
    const wastePortalHtml = renderToString(
      <WastePortalClient
        initialMissedTickets={SEED_MISSED_COLLECTIONS}
        initialOpsState={{
          vehicleBreakdowns: {},
          workerConfirmations: {},
          householdConfirmations: {},
        }}
        initialGvpHotspots={SEED_GVP_HOTSPOTS}
      />
    );
    expect(wastePortalHtml).toContain('DAVANGERE WASTE RADAR');
    expect(wastePortalHtml).toContain('06:30–11:00 AM');
    expect(wastePortalHtml).toContain('Live Tracker');
    expect(wastePortalHtml).toContain('GVP Hotspots');
    expect(wastePortalHtml).toContain('DAVANGERE WARD');
    expect(wastePortalHtml).toContain('Vidyanagara');
    expect(wastePortalHtml).toContain('3D View');
    expect(wastePortalHtml).toContain('My Location');
    expect(wastePortalHtml).toContain('Desired Place');
    expect(wastePortalHtml).toContain('AI COACH');
    expect(wastePortalHtml).toContain('360° Tipper Now');

    // Verify dedicated 1st-Place Interactive Stage Pitch Presenter (/pitch) renders cleanly
    const pitchHtml = renderToString(
      <PitchDeckClient
        initialReports={SEED_DEMO_REPORTS}
        initialMissedTickets={SEED_MISSED_COLLECTIONS}
        initialOpsState={{
          vehicleBreakdowns: {},
          workerConfirmations: {},
          householdConfirmations: {},
        }}
        initialGvpHotspots={SEED_GVP_HOTSPOTS}
        initialUtilityNotices={SEED_UTILITY_NOTICES}
        initialNowEpochMs={Date.UTC(2026, 10, 28, 9, 0, 0)}
      />
    );
    expect(pitchHtml).toContain('1st-Place Stage Presenter');
    expect(pitchHtml).toContain('CAG REPORT NO. 11 OF 2025');
    expect(pitchHtml).toContain('30 / 85');

    // Verify Cinematic 3D Studio Entrance Stage renders cleanly with all 4 mission portals
    const cinemaHtml = renderToString(
      <StudioCinemaHero
        open
        onEnter3D={() => {}}
        onEnterSatellite={() => {}}
        onEnterAtlas={() => {}}
        onOpenStreetView={() => {}}
      />
    );
    expect(cinemaHtml).toContain('Davangere, Alive in');
    expect(cinemaHtml).toContain('Three Dimensions.');
    expect(cinemaHtml).toContain('Explore Live 3D City');
    expect(cinemaHtml).toContain('href="/waste"');
    expect(cinemaHtml).toContain('href="/citypulse"');
    expect(cinemaHtml).toContain('href="/ambulance"');
    expect(cinemaHtml).toContain('href="/pitch"');

    // Verify Stage 6 GIS Cartographic Overlay renders WGS84 readout, scale bar, and North compass
    const gisHtml = renderToString(
      <GisCartographyOverlay
        coordinate={[75.91957, 14.46798]}
        bearingDeg={18}
        altitudeMeters={420}
        modeLabel="3D Twin"
        fps={60}
      />
    );
    expect(gisHtml).toContain('14.46798° N, 75.91957° E');
    expect(gisHtml).toContain('EPSG:3857');
    expect(gisHtml).toContain('N 018°');

    // Verify Stage 8 Repair Memory Intelligence + 11-Step Judge Demo Panel renders cleanly
    const repairMemHtml = renderToString(
      <RepairMemoryPanel
        reports={SEED_DEMO_REPORTS}
        onReportsChange={() => {}}
      />
    );
    expect(repairMemHtml).toContain('Repair Memory Intelligence');
    expect(repairMemHtml).toContain('Judge Demo (11 Steps)');
    expect(repairMemHtml).toContain('Explainable Scoring Factors');
    expect(repairMemHtml).toContain('SIMULATED DEMO');

    // Verify the new Editorial Architectural Flagship Site (/) with live 3D Diorama renders cleanly
    const flagshipSiteHtml = renderToString(
      <LocaleProvider initialLocale="en">
        <DavangereFlagshipSite
          initialReports={SEED_DEMO_REPORTS}
          initialMissedTickets={SEED_MISSED_COLLECTIONS}
          initialOpsState={{
            vehicleBreakdowns: {},
            workerConfirmations: {},
            householdConfirmations: {},
          }}
          initialGvpHotspots={SEED_GVP_HOTSPOTS}
          initialUtilityNotices={SEED_UTILITY_NOTICES}
          initialNowEpochMs={Date.UTC(2026, 10, 28, 9, 0, 0)}
        />
      </LocaleProvider>
    );
    expect(flagshipSiteHtml).toContain('alive in living 3D.');
    expect(flagshipSiteHtml).toContain('Launch Interactive 3D &amp; Satellite Map');
    expect(flagshipSiteHtml).toContain('LIVE 3D TWIN');
    expect(flagshipSiteHtml).toContain('Davangere Railway Station');
    expect(flagshipSiteHtml).toContain('Interactive Before / After Evidence Slider');
    expect(flagshipSiteHtml).toContain('href="/map"');
    expect(flagshipSiteHtml).toContain('href="/waste"');
    expect(flagshipSiteHtml).toContain('href="/citypulse"');
    expect(flagshipSiteHtml).toContain('href="/ambulance"');
    expect(flagshipSiteHtml).toContain('href="/pitch"');
  });

  it('builds valid finite Three.js curves, shapes, and ambulance routes with zero NaN', () => {
    // Verify real OSM water polygons triangulate cleanly
    for (const poly of REAL_DAVANGERE_WATERS) {
      const pts2d = poly.map((c) => {
        const w = projectToWorld(c);
        return new THREE.Vector2(w.x, -w.z);
      });
      const shape = new THREE.Shape(pts2d);
      const geo = new THREE.ShapeGeometry(shape);
      expect(geo.attributes.position?.count ?? 0).toBeGreaterThan(3);
    }

    // Verify all 10 bus route curves and emergency route produce finite points & tangents
    for (const route of BUS_ROUTES) {
      const pts3 = route.coordinates
        .filter((_, idx) => idx % 2 === 0 || idx === route.coordinates.length - 1)
        .map((c) => projectToWorld(c));
      expect(pts3.length).toBeGreaterThanOrEqual(2);
      const curve = new THREE.CatmullRomCurve3(pts3);
      for (const t of [0, 0.25, 0.5, 0.75, 0.99]) {
        const pt = curve.getPoint(t);
        const tan = curve.getTangent(t);
        expect(Number.isFinite(pt.x)).toBe(true);
        expect(Number.isFinite(pt.z)).toBe(true);
        expect(Number.isFinite(tan.x)).toBe(true);
      }
    }

    const ambCurve = new THREE.CatmullRomCurve3(EMERGENCY_GREENWAVE_ROUTE.map(projectToWorld));
    expect(Number.isFinite(ambCurve.getPoint(0.5).x)).toBe(true);

    // Verify all 8 ambulance fleet indices map to valid routes
    expect(DEMO_AMBULANCE_FLEET.length).toBe(8);
    for (const amb of DEMO_AMBULANCE_FLEET) {
      expect(amb.routeIndex === -1 || (amb.routeIndex >= 0 && amb.routeIndex < BUS_ROUTES.length)).toBe(true);
    }
    expect(SEED_DEMO_REPORTS.every((r) => Boolean(r.photoDataUrl))).toBe(true);
    expect(SEED_LOST_FOUND.every((item) => Boolean(item.imageUrl))).toBe(true);

    // Verify rails & all 30 detailed Davangere landmarks map cleanly to real stops & finite coords
    expect(REAL_DAVANGERE_RAILS.length).toBeGreaterThan(0);
    expect(DAVANGERE_LANDMARKS.length).toBeGreaterThanOrEqual(28);
    const validStopIds = new Set(BUS_STOP_PASSPORTS.map((s) => s.id));
    for (const lm of DAVANGERE_LANDMARKS) {
      expect(validStopIds.has(lm.nearestStopId)).toBe(true);
      expect(lm.description.length).toBeGreaterThan(30);
      expect(lm.highlights.length).toBeGreaterThanOrEqual(3);
      const w = projectToWorld(lm.simCoordinate ?? lm.coordinate);
      expect(Number.isFinite(w.x)).toBe(true);
      expect(Number.isFinite(w.z)).toBe(true);
    }
    expect(BUS_ROUTES.length).toBe(14);
    expect(DEMO_VEHICLE_SEEDS.length).toBeGreaterThanOrEqual(24);
    expect(BUS_STOP_PASSPORTS.length).toBe(26);
  });
});
