import type { Metadata } from 'next';
import './globals.css';
import Navbar from '@/components/Navbar';
import Footer from '@/components/Footer';
import CookieNoticeBanner from '@/components/CookieNoticeBanner';
import QueryProvider from '@/providers/QueryProvider';
import FontPreloader from '@/components/FontPreloader';

export const metadata: Metadata = {
  title: 'TVET-Connect DavSur | Independent Davao del Sur TVET Directory',
  description:
    'Independent, unofficial public directory of TESDA-accredited assessment centers, training centers, and certified assessors across Digos City and all 9 municipalities of Davao del Sur.',
  icons: {
    icon: [
      { url: '/favicon.ico', sizes: 'any' },
      { url: '/icon.png', type: 'image/png' },
    ],
    shortcut: '/favicon.ico',
    apple: '/apple-icon.png',
  },
  keywords: [
    'TVET-Connect DavSur',
    'Davao del Sur',
    'TVET Directory',
    'Digos City',
    'Assessment Centers',
    'Training Centers',
    'Competency Assessors',
    'TVET Trainers',
    'TESDA Accredited Qualifications',
  ],
  authors: [{ name: 'Arvin Joy M. Pangalo' }],
  creator: 'Arvin Joy M. Pangalo',
  publisher: 'Arvin Joy M. Pangalo',
  openGraph: {
    title: 'TVET-Connect DavSur | Independent Davao del Sur TVET Directory',
    description:
      'Public directory of TESDA-accredited assessment centers, training centers, and certified assessors across Digos City and Davao del Sur.',
    type: 'website',
    locale: 'en_PH',
    siteName: 'TVET-Connect DavSur',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'TVET-Connect DavSur | Davao del Sur TVET Directory',
    description:
      'Public directory of TESDA-accredited assessment centers, courses, and certified assessors in Davao del Sur.',
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="h-full">
      <head>
        <link rel="icon" href="/favicon.ico" sizes="any" />
        <link rel="icon" href="/icon.png" type="image/png" />
        <link rel="apple-touch-icon" href="/apple-icon.png" />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
      </head>
      <body className="flex flex-col min-h-screen bg-[#E9EEF5] font-sans antialiased text-[#0F172A] selection:bg-blue-100 selection:text-[#1D4ED8]">
        <FontPreloader />
        <QueryProvider>
          <Navbar />
          <main className="flex-1 w-full">{children}</main>
          <Footer />
          <CookieNoticeBanner />
        </QueryProvider>
      </body>
    </html>
  );
}
