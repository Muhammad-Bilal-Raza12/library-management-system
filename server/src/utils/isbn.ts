/**
 * ISBN-10 / ISBN-13 normalization, leading-zero restoration, validation, and conversion utilities.
 */

export function cleanIsbnRaw(raw: string | null | undefined): string {
  if (!raw) return '';
  // Strip spreadsheet/pandas float suffixes like "9780439023480.0" before keeping ISBN digits
  const withoutFloatSuffix = raw.trim().replace(/\.0+$/, '');
  return withoutFloatSuffix.toUpperCase().replace(/[^0-9X]/g, '');
}

export function isValidIsbn10(isbn10: string): boolean {
  if (!/^[0-9]{9}[0-9X]$/.test(isbn10)) return false;
  let sum = 0;
  for (let i = 0; i < 10; i += 1) {
    const ch = isbn10[i];
    const value = ch === 'X' ? 10 : Number(ch);
    sum += value * (10 - i);
  }
  return sum % 11 === 0;
}

export function isValidIsbn13(isbn13: string): boolean {
  if (!/^[0-9]{13}$/.test(isbn13)) return false;
  let sum = 0;
  for (let i = 0; i < 12; i += 1) {
    const digit = Number(isbn13[i]);
    sum += i % 2 === 0 ? digit : digit * 3;
  }
  const check = (10 - (sum % 10)) % 10;
  return check === Number(isbn13[12]);
}

export function isbn10ToIsbn13(isbn10: string): string | null {
  if (!/^[0-9]{9}[0-9X]$/.test(isbn10)) return null;
  const body = `978${isbn10.slice(0, 9)}`;
  let sum = 0;
  for (let i = 0; i < 12; i += 1) {
    const digit = Number(body[i]);
    sum += i % 2 === 0 ? digit : digit * 3;
  }
  const check = (10 - (sum % 10)) % 10;
  return `${body}${check}`;
}

export function isbn13ToIsbn10(isbn13: string): string | null {
  if (!/^978[0-9]{10}$/.test(isbn13)) return null;
  const body = isbn13.slice(3, 12);
  let sum = 0;
  for (let i = 0; i < 9; i += 1) {
    sum += Number(body[i]) * (10 - i);
  }
  const rem = 11 - (sum % 11);
  const check = rem === 10 ? 'X' : rem === 11 ? '0' : String(rem);
  return `${body}${check}`;
}

export interface NormalizedIsbnPair {
  isbn13: string | null;
  isbn10: string | null;
  repairedIsbn10: boolean;
  recomputedIsbn13: boolean;
}

/**
 * Restores missing leading zeros in ISBN-10 (e.g. from CSV numeric exports like "439023483" -> "0439023483")
 * and recalculates ISBN-13 from ISBN-10 when the CSV ISBN-13 lost precision (scientific notation,
 * wrong check digit, missing trailing digits, or empty).
 */
export function normalizeIsbnPair(
  rawIsbn10: string | null | undefined,
  rawIsbn13: string | null | undefined,
  fallbackSeed?: string,
): NormalizedIsbnPair {
  let repairedIsbn10 = false;
  let recomputedIsbn13 = false;

  const cleaned10 = cleanIsbnRaw(rawIsbn10);
  const raw13Str = (rawIsbn13 ?? '').trim();
  const isScientific = /[eE]/.test(raw13Str);
  const cleaned13 = isScientific ? '' : cleanIsbnRaw(raw13Str);

  // Also detect Excel/pandas truncated floats ending in ".0" if digits look short
  let valid10: string | null = null;
  if (cleaned10 && cleaned10.length <= 10) {
    const padded = cleaned10.padStart(10, '0');
    if (isValidIsbn10(padded)) {
      valid10 = padded;
      if (padded !== cleaned10) repairedIsbn10 = true;
    }
  }

  let valid13: string | null = null;
  if (cleaned13 && cleaned13.length === 13 && isValidIsbn13(cleaned13)) {
    valid13 = cleaned13;
  }

  if (valid10 && !valid13) {
    const computed = isbn10ToIsbn13(valid10);
    if (computed) {
      valid13 = computed;
      recomputedIsbn13 = true;
    }
  } else if (valid13 && !valid10) {
    valid10 = isbn13ToIsbn10(valid13);
  } else if (valid10 && valid13 && raw13Str && !valid13.startsWith('979')) {
    // If both exist, prefer matching ISBN-13 computed from valid ISBN-10 when they disagree
    const computed = isbn10ToIsbn13(valid10);
    if (computed && computed !== valid13) {
      valid13 = computed;
      recomputedIsbn13 = true;
    }
  }

  if (!valid13 && fallbackSeed) {
    // Deterministic fallback pseudo-identifier only when CSV completely lacks valid ISBN
    return {
      isbn13: `GB-${fallbackSeed}`,
      isbn10: null,
      repairedIsbn10,
      recomputedIsbn13,
    };
  }

  return {
    isbn13: valid13,
    isbn10: valid10,
    repairedIsbn10,
    recomputedIsbn13,
  };
}
