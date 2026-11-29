/**
 * Davangere Eco-Pulse & Smart City Public Amenities Dataset.
 *
 * Inspired by World Smart City Awards winners (Shenzhen Flood Digital Twin,
 * Dublin Active Travel) & Smart India Hackathon (MoHUA) + real Davangere
 * Smart City Limited (DSCL) core challenges:
 * 1. Lake rejuvenation & stormwater drainage flood sentinel
 * 2. Bin-less Solid Waste (Avaragolla SWM + DWCC Material Recovery Centres)
 * 3. DSCL Smart e-Toilets & Emergency Panic Call Boxes
 */

import type { LngLat } from '@/domain/types';

export interface LakeDrainSentinel {
  id: string;
  name: string;
  area: string;
  kind: 'lake' | 'storm_drain';
  normalLevelPct: number;
  monsoonLevelPct: number;
  drainStatusNormal: string;
  drainStatusMonsoon: string;
  coordinate: LngLat;
  dsclNote: string;
}

export interface SmartCivicAmenity {
  id: string;
  name: string;
  category: 'dwcc_waste' | 'e_toilet' | 'panic_box';
  categoryLabel: string;
  area: string;
  hours: string;
  coordinate: LngLat;
  note: string;
}

export const DAVANGERE_LAKE_DRAIN_SENTINELS: LakeDrainSentinel[] = [
  {
    id: 'eco-kundavada',
    name: 'Kundavada Kere Reservoir',
    area: 'PB Road West · Glass House',
    kind: 'lake',
    normalLevelPct: 68,
    monsoonLevelPct: 91,
    drainStatusNormal: 'Healthy Storage · UGD Intercept Active',
    drainStatusMonsoon: 'High Runoff Alert · Weir Gate Watch',
    coordinate: [75.8895, 14.4552],
    dsclNote: 'Primary drinking water & promenade lake protected by DSCL perimeter intercept.',
  },
  {
    id: 'eco-tvstation',
    name: 'TV Station Kere Basin',
    area: 'South-East Davangere',
    kind: 'lake',
    normalLevelPct: 61,
    monsoonLevelPct: 86,
    drainStatusNormal: 'Normal Basin Capacity',
    drainStatusMonsoon: 'Elevated Inflow · Desilting Recommended',
    coordinate: [75.9263, 14.4312],
    dsclNote: 'Key south-east flood buffer reservoir beside Doordarshan tower.',
  },
  {
    id: 'eco-kondajji-drain',
    name: 'Kondajji Road Stormwater Trunk Drain',
    area: 'Old Town – PB Road North',
    kind: 'storm_drain',
    normalLevelPct: 34,
    monsoonLevelPct: 88,
    drainStatusNormal: 'Clear Concrete Channel Flow',
    drainStatusMonsoon: 'Waterlogging Risk · Deploy Desilting Crew',
    coordinate: [75.9188, 14.4718],
    dsclNote: 'Remodeled DSCL major concrete stormwater drain preventing Old Town flash floods.',
  },
  {
    id: 'eco-durgambika-drain',
    name: 'Durgambika – Maganahalli Valley Drain',
    area: 'Old Town Core · Mandipet Edge',
    kind: 'storm_drain',
    normalLevelPct: 38,
    monsoonLevelPct: 93,
    drainStatusNormal: 'Normal Flow · Grates Clear',
    drainStatusMonsoon: 'CRITICAL Surge · Route Buses via Bypass',
    coordinate: [75.9171, 14.4751],
    dsclNote: 'Low-lying historic valley drain prone to silt bottlenecks during peak rains.',
  },
];

export const DAVANGERE_SMART_AMENITIES: SmartCivicAmenity[] = [
  {
    id: 'am-dwcc-vidya',
    name: 'Vidyanagara Dry Waste Centre (DWCC)',
    category: 'dwcc_waste',
    categoryLabel: 'Recycling / SWM',
    area: 'Vidyanagara – BIET Link',
    hours: '07:00 AM – 06:00 PM',
    coordinate: [75.9135, 14.4388],
    note: 'Bin-less city Dry Waste Collection & Material Recovery Facility (plastics, paper, e-waste).',
  },
  {
    id: 'am-dwcc-pj',
    name: 'PJ Extension / MCC DWCC & Compost Hub',
    category: 'dwcc_waste',
    categoryLabel: 'Recycling / SWM',
    area: 'PJ Extension · Near AVK Road',
    hours: '07:00 AM – 06:00 PM',
    coordinate: [75.9165, 14.4622],
    note: 'Segregated dry-waste drop-off supporting Davangere Avaragolla SWM processing chain.',
  },
  {
    id: 'am-etoilet-jayadeva',
    name: 'Jayadeva Circle Smart e-Toilet & Panic Box',
    category: 'panic_box',
    categoryLabel: 'e-Toilet + SOS',
    area: 'Jayadeva Circle Smart Shelter',
    hours: '24×7 Automated + CCC Linked',
    coordinate: [75.9212, 14.4633],
    note: 'Automated DSCL e-Toilet & Integrated Command Centre (CCC) Emergency Call Box.',
  },
  {
    id: 'am-etoilet-kundavada',
    name: 'Kundavada Glass House Smart e-Toilet',
    category: 'e_toilet',
    categoryLabel: 'Smart e-Toilet',
    area: 'Glass House Lakefront',
    hours: '05:30 AM – 09:30 PM',
    coordinate: [75.8940, 14.4495],
    note: 'Self-cleaning automated public convenience serving morning walkers & families.',
  },
];
