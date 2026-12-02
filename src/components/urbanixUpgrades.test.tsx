import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ThemeProvider } from '@/i18n/ThemeContext';
import { LocaleProvider } from '@/i18n/LocaleContext';
import { getUrbanixCopy, localizeDomainText } from '@/i18n/urbanixUiCopy';
import { getLandingCopy } from '@/i18n/landingCopy';
import { UrbanixLogo } from './UrbanixLogo';
import { Emergency108App } from './Emergency108App';
import { CityPulseRoadsApp } from './CityPulseRoadsApp';
import { SmartBusApp } from './SmartBusApp';
import { WasteTipperApp } from './WasteTipperApp';
import { GameLeaderboardView } from './GameLeaderboardView';
import { OfficialRecordsPortal } from './OfficialRecordsPortal';
import { CityPulseIssueRadarMap, projectCoordToRadarPercent } from './CityPulseIssueRadarMap';
import { UrbanixMobileApp } from './UrbanixMobileApp';
import { MobilePhonePreviewStudio } from './MobilePhonePreviewStudio';
import { DEMO_ROAD_SECTIONS } from '@/domain/roadtraceEngine';
import { formatGeoTagOverlayLines, resolveNearestDavangereWard } from '@/lib/geoTagPhoto';

describe('URBANIX Upgrades Verification (i18n, 108 Zero-Typing SOS, Direct Numbers & Theme)', () => {
  it('renders 108 Emergency with zero-typing 1-tap situation tiles, Voice SOS and direct private crew numbers', () => {
    const html = renderToStaticMarkup(
      <ThemeProvider>
        <Emergency108App
          locale="en"
          userCoordinate={[75.9154, 14.4581]}
          greenWaveActive={false}
          onToggleGreenWave={() => {}}
          onFocusMap={() => {}}
          onTriggerNearbyToast={() => {}}
        />
      </ThemeProvider>
    );
    expect(html).toContain('SOS — Nearest Empty Ambulance Now');
    expect(html).toContain('Speak Emergency (Voice SOS)');
    expect(html).toContain('Heart / Chest Pain');
    expect(html).toContain('Accident / Bleeding');
    expect(html).toContain('Breathing / Oxygen');
    expect(html).toContain('Pregnancy / Delivery');
    expect(html).toContain('tel:08192253850');
    expect(html).toContain('08192-259050');
    expect(html).toContain('08192-266000');
    expect(html).not.toContain('+91 90000 00108');
  });

  it('translates ALL 4 workspaces thoroughly into Kannada (kn) and Hindi (hi)', () => {
    const ambKn = renderToStaticMarkup(
      <ThemeProvider>
        <Emergency108App
          locale="kn"
          userCoordinate={[75.9154, 14.4581]}
          greenWaveActive={false}
          onToggleGreenWave={() => {}}
          onFocusMap={() => {}}
          onTriggerNearbyToast={() => {}}
        />
      </ThemeProvider>
    );
    expect(ambKn).toContain('108 ತುರ್ತು ಸೇವೆ');
    expect(ambKn).toContain('ಹೃದಯ / ಎದೆ ನೋವು');
    expect(ambKn).toContain('ಮಾತನಾಡಿ ತಿಳಿಸಿ (ಧ್ವನಿ SOS)');
    expect(ambKn).toContain('ನೇರ ಕರೆ (ಸಿಬ್ಬಂದಿ)');
    expect(ambKn).toContain('ಬಾಪೂಜಿ ಆಸ್ಪತ್ರೆ');

    const cpKn = renderToStaticMarkup(
      <ThemeProvider>
        <CityPulseRoadsApp
          reports={[]}
          locale="kn"
          dropPinMode={false}
          droppedPin={null}
          onToggleDropPinMode={() => {}}
          onUseCurrentGpsForReport={() => {}}
          onFocusMap={() => {}}
          onReportCreated={() => {}}
          onReportUpdated={() => {}}
        />
      </ThemeProvider>
    );
    expect(cpKn).toContain('ರಸ್ತೆ ಇತಿಹಾಸ');
    expect(cpKn).toContain('ಮೊದಲು');
    expect(cpKn).toContain('ನಂತರ');
    expect(cpKn).toContain('ರಸ್ತೆ ಸ್ಥಿತಿ');
    expect(cpKn).toContain('ನಕ್ಷೆಯಲ್ಲಿ ತೋರಿಸಿ');

    const busKn = renderToStaticMarkup(
      <ThemeProvider>
        <SmartBusApp
          vehicles={[]}
          reports={[]}
          locale="kn"
          userCoordinate={[75.9154, 14.4581]}
          watchPlace={null}
          onSetWatchPlace={() => {}}
          onFocusMap={() => {}}
        />
      </ThemeProvider>
    );
    expect(busKn).toContain('ಸ್ಮಾರ್ಟ್ ಬಸ್');
    expect(busKn).toContain('ನಿಖರ ಟಿಕೆಟ್ ದರ');

    const wasteHi = renderToStaticMarkup(
      <ThemeProvider>
        <WasteTipperApp wasteVehicles={[]} locale="hi" onFocusMap={() => {}} />
      </ThemeProvider>
    );
    expect(wasteHi).toContain('कचरा वाहन ट्रैकर');
    expect(wasteHi).toContain('आपकी सड़क पर आने वाली निर्धारित कचरा गाड़ी:');
    expect(getUrbanixCopy('kn').themeLight).toBe('ಬೆಳಕು');
    expect(localizeDomainText('Chigateri General (District) Hospital', 'kn')).toBe(
      'ಚಿಗಟೇರಿ ಜಿಲ್ಲಾ ಆಸ್ಪತ್ರೆ'
    );
  });

  it('renders exact uploaded URBANIX geometric monogram logo and full EN/KN/HI copy', () => {
    const logoHtml = renderToStaticMarkup(
      <ThemeProvider>
        <UrbanixLogo size={36} />
      </ThemeProvider>
    );
    expect(logoHtml).toContain('/urbanix-monogram-dark.png');
    expect(getLandingCopy('en').heroTitle).toBe('Civic operations software for Davangere');
    expect(getLandingCopy('kn').heroTitle).toContain('ದಾವಣಗೆರೆ');
    expect(getLandingCopy('hi').heroTitle).toContain('दावणगेरे');
    expect(getLandingCopy('en').navPrimaryCta).toBe('Open city simulator');
  });

  it('renders Full-Width Game Leaderboard (9 authentic Davangere contractors) and Official Records Portal (zero fake phones)', () => {
    const lbHtml = renderToStaticMarkup(
      <ThemeProvider>
        <GameLeaderboardView locale="en" onLocateRoadOnMap={() => {}} />
      </ThemeProvider>
    );
    expect(lbHtml).toContain('Udayshivakumar Infra Limited (UIPL)');
    expect(lbHtml).toContain('KVR Group');
    expect(lbHtml).toContain('PNC Infratech Limited');
    expect(lbHtml).toContain('IRCON International Limited');
    expect(lbHtml).toContain('Manjappa Harvi');
    expect(lbHtml).toContain('Sri Laxmi Construction');
    // Authentic company & authority logos on leaderboard
    expect(lbHtml).toContain('/real-media/logos/pnc-infratech-logo.png');
    expect(lbHtml).toContain('/real-media/logos/ircon-logo.png');
    expect(lbHtml).toContain('/real-media/logos/uipl-logo.png');
    expect(lbHtml).toContain('/real-media/logos/kvr-group-logo.png');
    expect(lbHtml).toContain('/real-media/logos/dscl-logo.png');
    expect(lbHtml).toContain('/real-media/logos/nhai-logo.png');

    const recHtml = renderToStaticMarkup(
      <ThemeProvider>
        <OfficialRecordsPortal locale="en" onOpenLeaderboard={() => {}} />
      </ThemeProvider>
    );
    expect(recHtml).toContain('08192-234444');
    expect(recHtml).toContain('08192-259050');
    expect(recHtml).toContain('08192-253850');
    expect(recHtml).toContain('08192-266000');
    expect(recHtml).toContain('1800-425-6020');
    expect(recHtml).not.toContain('90000 00108');
    // Authentic government/hospital/utility emblems & official registry authentication seals
    expect(recHtml).toContain('/real-media/logos/karnataka-govt-seal.png');
    expect(recHtml).toContain('/real-media/logos/dscl-logo.png');
    expect(recHtml).toContain('/real-media/logos/bescom-logo.png');
    expect(recHtml).toContain('/real-media/logos/nhai-logo.png');
    expect(recHtml).toContain('/real-media/logos/ceg-kppp-logo.png');
    expect(recHtml).toContain('/real-media/landmarks/emblem-jjmmc-bapuji.jpg');
    expect(recHtml).toContain('/real-media/landmarks/emblem-ssims.png');
    expect(recHtml).toContain('/real-media/landmarks/emblem-ksrtc.png');
    expect(recHtml).toContain('KA-17 · ULB-001');
    expect(recHtml).toContain('AUTHENTICATED PUBLIC RECORD');
  });

  it('renders realistic Esri Web Mercator 2D Issue Radar Map (no stretched SVG ovals) & formats auto GPS geo-tag metadata', () => {
    const radarHtml = renderToStaticMarkup(
      <ThemeProvider>
        <CityPulseIssueRadarMap
          reports={[]}
          sections={DEMO_ROAD_SECTIONS}
          locale="en"
          onFocusMap={() => {}}
          onOpenFull2DMap={() => {}}
        />
      </ThemeProvider>
    );
    expect(radarHtml).toContain('server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map');
    expect(radarHtml).toContain('aspect-[16/10]');
    expect(radarHtml).not.toContain('preserveAspectRatio="none"');
    expect(radarHtml).toContain('#E11D48');

    const mccPos = projectCoordToRadarPercent([75.9144, 14.4552]);
    expect(mccPos.xPct).toBeGreaterThan(20);
    expect(mccPos.xPct).toBeLessThan(80);
    expect(mccPos.yPct).toBeGreaterThan(20);
    expect(mccPos.yPct).toBeLessThan(80);

    const wardLabel = resolveNearestDavangereWard([75.9144, 14.4552]);
    expect(wardLabel).toContain('Ward 14');
    expect(wardLabel).toContain('Davangere');

    const overlay = formatGeoTagOverlayLines({
      coordinate: [75.9144, 14.4552],
      accuracyM: 10,
      source: 'live_gps',
      wardLabel,
      capturedAtIso: '2026-12-02T01:45:00.000Z',
    });
    expect(overlay.coordsLine).toContain('LAT 14.455200°N');
    expect(overlay.coordsLine).toContain('LNG 75.914400°E');
    expect(overlay.coordsLine).toContain('LIVE GPS ±10m');
    expect(overlay.timestampLine).toContain('IST');
  });

  it('renders native URBANIX Mobile App in both iOS and Android modes plus live Android/iOS Preview Studio', () => {
    const iosHtml = renderToStaticMarkup(
      <ThemeProvider>
        <LocaleProvider>
          <UrbanixMobileApp platform="ios" embeddedInFrame />
        </LocaleProvider>
      </ThemeProvider>
    );
    expect(iosHtml).toContain('data-mobile-os="ios"');
    expect(iosHtml).toContain('Open Live Geo-Tag Camera');
    expect(iosHtml).toContain('CityPulse Roads');
    expect(iosHtml).toContain('Smart City Bus');
    expect(iosHtml).toContain('108 Emergency');
    expect(iosHtml).toContain('Waste Radar');
    expect(iosHtml).toContain('Contractor Leaderboard');
    expect(iosHtml).toContain('Official Davangere Records');
    expect(iosHtml).toContain('server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map');

    const androidHtml = renderToStaticMarkup(
      <ThemeProvider>
        <LocaleProvider>
          <UrbanixMobileApp platform="android" embeddedInFrame />
        </LocaleProvider>
      </ThemeProvider>
    );
    expect(androidHtml).toContain('data-mobile-os="android"');
    expect(androidHtml).toContain('Quick Geo-Tag Camera Report');

    const studioHtml = renderToStaticMarkup(
      <ThemeProvider>
        <LocaleProvider>
          <MobilePhonePreviewStudio
            locale="en"
            reports={[]}
            vehicles={[]}
            wasteVehicles={[]}
            userLocation={{ coordinate: [75.9154, 14.4581], label: 'AVK Road' }}
            onRequestGps={() => {}}
            onReportCreated={() => {}}
            onReportUpdated={() => {}}
          />
        </LocaleProvider>
      </ThemeProvider>
    );
    expect(studioHtml).toContain('iOS (iPhone)');
    expect(studioHtml).toContain('Android (Pixel)');
    expect(studioHtml).toContain('data-device-frame="ios"');
    expect(studioHtml).toContain('Open /mobile Fullscreen');
  });
});
