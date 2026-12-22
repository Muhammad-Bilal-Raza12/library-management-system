import { describe, it, expect } from 'vitest';
import {
  isValidIsbn10,
  isValidIsbn13,
  isbn10ToIsbn13,
  isbn13ToIsbn10,
  normalizeIsbnPair,
} from '../utils/isbn';

describe('ISBN normalization & repair utilities', () => {
  it('restores missing leading zeros in ISBN-10 and recomputes rounded ISBN-13', () => {
    // Real row from goodbooks-10k books_enriched.csv: The Hunger Games (EAN-13 check digit is 1)
    const pair = normalizeIsbnPair('439023483', '9780439023480.0');
    expect(pair.isbn10).toBe('0439023483');
    expect(pair.isbn13).toBe('9780439023481');
    expect(pair.repairedIsbn10).toBe(true);
    expect(pair.recomputedIsbn13).toBe(true);
    expect(isValidIsbn10(pair.isbn10!)).toBe(true);
    expect(isValidIsbn13(pair.isbn13!)).toBe(true);
  });

  it('handles ISBN-10 ending with X check digit and scientific notation ISBN-13', () => {
    // 043942010X is valid ISBN-10? Let's verify using a known real ISBN-10 with X check digit: 080442957X
    expect(isValidIsbn10('080442957X')).toBe(true);
    const pair = normalizeIsbnPair('80442957X', '9.78080442957e+12');
    expect(pair.isbn10).toBe('080442957X');
    expect(pair.isbn13).toBe(isbn10ToIsbn13('080442957X'));
    expect(pair.repairedIsbn10).toBe(true);
    expect(pair.recomputedIsbn13).toBe(true);
  });

  it('derives ISBN-10 when only valid ISBN-13 is present', () => {
    const pair = normalizeIsbnPair('', '9780451524935');
    expect(pair.isbn13).toBe('9780451524935');
    expect(pair.isbn10).toBe(isbn13ToIsbn10('9780451524935'));
    expect(pair.isbn10).toBe('0451524934');
  });

  it('uses deterministic fallback seed only when both ISBNs are missing', () => {
    const pair = normalizeIsbnPair('', '', '12345');
    expect(pair.isbn13).toBe('GB-12345');
    expect(pair.isbn10).toBeNull();
  });
});
