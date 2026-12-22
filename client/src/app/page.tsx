'use client';

import React, { useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { motion, useScroll, useTransform } from 'motion/react';
import { ArrowRight, MagnifyingGlass } from '@phosphor-icons/react';
import { apiRequest } from '@/lib/api';
import { LivingBookshelf, ShelfBook, ShelfCategory } from '@/components/ui/LivingBookshelf';
import { HeroOpeningBook } from '@/components/landing/HeroOpeningBook';
import { CollectionStats } from '@/components/landing/CollectionStats';
import { NewArrivalsRow, ArrivalBook } from '@/components/landing/NewArrivalsRow';
import { CategoryMosaic } from '@/components/landing/CategoryMosaic';
import { BorrowingJourney } from '@/components/landing/BorrowingJourney';
import { BorrowingRulesBand } from '@/components/landing/BorrowingRulesBand';
import { AboutVisitSection } from '@/components/landing/AboutVisitSection';
import { MemberOnlineSection } from '@/components/landing/MemberOnlineSection';
import { FaqAccordion } from '@/components/landing/FaqAccordion';
import { SectionDivider } from '@/components/landing/SectionDivider';

interface FullShelfBook extends ShelfBook, ArrivalBook {}

export default function HomePage() {
  const router = useRouter();
  const [query, setQuery] = useState('');
  const heroRef = useRef<HTMLElement>(null);

  const { scrollYProgress: heroScroll } = useScroll({
    target: heroRef,
    offset: ['start start', 'end start'],
  });
  const heroImgY = useTransform(heroScroll, [0, 1], ['0%', '16%']);
  const heroOpacity = useTransform(heroScroll, [0, 0.85], [1, 0.55]);

  const { data: booksRes, isLoading: booksLoading } = useQuery({
    queryKey: ['home', 'shelf-books'],
    queryFn: () => apiRequest<FullShelfBook[]>('/books?limit=28&sort=newest'),
    retry: 1,
    staleTime: 60_000,
  });

  const { data: availableRes, isLoading: availableLoading } = useQuery({
    queryKey: ['home', 'available-count'],
    queryFn: () => apiRequest<Array<{ id: string }>>('/books?available=true&limit=1'),
    retry: 1,
    staleTime: 60_000,
  });

  const { data: meta, isLoading: metaLoading } = useQuery({
    queryKey: ['catalog', 'meta'],
    queryFn: async () =>
      (
        await apiRequest<{
          categories: Array<{
            id: string;
            name: string;
            parentName: string | null;
            bookCount: number;
          }>;
        }>('/books/meta')
      ).data,
    retry: 1,
    staleTime: 5 * 60_000,
  });

  const books = booksRes?.data ?? [];
  const totalTitles = booksRes?.pagination?.total ?? null;
  const availableTitles = availableRes?.pagination?.total ?? null;
  const categoriesWithBooks = (meta?.categories ?? []).filter((c) => c.bookCount > 0);
  const categoryCount = meta ? categoriesWithBooks.length : null;
  const shelfCategories: ShelfCategory[] = categoriesWithBooks
    .slice(0, 8)
    .map((c) => ({ name: c.name, bookCount: c.bookCount }));

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = query.trim();
    router.push(trimmed ? `/catalog?q=${encodeURIComponent(trimmed)}` : '/catalog');
  };

  return (
    <div className="w-full overflow-x-clip">
      {/* 1. Full-screen cinematic reading room hero */}
      <section
        ref={heroRef}
        aria-label="Welcome to Alder and Oak Municipal Library"
        className="relative flex min-h-[calc(100svh-4rem)] w-full flex-col justify-between overflow-hidden bg-bg"
      >
        {/* Parallax night reading room backdrop */}
        <motion.div
          aria-hidden="true"
          style={{ y: heroImgY, opacity: heroOpacity }}
          className="pointer-events-none absolute inset-0 will-change-transform"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/images/hero-reading-room.jpg"
            alt=""
            className="h-full w-full object-cover object-right opacity-75"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#101826] via-[#101826]/78 to-[#101826]/22" />
          <div className="absolute inset-0 bg-gradient-to-t from-[#101826] via-transparent to-[#101826]/60" />
        </motion.div>

        <div className="relative z-10 mx-auto grid w-full max-w-page flex-1 grid-cols-1 items-center gap-10 px-4 pb-12 pt-10 sm:px-6 md:pt-14 lg:grid-cols-12 lg:gap-8 lg:px-8 lg:py-16">
          <div className="lg:col-span-6 xl:col-span-7">
            <motion.p
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
              className="text-sm font-semibold text-primary sm:text-base"
            >
              Main Branch Reading Room and Stacks
            </motion.p>

            <motion.h1
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.65, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
              className="mt-3 font-display text-4xl font-bold leading-[1.06] tracking-tight text-ink sm:text-5xl md:text-6xl lg:text-7xl"
            >
              Find your next book by lamplight
            </motion.h1>

            <motion.p
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 0.16, ease: [0.22, 1, 0.36, 1] }}
              className="mt-5 max-w-xl text-base leading-relaxed text-ink-muted sm:text-lg"
            >
              Search our live municipal catalog, see which copies sit on the shelves tonight, and
              reserve your next read online.
            </motion.p>

            <motion.form
              onSubmit={handleSearch}
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 0.24, ease: [0.22, 1, 0.36, 1] }}
              className="mt-8 w-full max-w-2xl"
            >
              <label htmlFor="home-catalog-search" className="sr-only">
                Title, author or ISBN
              </label>
              <div className="relative flex w-full items-center">
                <MagnifyingGlass
                  className="pointer-events-none absolute left-4 z-10 h-5 w-5 text-ink-muted"
                  weight="regular"
                  aria-hidden="true"
                />
                <input
                  id="home-catalog-search"
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Title, author or ISBN"
                  className="h-14 w-full rounded-md border border-line-strong bg-surface/90 pl-11 pr-24 text-base text-ink placeholder:text-ink-muted backdrop-blur-sm transition-colors duration-150 hover:border-ink focus-visible:border-primary sm:h-16 sm:pl-12 sm:pr-28 sm:text-lg"
                />
                <button
                  type="submit"
                  className="absolute right-1.5 inline-flex h-11 items-center justify-center rounded-sm bg-primary px-4 text-sm font-semibold text-primary-ink transition-colors duration-150 hover:bg-primary-hover sm:right-2 sm:h-12 sm:px-6 sm:text-base"
                >
                  Search
                </button>
              </div>
            </motion.form>

            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55, delay: 0.32, ease: [0.22, 1, 0.36, 1] }}
              className="mt-6 flex flex-wrap items-center gap-4"
            >
              <Link
                href="/register"
                className="inline-flex min-h-[48px] items-center gap-2 rounded-md bg-primary px-6 text-base font-semibold text-primary-ink transition-colors hover:bg-primary-hover"
              >
                Get a library card
                <ArrowRight className="h-4 w-4" weight="bold" aria-hidden="true" />
              </Link>
              <Link
                href="/catalog"
                className="inline-flex min-h-[48px] items-center gap-2 rounded-md border border-line-strong bg-surface/50 px-5 text-base font-semibold text-ink backdrop-blur-sm transition-colors hover:bg-surface"
              >
                Browse catalog
              </Link>
            </motion.div>
          </div>

          <div className="lg:col-span-6 xl:col-span-5">
            <HeroOpeningBook />
          </div>
        </div>

        <SectionDivider fill="#172338" variant="curve" />
      </section>

      {/* 2. Collection count-up numbers */}
      <CollectionStats
        totalTitles={totalTitles}
        availableTitles={availableTitles}
        categoryCount={categoryCount}
        isLoading={booksLoading || availableLoading || metaLoading}
      />

      <div className="bg-surface">
        <SectionDivider fill="#101826" variant="angle" />
      </div>

      {/* 3. New arrivals swipeable tilt row */}
      <NewArrivalsRow books={books.slice(0, 12)} isLoading={booksLoading} />

      <div className="bg-bg">
        <SectionDivider fill="#0b111c" variant="dip" />
      </div>

      {/* 4. Categories mosaic */}
      <CategoryMosaic categories={shelfCategories} isLoading={metaLoading} />

      <div className="bg-bg-deep">
        <SectionDivider fill="#101826" variant="angle" flip />
      </div>

      {/* 5. The living bookshelf, bigger and richer */}
      <section aria-label="Living bookshelf" className="relative w-full bg-bg pt-16 sm:pt-24">
        <div className="mx-auto max-w-page px-4 pb-6 sm:px-6 lg:px-8">
          <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
            <div>
              <p className="text-sm font-semibold text-primary">Interactive stacks</p>
              <h2 className="mt-1 font-display text-3xl font-bold tracking-tight text-ink sm:text-4xl lg:text-5xl">
                The living bookshelf
              </h2>
            </div>
            <p className="max-w-md text-base text-ink-muted">
              Real titles pulled straight from the catalog. Hover, focus, or tap any spine to inspect
              copy availability.
            </p>
          </div>
        </div>

        <LivingBookshelf
          books={books}
          categories={shelfCategories}
          isLoading={booksLoading}
        />
      </section>

      <div className="bg-bg-deep">
        <SectionDivider fill="#172338" variant="curve" />
      </div>

      {/* 6. How borrowing works (scroll-drawing line) */}
      <BorrowingJourney />

      <div className="bg-surface">
        <SectionDivider fill="#101826" variant="angle" />
      </div>

      {/* 7. Borrowing rules (oversized editorial type, not a table) */}
      <BorrowingRulesBand />

      <div className="bg-bg">
        <SectionDivider fill="#0b111c" variant="dip" />
      </div>

      {/* 8. About and visit */}
      <AboutVisitSection />

      <div className="bg-bg-deep">
        <SectionDivider fill="#172338" variant="curve" />
      </div>

      {/* 9. What members can do online */}
      <MemberOnlineSection />

      <div className="bg-surface">
        <SectionDivider fill="#101826" variant="angle" flip />
      </div>

      {/* 10. Common questions accordion */}
      <FaqAccordion />

      <div className="bg-bg">
        <SectionDivider fill="#0b111c" variant="curve" />
      </div>

      {/* 11. Closing atmospheric banner */}
      <section
        aria-label="Join Alder and Oak Municipal Library"
        className="relative overflow-hidden bg-bg-deep py-20 sm:py-28 lg:py-32"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/images/closing-lamp.jpg"
          alt=""
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full object-cover object-right opacity-70"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#0b111c] via-[#0b111c]/88 to-[#0b111c]/35"
        />

        <div className="relative z-10 mx-auto max-w-page px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <p className="text-sm font-semibold text-primary">Your next evening read awaits</p>
            <h2 className="mt-2 font-display text-4xl font-bold leading-tight tracking-tight text-ink sm:text-5xl lg:text-6xl">
              Step into the reading room tonight
            </h2>
            <p className="mt-4 text-lg leading-relaxed text-ink-muted">
              Claim your library card online in under a minute and start reserving from the
              collection immediately.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-4">
              <Link
                href="/register"
                className="inline-flex min-h-[50px] items-center gap-2 rounded-md bg-primary px-7 text-base font-semibold text-primary-ink transition-colors hover:bg-primary-hover"
              >
                Get a library card
                <ArrowRight className="h-4 w-4" weight="bold" aria-hidden="true" />
              </Link>
              <Link
                href="/catalog"
                className="inline-flex min-h-[50px] items-center gap-2 rounded-md border border-line-strong bg-surface/60 px-6 text-base font-semibold text-ink backdrop-blur-sm transition-colors hover:bg-surface"
              >
                Browse catalog
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
