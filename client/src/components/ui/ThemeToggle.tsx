'use client';

import React, { useEffect, useState } from 'react';
import { Moon, Sun } from '@phosphor-icons/react';

const STORAGE_KEY = 'lms-theme';

export function ThemeToggle() {
  const [dark, setDark] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    const isDark = document.documentElement.classList.contains('dark');
    setDark(isDark);
  }, []);

  const toggle = () => {
    const next = !dark;
    setDark(next);
    document.documentElement.classList.toggle('dark', next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next ? 'dark' : 'light');
    } catch {
      // Ignore storage access errors in private browsing.
    }
  };

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'}
      aria-pressed={mounted ? dark : false}
      className="relative inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border border-transparent text-ico-secondary transition-[background-color,color,border-color,transform] duration-300 ease-curve hover:border-line-primary hover:bg-surface-secondary hover:text-ico-default active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-line-focus"
    >
      <Sun
        className={`h-5 w-5 transition-[opacity,transform] duration-500 ease-curve ${
          mounted && dark ? 'scale-50 opacity-0 rotate-90' : 'scale-100 opacity-100 rotate-0'
        }`}
        weight="regular"
        aria-hidden="true"
      />
      <Moon
        className={`absolute h-5 w-5 transition-[opacity,transform] duration-500 ease-curve ${
          mounted && dark ? 'scale-100 opacity-100 rotate-0' : 'scale-50 opacity-0 -rotate-90'
        }`}
        weight="regular"
        aria-hidden="true"
      />
    </button>
  );
}
