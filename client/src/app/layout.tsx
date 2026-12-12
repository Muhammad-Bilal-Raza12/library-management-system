import type { Metadata } from 'next';
import '@fontsource/newsreader/500.css';
import '@fontsource/newsreader/600.css';
import '@fontsource/newsreader/700.css';
import '@fontsource/ibm-plex-sans/400.css';
import '@fontsource/ibm-plex-sans/500.css';
import '@fontsource/ibm-plex-sans/600.css';
import '@fontsource/jetbrains-mono/400.css';
import '@fontsource/jetbrains-mono/500.css';
import { Providers } from '@/components/providers';
import { SiteHeader } from '@/components/layout/SiteHeader';
import './globals.css';

export const metadata: Metadata = {
  title: 'Alder & Oak Municipal Library — Catalog & Circulation',
  description:
    'Search holdings, check shelf availability, manage loans and holds, and run circulation desk operations.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="flex min-h-screen flex-col bg-bg-canvas text-ink-primary">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-brand-primary focus:px-4 focus:py-2 focus:text-sm focus:text-ink-inverse"
        >
          Skip to main content
        </a>
        <Providers>
          <SiteHeader />
          <main id="main-content" className="flex-1">
            {children}
          </main>
          <footer className="mt-16 border-t border-border-subtle bg-bg-surface">
            <div className="mx-auto flex max-w-[1440px] flex-col gap-2 px-4 py-6 text-sm text-ink-secondary sm:flex-row sm:items-center sm:justify-between md:px-8">
              <p>Alder &amp; Oak Municipal Library · Main Branch Reading Room &amp; Stacks</p>
              <p className="font-mono text-xs text-ink-muted">
                Mon–Sat 08:30–20:00 · Standard Loan 14 Days
              </p>
            </div>
          </footer>
        </Providers>
      </body>
    </html>
  );
}
