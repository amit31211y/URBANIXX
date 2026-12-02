/**
 * Complete Whole-Site EN / ಕನ್ನಡ / हिंदी UI Dictionary & Dynamic Domain Localizer
 * covering EVERY screen, card, badge, status, metric, button, and modal across URBANIX.
 */

import type { Locale } from '@/domain/types';

export interface UrbanixCopy {
  // Brand & Top Bar
  brandSub: string;
  cityBadge: string;
  navHome: string;
  navRoads: string;
  navBus: string;
  navAmb: string;
  navWaste: string;
  navSim: string;
  themeLight: string;
  themeDark: string;
  gpsDetecting: string;
  gpsLive: string;
  gpsReady: string;
  gpsDemoPin: string;

  // Map Controls
  map3D: string;
  map2D: string;
  mapStreetView: string;
  splitView: string;
  skyDay: string;
  skyGolden: string;
  skyNight: string;
  dropPinActiveBanner: string;
  cancelPinDrop: string;
  layersTitle: string;
  layerBuses: string;
  layerBusStops: string;
  layerAmbulances: string;
  layerHospitals: string;
  layerRoadDefects: string;
  layerWaste: string;
  ambNearbyTitle: string;

  // Home Control Centre
  welcome: string;
  tagline: string;
  servicesHeading: string;
  expand360: string;
  flagshipBadge: string;
  roadsTitle: string;
  roadsDesc: string;
  busTitle: string;
  busDesc: string;
  ambTitle: string;
  ambDesc: string;
  wasteTitle: string;
  wasteDesc: string;
  citySnapshot: string;
  demoSimStored: string;
  statReports: string;
  statSimBuses: string;
  statAmbUnits: string;
  statTippers: string;
  transparencyNote: string;

  // CityPulse ROADTRACE
  cpSubtitle: string;
  cpTabMemory: string;
  cpTabReport: string;
  cpTabLeaderboard: string;
  cpTabReports: string;
  cpEarlyWarnings: string;
  cpActiveLabel: string;
  cpAllWards: string;
  cpAllRoadTypes: string;
  cpSmartRoad: string;
  cpArterial: string;
  cpWardStreet: string;
  cpBefore: string;
  cpAfter: string;
  cpCondition: string;
  cpDurability: string;
  cpRecurring: string;
  cpInsufficientData: string;
  cpNoPhotoYet: string;
  cpLocateMap: string;
  cpReportRecurrence: string;
  cpActiveInvestigations: string;
  cpAfterRepair: string;
  cpSuspectedUnconfirmed: string;
  cpReportSub: string;
  cpAiPhotoCheck: string;
  cpUploadPhotos: string;
  cpAddMorePhotos: string;
  cpExactLocation: string;
  cpUseMyGps: string;
  cpDropPinOnMap: string;
  cpClickMapNow: string;
  cpPinDropped: string;
  cpTitlePlaceholder: string;
  cpDescPlaceholder: string;
  cpSubmitReport: string;
  cpSubmitting: string;
  cpOptionalSample: string;
  cpLeaderboardTitle: string;
  cpClickContractorHint: string;
  cpContractorsRank: string;
  cpRoadsRank: string;
  cpDaysSinceRepair: string;
  cpDaysSinceCompletion: string;
  cpSolvedWorks: string;
  cpWorkOrder: string;
  cpContractValue: string;
  cpDlpWarranty: string;
  cpHoldingStrong: string;
  cpReopened: string;
  cpOfficialDisputeLog: string;
  cpDisputePlaceholder: string;
  cpSubmitBtn: string;
  cpPriority: string;
  cpCatPothole: string;
  cpCatFootpath: string;
  cpCatDrainage: string;
  cpCatBusStop: string;
  cpCatStreetlight: string;

  // ROADTRACE IRC:82, DLP Warranty, Complaint Dossier & Ward Analytics
  cpWarrantyActive: string;
  cpWarrantyExpired: string;
  cpWarrantyUnlinked: string;
  cpMonthsLeft: string;
  cpIrcSmall: string;
  cpIrcMedium: string;
  cpIrcLarge: string;
  cpIrcDepth: string;
  cpIrcWidth: string;
  cpIrcRepairMethod: string;
  cpIrcAdvisory: string;
  cpShowAiBox: string;
  cpShowRawPhoto: string;
  cpDossierReadyBadge: string;
  cpDossierTitle: string;
  cpDossierCopyBtn: string;
  cpDossierCopied: string;
  cpDossierPrintBtn: string;
  cpDossierOfficerRole: string;
  cpDossierTenderWo: string;
  cpDossierPavement: string;
  cpDossierChannelsTitle: string;
  cpDossierDemoNote: string;
  cpWardAnalyticsTitle: string;
  cpWardAnalyticsSub: string;
  cpTotalIdentified: string;
  cpVerifiedRepaired: string;
  cpOpenDefects: string;
  cpUnderActiveDlp: string;
  cpResolvedPct: string;
  cpTapWardFilter: string;
  cpContractsTab: string;
  cpZeroExtraSpendTitle: string;
  cpZeroExtraSpendDesc: string;
  cpUnderActiveContract: string;
  cpTenureEnded: string;
  cpNoContractRecord: string;
  cpSearchContractPlaceholder: string;
  cpFilterAllContracts: string;
  cpFilterUnderContract: string;
  cpFilterEnded: string;
  cpReportFreeWarrantyBtn: string;
  cpPublicDirTitle: string;
  cpPublicDirSub: string;
  cpVerifyKpppBtn: string;
  cpOneLikeLimitNote: string;
  cpConfirmedOneOfOne: string;
  cpConfirmIssueBtn: string;
  cpHighway: string;

  // Smart Bus
  busHeaderSub: string;
  busClosestTitle: string;
  busTrackLive: string;
  busSearchPlaceholder: string;
  busFromStop: string;
  busToStop: string;
  busExactFare: string;
  busOrdinary: string;
  busExpressAc: string;
  busDistTime: string;
  busLiveTimeline: string;
  busCurrentlyNear: string;
  busHeadingTo: string;
  busFocusOnMap: string;
  busLivePill: string;
  busArrived: string;
  busPassed: string;
  busUpcoming: string;
  busSetHomeAlert: string;
  busQrBoard: string;
  busNextPhoto: string;
  busFreqNote: string;
  busStopsLabel: string;
  busShelterTitle: string;
  busShelterTapHint: string;
  busAlertNearStop: string;
  busTrackStopByStop: string;

  // 108 Emergency (Zero-Typing Visual Triage + Voice SOS + Direct Crew Numbers)
  ambHeaderTitle: string;
  ambHeaderSub: string;
  ambSosBannerTitle: string;
  ambSosBannerSub: string;
  ambSosBtn: string;
  ambQuickTriageTitle: string;
  ambQuickTriageSub: string;
  ambVoiceBtn: string;
  ambVoiceListening: string;
  ambSearchPlaceholder: string;
  ambNearestMatch: string;
  ambDirectCrewLabel: string;
  ambCallCrewDirect: string;
  ambCall108: string;
  ambGreenWaveOn: string;
  ambGreenWaveOff: string;
  ambOnboardEquipment: string;
  ambTestAlert: string;
  ambFocusOnMap: string;
  ambHospitalsTitle: string;
  ambFleetTitle: string;
  ambStatusEmpty: string;
  ambStatusEngaged: string;
  ambSitCardiac: string;
  ambSitTrauma: string;
  ambSitBreathing: string;
  ambSitMaternity: string;
  ambSitNeuro: string;
  ambSitPoisonBurn: string;

  // Waste Intelligence
  wasteHeaderTitle: string;
  wasteHeaderSub: string;
  wasteYourRoad: string;
  wasteVehicleLinePrefix: string;
  wasteShiftMorningLive: string;
  wasteShiftPreviewBadge: string;
  wasteShiftCompleted: string;
  wasteNextMorningWindow: string;
  wasteMorningOnlyExplain: string;
  wasteArrivingIn: string;
  wastePassedToday: string;
  wastePreviewMorningBtn: string;
  wasteExitPreviewBtn: string;
  wasteHomeAlert: string;
  wasteDemoCall: string;
  wasteReportMissed: string;
  wasteFleetHeading: string;
  wasteTapToFocus: string;
  wasteVerificationTitle: string;
  wasteHotspotsTitle: string;
  wasteSteps: [string, string, string, string, string];
  wasteEndDemoCall: string;
}

const EN_COPY: UrbanixCopy = {
  brandSub: 'Road Memory · Smart Transit · 108 · Waste Twin',
  cityBadge: 'Davangere',
  navHome: 'Control Centre',
  navRoads: 'CityPulse',
  navBus: 'Smart Bus',
  navAmb: '108 Emergency',
  navWaste: 'Waste',
  navSim: 'Full 360°',
  themeLight: 'Light',
  themeDark: 'Dark',
  gpsDetecting: 'Detecting GPS...',
  gpsLive: 'GPS Live',
  gpsReady: 'GPS Ready',
  gpsDemoPin: 'Davangere Pin',

  map3D: '3D Simulator',
  map2D: '2D Map',
  mapStreetView: 'Street View',
  splitView: 'Split View',
  skyDay: 'Day',
  skyGolden: 'Golden',
  skyNight: 'Night',
  dropPinActiveBanner: 'Pin Drop Mode — Click anywhere on the 3D or 2D map to lock exact defect location',
  cancelPinDrop: 'Cancel',
  layersTitle: 'Simulator Layers',
  layerBuses: 'Simulated Buses',
  layerBusStops: '3D Bus Shelters',
  layerAmbulances: '108 Ambulances',
  layerHospitals: 'Hospital Pins',
  layerRoadDefects: 'ROADTRACE Pins',
  layerWaste: 'Garbage Vehicles',
  ambNearbyTitle: 'Ambulance Nearby!',

  welcome: 'Welcome to Davangere',
  tagline: 'Every road has a history. Every civic service on one live map.',
  servicesHeading: 'City Services',
  expand360: 'Expand Full 360° Map →',
  flagshipBadge: 'ROADTRACE',
  roadsTitle: 'CityPulse • ROADTRACE',
  roadsDesc: 'Road memory, matched before/after proof, leaderboard & AI photo report',
  busTitle: 'Smart Bus',
  busDesc: 'Live stop-by-stop bus tracker, exact ₹ stage fares, 14 routes & QR stops',
  ambTitle: '108 Emergency',
  ambDesc: '1-tap visual triage, voice SOS, direct crew numbers & Green-Wave',
  wasteTitle: 'Waste Intelligence',
  wasteDesc: 'Assigned pickup vehicle, morning shift schedule & missed-pickup reporting',
  citySnapshot: 'City Snapshot',
  demoSimStored: 'DEMO SIM · STORED',
  statReports: 'Reports',
  statSimBuses: 'Sim Buses',
  statAmbUnits: '108 Units',
  statTippers: 'Tippers',
  transparencyNote:
    'Verified Davangere EPSG:3857 GIS coordinates. Fleet telemetry, contractors, direct demo numbers & RRI figures are clearly labelled synthetic DEMO records.',

  cpSubtitle: 'Every road has a history. Every repair has evidence.',
  cpTabMemory: 'Road Memory',
  cpTabReport: 'Report Issue',
  cpTabLeaderboard: 'Leaderboard',
  cpTabReports: 'Reports',
  cpEarlyWarnings: 'Early Warning Alerts (DEMO)',
  cpActiveLabel: 'Active',
  cpAllWards: 'All Wards',
  cpAllRoadTypes: 'All Road Types',
  cpSmartRoad: 'Smart Road',
  cpArterial: 'Arterial',
  cpWardStreet: 'Ward Street',
  cpBefore: 'BEFORE',
  cpAfter: 'AFTER',
  cpCondition: 'Condition',
  cpDurability: 'Durability',
  cpRecurring: 'Recurring',
  cpInsufficientData: 'Insufficient data',
  cpNoPhotoYet: 'No verified before/after photo pair logged yet — excluded from public ranking.',
  cpLocateMap: 'Locate on Map',
  cpReportRecurrence: 'Report Recurrence',
  cpActiveInvestigations: 'Active Recurrence Investigations',
  cpAfterRepair: 'days after repair',
  cpSuspectedUnconfirmed: 'Suspected (Unconfirmed)',
  cpReportSub: 'Attach multiple road photos & pin the exact location on the map.',
  cpAiPhotoCheck: 'AI Photo Check',
  cpUploadPhotos: 'Add Defect Photos (Multiple Allowed)',
  cpAddMorePhotos: '+ Add More Photos',
  cpExactLocation: 'Exact Defect Location',
  cpUseMyGps: 'Use My Exact GPS',
  cpDropPinOnMap: 'Drop Pin on Map',
  cpClickMapNow: 'Click on Map Now...',
  cpPinDropped: 'Exact Map Pin Locked',
  cpTitlePlaceholder: 'Brief issue title...',
  cpDescPlaceholder: 'Describe severity and landmark...',
  cpSubmitReport: 'Submit Geotagged Report',
  cpSubmitting: 'Submitting...',
  cpOptionalSample: 'Optional: Test AI verifier without uploading',
  cpLeaderboardTitle: 'Contractor & Road Accountability Leaderboard',
  cpClickContractorHint: 'Tap any contractor to inspect solved works, matched photos & days since repair',
  cpContractorsRank: 'Contractors Rank (CPI)',
  cpRoadsRank: 'Roads Rank (RRI)',
  cpDaysSinceRepair: 'days since repair',
  cpDaysSinceCompletion: 'days since completion',
  cpSolvedWorks: 'Solved Road Works & Durability',
  cpWorkOrder: 'Work Order',
  cpContractValue: 'Contract Value',
  cpDlpWarranty: 'DLP Warranty',
  cpHoldingStrong: 'Holding Strong',
  cpReopened: 'Reopened',
  cpOfficialDisputeLog: 'Official Response & Dispute Log',
  cpDisputePlaceholder: 'Log contractor response or dispute...',
  cpSubmitBtn: 'Submit',
  cpPriority: 'Priority',
  cpCatPothole: 'Road Pothole / Crater',
  cpCatFootpath: 'Damaged Footpath / Pavers',
  cpCatDrainage: 'Waterlogging / Blocked Drain',
  cpCatBusStop: 'Bus Shelter Damage',
  cpCatStreetlight: 'Streetlight Outage',

  cpWarrantyActive: 'ACTIVE WARRANTY (DLP)',
  cpWarrantyExpired: 'WARRANTY EXPIRED',
  cpWarrantyUnlinked: 'UNLINKED CONTRACT',
  cpMonthsLeft: 'mo left',
  cpIrcSmall: 'Small (IRC:82)',
  cpIrcMedium: 'Medium (IRC:82)',
  cpIrcLarge: 'Large / Deep (IRC:82)',
  cpIrcDepth: 'Ref Depth',
  cpIrcWidth: 'Ref Width',
  cpIrcRepairMethod: 'Prescribed Repair',
  cpIrcAdvisory: 'AI-assisted visual triage pending field measurement by an authorised engineer.',
  cpShowAiBox: 'AI Box ON',
  cpShowRawPhoto: 'Raw Photo',
  cpDossierReadyBadge: 'COMPLAINT READY',
  cpDossierTitle: 'Official Civic Evidence Dossier',
  cpDossierCopyBtn: 'Copy Dossier (DCC / 1902)',
  cpDossierCopied: 'Copied to Clipboard',
  cpDossierPrintBtn: 'Print / PDF',
  cpDossierOfficerRole: 'Authority Role',
  cpDossierTenderWo: 'Tender / Work Order (DEMO)',
  cpDossierPavement: 'Pavement Spec',
  cpDossierChannelsTitle: 'Official Davangere Channels',
  cpDossierDemoNote: 'Tender & contractor links are labelled DEMO pending live KPPP feed.',
  cpWardAnalyticsTitle: 'Ward-Wise Road Health Analytics',
  cpWardAnalyticsSub: 'Identified vs. verified repaired & active DLP warranty share',
  cpTotalIdentified: 'Identified',
  cpVerifiedRepaired: 'Repaired',
  cpOpenDefects: 'Open',
  cpUnderActiveDlp: 'Under DLP',
  cpResolvedPct: 'Resolved',
  cpTapWardFilter: 'Tap any ward bar to filter road memory',
  cpContractsTab: 'Contracts & DLP',
  cpZeroExtraSpendTitle: 'Zero Extra Public Spend — Active Contract Shield',
  cpZeroExtraSpendDesc:
    'When potholes appear during a contractor’s active DLP tenure, neither citizens nor the government should pay extra — demand a joint engineering warranty inspection under their retained security deposit.',
  cpUnderActiveContract: 'STILL UNDER CONTRACT · ZERO EXTRA SPEND',
  cpTenureEnded: 'TENURE ENDED · ROUTINE BUDGET',
  cpNoContractRecord: 'NO CONTRACT LINKED · CHECK KPPP',
  cpSearchContractPlaceholder: 'Search road, ward, or Davangere contractor (e.g. UIPL, KVR, Mandipet)...',
  cpFilterAllContracts: 'All Corridors',
  cpFilterUnderContract: 'Active Contract',
  cpFilterEnded: 'Tenure Ended',
  cpReportFreeWarrantyBtn: 'Report Under Warranty',
  cpPublicDirTitle: 'Publicly Documented Davangere City Road Contractors',
  cpPublicDirSub:
    'Verified from DSCL, KPPP, PWD & NHAI public records. Zero fabricated blame — verify live DLP expiry directly on KPPP.',
  cpVerifyKpppBtn: 'Verify Live DLP on KPPP',
  cpOneLikeLimitNote: 'Fair Voting: Strictly 1 confirmation per citizen per report (server + cookie enforced).',
  cpConfirmedOneOfOne: 'Confirmed (1/1)',
  cpConfirmIssueBtn: 'Confirm',
  cpHighway: 'Highway / Bypass',

  busHeaderSub: 'Live Stop-by-Stop Tracker • Exact ₹ Stage Fares • 14 Routes',
  busClosestTitle: 'Closest Bus To Your GPS',
  busTrackLive: 'Track Live',
  busSearchPlaceholder: 'Search route number, stop or destination (e.g. BIET, 101)...',
  busFromStop: 'Boarding Stop',
  busToStop: 'Destination Stop',
  busExactFare: 'Exact Ticket Fare',
  busOrdinary: 'Ordinary',
  busExpressAc: 'Express / AC',
  busDistTime: 'Distance · Time',
  busLiveTimeline: 'Live Stop-by-Stop Progress',
  busCurrentlyNear: 'Currently near',
  busHeadingTo: 'Heading to',
  busFocusOnMap: 'Focus Bus on Map',
  busLivePill: 'LIVE BUS',
  busArrived: 'Arrived',
  busPassed: 'Departed',
  busUpcoming: 'Upcoming',
  busSetHomeAlert: 'Set Home Stop Alert',
  busQrBoard: 'QR Stop Board',
  busNextPhoto: 'Next Photo',
  busFreqNote: 'Freq: every 12–15 min (Demo schedule)',
  busStopsLabel: 'stops',
  busShelterTitle: 'Bus Shelter',
  busShelterTapHint: 'Tap any route below to open its live stop-by-stop tracker & exact stage fare:',
  busAlertNearStop: 'Alert Near Stop',
  busTrackStopByStop: 'Track Stop-by-Stop & Fares',

  ambHeaderTitle: '108 Emergency Response',
  ambHeaderSub: 'Zero-Typing 1-Tap Triage • Direct Crew Contact • Hospitals',
  ambSosBannerTitle: 'Medical Emergency? No Typing Needed!',
  ambSosBannerSub: '1 tap finds the nearest available ambulance with direct crew number & Green-Wave.',
  ambSosBtn: 'SOS — Nearest Empty Ambulance Now',
  ambQuickTriageTitle: 'Tap Patient Situation (No Typing)',
  ambQuickTriageSub: 'Matches the right medical equipment immediately',
  ambVoiceBtn: 'Speak Emergency (Voice SOS)',
  ambVoiceListening: 'Listening... Speak condition now',
  ambSearchPlaceholder: 'Optional: type symptoms if able...',
  ambNearestMatch: 'Matched Equipped Ambulance',
  ambDirectCrewLabel: 'Direct Ambulance Crew Contact (Demo)',
  ambCallCrewDirect: 'Call Crew Direct',
  ambCall108: 'Call 108 Dispatch',
  ambGreenWaveOn: 'Green-Wave Active',
  ambGreenWaveOff: 'Activate Green-Wave',
  ambOnboardEquipment: 'Onboard Medical Equipment',
  ambTestAlert: 'Test 1.2 km Alert',
  ambFocusOnMap: 'Focus on Map',
  ambHospitalsTitle: 'Verified Davangere Hospitals',
  ambFleetTitle: 'All 8 Ambulance Units (Direct Crew Contact)',
  ambStatusEmpty: 'AVAILABLE',
  ambStatusEngaged: 'ON MISSION',
  ambSitCardiac: 'Heart / Chest Pain',
  ambSitTrauma: 'Accident / Bleeding',
  ambSitBreathing: 'Breathing / Oxygen',
  ambSitMaternity: 'Pregnancy / Delivery',
  ambSitNeuro: 'Unconscious / Stroke',
  ambSitPoisonBurn: 'Burn / Bite / Poison',

  wasteHeaderTitle: 'Waste Intelligence',
  wasteHeaderSub: 'Assigned Collection Vehicle • Morning Shift (6:30–11:30 AM)',
  wasteYourRoad: 'YOUR HOME / DESIRED ROAD',
  wasteVehicleLinePrefix: 'Collection Vehicle Assigned to Your Street:',
  wasteShiftMorningLive: 'Morning Shift Active Now',
  wasteShiftPreviewBadge: 'MORNING SHIFT PREVIEW (DEMO)',
  wasteShiftCompleted: 'Morning Shift Completed Today',
  wasteNextMorningWindow: 'Next Morning Pickup Tomorrow',
  wasteMorningOnlyExplain:
    'Door-to-door tippers operate only during the morning shift (6:30–11:30 AM). Next shift starts in',
  wasteArrivingIn: 'Arriving in',
  wastePassedToday: 'Already Passed Your Road Today',
  wastePreviewMorningBtn: 'Preview Morning Shift Vehicles (Demo)',
  wasteExitPreviewBtn: 'Return to Current Time',
  wasteHomeAlert: 'Morning Alert',
  wasteDemoCall: 'Demo IVR Call',
  wasteReportMissed: 'Report Missed Collection on My Area / Road',
  wasteFleetHeading: 'Municipal Waste Fleet',
  wasteTapToFocus: 'Tap to focus vehicle & route',
  wasteVerificationTitle: '5-State Pickup Verification',
  wasteHotspotsTitle: 'Cleanliness Watch Spots',
  wasteSteps: [
    '1. Morning Shift Scheduled (6:30–11:30 AM)',
    '2. Approaching Your Street (300m Alert)',
    '3. GPS Passed Locality (Not Yet Collected)',
    '4. Crew QR Scan Verified',
    '5. Household Confirmed Pickup',
  ],
  wasteEndDemoCall: 'End Demo Call',
};

const KN_COPY: UrbanixCopy = {
  brandSub: 'ರಸ್ತೆ ಇತಿಹಾಸ · ಸ್ಮಾರ್ಟ್ ಬಸ್ · 108 ತುರ್ತು · ಕಸ ಸಂಗ್ರಹ',
  cityBadge: 'ದಾವಣಗೆರೆ',
  navHome: 'ನಿಯಂತ್ರಣ ಕೇಂದ್ರ',
  navRoads: 'ಸಿಟಿಪಲ್ಸ್',
  navBus: 'ಸ್ಮಾರ್ಟ್ ಬಸ್',
  navAmb: '108 ತುರ್ತು',
  navWaste: 'ಕಸ ಸಂಗ್ರಹ',
  navSim: 'ಪೂರ್ಣ 360°',
  themeLight: 'ಬೆಳಕು',
  themeDark: 'ಕತ್ತಲೆ',
  gpsDetecting: 'GPS ಹುಡುಕುತ್ತಿದೆ...',
  gpsLive: 'ಲೈವ್ GPS',
  gpsReady: 'GPS ಸಿದ್ಧ',
  gpsDemoPin: 'ದಾವಣಗೆರೆ ಪಿನ್',

  map3D: '3D ಸಿಮ್ಯುಲೇಟರ್',
  map2D: '2D ನಕ್ಷೆ',
  mapStreetView: 'ಸ್ಟ್ರೀಟ್ ವ್ಯೂ',
  splitView: 'ವಿಭಜಿತ ನೋಟ',
  skyDay: 'ಹಗಲು',
  skyGolden: 'ಸಂಜೆ',
  skyNight: 'ರಾತ್ರಿ',
  dropPinActiveBanner: 'ಪಿನ್ ಡ್ರಾಪ್ ಸಕ್ರಿಯವಾಗಿದೆ — ನಿಖರ ಸ್ಥಳ ಗುರುತಿಸಲು 3D ಅಥವಾ 2D ನಕ್ಷೆಯ ಮೇಲೆ ಕ್ಲಿಕ್ ಮಾಡಿ',
  cancelPinDrop: 'ರದ್ದುಮಾಡಿ',
  layersTitle: 'ನಕ್ಷೆ ಪದರಗಳು',
  layerBuses: 'ಸಿಟಿ ಬಸ್‌ಗಳು',
  layerBusStops: '3D ಬಸ್ ನಿಲ್ದಾಣಗಳು',
  layerAmbulances: '108 ಆಂಬ್ಯುಲೆನ್ಸ್‌ಗಳು',
  layerHospitals: 'ಆಸ್ಪತ್ರೆ ಗುರುತುಗಳು',
  layerRoadDefects: 'ರಸ್ತೆ ದೋಷ ಗುರುತುಗಳು',
  layerWaste: 'ಕಸ ಸಂಗ್ರಹ ವಾಹನಗಳು',
  ambNearbyTitle: 'ಆಂಬ್ಯುಲೆನ್ಸ್ ಸಮೀಪದಲ್ಲಿದೆ!',

  welcome: 'ದಾವಣಗೆರೆಗೆ ಸ್ವಾಗತ',
  tagline: 'ಪ್ರತಿ ರಸ್ತೆಗೂ ಇತಿಹಾಸವಿದೆ. ಪ್ರತಿ ನಗರ ಸೇವೆಯೂ ಒಂದೇ ಲೈವ್ ನಕ್ಷೆಯಲ್ಲಿ.',
  servicesHeading: 'ನಗರ ಸೇವೆಗಳು',
  expand360: 'ಪೂರ್ಣ 360° ನಕ್ಷೆ ತೆರೆಯಿರಿ →',
  flagshipBadge: 'ಪ್ರಮುಖ',
  roadsTitle: 'ಸಿಟಿಪಲ್ಸ್ • ರೋಡ್‌ಟ್ರೇಸ್',
  roadsDesc: 'ರಸ್ತೆ ಇತಿಹಾಸ, ಮೊದಲು/ನಂತರ ಫೋಟೋ ಸಾಕ್ಷ್ಯ, ಲೀಡರ್‌ಬೋರ್ಡ್ ಮತ್ತು AI ದೂರು',
  busTitle: 'ಸ್ಮಾರ್ಟ್ ಬಸ್',
  busDesc: 'ಲೈವ್ ನಿಲ್ದಾಣ ಟ್ರ್ಯಾಕರ್, ನಿಖರ ₹ ಟಿಕೆಟ್ ದರ, 14 ಮಾರ್ಗಗಳು ಮತ್ತು QR ನಿಲ್ದಾಣ',
  ambTitle: '108 ತುರ್ತು ಸೇವೆ',
  ambDesc: '1-ಟ್ಯಾಪ್ ತುರ್ತು ಆಯ್ಕೆ, ಧ್ವನಿ SOS, ನೇರ ವಾಹನ ಸಂಖ್ಯೆ ಮತ್ತು ಗ್ರೀನ್-ವೇವ್',
  wasteTitle: 'ಕಸ ಸಂಗ್ರಹ ಟ್ರ್ಯಾಕರ್',
  wasteDesc: 'ನಿಗದಿತ ಕಸ ವಾಹನ, ಬೆಳಗಿನ ಪಾಳಿ ವೇಳಾಪಟ್ಟಿ ಮತ್ತು ತಪ್ಪಿದ ಸಂಗ್ರಹ ದೂರು',
  citySnapshot: 'ನಗರದ ಕ್ಷಿಪ್ರ ನೋಟ',
  demoSimStored: 'ಡೆಮೋ ಸಿಮ್ಯುಲೇಶನ್ · ಸಂಗ್ರಹಿತ',
  statReports: 'ದೂರುಗಳು',
  statSimBuses: 'ಬಸ್‌ಗಳು',
  statAmbUnits: '108 ವಾಹನ',
  statTippers: 'ಕಸ ವಾಹನ',
  transparencyNote:
    'ದಾವಣಗೆರೆಯ ನಿಖರ GIS ನಿರ್ದೇಶಾಂಕಗಳನ್ನು ಬಳಸಲಾಗಿದೆ. ವಾಹನ ಸ್ಥಾನಗಳು, ಗುತ್ತಿಗೆದಾರರು, ನೇರ ಡೆಮೋ ಸಂಖ್ಯೆಗಳು ಮತ್ತು RRI ಅಂಕಗಳು ಪ್ರಾಯೋಗಿಕ ಡೆಮೋ ದಾಖಲೆಗಳಾಗಿವೆ.',

  cpSubtitle: 'ಪ್ರತಿ ರಸ್ತೆಗೂ ಇತಿಹಾಸವಿದೆ. ಪ್ರತಿ ದುರಸ್ತಿಗೂ ಸಾಕ್ಷ್ಯವಿದೆ.',
  cpTabMemory: 'ರಸ್ತೆ ಇತಿಹಾಸ',
  cpTabReport: 'ದೂರು ನೀಡಿ',
  cpTabLeaderboard: 'ಲೀಡರ್‌ಬೋರ್ಡ್',
  cpTabReports: 'ವರದಿಗಳು',
  cpEarlyWarnings: 'ಮುಂಚಿತ ಎಚ್ಚರಿಕೆ ಸೂಚನೆಗಳು (ಡೆಮೋ)',
  cpActiveLabel: 'ಸಕ್ರಿಯ',
  cpAllWards: 'ಎಲ್ಲಾ ವಾರ್ಡ್‌ಗಳು',
  cpAllRoadTypes: 'ಎಲ್ಲಾ ರಸ್ತೆ ವಿಧಗಳು',
  cpSmartRoad: 'ಸ್ಮಾರ್ಟ್ ರಸ್ತೆ',
  cpArterial: 'ಮುಖ್ಯ ರಸ್ತೆ',
  cpWardStreet: 'ವಾರ್ಡ್ ರಸ್ತೆ',
  cpBefore: 'ಮೊದಲು',
  cpAfter: 'ನಂತರ',
  cpCondition: 'ರಸ್ತೆ ಸ್ಥಿತಿ',
  cpDurability: 'ಬಾಳಿಕೆ',
  cpRecurring: 'ಮರುಕಳಿಕೆ',
  cpInsufficientData: 'ಸಾಕಷ್ಟು ಮಾಹಿತಿ ಇಲ್ಲ',
  cpNoPhotoYet: 'ಪರಿಶೀಲಿಸಿದ ಮೊದಲು/ನಂತರ ಫೋಟೋ ಇನ್ನೂ ದಾಖಲಾಗಿಲ್ಲ — ಶ್ರೇಯಾಂಕದಿಂದ ಹೊರಗಿಡಲಾಗಿದೆ.',
  cpLocateMap: 'ನಕ್ಷೆಯಲ್ಲಿ ತೋರಿಸಿ',
  cpReportRecurrence: 'ಮರುಕಳಿಕೆ ದೂರು',
  cpActiveInvestigations: 'ಸಕ್ರಿಯ ಮರುಕಳಿಕೆ ತನಿಖೆಗಳು',
  cpAfterRepair: 'ದಿನಗಳ ನಂತರ (ದುರಸ್ತಿ ಬಳಿಕ)',
  cpSuspectedUnconfirmed: 'ಶಂಕಿತ ಕಾರಣ (ದೃಢಪಟ್ಟಿಲ್ಲ)',
  cpReportSub: 'ಹಲವು ರಸ್ತೆ ಫೋಟೋಗಳನ್ನು ಸೇರಿಸಿ ಮತ್ತು ನಕ್ಷೆಯಲ್ಲಿ ನಿಖರ ಸ್ಥಳ ಗುರುತಿಸಿ.',
  cpAiPhotoCheck: 'AI ಫೋಟೋ ಪರಿಶೀಲನೆ',
  cpUploadPhotos: 'ರಸ್ತೆ ದೋಷದ ಫೋಟೋ ಸೇರಿಸಿ (ಹಲವು ಫೋಟೋಗಳು)',
  cpAddMorePhotos: '+ ಇನ್ನಷ್ಟು ಫೋಟೋ ಸೇರಿಸಿ',
  cpExactLocation: 'ನಿಖರ ದೋಷದ ಸ್ಥಳ',
  cpUseMyGps: 'ನನ್ನ ನಿಖರ GPS ಬಳಸಿ',
  cpDropPinOnMap: 'ನಕ್ಷೆಯಲ್ಲಿ ಪಿನ್ ಹಾಕಿ',
  cpClickMapNow: 'ಈಗ ನಕ್ಷೆಯಲ್ಲಿ ಕ್ಲಿಕ್ ಮಾಡಿ...',
  cpPinDropped: 'ನಕ್ಷೆ ಸ್ಥಳ ಗುರುತಿಸಲಾಗಿದೆ',
  cpTitlePlaceholder: 'ಸಮಸ್ಯೆಯ ಸಂಕ್ಷಿಪ್ತ ಶೀರ್ಷಿಕೆ...',
  cpDescPlaceholder: 'ತೀವ್ರತೆ ಮತ್ತು ಹತ್ತಿರದ ಗುರುತನ್ನು ಬರೆಯಿರಿ...',
  cpSubmitReport: 'ಜಿಯೋಟ್ಯಾಗ್ ದೂರು ಸಲ್ಲಿಸಿ',
  cpSubmitting: 'ಸಲ್ಲಿಸಲಾಗುತ್ತಿದೆ...',
  cpOptionalSample: 'ಐಚ್ಛಿಕ: ಫೋಟೋ ಇಲ್ಲದೆ AI ಪರಿಶೀಲನೆ ಪರೀಕ್ಷಿಸಿ',
  cpLeaderboardTitle: 'ಗುತ್ತಿಗೆದಾರ ಮತ್ತು ರಸ್ತೆ ವಿಶ್ವಾಸಾರ್ಹತೆ ಲೀಡರ್‌ಬೋರ್ಡ್',
  cpClickContractorHint: 'ಪೂರ್ಣಗೊಳಿಸಿದ ಕಾಮಗಾರಿ, ಫೋಟೋ ಮತ್ತು ದಿನಗಳನ್ನು ನೋಡಲು ಗುತ್ತಿಗೆದಾರರ ಮೇಲೆ ಕ್ಲಿಕ್ ಮಾಡಿ',
  cpContractorsRank: 'ಗುತ್ತಿಗೆದಾರರ ಶ್ರೇಯಾಂಕ (CPI)',
  cpRoadsRank: 'ರಸ್ತೆ ಶ್ರೇಯಾಂಕ (RRI)',
  cpDaysSinceRepair: 'ದಿನಗಳು (ದುರಸ್ತಿ ನಂತರ)',
  cpDaysSinceCompletion: 'ದಿನಗಳು (ಪೂರ್ಣಗೊಂಡು)',
  cpSolvedWorks: 'ಪೂರ್ಣಗೊಳಿಸಿದ ರಸ್ತೆ ಕಾಮಗಾರಿಗಳು ಮತ್ತು ಬಾಳಿಕೆ',
  cpWorkOrder: 'ಕಾಮಗಾರಿ ಆದೇಶ',
  cpContractValue: 'ಗುತ್ತಿಗೆ ಮೌಲ್ಯ',
  cpDlpWarranty: 'ನಿರ್ವಹಣಾ ಅವಧಿ',
  cpHoldingStrong: 'ಉತ್ತಮ ಸ್ಥಿತಿಯಲ್ಲಿದೆ',
  cpReopened: 'ಮರುಕಳಿಸಿದೆ',
  cpOfficialDisputeLog: 'ಅಧಿಕೃತ ಪ್ರತಿಕ್ರಿಯೆ ಮತ್ತು ವಿವಾದ ದಾಖಲೆ',
  cpDisputePlaceholder: 'ಗುತ್ತಿಗೆದಾರರ ಪ್ರತಿಕ್ರಿಯೆ ಅಥವಾ ಆಕ್ಷೇಪಣೆ ಬರೆಯಿರಿ...',
  cpSubmitBtn: 'ಸಲ್ಲಿಸಿ',
  cpPriority: 'ಆದ್ಯತೆ',
  cpCatPothole: 'ರಸ್ತೆ ಗುಂಡಿ / ಹಾಳಾದ ರಸ್ತೆ',
  cpCatFootpath: 'ಹಾಳಾದ ಪಾದಚಾರಿ ಮಾರ್ಗ',
  cpCatDrainage: 'ನೀರು ನಿಲ್ಲುವಿಕೆ / ಚರಂಡಿ ತಡೆ',
  cpCatBusStop: 'ಬಸ್ ನಿಲ್ದಾಣ ಹಾನಿ',
  cpCatStreetlight: 'ಬೀದಿ ದೀಪ ಸಮಸ್ಯೆ',

  cpWarrantyActive: 'ಸಕ್ರಿಯ ವಾರಂಟಿ (DLP)',
  cpWarrantyExpired: 'ವಾರಂಟಿ ಮುಗಿದಿದೆ',
  cpWarrantyUnlinked: 'ಗುತ್ತಿಗೆ ದಾಖಲೆ ಇಲ್ಲ',
  cpMonthsLeft: 'ತಿಂಗಳು ಬಾಕಿ',
  cpIrcSmall: 'ಸಣ್ಣ ಗುಂಡಿ (IRC:82)',
  cpIrcMedium: 'ಮಧ್ಯಮ ಗುಂಡಿ (IRC:82)',
  cpIrcLarge: 'ದೊಡ್ಡ / ಆಳದ ಗುಂಡಿ (IRC:82)',
  cpIrcDepth: 'ಅಂದಾಜು ಆಳ',
  cpIrcWidth: 'ಅಂದಾಜು ಅಗಲ',
  cpIrcRepairMethod: 'ಶಿಫಾರಸು ದುರಸ್ತಿ ವಿಧಾನ',
  cpIrcAdvisory: 'AI ದೃಶ್ಯ ಅಂದಾಜು ಮಾತ್ರ — ಅಧಿಕೃತ ಇಂಜಿನಿಯರ್ ಸ್ಥಳ ಪರಿಶೀಲನೆ ಅಗತ್ಯ.',
  cpShowAiBox: 'AI ಗುರುತು ಚಾಲೂ',
  cpShowRawPhoto: 'ಮೂಲ ಫೋಟೋ',
  cpDossierReadyBadge: 'ದೂರು ಸಿದ್ಧವಾಗಿದೆ',
  cpDossierTitle: 'ಅಧಿಕೃತ ರಸ್ತೆ ದೋಷ ಸಾಕ್ಷ್ಯ ಪತ್ರ',
  cpDossierCopyBtn: 'ದೂರು ನಕಲಿಸಿ (DCC / 1902)',
  cpDossierCopied: 'ನಕಲಿಸಲಾಗಿದೆ',
  cpDossierPrintBtn: 'ಪ್ರಿಂಟ್ / PDF',
  cpDossierOfficerRole: 'ಜವಾಬ್ದಾರಿಯುತ ಅಧಿಕಾರಿ ಹುದ್ದೆ',
  cpDossierTenderWo: 'ಟೆಂಡರ್ / ಕಾಮಗಾರಿ ಆದೇಶ (ಡೆಮೋ)',
  cpDossierPavement: 'ರಸ್ತೆ ವಿಧ',
  cpDossierChannelsTitle: 'ದಾವಣಗೆರೆ ಅಧಿಕೃತ ದೂರು ಸಂಪರ್ಕಗಳು',
  cpDossierDemoNote: 'ಟೆಂಡರ್ ಮತ್ತು ಗುತ್ತಿಗೆದಾರರ ಮಾಹಿತಿ ಪ್ರಾಯೋಗಿಕ ಡೆಮೋ ದಾಖಲೆಗಳಾಗಿವೆ.',
  cpWardAnalyticsTitle: 'ವಾರ್ಡ್-ವಾರು ರಸ್ತೆ ಆರೋಗ್ಯ ವಿಶ್ಲೇಷಣೆ',
  cpWardAnalyticsSub: 'ಗುರುತಿಸಿದ, ದುರಸ್ತಿಯಾದ ಮತ್ತು ವಾರಂಟಿ (DLP) ರಸ್ತೆಗಳ ವಿವರ',
  cpTotalIdentified: 'ಗುರುತಿಸಿದವು',
  cpVerifiedRepaired: 'ದುರಸ್ತಿಯಾದವು',
  cpOpenDefects: 'ಬಾಕಿ ಇರುವವು',
  cpUnderActiveDlp: 'ವಾರಂಟಿ ಅಡಿ',
  cpResolvedPct: 'ಪರಿಹಾರ',
  cpTapWardFilter: 'ಆ ವಾರ್ಡ್ ರಸ್ತೆಗಳನ್ನು ನೋಡಲು ಬಾರ್ ಒತ್ತಿರಿ',
  cpContractsTab: 'ಗುತ್ತಿಗೆ ಮತ್ತು DLP',
  cpZeroExtraSpendTitle: 'ಹೆಚ್ಚುವರಿ ಸರ್ಕಾರಿ ವೆಚ್ಚವಿಲ್ಲ — ಸಕ್ರಿಯ ಗುತ್ತಿಗೆ ರಕ್ಷಣೆ',
  cpZeroExtraSpendDesc:
    'ಗುತ್ತಿಗೆದಾರರ ವಾರಂಟಿ (DLP) ಅವಧಿಯಲ್ಲಿ ರಸ್ತೆಯಲ್ಲಿ ಗುಂಡಿ ಬಿದ್ದರೆ ಜನರು ಅಥವಾ ಸರ್ಕಾರ ಹೆಚ್ಚುವರಿ ಹಣ ನೀಡುವ ಅಗತ್ಯವಿಲ್ಲ — ಜಂಟಿ ಇಂಜಿನಿಯರಿಂಗ್ ವಾರಂಟಿ ಪರಿಶೀಲನೆ ಕೋರಿ.',
  cpUnderActiveContract: 'ಗುತ್ತಿಗೆ ಚಾಲ್ತಿಯಲ್ಲಿದೆ · ಹೆಚ್ಚುವರಿ ವೆಚ್ಚವಿಲ್ಲ',
  cpTenureEnded: 'ಅವಧಿ ಮುಗಿದಿದೆ · ಸಾಮಾನ್ಯ ಅನುದಾನ',
  cpNoContractRecord: 'ಗುತ್ತಿಗೆ ದಾಖಲೆ ಇಲ್ಲ · KPPP ನೋಡಿ',
  cpSearchContractPlaceholder: 'ರಸ್ತೆ, ವಾರ್ಡ್ ಅಥವಾ ದಾವಣಗೆರೆ ಗುತ್ತಿಗೆದಾರರನ್ನು ಹುಡುಕಿ (UIPL, KVR, ಮಂಡಿಪೇಟೆ)...',
  cpFilterAllContracts: 'ಎಲ್ಲಾ ರಸ್ತೆಗಳು',
  cpFilterUnderContract: 'ಸಕ್ರಿಯ ಗುತ್ತಿಗೆ',
  cpFilterEnded: 'ಅವಧಿ ಮುಗಿದವು',
  cpReportFreeWarrantyBtn: 'ವಾರಂಟಿ ಅಡಿ ದೂರು ನೀಡಿ',
  cpPublicDirTitle: 'ದಾವಣಗೆರೆ ನಗರದ ಸಾರ್ವಜನಿಕವಾಗಿ ದಾಖಲಾದ ರಸ್ತೆ ಗುತ್ತಿಗೆದಾರರು',
  cpPublicDirSub:
    'DSCL, KPPP, PWD ಮತ್ತು NHAI ಸಾರ್ವಜನಿಕ ದಾಖಲೆಗಳಿಂದ ಸಂಗ್ರಹಿಸಲಾಗಿದೆ. ಲೈವ್ DLP ಅವಧಿಯನ್ನು KPPP ಯಲ್ಲಿ ಪರಿಶೀಲಿಸಿ.',
  cpVerifyKpppBtn: 'KPPP ಯಲ್ಲಿ ಲೈವ್ DLP ನೋಡಿ',
  cpOneLikeLimitNote: 'ನ್ಯಾಯಯುತ ಮತದಾನ: ಪ್ರತಿ ನಾಗರಿಕರಿಗೆ ಪ್ರತಿ ದೂರಿಗೆ ಗರಿಷ್ಠ 1 ದೃಢೀಕರಣ ಮಾತ್ರ.',
  cpConfirmedOneOfOne: 'ದೃಢೀಕರಿಸಲಾಗಿದೆ (1/1)',
  cpConfirmIssueBtn: 'ಬೆಂಬಲಿಸಿ',
  cpHighway: 'ಹೆದ್ದಾರಿ / ಬೈಪಾಸ್',

  busHeaderSub: 'ಲೈವ್ ನಿಲ್ದಾಣ ಟ್ರ್ಯಾಕರ್ • ನಿಖರ ₹ ಟಿಕೆಟ್ ದರ • 14 ಮಾರ್ಗಗಳು',
  busClosestTitle: 'ನಿಮ್ಮ GPS ಗೆ ಅತ್ಯಂತ ಸಮೀಪದ ಬಸ್',
  busTrackLive: 'ಲೈವ್ ಟ್ರ್ಯಾಕ್',
  busSearchPlaceholder: 'ಮಾರ್ಗ ಸಂಖ್ಯೆ ಅಥವಾ ನಿಲ್ದಾಣ ಹುಡುಕಿ (ಉದಾ: BIET, 101)...',
  busFromStop: 'ಹತ್ತುವ ನಿಲ್ದಾಣ',
  busToStop: 'ಇಳಿಯುವ ನಿಲ್ದಾಣ',
  busExactFare: 'ನಿಖರ ಟಿಕೆಟ್ ದರ',
  busOrdinary: 'ಸಾಮಾನ್ಯ ಬಸ್',
  busExpressAc: 'ಎಕ್ಸ್‌ಪ್ರೆಸ್ / ಎಸಿ',
  busDistTime: 'ದೂರ · ಸಮಯ',
  busLiveTimeline: 'ಲೈವ್ ನಿಲ್ದಾಣ-ವಾರು ಬಸ್ ಸ್ಥಿತಿ',
  busCurrentlyNear: 'ಪ್ರಸ್ತುತ ಇರುವ ಸ್ಥಳ',
  busHeadingTo: 'ಮುಂದಿನ ನಿಲ್ದಾಣ',
  busFocusOnMap: 'ನಕ್ಷೆಯಲ್ಲಿ ಬಸ್ ತೋರಿಸಿ',
  busLivePill: 'ಲೈವ್ ಬಸ್',
  busArrived: 'ತಲುಪಿದೆ',
  busPassed: 'ದಾಟಿದೆ',
  busUpcoming: 'ಬರಲಿದೆ',
  busSetHomeAlert: 'ಮನೆ ನಿಲ್ದಾಣ ಅಲರ್ಟ್',
  busQrBoard: 'QR ನಿಲ್ದಾಣ ಬೋರ್ಡ್',
  busNextPhoto: 'ಮುಂದಿನ ಫೋಟೋ',
  busFreqNote: 'ಪ್ರತಿ 12–15 ನಿಮಿಷಕ್ಕೊಮ್ಮೆ (ಡೆಮೋ ವೇಳಾಪಟ್ಟಿ)',
  busStopsLabel: 'ನಿಲ್ದಾಣಗಳು',
  busShelterTitle: 'ಬಸ್ ನಿಲ್ದಾಣ',
  busShelterTapHint: 'ಲೈವ್ ಟ್ರ್ಯಾಕರ್ ಮತ್ತು ನಿಖರ ದರ ನೋಡಲು ಕೆಳಗಿನ ಮಾರ್ಗವನ್ನು ಒತ್ತಿರಿ:',
  busAlertNearStop: 'ನಿಲ್ದಾಣದ ಅಲರ್ಟ್',
  busTrackStopByStop: 'ನಿಲ್ದಾಣ ಟ್ರ್ಯಾಕ್ ಮತ್ತು ದರ ನೋಡಿ',

  ambHeaderTitle: '108 ತುರ್ತು ಸೇವೆ',
  ambHeaderSub: 'ಟೈಪಿಂಗ್ ಇಲ್ಲದ 1-ಟ್ಯಾಪ್ ಆಯ್ಕೆ • ನೇರ ವಾಹನ ಸಂಖ್ಯೆ • ಆಸ್ಪತ್ರೆಗಳು',
  ambSosBannerTitle: 'ತುರ್ತು ಪರಿಸ್ಥಿತಿಯೇ? ಟೈಪ್ ಮಾಡುವ ಅಗತ್ಯವಿಲ್ಲ!',
  ambSosBannerSub: 'ಒಂದು ಬಾರಿ ಒತ್ತಿದರೆ ಸಮೀಪದ ಖಾಲಿ ಆಂಬ್ಯುಲೆನ್ಸ್ ನೇರ ಫೋನ್ ಸಂಖ್ಯೆ ಮತ್ತು ಗ್ರೀನ್-ವೇವ್ ಸಿಗುತ್ತದೆ.',
  ambSosBtn: 'SOS — ಈಗಲೇ ಸಮೀಪದ ಖಾಲಿ ಆಂಬ್ಯುಲೆನ್ಸ್ ಪಡೆಯಿರಿ',
  ambQuickTriageTitle: 'ರೋಗಿಯ ಸ್ಥಿತಿಯನ್ನು ಒತ್ತಿರಿ (ಟೈಪಿಂಗ್ ಬೇಕಿಲ್ಲ)',
  ambQuickTriageSub: 'ತಕ್ಷಣವೇ ಸೂಕ್ತ ವೈದ್ಯಕೀಯ ಉಪಕರಣವಿರುವ ಆಂಬ್ಯುಲೆನ್ಸ್ ಆಯ್ಕೆಯಾಗುತ್ತದೆ',
  ambVoiceBtn: 'ಮಾತನಾಡಿ ತಿಳಿಸಿ (ಧ್ವನಿ SOS)',
  ambVoiceListening: 'ಆಲಿಸುತ್ತಿದೆ... ಈಗ ರೋಗಿಯ ಸ್ಥಿತಿ ಹೇಳಿ',
  ambSearchPlaceholder: 'ಐಚ್ಛಿಕ: ಸಾಧ್ಯವಾದರೆ ಲಕ್ಷಣ ಬರೆಯಿರಿ...',
  ambNearestMatch: 'ಸೂಕ್ತ ಸಜ್ಜಿತ ಆಂಬ್ಯುಲೆನ್ಸ್',
  ambDirectCrewLabel: 'ಆಂಬ್ಯುಲೆನ್ಸ್ ಸಿಬ್ಬಂದಿಯ ನೇರ ಸಂಖ್ಯೆ (ಡೆಮೋ)',
  ambCallCrewDirect: 'ನೇರ ಕರೆ (ಸಿಬ್ಬಂದಿ)',
  ambCall108: '108 ತುರ್ತು ಕರೆ',
  ambGreenWaveOn: 'ಗ್ರೀನ್-ವೇವ್ ಸಕ್ರಿಯ',
  ambGreenWaveOff: 'ಗ್ರೀನ್-ವೇವ್ ಚಾಲೂ ಮಾಡಿ',
  ambOnboardEquipment: 'ವಾಹನದಲ್ಲಿರುವ ವೈದ್ಯಕೀಯ ಉಪಕರಣಗಳು',
  ambTestAlert: '1.2 ಕಿ.ಮೀ ಅಲರ್ಟ್ ಪರೀಕ್ಷೆ',
  ambFocusOnMap: 'ನಕ್ಷೆಯಲ್ಲಿ ತೋರಿಸಿ',
  ambHospitalsTitle: 'ದಾವಣಗೆರೆಯ ಪ್ರಮುಖ ಆಸ್ಪತ್ರೆಗಳು',
  ambFleetTitle: 'ಎಲ್ಲಾ 8 ಆಂಬ್ಯುಲೆನ್ಸ್ ವಾಹನಗಳು (ನೇರ ಸಂಖ್ಯೆ ಸಹಿತ)',
  ambStatusEmpty: 'ಲಭ್ಯವಿದೆ (ಖಾಲಿ)',
  ambStatusEngaged: 'ಕಾರ್ಯನಿರತ',
  ambSitCardiac: 'ಹೃದಯ / ಎದೆ ನೋವು',
  ambSitTrauma: 'ಅಪಘಾತ / ರಕ್ತಸ್ರಾವ',
  ambSitBreathing: 'ಉಸಿರಾಟ / ಆಕ್ಸಿಜನ್',
  ambSitMaternity: 'ಗರ್ಭಿಣಿ / ಹೆರಿಗೆ',
  ambSitNeuro: 'ಪ್ರಜ್ಞಾಹೀನ / ಪಾರ್ಶ್ವವಾಯು',
  ambSitPoisonBurn: 'ಸುಟ್ಟಗಾಯ / ಹಾವು ಕಡಿತ',

  wasteHeaderTitle: 'ಕಸ ಸಂಗ್ರಹ ಟ್ರ್ಯಾಕರ್',
  wasteHeaderSub: 'ನಿಗದಿತ ವಾಹನ • ಬೆಳಗಿನ ಪಾಳಿ ಮಾತ್ರ (ಬೆಳಗ್ಗೆ 6:30–11:30)',
  wasteYourRoad: 'ನಿಮ್ಮ ಮನೆ / ರಸ್ತೆ ಆಯ್ಕೆಮಾಡಿ',
  wasteVehicleLinePrefix: 'ನಿಮ್ಮ ರಸ್ತೆಗೆ ಬರುವ ನಿಗದಿತ ಕಸ ವಾಹನ:',
  wasteShiftMorningLive: 'ಬೆಳಗಿನ ಪಾಳಿ ಈಗ ಚಾಲ್ತಿಯಲ್ಲಿದೆ',
  wasteShiftPreviewBadge: 'ಬೆಳಗಿನ ಪಾಳಿ ಪೂರ್ವವೀಕ್ಷಣೆ (ಡೆಮೋ)',
  wasteShiftCompleted: 'ಇಂದಿನ ಬೆಳಗಿನ ಪಾಳಿ ಮುಗಿದಿದೆ',
  wasteNextMorningWindow: 'ಮುಂದಿನ ಸಂಗ್ರಹ ನಾಳೆ ಬೆಳಗ್ಗೆ',
  wasteMorningOnlyExplain:
    'ಮನೆ-ಮನೆಗೆ ಕಸ ಸಂಗ್ರಹ ವಾಹನಗಳು ಬೆಳಗಿನ ಪಾಳಿಯಲ್ಲಿ (6:30–11:30 AM) ಮಾತ್ರ ಕಾರ್ಯನಿರ್ವಹಿಸುತ್ತವೆ. ಮುಂದಿನ ಪಾಳಿ ಆರಂಭ:',
  wasteArrivingIn: 'ಬರುವ ಸಮಯ ಸುಮಾರು',
  wastePassedToday: 'ಇಂದು ನಿಮ್ಮ ರಸ್ತೆಯನ್ನು ಈಗಾಗಲೇ ದಾಟಿದೆ',
  wastePreviewMorningBtn: 'ಬೆಳಗಿನ ಪಾಳಿ ವಾಹನಗಳನ್ನು ಪೂರ್ವವೀಕ್ಷಿಸಿ (ಡೆಮೋ)',
  wasteExitPreviewBtn: 'ಪ್ರಸ್ತುತ ಸಮಯಕ್ಕೆ ಹಿಂತಿರುಗಿ',
  wasteHomeAlert: 'ಬೆಳಗಿನ ಅಲರ್ಟ್',
  wasteDemoCall: 'ಡೆಮೋ ಕರೆ',
  wasteReportMissed: 'ನನ್ನ ರಸ್ತೆಯಲ್ಲಿ ಕಸ ಸಂಗ್ರಹ ತಪ್ಪಿದೆ ಎಂದು ದೂರು ನೀಡಿ',
  wasteFleetHeading: 'ನಗರಸಭೆ ಕಸ ಸಂಗ್ರಹ ವಾಹನಗಳು',
  wasteTapToFocus: 'ವಾಹನ ಮತ್ತು ಮಾರ್ಗ ನೋಡಲು ಒತ್ತಿರಿ',
  wasteVerificationTitle: '5-ಹಂತದ ಕಸ ಸಂಗ್ರಹ ಪರಿಶೀಲನೆ',
  wasteHotspotsTitle: 'ಸ್ವಚ್ಛತಾ ನಿಗಾ ಸ್ಥಳಗಳು',
  wasteSteps: [
    '1. ಬೆಳಗಿನ ಪಾಳಿ ನಿಗದಿಯಾಗಿದೆ (ಬೆಳಗ್ಗೆ 6:30–11:30)',
    '2. ನಿಮ್ಮ ರಸ್ತೆಯ ಸಮೀಪದಲ್ಲಿದೆ (300 ಮೀ ಅಲರ್ಟ್)',
    '3. ವಾಹನ ಪ್ರದೇಶ ದಾಟಿದೆ (ಸಂಗ್ರಹ ದೃಢಪಟ್ಟಿಲ್ಲ)',
    '4. ಸಿಬ್ಬಂದಿ QR ಸ್ಕ್ಯಾನ್ ದೃಢೀಕರಿಸಿದ್ದಾರೆ',
    '5. ಮನೆಯವರು ಕಸ ಸಂಗ್ರಹ ದೃಢಪಡಿಸಿದ್ದಾರೆ',
  ],
  wasteEndDemoCall: 'ಡೆಮೋ ಕರೆ ಮುಗಿಸಿ',
};

const HI_COPY: UrbanixCopy = {
  brandSub: 'सड़क इतिहास · स्मार्ट बस · 108 आपातकाल · कचरा वाहन',
  cityBadge: 'दावणगेरे',
  navHome: 'कंट्रोल सेंटर',
  navRoads: 'सिटीपल्स',
  navBus: 'स्मार्ट बस',
  navAmb: '108 आपातकाल',
  navWaste: 'कचरा वाहन',
  navSim: 'पूर्ण 360°',
  themeLight: 'लाइट',
  themeDark: 'डार्क',
  gpsDetecting: 'GPS खोज रहा है...',
  gpsLive: 'लाइव GPS',
  gpsReady: 'GPS तैयार',
  gpsDemoPin: 'दावणगेरे पिन',

  map3D: '3D सिम्युलेटर',
  map2D: '2D मैप',
  mapStreetView: 'स्ट्रीट व्यू',
  splitView: 'स्प्लिट व्यू',
  skyDay: 'दिन',
  skyGolden: 'शाम',
  skyNight: 'रात',
  dropPinActiveBanner: 'पिन ड्रॉप सक्रिय — सटीक स्थान चुनने के लिए 3D या 2D मैप पर क्लिक करें',
  cancelPinDrop: 'रद्द करें',
  layersTitle: 'मैप लेयर्स',
  layerBuses: 'सिटी बसें',
  layerBusStops: '3D बस स्टॉप',
  layerAmbulances: '108 एम्बुलेंस',
  layerHospitals: 'अस्पताल पिन',
  layerRoadDefects: 'सड़क खराबी पिन',
  layerWaste: 'कचरा वाहन',
  ambNearbyTitle: 'एम्बुलेंस नजदीक है!',

  welcome: 'दावणगेरे में आपका स्वागत है',
  tagline: 'हर सड़क का इतिहास है। हर नागरिक सेवा एक लाइव मैप पर।',
  servicesHeading: 'शहर की सेवाएं',
  expand360: 'पूर्ण 360° मैप खोलें →',
  flagshipBadge: 'प्रमुख',
  roadsTitle: 'सिटीपल्स • रोडट्रेस',
  roadsDesc: 'सड़क इतिहास, पहले/बाद के फोटो प्रमाण, लीडरबोर्ड और AI शिकायत',
  busTitle: 'स्मार्ट बस',
  busDesc: 'लाइव स्टॉप-दर-स्टॉप बस ट्रैकर, सटीक ₹ किराया, 14 रूट और QR स्टॉप',
  ambTitle: '108 आपातकालीन सेवा',
  ambDesc: '1-टैप स्थिति चयन, वॉइस SOS, सीधा वाहन नंबर और ग्रीन-वेव',
  wasteTitle: 'कचरा वाहन ट्रैकर',
  wasteDesc: 'निर्धारित कचरा गाड़ी, सुबह की शिफ्ट और छूटी पिकअप रिपोर्ट',
  citySnapshot: 'शहर की स्थिति',
  demoSimStored: 'डेमो सिम · सुरक्षित',
  statReports: 'शिकायतें',
  statSimBuses: 'बसें',
  statAmbUnits: '108 वाहन',
  statTippers: 'कचरा वाहन',
  transparencyNote:
    'सत्यापित दावणगेरे GIS निर्देशांक उपयोग किए गए हैं। वाहन स्थान, ठेकेदार, सीधे डेमो नंबर और RRI स्कोर डेमो रिकॉर्ड हैं।',

  cpSubtitle: 'हर सड़क का इतिहास है। हर मरम्मत का प्रमाण है।',
  cpTabMemory: 'सड़क इतिहास',
  cpTabReport: 'शिकायत करें',
  cpTabLeaderboard: 'लीडरबोर्ड',
  cpTabReports: 'रिपोर्ट्स',
  cpEarlyWarnings: 'प्रारंभिक चेतावनी अलर्ट (डेमो)',
  cpActiveLabel: 'सक्रिय',
  cpAllWards: 'सभी वार्ड',
  cpAllRoadTypes: 'सभी सड़क प्रकार',
  cpSmartRoad: 'स्मार्ट रोड',
  cpArterial: 'मुख्य सड़क',
  cpWardStreet: 'वार्ड सड़क',
  cpBefore: 'पहले',
  cpAfter: 'बाद में',
  cpCondition: 'स्थिति',
  cpDurability: 'टिकाऊपन',
  cpRecurring: 'पुनरावृत्ति',
  cpInsufficientData: 'पर्याप्त डेटा नहीं',
  cpNoPhotoYet: 'सत्यापित पहले/बाद की फोटो अभी दर्ज नहीं — रैंकिंग से बाहर।',
  cpLocateMap: 'मैप पर देखें',
  cpReportRecurrence: 'दोबारा खराबी रिपोर्ट',
  cpActiveInvestigations: 'सक्रिय पुनरावृत्ति जांच',
  cpAfterRepair: 'दिन बाद (मरम्मत के)',
  cpSuspectedUnconfirmed: 'संभावित कारण (अपुष्ट)',
  cpReportSub: 'कई सड़क फोटो जोड़ें और मैप पर सटीक स्थान पिन करें।',
  cpAiPhotoCheck: 'AI फोटो जांच',
  cpUploadPhotos: 'सड़क खराबी की फोटो जोड़ें (कई फोटो अनुमत)',
  cpAddMorePhotos: '+ और फोटो जोड़ें',
  cpExactLocation: 'सटीक स्थान',
  cpUseMyGps: 'मेरा सटीक GPS लें',
  cpDropPinOnMap: 'मैप पर पिन लगाएं',
  cpClickMapNow: 'अभी मैप पर क्लिक करें...',
  cpPinDropped: 'मैप स्थान लॉक हो गया',
  cpTitlePlaceholder: 'समस्या का संक्षिप्त शीर्षक...',
  cpDescPlaceholder: 'गंभीरता और नजदीकी पहचान लिखें...',
  cpSubmitReport: 'जियोटैग शिकायत भेजें',
  cpSubmitting: 'भेजा जा रहा है...',
  cpOptionalSample: 'वैकल्पिक: बिना फोटो AI जांच टेस्ट करें',
  cpLeaderboardTitle: 'ठेकेदार और सड़क विश्वसनीयता लीडरबोर्ड',
  cpClickContractorHint: 'हल किए गए कार्य, फोटो और दिन देखने के लिए ठेकेदार पर क्लिक करें',
  cpContractorsRank: 'ठेकेदार रैंक (CPI)',
  cpRoadsRank: 'सड़क रैंक (RRI)',
  cpDaysSinceRepair: 'दिन (मरम्मत के बाद)',
  cpDaysSinceCompletion: 'दिन (पूर्ण हुए)',
  cpSolvedWorks: 'पूरे किए गए सड़क कार्य और टिकाऊपन',
  cpWorkOrder: 'कार्य आदेश',
  cpContractValue: 'ठेका मूल्य',
  cpDlpWarranty: 'वारंटी अवधि',
  cpHoldingStrong: 'मजबूत स्थिति',
  cpReopened: 'दोबारा खराब',
  cpOfficialDisputeLog: 'आधिकारिक प्रतिक्रिया और विवाद लॉग',
  cpDisputePlaceholder: 'ठेकेदार की प्रतिक्रिया या आपत्ति दर्ज करें...',
  cpSubmitBtn: 'जमा करें',
  cpPriority: 'प्राथमिकता',
  cpCatPothole: 'सड़क गड्ढा / टूटी सड़क',
  cpCatFootpath: 'टूटा फुटपाथ / पेवर',
  cpCatDrainage: 'जलभराव / बंद नाली',
  cpCatBusStop: 'बस स्टॉप क्षति',
  cpCatStreetlight: 'स्ट्रीटलाइट खराब',

  cpWarrantyActive: 'सक्रिय वारंटी (DLP)',
  cpWarrantyExpired: 'वारंटी समाप्त',
  cpWarrantyUnlinked: 'ठेका रिकॉर्ड नहीं',
  cpMonthsLeft: 'माह शेष',
  cpIrcSmall: 'छोटा गड्ढा (IRC:82)',
  cpIrcMedium: 'मध्यम गड्ढा (IRC:82)',
  cpIrcLarge: 'बड़ा / गहरा गड्ढा (IRC:82)',
  cpIrcDepth: 'संदर्भ गहराई',
  cpIrcWidth: 'संदर्भ चौड़ाई',
  cpIrcRepairMethod: 'निर्धारित मरम्मत विधि',
  cpIrcAdvisory: 'AI दृश्य आकलन — अधिकृत इंजीनियर द्वारा स्थल जांच आवश्यक है।',
  cpShowAiBox: 'AI बॉक्स चालू',
  cpShowRawPhoto: 'मूल फोटो',
  cpDossierReadyBadge: 'शिकायत तैयार',
  cpDossierTitle: 'आधिकारिक सड़क साक्ष्य दस्तावेज़',
  cpDossierCopyBtn: 'दस्तावेज़ कॉपी करें (DCC / 1902)',
  cpDossierCopied: 'कॉपी हो गया',
  cpDossierPrintBtn: 'प्रिंट / PDF',
  cpDossierOfficerRole: 'जिम्मेदार अधिकारी पद',
  cpDossierTenderWo: 'टेंडर / कार्य आदेश (डेमो)',
  cpDossierPavement: 'सड़क प्रकार',
  cpDossierChannelsTitle: 'आधिकारिक दावणगेरे शिकायत चैनल',
  cpDossierDemoNote: 'टेंडर और ठेकेदार विवरण लाइव KPPP फ़ीड आने तक डेमो रिकॉर्ड हैं।',
  cpWardAnalyticsTitle: 'वार्ड-वार सड़क स्वास्थ्य विश्लेषण',
  cpWardAnalyticsSub: 'पहचाने गए बनाम मरम्मत और सक्रिय DLP वारंटी हिस्सेदारी',
  cpTotalIdentified: 'पहचाने गए',
  cpVerifiedRepaired: 'मरम्मत पूर्ण',
  cpOpenDefects: 'लंबित',
  cpUnderActiveDlp: 'वारंटी में',
  cpResolvedPct: 'हल हुए',
  cpTapWardFilter: 'उस वार्ड की सड़कें देखने के लिए बार पर टैप करें',
  cpContractsTab: 'ठेके और DLP',
  cpZeroExtraSpendTitle: 'कोई अतिरिक्त सरकारी खर्च नहीं — सक्रिय ठेका सुरक्षा',
  cpZeroExtraSpendDesc:
    'यदि ठेकेदार की सक्रिय DLP अवधि के दौरान सड़क पर गड्ढे बनते हैं, तो नागरिकों या सरकार को अतिरिक्त पैसा नहीं देना चाहिए — सुरक्षा जमा के तहत संयुक्त वारंटी जांच मांगें।',
  cpUnderActiveContract: 'ठेका सक्रिय · कोई अतिरिक्त खर्च नहीं',
  cpTenureEnded: 'अवधि समाप्त · नियमित बजट',
  cpNoContractRecord: 'ठेका लिंक नहीं · KPPP जांचें',
  cpSearchContractPlaceholder: 'सड़क, वार्ड या दावणगेरे ठेकेदार खोजें (UIPL, KVR, मंडीपेट)...',
  cpFilterAllContracts: 'सभी सड़कें',
  cpFilterUnderContract: 'सक्रिय ठेका',
  cpFilterEnded: 'अवधि समाप्त',
  cpReportFreeWarrantyBtn: 'वारंटी में शिकायत करें',
  cpPublicDirTitle: 'दावणगेरे शहर के सार्वजनिक रूप से दर्ज सड़क ठेकेदार',
  cpPublicDirSub:
    'DSCL, KPPP, PWD और NHAI के सार्वजनिक रिकॉर्ड से। लाइव DLP अवधि सीधे KPPP पोर्टल पर जांचें।',
  cpVerifyKpppBtn: 'KPPP पर लाइव DLP जांचें',
  cpOneLikeLimitNote: 'निष्पक्ष समर्थन: प्रति नागरिक प्रति शिकायत अधिकतम 1 समर्थन (सर्वर द्वारा नियंत्रित)।',
  cpConfirmedOneOfOne: 'समर्थित (1/1)',
  cpConfirmIssueBtn: 'समर्थन करें',
  cpHighway: 'हाईवे / बाईपास',

  busHeaderSub: 'लाइव स्टॉप ट्रैकर • सटीक ₹ किराया • 14 रूट',
  busClosestTitle: 'आपके GPS के सबसे नजदीकी बस',
  busTrackLive: 'लाइव ट्रैक',
  busSearchPlaceholder: 'रूट नंबर या स्टॉप खोजें (जैसे BIET, 101)...',
  busFromStop: 'चढ़ने का स्टॉप',
  busToStop: 'गंतव्य स्टॉप',
  busExactFare: 'सटीक टिकट किराया',
  busOrdinary: 'साधारण बस',
  busExpressAc: 'एक्सप्रेस / एसी',
  busDistTime: 'दूरी · समय',
  busLiveTimeline: 'लाइव स्टॉप-दर-स्टॉप स्थिति',
  busCurrentlyNear: 'वर्तमान स्थान',
  busHeadingTo: 'अगला स्टॉप',
  busFocusOnMap: 'मैप पर बस देखें',
  busLivePill: 'लाइव बस',
  busArrived: 'पहुंच चुकी',
  busPassed: 'निकल चुकी',
  busUpcoming: 'आने वाला',
  busSetHomeAlert: 'होम स्टॉप अलर्ट',
  busQrBoard: 'QR स्टॉप बोर्ड',
  busNextPhoto: 'अगली फोटो',
  busFreqNote: 'हर 12–15 मिनट में (डेमो समय)',
  busStopsLabel: 'स्टॉप',
  busShelterTitle: 'बस स्टॉप',
  busShelterTapHint: 'लाइव ट्रैकर और सटीक किराया देखने के लिए रूट पर टैप करें:',
  busAlertNearStop: 'स्टॉप अलर्ट सेट करें',
  busTrackStopByStop: 'स्टॉप-दर-स्टॉप ट्रैक व किराया',

  ambHeaderTitle: '108 आपातकालीन प्रतिक्रिया',
  ambHeaderSub: 'बिना टाइप 1-टैप चयन • सीधा क्रू नंबर • अस्पताल',
  ambSosBannerTitle: 'आपातकाल है? टाइप करने की जरूरत नहीं!',
  ambSosBannerSub: '1 टैप से नजदीकी खाली एम्बुलेंस, सीधा क्रू नंबर और ग्रीन-वेव तुरंत पाएं।',
  ambSosBtn: 'SOS — अभी नजदीकी खाली एम्बुलेंस पाएं',
  ambQuickTriageTitle: 'मरीज की स्थिति चुनें (टाइप नहीं करना)',
  ambQuickTriageSub: 'तुरंत सही मेडिकल उपकरण वाली एम्बुलेंस चुनता है',
  ambVoiceBtn: 'बोलकर बताएं (वॉइस SOS)',
  ambVoiceListening: 'सुन रहा है... अभी स्थिति बोलें',
  ambSearchPlaceholder: 'वैकल्पिक: यदि संभव हो तो लिखें...',
  ambNearestMatch: 'सुसज्जित एम्बुलेंस मिल गई',
  ambDirectCrewLabel: 'एम्बुलेंस क्रू का सीधा नंबर (डेमो)',
  ambCallCrewDirect: 'क्रू को सीधे कॉल करें',
  ambCall108: '108 डिस्पैच कॉल',
  ambGreenWaveOn: 'ग्रीन-वेव सक्रिय',
  ambGreenWaveOff: 'ग्रीन-वेव चालू करें',
  ambOnboardEquipment: 'वाहन में उपलब्ध मेडिकल उपकरण',
  ambTestAlert: '1.2 किमी अलर्ट जांचें',
  ambFocusOnMap: 'मैप पर देखें',
  ambHospitalsTitle: 'दावणगेरे के प्रमुख अस्पताल',
  ambFleetTitle: 'सभी 8 एम्बुलेंस वाहन (सीधे नंबर सहित)',
  ambStatusEmpty: 'उपलब्ध (खाली)',
  ambStatusEngaged: 'व्यस्त',
  ambSitCardiac: 'हृदय / सीने में दर्द',
  ambSitTrauma: 'दुर्घटना / रक्तस्राव',
  ambSitBreathing: 'सांस / ऑक्सीजन कमी',
  ambSitMaternity: 'गर्भावस्था / प्रसव',
  ambSitNeuro: 'बेहोशी / स्ट्रोक',
  ambSitPoisonBurn: 'जलना / सर्पदंश / विष',

  wasteHeaderTitle: 'कचरा वाहन ट्रैकर',
  wasteHeaderSub: 'निर्धारित वाहन • केवल सुबह की शिफ्ट (6:30–11:30 AM)',
  wasteYourRoad: 'अपनी सड़क / क्षेत्र चुनें',
  wasteVehicleLinePrefix: 'आपकी सड़क पर आने वाली निर्धारित कचरा गाड़ी:',
  wasteShiftMorningLive: 'सुबह की शिफ्ट अभी सक्रिय है',
  wasteShiftPreviewBadge: 'सुबह की शिफ्ट प्रीव्यू (डेमो)',
  wasteShiftCompleted: 'आज की सुबह की शिफ्ट समाप्त हो गई',
  wasteNextMorningWindow: 'अगली सुबह की पिकअप कल',
  wasteMorningOnlyExplain:
    'डोर-टू-डोर कचरा वाहन केवल सुबह की शिफ्ट (6:30–11:30 AM) में चलते हैं। अगली शिफ्ट शुरू होगी:',
  wasteArrivingIn: 'पहुंचने का समय लगभग',
  wastePassedToday: 'आज आपकी सड़क से निकल चुकी है',
  wastePreviewMorningBtn: 'सुबह की शिफ्ट वाहन प्रीव्यू देखें (डेमो)',
  wasteExitPreviewBtn: 'वर्तमान समय पर लौटें',
  wasteHomeAlert: 'सुबह का अलर्ट',
  wasteDemoCall: 'डेमो IVR कॉल',
  wasteReportMissed: 'मेरी सड़क पर छूटी कचरा पिकअप रिपोर्ट करें',
  wasteFleetHeading: 'नगर निगम कचरा वाहन फ्लीट',
  wasteTapToFocus: 'वाहन और रूट देखने के लिए टैप करें',
  wasteVerificationTitle: '5-चरणीय संग्रह सत्यापन',
  wasteHotspotsTitle: 'स्वच्छता निगरानी स्थान',
  wasteSteps: [
    '1. सुबह की शिफ्ट निर्धारित (6:30–11:30 AM)',
    '2. आपकी सड़क के पास (300 मीटर अलर्ट)',
    '3. वाहन क्षेत्र से गुजरा (संग्रह अभी अपुष्ट)',
    '4. क्रू QR स्कैन सत्यापित',
    '5. घर द्वारा कचरा पिकअप पुष्ट',
  ],
  wasteEndDemoCall: 'डेमो कॉल समाप्त करें',
};

export function getUrbanixCopy(locale: Locale): UrbanixCopy {
  if (locale === 'kn') return KN_COPY;
  if (locale === 'hi') return HI_COPY;
  return EN_COPY;
}

const KN_REPLACEMENTS: Array<[RegExp, string]> = [
  [/Chigateri General \(District\) Hospital/gi, 'ಚಿಗಟೇರಿ ಜಿಲ್ಲಾ ಆಸ್ಪತ್ರೆ'],
  [/Bapuji Hospital \(JJM Medical College\)/gi, 'ಬಾಪೂಜಿ ಆಸ್ಪತ್ರೆ (ಜೆಜೆಎಂ ವೈದ್ಯಕೀಯ ಕಾಲೇಜು)'],
  [/SS Institute of Medical Sciences \(SSIMS\)/gi, 'ಎಸ್.ಎಸ್. ವೈದ್ಯಕೀಯ ಆಸ್ಪತ್ರೆ (SSIMS)'],
  [/MCC A Block Water Tank – Ring Road Stretch/gi, 'ಎಂಸಿಸಿ ಎ ಬ್ಲಾಕ್ ವಾಟರ್ ಟ್ಯಾಂಕ್ – ರಿಂಗ್ ರಸ್ತೆ'],
  [/PB Road – Jayadeva Circle to KSRTC Exit/gi, 'ಪಿ.ಬಿ. ರಸ್ತೆ – ಜಯದೇವ ವೃತ್ತದಿಂದ ಕೆಎಸ್‌ಆರ್‌ಟಿಸಿ'],
  [/Shamanur Road – BIET Frontage Corridor/gi, 'ಶಾಮನೂರು ರಸ್ತೆ – ಬಿಐಇಟಿ ಕಾಲೇಜು ಮುಂಭಾಗ'],
  [/AVK College Road – Inner Ward Link/gi, 'ಎವಿಕೆ ಕಾಲೇಜು ರಸ್ತೆ – ಒಳ ವಾರ್ಡ್ ಸಂಪರ್ಕ'],
  [/Hadadi Road – SS Layout Link Stretch/gi, 'ಹದಡಿ ರಸ್ತೆ – ಎಸ್.ಎಸ್. ಲೇಔಟ್ ಸಂಪರ್ಕ ರಸ್ತೆ'],
  [/Mandipet & Ashoka Road – Smart Corridor/gi, 'ಮಂಡಿಪೇಟೆ ಮತ್ತು ಅಶೋಕ ರಸ್ತೆ – ಸ್ಮಾರ್ಟ್ ಕಾರಿಡಾರ್'],
  [/Kundavada Lake Perimeter & Ring Road Approach/gi, 'ಕುಂದವಾಡ ಕೆರೆ ಸುತ್ತು ಮತ್ತು ರಿಂಗ್ ರಸ್ತೆ ಸಂಪರ್ಕ'],
  [/NH-48 Davangere Bypass – Harihar Service Lane/gi, 'ಎನ್‌ಎಚ್-48 ದಾವಣಗೆರೆ ಬೈಪಾಸ್ – ಹರಿಹರ ಸರ್ವಿಸ್ ರಸ್ತೆ'],
  [/Deccan Ward Paving & Bitumen Works \(DEMO\)/gi, 'ಡೆಕ್ಕನ್ ವಾರ್ಡ್ ಪೇವಿಂಗ್ ವರ್ಕ್ಸ್ (ಡೆಮೋ)'],
  [/Sahyadri Smart Roads & White-Topping Corp \(DEMO\)/gi, 'ಸಹ್ಯಾದ್ರಿ ಸ್ಮಾರ್ಟ್ ರೋಡ್ಸ್ ಕಾರ್ಪ್ (ಡೆಮೋ)'],
  [/Chitradurga–Davangere Highway EPCJV \(DEMO\)/gi, 'ಚಿತ್ರದುರ್ಗ–ದಾವಣಗೆರೆ ಹೆದ್ದಾರಿ EPC (ಡೆಮೋ)'],
  [/Mandipet/gi, 'ಮಂಡಿಪೇಟೆ'],
  [/Ashoka Road/gi, 'ಅಶೋಕ ರಸ್ತೆ'],
  [/Kundavada/gi, 'ಕುಂದವಾಡ'],
  [/Industrial Area/gi, 'ಕೈಗಾರಿಕಾ ಪ್ರದೇಶ'],
  [/Hadadi Road/gi, 'ಹದಡಿ ರಸ್ತೆ'],
  [/SS Layout/gi, 'ಎಸ್.ಎಸ್. ಲೇಔಟ್'],
  [/Bituminous Concrete Overlay/gi, 'ಡಾಂಬರು ರಸ್ತೆ ಮೇಲ್ಪದರ'],
  [/Major Bituminous Road/gi, 'ಪ್ರಮುಖ ಡಾಂಬರು ರಸ್ತೆ'],
  [/Cement Concrete Rigid Road/gi, 'ಸಿಮೆಂಟ್ ಕಾಂಕ್ರೀಟ್ ರಸ್ತೆ'],
  [/Sample Civic Infra Builders Pvt Ltd \(DEMO\)/gi, 'ಸ್ಯಾಂಪಲ್ ಸಿವಿಕ್ ಇನ್ಫ್ರಾ ಬಿಲ್ಡರ್ಸ್ (ಡೆಮೋ)'],
  [/Tungabhadra Roadworks Co\. \(DEMO\)/gi, 'ತುಂಗಭದ್ರಾ ರೋಡ್‌ವರ್ಕ್ಸ್ ಕಂ. (ಡೆಮೋ)'],
  [/Malnad Utility Ducting Associates \(DEMO\)/gi, 'ಮಲೆನಾಡು ಯುಟಿಲಿಟಿ ಅಸೋಸಿಯೇಟ್ಸ್ (ಡೆಮೋ)'],
  [/Cardiac Defibrillator/gi, 'ಹೃದಯ ಡಿಫಿಬ್ರಿಲೇಟರ್'],
  [/Cardiac Monitor/gi, 'ಹೃದಯ ಮಾನಿಟರ್'],
  [/Mobile ICU Ventilator/gi, 'ಮೊಬೈಲ್ ICU ವೆಂಟಿಲೇಟರ್'],
  [/Trauma Extrication Kit/gi, 'ಅಪಘಾತ ರಕ್ಷಣಾ ಕಿಟ್'],
  [/First Aid Trauma Kit/gi, 'ಪ್ರಥಮ ಚಿಕಿತ್ಸಾ ಟ್ರಾಮಾ ಕಿಟ್'],
  [/Oxygen Cylinder/gi, 'ಆಕ್ಸಿಜನ್ ಸಿಲಿಂಡರ್'],
  [/Oxygen Bank/gi, 'ಆಕ್ಸಿಜನ್ ಬ್ಯಾಂಕ್'],
  [/Oxygen/gi, 'ಆಕ್ಸಿಜನ್'],
  [/Ventilator/gi, 'ವೆಂಟಿಲೇಟರ್'],
  [/Defibrillator/gi, 'ಡಿಫಿಬ್ರಿಲೇಟರ್'],
  [/Paramedic Crew/gi, 'ಪ್ಯಾರಾಮೆಡಿಕ್ ಸಿಬ್ಬಂದಿ'],
  [/Paramedic/gi, 'ಪ್ಯಾರಾಮೆಡಿಕ್'],
  [/Doctor \+ EMT/gi, 'ವೈದ್ಯರು + EMT'],
  [/Stretcher/gi, 'ಸ್ಟ್ರೆಚರ್'],
  [/ECG Monitor/gi, 'ಇಸಿಜಿ ಮಾನಿಟರ್'],
  [/Trauma Splints/gi, 'ಟ್ರಾಮಾ ಸ್ಪ್ಲಿಂಟ್ಸ್'],
  [/Maternity/gi, 'ಹೆರಿಗೆ'],
  [/Vidyanagara/gi, 'ವಿದ್ಯಾನಗರ'],
  [/Jayadeva Circle/gi, 'ಜಯದೇವ ವೃತ್ತ'],
  [/PJ Extension/gi, 'ಪಿ.ಜೆ. ಎಕ್ಸ್‌ಟೆನ್ಷನ್'],
  [/MCC A Block/gi, 'ಎಂಸಿಸಿ ಎ ಬ್ಲಾಕ್'],
  [/MCC B Block/gi, 'ಎಂಸಿಸಿ ಬಿ ಬ್ಲಾಕ್'],
  [/Shamanur Road/gi, 'ಶಾಮನೂರು ರಸ್ತೆ'],
  [/BIET College Gate/gi, 'ಬಿಐಇಟಿ ಕಾಲೇಜು ಗೇಟ್'],
  [/BIET/gi, 'ಬಿಐಇಟಿ'],
  [/KSRTC Bus Stand/gi, 'ಕೆಎಸ್‌ಆರ್‌ಟಿಸಿ ಬಸ್ ನಿಲ್ದಾಣ'],
  [/Davangere Railway Station/gi, 'ದಾವಣಗೆರೆ ರೈಲ್ವೆ ನಿಲ್ದಾಣ'],
  [/Central Hub/gi, 'ಕೇಂದ್ರ ವಲಯ'],
  [/PB Road/gi, 'ಪಿ.ಬಿ. ರಸ್ತೆ'],
  [/AVK College Road/gi, 'ಎವಿಕೆ ಕಾಲೇಜು ರಸ್ತೆ'],
  [/Bapuji Hospital/gi, 'ಬಾಪೂಜಿ ಆಸ್ಪತ್ರೆ'],
  [/Kundavada Lake/gi, 'ಕುಂದವಾಡ ಕೆರೆ'],
  [/inspection_pending|inspection pending/gi, 'ಪರಿಶೀಲನೆ ಬಾಕಿ'],
  [/verified_resolved|verified resolved/gi, 'ದುರಸ್ತಿ ದೃಢಪಟ್ಟಿದೆ'],
  [/in_progress|in progress/gi, 'ಪ್ರಗತಿಯಲ್ಲಿದೆ'],
  [/monitoring/gi, 'ನಿಗಾದಲ್ಲಿದೆ'],
  [/verified/gi, 'ದೃಢಪಟ್ಟಿದೆ'],
  [/reported/gi, 'ದಾಖಲಾಗಿದೆ'],
  [/Ward (\d+)/gi, 'ವಾರ್ಡ್ $1'],
];

const HI_REPLACEMENTS: Array<[RegExp, string]> = [
  [/Chigateri General \(District\) Hospital/gi, 'चिगटेरी जिला अस्पताल'],
  [/Bapuji Hospital \(JJM Medical College\)/gi, 'बापूजी अस्पताल (जेजेएम मेडिकल कॉलेज)'],
  [/SS Institute of Medical Sciences \(SSIMS\)/gi, 'एस.एस. मेडिकल अस्पताल (SSIMS)'],
  [/MCC A Block Water Tank – Ring Road Stretch/gi, 'एमसीसी ए ब्लॉक वाटर टैंक – रिंग रोड'],
  [/PB Road – Jayadeva Circle to KSRTC Exit/gi, 'पी.बी. रोड – जयदेव सर्कल से केएसआरटीसी'],
  [/Shamanur Road – BIET Frontage Corridor/gi, 'शामनूर रोड – बीआईईटी कॉलेज मार्ग'],
  [/AVK College Road – Inner Ward Link/gi, 'एवीके कॉलेज रोड – आंतरिक वार्ड मार्ग'],
  [/Hadadi Road – SS Layout Link Stretch/gi, 'हदडी रोड – एस.एस. लेआउट लिंक मार्ग'],
  [/Mandipet & Ashoka Road – Smart Corridor/gi, 'मंडीपेट और अशोक रोड – स्मार्ट कॉरिडोर'],
  [/Kundavada Lake Perimeter & Ring Road Approach/gi, 'कुंदवाड़ा झील परिधि और रिंग रोड लिंक'],
  [/NH-48 Davangere Bypass – Harihar Service Lane/gi, 'एनएच-48 दावणगेरे बाईपास – हरिहर सर्विस लेन'],
  [/Deccan Ward Paving & Bitumen Works \(DEMO\)/gi, 'डेक्कन वार्ड पेविंग वर्क्स (डेमो)'],
  [/Sahyadri Smart Roads & White-Topping Corp \(DEMO\)/gi, 'सह्याद्री स्मार्ट रोड्स कॉर्प (डेमो)'],
  [/Chitradurga–Davangere Highway EPCJV \(DEMO\)/gi, 'चित्रदुर्ग–दावणगेरे हाईवे EPC (डेमो)'],
  [/Mandipet/gi, 'मंडीपेट'],
  [/Ashoka Road/gi, 'अशोक रोड'],
  [/Kundavada/gi, 'कुंदवाड़ा'],
  [/Industrial Area/gi, 'औद्योगिक क्षेत्र'],
  [/Hadadi Road/gi, 'हदडी रोड'],
  [/SS Layout/gi, 'एस.एस. लेआउट'],
  [/Bituminous Concrete Overlay/gi, 'डामर कंक्रीट ओवरले'],
  [/Major Bituminous Road/gi, 'प्रमुख डामर सड़क'],
  [/Cement Concrete Rigid Road/gi, 'सीमेंट कंक्रीट सड़क'],
  [/Sample Civic Infra Builders Pvt Ltd \(DEMO\)/gi, 'सैंपल सिविक इंफ्रा बिल्डर्स (डेमो)'],
  [/Tungabhadra Roadworks Co\. \(DEMO\)/gi, 'तुंगभद्रा रोडवर्क्स कं. (डेमो)'],
  [/Malnad Utility Ducting Associates \(DEMO\)/gi, 'मलनाड यूटिलिटी एसोसिएट्स (डेमो)'],
  [/Cardiac Defibrillator/gi, 'कार्डियक डिफिब्रिलेटर'],
  [/Cardiac Monitor/gi, 'कार्डियक मॉनिटर'],
  [/Mobile ICU Ventilator/gi, 'मोबाइल ICU वेंटिलेटर'],
  [/Trauma Extrication Kit/gi, 'ट्रॉमा बचाव किट'],
  [/Oxygen Cylinder/gi, 'ऑक्सीजन सिलेंडर'],
  [/Oxygen Bank/gi, 'ऑक्सीजन बैंक'],
  [/Oxygen/gi, 'ऑक्सीजन'],
  [/Ventilator/gi, 'वेंटिलेटर'],
  [/Defibrillator/gi, 'डिफिब्रिलेटर'],
  [/Paramedic Crew/gi, 'पैरामेडिक टीम'],
  [/Paramedic/gi, 'पैरामेडिक'],
  [/Doctor \+ EMT/gi, 'डॉक्टर + EMT'],
  [/Stretcher/gi, 'स्ट्रेचर'],
  [/ECG Monitor/gi, 'ईसीजी मॉनिटर'],
  [/Vidyanagara/gi, 'विद्यानगर'],
  [/Jayadeva Circle/gi, 'जयदेव सर्कल'],
  [/PJ Extension/gi, 'पी.जे. एक्सटेंशन'],
  [/MCC A Block/gi, 'एमसीसी ए ब्लॉक'],
  [/Shamanur Road/gi, 'शामनूर रोड'],
  [/BIET College Gate/gi, 'बीआईईटी कॉलेज गेट'],
  [/KSRTC Bus Stand/gi, 'केएसआरटीसी बस स्टैंड'],
  [/Central Hub/gi, 'केंद्रीय हब'],
  [/PB Road/gi, 'पी.बी. रोड'],
  [/AVK College Road/gi, 'एवीके कॉलेज रोड'],
  [/Bapuji Hospital/gi, 'बापूजी अस्पताल'],
  [/inspection_pending|inspection pending/gi, 'निरीक्षण लंबित'],
  [/verified_resolved|verified resolved/gi, 'सत्यापित पूर्ण'],
  [/in_progress|in progress/gi, 'प्रगति पर'],
  [/monitoring/gi, 'निगरानी में'],
  [/verified/gi, 'सत्यापित'],
  [/reported/gi, 'दर्ज'],
  [/Ward (\d+)/gi, 'वार्ड $1'],
];

/**
 * Translates dynamic Davangere domain strings (roads, stops, hospitals, equipment, statuses)
 * cleanly into Kannada or Hindi so zero stray English labels remain when switching language.
 */
export function localizeDomainText(text: string, locale: Locale): string {
  if (!text || locale === 'en') return text;
  const rules = locale === 'kn' ? KN_REPLACEMENTS : HI_REPLACEMENTS;
  let out = text;
  for (const [pattern, replacement] of rules) {
    out = out.replace(pattern, replacement);
  }
  return out;
}
