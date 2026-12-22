'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { List, X } from '@phosphor-icons/react';
import { useAuth } from '@/components/providers';
import { NotificationMenu } from '@/components/ui/NotificationMenu';
import { ThemeToggle } from '@/components/ui/ThemeToggle';

function BrandMark() {
  return (
    <span
      aria-hidden="true"
      className="inline-flex h-8 w-8 shrink-0 items-end justify-center gap-0.5 rounded-sm bg-primary p-1.5"
    >
      <span className="h-4 w-1 rounded-[1px] bg-book-1" />
      <span className="h-5 w-1.5 rounded-[1px] bg-accent" />
      <span className="h-3.5 w-1 rounded-[1px] bg-book-2" />
    </span>
  );
}

export function SiteHeader() {
  const pathname = usePathname();
  const router = useRouter();
  const { user, logout } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);

  const isStaff = user?.role === 'librarian' || user?.role === 'admin';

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
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileOpen(false);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [mobileOpen]);

  const handleLogout = async () => {
    await logout();
    setMobileOpen(false);
    router.push('/login');
  };

  return (
    <header className="sticky top-0 z-40 w-full border-b border-line bg-bg">
      <div className="mx-auto flex h-16 max-w-page items-center justify-between gap-4 px-4 md:px-8">
        <div className="flex items-center gap-6">
          <Link
            href="/"
            className="flex shrink-0 items-center gap-2.5 text-ink no-underline"
          >
            <BrandMark />
            <span className="whitespace-nowrap font-display text-lg font-bold tracking-tight text-ink">
              Alder &amp; Oak
            </span>
          </Link>

          <nav aria-label="Primary" className="hidden items-center gap-1 lg:flex">
            {navItems.map((item) => {
              const prefixes = 'matchPrefix' in item && item.matchPrefix ? item.matchPrefix : [item.href];
              const active = prefixes.some((p) => pathname === p || pathname.startsWith(`${p}/`));
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? 'page' : undefined}
                  className={`inline-flex min-h-[40px] items-center whitespace-nowrap rounded-md px-3 text-sm font-semibold transition-colors duration-150 ${
                    active
                      ? 'bg-primary-soft text-ink dark:bg-surface dark:text-accent'
                      : 'text-ink-muted hover:bg-surface hover:text-ink'
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="hidden items-center gap-2 lg:flex">
          <ThemeToggle />
          {user ? (
            <>
              <NotificationMenu />
              <Link
                href="/profile"
                aria-current={pathname === '/profile' ? 'page' : undefined}
                className={`inline-flex min-h-[40px] items-center whitespace-nowrap rounded-md px-3 text-sm font-semibold transition-colors duration-150 ${
                  pathname === '/profile'
                    ? 'bg-surface text-ink'
                    : 'text-ink-muted hover:bg-surface hover:text-ink'
                }`}
              >
                {user.name}
              </Link>
              <button
                type="button"
                onClick={handleLogout}
                className="inline-flex min-h-[40px] items-center whitespace-nowrap rounded-md border border-line-strong px-3.5 text-sm font-semibold text-ink transition-colors duration-150 hover:bg-surface"
              >
                Sign out
              </button>
            </>
          ) : (
            <>
              <Link
                href="/login"
                className="inline-flex min-h-[40px] items-center whitespace-nowrap rounded-md px-3.5 text-sm font-semibold text-ink transition-colors duration-150 hover:bg-surface"
              >
                Sign in
              </Link>
              <Link
                href="/register"
                className="inline-flex min-h-[40px] items-center whitespace-nowrap rounded-md bg-primary px-4 text-sm font-semibold text-primary-ink transition-colors duration-150 hover:bg-primary-hover"
              >
                Get a library card
              </Link>
            </>
          )}
        </div>

        <div className="flex items-center gap-1 lg:hidden">
          <ThemeToggle />
          {user && <NotificationMenu />}
          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
            aria-expanded={mobileOpen}
            aria-controls="mobile-menu"
            className="inline-flex h-10 w-10 items-center justify-center rounded-md border border-line-strong text-ink hover:bg-surface"
          >
            {mobileOpen ? (
              <X className="h-5 w-5" weight="regular" aria-hidden="true" />
            ) : (
              <List className="h-5 w-5" weight="regular" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div
          id="mobile-menu"
          className="border-t border-line bg-bg px-4 py-4 lg:hidden"
        >
          <nav aria-label="Mobile navigation" className="flex flex-col gap-1">
            {navItems.map((item) => {
              const prefixes = 'matchPrefix' in item && item.matchPrefix ? item.matchPrefix : [item.href];
              const active = prefixes.some((p) => pathname === p || pathname.startsWith(`${p}/`));
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? 'page' : undefined}
                  onClick={() => setMobileOpen(false)}
                  className={`flex min-h-[44px] items-center rounded-md px-3 text-base font-semibold ${
                    active
                      ? 'bg-primary-soft text-ink dark:bg-surface dark:text-accent'
                      : 'text-ink-muted hover:bg-surface hover:text-ink'
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}

            {isStaff && (
              <div className="mt-2 border-t border-line pt-2">
                <Link href="/desk" onClick={() => setMobileOpen(false)} className="flex min-h-[44px] items-center rounded-md px-3 text-base font-medium text-ink-muted hover:bg-surface hover:text-ink">
                  Circulation desk
                </Link>
                <Link href="/acquisitions" onClick={() => setMobileOpen(false)} className="flex min-h-[44px] items-center rounded-md px-3 text-base font-medium text-ink-muted hover:bg-surface hover:text-ink">
                  Acquisitions
                </Link>
                <Link href="/reports" onClick={() => setMobileOpen(false)} className="flex min-h-[44px] items-center rounded-md px-3 text-base font-medium text-ink-muted hover:bg-surface hover:text-ink">
                  Reports
                </Link>
                {user?.role === 'admin' && (
                  <Link href="/admin" onClick={() => setMobileOpen(false)} className="flex min-h-[44px] items-center rounded-md px-3 text-base font-medium text-ink-muted hover:bg-surface hover:text-ink">
                    Administration
                  </Link>
                )}
              </div>
            )}

            <div className="mt-3 flex flex-col gap-2 border-t border-line pt-3">
              {user ? (
                <>
                  <Link
                    href="/profile"
                    onClick={() => setMobileOpen(false)}
                    className="flex min-h-[44px] items-center justify-between rounded-md px-3 text-sm font-semibold text-ink hover:bg-surface"
                  >
                    <span>{user.name}</span>
                    <span className="capitalize text-ink-muted">{user.role}</span>
                  </Link>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="flex min-h-[44px] items-center justify-center rounded-md border border-line-strong text-sm font-semibold text-ink hover:bg-surface"
                  >
                    Sign out
                  </button>
                </>
              ) : (
                <>
                  <Link
                    href="/login"
                    onClick={() => setMobileOpen(false)}
                    className="flex min-h-[44px] items-center justify-center rounded-md border border-line-strong text-sm font-semibold text-ink hover:bg-surface"
                  >
                    Sign in
                  </Link>
                  <Link
                    href="/register"
                    onClick={() => setMobileOpen(false)}
                    className="flex min-h-[44px] items-center justify-center rounded-md bg-primary text-sm font-semibold text-primary-ink hover:bg-primary-hover"
                  >
                    Get a library card
                  </Link>
                </>
              )}
            </div>
          </nav>
        </div>
      )}
    </header>
  );
}
