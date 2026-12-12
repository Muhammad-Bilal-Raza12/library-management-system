'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { BookOpen, Menu, X, LogOut, User as UserIcon } from 'lucide-react';
import { useAuth } from '@/components/providers';
import { Button } from '@/components/ui/Button';
import { NotificationMenu } from '@/components/ui/NotificationMenu';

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

  const handleLogout = async () => {
    await logout();
    setMobileOpen(false);
    router.push('/login');
  };

  return (
    <header className="sticky top-0 z-30 border-b border-border-subtle bg-bg-surface">
      <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-4 px-4 py-3 md:px-8">
        <div className="flex items-center gap-5">
          <Link
            href="/"
            className="flex min-h-[44px] items-center gap-2.5 text-ink-primary no-underline"
          >
            <BookOpen className="h-5 w-5 text-brand-primary" strokeWidth={1.75} aria-hidden="true" />
            <span className="font-serif text-lg font-semibold tracking-tight">
              Alder &amp; Oak Library
            </span>
          </Link>

          <nav aria-label="Primary" className="hidden items-center gap-1 lg:flex">
            {navItems.map((item) => {
              const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`inline-flex min-h-[44px] items-center rounded-sm px-3 text-sm font-medium transition-colors duration-fast ${
                    active
                      ? 'bg-brand-primarySoft text-brand-primary'
                      : 'text-ink-secondary hover:bg-bg-subtle hover:text-ink-primary'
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
                className="inline-flex min-h-[44px] items-center gap-2 rounded-sm px-3 text-sm text-ink-secondary hover:bg-bg-subtle hover:text-ink-primary"
              >
                <UserIcon className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                <span className="font-medium text-ink-primary">{user.name}</span>
                <span className="rounded-sm border border-border-subtle bg-bg-subtle px-1.5 py-0.5 font-mono text-xs uppercase text-ink-secondary">
                  {user.role}
                </span>
              </Link>
              <Button variant="outline" size="sm" onClick={handleLogout}>
                <LogOut className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                Sign out
              </Button>
            </>
          ) : (
            <>
              <Link
                href="/login"
                className="inline-flex min-h-[44px] items-center rounded-md px-4 text-sm font-medium text-ink-primary hover:bg-bg-subtle"
              >
                Sign in
              </Link>
              <Link
                href="/register"
                className="inline-flex min-h-[44px] items-center rounded-md bg-brand-primary px-4 text-sm font-medium text-ink-inverse hover:bg-brand-primaryHover"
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
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-md border border-border-default text-ink-primary"
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen((prev) => !prev)}
          >
            {mobileOpen ? (
              <X className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
            ) : (
              <Menu className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="border-t border-border-subtle bg-bg-surface px-4 py-4 lg:hidden">
          <nav aria-label="Mobile navigation" className="flex flex-col gap-1">
            {navItems.map((item) => {
              const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  className={`flex min-h-[44px] items-center rounded-sm px-3 text-base font-medium ${
                    active
                      ? 'bg-brand-primarySoft text-brand-primary'
                      : 'text-ink-secondary hover:bg-bg-subtle'
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
            <div className="mt-3 flex flex-col gap-2 border-t border-border-subtle pt-3">
              {user ? (
                <>
                  <Link
                    href="/profile"
                    onClick={() => setMobileOpen(false)}
                    className="flex min-h-[44px] items-center justify-between px-3 text-sm text-ink-primary"
                  >
                    <span>{user.name}</span>
                    <span className="font-mono text-xs uppercase text-ink-muted">{user.role}</span>
                  </Link>
                  <Button variant="outline" size="sm" onClick={handleLogout}>
                    Sign out
                  </Button>
                </>
              ) : (
                <>
                  <Link
                    href="/login"
                    onClick={() => setMobileOpen(false)}
                    className="flex min-h-[44px] items-center justify-center rounded-md border border-border-default text-sm font-medium text-ink-primary"
                  >
                    Sign in
                  </Link>
                  <Link
                    href="/register"
                    onClick={() => setMobileOpen(false)}
                    className="flex min-h-[44px] items-center justify-center rounded-md bg-brand-primary text-sm font-medium text-ink-inverse"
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
