import type { Metadata } from 'next';
import '@fontsource/bricolage-grotesque/500.css';
import '@fontsource/bricolage-grotesque/600.css';
import '@fontsource/bricolage-grotesque/700.css';
import '@fontsource/source-sans-3/400.css';
import '@fontsource/source-sans-3/500.css';
import '@fontsource/source-sans-3/600.css';
import '@fontsource/source-sans-3/700.css';
import { Providers } from '@/components/providers';
import { SiteHeader } from '@/components/layout/SiteHeader';
import './globals.css';

export const metadata: Metadata = {
  title: 'Alder & Oak Municipal Library',
  description:
    'Browse the catalog, check live shelf availability, and manage library loans and holds.',
  openGraph: {
    title: 'Alder & Oak Municipal Library',
    description:
      'Browse the catalog, check live shelf availability, and manage library loans and holds.',
    type: 'website',
  },
  twitter: {
    card: 'summary',
    title: 'Alder & Oak Municipal Library',
    description:
      'Browse the catalog, check live shelf availability, and manage library loans and holds.',
  },
};

const themeInitScript = `
(function(){
  try {
    var saved = window.localStorage.getItem('lms-theme');
    if (saved === 'dark') {
      document.documentElement.classList.add('dark');
    } else if (saved === 'light') {
      document.documentElement.classList.remove('dark');
    } else if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
      document.documentElement.classList.add('dark');
    }
  } catch (e) {}
})();
`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="flex min-h-screen flex-col bg-bg text-ink">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-primary focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-primary-ink"
        >
          Skip to main content
        </a>
        <Providers>
          <SiteHeader />
          <main id="main-content" className="flex-1">
            {children}
          </main>
          <footer className="mt-16 border-t border-line bg-surface">
            <div className="mx-auto flex max-w-page flex-col gap-2 px-4 py-8 text-sm text-ink-muted sm:flex-row sm:items-center sm:justify-between md:px-8">
              <p className="font-display text-base font-semibold text-ink">
                Alder &amp; Oak Municipal Library
              </p>
              <p>Main Branch Reading Room and Stacks</p>
              <p className="num-tabular">Mon to Sat, 08:30 to 20:00</p>
            </div>
          </footer>
        </Providers>
      </body>
    </html>
  );
}
