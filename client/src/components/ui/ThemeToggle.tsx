'use client';

import React, { useEffect, useState } from 'react';
import { Moon, Sun } from '@phosphor-icons/react';

const STORAGE_KEY = 'lms-theme';

export function ThemeToggle() {
  const [dark, setDark] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    setDark(document.documentElement.classList.contains('dark'));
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
      aria-label={dark ? 'Switch to light theme' : 'Switch to dark theme'}
      aria-pressed={mounted ? dark : false}
      className="inline-flex h-10 w-10 items-center justify-center rounded-md text-ink transition-colors duration-150 hover:bg-surface"
    >
      {mounted && dark ? (
        <Sun className="h-5 w-5" weight="regular" aria-hidden="true" />
      ) : (
        <Moon className="h-5 w-5" weight="regular" aria-hidden="true" />
      )}
    </button>
  );
}
