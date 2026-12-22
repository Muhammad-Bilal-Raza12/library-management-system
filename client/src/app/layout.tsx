import type { Metadata, Viewport } from 'next';
import '@fontsource/bricolage-grotesque/500.css';
import '@fontsource/bricolage-grotesque/600.css';
import '@fontsource/bricolage-grotesque/700.css';
import '@fontsource/source-sans-3/400.css';
import '@fontsource/source-sans-3/500.css';
import '@fontsource/source-sans-3/600.css';
import '@fontsource/source-sans-3/700.css';
import { Providers } from '@/components/providers';
import { SiteHeader } from '@/components/layout/SiteHeader';
import { SiteFooter } from '@/components/layout/SiteFooter';
import './globals.css';

export const viewport: Viewport = {
  themeColor: '#101826',
  colorScheme: 'dark',
};

export const metadata: Metadata = {
  title: 'Alder & Oak Municipal Library',
  description:
    'Browse the catalog, check live shelf availability, and manage library loans and holds in our reading room online.',
  openGraph: {
    title: 'Alder & Oak Municipal Library',
    description:
      'Browse the catalog, check live shelf availability, and manage library loans and holds in our reading room online.',
    type: 'website',
  },
  twitter: {
    card: 'summary',
    title: 'Alder & Oak Municipal Library',
    description:
      'Browse the catalog, check live shelf availability, and manage library loans and holds in our reading room online.',
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="bg-bg text-ink">
      <body className="flex min-h-screen flex-col bg-bg text-ink">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[60] focus:rounded-md focus:bg-primary focus:px-4 focus:py-3 focus:text-sm focus:font-semibold focus:text-primary-ink"
        >
          Skip to main content
        </a>
        <Providers>
          <SiteHeader />
          <main id="main-content" className="flex-1">
            {children}
          </main>
          <SiteFooter />
        </Providers>
      </body>
    </html>
  );
}
