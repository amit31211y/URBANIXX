import type { Metadata } from 'next';
import {
  IBM_Plex_Mono,
  Instrument_Serif,
  Noto_Sans_Devanagari,
  Noto_Sans_Kannada,
  Plus_Jakarta_Sans,
} from 'next/font/google';
import { LocaleProvider } from '@/i18n/LocaleContext';
import './globals.css';

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700', '800'],
  display: 'swap',
  variable: '--font-sans-ui',
});

const instrumentSerif = Instrument_Serif({
  subsets: ['latin'],
  weight: ['400'],
  style: ['normal', 'italic'],
  display: 'swap',
  variable: '--font-editorial',
});

const ibmPlexMono = IBM_Plex_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  display: 'swap',
  variable: '--font-mono-ui',
});

const notoKannada = Noto_Sans_Kannada({
  subsets: ['kannada', 'latin'],
  weight: ['400', '500', '600', '700'],
  display: 'swap',
  variable: '--font-kannada',
});

const notoDevanagari = Noto_Sans_Devanagari({
  subsets: ['devanagari', 'latin'],
  weight: ['400', '500', '600', '700'],
  display: 'swap',
  variable: '--font-devanagari',
});

export const metadata: Metadata = {
  title: 'DAVANGERE ONE — Geospatial Civic Intelligence & 3D City Operations',
  description:
    'Know Davangere. Fix what breaks. Prove the impact. CAG-backed 3D digital twin, Indian Road AI, CityPulse open-data outcomes, Waste Radar, Bus Radar, 108 Ambulance & BESCOM Outage Hub.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${plusJakarta.variable} ${instrumentSerif.variable} ${ibmPlexMono.variable} ${notoKannada.variable} ${notoDevanagari.variable}`}
    >
      <body className="min-h-screen w-full overflow-x-hidden bg-[#090A0B] text-[#F2F4F6] antialiased selection:bg-[#22C58B]/25 selection:text-white">
        <LocaleProvider>{children}</LocaleProvider>
      </body>
    </html>
  );
}
