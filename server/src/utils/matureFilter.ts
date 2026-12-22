/**
 * Multi-signal classifier for explicit adult / erotica books ("18+" / mature).
 *
 * Designed for high precision: does NOT flag books solely for being romance,
 * classic literature, horror, thriller, history, philosophy, or medical/health nonfiction.
 * Supports optional community tag lists (when tags.csv / book_tags.csv are supplied to the importer).
 */

const EXPLICIT_ADULT_TAGS = new Set([
  'erotica',
  'erotic',
  'erotic-romance',
  'bdsm',
  'smut',
  'adult-erotica',
  'dark-erotica',
  'paranormal-erotica',
  'sci-fi-erotica',
  'historical-erotica',
  'contemporary-erotica',
  'gay-erotica',
  'lesbian-erotica',
  'mm-erotica',
  'ff-erotica',
  'm-m-erotica',
  'f-f-erotica',
  'menage',
  'menage-a-trois',
  'reverse-harem',
  'explicit',
  'explicit-erotica',
  'explicit-sex',
  'pornography',
  'porn',
  'hentai',
  'nsfw',
  '18-plus',
  '18+',
  'adults-only',
  'adult-only',
]);

// Known explicit erotica titles / series whose descriptions in Goodreads omit explicit tags
const EXPLICIT_TITLE_PATTERNS: RegExp[] = [
  /\berotica\b/i,
  /\bfifty shades(?:\s+of\s+grey|\s+darker|\s+freed|\s+trilogy|\s+duo)?\b/i,
  /\b(?:the claiming of sleeping beauty|beauty's punishment|beauty's release|sleeping beauty box set)\b/i,
  /\bstory of o\b/i,
  /\bstory of the eye\b/i,
  /\bdelta of venus\b/i,
  /\bkama\s*sutra\b/i,
  /\b(?:pornography|hentai|smut)\b/i,
  /\bbdsm\b/i,
  /\bm[eé]nage\b/i,
  /\bgrey\s*\(fifty shades/i,
  /\bclub shadowlands\b/i,
  /\bthe siren\s*\(the original sinners/i,
  /\bbared to you\s*\(crossfire/i,
  /\breflected in you\s*\(crossfire/i,
  /\bentwined with you\s*\(crossfire/i,
  /\bcaptivated by you\s*\(crossfire/i,
  /\bone with you\s*\(crossfire/i,
  /\brelease me\s*\(stark trilogy/i,
  /\bclaim me\s*\(stark trilogy/i,
  /\bcomplete me\s*\(stark trilogy/i,
  /\bbeautiful bastard\b/i,
  /\bbeautiful secret\s*\(beautiful bastard/i,
  /\bbeautiful stranger\s*\(beautiful bastard/i,
  /\bbeautiful player\s*\(beautiful bastard/i,
  /\bthis man\s*\(this man/i,
  /\bbeneath this man\s*\(this man/i,
  /\bhow to make love like a porn star\b/i,
  /\bnight owl\s*\(night owl,\s*#1\)/i,
];

// High-precision multi-word description phrases — avoids single ambiguous words
// like "bondage" (slavery/philosophy), "erotic" (classics/criticism), or "porn" (metaphor).
const EXPLICIT_DESCRIPTION_PATTERNS: RegExp[] = [
  /\berotica\b/i,
  /\berotic\s+(?:romance|novels?|fiction|stories|trilogy|series|thriller|anthology|fantasy|tales?|awakening|encounters?|scenes?|games?|masterpiece|memoir|classic|saga|journey|obsession)\b/i,
  /\bbdsm\b/i,
  /\bsexually explicit\b/i,
  /\bexplicit\s+sex(?:ual)?(?:\s+(?:scenes?|content|acts?|encounters?))?\b/i,
  /\bgraphic\s+sexual\b/i,
  /\bexplicit\s+content\b/i,
  /\bexplicit\s+scenes\b/i,
  /\bfor\s+mature\s+(?:readers|audiences)\b/i,
  /\bintended\s+for\s+(?:mature|adult)\s+(?:readers|audiences)\b/i,
  /\badults?\s+only\b/i,
  /\bmature\s+audiences\s+only\b/i,
  /\b(?:ages?\s+18\+|18\+\s*(?:only|mature|adult|readers?|content|recommended|audience))\b/i,
  /\bnot\s+(?:intended|suitable)\s+for\s+(?:readers\s+under\s+18|minors|children|anyone\s+under\s+18)\b/i,
  /\bm[eé]nage\s+[aà]\s+trois\b/i,
  /\breverse\s+harem\b/i,
  /\bbondage\s+and\s+(?:discipline|domination|submission)\b/i,
  /\bdominant\s+and\s+submissive\b/i,
  /\bsubmissive\s+to\s+(?:a|her|his|the)\s+(?:dominant|master)\b/i,
  /\bsado-?masochis\w*\b/i,
  /\b(?:bdsm|fetish|sex)\s+(?:club|dungeon|slave)\b/i,
  /\bhentai\b/i,
  /\bsmut\b/i,
];

// Explicit safeguard: literary classics or serious nonfiction that may discuss sexuality
// analytically should not be flagged solely by a passing description phrase.
const SAFE_CLASSIC_OR_NONFICTION_EXCLUSIONS: RegExp[] = [
  /^the brothers karamazov$/i,
  /^the four loves$/i,
  /^the art of loving$/i,
  /^of human bondage$/i,
  /^ethics$/i,
  /^twelve years a slave$/i,
  /^the underground railroad$/i,
  /^memoirs of a geisha$/i,
  /^the pelican brief$/i,
  /^i never promised you a rose garden$/i,
  /^death in venice/i,
  /^the postman always rings twice$/i,
  /^the marriage plot$/i,
  /^a widow for one year$/i,
  /^a home at the end of the world$/i,
  /^fortune's rocks$/i,
  /^the monk$/i,
  /^under the skin$/i,
  /^generation kill/i,
  /^the dirt:/i,
  /^the butlerian jihad/i,
  /^the chronicles of thomas covenant/i,
  /^mona lisa overdrive/i,
  /^the garden of eden$/i,
  /^memories of my melancholy whores$/i,
  /^maitreyi$/i,
  /^laughable loves$/i,
  /^lies women believe/i,
  /^the year of the flood/i,
  /^the viscount who loved me/i,
  /^sex, drugs, and cocoa puffs/i,
  /^worlds' end \(the sandman/i,
  /^you'll grow out of it$/i,
  /^forever \. \. \.$/i,
  /^lady chatterley's lover$/i,
  /^tropic of capricorn$/i,
];

export interface MatureClassificationInput {
  title: string;
  originalTitle?: string | null;
  genres?: string[];
  tags?: string[];
  description?: string | null;
}

export interface MatureClassificationResult {
  mature: boolean;
  reasons: string[];
}

export function classifyMatureBook(
  input: MatureClassificationInput,
): MatureClassificationResult {
  const titleClean = (input.title ?? '').trim();
  const originalClean = (input.originalTitle ?? '').trim();
  const reasons: string[] = [];

  if (
    SAFE_CLASSIC_OR_NONFICTION_EXCLUSIONS.some(
      (re) => re.test(titleClean) || (originalClean && re.test(originalClean)),
    )
  ) {
    return { mature: false, reasons: [] };
  }

  // 1. Explicit genres / community tags
  const allTags = [...(input.genres ?? []), ...(input.tags ?? [])]
    .map((t) => t.trim().toLowerCase().replace(/\s+/g, '-'))
    .filter(Boolean);
  for (const tag of allTags) {
    if (EXPLICIT_ADULT_TAGS.has(tag)) {
      reasons.push(`tag:${tag}`);
    }
  }

  // 2. Explicit title patterns
  const combinedTitle = `${titleClean} ${originalClean}`.trim();
  for (const re of EXPLICIT_TITLE_PATTERNS) {
    if (re.test(combinedTitle)) {
      reasons.push(`title:${re.source.slice(0, 32)}`);
      break;
    }
  }

  // 3. Explicit multi-word description phrases
  const desc = (input.description ?? '').trim();
  if (desc) {
    // Only scan description if the book isn't purely juvenile/children/medical/textbook nonfiction
    const lowerGenres = (input.genres ?? []).map((g) => g.toLowerCase());
    const isMedicalOrSciNonfiction =
      lowerGenres.includes('nonfiction') &&
      (lowerGenres.includes('science') ||
        lowerGenres.includes('history') ||
        lowerGenres.includes('philosophy') ||
        lowerGenres.includes('religion') ||
        lowerGenres.includes('psychology') ||
        lowerGenres.includes('business'));

    if (!isMedicalOrSciNonfiction) {
      for (const re of EXPLICIT_DESCRIPTION_PATTERNS) {
        if (re.test(desc)) {
          reasons.push(`desc:${re.source.slice(0, 32)}`);
          break;
        }
      }
    }
  }

  return {
    mature: reasons.length > 0,
    reasons: Array.from(new Set(reasons)),
  };
}
