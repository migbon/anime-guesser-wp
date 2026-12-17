import type { AnimeEntry, AnimeSearchResult, MatchFieldKind } from '../types/anime';
import {
  buildAcronym,
  compactText,
  levenshteinDistance,
  normalizeText,
  tokenizeText,
} from './normalize';

interface SearchCandidate {
  value: string;
  field: MatchFieldKind;
  normalized: string;
  compact: string;
  tokens: string[];
  acronym: string;
  fieldWeight: number;
}

export interface IndexedAnime {
  anime: AnimeEntry;
  candidates: SearchCandidate[];
}

const FIELD_WEIGHTS: Record<MatchFieldKind, number> = {
  english: 20,
  romaji: 18,
  synonym: 15,
  native: 12,
};

const FIELD_LABELS: Record<MatchFieldKind, string> = {
  english: 'Inglese',
  romaji: 'Romaji',
  native: 'Giapponese',
  synonym: 'Sinonimo',
};

function createCandidate(value: string, field: MatchFieldKind): SearchCandidate | null {
  const normalized = normalizeText(value);
  if (!normalized) {
    return null;
  }
  return {
    value,
    field,
    normalized,
    compact: normalized.replace(/\s+/g, ''),
    tokens: normalized.split(' '),
    acronym: buildAcronym(normalized),
    fieldWeight: FIELD_WEIGHTS[field],
  };
}

/**
 * Pre-indicizza il catalogo anime per una ricerca istantanea ad ogni keystroke.
 */
export function buildAnimeIndex(entries: AnimeEntry[]): IndexedAnime[] {
  return entries.map((anime) => {
    const candidates: SearchCandidate[] = [];
    const seen = new Set<string>();

    const pushCandidate = (raw: string | null | undefined, field: MatchFieldKind) => {
      if (!raw) return;
      const candidate = createCandidate(raw, field);
      if (!candidate) return;
      const dedupeKey = `${field}:${candidate.normalized}`;
      if (seen.has(dedupeKey)) return;
      seen.add(dedupeKey);
      candidates.push(candidate);
    };

    pushCandidate(anime.titles.english, 'english');
    pushCandidate(anime.titles.romaji, 'romaji');
    pushCandidate(anime.titles.native, 'native');

    for (const synonym of anime.synonyms ?? []) {
      pushCandidate(synonym, 'synonym');
    }

    return { anime, candidates };
  });
}

function scoreCandidate(
  candidate: SearchCandidate,
  queryNorm: string,
  queryCompact: string,
  queryTokens: string[]
): number {
  const { normalized, compact, tokens, acronym, fieldWeight } = candidate;

  // 1. Match esatto (normalizzato o compatto)
  if (normalized === queryNorm || compact === queryCompact) {
    return 1000 + fieldWeight;
  }

  // 2. Match prefisso diretto
  if (normalized.startsWith(queryNorm) || compact.startsWith(queryCompact)) {
    const lengthBonus = Math.max(0, 40 - Math.abs(normalized.length - queryNorm.length));
    return 820 + fieldWeight + lengthBonus;
  }

  // 3. Match acronimo (es. "snk", "aot", "jjk", "fmab")
  if (acronym && queryCompact.length >= 2 && queryCompact.length <= 8) {
    if (acronym === queryCompact) {
      return 790 + fieldWeight;
    }
    if (acronym.startsWith(queryCompact)) {
      return 700 + fieldWeight;
    }
  }

  // 4. Tutti i token della query corrispondono all'inizio di parole nel titolo
  if (queryTokens.length > 0) {
    const allTokensMatchWordStart = queryTokens.every((qToken) =>
      tokens.some((cToken) => cToken.startsWith(qToken))
    );
    if (allTokensMatchWordStart) {
      return 660 + fieldWeight + queryTokens.length * 8;
    }
  }

  // 5. Sottostringa interna (normalizzata o compatta)
  if (normalized.includes(queryNorm) || compact.includes(queryCompact)) {
    return 520 + fieldWeight;
  }

  // 6. Tutti i token presenti come sottostringa in qualsiasi parola
  if (queryTokens.length > 1) {
    const allTokensIncluded = queryTokens.every((qToken) =>
      normalized.includes(qToken)
    );
    if (allTokensIncluded) {
      return 430 + fieldWeight;
    }
  }

  // 7. Tolleranza typo su query di almeno 4 caratteri
  if (queryCompact.length >= 4) {
    const maxDistance = queryCompact.length >= 7 ? 2 : 1;
    const tokenDistances = tokens.map((token) =>
      Math.abs(token.length - queryCompact.length) <= maxDistance
        ? levenshteinDistance(token, queryCompact)
        : Infinity
    );
    const bestTokenDist = Math.min(...tokenDistances);
    if (bestTokenDist <= maxDistance) {
      return 310 + fieldWeight - bestTokenDist * 40;
    }

    if (Math.abs(compact.length - queryCompact.length) <= maxDistance) {
      const fullDist = levenshteinDistance(compact, queryCompact);
      if (fullDist <= maxDistance) {
        return 290 + fieldWeight - fullDist * 40;
      }
    }
  }

  return 0;
}

/**
 * Esegue la ricerca su inglese, romaji, giapponese e sinonimi, restituendo i risultati ordinati per rilevanza.
 */
export function searchAnimeIndex(
  index: IndexedAnime[],
  rawQuery: string,
  limit = 10
): AnimeSearchResult[] {
  const queryNorm = normalizeText(rawQuery);
  const queryCompact = compactText(rawQuery);
  const queryTokens = tokenizeText(rawQuery);

  if (!queryNorm && !queryCompact) {
    return [];
  }

  const results: AnimeSearchResult[] = [];

  for (const item of index) {
    let bestScore = 0;
    let bestCandidate: SearchCandidate | null = null;

    for (const candidate of item.candidates) {
      const score = scoreCandidate(candidate, queryNorm, queryCompact, queryTokens);
      if (score > bestScore) {
        bestScore = score;
        bestCandidate = candidate;
      }
    }

    if (bestScore > 0 && bestCandidate) {
      const reason =
        bestCandidate.field === 'synonym'
          ? `Alias: ${bestCandidate.value}`
          : FIELD_LABELS[bestCandidate.field];

      results.push({
        anime: item.anime,
        score: bestScore,
        matchedValue: bestCandidate.value,
        matchedField: bestCandidate.field,
        matchReason: reason,
      });
    }
  }

  results.sort((a, b) => {
    if (b.score !== a.score) {
      return b.score - a.score;
    }
    return (b.anime.averageScore ?? 0) - (a.anime.averageScore ?? 0);
  });

  return results.slice(0, limit);
}

/**
 * Verifica se un titolo inserito o selezionato corrisponde a un dato AnimeEntry.
 */
export function isGuessMatchingAnime(guessTextOrId: string | number, target: AnimeEntry): boolean {
  if (typeof guessTextOrId === 'number') {
    return guessTextOrId === target.id;
  }

  const guessNorm = normalizeText(guessTextOrId);
  const guessCompact = compactText(guessTextOrId);
  if (!guessNorm) {
    return false;
  }

  const allTargets = [
    target.titles.english,
    target.titles.romaji,
    target.titles.native,
    ...(target.synonyms ?? []),
  ];

  return allTargets.some((title) => {
    if (!title) return false;
    return normalizeText(title) === guessNorm || compactText(title) === guessCompact;
  });
}
