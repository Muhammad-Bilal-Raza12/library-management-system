'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowRight, List, X } from '@phosphor-icons/react';
import { useAuth } from '@/components/providers';
import { NotificationMenu } from '@/components/ui/NotificationMenu';

function BrandMark() {
  return (
    <span
      aria-hidden="true"
      className="inline-flex h-9 w-9 shrink-0 items-end justify-center gap-0.5 rounded-sm border border-line bg-surface p-1.5"
    >
      <span className="h-4 w-1 rounded-[1px] bg-coral" />
      <span className="h-5 w-1.5 rounded-[1px] bg-primary" />
      <span className="h-3.5 w-1 rounded-[1px] bg-accent" />
    </span>
  );
}

export function SiteHeader() {
  const pathname = usePathname();
  const router = useRouter();
  const { user, logout } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);

  const isStaff = user?.role === 'librarian' || user?.role === 'admin';
  const isHome = pathname === '/';

  const navItems = isStaff
    ? [
        { href: '/catalog', label: 'Catalog' },
        {
          href: user?.role === 'admin' ? '/admin' : '/desk',
          label: user?.role === 'admin' ? 'Admin' : 'Staff desk',
          matchPrefix: ['/desk', '/acquisitions', '/reports', '/admin'],
        },
      ]
    : user
      ? [
          { href: '/catalog', label: 'Catalog' },
          { href: '/dashboard', label: 'My loans' },
          { href: '/reservations', label: 'Reservations' },
          { href: '/fines', label: 'Fines' },
        ]
      : [{ href: '/catalog', label: 'Catalog' }];

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!mobileOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileOpen(false);
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener('keydown', onKey);
    };
  }, [mobileOpen]);

  const handleLogout = async () => {
    await logout();
    setMobileOpen(false);
    router.push('/login');
  };

  return (
    <>
      <header
        className={`sticky top-0 z-40 w-full border-b transition-colors duration-200 ${
          isHome
            ? 'border-line/70 bg-bg/85 backdrop-blur-md'
            : 'border-line bg-bg/95 backdrop-blur-md'
        }`}
      >
        <div className="mx-auto flex h-16 max-w-page items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-6">
            <Link
              href="/"
              className="flex min-h-[44px] shrink-0 items-center gap-2.5 text-ink no-underline"
            >
              <BrandMark />
              <span className="whitespace-nowrap font-display text-lg font-bold tracking-tight text-ink">
                Alder &amp; Oak
              </span>
            </Link>

            <nav aria-label="Primary" className="hidden items-center gap-1 lg:flex">
              {navItems.map((item) => {
                const prefixes =
                  'matchPrefix' in item && item.matchPrefix ? item.matchPrefix : [item.href];
                const active = prefixes.some((p) => pathname === p || pathname.startsWith(`${p}/`));
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={active ? 'page' : undefined}
                    className={`inline-flex min-h-[44px] items-center whitespace-nowrap rounded-md px-3.5 text-sm font-semibold transition-colors duration-150 ${
                      active
                        ? 'bg-surface text-primary'
                        : 'text-ink-muted hover:bg-surface/70 hover:text-ink'
                    }`}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="hidden items-center gap-2 lg:flex">
            {user ? (
              <>
                <NotificationMenu />
                <Link
                  href="/profile"
                  aria-current={pathname === '/profile' ? 'page' : undefined}
                  className={`inline-flex min-h-[44px] items-center whitespace-nowrap rounded-md px-3.5 text-sm font-semibold transition-colors duration-150 ${
                    pathname === '/profile'
                      ? 'bg-surface text-primary'
                      : 'text-ink-muted hover:bg-surface/70 hover:text-ink'
                  }`}
                >
                  {user.name}
                </Link>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="inline-flex min-h-[44px] items-center whitespace-nowrap rounded-md border border-line-strong px-4 text-sm font-semibold text-ink transition-colors duration-150 hover:bg-surface"
                >
                  Sign out
                </button>
              </>
            ) : (
              <>
                <Link
                  href="/login"
                  className="inline-flex min-h-[44px] items-center whitespace-nowrap rounded-md px-4 text-sm font-semibold text-ink transition-colors duration-150 hover:bg-surface/80"
                >
                  Sign in
                </Link>
                <Link
                  href="/register"
                  className="inline-flex min-h-[44px] items-center whitespace-nowrap rounded-md bg-primary px-5 text-sm font-semibold text-primary-ink transition-colors duration-150 hover:bg-primary-hover"
                >
                  Get a library card
                </Link>
              </>
            )}
          </div>

          <div className="flex items-center gap-1 lg:hidden">
            {user && <NotificationMenu />}
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open menu"
              aria-expanded={mobileOpen}
              aria-controls="fullscreen-menu"
              className="inline-flex h-11 w-11 items-center justify-center rounded-md border border-line-strong bg-surface/60 text-ink transition-colors duration-150 hover:bg-surface"
            >
              <List className="h-5 w-5" weight="regular" aria-hidden="true" />
            </button>
          </div>
        </div>
      </header>

      {/* Full-screen nocturnal mobile menu */}
      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            id="fullscreen-menu"
            role="dialog"
            aria-modal="true"
            aria-label="Site navigation"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            className="fixed inset-0 z-50 flex flex-col bg-bg lg:hidden"
          >
            <div className="lamp-glow pointer-events-none fixed inset-x-0 top-0 h-72 opacity-80" aria-hidden="true" />

            <div className="relative flex h-16 shrink-0 items-center justify-between border-b border-line px-4 sm:px-6">
              <Link
                href="/"
                onClick={() => setMobileOpen(false)}
                className="flex min-h-[44px] items-center gap-2.5 text-ink no-underline"
              >
                <BrandMark />
                <span className="font-display text-lg font-bold tracking-tight text-ink">
                  Alder &amp; Oak
                </span>
              </Link>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                aria-label="Close menu"
                className="inline-flex h-11 w-11 items-center justify-center rounded-md border border-line-strong bg-surface text-ink transition-colors duration-150 hover:bg-surface-2"
              >
                <X className="h-5 w-5" weight="regular" aria-hidden="true" />
              </button>
            </div>

            <motion.nav
              aria-label="Mobile navigation"
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 10 }}
              transition={{ duration: 0.28, delay: 0.04, ease: [0.22, 1, 0.36, 1] }}
              className="relative flex flex-1 flex-col justify-between overflow-y-auto px-6 py-8"
            >
              <div className="flex flex-col gap-1">
                <Link
                  href="/"
                  onClick={() => setMobileOpen(false)}
                  className={`flex min-h-[52px] items-center justify-between border-b border-line font-display text-2xl font-bold transition-colors ${
                    pathname === '/' ? 'text-primary' : 'text-ink hover:text-primary'
                  }`}
                >
                  <span>Reading room</span>
                  <ArrowRight className="h-5 w-5 opacity-70" aria-hidden="true" />
                </Link>

                {navItems.map((item) => {
                  const prefixes =
                    'matchPrefix' in item && item.matchPrefix ? item.matchPrefix : [item.href];
                  const active = prefixes.some(
                    (p) => pathname === p || pathname.startsWith(`${p}/`),
                  );
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      aria-current={active ? 'page' : undefined}
                      onClick={() => setMobileOpen(false)}
                      className={`flex min-h-[52px] items-center justify-between border-b border-line font-display text-2xl font-bold transition-colors ${
                        active ? 'text-primary' : 'text-ink hover:text-primary'
                      }`}
                    >
                      <span>{item.label}</span>
                      <ArrowRight className="h-5 w-5 opacity-70" aria-hidden="true" />
                    </Link>
                  );
                })}

                {isStaff && (
                  <div className="mt-4 flex flex-col gap-1 pt-2">
                    <Link
                      href="/desk"
                      onClick={() => setMobileOpen(false)}
                      className="flex min-h-[46px] items-center rounded-md px-2 text-base font-medium text-ink-muted hover:text-ink"
                    >
                      Circulation desk
                    </Link>
                    <Link
                      href="/acquisitions"
                      onClick={() => setMobileOpen(false)}
                      className="flex min-h-[46px] items-center rounded-md px-2 text-base font-medium text-ink-muted hover:text-ink"
                    >
                      Acquisitions
                    </Link>
                    <Link
                      href="/reports"
                      onClick={() => setMobileOpen(false)}
                      className="flex min-h-[46px] items-center rounded-md px-2 text-base font-medium text-ink-muted hover:text-ink"
                    >
                      Reports
                    </Link>
                    {user?.role === 'admin' && (
                      <Link
                        href="/admin"
                        onClick={() => setMobileOpen(false)}
                        className="flex min-h-[46px] items-center rounded-md px-2 text-base font-medium text-ink-muted hover:text-ink"
                      >
                        Administration
                      </Link>
                    )}
                  </div>
                )}
              </div>

              <div className="mt-8 space-y-4">
                {user ? (
                  <div className="flex flex-col gap-3">
                    <Link
                      href="/profile"
                      onClick={() => setMobileOpen(false)}
                      className="flex min-h-[48px] items-center justify-between rounded-md border border-line bg-surface px-4 text-sm font-semibold text-ink"
                    >
                      <span>{user.name}</span>
                      <span className="capitalize text-accent">{user.role}</span>
                    </Link>
                    <button
                      type="button"
                      onClick={handleLogout}
                      className="flex min-h-[48px] w-full items-center justify-center rounded-md border border-line-strong text-base font-semibold text-ink transition-colors hover:bg-surface"
                    >
                      Sign out
                    </button>
                  </div>
                ) : (
                  <div className="flex flex-col gap-3">
                    <Link
                      href="/register"
                      onClick={() => setMobileOpen(false)}
                      className="flex min-h-[52px] items-center justify-center rounded-md bg-primary text-base font-semibold text-primary-ink hover:bg-primary-hover"
                    >
                      Get a library card
                    </Link>
                    <Link
                      href="/login"
                      onClick={() => setMobileOpen(false)}
                      className="flex min-h-[48px] items-center justify-center rounded-md border border-line-strong text-base font-semibold text-ink hover:bg-surface"
                    >
                      Sign in
                    </Link>
                  </div>
                )}

                <p className="pt-2 text-center text-sm text-ink-muted num-tabular">
                  Main Branch Reading Room and Stacks · Mon to Sat, 08:30 to 20:00
                </p>
              </div>
            </motion.nav>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
