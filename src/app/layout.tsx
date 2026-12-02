import type { Metadata, Viewport } from 'next';
import {
  Geist,
  Geist_Mono,
  Noto_Sans_Devanagari,
  Noto_Sans_Kannada,
} from 'next/font/google';
import { LocaleProvider } from '@/i18n/LocaleContext';
import { ThemeProvider } from '@/i18n/ThemeContext';
import './globals.css';

const geist = Geist({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  display: 'swap',
  variable: '--font-geist',
});

const geistMono = Geist_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  display: 'swap',
  variable: '--font-geist-mono',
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

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
  viewportFit: 'cover',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#f4f7f8' },
    { media: '(prefers-color-scheme: dark)', color: '#0b1116' },
  ],
};

const siteOrigin = process.env.VERCEL_PROJECT_PRODUCTION_URL
  ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
  : process.env.VERCEL_URL
  ? `https://${process.env.VERCEL_URL}`
  : 'http://localhost:3000';

export const metadata: Metadata = {
  metadataBase: new URL(siteOrigin),
  title: 'URBANIX — Davangere Civic Operations & Geospatial Platform',
  description:
    'Live 3D/2D geospatial command centre & Android/iOS citizen app for Davangere: road repair memory, authentic KPPP contractor accountability, 36-ward city bus tracker, zero-typing 108 emergency triage, and morning waste tipper radar.',
  manifest: '/manifest.json',
  appleWebApp: {
    capable: true,
    title: 'URBANIX',
    statusBarStyle: 'black-translucent',
  },
  openGraph: {
    type: 'website',
    title: 'URBANIX — Davangere Civic Operations & Geospatial Platform',
    description:
      'Road repair memory, authentic contractor leaderboard, city bus tracking, zero-typing 108 triage, and morning waste collection alerts across 36 Davangere wards.',
    images: ['/real-media/roadtrace/pb-road-after.jpg'],
  },
  icons: {
    icon: '/favicon.png',
    shortcut: '/favicon.png',
    apple: '/urbanix-monogram-dark.png',
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      data-theme="light"
      className={`${geist.variable} ${geistMono.variable} ${notoKannada.variable} ${notoDevanagari.variable}`}
      suppressHydrationWarning
    >
      <body className="min-h-screen w-full overflow-x-hidden antialiased selection:bg-[#0d7480]/20">
        <ThemeProvider>
          <LocaleProvider>{children}</LocaleProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
