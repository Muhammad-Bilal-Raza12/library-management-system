import { describe, it, expect } from 'vitest';
import { classifyMatureBook } from '../utils/matureFilter';
import { computeBaseQualityScore, computeDiversifiedScores } from '../utils/ranking';

describe('Mature (18+) classification & catalog quality ranking', () => {
  it('flags explicit erotica and BDSM books', () => {
    expect(
      classifyMatureBook({
        title: 'Fifty Shades of Grey (Fifty Shades, #1)',
        genres: ['romance', 'fiction'],
        description: 'An erotic romance novel featuring BDSM.',
      }).mature,
    ).toBe(true);

    expect(
      classifyMatureBook({
        title: 'Some Novel',
        tags: ['erotica', 'bdsm'],
        description: 'A love story.',
      }).mature,
    ).toBe(true);

    expect(
      classifyMatureBook({
        title: 'Midnight Secrets',
        genres: ['romance'],
        description: 'Intended for mature readers 18+ with explicit sexual content.',
      }).mature,
    ).toBe(true);
  });

  it('does not flag romance, classics, horror, history, or medical books', () => {
    expect(
      classifyMatureBook({
        title: 'Pride and Prejudice',
        genres: ['classics', 'romance', 'fiction'],
        description: 'Elizabeth Bennet navigates marriage and society in Regency England.',
      }).mature,
    ).toBe(false);

    expect(
      classifyMatureBook({
        title: 'The Brothers Karamazov',
        genres: ['classics', 'philosophy', 'fiction'],
        description: 'A passionate exploration of erotic, spiritual, and moral philosophy.',
      }).mature,
    ).toBe(false);

    expect(
      classifyMatureBook({
        title: 'Twelve Years a Slave',
        genres: ['nonfiction', 'history', 'biography'],
        description: 'A harrowing memoir of kidnapping and bondage in 19th-century America.',
      }).mature,
    ).toBe(false);

    expect(
      classifyMatureBook({
        title: 'Dracula',
        genres: ['horror', 'classics', 'fiction'],
        description: 'A gothic horror tale about Count Dracula.',
      }).mature,
    ).toBe(false);

    expect(
      classifyMatureBook({
        title: 'Human Physiology Textbook',
        genres: ['nonfiction', 'science'],
        description: 'Covers cardiovascular, nervous, and reproductive systems in detail.',
      }).mature,
    ).toBe(false);
  });

  it('ranks high-rated high-volume books above tiny-sample 5.0 books and penalizes missing covers', () => {
    const popularGreat = computeBaseQualityScore({
      source: 'goodbooks-10k',
      averageRating: 4.5,
      ratingsCount: 500_000,
      hasProperCover: true,
    });
    const tinyFiveStar = computeBaseQualityScore({
      source: 'goodbooks-10k',
      averageRating: 5.0,
      ratingsCount: 15,
      hasProperCover: true,
    });
    const missingCover = computeBaseQualityScore({
      source: 'goodbooks-10k',
      averageRating: 4.5,
      ratingsCount: 500_000,
      hasProperCover: false,
    });

    expect(popularGreat).toBeGreaterThan(tinyFiveStar);
    expect(popularGreat).toBeGreaterThan(missingCover);
  });

  it('excludes mature books from top diversified front-page slots and mixes curated subjects', () => {
    const scores = computeDiversifiedScores([
      {
        id: 'm1',
        isbn: '9780000000001',
        title: 'Explicit Title',
        authors: ['A'],
        categoryName: 'Romance',
        source: 'goodbooks-10k',
        averageRating: 4.9,
        ratingsCount: 1_000_000,
        hasProperCover: true,
        mature: true,
      },
      {
        id: 'c1',
        isbn: '9780000000002',
        title: 'Designing Data-Intensive Applications',
        authors: ['Martin Kleppmann'],
        categoryName: 'Systems & Networks',
        source: 'curated',
        averageRating: null,
        ratingsCount: 0,
        hasProperCover: true,
        mature: false,
      },
      {
        id: 'g1',
        isbn: '9780000000003',
        title: 'To Kill a Mockingbird',
        authors: ['Harper Lee'],
        categoryName: 'Classic Fiction',
        source: 'goodbooks-10k',
        averageRating: 4.25,
        ratingsCount: 3_000_000,
        hasProperCover: true,
        mature: false,
      },
    ]);

    expect(scores.get('c1')!).toBeGreaterThan(9);
    expect(scores.get('g1')!).toBeGreaterThan(9);
    expect(scores.get('m1')!).toBeLessThan(9);
  });
});
