import { DAVANGERE_LANDMARKS, type LandmarkFlyTo } from '@/data/davangereGeo';

export type SwaramCommandIntent =
  | { type: 'inspect_landmark'; landmark: LandmarkFlyTo; openStreetView?: boolean; openSatellite?: boolean }
  | { type: 'open_street_view_current' }
  | { type: 'top_down_view' }
  | { type: 'toggle_gis_audit'; value?: boolean }
  | { type: 'set_visual_mode'; mode: 'game3d' | 'satellite' | 'night3d' }
  | { type: 'set_ai_mode'; mode: 'normal' | 'smart_ai' }
  | { type: 'set_sky_mood'; mood: 'day' | 'golden' | 'night' }
  | { type: 'reset_north' }
  | { type: 'clear_selection' }
  | { type: 'unrecognized'; rawText: string };

const LANDMARK_ALIASES: Array<{ id: string; terms: string[] }> = [
  { id: 'fly-stadium', terms: ['district stadium', 'stadium', 'cricket ground', 'sports ground', 'ground'] },
  { id: 'fly-hospitals', terms: ['cg hospital', 'chigateri', 'district hospital', 'civil hospital', 'govt hospital'] },
  { id: 'fly-bapujihospital', terms: ['bapuji hospital', 'bapuji teaching hospital', 'bapuji medical'] },
  { id: 'fly-ssims', terms: ['ssims', 'ss hospital', 'hi tech hospital', 'hitech hospital', 'ss institute'] },
  { id: 'fly-railway', terms: ['railway station', 'train station', 'dvg station', 'railway', 'rail'] },
  { id: 'fly-clocktower', terms: ['clock tower', 'gante kamba', 'gandhi circle'] },
  { id: 'fly-glasshouse', terms: ['glass house', 'glasshouse', 'botanical', 'lalbagh', 'kundavada', 'kunduvada', 'kundavada lake', 'kundavada kere'] },
  { id: 'fly-tvstation', terms: ['tv station', 'tv station lake', 'tv station kere', 'doordarshan'] },
  { id: 'fly-biet', terms: ['biet', 'bapuji institute', 'bapuji engineering'] },
  { id: 'fly-ubdt', terms: ['ubdt', 'bdt', 'ubdt college', 'vidyanagara engineering'] },
  { id: 'fly-gmit', terms: ['gmit', 'gm university', 'gmu', 'gm institute'] },
  { id: 'fly-jit', terms: ['jit', 'jain institute', 'jain college'] },
  { id: 'fly-avk', terms: ['avk', 'avk college', 'av kamalamma', 'women college'] },
  { id: 'fly-jjmmc', terms: ['jjmmc', 'jjm medical', 'jjm dental', 'jjm college', 'medical college'] },
  { id: 'fly-palike', terms: ['palike', 'mahanagara palike', 'mcc', 'city corporation', 'municipal'] },
  { id: 'fly-dcoffice', terms: ['dc office', 'zilladalitha', 'deputy commissioner', 'karur dc'] },
  { id: 'fly-zpoffice', terms: ['zp office', 'zilla panchayat', 'zilla panchayath', 'panchayat'] },
  { id: 'fly-ksrtc', terms: ['ksrtc', 'bus stand', 'central bus', 'bus station'] },
  { id: 'fly-temple', terms: ['durgambika', 'durgambika temple', 'devi temple'] },
  { id: 'fly-bennedosa', terms: ['benne dosa', 'kottureshwara', 'dosa', 'butter dosa'] },
  { id: 'fly-jayadeva', terms: ['jayadeva', 'jayadeva circle'] },
  { id: 'fly-bsc', terms: ['bs channabasappa', 'channabasappa', 'bsc', 'textile'] },
  { id: 'fly-ssmall', terms: ['ss mall', 'mall', 'cinema'] },
  { id: 'fly-bapujiauditorium', terms: ['bapuji auditorium', 'auditorium', 'samudaya bhavan'] },
  { id: 'fly-saibaba', terms: ['sai baba', 'shirdi sai', 'saibaba'] },
  { id: 'fly-eshwar', terms: ['eshwar linga', 'ishwara', 'shiva temple'] },
  { id: 'fly-anjaneyatemple', terms: ['anjaneya', 'hanuman', 'shamanur anjaneya'] },
  { id: 'fly-jaintemple', terms: ['jain temple', 'parswanath', 'basadi'] },
  { id: 'fly-shantisagar', terms: ['shanti sagar', 'sulekere', 'channagiri lake'] },
  { id: 'fly-university', terms: ['davangere university', 'shivagangotri', 'university'] },
  { id: 'fly-bathi', terms: ['bathi gudda', 'bathi', 'hillock'] },
  { id: 'fly-kondajji', terms: ['kondajji', 'kondajji lake', 'scout'] },
];

function normalizeQuery(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function containsWholePhrase(haystack: string, phrase: string): boolean {
  return ` ${haystack} `.includes(` ${phrase} `);
}

export function findVerifiedLandmarkByText(rawText: string): LandmarkFlyTo | null {
  const norm = normalizeQuery(rawText);
  if (!norm) return null;

  // 1. Whole-word / whole-phrase alias match (longest alias wins so "bapuji hospital" beats "hospital")
  let bestAliasMatch: { id: string; len: number } | null = null;
  for (const entry of LANDMARK_ALIASES) {
    for (const term of entry.terms) {
      if (
        containsWholePhrase(norm, term) &&
        (!bestAliasMatch || term.length > bestAliasMatch.len)
      ) {
        bestAliasMatch = { id: entry.id, len: term.length };
      }
    }
  }
  if (bestAliasMatch) {
    const found = DAVANGERE_LANDMARKS.find((l) => l.id === bestAliasMatch!.id);
    if (found) return found;
  }

  // 2. Direct whole-word/name match on verified landmark names / Kannada / Hindi names
  for (const lm of DAVANGERE_LANDMARKS) {
    const nameNorm = normalizeQuery(lm.name);
    if (
      (norm.length >= 4 && (containsWholePhrase(norm, nameNorm) || containsWholePhrase(nameNorm, norm))) ||
      (rawText.trim().length >= 3 && (lm.knName.includes(rawText.trim()) || lm.hiName.includes(rawText.trim())))
    ) {
      return lm;
    }
  }

  // 3. Whole-word / prefix token overlap scoring across verified landmark names & addresses
  const stopWords = new Set([
    'show', 'open', 'fly', 'find', 'locate', 'street', 'view', 'satellite', 'map',
    'davangere', 'davanagere', 'goto', 'take', 'gis', 'audit', 'overlay', 'enable',
    'disable', 'hide', 'mode', 'north', 'reset', 'top', 'down', 'clear', 'close',
    'day', 'night', 'golden', 'sunset', 'smart', 'normal', 'city',
  ]);
  const tokens = norm.split(' ').filter((t) => t.length >= 3 && !stopWords.has(t));
  if (tokens.length === 0) return null;

  let bestLm: LandmarkFlyTo | null = null;
  let bestScore = 0;
  for (const lm of DAVANGERE_LANDMARKS) {
    const words = normalizeQuery(`${lm.name} ${lm.subtitle} ${lm.address}`).split(' ');
    let score = 0;
    for (const tok of tokens) {
      if (words.some((w) => w === tok || (tok.length >= 4 && w.startsWith(tok)))) {
        score += tok.length;
      }
    }
    if (score > bestScore) {
      bestScore = score;
      bestLm = lm;
    }
  }
  return bestScore >= 4 ? bestLm : null;
}

/**
 * Deterministic SWARAM natural-language & voice command parser.
 * Every spatial command resolves strictly to verified DAVANGERE_LANDMARKS or explicit UI actions —
 * NEVER returns arbitrary or unverified coordinates.
 */
export function parseSwaramCommand(rawText: string): SwaramCommandIntent {
  const norm = normalizeQuery(rawText);
  if (!norm) return { type: 'unrecognized', rawText };

  // Check explicit UI / GIS / camera / lighting / mode control commands first so they are never hijacked
  if (
    norm.includes('top down') ||
    norm.includes('topdown') ||
    norm.includes('nadir') ||
    norm.includes('90 degree') ||
    norm.includes('bird eye') ||
    norm.includes('birds eye') ||
    norm.includes('overhead')
  ) {
    return { type: 'top_down_view' };
  }

  if (
    containsWholePhrase(norm, 'gis') ||
    norm.includes('audit overlay') ||
    norm.includes('footprint') ||
    norm.includes('alignment overlay')
  ) {
    if (norm.includes('hide') || norm.includes('off') || norm.includes('disable')) {
      return { type: 'toggle_gis_audit', value: false };
    }
    if (norm.includes('show') || norm.includes('on') || norm.includes('enable')) {
      return { type: 'toggle_gis_audit', value: true };
    }
    return { type: 'toggle_gis_audit' };
  }

  if (norm.includes('smart ai') || norm.includes('green wave') || norm.includes('ai mode')) {
    return { type: 'set_ai_mode', mode: 'smart_ai' };
  }
  if (norm.includes('normal city') || norm.includes('normal mode')) {
    return { type: 'set_ai_mode', mode: 'normal' };
  }

  if (norm.includes('night mode') || norm === 'night') {
    return { type: 'set_sky_mood', mood: 'night' };
  }
  if (norm.includes('sunset') || norm.includes('golden hour') || norm === 'golden') {
    return { type: 'set_sky_mood', mood: 'golden' };
  }
  if (norm.includes('day mode') || norm.includes('daylight') || norm === 'day') {
    return { type: 'set_sky_mood', mood: 'day' };
  }

  if (norm.includes('reset north') || norm.includes('face north')) {
    return { type: 'reset_north' };
  }
  if (norm === 'clear' || norm === 'close' || norm.includes('clear selection')) {
    return { type: 'clear_selection' };
  }

  const wantsStreetView =
    norm.includes('street view') ||
    norm.includes('streetview') ||
    norm.includes('360') ||
    norm.includes('panorama');
  const wantsSatellite =
    norm.includes('satellite') || norm.includes('aerial photo') || norm.includes('real map');

  // Check for landmark match so "street view railway station" resolves directly to Railway Station!
  const matchedLandmark = findVerifiedLandmarkByText(rawText);
  if (matchedLandmark) {
    return {
      type: 'inspect_landmark',
      landmark: matchedLandmark,
      openStreetView: wantsStreetView,
      openSatellite: wantsSatellite && !wantsStreetView,
    };
  }

  if (wantsStreetView) {
    return { type: 'open_street_view_current' };
  }

  if (wantsSatellite) {
    return { type: 'set_visual_mode', mode: 'satellite' };
  }
  if (norm.includes('3d city') || norm.includes('3d view') || norm.includes('simulator')) {
    return { type: 'set_visual_mode', mode: 'game3d' };
  }
  if (norm.includes('vector map') || norm.includes('road map')) {
    return { type: 'set_visual_mode', mode: 'night3d' };
  }

  return { type: 'unrecognized', rawText };
}
