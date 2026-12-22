'use client';

import React, { useEffect, useId, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { MagnifyingGlass } from '@phosphor-icons/react';
import { getApiBase } from '@/lib/api';
import { BookCover } from '@/components/ui/BookCover';

export interface BookSuggestion {
  id: string;
  isbn: string;
  title: string;
  year: number | null;
  coverUrl: string | null;
  mature?: boolean;
  category: string;
  authors: string[];
  totalCopies: number;
  availableCopies: number;
}

interface BookSearchAutocompleteProps {
  id: string;
  value: string;
  onChange: (next: string) => void;
  onSubmitSearch: (query: string) => void;
  placeholder?: string;
  variant?: 'hero' | 'compact';
  className?: string;
}

export function BookSearchAutocomplete({
  id,
  value,
  onChange,
  onSubmitSearch,
  placeholder = 'Title, author, ISBN, or subject',
  variant = 'compact',
  className = '',
}: BookSearchAutocompleteProps) {
  const router = useRouter();
  const listId = useId();
  const containerRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const reqSeqRef = useRef(0);

  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [suggestions, setSuggestions] = useState<BookSuggestion[]>([]);
  const [hasSearched, setHasSearched] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [focused, setFocused] = useState(false);

  const trimmed = value.trim();

  useEffect(() => {
    const onPointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
        setActiveIndex(-1);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    return () => document.removeEventListener('mousedown', onPointerDown);
  }, []);

  useEffect(() => {
    if (trimmed.length < 2) {
      abortRef.current?.abort();
      reqSeqRef.current += 1;
      setSuggestions([]);
      setHasSearched(false);
      setLoading(false);
      setOpen(false);
      setActiveIndex(-1);
      return;
    }

    const reqId = reqSeqRef.current + 1;
    reqSeqRef.current = reqId;
    setLoading(true);
    if (focused) setOpen(true);

    const timer = window.setTimeout(async () => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      try {
        const res = await fetch(
          `${getApiBase()}/books/suggest?q=${encodeURIComponent(trimmed)}&limit=8`,
          { signal: controller.signal, credentials: 'include' },
        );
        if (!res.ok) throw new Error('Suggest failed');
        const body = (await res.json()) as { data?: BookSuggestion[] };

        // Ignore stale responses so older requests never overwrite newer results
        if (reqId !== reqSeqRef.current || controller.signal.aborted) return;

        setSuggestions(Array.isArray(body.data) ? body.data : []);
        setHasSearched(true);
        setActiveIndex(-1);
        setOpen(true);
      } catch (err) {
        if ((err as { name?: string })?.name === 'AbortError') return;
        if (reqId !== reqSeqRef.current) return;
        setSuggestions([]);
        setHasSearched(true);
      } finally {
        if (reqId === reqSeqRef.current) {
          setLoading(false);
        }
      }
    }, 250);

    return () => {
      window.clearTimeout(timer);
    };
  }, [trimmed, focused]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const handleSelectBook = (book: BookSuggestion) => {
    setOpen(false);
    setActiveIndex(-1);
    router.push(`/books/${book.id}`);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      if (open) {
        e.preventDefault();
        setOpen(false);
        setActiveIndex(-1);
      }
      return;
    }

    if (e.key === 'ArrowDown') {
      if (!open && trimmed.length >= 2) {
        setOpen(true);
      }
      if (suggestions.length > 0) {
        e.preventDefault();
        setActiveIndex((prev) => (prev + 1) % suggestions.length);
      }
      return;
    }

    if (e.key === 'ArrowUp') {
      if (suggestions.length > 0) {
        e.preventDefault();
        setActiveIndex((prev) => (prev <= 0 ? suggestions.length - 1 : prev - 1));
      }
      return;
    }

    if (e.key === 'Enter' && open && activeIndex >= 0 && suggestions[activeIndex]) {
      e.preventDefault();
      handleSelectBook(suggestions[activeIndex]);
    }
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setOpen(false);
    setActiveIndex(-1);
    onSubmitSearch(trimmed);
  };

  const isHero = variant === 'hero';
  const showDropdown = open && trimmed.length >= 2 && (loading || hasSearched);

  return (
    <div ref={containerRef} className={`relative w-full ${className}`}>
      <form onSubmit={handleFormSubmit} role="search" className="relative flex w-full items-center">
        <label htmlFor={id} className="sr-only">
          {placeholder}
        </label>
        <MagnifyingGlass
          className={`pointer-events-none absolute z-10 text-ink-muted ${
            isHero ? 'left-4 h-5 w-5' : 'left-3 h-4 w-4'
          }`}
          weight="regular"
          aria-hidden="true"
        />
        <input
          id={id}
          type="search"
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={showDropdown}
          aria-controls={listId}
          aria-activedescendant={
            activeIndex >= 0 && suggestions[activeIndex]
              ? `${listId}-opt-${activeIndex}`
              : undefined
          }
          autoComplete="off"
          value={value}
          onFocus={() => {
            setFocused(true);
            if (trimmed.length >= 2 && (suggestions.length > 0 || hasSearched)) {
              setOpen(true);
            }
          }}
          onBlur={() => setFocused(false)}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          className={
            isHero
              ? 'h-14 w-full rounded-md border border-line-strong bg-surface/90 pl-11 pr-24 text-base text-ink placeholder:text-ink-muted backdrop-blur-sm transition-colors duration-150 hover:border-ink focus-visible:border-primary sm:h-16 sm:pl-12 sm:pr-28 sm:text-lg'
              : 'min-h-[44px] w-full rounded-md border border-line-strong bg-surface pl-9 pr-20 text-sm text-ink placeholder:text-ink-muted focus-visible:border-primary'
          }
        />
        <button
          type="submit"
          className={
            isHero
              ? 'absolute right-1.5 inline-flex h-11 items-center justify-center rounded-sm bg-primary px-4 text-sm font-semibold text-primary-ink transition-colors duration-150 hover:bg-primary-hover sm:right-2 sm:h-12 sm:px-6 sm:text-base'
              : 'absolute right-1 inline-flex h-9 items-center rounded-sm bg-primary px-3 text-sm font-semibold text-primary-ink transition-colors duration-150 hover:bg-primary-hover'
          }
        >
          Search
        </button>
      </form>

      {showDropdown && (
        <div
          id={listId}
          role="listbox"
          aria-label="Book suggestions"
          className="absolute left-0 right-0 z-50 mt-2 max-h-[460px] overflow-y-auto rounded-md border border-line-strong bg-surface shadow-pop"
        >
          {loading && suggestions.length === 0 ? (
            <p className="px-4 py-4 text-sm text-ink-muted">Searching catalog…</p>
          ) : suggestions.length === 0 ? (
            <p className="px-4 py-4 text-sm text-ink-muted">No books found</p>
          ) : (
            <ul className="divide-y divide-line">
              {suggestions.map((book, idx) => {
                const isActive = idx === activeIndex;
                const isAvailable = book.availableCopies > 0;
                return (
                  <li
                    key={book.id}
                    id={`${listId}-opt-${idx}`}
                    role="option"
                    aria-selected={isActive}
                  >
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onMouseEnter={() => setActiveIndex(idx)}
                      onClick={() => handleSelectBook(book)}
                      className={`flex w-full items-center gap-3 px-3.5 py-2.5 text-left transition-colors ${
                        isActive ? 'bg-surface-2' : 'hover:bg-surface-2/70'
                      }`}
                    >
                      <BookCover
                        title={book.title}
                        authors={book.authors}
                        coverUrl={book.coverUrl}
                        size="xs"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <p className="truncate font-display text-sm font-bold text-ink">
                            {book.title}
                          </p>
                          {book.mature && (
                            <span className="shrink-0 rounded-sm border border-danger-line bg-danger-bg px-1.5 py-0.5 text-[10px] font-bold leading-none text-danger">
                              18+
                            </span>
                          )}
                        </div>
                        <p className="truncate text-xs text-ink-muted">
                          {book.authors.join(', ') || 'Unknown author'}
                          {book.year ? ` · ${book.year}` : ''}
                        </p>
                      </div>
                      <span
                        className={`shrink-0 rounded-sm border px-2 py-0.5 text-[11px] font-semibold num-tabular ${
                          isAvailable
                            ? 'border-ok-line bg-ok-bg text-ok'
                            : 'border-warn-line bg-warn-bg text-warn'
                        }`}
                      >
                        {isAvailable
                          ? `${book.availableCopies} available`
                          : 'Waitlist'}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
