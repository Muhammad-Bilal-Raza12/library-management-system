/**
 * Idempotent importer for goodbooks-10k-extended (`books_enriched.csv`).
 * Dataset credit: Zygmunt Zając (goodbooks-10k) & malcolmosh (goodbooks-10k-extended).
 * License: Creative Commons Attribution-ShareAlike 4.0 International (CC BY-SA 4.0)
 *          http://creativecommons.org/licenses/by-sa/4.0/
 *
 * Usage:
 *   npm --prefix server run db:import-books -- --file /path/to/books_enriched.csv
 *   (Downloads from GitHub automatically if --file is omitted or missing.)
 *   Pass --allow-remote explicitly when targeting a non-localhost DATABASE_URL.
 */
import 'dotenv/config';
import fs from 'fs';
import path from 'path';
import https from 'https';
import { Readable } from 'stream';
import { parse } from 'csv-parse';
import { CopyStatus, PrismaClient } from '@prisma/client';
import { isbn13ToIsbn10, normalizeIsbnPair } from '../src/utils/isbn';
import { classifyMatureBook } from '../src/utils/matureFilter';
import { computeDiversifiedScores } from '../src/utils/ranking';

const CSV_URL =
  'https://raw.githubusercontent.com/malcolmosh/goodbooks-10k/master/books_enriched.csv';

const prisma = new PrismaClient();

function parseArgs(argv: string[]) {
  let filePath: string | null = null;
  let tagsPath: string | null = null;
  let bookTagsPath: string | null = null;
  let allowRemote = false;
  let limit: number | null = null;
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--file' && argv[i + 1]) {
      filePath = argv[++i];
    } else if (arg === '--tags' && argv[i + 1]) {
      tagsPath = argv[++i];
    } else if (arg === '--book-tags' && argv[i + 1]) {
      bookTagsPath = argv[++i];
    } else if (arg === '--allow-remote') {
      allowRemote = true;
    } else if (arg === '--limit' && argv[i + 1]) {
      const n = Number.parseInt(argv[++i], 10);
      if (Number.isFinite(n) && n > 0) limit = n;
    }
  }
  return { filePath, tagsPath, bookTagsPath, allowRemote, limit };
}

async function loadOptionalCommunityTags(
  tagsPath: string | null,
  bookTagsPath: string | null,
): Promise<Map<string, string[]>> {
  const result = new Map<string, string[]>();
  if (!tagsPath || !bookTagsPath || !fs.existsSync(tagsPath) || !fs.existsSync(bookTagsPath)) {
    return result;
  }

  console.log(`Loading optional community tags from ${tagsPath} and ${bookTagsPath} ...`);
  const tagNameById = new Map<string, string>();
  const tagsParser = fs.createReadStream(tagsPath, { encoding: 'utf8' }).pipe(
    parse({ columns: true, bom: true, skip_empty_lines: true }),
  );
  for await (const rec of tagsParser as AsyncIterable<Record<string, string>>) {
    if (rec.tag_id && rec.tag_name) {
      tagNameById.set(rec.tag_id.trim(), rec.tag_name.trim().toLowerCase());
    }
  }

  const btParser = fs.createReadStream(bookTagsPath, { encoding: 'utf8' }).pipe(
    parse({ columns: true, bom: true, skip_empty_lines: true }),
  );
  for await (const rec of btParser as AsyncIterable<Record<string, string>>) {
    const grId = (rec.goodreads_book_id ?? '').trim();
    const tagId = (rec.tag_id ?? '').trim();
    const count = Number.parseInt(rec.count ?? '0', 10);
    if (!grId || !tagId || count < 10) continue; // ignore stray low-count tags
    const name = tagNameById.get(tagId);
    if (!name) continue;
    const list = result.get(grId) ?? [];
    list.push(name);
    result.set(grId, list);
  }
  console.log(`Loaded community tags for ${result.size} books.`);
  return result;
}

function getDbHost(): string {
  const url = process.env.DATABASE_URL ?? '';
  const match = url.match(/@([^:/?]+)/);
  return match ? match[1] : 'unknown';
}

function fnv1aHash(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * Parse Python-style list literal strings like "['Suzanne Collins', 'Other Author']"
 * cleanly without eval(), stripping stray brackets/quotes even on mixed-quote entries.
 */
function parsePythonStringList(raw: string | undefined): string[] {
  if (!raw) return [];
  let trimmed = raw.trim();
  if (!trimmed || trimmed === '[]') return [];

  // Strip outer Python list brackets if present
  if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
    trimmed = trimmed.slice(1, -1).trim();
  }
  if (!trimmed) return [];

  const cleanItem = (s: string) =>
    s
      .replace(/\\'/g, "'")
      .replace(/\\"/g, '"')
      .replace(/\\\\/g, '\\')
      .replace(/^\s*['"[\]]+|['"[\]]+\s*$/g, '')
      .trim();

  // First try JSON.parse when items are double-quoted
  if (trimmed.startsWith('"')) {
    try {
      const arr = JSON.parse(`[${trimmed}]`);
      if (Array.isArray(arr)) {
        return Array.from(new Set(arr.map((x) => cleanItem(String(x))).filter(Boolean)));
      }
    } catch {
      // Fall through to delimiter parser
    }
  }

  // Split by quote-comma-quote boundaries (handles apostrophes inside author names like "O'Brien")
  const parts = trimmed.split(/(?:'|")\s*,\s*(?:'|")/);
  const cleaned = parts
    .flatMap((p) => {
      const c = cleanItem(p);
      return c ? [c] : [];
    });

  return Array.from(new Set(cleaned));
}

const LANGUAGE_MAP: Record<string, string> = {
  eng: 'English',
  'en-US': 'English',
  'en-GB': 'English',
  'en-CA': 'English',
  en: 'English',
  spa: 'Spanish',
  es: 'Spanish',
  fre: 'French',
  fra: 'French',
  fr: 'French',
  ger: 'German',
  deu: 'German',
  de: 'German',
  ita: 'Italian',
  it: 'Italian',
  por: 'Portuguese',
  pt: 'Portuguese',
  rus: 'Russian',
  ru: 'Russian',
  jpn: 'Japanese',
  ja: 'Japanese',
  chi: 'Chinese',
  zho: 'Chinese',
  zh: 'Chinese',
  ara: 'Arabic',
  ar: 'Arabic',
  hin: 'Hindi',
  urd: 'Urdu',
  dut: 'Dutch',
  nld: 'Dutch',
  nl: 'Dutch',
  swe: 'Swedish',
  sv: 'Swedish',
  nor: 'Norwegian',
  dan: 'Danish',
  fin: 'Finnish',
  pol: 'Polish',
  tur: 'Turkish',
  kor: 'Korean',
  ind: 'Indonesian',
  vie: 'Vietnamese',
  gre: 'Greek',
  heb: 'Hebrew',
  per: 'Persian',
  fas: 'Persian',
  cat: 'Catalan',
  fil: 'Filipino',
  rum: 'Romanian',
  cze: 'Czech',
  hun: 'Hungarian',
};

function mapLanguage(code: string | undefined): string {
  const clean = (code ?? '').trim();
  if (!clean || clean === '--') return 'English';
  return LANGUAGE_MAP[clean] ?? LANGUAGE_MAP[clean.toLowerCase()] ?? 'English';
}

interface CategoryDef {
  name: string;
  parent?: string;
  callPrefix: string;
}

const EXTRA_CATEGORIES: CategoryDef[] = [
  { name: 'Fantasy & Sci-Fi', parent: 'Literature', callPrefix: 'PN3433' },
  { name: 'Mystery & Thriller', parent: 'Literature', callPrefix: 'PN3448' },
  { name: 'Young Adult', parent: 'Literature', callPrefix: 'PZ7' },
  { name: 'Romance', parent: 'Literature', callPrefix: 'PS3500' },
  { name: 'Historical Fiction', parent: 'Literature', callPrefix: 'PN3441' },
  { name: 'Comics & Graphic Novels', parent: 'Literature', callPrefix: 'PN6710' },
  { name: 'Children & Middle Grade', parent: 'Literature', callPrefix: 'PZ5' },
  { name: 'Horror & Suspense', parent: 'Literature', callPrefix: 'PS648' },
  { name: 'Nonfiction', callPrefix: 'AC1' },
  { name: 'Biography & Memoir', parent: 'Nonfiction', callPrefix: 'CT104' },
  { name: 'Psychology & Self-Help', parent: 'Nonfiction', callPrefix: 'BF637' },
  { name: 'Art, Music & Culture', parent: 'Nonfiction', callPrefix: 'N5300' },
  { name: 'Religion & Spirituality', parent: 'Philosophy & Economics', callPrefix: 'BL48' },
  { name: 'Travel & Nature', parent: 'Nonfiction', callPrefix: 'G155' },
  { name: 'Business & Leadership', parent: 'Philosophy & Economics', callPrefix: 'HF5386' },
];

const CALL_PREFIX_BY_CATEGORY: Record<string, string> = {
  'Computer Science': 'QA76',
  'Software Engineering': 'QA76.6',
  'Algorithms & Data': 'QA76.9',
  'Systems & Networks': 'TK5105',
  Literature: 'PN45',
  'Classic Fiction': 'PN6014',
  'Contemporary Fiction': 'PS3600',
  'Poetry & Essays': 'PN1031',
  'World Literature': 'PN801',
  History: 'D20',
  'World History': 'D21',
  'South Asian History': 'DS335',
  Science: 'Q162',
  'Physics & Astronomy': 'QC21',
  'Biology & Ecology': 'QH308',
  Mathematics: 'QA37',
  'Philosophy & Economics': 'B72',
  Philosophy: 'B72',
  'Economics & Society': 'HB171',
  ...Object.fromEntries(EXTRA_CATEGORIES.map((c) => [c.name, c.callPrefix])),
};

function mapGenresToCategory(genres: string[]): string {
  const lower = genres.map((g) => g.toLowerCase());
  const has = (...terms: string[]) => lower.some((g) => terms.some((t) => g.includes(t)));

  if (has('graphic-novel', 'comic', 'manga')) return 'Comics & Graphic Novels';
  if (has('computer', 'programming', 'software', 'technology')) return 'Computer Science';
  if (has('poetry', 'essay')) return 'Poetry & Essays';
  if (has('biography', 'memoir', 'autobiography')) return 'Biography & Memoir';
  if (has('business', 'management', 'leadership', 'entrepreneur')) return 'Business & Leadership';
  if (has('psychology', 'self-help', 'personal-development', 'productivity'))
    return 'Psychology & Self-Help';
  if (has('math')) return 'Mathematics';
  if (has('physics', 'astronomy', 'space', 'cosmology')) return 'Physics & Astronomy';
  if (has('biology', 'ecology', 'nature', 'environment')) return 'Biology & Ecology';
  if (has('science')) return 'Science';
  if (has('religion', 'spirituality', 'christian', 'islam', 'buddhis', 'mythology'))
    return 'Religion & Spirituality';
  if (has('philosophy')) return 'Philosophy';
  if (has('economics', 'politics', 'sociology', 'social-science')) return 'Economics & Society';
  if (has('historical-fiction')) return 'Historical Fiction';
  if (has('history', 'war', 'world-war')) return 'World History';
  if (has('travel', 'adventure')) return 'Travel & Nature';
  if (has('art', 'music', 'design', 'film', 'photography', 'cooking', 'cookbook', 'food'))
    return 'Art, Music & Culture';
  if (has('horror', 'paranormal', 'thriller')) return 'Horror & Suspense';
  if (has('mystery', 'crime', 'detective', 'suspense', 'noir')) return 'Mystery & Thriller';
  if (has('fantasy', 'science-fiction', 'sci-fi', 'dystopia', 'urban-fantasy'))
    return 'Fantasy & Sci-Fi';
  if (has('romance', 'chick-lit')) return 'Romance';
  if (has('childrens', 'children', 'middle-grade', 'picture-book', 'juvenile'))
    return 'Children & Middle Grade';
  if (has('young-adult', 'ya', 'teen')) return 'Young Adult';
  if (has('classic', '19th-century', 'literature')) return 'Classic Fiction';
  if (has('non-fiction', 'nonfiction')) return 'Nonfiction';
  if (has('fiction', 'contemporary')) return 'Contemporary Fiction';
  return 'Contemporary Fiction';
}

function makeCallNumber(categoryName: string, authorName: string, title: string, year: number | null): string {
  const prefix = CALL_PREFIX_BY_CATEGORY[categoryName] ?? 'PN6014';
  const authorToken = authorName.trim().split(/\s+/).pop() ?? title;
  const letter = (authorToken.replace(/[^A-Za-z]/g, '')[0] ?? 'A').toUpperCase();
  const num = 100 + (fnv1aHash(`${authorName}|${title}`) % 899);
  return `${prefix}.${letter}${num}${year ? ` ${year}` : ''}`;
}

function resolveCover(rawUrl: string | undefined, isbn13: string): {
  coverUrl: string;
  hasProperCover: boolean;
} {
  const trimmed = (rawUrl ?? '').trim();
  if (
    trimmed &&
    /^https?:\/\//i.test(trimmed) &&
    !trimmed.includes('nophoto') &&
    !trimmed.includes('assets/nophoto')
  ) {
    return {
      coverUrl: trimmed.replace(/^http:\/\//i, 'https://'),
      hasProperCover: true,
    };
  }
  return {
    coverUrl: `https://covers.openlibrary.org/b/isbn/${isbn13}-M.jpg?default=false`,
    hasProperCover: false,
  };
}

function parseOptionalFloat(raw: string | undefined): number | null {
  if (!raw) return null;
  const n = Number.parseFloat(raw.trim());
  return Number.isFinite(n) && n > 0 ? Number(n.toFixed(3)) : null;
}

function parseOptionalInt(raw: string | undefined): number {
  if (!raw) return 0;
  const n = Number.parseFloat(raw.trim());
  return Number.isFinite(n) && n > 0 ? Math.round(n) : 0;
}

function parseYear(raw: string | undefined): number | null {
  if (!raw) return null;
  const num = Number.parseFloat(raw.trim());
  if (!Number.isFinite(num)) return null;
  const year = Math.round(num);
  if (year < 100 || year > 2100) return null;
  return year;
}

function getCsvStream(filePath: string | null): Promise<Readable> {
  if (filePath && fs.existsSync(filePath)) {
    console.log(`Reading local CSV: ${filePath}`);
    return Promise.resolve(fs.createReadStream(filePath, { encoding: 'utf8' }));
  }
  console.log(`Downloading CSV from ${CSV_URL} ...`);
  return new Promise((resolve, reject) => {
    https
      .get(CSV_URL, (res) => {
        if (res.statusCode !== 200) {
          reject(new Error(`Failed to download CSV: HTTP ${res.statusCode}`));
          return;
        }
        res.setEncoding('utf8');
        resolve(res);
      })
      .on('error', reject);
  });
}

interface ParsedRow {
  isbn13: string;
  isbn10: string | null;
  title: string;
  description: string | null;
  year: number | null;
  language: string;
  coverUrl: string;
  hasProperCover: boolean;
  averageRating: number | null;
  ratingsCount: number;
  mature: boolean;
  categoryName: string;
  genres: string | null;
  authors: string[];
  replacementPrice: number;
  callNumber: string;
  copiesCount: number;
  isZeroAvailable: boolean;
}

interface CsvMetadataPatch {
  averageRating: number | null;
  ratingsCount: number;
  hasProperCover: boolean;
  mature: boolean;
}

async function main() {
  const { filePath, tagsPath, bookTagsPath, allowRemote, limit } = parseArgs(process.argv.slice(2));
  const dbHost = getDbHost();
  const isLocal = dbHost === 'localhost' || dbHost === '127.0.0.1' || dbHost === '::1';

  if (!isLocal && !allowRemote) {
    throw new Error(
      `Refusing to run bulk import against non-local host "${dbHost}" without --allow-remote flag.`,
    );
  }

  console.log(`Target database host: ${dbHost}`);

  const communityTagsByGrId = await loadOptionalCommunityTags(tagsPath, bookTagsPath);

  // 1. Ensure top-level & child categories exist idempotently
  const existingCategories = await prisma.category.findMany();
  const categoryIdByName = new Map<string, string>(existingCategories.map((c) => [c.name, c.id]));

  const coreParents = ['Computer Science', 'Literature', 'History', 'Science', 'Philosophy & Economics'];
  for (const name of coreParents) {
    if (!categoryIdByName.has(name)) {
      const created = await prisma.category.upsert({
        where: { name },
        update: {},
        create: { name },
      });
      categoryIdByName.set(name, created.id);
    }
  }

  for (const def of EXTRA_CATEGORIES.filter((d) => !d.parent)) {
    const row = await prisma.category.upsert({
      where: { name: def.name },
      update: {},
      create: { name: def.name },
    });
    categoryIdByName.set(def.name, row.id);
  }

  for (const def of EXTRA_CATEGORIES.filter((d) => d.parent)) {
    const parentId = categoryIdByName.get(def.parent!);
    const row = await prisma.category.upsert({
      where: { name: def.name },
      update: { parentId },
      create: { name: def.name, parentId },
    });
    categoryIdByName.set(def.name, row.id);
  }

  // 2. Preload existing books (keeps all 96 curated books untouched, prevents duplicates by ISBN-13 or ISBN-10)
  const existingBooks = await prisma.book.findMany({
    select: { id: true, isbn: true, isbn10: true, title: true, source: true },
  });
  const seenIsbn13 = new Set<string>();
  const seenIsbn10 = new Set<string>();
  const existingIdByIsbn13 = new Map<string, string>();
  const existingIdByIsbn10 = new Map<string, string>();
  const curatedIds = new Set<string>();

  for (const b of existingBooks) {
    const isbn13Clean = b.isbn.trim().toUpperCase();
    seenIsbn13.add(isbn13Clean);
    existingIdByIsbn13.set(isbn13Clean, b.id);
    if (b.source === 'curated') curatedIds.add(b.id);
    const derived10 = b.isbn10?.trim().toUpperCase() ?? isbn13ToIsbn10(isbn13Clean);
    if (derived10) {
      seenIsbn10.add(derived10);
      existingIdByIsbn10.set(derived10, b.id);
    }
  }

  console.log(`Existing books in DB (preserved untouched): ${existingBooks.length}`);

  // 3. Stream & parse CSV
  const csvStream = await getCsvStream(filePath);
  const parser = csvStream.pipe(
    parse({
      columns: true,
      bom: true,
      relax_quotes: true,
      relax_column_count: true,
      skip_empty_lines: true,
    }),
  );

  let rawRows = 0;
  let repairedIsbn10Count = 0;
  let recomputedIsbn13Count = 0;
  let skippedDuplicates = 0;
  let skippedInvalid = 0;

  const toImport: ParsedRow[] = [];
  const existingPatches = new Map<string, CsvMetadataPatch>();
  const allAuthorNames = new Set<string>();

  for await (const rec of parser as AsyncIterable<Record<string, string>>) {
    rawRows += 1;

    const rawTitle = (rec.title ?? rec.original_title ?? '').trim();
    if (!rawTitle) {
      skippedInvalid += 1;
      continue;
    }

    const seedKey = (rec.goodreads_book_id ?? rec.book_id ?? String(rawRows)).trim();
    const isbnPair = normalizeIsbnPair(rec.isbn, rec.isbn13, seedKey);
    if (isbnPair.repairedIsbn10) repairedIsbn10Count += 1;
    if (isbnPair.recomputedIsbn13) recomputedIsbn13Count += 1;

    const isbn13 = isbnPair.isbn13!;
    const isbn10 = isbnPair.isbn10;
    const genreList = parsePythonStringList(rec.genres).slice(0, 8);
    const grTags = communityTagsByGrId.get(seedKey) ?? [];
    const rawDesc = (rec.description ?? '').trim();
    const coverInfo = resolveCover(rec.image_url, isbn13);
    const averageRating = parseOptionalFloat(rec.average_rating);
    const ratingsCount = parseOptionalInt(rec.ratings_count);
    const matureInfo = classifyMatureBook({
      title: rawTitle,
      originalTitle: rec.original_title,
      genres: genreList,
      tags: grTags,
      description: rawDesc,
    });

    // Duplicate protection across ISBN-13 and ISBN-10 against existing DB & earlier CSV rows
    const existingBookId =
      existingIdByIsbn13.get(isbn13) ?? (isbn10 ? existingIdByIsbn10.get(isbn10) : undefined);

    if (existingBookId) {
      skippedDuplicates += 1;
      // Refresh rating/cover/mature metadata on already-imported goodbooks rows without touching curated content
      if (!curatedIds.has(existingBookId) && !existingPatches.has(existingBookId)) {
        existingPatches.set(existingBookId, {
          averageRating,
          ratingsCount,
          hasProperCover: coverInfo.hasProperCover,
          mature: matureInfo.mature,
        });
      }
      continue;
    }

    if (seenIsbn13.has(isbn13) || (isbn10 && seenIsbn10.has(isbn10))) {
      skippedDuplicates += 1;
      continue;
    }

    if (limit && toImport.length >= limit) continue;

    seenIsbn13.add(isbn13);
    if (isbn10) seenIsbn10.add(isbn10);

    const authors = parsePythonStringList(rec.authors ?? rec.authors_2);
    const finalAuthors = authors.length > 0 ? authors.slice(0, 6) : ['Unknown Author'];
    finalAuthors.forEach((a) => allAuthorNames.add(a));

    const categoryName = mapGenresToCategory(genreList);
    const year = parseYear(rec.original_publication_year);
    const hash = fnv1aHash(isbn13);
    const copiesCount = 1 + (hash % 5); // 1 to 5 copies per book, deterministic across reruns
    const isZeroAvailable = hash % 12 === 0; // ~8.3% zero available copies for reservation testing

    const description = rawDesc ? rawDesc.slice(0, 3500) : null;

    toImport.push({
      isbn13,
      isbn10,
      title: rawTitle.slice(0, 300),
      description,
      year,
      language: mapLanguage(rec.language_code),
      coverUrl: coverInfo.coverUrl,
      hasProperCover: coverInfo.hasProperCover,
      averageRating,
      ratingsCount,
      mature: matureInfo.mature,
      categoryName,
      genres: genreList.length > 0 ? genreList.join(', ') : null,
      authors: finalAuthors,
      replacementPrice: 18 + (hash % 28), // $18–$45
      callNumber: makeCallNumber(categoryName, finalAuthors[0], rawTitle, year),
      copiesCount,
      isZeroAvailable,
    });
  }

  console.log(
    `Parsed ${rawRows} CSV rows -> ${toImport.length} new unique books (${skippedDuplicates} duplicates skipped, ${existingPatches.size} existing books queued for metadata refresh, ${skippedInvalid} invalid skipped, ${repairedIsbn10Count} ISBN-10 leading zeros restored, ${recomputedIsbn13Count} ISBN-13 recomputed).`,
  );

  // 3b. Refresh rating/cover/mature metadata on already-imported goodbooks rows in bulk SQL
  if (existingPatches.size > 0) {
    const entries = Array.from(existingPatches.entries());
    const PATCH_BATCH = 500;
    for (let i = 0; i < entries.length; i += PATCH_BATCH) {
      const slice = entries.slice(i, i + PATCH_BATCH);
      const valuesSql = slice
        .map(([id, patch]) => {
          const safeId = id.replace(/'/g, "''");
          const rating = patch.averageRating === null ? 'NULL::double precision' : `${patch.averageRating}::double precision`;
          const count = `${patch.ratingsCount}::integer`;
          const cover = patch.hasProperCover ? 'true' : 'false';
          const mature = patch.mature ? 'true' : 'false';
          return `('${safeId}', ${rating}, ${count}, ${cover}, ${mature})`;
        })
        .join(', ');
      await prisma.$executeRawUnsafe(`
        UPDATE books AS b
        SET
          average_rating = v.average_rating,
          ratings_count = v.ratings_count,
          has_proper_cover = v.has_proper_cover,
          mature = v.mature
        FROM (VALUES ${valuesSql}) AS v(id, average_rating, ratings_count, has_proper_cover, mature)
        WHERE b.id = v.id
      `);
    }
    console.log(`Updated rating/cover/mature metadata on ${entries.length} existing goodbooks-10k rows.`);
  }

  if (toImport.length > 0) {
    // 4. Upsert/insert authors in batches
    const authorArray = Array.from(allAuthorNames);
    const AUTHOR_BATCH = 1000;
    for (let i = 0; i < authorArray.length; i += AUTHOR_BATCH) {
      await prisma.author.createMany({
        data: authorArray.slice(i, i + AUTHOR_BATCH).map((name) => ({ name: name.slice(0, 200) })),
        skipDuplicates: true,
      });
    }

    const dbAuthors = await prisma.author.findMany({ select: { id: true, name: true } });
    const authorIdByName = new Map(dbAuthors.map((a) => [a.name, a.id]));

    // 5. Insert books, book_authors, and physical copies in batches
    const BOOK_BATCH = 500;
    let insertedBooks = 0;
    let insertedCopies = 0;
    const conditions = ['New', 'Good', 'Good', 'Fair', 'Worn'];

    for (let i = 0; i < toImport.length; i += BOOK_BATCH) {
      const slice = toImport.slice(i, i + BOOK_BATCH);
      const fallbackCatId = categoryIdByName.get('Contemporary Fiction')!;

      const createBooksRes = await prisma.book.createMany({
        data: slice.map((b) => ({
          isbn: b.isbn13,
          isbn10: b.isbn10,
          title: b.title,
          description: b.description,
          year: b.year,
          language: b.language,
          coverUrl: b.coverUrl,
          hasProperCover: b.hasProperCover,
          averageRating: b.averageRating,
          ratingsCount: b.ratingsCount,
          mature: b.mature,
          categoryId: categoryIdByName.get(b.categoryName) ?? fallbackCatId,
          genres: b.genres,
          source: 'goodbooks-10k',
          replacementPrice: b.replacementPrice,
          archived: false,
        })),
        skipDuplicates: true,
      });
      insertedBooks += createBooksRes.count;

      const createdBooks = await prisma.book.findMany({
        where: { isbn: { in: slice.map((b) => b.isbn13) } },
        select: { id: true, isbn: true },
      });
      const bookIdByIsbn = new Map(createdBooks.map((b) => [b.isbn, b.id]));

      const bookAuthorsData: Array<{ bookId: string; authorId: string }> = [];
      const copiesData: Array<{
        bookId: string;
        barcode: string;
        shelfLocation: string;
        condition: string;
        status: CopyStatus;
      }> = [];

      for (const b of slice) {
        const bookId = bookIdByIsbn.get(b.isbn13);
        if (!bookId) continue;

        for (const aName of b.authors) {
          const authorId = authorIdByName.get(aName.slice(0, 200));
          if (authorId) {
            bookAuthorsData.push({ bookId, authorId });
          }
        }

        const hash = fnv1aHash(b.isbn13);
        const barcodeStem = b.isbn13.replace(/[^A-Z0-9]/g, '').slice(-10);
        for (let c = 0; c < b.copiesCount; c += 1) {
          copiesData.push({
            bookId,
            barcode: `GB-${barcodeStem}-${c + 1}`,
            shelfLocation: `${b.callNumber} c.${c + 1}`,
            condition: conditions[(hash + c) % conditions.length],
            status: b.isZeroAvailable ? CopyStatus.on_loan : CopyStatus.available,
          });
        }
      }

      if (bookAuthorsData.length > 0) {
        await prisma.bookAuthor.createMany({
          data: bookAuthorsData,
          skipDuplicates: true,
        });
      }

      if (copiesData.length > 0) {
        const copyRes = await prisma.copy.createMany({
          data: copiesData,
          skipDuplicates: true,
        });
        insertedCopies += copyRes.count;
      }

      if ((i + BOOK_BATCH) % 2000 === 0 || i + BOOK_BATCH >= toImport.length) {
        console.log(
          `Progress: ${Math.min(i + BOOK_BATCH, toImport.length)}/${toImport.length} processed (${insertedBooks} books, ${insertedCopies} copies added)`,
        );
      }
    }
  }

  // 6. Attach real active Loan records from demo accounts to a few zero-copy imported books
  //    so returning and reservation queues can be tested cleanly (idempotent).
  const librarian = await prisma.user.findUnique({
    where: { email: 'nadia.farooq@alderoaklibrary.org' },
    select: { id: true },
  });
  const amina = await prisma.user.findUnique({
    where: { email: 'amina.siddiqui@example.org' },
    select: { id: true },
  });
  const sana = await prisma.user.findUnique({
    where: { email: 'sana.khalid@example.org' },
    select: { id: true },
  });

  if (librarian && amina && sana) {
    const existingDemoGbLoans = await prisma.loan.count({
      where: {
        returnedAt: null,
        copy: { book: { source: 'goodbooks-10k' } },
      },
    });

    if (existingDemoGbLoans === 0) {
      // Find 4 zero-available-copy books with 1 copy (so returning immediately unlocks a hold!)
      const zeroBooks = await prisma.book.findMany({
        where: {
          source: 'goodbooks-10k',
          copies: {
            every: { status: CopyStatus.on_loan },
            some: { status: CopyStatus.on_loan },
          },
        },
        include: { copies: { orderBy: { barcode: 'asc' } } },
        take: 20,
      });

      const pick = zeroBooks.filter((b) => b.copies.length === 1).slice(0, 4);
      const targets = [
        { user: amina, daysAgo: 6, dueIn: 8 },
        { user: amina, daysAgo: 12, dueIn: 2 },
        { user: sana, daysAgo: 4, dueIn: 10 },
        { user: sana, daysAgo: 9, dueIn: 5 },
      ];
      const now = new Date();

      for (let idx = 0; idx < pick.length && idx < targets.length; idx += 1) {
        const copy = pick[idx].copies[0];
        const t = targets[idx];
        const alreadyLoaned = await prisma.loan.findFirst({
          where: { copyId: copy.id, returnedAt: null },
        });
        if (alreadyLoaned) continue;

        const issuedAt = new Date(now.getTime() - t.daysAgo * 86400000);
        const dueAt = new Date(now.getTime() + t.dueIn * 86400000);
        await prisma.loan.create({
          data: {
            copyId: copy.id,
            userId: t.user.id,
            issuedBy: librarian.id,
            issuedAt,
            dueAt,
          },
        });
        console.log(
          `Attached real demo loan: "${pick[idx].title}" (${copy.barcode}) -> ${t.user.id === amina.id ? 'Amina' : 'Sana'}`,
        );
      }
    }
  }

  // 7. Recompute diversified Bayesian qualityScore across ALL books (including the 96 curated books)
  //    and persist mature / hasProperCover on curated books too.
  console.log('Computing quality rankings and mature flags across the full catalog...');
  const allDbBooks = await prisma.book.findMany({
    where: { archived: false },
    select: {
      id: true,
      isbn: true,
      title: true,
      description: true,
      genres: true,
      coverUrl: true,
      source: true,
      averageRating: true,
      ratingsCount: true,
      hasProperCover: true,
      mature: true,
      category: { select: { name: true } },
      bookAuthors: { include: { author: { select: { name: true } } } },
    },
  });

  const curatedCoverUpdates: Array<{ id: string; hasProperCover: boolean; mature: boolean }> = [];
  for (const b of allDbBooks) {
    if (b.source === 'curated') {
      const hasCover = Boolean(b.coverUrl && !b.coverUrl.includes('nophoto'));
      const m = classifyMatureBook({
        title: b.title,
        genres: b.genres ? b.genres.split(',').map((s) => s.trim()) : [],
        description: b.description,
      }).mature;
      b.hasProperCover = hasCover;
      b.mature = m;
      curatedCoverUpdates.push({ id: b.id, hasProperCover: hasCover, mature: m });
    }
  }

  const scoreMap = computeDiversifiedScores(
    allDbBooks.map((b) => ({
      id: b.id,
      isbn: b.isbn,
      title: b.title,
      authors: b.bookAuthors.map((ba) => ba.author.name),
      categoryName: b.category.name,
      source: b.source,
      averageRating: b.averageRating,
      ratingsCount: b.ratingsCount,
      hasProperCover: b.hasProperCover,
      mature: b.mature,
    })),
  );

  // Batch-update quality_score (and curated cover/mature flags)
  const curatedPatchById = new Map(curatedCoverUpdates.map((u) => [u.id, u]));
  const SCORE_BATCH = 500;
  for (let i = 0; i < allDbBooks.length; i += SCORE_BATCH) {
    const slice = allDbBooks.slice(i, i + SCORE_BATCH);
    const valuesSql = slice
      .map((b) => {
        const safeId = b.id.replace(/'/g, "''");
        const score = scoreMap.get(b.id) ?? 0;
        const cp = curatedPatchById.get(b.id);
        const hasCover = cp ? cp.hasProperCover : b.hasProperCover;
        const isMature = cp ? cp.mature : b.mature;
        return `('${safeId}', ${score}::double precision, ${hasCover ? 'true' : 'false'}, ${isMature ? 'true' : 'false'})`;
      })
      .join(', ');
    await prisma.$executeRawUnsafe(`
      UPDATE books AS b
      SET
        quality_score = v.quality_score,
        has_proper_cover = v.has_proper_cover,
        mature = v.mature
      FROM (VALUES ${valuesSql}) AS v(id, quality_score, has_proper_cover, mature)
      WHERE b.id = v.id
    `);
  }

  const [totalBooks, curatedCount, goodbooksCount, totalCopies, zeroAvailCount, matureCount] =
    await Promise.all([
      prisma.book.count(),
      prisma.book.count({ where: { source: 'curated' } }),
      prisma.book.count({ where: { source: 'goodbooks-10k' } }),
      prisma.copy.count(),
      prisma.book.count({
        where: {
          archived: false,
          copies: { none: { status: CopyStatus.available } },
        },
      }),
      prisma.book.count({ where: { mature: true } }),
    ]);

  console.log(
    `Import complete! Total books: ${totalBooks} (${curatedCount} curated, ${goodbooksCount} goodbooks-10k) | Total copies: ${totalCopies} | Zero-available: ${zeroAvailCount} | Flagged 18+: ${matureCount}`,
  );
  console.log(
    'Dataset credit: Zygmunt Zając (goodbooks-10k) & malcolmosh (goodbooks-10k-extended) — CC BY-SA 4.0',
  );
}

main()
  .catch((err) => {
    console.error('Import failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
