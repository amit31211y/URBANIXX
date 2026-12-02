import type { Locale } from '@/domain/types';

export interface LandingCopy {
  skipToContent: string;
  navModules: string;
  navSimulator: string;
  navRoads: string;
  navRecords: string;
  navPrimaryCta: string;
  navMenuGroupInfra: string;
  navMenuGroupResponse: string;
  navMenuRoadsTitle: string;
  navMenuRoadsSub: string;
  navMenuContractsTitle: string;
  navMenuContractsSub: string;
  navMenuBusTitle: string;
  navMenuBusSub: string;
  navMenuAmbTitle: string;
  navMenuAmbSub: string;
  navMenuWasteTitle: string;
  navMenuWasteSub: string;
  navMenuCardTitle: string;
  navMenuCardSub: string;

  heroNotice: string;
  heroTitle: string;
  heroLead: string;
  heroPrimaryCta: string;
  heroSecondaryCta: string;
  heroFact1Label: string;
  heroFact1Value: string;
  heroFact2Label: string;
  heroFact2Value: string;
  heroFact3Label: string;
  heroFact3Value: string;
  heroFloatStatus: string;
  heroFloatScope: string;
  heroFloatTitle: string;

  simHeading: string;
  simLead: string;
  simExpandCta: string;
  simExitFull: string;
  simPauseMotion: string;
  simResumeMotion: string;
  simWorkspaceHint: string;

  modHeadingMain: string;
  modHeadingMuted: string;
  mod1Title: string;
  mod1Body: string;
  mod2Title: string;
  mod2Body: string;
  mod3Title: string;
  mod3Body: string;
  mod4Title: string;
  mod4Body: string;

  accHeading: string;
  accLead: string;
  accRow1Name: string;
  accRow1Meta: string;
  accRow1Val: string;
  accRow2Name: string;
  accRow2Meta: string;
  accRow2Val: string;
  accRow3Name: string;
  accRow3Meta: string;
  accRow3Val: string;
  accRow4Name: string;
  accRow4Meta: string;
  accRow4Val: string;
  accLink: string;

  closeHeading: string;
  closeLead: string;
  footerLede: string;
  footerCol1: string;
  footerCol2: string;
  footerCol3: string;
  footerCol4: string;
  footerCopyright: string;
  footerCreditsSummary: string;
  footerCreditsDetail: string;
}

const EN: LandingCopy = {
  skipToContent: 'Skip to content',
  navModules: 'Modules',
  navSimulator: 'Simulator',
  navRoads: 'Roads',
  navRecords: 'Records',
  navPrimaryCta: 'Open city simulator',
  navMenuGroupInfra: 'Roads and transit',
  navMenuGroupResponse: 'Emergency and waste',
  navMenuRoadsTitle: 'Road memory',
  navMenuRoadsSub: 'Before and after repair logs',
  navMenuContractsTitle: 'Warranty register',
  navMenuContractsSub: 'Active DLP contract lookup',
  navMenuBusTitle: 'City bus routes',
  navMenuBusSub: '36 wards, fares and street view',
  navMenuAmbTitle: '108 ambulance',
  navMenuAmbSub: 'Zero-typing triage and voice guard',
  navMenuWasteTitle: 'Morning tippers',
  navMenuWasteSub: 'Home ward schedule and 300m chime',
  navMenuCardTitle: 'Live 3D Davangere view',
  navMenuCardSub: 'Switch between 3D twin, 2D map and street view',

  heroNotice: '36 Davangere wards mapped · 14 bus routes · 8 ambulances',
  heroTitle: 'Civic operations software for Davangere',
  heroLead:
    'Check road repair records, track city buses, alert 108 crews and follow morning waste tippers on one Davangere map.',
  heroPrimaryCta: 'Open city simulator',
  heroSecondaryCta: 'Report road issue',
  heroFact1Label: 'Wards mapped',
  heroFact1Value: '36',
  heroFact2Label: 'City bus routes',
  heroFact2Value: '14',
  heroFact3Label: 'Road corridors',
  heroFact3Value: '8',
  heroFloatStatus: 'Live map',
  heroFloatScope: '36 wards',
  heroFloatTitle: 'Roads, buses, 108 and morning waste',

  simHeading: 'Work from one live Davangere map',
  simLead:
    'Switch between road durability history, city buses, 108 medical triage and morning waste tippers beside the interactive 3D and 2D city view.',
  simExpandCta: 'Expand full 360 view',
  simExitFull: 'Return to split view',
  simPauseMotion: 'Pause 3D simulation',
  simResumeMotion: 'Resume 3D simulation',
  simWorkspaceHint: 'Choose a municipal module on the left to inspect corridors, vehicles and alerts on the map.',

  modHeadingMain: 'Four municipal modules.',
  modHeadingMuted: 'Road durability, buses, 108 triage and waste collection in one workspace.',
  mod1Title: 'Track road repair history',
  mod1Body:
    'Check corridor reliability scores, IRC:82 visual severity grades, active warranty windows and matched repair photographs.',
  mod2Title: 'Plan every city bus ride',
  mod2Body:
    'Pick any of 36 Davangere wards for live route progress, ordinary and AC fares and street-level drop-off previews.',
  mod3Title: 'Reach 108 without typing',
  mod3Body:
    'Select one of six medical tiles or speak with four-layer prank filtering to contact nearby crews and hospitals.',
  mod4Title: 'Hear your morning tipper',
  mod4Body:
    'Save your home street once to follow the 6:30 to 11:30 AM shift with a 300-metre chime and automatic GPS status.',

  accHeading: 'Public road contracts and warranty records',
  accLead:
    'Reliability scores weight condition, durability, quality, response speed and inspection coverage, keeping Davangere Smart City contracts linked to active warranty periods.',
  accRow1Name: 'UIPL Smart Roads Package',
  accRow1Meta: 'DSCL ABD Road Works · Public tender record',
  accRow1Val: '₹46.31 Cr',
  accRow2Name: 'Chowkipet Road Upgrade',
  accRow2Meta: 'Davangere Smart City Limited · Public work record',
  accRow2Val: '₹9.88 Cr',
  accRow3Name: 'Mandipet Corridor Works',
  accRow3Meta: 'Davangere Smart City Limited · Public work record',
  accRow3Val: '₹5.94 Cr',
  accRow4Name: 'MG Road Improvement',
  accRow4Meta: 'Davangere Smart City Limited · Public work record',
  accRow4Val: '₹5.60 Cr',
  accLink: 'Open contractor register',

  closeHeading: 'Open the live Davangere map',
  closeLead: 'Available across all 36 Davangere wards in English, Kannada and Hindi.',
  footerLede:
    'Civic operations software for Davangere road durability, city buses, 108 triage and morning waste collection.',
  footerCol1: 'Modules',
  footerCol2: 'Map views',
  footerCol3: 'Records',
  footerCol4: 'Languages',
  footerCopyright: '© 2026 URBANIX Davangere',
  footerCreditsSummary: 'Photographs: Davangere landmarks and Karnataka roads via Wikimedia Commons',
  footerCreditsDetail:
    'Davangere City Corporation, city bus, 108 ambulance, municipal waste tipper and Karnataka daytime road photographs sourced from Wikimedia Commons under CC BY-SA and CC0 licences.',
};

const KN: LandingCopy = {
  skipToContent: 'ಮುಖ್ಯ ವಿಷಯಕ್ಕೆ ಹೋಗಿ',
  navModules: 'ವಿಭಾಗಗಳು',
  navSimulator: 'ಸಿಮ್ಯುಲೇಟರ್',
  navRoads: 'ರಸ್ತೆಗಳು',
  navRecords: 'ದಾಖಲೆಗಳು',
  navPrimaryCta: 'ನಗರ ಸಿಮ್ಯುಲೇಟರ್ ತೆರೆಯಿರಿ',
  navMenuGroupInfra: 'ರಸ್ತೆ ಮತ್ತು ಸಾರಿಗೆ',
  navMenuGroupResponse: 'ತುರ್ತು ಮತ್ತು ಕಸ ಸಂಗ್ರಹಣೆ',
  navMenuRoadsTitle: 'ರಸ್ತೆ ಇತಿಹಾಸ',
  navMenuRoadsSub: 'ಮೊದಲು ಮತ್ತು ನಂತರದ ದುರಸ್ತಿ ಸಾಕ್ಷ್ಯ',
  navMenuContractsTitle: 'ವಾರಂಟಿ ನೋಂದಣಿ',
  navMenuContractsSub: 'ಸಕ್ರಿಯ DLP ಗುತ್ತಿಗೆ ಪರಿಶೀಲನೆ',
  navMenuBusTitle: 'ನಗರ ಬಸ್ ಮಾರ್ಗಗಳು',
  navMenuBusSub: '36 ವಾರ್ಡ್‌ಗಳು, ಟಿಕೆಟ್ ದರ ಮತ್ತು ರಸ್ತೆ ನೋಟ',
  navMenuAmbTitle: '108 ಆಂಬ್ಯುಲೆನ್ಸ್',
  navMenuAmbSub: 'ಟೈಪ್ ಇಲ್ಲದೆ ತುರ್ತು ಆಯ್ಕೆ ಮತ್ತು ಧ್ವನಿ ರಕ್ಷಣೆ',
  navMenuWasteTitle: 'ಬೆಳಗಿನ ಕಸದ ವಾಹನ',
  navMenuWasteSub: 'ಮನೆ ವಾರ್ಡ್ ವೇಳಾಪಟ್ಟಿ ಮತ್ತು 300ಮೀ ಗಂಟೆ',
  navMenuCardTitle: 'ಲೈವ್ 3D ದಾವಣಗೆರೆ ನಕ್ಷೆ',
  navMenuCardSub: '3D ನಗರ, 2D ನಕ್ಷೆ ಮತ್ತು ರಸ್ತೆ ನೋಟ ಬದಲಿಸಿ',

  heroNotice: '36 ದಾವಣಗೆರೆ ವಾರ್ಡ್‌ಗಳು · 14 ಬಸ್ ಮಾರ್ಗಗಳು · 8 ಆಂಬ್ಯುಲೆನ್ಸ್‌ಗಳು',
  heroTitle: 'ದಾವಣಗೆರೆ ನಾಗರಿಕ ಕಾರ್ಯಾಚರಣೆ ವೇದಿಕೆ',
  heroLead:
    'ರಸ್ತೆ ದುರಸ್ತಿ ಇತಿಹಾಸ ಪರಿಶೀಲಿಸಿ, ನಗರ ಬಸ್ ಅನುಸರಿಸಿ, ಟೈಪ್ ಮಾಡದೆ 108 ಸಿಬ್ಬಂದಿ ಸಂಪರ್ಕಿಸಿ ಮತ್ತು ಬೆಳಗಿನ ಕಸದ ವಾಹನದ ಸೂಚನೆ ಪಡೆಯಿರಿ.',
  heroPrimaryCta: 'ನಗರ ಸಿಮ್ಯುಲೇಟರ್ ತೆರೆಯಿರಿ',
  heroSecondaryCta: 'ರಸ್ತೆ ಸಮಸ್ಯೆ ವರದಿ ಮಾಡಿ',
  heroFact1Label: 'ವಾರ್ಡ್ ವ್ಯಾಪ್ತಿ',
  heroFact1Value: '36',
  heroFact2Label: 'ನಗರ ಬಸ್ ಮಾರ್ಗ',
  heroFact2Value: '14',
  heroFact3Label: 'ಮುಖ್ಯ ರಸ್ತೆಗಳು',
  heroFact3Value: '8',
  heroFloatStatus: 'ಲೈವ್ ನಕ್ಷೆ',
  heroFloatScope: '36 ವಾರ್ಡ್',
  heroFloatTitle: 'ರಸ್ತೆ, ಬಸ್, 108 ಮತ್ತು ಬೆಳಗಿನ ಕಸದ ವಾಹನ',

  simHeading: 'ಒಂದೇ ಲೈವ್ ದಾವಣಗೆರೆ ನಕ್ಷೆಯಲ್ಲಿ ಕಾರ್ಯನಿರ್ವಹಿಸಿ',
  simLead:
    '3D ಮತ್ತು 2D ದಾವಣಗೆರೆ ನಕ್ಷೆಯ ಪಕ್ಕದಲ್ಲೇ ರಸ್ತೆ ಬಾಳಿಕೆ ದಾಖಲೆ, ನಗರ ಬಸ್, 108 ತುರ್ತು ಸೇವೆ ಮತ್ತು ಕಸದ ವಾಹನವನ್ನು ಬದಲಿಸಿ ನೋಡಿ.',
  simExpandCta: 'ಪೂರ್ಣ 360 ನೋಟ ತೆರೆಯಿರಿ',
  simExitFull: 'ವಿಭಜಿತ ನೋಟಕ್ಕೆ ಹಿಂತಿರುಗಿ',
  simPauseMotion: '3D ಚಲನೆ ನಿಲ್ಲಿಸಿ',
  simResumeMotion: '3D ಚಲನೆ ಮುಂದುವರಿಸಿ',
  simWorkspaceHint: 'ನಕ್ಷೆಯಲ್ಲಿ ರಸ್ತೆ, ವಾಹನ ಮತ್ತು ಎಚ್ಚರಿಕೆ ನೋಡಲು ಎಡಭಾಗದ ವಿಭಾಗವನ್ನು ಆಯ್ಕೆಮಾಡಿ.',

  modHeadingMain: 'ನಾಲ್ಕು ನಾಗರಿಕ ವಿಭಾಗಗಳು.',
  modHeadingMuted: 'ರಸ್ತೆ ಬಾಳಿಕೆ, ಬಸ್ ಮಾರ್ಗ, 108 ತುರ್ತು ಮತ್ತು ಕಸ ಸಂಗ್ರಹಣೆ ಒಂದೇ ಕಡೆ.',
  mod1Title: 'ರಸ್ತೆ ದುರಸ್ತಿ ಇತಿಹಾಸ ಗಮನಿಸಿ',
  mod1Body:
    'ರಸ್ತೆ ವಿಶ್ವಾಸಾರ್ಹತೆ ಅಂಕ, IRC:82 ತೀವ್ರತೆ ಶ್ರೇಣಿ, ಸಕ್ರಿಯ ವಾರಂಟಿ ಅವಧಿ ಮತ್ತು ದುರಸ್ತಿ ಫೋಟೋಗಳನ್ನು ಪರಿಶೀಲಿಸಿ.',
  mod2Title: 'ಪ್ರತಿ ನಗರ ಬಸ್ ಪ್ರಯಾಣ ಯೋಜಿಸಿ',
  mod2Body:
    '36 ದಾವಣಗೆರೆ ವಾರ್ಡ್‌ಗಳಿಂದ ಬಸ್ ಸ್ಥಳ, ನಿಖರ ಸಾಮಾನ್ಯ ಮತ್ತು AC ಟಿಕೆಟ್ ದರ ಹಾಗೂ ಇಳಿಯುವ ಸ್ಥಳದ ರಸ್ತೆ ನೋಟ ನೋಡಿ.',
  mod3Title: 'ಟೈಪ್ ಮಾಡದೆ 108 ಸಂಪರ್ಕಿಸಿ',
  mod3Body:
    'ಆರು ವೈದ್ಯಕೀಯ ಕಾರ್ಡ್‌ಗಳಲ್ಲಿ ಒಂದನ್ನು ಒತ್ತಿ ಅಥವಾ ನಾಲ್ಕು ಹಂತದ ನಕಲಿ-ಕರೆ ರಕ್ಷಣೆಯ ಧ್ವನಿ ಎಚ್ಚರಿಕೆ ಬಳಸಿ.',
  mod4Title: 'ಬೆಳಗಿನ ಕಸದ ವಾಹನದ ಗಂಟೆ ಕೇಳಿ',
  mod4Body:
    'ನಿಮ್ಮ ಮನೆ ವಿಳಾಸವನ್ನು ಒಮ್ಮೆ ಉಳಿಸಿ, ಬೆಳಿಗ್ಗೆ 6:30 ರಿಂದ 11:30 ರವರೆಗೆ 300 ಮೀಟರ್ ಗಂಟೆ ಸೂಚನೆ ಪಡೆಯಿರಿ.',

  accHeading: 'ಸಾರ್ವಜನಿಕ ರಸ್ತೆ ಗುತ್ತಿಗೆ ಮತ್ತು ವಾರಂಟಿ ದಾಖಲೆಗಳು',
  accLead:
    'ರಸ್ತೆ ಸ್ಥಿತಿ, ದುರಸ್ತಿ ಬಾಳಿಕೆ, ಗುಣಮಟ್ಟ ಮತ್ತು ತಪಾಸಣೆ ಆಧರಿಸಿ ಅಂಕಗಳನ್ನು ಪಾರದರ್ಶಕವಾಗಿ ಲೆಕ್ಕಹಾಕಲಾಗುತ್ತದೆ. ಸಾರ್ವಜನಿಕ ದಾವಣಗೆರೆ ಸ್ಮಾರ್ಟ್ ಸಿಟಿ ಕಾಮಗಾರಿಗಳು ವಾರಂಟಿ ಅವಧಿಗೆ ಜೋಡಣೆಯಾಗಿವೆ.',
  accRow1Name: 'UIPL ಸ್ಮಾರ್ಟ್ ರಸ್ತೆ ಪ್ಯಾಕೇಜ್',
  accRow1Meta: 'DSCL ABD ರಸ್ತೆ ಕಾಮಗಾರಿ · ಸಾರ್ವಜನಿಕ ಟೆಂಡರ್ ದಾಖಲೆ',
  accRow1Val: '₹46.31 ಕೋಟಿ',
  accRow2Name: 'ಚೌಕಿಪೇಟೆ ರಸ್ತೆ ಅಭಿವೃದ್ಧಿ',
  accRow2Meta: 'ದಾವಣಗೆರೆ ಸ್ಮಾರ್ಟ್ ಸಿಟಿ ಲಿಮಿಟೆಡ್ · ಸಾರ್ವಜನಿಕ ದಾಖಲೆ',
  accRow2Val: '₹9.88 ಕೋಟಿ',
  accRow3Name: 'ಮಂಡಿಪೇಟೆ ರಸ್ತೆ ಕಾಮಗಾರಿ',
  accRow3Meta: 'ದಾವಣಗೆರೆ ಸ್ಮಾರ್ಟ್ ಸಿಟಿ ಲಿಮಿಟೆಡ್ · ಸಾರ್ವಜನಿಕ ದಾಖಲೆ',
  accRow3Val: '₹5.94 ಕೋಟಿ',
  accRow4Name: 'ಎಂ.ಜಿ. ರಸ್ತೆ ಸುಧಾರಣೆ',
  accRow4Meta: 'ದಾವಣಗೆರೆ ಸ್ಮಾರ್ಟ್ ಸಿಟಿ ಲಿಮಿಟೆಡ್ · ಸಾರ್ವಜನಿಕ ದಾಖಲೆ',
  accRow4Val: '₹5.60 ಕೋಟಿ',
  accLink: 'ಗುತ್ತಿಗೆದಾರರ ನೋಂದಣಿ ತೆರೆಯಿರಿ',

  closeHeading: 'ಲೈವ್ ದಾವಣಗೆರೆ ನಕ್ಷೆ ತೆರೆಯಿರಿ',
  closeLead: 'ದಾವಣಗೆರೆಯ ಎಲ್ಲಾ 36 ವಾರ್ಡ್‌ಗಳಲ್ಲಿ ಕನ್ನಡ, ಇಂಗ್ಲಿಷ್ ಮತ್ತು ಹಿಂದಿಯಲ್ಲಿ ಲಭ್ಯವಿದೆ.',
  footerLede:
    'ದಾವಣಗೆರೆ ರಸ್ತೆ ಬಾಳಿಕೆ, ನಗರ ಬಸ್, 108 ತುರ್ತು ಸೇವೆ ಮತ್ತು ಬೆಳಗಿನ ಕಸ ಸಂಗ್ರಹಣೆಗಾಗಿ ನಾಗರಿಕ ವೇದಿಕೆ.',
  footerCol1: 'ವಿಭಾಗಗಳು',
  footerCol2: 'ನಕ್ಷೆ ನೋಟ',
  footerCol3: 'ದಾಖಲೆಗಳು',
  footerCol4: 'ಭಾಷೆಗಳು',
  footerCopyright: '© 2026 URBANIX ದಾವಣಗೆರೆ',
  footerCreditsSummary: 'ಛಾಯಾಚಿತ್ರಗಳು: ವಿಕಿಮೀಡಿಯಾ ಕಾಮನ್ಸ್ ಮೂಲಕ ದಾವಣಗೆರೆ ಮತ್ತು ಕರ್ನಾಟಕ ರಸ್ತೆ ಚಿತ್ರಗಳು',
  footerCreditsDetail:
    'ದಾವಣಗೆರೆ ಮಹಾನಗರ ಪಾಲಿಕೆ, ನಗರ ಬಸ್, 108 ಆಂಬ್ಯುಲೆನ್ಸ್, ಕಸದ ವಾಹನ ಮತ್ತು ಕರ್ನಾಟಕದ ಹಗಲು ರಸ್ತೆ ಛಾಯಾಚಿತ್ರಗಳನ್ನು CC BY-SA ಮತ್ತು CC0 ಪರವಾನಗಿಗಳಡಿ ವಿಕಿಮೀಡಿಯಾ ಕಾಮನ್ಸ್‌ನಿಂದ ಪಡೆಯಲಾಗಿದೆ.',
};

const HI: LandingCopy = {
  skipToContent: 'मुख्य सामग्री पर जाएं',
  navModules: 'मॉड्यूल',
  navSimulator: 'सिम्युलेटर',
  navRoads: 'सड़कें',
  navRecords: 'रिकॉर्ड',
  navPrimaryCta: 'शहर सिम्युलेटर खोलें',
  navMenuGroupInfra: 'सड़क और परिवहन',
  navMenuGroupResponse: 'आपातकाल और स्वच्छता',
  navMenuRoadsTitle: 'सड़क इतिहास',
  navMenuRoadsSub: 'मरम्मत से पहले और बाद के साक्ष्य',
  navMenuContractsTitle: 'वारंटी रजिस्टर',
  navMenuContractsSub: 'सक्रिय DLP अनुबंध जांच',
  navMenuBusTitle: 'सिटी बस रूट',
  navMenuBusSub: '36 वार्ड, सटीक किराया और सड़क दृश्य',
  navMenuAmbTitle: '108 एम्बुलेंस',
  navMenuAmbSub: 'बिना टाइप 1-टैप चयन और वॉइस सुरक्षा',
  navMenuWasteTitle: 'सुबह का कचरा वाहन',
  navMenuWasteSub: 'घर का वार्ड समय और 300मी घंटी',
  navMenuCardTitle: 'लाइव 3D दावणगेरे दृश्य',
  navMenuCardSub: '3D शहर, 2D मैप और स्ट्रीट व्यू बदलें',

  heroNotice: '36 दावणगेरे वार्ड मैप किए गए · 14 बस रूट · 8 एम्बुलेंस',
  heroTitle: 'दावणगेरे नागरिक संचालन सॉफ्टवेयर',
  heroLead:
    'एक ही लाइव दावणगेरे मैप से सड़क मरम्मत इतिहास जांचें, सिटी बस देखें, बिना टाइप 108 क्रू से जुड़ें और सुबह के कचरा वाहन की घंटी सुनें।',
  heroPrimaryCta: 'शहर सिम्युलेटर खोलें',
  heroSecondaryCta: 'सड़क समस्या दर्ज करें',
  heroFact1Label: 'वार्ड कवरेज',
  heroFact1Value: '36',
  heroFact2Label: 'सिटी बस रूट',
  heroFact2Value: '14',
  heroFact3Label: 'प्रमुख सड़कें',
  heroFact3Value: '8',
  heroFloatStatus: 'लाइव मैप',
  heroFloatScope: '36 वार्ड',
  heroFloatTitle: 'सड़क, बस, 108 और सुबह का कचरा वाहन',

  simHeading: 'एक लाइव दावणगेरे मैप से काम करें',
  simLead:
    'इंटरैक्टिव 3D और 2D शहर दृश्य के साथ सड़क टिकाऊपन, सिटी बस, 108 मेडिकल ट्राइएज और सुबह के कचरा वाहनों के बीच तुरंत स्विच करें।',
  simExpandCta: 'पूर्ण 360 दृश्य खोलें',
  simExitFull: 'विभाजित दृश्य पर लौटें',
  simPauseMotion: '3D सिमुलेशन रोकें',
  simResumeMotion: '3D सिमुलेशन चलाएं',
  simWorkspaceHint: 'मैप पर सड़क, वाहन और अलर्ट देखने के लिए बाईं ओर एक नागरिक मॉड्यूल चुनें।',

  modHeadingMain: 'चार नागरिक मॉड्यूल।',
  modHeadingMuted: 'सड़क टिकाऊपन, बस रूट, 108 सेवा और कचरा संग्रहण एक ही स्थान पर।',
  mod1Title: 'सड़क मरम्मत इतिहास जांचें',
  mod1Body:
    'सड़क विश्वसनीयता स्कोर, IRC:82 गंभीरता श्रेणी, सक्रिय वारंटी अवधि और मरम्मत से पहले-बाद की तस्वीरें देखें।',
  mod2Title: 'हर सिटी बस यात्रा की योजना बनाएं',
  mod2Body:
    '36 दावणगेरे वार्डों से लाइव बस स्थान, सटीक साधारण व एसी किराया और उतरने के स्थान का स्ट्रीट व्यू देखें।',
  mod3Title: 'बिना टाइप किए 108 से जुड़ें',
  mod3Body:
    'छह मेडिकल कार्ड में से एक चुनें या चार-स्तरीय फर्जी-कॉल सुरक्षा के साथ बोलकर नजदीकी क्रू को सूचित करें।',
  mod4Title: 'सुबह का कचरा वाहन अलर्ट पाएं',
  mod4Body:
    'अपने घर का वार्ड एक बार सहेजें और सुबह 6:30 से 11:30 तक 300 मीटर की घंटी व स्वचालित GPS स्थिति पाएं।',

  accHeading: 'सार्वजनिक सड़क अनुबंध और वारंटी रिकॉर्ड',
  accLead:
    'सड़क स्थिति, मरम्मत टिकाऊपन, गुणवत्ता और निरीक्षण कवरेज के आधार पर पारदर्शी स्कोर बनाए जाते हैं। दावणगेरे स्मार्ट सिटी के सार्वजनिक कार्य वारंटी अवधि से जुड़े रहते हैं।',
  accRow1Name: 'UIPL स्मार्ट रोड पैकेज',
  accRow1Meta: 'DSCL ABD सड़क कार्य · सार्वजनिक टेंडर रिकॉर्ड',
  accRow1Val: '₹46.31 करोड़',
  accRow2Name: 'चौकीपेट सड़क सुधार',
  accRow2Meta: 'दावणगेरे स्मार्ट सिटी लिमिटेड · सार्वजनिक रिकॉर्ड',
  accRow2Val: '₹9.88 करोड़',
  accRow3Name: 'मंडीपेट कॉरिडोर कार्य',
  accRow3Meta: 'दावणगेरे स्मार्ट सिटी लिमिटेड · सार्वजनिक रिकॉर्ड',
  accRow3Val: '₹5.94 करोड़',
  accRow4Name: 'एमजी रोड उन्नयन',
  accRow4Meta: 'दावणगेरे स्मार्ट सिटी लिमिटेड · सार्वजनिक रिकॉर्ड',
  accRow4Val: '₹5.60 करोड़',
  accLink: 'ठेकेदार रजिस्टर खोलें',

  closeHeading: 'लाइव दावणगेरे मैप खोलें',
  closeLead: 'दावणगेरे के सभी 36 वार्डों में हिंदी, कन्नड़ और अंग्रेजी में उपलब्ध।',
  footerLede:
    'दावणगेरे सड़क टिकाऊपन, सिटी बस, 108 आपातकालीन सेवा और सुबह के कचरा संग्रहण के लिए नागरिक सॉफ्टवेयर।',
  footerCol1: 'मॉड्यूल',
  footerCol2: 'मैप दृश्य',
  footerCol3: 'रिकॉर्ड',
  footerCol4: 'भाषाएं',
  footerCopyright: '© 2026 URBANIX दावणगेरे',
  footerCreditsSummary: 'तस्वीरें: विकिमीडिया कॉमन्स के माध्यम से दावणगेरे और कर्नाटक की सड़कें',
  footerCreditsDetail:
    'दावणगेरे महानगर पालिका, सिटी बस, 108 एम्बुलेंस, कचरा टिपर और कर्नाटक की दिन की सड़क तस्वीरें CC BY-SA और CC0 लाइसेंस के तहत विकिमीडिया कॉमन्स से ली गई हैं।',
};

export function getLandingCopy(locale: Locale): LandingCopy {
  if (locale === 'kn') return KN;
  if (locale === 'hi') return HI;
  return EN;
}
