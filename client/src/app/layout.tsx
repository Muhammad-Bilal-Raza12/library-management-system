import type { Metadata } from 'next';
import Link from 'next/link';
import '@fontsource/manrope/400.css';
import '@fontsource/manrope/500.css';
import '@fontsource/manrope/600.css';
import '@fontsource/manrope/700.css';
import '@fontsource/geist-mono/400.css';
import '@fontsource/geist-mono/500.css';
import '@fontsource/geist-mono/600.css';
import { Providers } from '@/components/providers';
import { SiteHeader } from '@/components/layout/SiteHeader';
import './globals.css';

export const metadata: Metadata = {
  title: 'Alder & Oak Municipal Library — Catalog & Circulation',
  description:
    'Search holdings, check shelf availability, manage loans and holds, and run circulation desk operations.',
  openGraph: {
    title: 'Alder & Oak Municipal Library',
    description:
      'Search holdings, check shelf availability, manage loans and holds, and run circulation desk operations.',
    type: 'website',
  },
  twitter: {
    card: 'summary',
    title: 'Alder & Oak Municipal Library',
    description:
      'Search holdings, check shelf availability, manage loans and holds, and run circulation desk operations.',
  },
};

const themeInitScript = `
(function(){
  try {
    var saved = window.localStorage.getItem('lms-theme');
    if (saved === 'dark') document.documentElement.classList.add('dark');
  } catch (e) {}
})();
`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="flex min-h-screen flex-col bg-surface-canvas text-txt-primary">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-action-primary focus:px-4 focus:py-2 focus:button-sm focus:text-txt-on-primary focus:outline-2 focus:outline-offset-2 focus:outline-line-focus"
        >
          Skip to main content
        </a>
        <Providers>
          <SiteHeader />
          <main id="main-content" className="flex-1 pt-4">
            {children}
          </main>
          <footer className="mt-16 bg-surface-primary">
            <div className="divider-h" />
            <div className="mx-auto flex max-w-page flex-col gap-4 px-4 py-8 md:px-8 lg:flex-row lg:items-center lg:justify-between">
              <div className="space-y-1">
                <p className="title-4 text-txt-primary">
                  Alder &amp; Oak Municipal Library
                </p>
                <p className="caption-2 text-txt-secondary">
                  Main Branch Reading Room and Stacks
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-4">
                <nav aria-label="Footer navigation" className="flex flex-wrap items-center gap-4">
                  <Link
                    href="/catalog"
                    className="inline-flex min-h-[44px] items-center caption-1 text-txt-secondary transition-colors duration-300 ease-curve hover:text-txt-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-line-focus"
                  >
                    Catalog
                  </Link>
                  <Link
                    href="/login"
                    className="inline-flex min-h-[44px] items-center caption-1 text-txt-secondary transition-colors duration-300 ease-curve hover:text-txt-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-line-focus"
                  >
                    Sign in
                  </Link>
                  <Link
                    href="/register"
                    className="inline-flex min-h-[44px] items-center caption-1 text-txt-secondary transition-colors duration-300 ease-curve hover:text-txt-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-line-focus"
                  >
                    Library card
                  </Link>
                </nav>
                <p className="data-mono caption-5 text-txt-tertiary">
                  Mon to Sat 08:30 to 20:00 · Standard loan 14 days
                </p>
              </div>
            </div>
          </footer>
        </Providers>
      </body>
    </html>
  );
}
