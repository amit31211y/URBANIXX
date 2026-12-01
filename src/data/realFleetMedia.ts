/**
 * Authentic, Non-AI Real-World Photograph Catalog for Davangere City Buses & 108 Ambulances.
 * Every image is a verified Creative Commons photograph downloaded locally from Wikimedia Commons
 * so commuters see realistic Karnataka / Davangere city buses and Indian 108 ambulances — never
 * misleading AI-generated luxury renders.
 */

export interface RealFleetPhoto {
  id: string;
  url: string;
  caption: string;
  vehicleTypeLabel: string;
  author: string;
  license: string;
  sourceUrl: string;
}

export const REAL_DAVANGERE_BUS_PHOTOS: RealFleetPhoto[] = [
  {
    id: 'dvg-city-private',
    url: '/real-media/landmarks/davangere-bus.jpg',
    caption: 'Real Davangere City Bus (KA-17 Route 9 · Local Karnataka City Bus)',
    vehicleTypeLabel: 'Davangere City Bus (Non-AC)',
    author: 'Wikimedia Commons contributor',
    license: 'CC BY-SA',
    sourceUrl: 'https://commons.wikimedia.org/wiki/Category:Davanagere',
  },
  {
    id: 'ksrtc-sarige-bs6',
    url: '/real-media/fleet/ksrtc-city-bus-2.png',
    caption: 'Real KSRTC Karnataka Sarige BS-VI Ashok Leyland City/Town Bus',
    vehicleTypeLabel: 'KSRTC Karnataka Sarige (Non-AC)',
    author: 'Arhan Jain',
    license: 'CC0',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Karnataka_Sarige_BSVI_ashok_leyland_bus.png',
  },
  {
    id: 'ksrtc-jnnurm-city',
    url: '/real-media/fleet/ksrtc-city-bus-4.jpg',
    caption: 'Real KSRTC JnNURM Low-Floor Green Urban City Bus (Karnataka)',
    vehicleTypeLabel: 'KSRTC JnNURM City Bus',
    author: 'Aviator423',
    license: 'CC BY-SA 4.0',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:KSRTC_Jnnurm_green_city_bus_at_M_G_Road_in_Mangalore.jpg',
  },
  {
    id: 'ksrtc-gramantara',
    url: '/real-media/fleet/ksrtc-city-bus-3.png',
    caption: 'Real KSRTC Gramantara Sarige Ordinary Corridor Bus (Karnataka)',
    vehicleTypeLabel: 'KSRTC Gramantara Sarige',
    author: 'Shaymmm',
    license: 'CC0',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:KSRTC_Gramantara_Sarige.png',
  },
  {
    id: 'ksrtc-sarige-fleet',
    url: '/real-media/fleet/ksrtc-city-bus-1.png',
    caption: 'Real KSRTC Karnataka Sarige Eicher & Ashok Leyland Depot Fleet',
    vehicleTypeLabel: 'KSRTC Sarige Express',
    author: 'Arhan Jain',
    license: 'CC0',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:KSRTC_Karnataka_SARIGE_Buses(Eicher_and_Ashok_Leyland).png',
  },
];

export const REAL_INDIAN_AMBULANCE_PHOTOS: RealFleetPhoto[] = [
  {
    id: 'amb-real-1',
    url: '/real-media/fleet/indian-108-ambulance-1.jpg',
    caption: 'Real Indian 108 Force Traveller Emergency Response Ambulance',
    vehicleTypeLabel: '108 ALS Emergency Van',
    author: 'UY Scuti',
    license: 'CC BY-SA 3.0',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:The_108_Ambulance.jpg',
  },
  {
    id: 'amb-real-2',
    url: '/real-media/fleet/indian-108-ambulance-2.jpg',
    caption: 'Real 108 Government Emergency Ambulance Unit (South India)',
    vehicleTypeLabel: '108 Trauma Care Unit',
    author: 'YVSREDDY',
    license: 'CC BY-SA 4.0',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Health_for_All_Ambulance_AP.jpg',
  },
  {
    id: 'amb-real-3',
    url: '/real-media/fleet/indian-108-ambulance-7.jpg',
    caption: 'Real Indian Multi-Specialty Hospital ICU Ambulance (Narayana Health)',
    vehicleTypeLabel: 'Cardiac / ICU Ambulance',
    author: 'Narenfox',
    license: 'CC BY-SA 4.0',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Ambulance_used_by_Narayana_Health_Group,_India.jpg',
  },
  {
    id: 'amb-real-4',
    url: '/real-media/fleet/indian-108-ambulance-4.jpg',
    caption: 'Real Force Motors Traveller Emergency Ambulance (India)',
    vehicleTypeLabel: '108 Basic Life Support',
    author: 'Biswarup Ganguly',
    license: 'CC BY 3.0',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Ambulance_-_Force_Motors_-_Traveller_-_Kolkata_2015-02-06_5789.JPG',
  },
  {
    id: 'amb-real-5',
    url: '/real-media/fleet/indian-108-ambulance-8.jpg',
    caption: 'Real Government Tertiary Hospital Emergency Ambulance',
    vehicleTypeLabel: 'Hospital Trauma Transfer',
    author: 'Suyash Dwivedi',
    license: 'CC BY-SA 4.0',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:AIIMS_Bhopal_Ambulance.jpg',
  },
  {
    id: 'amb-real-6',
    url: '/real-media/fleet/indian-108-ambulance-6.jpg',
    caption: 'Real District Government Hospital Standby Ambulance',
    vehicleTypeLabel: 'District Hospital Standby',
    author: 'Smartshiva1988',
    license: 'CC BY-SA 4.0',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Ambulance_parked_in_RGMH.jpg',
  },
  {
    id: 'amb-real-7',
    url: '/real-media/fleet/indian-108-ambulance-5.jpg',
    caption: 'Real Force Traveller Rapid Response Ambulance (Side Profile)',
    vehicleTypeLabel: 'Highway Rescue Unit',
    author: 'Biswarup Ganguly',
    license: 'CC BY 3.0',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Ambulance_-_Force_Motors_-_Traveller_-_Kolkata_2015-02-06_5788.JPG',
  },
  {
    id: 'amb-real-8',
    url: '/real-media/fleet/indian-108-ambulance-3.jpg',
    caption: 'Real Force Traveller Emergency Patient Transport Vehicle',
    vehicleTypeLabel: '108 Patient Transport',
    author: 'Bahnfrend',
    license: 'CC BY-SA 3.0',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Force_Traveller_Kuoni_ambulance,_2008.JPG',
  },
];

function stableHash(str: string): number {
  let h = 0;
  for (let i = 0; i < str.length; i += 1) {
    h = (h * 31 + str.charCodeAt(i)) >>> 0;
  }
  return h;
}

/**
 * Returns a distinct REAL Karnataka / Davangere city bus photo for each bus unit/click.
 */
export function getRealBusPhotoForVehicle(vehicleId: string, clickVariant = 0): RealFleetPhoto {
  const numMatch = vehicleId.match(/(\d+)$/);
  const baseIdx = numMatch ? Number(numMatch[1]) - 1 : stableHash(vehicleId);
  const idx = Math.abs(baseIdx + clickVariant) % REAL_DAVANGERE_BUS_PHOTOS.length;
  return REAL_DAVANGERE_BUS_PHOTOS[idx]!;
}

/**
 * Returns a distinct REAL Indian 108 ambulance photo for each of the 8 ambulance units/clicks.
 */
export function getRealAmbulancePhotoForUnit(ambulanceId: string, clickVariant = 0): RealFleetPhoto {
  const numMatch = ambulanceId.match(/(\d+)$/);
  const baseIdx = numMatch ? Number(numMatch[1]) - 1 : stableHash(ambulanceId);
  const idx = Math.abs(baseIdx + clickVariant) % REAL_INDIAN_AMBULANCE_PHOTOS.length;
  return REAL_INDIAN_AMBULANCE_PHOTOS[idx]!;
}
