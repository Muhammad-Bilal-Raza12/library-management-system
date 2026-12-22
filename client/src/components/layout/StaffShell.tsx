'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  ArrowsLeftRight,
  Books,
  ChartBar,
  Gear,
  Receipt,
  BookmarkSimple,
  BookOpen,
} from '@phosphor-icons/react';
import { useAuth } from '@/components/providers';

interface StaffShellProps {
  children: React.ReactNode;
}

export function StaffShell({ children }: StaffShellProps) {
  const pathname = usePathname();
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';

  const staffLinks = [
    { href: '/desk', label: 'Circulation desk', icon: ArrowsLeftRight },
    { href: '/acquisitions', label: 'Acquisitions', icon: Books },
    { href: '/reports', label: 'Reports', icon: ChartBar },
    ...(isAdmin ? [{ href: '/admin', label: 'Administration', icon: Gear }] : []),
  ];

  const memberLinks = [
    { href: '/dashboard', label: 'My loans', icon: BookOpen },
    { href: '/reservations', label: 'Reservations', icon: BookmarkSimple },
    { href: '/fines', label: 'Fines', icon: Receipt },
  ];

  return (
    <div className="mx-auto flex w-full max-w-page flex-col lg:flex-row">
      {/* Left sidebar on desktop; horizontal strip on tablet/mobile */}
      <aside
        aria-label="Workspace navigation"
        className="w-full border-b border-line bg-surface lg:w-60 lg:shrink-0 lg:border-b-0 lg:border-r lg:min-h-[calc(100vh-4rem)]"
      >
        <div className="px-4 py-3 lg:sticky lg:top-16 lg:py-6">
          <p className="mb-2 hidden px-3 text-sm font-semibold text-ink-muted lg:block">
            Staff workspace
          </p>
          <nav className="no-scrollbar flex gap-1 overflow-x-auto lg:flex-col">
            {staffLinks.map((item) => {
              const Icon = item.icon;
              const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? 'page' : undefined}
                  className={`inline-flex min-h-[44px] shrink-0 items-center gap-2.5 whitespace-nowrap rounded-md px-3.5 text-sm font-semibold transition-colors duration-150 ${
                    active
                      ? 'bg-primary text-primary-ink'
                      : 'text-ink-muted hover:bg-surface-2 hover:text-ink'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" weight="regular" aria-hidden="true" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>

          <div className="my-4 hidden h-px w-full bg-line lg:block" />
          <p className="mb-2 hidden px-3 text-sm font-semibold text-ink-muted lg:block">
            My account
          </p>
          <nav className="hidden flex-col gap-1 lg:flex">
            {memberLinks.map((item) => {
              const Icon = item.icon;
              const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? 'page' : undefined}
                  className={`inline-flex min-h-[40px] items-center gap-2.5 rounded-md px-3 text-sm font-medium transition-colors duration-150 ${
                    active
                      ? 'bg-surface-2 font-semibold text-ink'
                      : 'text-ink-muted hover:bg-surface-2 hover:text-ink'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" weight="regular" aria-hidden="true" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>
        </div>
      </aside>

      <div className="min-w-0 flex-1 px-4 py-8 md:px-8">{children}</div>
    </div>
  );
}
