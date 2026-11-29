import type { DataStatusLabel, IssueCategory, Locale, ReportStatus } from '@/domain/types';

export interface Messages {
  brand: {
    name: string;
    tagline: string;
    cityLabel: string;
  };
  nav: {
    home: string;
    city3d: string;
    streetToSeat: string;
    cityPulse: string;
    community: string;
    emergency: string;
    presentationMode: string;
    simpleMode: string;
    exploreMode: string;
  };
  hero: {
    eyebrow: string;
    headline: string;
    subheadline: string;
    primaryCta: string;
    secondaryCta: string;
    emergencyCta: string;
    corridorNotice: string;
    demoBanner: string;
  };
  features: {
    sectionTitle: string;
    f1Title: string;
    f1Desc: string;
    f2Title: string;
    f2Desc: string;
    f3Title: string;
    f3Desc: string;
  };
  map: {
    mode2d: string;
    mode3d: string;
    resetView: string;
    layersTitle: string;
    layerBuildings: string;
    layerBuses: string;
    layerRoutes: string;
    layerStops: string;
    layerWalkability: string;
    layerIssues: string;
    layerHospitals: string;
    buildingsDisclosure: string;
    listFallbackTitle: string;
    toggleListView: string;
    toggleMapView: string;
  };
  busRadar: {
    title: string;
    subtitle: string;
    modeLive: string;
    modeDemo: string;
    liveUnavailableNote: string;
    demoNote: string;
    play: string;
    pause: string;
    replay: string;
    followBus: string;
    following: string;
    stopFollowing: string;
    speed: string;
    nextStop: string;
    destination: string;
    routeProgress: string;
    stopTimeline: string;
    timetableNote: string;
    selectBusPrompt: string;
    busStopPassport: string;
    streetPassport: string;
    yes: string;
    no: string;
    unknown: string;
  };
  streetToSeat: {
    title: string;
    subtitle: string;
    originLabel: string;
    destinationLabel: string;
    modeShortest: string;
    modeEasier: string;
    modeShaded: string;
    distance: string;
    estWalk: string;
    minutes: string;
    meters: string;
    barriersTitle: string;
    noBarriers: string;
    unknownSegmentsTitle: string;
    accessibilityDisclaimer: string;
    busLegTitle: string;
    busLegNote: string;
  };
  cityPulse: {
    title: string;
    subtitle: string;
    filterAll: string;
    priorityScore: string;
    whyThisScore: string;
    weightsDisclaimer: string;
    beforeAfterTitle: string;
    beforeLabel: string;
    afterLabel: string;
    walkabilityGain: string;
    adminWorkflow: string;
    updateStatus: string;
    overridePriority: string;
    overrideReasonPlaceholder: string;
    applyUpdate: string;
  };
  community: {
    title: string;
    subtitle: string;
    feedTab: string;
    reportTab: string;
    repairsTab: string;
    confirmHelpful: string;
    confirmed: string;
    commentsTitle: string;
    addCommentPlaceholder: string;
    postComment: string;
    formTitle: string;
    titleLabel: string;
    categoryLabel: string;
    locationLabel: string;
    descriptionLabel: string;
    photoLabel: string;
    photoPrivacyNote: string;
    submitReport: string;
    submitting: string;
    submitSuccess: string;
    demoDataNote: string;
    emptyFeed: string;
  };
  emergency: {
    title: string;
    subtitle: string;
    honestyBanner: string;
    callNow: string;
    verifyDesk: string;
    sourceLabel: string;
    lastVerified: string;
    civicServicesTitle: string;
    civicServicesNote: string;
    openDvgSmartHelp: string;
  };
  statuses: Record<DataStatusLabel, string>;
  reportStatuses: Record<ReportStatus, string>;
  categories: Record<IssueCategory, string>;
  presentation: {
    title: string;
    stepOf: string;
    prev: string;
    next: string;
    close: string;
  };
  hud: {
    normalCity: string;
    smartAi: string;
    view3d: string;
    viewSatellite: string;
    viewRealMap: string;
    tourBtn: string;
    openPanelBtn: string;
    searchPlaceholder: string;
    tabTrip: string;
    tabInsideBus: string;
    tabSim: string;
    tabWaste: string;
    tabUtilities: string;
    tabCivic: string;
    whereGoing: string;
    swapBtn: string;
    boardPrefix: string;
    dropPrefix: string;
    googleMapBtn: string;
    useGpsBtn: string;
    dropPinBtn: string;
    tapMapHint: string;
    whereIsMyBusTitle: string;
    selectBusRegLabel: string;
    whereGetDownLabel: string;
    locateBusBtn: string;
    stopAlertBtn: string;
    alertArmedBtn: string;
    liveStopTrackTitle: string;
    departedBadge: string;
    busHereBadge: string;
    nextBadge: string;
    yourStopBadge: string;
    simHeaderTitle: string;
    cityOverviewBtn: string;
    streetViewBtn: string;
    locateMeBtn: string;
    sunnyDay: string;
    goldenDusk: string;
    eveningNight: string;
    compareTrafficTitle: string;
    normalCityRed: string;
    smartCityAi: string;
    jammedLabel: string;
    signalsLabel: string;
    co2Label: string;
    stressTestTitle: string;
    clearBtn: string;
    floodBtn: string;
    rushBtn: string;
    landmarksHeading: string;
    fly3dBtn: string;
    realMapBtn: string;
    sub108: string;
    subWalk: string;
    subPulse: string;
    subFeed: string;
    ambStatusHeader: string;
    engagedBadge: string;
    emptyBadge: string;
    directCallBtn: string;
    official108Btn: string;
    locate3dBtn: string;
    heavyTrafficStatus: string;
    smoothAiStatus: string;
    waitLabel: string;
    speedLabel: string;
    myGpsShort: string;
    realGoogleViewTitle: string;
    openGoogleStreetView: string;
    googleSatelliteMode: string;
    googleStreetMapMode: string;
    landmarkDetailsTitle: string;
    planTripHereBtn: string;
    infoBtn: string;
    catAll: string;
    catColleges: string;
    catFoodShop: string;
    catTemples: string;
    catLakes: string;
    catCivic: string;
    nearestBusStopLabel: string;
  };
}

export const MESSAGES: Record<Locale, Messages> = {
  en: {
    brand: {
      name: 'DAVANGERE ONE',
      tagline: 'Know the city. Improve the journey. Prove the impact.',
      cityLabel: 'Davangere, Karnataka',
    },
    nav: {
      home: 'Overview',
      city3d: '3D City & Bus Radar',
      streetToSeat: 'Street-to-Seat',
      cityPulse: 'CityPulse',
      community: 'Community',
      emergency: 'Emergency',
      presentationMode: 'Demo Tour',
      simpleMode: 'Simple Mode',
      exploreMode: 'Explore Mode',
    },
    hero: {
      eyebrow: 'Davangere Pilot Corridor · Interactive 3D Civic Platform',
      headline: 'Davangere, Connected.',
      subheadline: 'Discover journeys, explore your city and help build a better Davangere.',
      primaryCta: 'Explore Live City',
      secondaryCta: 'Find a Bus',
      emergencyCta: 'Emergency 108',
      corridorNotice:
        'Coverage notice: Only the surveyed Davangere pilot corridor (Railway Station – Hospitals – Vidyanagara – Kundavada Kere – SSIMS) is mapped. Not city-wide.',
      demoBanner:
        'DEMO / SIMULATED DATA active for hackathon presentation. Official DSCL live GPS API is not publicly authorised.',
    },
    features: {
      sectionTitle: 'Built for everyday journeys and measurable civic repairs',
      f1Title: '3D City & Bus Radar',
      f1Desc:
        'Explore Davangere roads, landmarks, bus stop passports and simulated corridor buses with clear data-source labels.',
      f2Title: 'Street-to-Seat Routing',
      f2Desc:
        'Compare Shortest vs Easier Walking routes with barrier penalties, dashed unknown segments, and an exact data-confidence label.',
      f3Title: 'CityPulse & Community',
      f3Desc:
        'Report street barriers, inspect the explainable 5-factor priority score, and verify before-and-after repair outcomes.',
    },
    map: {
      mode2d: '2D Map',
      mode3d: '3D City',
      resetView: 'Reset Camera',
      layersTitle: 'Map Layers',
      layerBuildings: '3D Buildings & Landmarks',
      layerBuses: 'Bus Radar (Demo)',
      layerRoutes: 'Bus Routes',
      layerStops: 'Bus Stops',
      layerWalkability: 'Walkability Segments',
      layerIssues: 'CityPulse Issues',
      layerHospitals: 'Hospitals',
      buildingsDisclosure:
        '3D layer combines OpenStreetMap building extrusions with clearly labelled illustrative civic landmarks (not an official municipal twin).',
      listFallbackTitle: 'Accessible List View',
      toggleListView: 'List View',
      toggleMapView: 'Map View',
    },
    busRadar: {
      title: 'Bus Radar',
      subtitle: 'Corridor transit explorer with Mode A (Authorised Live) and Mode B (Demo Simulation).',
      modeLive: 'Mode A: Authorised Live',
      modeDemo: 'Mode B: Demo Simulation',
      liveUnavailableNote:
        'Authorised DSCL / KSRTC live GPS feed is currently UNAVAILABLE (no public API confirmed). Switch to Mode B for the road-aligned presentation simulation.',
      demoNote:
        'DEMO / SIMULATED DATA: Vehicles are animated along real Davangere corridor geometry for presentation. Not live GPS.',
      play: 'Play',
      pause: 'Pause',
      replay: 'Replay',
      followBus: 'Follow Bus',
      following: 'Following',
      stopFollowing: 'Stop Following',
      speed: 'Sim Speed',
      nextStop: 'Next Stop',
      destination: 'Destination',
      routeProgress: 'Route Progress',
      stopTimeline: 'Stop Timeline',
      timetableNote: 'Not live. Timetable not confirmed by KSRTC.',
      selectBusPrompt: 'Select any moving bus on the 3D map or from the list below to inspect its route and stop timeline.',
      busStopPassport: 'Bus Stop Passport',
      streetPassport: 'Street Passport',
      yes: 'Surveyed: Yes',
      no: 'Surveyed: No',
      unknown: 'Unknown',
    },
    streetToSeat: {
      title: 'Street-to-Seat Journey Planner',
      subtitle:
        'Deterministic walkability routing over surveyed Davangere streets with honest data-confidence scoring.',
      originLabel: 'Start Point',
      destinationLabel: 'Destination',
      modeShortest: 'Shortest Path',
      modeEasier: 'Easier Walking',
      modeShaded: 'Shaded Route',
      distance: 'Walking Distance',
      estWalk: 'Estimated Walk',
      minutes: 'min',
      meters: 'm',
      barriersTitle: 'Surveyed Barriers & Notices',
      noBarriers: 'No surveyed barriers reported along these segments.',
      unknownSegmentsTitle: 'Unknown / Unsurveyed Segments',
      accessibilityDisclaimer:
        'We do not certify routes as wheelchair-accessible. Only surveyed street attributes are shown; unknown segments are dashed and penalised.',
      busLegTitle: 'Connected Corridor Bus Leg',
      busLegNote: 'Not live. Static corridor reference only; timetable not confirmed.',
    },
    cityPulse: {
      title: 'CityPulse Intelligence Dashboard',
      subtitle: 'Visual civic issue tracking, explainable priority scoring, and before-and-after repair evidence.',
      filterAll: 'All Issues',
      priorityScore: 'Priority Score',
      whyThisScore: 'Why this score',
      weightsDisclaimer: 'Proposed project weights (not official municipal policy). Freshness is excluded from the score.',
      beforeAfterTitle: 'Verified Before / After Repair Evidence',
      beforeLabel: 'Before Repair',
      afterLabel: 'After Repair',
      walkabilityGain: 'Measured Walkability Impact',
      adminWorkflow: 'Civic Review & Status Update',
      updateStatus: 'Status',
      overridePriority: 'Optional Priority Override (0–100)',
      overrideReasonPlaceholder: 'Mandatory written reason for any score override...',
      applyUpdate: 'Save Review Update',
    },
    community: {
      title: 'Davangere Community',
      subtitle: 'Local street reports, confirmations, discussion, and verified repair outcomes.',
      feedTab: 'Local Feed',
      reportTab: 'Report an Issue',
      repairsTab: 'Verified Repairs',
      confirmHelpful: 'Confirm Issue',
      confirmed: 'Confirmed',
      commentsTitle: 'Community Notes',
      addCommentPlaceholder: 'Add a factual on-ground update (avoid personal names or plate numbers)...',
      postComment: 'Post Note',
      formTitle: 'Submit a Street or Bus-Stop Observation',
      titleLabel: 'Short Title',
      categoryLabel: 'Category',
      locationLabel: 'Corridor Location',
      descriptionLabel: 'What did you observe?',
      photoLabel: 'Optional Photo (avoid faces and vehicle plates)',
      photoPrivacyNote: 'Submissions start as CITIZEN-SUBMITTED (unverified) until reviewed. Do not upload personal data.',
      submitReport: 'Submit Report',
      submitting: 'Submitting...',
      submitSuccess: 'Report saved to the Community feed with status Submitted.',
      demoDataNote: 'Seed entries are clearly marked DEMO. New reports you submit are saved live on the server.',
      emptyFeed: 'No reports match this filter yet.',
    },
    emergency: {
      title: 'Emergency Connect',
      subtitle: 'Verified emergency numbers and Davangere hospital locations — one tap from every screen.',
      honestyBanner:
        'Call these verified numbers directly. DAVANGERE ONE does not book, dispatch, or confirm ambulance availability.',
      callNow: 'Call',
      verifyDesk: 'Call 108 for ambulance (direct desk pending verification)',
      sourceLabel: 'Source',
      lastVerified: 'Last verified',
      civicServicesTitle: 'Official Civic Services',
      civicServicesNote:
        'DAVANGERE ONE is an independent civic prototype and is not affiliated with Davangere Smart City Limited or Davangere City Corporation. For official municipal complaints, use DVG Smart Help.',
      openDvgSmartHelp: 'Visit Official DSCL Portal',
    },
    statuses: {
      LIVE: 'LIVE',
      VERIFIED: 'VERIFIED',
      MANUALLY_UPDATED: 'MANUALLY UPDATED',
      CITIZEN_SUBMITTED: 'CITIZEN-SUBMITTED (unverified)',
      CACHED: 'CACHED',
      STALE: 'STALE',
      UNAVAILABLE: 'UNAVAILABLE',
      DEMO_SIMULATED: 'DEMO / SIMULATED',
    },
    reportStatuses: {
      submitted: 'Submitted',
      under_review: 'Under review',
      verified: 'Verified',
      in_progress: 'In progress',
      resolved: 'Resolved',
      rejected: 'Rejected',
    },
    categories: {
      broken_footpath: 'Broken Footpath',
      missing_crossing: 'Missing Crossing',
      bus_stop_damage: 'Bus Stop Issue',
      drainage_flooding: 'Drainage / Flooding',
      streetlight_out: 'Streetlight Out',
      road_pothole: 'Road Pothole',
      obstruction: 'Footpath Obstruction',
      public_notice: 'Public Notice',
    },
    presentation: {
      title: 'Judge Presentation Tour',
      stepOf: 'Step',
      prev: 'Previous',
      next: 'Next Step',
      close: 'Exit Tour',
    },
    hud: {
      normalCity: 'Normal City',
      smartAi: 'Smart AI',
      view3d: '3D City',
      viewSatellite: 'Satellite',
      viewRealMap: 'Real Map',
      tourBtn: 'Tour',
      openPanelBtn: 'Search & Simulator',
      searchPlaceholder: 'Search bus reg (KA-17-F-101) or stop...',
      tabTrip: 'Plan Trip',
      tabInsideBus: 'Conveyance',
      tabSim: '3D Sim',
      tabWaste: 'Waste',
      tabUtilities: 'Power/Net',
      tabCivic: 'Civic/108',
      whereGoing: 'Where are you going?',
      swapBtn: 'Swap',
      boardPrefix: 'Board',
      dropPrefix: 'Drop',
      googleMapBtn: 'Street View',
      useGpsBtn: 'Use GPS',
      dropPinBtn: 'Drop Pin',
      tapMapHint: 'Tap Map...',
      whereIsMyBusTitle: 'Conveyance · Live Bus & Timings',
      selectBusRegLabel: 'Select Vehicle Registration',
      whereGetDownLabel: 'Where do you want to get down?',
      locateBusBtn: 'Locate Bus',
      stopAlertBtn: 'Stop Alert',
      alertArmedBtn: 'Alert Armed!',
      liveStopTrackTitle: 'Live Stop Track',
      departedBadge: 'DEPARTED',
      busHereBadge: 'BUS HERE',
      nextBadge: 'NEXT',
      yourStopBadge: 'YOUR STOP',
      simHeaderTitle: 'DAVANGERE HD 3D SIMULATOR',
      cityOverviewBtn: 'City Overview 3D',
      streetViewBtn: '3D Street Angle',
      locateMeBtn: 'Locate My Location (GPS)',
      sunnyDay: 'Sunny Day',
      goldenDusk: 'Golden Dusk',
      eveningNight: 'Evening',
      compareTrafficTitle: 'Compare Normal City vs Smart City AI',
      normalCityRed: 'Normal City',
      smartCityAi: 'Smart City AI',
      jammedLabel: 'STOPPED',
      signalsLabel: 'AI SIGNALS',
      co2Label: 'CO₂ IDLING',
      stressTestTitle: 'What-If City Stress Test',
      clearBtn: 'Clear',
      floodBtn: 'Monsoon',
      rushBtn: '5PM Rush',
      landmarksHeading: 'Famous Davangere Landmarks (3D + Real Google View)',
      fly3dBtn: '3D View',
      realMapBtn: 'Real Map',
      sub108: '108',
      subWalk: 'Walk',
      subPulse: 'Pulse',
      subFeed: 'Feed',
      ambStatusHeader: '3D Ambulance Fleet · Tap Any Unit',
      engagedBadge: 'ENGAGED (ON CALL)',
      emptyBadge: 'EMPTY / AVAILABLE',
      directCallBtn: 'Call Direct',
      official108Btn: 'Official 108',
      locate3dBtn: 'Locate 3D',
      heavyTrafficStatus: 'Normal Traffic Signals',
      smoothAiStatus: 'Smooth Smart AI Flow',
      waitLabel: 'Wait',
      speedLabel: 'Speed',
      myGpsShort: 'My GPS',
      realGoogleViewTitle: 'Real Google Maps & Street View',
      openGoogleStreetView: 'Open 360° Google Street View',
      googleSatelliteMode: 'Google Satellite',
      googleStreetMapMode: 'Google Map',
      landmarkDetailsTitle: '3D Landmark Details',
      planTripHereBtn: 'Plan Bus Trip Here',
      infoBtn: 'Details',
      catAll: 'All',
      catColleges: 'Colleges',
      catFoodShop: 'Food & Shop',
      catTemples: 'Temples',
      catLakes: 'Lakes',
      catCivic: 'Civic',
      nearestBusStopLabel: 'Nearest Bus Stop',
    },
  },
  kn: {
    brand: {
      name: 'ದಾವಣಗೆರೆ ಒನ್',
      tagline: 'ನಗರವನ್ನು ತಿಳಿಯಿರಿ. ಪ್ರಯಾಣ ಸುಧಾರಿಸಿ. ಬದಲಾವಣೆ ಸಾಬೀತುಪಡಿಸಿ.',
      cityLabel: 'ದಾವಣಗೆರೆ, ಕರ್ನಾಟಕ',
    },
    nav: {
      home: 'ಮುಖಪುಟ',
      city3d: '3D ನಗರ ಮತ್ತು ಬಸ್ ರಾಡಾರ್',
      streetToSeat: 'ರಸ್ತೆಯಿಂದ ಸೀಟಿಗೆ',
      cityPulse: 'ಸಿಟಿಪಲ್ಸ್',
      community: 'ಸಮುದಾಯ',
      emergency: 'ತುರ್ತು ಸೇವೆ',
      presentationMode: 'ಡೆಮೊ ಪ್ರವಾಸ',
      simpleMode: 'ಸರಳ ಮೋಡ್',
      exploreMode: 'ಅನ್ವೇಷಣಾ ಮೋಡ್',
    },
    hero: {
      eyebrow: 'ದಾವಣಗೆರೆ ಪ್ರಾಯೋಗಿಕ ಕಾರಿಡಾರ್ · ಸಂವಾದಾತ್ಮಕ 3D ನಗರ ವೇದಿಕೆ',
      headline: 'ದಾವಣಗೆರೆ, ಸಂಪರ್ಕಿತ.',
      subheadline: 'ಪ್ರಯಾಣಗಳನ್ನು ಅರಿಯಿರಿ, ನಿಮ್ಮ ನಗರವನ್ನು ನೋಡಿ ಮತ್ತು ಉತ್ತಮ ದಾವಣಗೆರೆ ನಿರ್ಮಿಸಲು ಸಹಾಯ ಮಾಡಿ.',
      primaryCta: 'ನೇರ ನಗರ ನೋಡಿ',
      secondaryCta: 'ಬಸ್ ಹುಡುಕಿ',
      emergencyCta: 'ತುರ್ತು 108',
      corridorNotice:
        'ವ್ಯಾಪ್ತಿ ಸೂಚನೆ: ಸಮೀಕ್ಷೆ ಮಾಡಲಾದ ದಾವಣಗೆರೆ ಪ್ರಾಯೋಗಿಕ ಕಾರಿಡಾರ್ ಮಾತ್ರ ತೋರಿಸಲಾಗಿದೆ. ಸಂಪೂರ್ಣ ನಗರವಲ್ಲ.',
      demoBanner:
        'ಪ್ರದರ್ಶನಕ್ಕಾಗಿ ಡೆಮೊ / ಸಿಮ್ಯುಲೇಟೆಡ್ ಡೇಟಾ ಸಕ್ರಿಯವಾಗಿದೆ. ಅಧಿಕೃತ ಲೈವ್ ಜಿಪಿಎಸ್ ಫೀಡ್ ಲಭ್ಯವಿಲ್ಲ.',
    },
    features: {
      sectionTitle: 'ದೈನಂದಿನ ಪ್ರಯಾಣ ಮತ್ತು ನಗರ ದುರಸ್ತಿ ಪರಿಶೀಲನೆಗಾಗಿ ನಿರ್ಮಿಸಲಾಗಿದೆ',
      f1Title: '3D ನಗರ ಮತ್ತು ಬಸ್ ರಾಡಾರ್',
      f1Desc: 'ದಾವಣಗೆರೆಯ ರಸ್ತೆಗಳು, ಹೆಗ್ಗುರುತುಗಳು, ಬಸ್ ನಿಲ್ದಾಣದ ವಿವರಗಳು ಮತ್ತು ಡೆಮೊ ಬಸ್ ಚಲನೆಯನ್ನು ವೀಕ್ಷಿಸಿ.',
      f2Title: 'ರಸ್ತೆಯಿಂದ ಸೀಟಿಗೆ ಮಾರ್ಗ',
      f2Desc: 'ಅಡೆತಡೆಗಳು ಮತ್ತು ಡೇಟಾ ವಿಶ್ವಾಸಾರ್ಹತೆಯೊಂದಿಗೆ ಸುಲಭ ನಡಿಗೆ ಮಾರ್ಗವನ್ನು ಹೋಲಿಸಿ.',
      f3Title: 'ಸಿಟಿಪಲ್ಸ್ ಮತ್ತು ಸಮುದಾಯ',
      f3Desc: 'ರಸ್ತೆ ಸಮಸ್ಯೆಗಳನ್ನು ವರದಿ ಮಾಡಿ, ಆದ್ಯತೆಯ ಅಂಕಗಳನ್ನು ನೋಡಿ ಮತ್ತು ದುರಸ್ತಿ ಪುರಾವೆ ಪರಿಶೀಲಿಸಿ.',
    },
    map: {
      mode2d: '2D ನಕ್ಷೆ',
      mode3d: '3D ನಗರ',
      resetView: 'ನೋಟ ಮರುಹೊಂದಿಸಿ',
      layersTitle: 'ನಕ್ಷೆ ಪದರಗಳು',
      layerBuildings: '3D ಕಟ್ಟಡಗಳು ಮತ್ತು ಹೆಗ್ಗುರುತುಗಳು',
      layerBuses: 'ಬಸ್ ರಾಡಾರ್ (ಡೆಮೊ)',
      layerRoutes: 'ಬಸ್ ಮಾರ್ಗಗಳು',
      layerStops: 'ಬಸ್ ನಿಲ್ದಾಣಗಳು',
      layerWalkability: 'ನಡಿಗೆ ರಸ್ತೆಗಳು',
      layerIssues: 'ಸಿಟಿಪಲ್ಸ್ ಸಮಸ್ಯೆಗಳು',
      layerHospitals: 'ಆಸ್ಪತ್ರೆಗಳು',
      buildingsDisclosure:
        '3D ಪದರವು OpenStreetMap ಕಟ್ಟಡಗಳು ಮತ್ತು ವಿವರಣಾತ್ಮಕ ನಾಗರಿಕ ಹೆಗ್ಗುರುತುಗಳನ್ನು ಬಳಸುತ್ತದೆ.',
      listFallbackTitle: 'ಪಟ್ಟಿ ನೋಟ',
      toggleListView: 'ಪಟ್ಟಿ ನೋಟ',
      toggleMapView: 'ನಕ್ಷೆ ನೋಟ',
    },
    busRadar: {
      title: 'ಬಸ್ ರಾಡಾರ್',
      subtitle: 'ಮೋಡ್ A (ಅಧಿಕೃತ ಲೈವ್) ಮತ್ತು ಮೋಡ್ B (ಡೆಮೊ ಸಿಮ್ಯುಲೇಶನ್).',
      modeLive: 'ಮೋಡ್ A: ಅಧಿಕೃತ ಲೈವ್',
      modeDemo: 'ಮೋಡ್ B: ಡೆಮೊ ಸಿಮ್ಯುಲೇಶನ್',
      liveUnavailableNote:
        'ಅಧಿಕೃತ DSCL / KSRTC ಲೈವ್ ಜಿಪಿಎಸ್ ಫೀಡ್ ಲಭ್ಯವಿಲ್ಲ. ಪ್ರದರ್ಶನಕ್ಕಾಗಿ ಮೋಡ್ B ಬಳಸಿ.',
      demoNote:
        'ಡೆಮೊ / ಸಿಮ್ಯುಲೇಟೆಡ್ ಡೇಟಾ: ಪ್ರದರ್ಶನಕ್ಕಾಗಿ ಬಸ್‌ಗಳನ್ನು ರಸ್ತೆ ಮಾರ್ಗದಲ್ಲಿ ತೋರಿಸಲಾಗಿದೆ. ಇದು ಲೈವ್ ಜಿಪಿಎಸ್ ಅಲ್ಲ.',
      play: 'ಪ್ರಾರಂಭಿಸಿ',
      pause: 'ವಿರಾಮ',
      replay: 'ಮತ್ತೆ ಪ್ಲೇ ಮಾಡಿ',
      followBus: 'ಬಸ್ ಅನುಸರಿಸಿ',
      following: 'ಅನುಸರಿಸಲಾಗುತ್ತಿದೆ',
      stopFollowing: 'ನಿಲ್ಲಿಸಿ',
      speed: 'ವೇಗ',
      nextStop: 'ಮುಂದಿನ ನಿಲ್ದಾಣ',
      destination: 'ಗಮ್ಯಸ್ಥಾನ',
      routeProgress: 'ಮಾರ್ಗದ ಪ್ರಗತಿ',
      stopTimeline: 'ನಿಲ್ದಾಣದ ವೇಳಾಪಟ್ಟಿ',
      timetableNote: 'ಲೈವ್ ಅಲ್ಲ. KSRTC ವೇಳಾಪಟ್ಟಿ ದೃಢೀಕರಿಸಲಾಗಿಲ್ಲ.',
      selectBusPrompt: 'ವಿವರಗಳನ್ನು ನೋಡಲು ನಕ್ಷೆಯಲ್ಲಿ ಅಥವಾ ಪಟ್ಟಿಯಲ್ಲಿ ಯಾವುದೇ ಬಸ್ ಆಯ್ಕೆಮಾಡಿ.',
      busStopPassport: 'ಬಸ್ ನಿಲ್ದಾಣದ ಪಾಸ್‌ಪೋರ್ಟ್',
      streetPassport: 'ರಸ್ತೆ ಪಾಸ್‌ಪೋರ್ಟ್',
      yes: 'ಸಮೀಕ್ಷೆ: ಹೌದು',
      no: 'ಸಮೀಕ್ಷೆ: ಇಲ್ಲ',
      unknown: 'ತಿಳಿದಿಲ್ಲ',
    },
    streetToSeat: {
      title: 'ರಸ್ತೆಯಿಂದ ಸೀಟಿಗೆ ಮಾರ್ಗ ಯೋಜಕ',
      subtitle: 'ಸಮೀಕ್ಷೆ ಮಾಡಲಾದ ದಾವಣಗೆರೆ ರಸ್ತೆಗಳಲ್ಲಿ ಸುರಕ್ಷಿತ ನಡಿಗೆ ಮತ್ತು ಬಸ್ ಮಾರ್ಗ.',
      originLabel: 'ಪ್ರಾರಂಭ ಸ್ಥಳ',
      destinationLabel: 'ಗಮ್ಯಸ್ಥಾನ',
      modeShortest: 'ಅತಿ ಕಡಿಮೆ ದೂರ',
      modeEasier: 'ಸುಲಭ ನಡಿಗೆ',
      modeShaded: 'ನೆರಳಿನ ಮಾರ್ಗ',
      distance: 'ನಡಿಗೆ ದೂರ',
      estWalk: 'ಅಂದಾಜು ನಡಿಗೆ',
      minutes: 'ನಿಮಿಷ',
      meters: 'ಮೀ',
      barriersTitle: 'ಸಮೀಕ್ಷೆ ಮಾಡಲಾದ ಅಡೆತಡೆಗಳು',
      noBarriers: 'ಈ ಭಾಗದಲ್ಲಿ ಯಾವುದೇ ಅಡೆತಡೆ ದಾಖಲಾಗಿಲ್ಲ.',
      unknownSegmentsTitle: 'ಸಮೀಕ್ಷೆ ಆಗದ ರಸ್ತೆ ಭಾಗಗಳು',
      accessibilityDisclaimer:
        'ನಾವು ಯಾವುದೇ ಮಾರ್ಗವನ್ನು ವೀಲ್‌ಚೇರ್-ಸುರಕ್ಷಿತ ಎಂದು ಪ್ರಮಾಣೀಕರಿಸುವುದಿಲ್ಲ. ಸಮೀಕ್ಷೆ ಮಾಡಿದ ಅಂಶಗಳನ್ನು ಮಾತ್ರ ತೋರಿಸಲಾಗಿದೆ.',
      busLegTitle: 'ಸಂಪರ್ಕಿತ ಬಸ್ ಮಾರ್ಗ',
      busLegNote: 'ಲೈವ್ ಅಲ್ಲ. ಸ್ಥಿರ ಮಾರ್ಗದ ಮಾಹಿತಿ ಮಾತ್ರ.',
    },
    cityPulse: {
      title: 'ಸಿಟಿಪಲ್ಸ್ ನಗರ ಡ್ಯಾಶ್‌ಬೋರ್ಡ್',
      subtitle: 'ನಾಗರಿಕ ಸಮಸ್ಯೆಗಳು, ಪಾರದರ್ಶಕ ಆದ್ಯತಾ ಅಂಕಗಳು ಮತ್ತು ದುರಸ್ತಿ ಪುರಾವೆಗಳು.',
      filterAll: 'ಎಲ್ಲಾ ಸಮಸ್ಯೆಗಳು',
      priorityScore: 'ಆದ್ಯತಾ ಅಂಕ',
      whyThisScore: 'ಈ ಅಂಕ ಏಕೆ?',
      weightsDisclaimer: 'ಪ್ರಸ್ತಾವಿತ ಯೋಜನೆಯ ತೂಕಗಳು (ಅಧಿಕೃತ ಪಾಲಿಕೆ ನೀತಿಯಲ್ಲ).',
      beforeAfterTitle: 'ದುರಸ್ತಿ ಮೊದಲು / ನಂತರ ಪುರಾವೆ',
      beforeLabel: 'ದುರಸ್ತಿ ಮೊದಲು',
      afterLabel: 'ದುರಸ್ತಿ ನಂತರ',
      walkabilityGain: 'ನಡಿಗೆ ಸುಧಾರಣೆ',
      adminWorkflow: 'ಪರಿಶೀಲನೆ ಮತ್ತು ಸ್ಥಿತಿ ನವೀಕರಣ',
      updateStatus: 'ಸ್ಥಿತಿ',
      overridePriority: 'ಐಚ್ಛಿಕ ಆದ್ಯತೆ ಬದಲಾವಣೆ (0–100)',
      overrideReasonPlaceholder: 'ಬದಲಾವಣೆಗೆ ಲಿಖಿತ ಕಾರಣ ಕಡ್ಡಾಯ...',
      applyUpdate: 'ನವೀಕರಣ ಉಳಿಸಿ',
    },
    community: {
      title: 'ದಾವಣಗೆರೆ ಸಮುದಾಯ',
      subtitle: 'ಸ್ಥಳೀಯ ರಸ್ತೆ ವರದಿಗಳು, ದೃಢೀಕರಣಗಳು ಮತ್ತು ದುರಸ್ತಿ ಫಲಿತಾಂಶಗಳು.',
      feedTab: 'ಸ್ಥಳೀಯ ಫೀಡ್',
      reportTab: 'ಸಮಸ್ಯೆ ವರದಿ ಮಾಡಿ',
      repairsTab: 'ದೃಢೀಕೃತ ದುರಸ್ತಿಗಳು',
      confirmHelpful: 'ದೃಢೀಕರಿಸಿ',
      confirmed: 'ದೃಢೀಕರಿಸಲಾಗಿದೆ',
      commentsTitle: 'ಸಮುದಾಯದ ಟಿಪ್ಪಣಿಗಳು',
      addCommentPlaceholder: 'ಸ್ಥಳದ ವಾಸ್ತವ ಮಾಹಿತಿ ಸೇರಿಸಿ...',
      postComment: 'ಟಿಪ್ಪಣಿ ಕಳುಹಿಸಿ',
      formTitle: 'ರಸ್ತೆ ಅಥವಾ ಬಸ್ ನಿಲ್ದಾಣದ ಸಮಸ್ಯೆ ಸಲ್ಲಿಸಿ',
      titleLabel: 'ಶೀರ್ಷಿಕೆ',
      categoryLabel: 'ವರ್ಗ',
      locationLabel: 'ಕಾರಿಡಾರ್ ಸ್ಥಳ',
      descriptionLabel: 'ನೀವು ಏನು ಗಮನಿಸಿದಿರಿ?',
      photoLabel: 'ಫೋಟೋ (ಮುಖ ಅಥವಾ ವಾಹನ ಸಂಖ್ಯೆ ಬೇಡ)',
      photoPrivacyNote: 'ವರದಿಗಳು ಪರಿಶೀಲನೆಯಾಗುವವರೆಗೆ ನಾಗರಿಕ-ಸಲ್ಲಿಕೆ ಸ್ಥಿತಿಯಲ್ಲಿರುತ್ತವೆ.',
      submitReport: 'ವರದಿ ಸಲ್ಲಿಸಿ',
      submitting: 'ಸಲ್ಲಿಸಲಾಗುತ್ತಿದೆ...',
      submitSuccess: 'ನಿಮ್ಮ ವರದಿ ಸಮುದಾಯ ಫೀಡ್‌ನಲ್ಲಿ ಉಳಿಸಲಾಗಿದೆ.',
      demoDataNote: 'ಆರಂಭಿಕ ದಾಖಲೆಗಳು DEMO ಎಂದು ಗುರುತಿಸಲ್ಪಟ್ಟಿವೆ. ಹೊಸ ವರದಿಗಳು ಸರ್ವರ್‌ನಲ್ಲಿ ಉಳಿಯುತ್ತವೆ.',
      emptyFeed: 'ಈ ಫಿಲ್ಟರ್‌ಗೆ ಯಾವುದೇ ವರದಿಗಳಿಲ್ಲ.',
    },
    emergency: {
      title: 'ತುರ್ತು ಸಂಪರ್ಕ',
      subtitle: 'ದೃಢೀಕೃತ ತುರ್ತು ಸಂಖ್ಯೆಗಳು ಮತ್ತು ದಾವಣಗೆರೆ ಆಸ್ಪತ್ರೆಗಳ ಸ್ಥಳಗಳು.',
      honestyBanner:
        'ಈ ದೃಢೀಕೃತ ಸಂಖ್ಯೆಗಳಿಗೆ ನೇರವಾಗಿ ಕರೆ ಮಾಡಿ. ದಾವಣಗೆರೆ ಒನ್ ಆಂಬ್ಯುಲೆನ್ಸ್ ಬುಕ್ ಅಥವಾ ಕಳುಹಿಸುವುದಿಲ್ಲ.',
      callNow: 'ಕರೆ ಮಾಡಿ',
      verifyDesk: 'ಆಂಬ್ಯುಲೆನ್ಸ್‌ಗಾಗಿ 108 ಗೆ ಕರೆ ಮಾಡಿ',
      sourceLabel: 'ಮೂಲ',
      lastVerified: 'ಕೊನೆಯ ಪರಿಶೀಲನೆ',
      civicServicesTitle: 'ಅಧಿಕೃತ ನಾಗರಿಕ ಸೇವೆಗಳು',
      civicServicesNote:
        'ಇದು ಸ್ವತಂತ್ರ ಪ್ರಾಯೋಗಿಕ ವೇದಿಕೆ. ಅಧಿಕೃತ ಪಾಲಿಕೆ ದೂರುಗಳಿಗೆ DVG Smart Help ಬಳಸಿ.',
      openDvgSmartHelp: 'ಅಧಿಕೃತ DSCL ಪೋರ್ಟಲ್ ತೆರೆಯಿರಿ',
    },
    statuses: {
      LIVE: 'ಲೈವ್',
      VERIFIED: 'ದೃಢೀಕೃತ',
      MANUALLY_UPDATED: 'ಕೈಯಾರೆ ನವೀಕರಿಸಲಾಗಿದೆ',
      CITIZEN_SUBMITTED: 'ನಾಗರಿಕ ಸಲ್ಲಿಕೆ (ಪರಿಶೀಲಿಸಲಾಗಿಲ್ಲ)',
      CACHED: 'ಸಂಗ್ರಹಿತ',
      STALE: 'ಹಳೆಯ ಮಾಹಿತಿ',
      UNAVAILABLE: 'ಲಭ್ಯವಿಲ್ಲ',
      DEMO_SIMULATED: 'ಡೆಮೊ / ಸಿಮ್ಯುಲೇಟೆಡ್',
    },
    reportStatuses: {
      submitted: 'ಸಲ್ಲಿಸಲಾಗಿದೆ',
      under_review: 'ಪರಿಶೀಲನೆಯಲ್ಲಿದೆ',
      verified: 'ದೃಢೀಕೃತ',
      in_progress: 'ಕೆಲಸ ನಡೆಯುತ್ತಿದೆ',
      resolved: 'ಪರಿಹರಿಸಲಾಗಿದೆ',
      rejected: 'ತಿರಸ್ಕರಿಸಲಾಗಿದೆ',
    },
    categories: {
      broken_footpath: 'ಒಡೆದ ಫುಟ್‌ಪಾತ್',
      missing_crossing: 'ಕ್ರಾಸಿಂಗ್ ಇಲ್ಲ',
      bus_stop_damage: 'ಬಸ್ ನಿಲ್ದಾಣದ ಸಮಸ್ಯೆ',
      drainage_flooding: 'ಚರಂಡಿ / ನೀರು ನಿಲ್ಲುವಿಕೆ',
      streetlight_out: 'ಬೀದಿ ದೀಪ ಬಂದ್',
      road_pothole: 'ರಸ್ತೆ ಗುಂಡಿ',
      obstruction: 'ನಡಿಗೆ ಅಡೆತಡೆ',
      public_notice: 'ಸಾರ್ವಜನಿಕ ಸೂಚನೆ',
    },
    presentation: {
      title: 'ತೀರ್ಪುಗಾರರ ಡೆಮೊ ಪ್ರವಾಸ',
      stepOf: 'ಹಂತ',
      prev: 'ಹಿಂದಿನದು',
      next: 'ಮುಂದಿನ ಹಂತ',
      close: 'ಮುಚ್ಚಿ',
    },
    hud: {
      normalCity: 'ಸಾಮಾನ್ಯ ನಗರ',
      smartAi: 'ಸ್ಮಾರ್ಟ್ AI',
      view3d: '3D ನಗರ',
      viewSatellite: 'ಉಪಗ್ರಹ',
      viewRealMap: 'ನೈಜ ನಕ್ಷೆ',
      tourBtn: 'ಪ್ರವಾಸ',
      openPanelBtn: 'ಹುಡುಕಿ ಮತ್ತು ಸಿಮ್ಯುಲೇಟರ್',
      searchPlaceholder: 'ಬಸ್ ಸಂಖ್ಯೆ (KA-17-F-101) ಅಥವಾ ನಿಲ್ದಾಣ ಹುಡುಕಿ...',
      tabTrip: 'ಪ್ರಯಾಣ',
      tabInsideBus: 'ಸಂಚಾರ ಬಸ್',
      tabSim: '3D ಸಿಮ್',
      tabWaste: 'ಕಸ ರಾಡಾರ್',
      tabUtilities: 'ವಿದ್ಯುತ್/ನೆಟ್',
      tabCivic: 'ನಾಗರಿಕ/108',
      whereGoing: 'ನೀವು ಎಲ್ಲಿಗೆ ಹೋಗಬೇಕು?',
      swapBtn: 'ಬದಲಿಸಿ',
      boardPrefix: 'ಹತ್ತುವ ಸ್ಥಳ',
      dropPrefix: 'ಇಳಿಯುವ ಸ್ಥಳ',
      googleMapBtn: 'ನೈಜ ರಸ್ತೆ',
      useGpsBtn: 'GPS ಬಳಸಿ',
      dropPinBtn: 'ಪಿನ್ ಹಾಕಿ',
      tapMapHint: 'ನಕ್ಷೆ ಒತ್ತಿ...',
      whereIsMyBusTitle: 'ಸಂಚಾರ · ಲೈವ್ ಬಸ್ ಮತ್ತು ವೇಳಾಪಟ್ಟಿ',
      selectBusRegLabel: 'ಬಸ್ ನೋಂದಣಿ ಸಂಖ್ಯೆ ಆಯ್ಕೆಮಾಡಿ',
      whereGetDownLabel: 'ನೀವು ಎಲ್ಲಿ ಇಳಿಯಬೇಕು?',
      locateBusBtn: 'ಬಸ್ ತೋರಿಸಿ',
      stopAlertBtn: 'ನಿಲ್ದಾಣ ಅಲರ್ಟ್',
      alertArmedBtn: 'ಅಲರ್ಟ್ ಸಕ್ರಿಯ!',
      liveStopTrackTitle: 'ಲೈವ್ ನಿಲ್ದಾಣ ಟ್ರ್ಯಾಕ್',
      departedBadge: 'ಹೊರಟಿದೆ',
      busHereBadge: 'ಬಸ್ ಇಲ್ಲಿದೆ',
      nextBadge: 'ಮುಂದಿನದು',
      yourStopBadge: 'ನಿಮ್ಮ ನಿಲ್ದಾಣ',
      simHeaderTitle: 'ದಾವಣಗೆರೆ HD 3D ಸಿಮ್ಯುಲೇಟರ್',
      cityOverviewBtn: 'ನಗರ ನೋಟ 3D',
      streetViewBtn: 'ರಸ್ತೆ ನೋಟ',
      locateMeBtn: 'ನನ್ನ ಸ್ಥಳ ಗುರುತಿಸಿ (GPS)',
      sunnyDay: 'ಬಿಸಿಲು',
      goldenDusk: 'ಸಂಜೆ',
      eveningNight: 'ರಾತ್ರಿ',
      compareTrafficTitle: 'ಸಾಮಾನ್ಯ ನಗರ ಮತ್ತು ಸ್ಮಾರ್ಟ್ AI ಹೋಲಿಕೆ',
      normalCityRed: 'ಸಾಮಾನ್ಯ ನಗರ',
      smartCityAi: 'ಸ್ಮಾರ್ಟ್ ಸಿಟಿ AI',
      jammedLabel: 'ನಿಂತ ವಾಹನ',
      signalsLabel: 'AI ಸಿಗ್ನಲ್',
      co2Label: 'CO₂ ಪ್ರಮಾಣ',
      stressTestTitle: 'ನಗರ ಒತ್ತಡ ಪರೀಕ್ಷೆ',
      clearBtn: 'ಸಾಮಾನ್ಯ',
      floodBtn: 'ಮಳೆ',
      rushBtn: 'ಸಂಜೆ ದಟ್ಟಣೆ',
      landmarksHeading: 'ಪ್ರಸಿದ್ಧ ದಾವಣಗೆರೆ ಹೆಗ್ಗುರುತುಗಳು (3D + ಗೂಗಲ್ ನಕ್ಷೆ)',
      fly3dBtn: '3D ನೋಟ',
      realMapBtn: 'ನೈಜ ನಕ್ಷೆ',
      sub108: '108',
      subWalk: 'ನಡಿಗೆ',
      subPulse: 'ಪಲ್ಸ್',
      subFeed: 'ಫೀಡ್',
      ambStatusHeader: '3D ಆಂಬ್ಯುಲೆನ್ಸ್ ಸ್ಥಿತಿ · ಒತ್ತಿ ನೋಡಿ',
      engagedBadge: 'ಕಾರ್ಯನಿರತವಾಗಿದೆ',
      emptyBadge: 'ಖಾಲಿ / ಲಭ್ಯವಿದೆ',
      directCallBtn: 'ನೇರ ಕರೆ',
      official108Btn: 'ಅಧಿಕೃತ 108',
      locate3dBtn: '3D ಸ್ಥಳ',
      heavyTrafficStatus: 'ಸಾಮಾನ್ಯ ಸಂಚಾರ ಸಿಗ್ನಲ್',
      smoothAiStatus: 'ಸುಗಮ ಸ್ಮಾರ್ಟ್ AI ಸಂಚಾರ',
      waitLabel: 'ಕಾಯುವಿಕೆ',
      speedLabel: 'ವೇಗ',
      myGpsShort: 'ನನ್ನ GPS',
      realGoogleViewTitle: 'ನೈಜ ಗೂಗಲ್ ನಕ್ಷೆ ಮತ್ತು ಸ್ಟ್ರೀಟ್ ವ್ಯೂ',
      openGoogleStreetView: '360° ಗೂಗಲ್ ಸ್ಟ್ರೀಟ್ ವ್ಯೂ ತೆರೆಯಿರಿ',
      googleSatelliteMode: 'ಗೂಗಲ್ ಉಪಗ್ರಹ',
      googleStreetMapMode: 'ಗೂಗಲ್ ನಕ್ಷೆ',
      landmarkDetailsTitle: '3D ಹೆಗ್ಗುರುತು ವಿವರಗಳು',
      planTripHereBtn: 'ಇಲ್ಲಿಗೆ ಬಸ್ ಯೋಜಿಸಿ',
      infoBtn: 'ವಿವರ',
      catAll: 'ಎಲ್ಲಾ',
      catColleges: 'ಕಾಲೇಜು',
      catFoodShop: 'ದೋಸೆ/ಶಾಪ್',
      catTemples: 'ದೇವಾಲಯ',
      catLakes: 'ಕೆರೆಗಳು',
      catCivic: 'ನಗರ',
      nearestBusStopLabel: 'ಹತ್ತಿರದ ಬಸ್ ನಿಲ್ದಾಣ',
    },
  },
  hi: {
    brand: {
      name: 'दावणगेरे वन',
      tagline: 'शहर को जानें। सफर सुधारें। असर साबित करें।',
      cityLabel: 'दावणगेरे, कर्नाटक',
    },
    nav: {
      home: 'अवलोकन',
      city3d: '3D शहर और बस रडार',
      streetToSeat: 'स्ट्रीट-टू-सीट',
      cityPulse: 'सिटीपल्स',
      community: 'समुदाय',
      emergency: 'आपातकाल',
      presentationMode: 'डेमो टूर',
      simpleMode: 'सरल मोड',
      exploreMode: 'एक्सप्लोर मोड',
    },
    hero: {
      eyebrow: 'दावणगेरे पायलट कॉरिडोर · इंटरैक्टिव 3D शहरी मंच',
      headline: 'दावणगेरे, जुड़ा हुआ।',
      subheadline: 'सफर खोजें, अपने शहर को जानें और बेहतर दावणगेरे बनाने में मदद करें।',
      primaryCta: 'लाइव शहर देखें',
      secondaryCta: 'बस खोजें',
      emergencyCta: 'आपातकाल 108',
      corridorNotice:
        'कवरेज सूचना: केवल सर्वेक्षण किया गया दावणगेरे पायलट कॉरिडोर मैप किया गया है, पूरा शहर नहीं।',
      demoBanner:
        'प्रस्तुति के लिए डेमो / सिमुलेटेड डेटा सक्रिय है। आधिकारिक लाइव जीपीएस एपीआई उपलब्ध नहीं है।',
    },
    features: {
      sectionTitle: 'दैनिक यात्राओं और सत्यापित शहरी सुधारों के लिए निर्मित',
      f1Title: '3D शहर और बस रडार',
      f1Desc: 'दावणगेरे की सड़कें, लैंडमार्क, बस स्टॉप पासपोर्ट और डेमो बसों की गति देखें।',
      f2Title: 'स्ट्रीट-टू-सीट रूटिंग',
      f2Desc: 'बाधाओं और डेटा-विश्वास लेबल के साथ सबसे छोटे और आसान पैदल मार्ग की तुलना करें।',
      f3Title: 'सिटीपल्स और समुदाय',
      f3Desc: 'सड़क बाधाओं की रिपोर्ट करें, 5-कारक प्राथमिकता स्कोर समझें और मरम्मत का प्रमाण देखें।',
    },
    map: {
      mode2d: '2D मैप',
      mode3d: '3D शहर',
      resetView: 'कैमरा रीसेट करें',
      layersTitle: 'मैप लेयर्स',
      layerBuildings: '3D इमारतें और लैंडमार्क',
      layerBuses: 'बस रडार (डेमो)',
      layerRoutes: 'बस मार्ग',
      layerStops: 'बस स्टॉप',
      layerWalkability: 'पैदल मार्ग स्थिति',
      layerIssues: 'सिटीपल्स मुद्दे',
      layerHospitals: 'अस्पताल',
      buildingsDisclosure:
        '3D परत OpenStreetMap इमारतों और स्पष्ट रूप से चिह्नित डेमो लैंडमार्क को जोड़ती है।',
      listFallbackTitle: 'सुलभ सूची दृश्य',
      toggleListView: 'सूची दृश्य',
      toggleMapView: 'मैप दृश्य',
    },
    busRadar: {
      title: 'बस रडार',
      subtitle: 'मोड A (आधिकारिक लाइव) और मोड B (डेमो सिमुलेशन)।',
      modeLive: 'मोड A: आधिकारिक लाइव',
      modeDemo: 'मोड B: डेमो सिमुलेशन',
      liveUnavailableNote:
        'आधिकारिक DSCL / KSRTC लाइव जीपीएस फ़ीड उपलब्ध नहीं है। प्रस्तुति के लिए मोड B का उपयोग करें।',
      demoNote:
        'डेमो / सिमुलेटेड डेटा: प्रस्तुति के लिए बसों को वास्तविक सड़क मार्ग पर चलाया गया है। यह लाइव जीपीएस नहीं है।',
      play: 'चलाएं',
      pause: 'रोकें',
      replay: 'फिर चलाएं',
      followBus: 'बस फॉलो करें',
      following: 'फॉलो जारी',
      stopFollowing: 'रोकें',
      speed: 'गति',
      nextStop: 'अगला स्टॉप',
      destination: 'गंतव्य',
      routeProgress: 'मार्ग प्रगति',
      stopTimeline: 'स्टॉप टाइमलाइन',
      timetableNote: 'लाइव नहीं। KSRTC समय-सारिणी की पुष्टि नहीं है।',
      selectBusPrompt: 'विवरण देखने के लिए 3D मैप या सूची में किसी भी बस को चुनें।',
      busStopPassport: 'बस स्टॉप पासपोर्ट',
      streetPassport: 'सड़क पासपोर्ट',
      yes: 'सर्वेक्षण: हाँ',
      no: 'सर्वेक्षण: नहीं',
      unknown: 'अज्ञात',
    },
    streetToSeat: {
      title: 'स्ट्रीट-टू-सीट यात्रा योजनाकार',
      subtitle: 'सर्वेक्षण की गई सड़कों पर पारदर्शी डेटा-विश्वास के साथ पैदल और बस मार्ग।',
      originLabel: 'प्रारंभ बिंदु',
      destinationLabel: 'गंतव्य',
      modeShortest: 'सबसे छोटा मार्ग',
      modeEasier: 'आसान पैदल मार्ग',
      modeShaded: 'छायादार मार्ग',
      distance: 'पैदल दूरी',
      estWalk: 'अनुमानित पैदल समय',
      minutes: 'मिनट',
      meters: 'मी',
      barriersTitle: 'सर्वेक्षण की गई बाधाएं',
      noBarriers: 'इन खंडों पर कोई बाधा दर्ज नहीं है।',
      unknownSegmentsTitle: 'अज्ञात / असर्वेक्षित खंड',
      accessibilityDisclaimer:
        'हम किसी मार्ग को व्हीलचेयर-सुलभ प्रमाणित नहीं करते। केवल सर्वेक्षण किए गए तथ्य दिखाए जाते हैं।',
      busLegTitle: 'जुड़ा हुआ बस मार्ग',
      busLegNote: 'लाइव नहीं। केवल स्थिर कॉरिडोर संदर्भ।',
    },
    cityPulse: {
      title: 'सिटीपल्स शहरी डैशबोर्ड',
      subtitle: 'शहरी मुद्दों का मानचित्र, स्पष्ट प्राथमिकता स्कोर और मरम्मत से पहले/बाद का प्रमाण।',
      filterAll: 'सभी मुद्दे',
      priorityScore: 'प्राथमिकता स्कोर',
      whyThisScore: 'यह स्कोर क्यों?',
      weightsDisclaimer: 'प्रस्तावित परियोजना भार (आधिकारिक नगर नीति नहीं)।',
      beforeAfterTitle: 'मरम्मत से पहले / बाद का सत्यापित प्रमाण',
      beforeLabel: 'मरम्मत से पहले',
      afterLabel: 'मरम्मत के बाद',
      walkabilityGain: 'पैदल मार्ग सुधार',
      adminWorkflow: 'समीक्षा और स्थिति अपडेट',
      updateStatus: 'स्थिति',
      overridePriority: 'वैकल्पिक स्कोर ओवरराइड (0–100)',
      overrideReasonPlaceholder: 'ओवरराइड के लिए लिखित कारण अनिवार्य...',
      applyUpdate: 'अपडेट सहेजें',
    },
    community: {
      title: 'दावणगेरे समुदाय',
      subtitle: 'स्थानीय रिपोर्ट, पुष्टि, चर्चा और सत्यापित मरम्मत कहानियां।',
      feedTab: 'स्थानीय फ़ीड',
      reportTab: 'समस्या रिपोर्ट करें',
      repairsTab: 'सत्यापित मरम्मत',
      confirmHelpful: 'पुष्टि करें',
      confirmed: 'पुष्टि की गई',
      commentsTitle: 'समुदाय टिप्पणियां',
      addCommentPlaceholder: 'जमीनी जानकारी जोड़ें (व्यक्तिगत नाम या वाहन नंबर न लिखें)...',
      postComment: 'टिप्पणी भेजें',
      formTitle: 'सड़क या बस स्टॉप की समस्या दर्ज करें',
      titleLabel: 'संक्षिप्त शीर्षक',
      categoryLabel: 'श्रेणी',
      locationLabel: 'कॉरिडोर स्थान',
      descriptionLabel: 'आपने क्या देखा?',
      photoLabel: 'वैकल्पिक फ़ोटो (चेहरे और नंबर प्लेट से बचें)',
      photoPrivacyNote: 'समीक्षा तक रिपोर्ट नागरिक-सबमिट (असत्यापित) रहती है।',
      submitReport: 'रिपोर्ट सबमिट करें',
      submitting: 'सबमिट हो रहा है...',
      submitSuccess: 'आपकी रिपोर्ट समुदाय फ़ीड में सहेजी गई है।',
      demoDataNote: 'प्रारंभिक प्रविष्टियां DEMO चिह्नित हैं। आपकी नई रिपोर्ट सर्वर पर सहेजी जाती हैं।',
      emptyFeed: 'इस फ़िल्टर के लिए कोई रिपोर्ट नहीं मिली।',
    },
    emergency: {
      title: 'आपातकालीन संपर्क',
      subtitle: 'सत्यापित आपातकालीन नंबर और दावणगेरे अस्पतालों के स्थान।',
      honestyBanner:
        'कृपया इन सत्यापित नंबरों पर सीधे कॉल करें। दावणगेरे वन एम्बुलेंस बुक या डिस्पैच नहीं करता।',
      callNow: 'कॉल करें',
      verifyDesk: 'एम्बुलेंस के लिए 108 पर कॉल करें',
      sourceLabel: 'स्रोत',
      lastVerified: 'अंतिम सत्यापन',
      civicServicesTitle: 'आधिकारिक नागरिक सेवाएं',
      civicServicesNote:
        'यह एक स्वतंत्र प्रोटोटाइप है। आधिकारिक शिकायतों के लिए DVG Smart Help का उपयोग करें।',
      openDvgSmartHelp: 'आधिकारिक DSCL पोर्टल खोलें',
    },
    statuses: {
      LIVE: 'लाइव',
      VERIFIED: 'सत्यापित',
      MANUALLY_UPDATED: 'मैन्युअल अपडेट',
      CITIZEN_SUBMITTED: 'नागरिक सबमिट (असत्यापित)',
      CACHED: 'कैश्ड',
      STALE: 'पुराना डेटा',
      UNAVAILABLE: 'अनुपलब्ध',
      DEMO_SIMULATED: 'डेमो / सिमुलेटेड',
    },
    reportStatuses: {
      submitted: 'सबमिट किया गया',
      under_review: 'समीक्षाधीन',
      verified: 'सत्यापित',
      in_progress: 'प्रगति पर',
      resolved: 'समाधान हुआ',
      rejected: 'अस्वीकृत',
    },
    categories: {
      broken_footpath: 'टूटा फुटपाथ',
      missing_crossing: 'क्रॉसिंग नहीं',
      bus_stop_damage: 'बस स्टॉप समस्या',
      drainage_flooding: 'जलभराव / नाली',
      streetlight_out: 'स्ट्रीटलाइट बंद',
      road_pothole: 'सड़क गड्ढा',
      obstruction: 'रास्ते में बाधा',
      public_notice: 'सार्वजनिक सूचना',
    },
    presentation: {
      title: 'जज प्रेजेंटेशन टूर',
      stepOf: 'चरण',
      prev: 'पिछला',
      next: 'अगला चरण',
      close: 'बंद करें',
    },
    hud: {
      normalCity: 'सामान्य शहर',
      smartAi: 'स्मार्ट AI',
      view3d: '3D शहर',
      viewSatellite: 'सैटेलाइट',
      viewRealMap: 'असली मैप',
      tourBtn: 'टूर',
      openPanelBtn: 'खोज और सिम्युलेटर',
      searchPlaceholder: 'बस नंबर (KA-17-F-101) या स्टॉप खोजें...',
      tabTrip: 'यात्रा योजना',
      tabInsideBus: 'परिवहन बस',
      tabSim: '3D सिम',
      tabWaste: 'कचरा रडार',
      tabUtilities: 'बिजली/नेट',
      tabCivic: 'नागरिक/108',
      whereGoing: 'आप कहाँ जाना चाहते हैं?',
      swapBtn: 'बदलें',
      boardPrefix: 'बोर्डिंग',
      dropPrefix: 'ड्रॉप',
      googleMapBtn: 'असली स्ट्रीट',
      useGpsBtn: 'GPS उपयोग',
      dropPinBtn: 'पिन लगाएं',
      tapMapHint: 'मैप दबाएं...',
      whereIsMyBusTitle: 'परिवहन · लाइव बस और समय-सारिणी',
      selectBusRegLabel: 'बस रजिस्ट्रेशन नंबर चुनें',
      whereGetDownLabel: 'आपको कहाँ उतरना है?',
      locateBusBtn: 'बस दिखाएं',
      stopAlertBtn: 'स्टॉप अलर्ट',
      alertArmedBtn: 'अलर्ट चालू!',
      liveStopTrackTitle: 'लाइव स्टॉप ट्रैक',
      departedBadge: 'निकल चुकी',
      busHereBadge: 'बस यहाँ है',
      nextBadge: 'अगला',
      yourStopBadge: 'आपका स्टॉप',
      simHeaderTitle: 'दावणगेरे HD 3D सिम्युलेटर',
      cityOverviewBtn: 'शहर अवलोकन 3D',
      streetViewBtn: '3D स्ट्रीट कोण',
      locateMeBtn: 'मेरी लोकेशन खोजें (GPS)',
      sunnyDay: 'धूप दिन',
      goldenDusk: 'शाम',
      eveningNight: 'रात',
      compareTrafficTitle: 'सामान्य शहर बनाम स्मार्ट सिटी AI',
      normalCityRed: 'सामान्य शहर',
      smartCityAi: 'स्मार्ट सिटी AI',
      jammedLabel: 'रुके वाहन',
      signalsLabel: 'AI सिग्नल',
      co2Label: 'CO₂ उत्सर्जन',
      stressTestTitle: 'शहर स्ट्रेस टेस्ट',
      clearBtn: 'सामान्य',
      floodBtn: 'मानसून',
      rushBtn: 'शाम भीड़',
      landmarksHeading: 'प्रसिद्ध दावणगेरे लैंडमार्क (3D + गूगल मैप)',
      fly3dBtn: '3D देखें',
      realMapBtn: 'असली मैप',
      sub108: '108',
      subWalk: 'पैदल',
      subPulse: 'पल्स',
      subFeed: 'फ़ीड',
      ambStatusHeader: '3D एम्बुलेंस स्थिति · टैप करें',
      engagedBadge: 'व्यस्त (कॉल पर)',
      emptyBadge: 'खाली / उपलब्ध',
      directCallBtn: 'सीधी कॉल',
      official108Btn: 'आधिकारिक 108',
      locate3dBtn: '3D लोकेशन',
      heavyTrafficStatus: 'सामान्य ट्रैफिक सिग्नल',
      smoothAiStatus: 'सुगम स्मार्ट AI ट्रैफिक',
      waitLabel: 'प्रतीक्षा',
      speedLabel: 'गति',
      myGpsShort: 'मेरा GPS',
      realGoogleViewTitle: 'असली गूगल मैप्स और स्ट्रीट व्यू',
      openGoogleStreetView: '360° गूगल स्ट्रीट व्यू खोलें',
      googleSatelliteMode: 'गूगल सैटेलाइट',
      googleStreetMapMode: 'गूगल मैप',
      landmarkDetailsTitle: '3D लैंडमार्क विवरण',
      planTripHereBtn: 'यहाँ के लिए बस ट्रिप',
      infoBtn: 'विवरण',
      catAll: 'सभी',
      catColleges: 'कॉलेज',
      catFoodShop: 'डोसा/शॉप',
      catTemples: 'मंदिर',
      catLakes: 'झीलें',
      catCivic: 'शहर',
      nearestBusStopLabel: 'नजदीकी बस स्टॉप',
    },
  },
};
