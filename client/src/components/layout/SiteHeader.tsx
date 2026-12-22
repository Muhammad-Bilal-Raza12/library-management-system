'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { BookOpen, SignOut, User as UserIcon } from '@phosphor-icons/react';
import { useAuth } from '@/components/providers';
import { Button } from '@/components/ui/Button';
import { NotificationMenu } from '@/components/ui/NotificationMenu';
import { ThemeToggle } from '@/components/ui/ThemeToggle';

interface NavLinkItem {
  href: string;
  label: string;
}

export function SiteHeader() {
  const pathname = usePathname();
  const router = useRouter();
  const { user, logout } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);

  const navItems: NavLinkItem[] = [{ href: '/catalog', label: 'Catalog' }];

  if (user) {
    navItems.push(
      { href: '/dashboard', label: 'My Loans' },
      { href: '/reservations', label: 'Reservations' },
      { href: '/fines', label: 'Fines' },
    );
  }

  if (user && (user.role === 'librarian' || user.role === 'admin')) {
    navItems.push(
      { href: '/desk', label: 'Circulation Desk' },
      { href: '/acquisitions', label: 'Acquisitions' },
      { href: '/reports', label: 'Reports' },
    );
  }

  if (user && user.role === 'admin') {
    navItems.push({ href: '/admin', label: 'Admin' });
  }

  useEffect(() => {
    if (!mobileOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileOpen(false);
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [mobileOpen]);

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  const handleLogout = async () => {
    await logout();
    setMobileOpen(false);
    router.push('/login');
  };

  return (
    <>
      <header className="sticky top-3 z-40 px-4">
        <div className="mx-auto flex w-fit max-w-full items-center justify-between gap-2 rounded-2xl border border-line-primary bg-surface-nav p-2 shadow-nav backdrop-blur-md">
          <div className="flex items-center gap-2 min-[1440px]:gap-3">
            <Link
              href="/"
              className="flex min-h-[44px] shrink-0 items-center gap-2 rounded-lg px-2 text-txt-primary no-underline transition-colors duration-300 ease-curve hover:bg-surface-secondary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-line-focus"
            >
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-action-primary text-txt-on-primary">
                <BookOpen className="h-4 w-4" weight="regular" aria-hidden="true" />
              </span>
              <span className="whitespace-nowrap title-3 text-txt-primary">
                Alder &amp; Oak Library
              </span>
            </Link>

            <nav aria-label="Primary" className="hidden items-center gap-1 xl:flex">
              {navItems.map((item) => {
                const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={active ? 'page' : undefined}
                    className={`inline-flex min-h-[44px] items-center whitespace-nowrap rounded-lg px-2 min-[1440px]:px-3 title-4 transition-[background-color,color,transform] duration-300 ease-curve active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-line-focus ${
                      active
                        ? 'bg-surface-primary-selected text-txt-info'
                        : 'text-txt-secondary hover:bg-surface-secondary hover:text-txt-primary'
                    }`}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="hidden items-center gap-1 min-[1440px]:gap-2 xl:flex">
            <ThemeToggle />
            {user ? (
              <>
                <NotificationMenu />
                <Link
                  href="/profile"
                  aria-label={`Profile: ${user.name} (${user.role})`}
                  aria-current={pathname === '/profile' ? 'page' : undefined}
                  className={`inline-flex min-h-[44px] items-center gap-2 whitespace-nowrap rounded-lg px-2 min-[1440px]:px-3 body-5 transition-colors duration-300 ease-curve focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-line-focus ${
                    pathname === '/profile'
                      ? 'bg-surface-primary-selected text-txt-info'
                      : 'text-txt-secondary hover:bg-surface-secondary hover:text-txt-primary'
                  }`}
                >
                  <UserIcon className="h-4 w-4 shrink-0" weight="regular" aria-hidden="true" />
                  <span className="hidden max-w-[110px] truncate text-txt-primary min-[1340px]:inline min-[1440px]:max-w-[140px]">
                    {user.name}
                  </span>
                  <span className="hidden rounded-md border border-line-primary bg-surface-secondary px-2 py-0.5 font-mono caption-3 uppercase text-txt-secondary min-[1440px]:inline-flex">
                    {user.role}
                  </span>
                </Link>
                <Button variant="tertiary" size="sm" onClick={handleLogout} className="px-2 min-[1440px]:px-3">
                  <SignOut className="h-4 w-4" weight="regular" aria-hidden="true" />
                  Sign out
                </Button>
              </>
            ) : (
              <>
                <Link
                  href="/login"
                  className="inline-flex min-h-[44px] items-center whitespace-nowrap rounded-lg px-3 py-2 button-sm text-txt-primary transition-[background-color,transform] duration-300 ease-curve hover:bg-surface-secondary active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-line-focus"
                >
                  Sign in
                </Link>
                <Link
                  href="/register"
                  className="inline-flex min-h-[44px] items-center whitespace-nowrap rounded-lg border border-line-action-primary bg-action-primary px-3 py-2 button-sm text-txt-on-primary transition-[background-color,transform] duration-300 ease-curve hover:bg-action-primary-hover active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-line-focus"
                >
                  Get a library card
                </Link>
              </>
            )}
          </div>

          <div className="flex items-center gap-1 xl:hidden">
            <ThemeToggle />
            {user && <NotificationMenu />}
            <button
              type="button"
              className="relative inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border border-line-secondary bg-surface-primary text-ico-default transition-[background-color,border-color,transform] duration-300 ease-curve hover:bg-surface-secondary active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-line-focus"
              aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={mobileOpen}
              aria-controls="mobile-navigation-panel"
              onClick={() => setMobileOpen((prev) => !prev)}
            >
              <span className="relative block h-4 w-5" aria-hidden="true">
                <span
                  className={`absolute left-0 block h-0.5 w-5 rounded-full bg-current transition-[transform,opacity] duration-500 ease-curve ${
                    mobileOpen ? 'top-[7px] rotate-45' : 'top-0 rotate-0'
                  }`}
                />
                <span
                  className={`absolute left-0 top-[7px] block h-0.5 w-5 rounded-full bg-current transition-[transform,opacity] duration-500 ease-curve ${
                    mobileOpen ? 'scale-x-0 opacity-0' : 'scale-x-100 opacity-100'
                  }`}
                />
                <span
                  className={`absolute left-0 block h-0.5 w-5 rounded-full bg-current transition-[transform,opacity] duration-500 ease-curve ${
                    mobileOpen ? 'top-[7px] -rotate-45' : 'top-[14px] rotate-0'
                  }`}
                />
              </span>
            </button>
          </div>
        </div>
      </header>

      {/* Full height translucent mobile drawer with staggered link entrance */}
      <div
        id="mobile-navigation-panel"
        aria-hidden={!mobileOpen}
        className={`fixed inset-0 z-30 flex min-h-screen flex-col overflow-y-auto bg-surface-drawer px-6 pt-24 pb-8 backdrop-blur-xl transition-opacity duration-500 ease-curve xl:hidden ${
          mobileOpen ? 'pointer-events-auto opacity-100' : 'pointer-events-none opacity-0'
        }`}
      >
        <nav aria-label="Mobile navigation" className="mx-auto flex w-full max-w-md flex-col gap-2">
          {navItems.map((item, idx) => {
            const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
            const delayMs = Math.min(idx * 60, 400);
            return (
              <Link
                key={item.href}
                href={item.href}
                tabIndex={mobileOpen ? 0 : -1}
                aria-current={active ? 'page' : undefined}
                onClick={() => setMobileOpen(false)}
                style={{
                  transitionDelay: mobileOpen ? `${delayMs}ms` : '0ms',
                }}
                className={`flex min-h-[48px] items-center rounded-xl px-4 title-1 transition-[opacity,transform,background-color,color] duration-500 ease-curve focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-line-focus ${
                  mobileOpen ? 'translate-y-0 opacity-100' : 'translate-y-6 opacity-0'
                } ${
                  active
                    ? 'bg-surface-primary-selected text-txt-info'
                    : 'text-txt-primary hover:bg-surface-secondary'
                }`}
              >
                {item.label}
              </Link>
            );
          })}

          <div className="divider-h my-4" />

          <div
            style={{
              transitionDelay: mobileOpen ? `${Math.min(navItems.length * 60, 400)}ms` : '0ms',
            }}
            className={`flex flex-col gap-3 transition-[opacity,transform] duration-500 ease-curve ${
              mobileOpen ? 'translate-y-0 opacity-100' : 'translate-y-6 opacity-0'
            }`}
          >
            {user ? (
              <>
                <Link
                  href="/profile"
                  tabIndex={mobileOpen ? 0 : -1}
                  aria-current={pathname === '/profile' ? 'page' : undefined}
                  onClick={() => setMobileOpen(false)}
                  className="flex min-h-[48px] items-center justify-between rounded-xl border border-line-primary bg-surface-primary px-4 body-5 text-txt-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-line-focus"
                >
                  <span>{user.name}</span>
                  <span className="font-mono caption-3 uppercase text-txt-tertiary">
                    {user.role}
                  </span>
                </Link>
                <Button
                  variant="tertiary"
                  size="md"
                  tabIndex={mobileOpen ? 0 : -1}
                  onClick={handleLogout}
                  className="w-full"
                >
                  <SignOut className="h-4 w-4" weight="regular" aria-hidden="true" />
                  Sign out
                </Button>
              </>
            ) : (
              <>
                <Link
                  href="/login"
                  tabIndex={mobileOpen ? 0 : -1}
                  onClick={() => setMobileOpen(false)}
                  className="flex min-h-[48px] items-center justify-center rounded-lg border border-line-secondary bg-surface-primary px-3 py-2 button-md text-txt-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-line-focus"
                >
                  Sign in
                </Link>
                <Link
                  href="/register"
                  tabIndex={mobileOpen ? 0 : -1}
                  onClick={() => setMobileOpen(false)}
                  className="flex min-h-[48px] items-center justify-center rounded-lg border border-line-action-primary bg-action-primary px-3 py-2 button-md text-txt-on-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-line-focus"
                >
                  Get a library card
                </Link>
              </>
            )}
          </div>
        </nav>
      </div>
    </>
  );
}
