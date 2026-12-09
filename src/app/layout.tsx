import type { Metadata, Viewport } from 'next';
import { LocaleProvider } from '@/i18n/LocaleContext';
import { ThemeProvider } from '@/i18n/ThemeContext';
import './globals.css';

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
  title: 'URBANIX — Davangere CityPulse Road Reporting & Civic Prototype',
  description:
    'CityPulse road defect reporting, post-repair verification, citizen confirmation & auto-reopen for Davangere, plus clearly badged transit, 108, and waste demo modules.',
  manifest: '/manifest.json',
  appleWebApp: {
    capable: true,
    title: 'URBANIX',
    statusBarStyle: 'black-translucent',
  },
  openGraph: {
    type: 'website',
    title: 'URBANIX — Davangere CityPulse Road Reporting & Civic Prototype',
    description:
      'CityPulse road reporting, post-repair verification, citizen confirmation & auto-reopen across Davangere.',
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
    <html lang="en" data-theme="light" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://server.arcgisonline.com" crossOrigin="anonymous" />
        <link rel="dns-prefetch" href="https://server.arcgisonline.com" />
      </head>
      <body className="min-h-screen w-full overflow-x-hidden antialiased selection:bg-[#0d7480]/20">
        <ThemeProvider>
          <LocaleProvider>{children}</LocaleProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
