import type { AnimeEntry } from '../types/anime';
import { normalizeText } from './normalize';

export type ClueStatus = 'exact' | 'close' | 'miss';
export type ClueDirection = 'up' | 'down' | 'equal' | 'unknown';

export interface NumericClueComparison {
  value: number | null;
  status: ClueStatus;
  direction: ClueDirection;
}

export interface ListClueComparison {
  values: string[];
  matchedValues: string[];
  status: ClueStatus;
}

export interface TextClueComparison {
  value: string;
  status: ClueStatus;
}

export interface AniguesserComparisonRow {
  guess: AnimeEntry;
  isWin: boolean;
  year: NumericClueComparison;
  episodes: NumericClueComparison;
  averageScore: NumericClueComparison;
  studios: ListClueComparison;
  genres: ListClueComparison;
  format: TextClueComparison;
}

export function compareNumericClue(
  guessVal: number | null,
  targetVal: number | null,
  closeTolerance: number
): NumericClueComparison {
  if (guessVal === null || targetVal === null) {
    return {
      value: guessVal,
      status: guessVal === targetVal ? 'exact' : 'miss',
      direction: guessVal === targetVal ? 'equal' : 'unknown',
    };
  }

  if (guessVal === targetVal) {
    return { value: guessVal, status: 'exact', direction: 'equal' };
  }

  const diff = Math.abs(guessVal - targetVal);
  return {
    value: guessVal,
    status: diff <= closeTolerance ? 'close' : 'miss',
    direction: targetVal > guessVal ? 'up' : 'down',
  };
}

export function compareListClue(
  guessList: string[],
  targetList: string[]
): ListClueComparison {
  const normGuess = new Map<string, string>();
  for (const item of guessList) {
    const key = normalizeText(item);
    if (key) normGuess.set(key, item);
  }

  const normTarget = new Set<string>();
  for (const item of targetList) {
    const key = normalizeText(item);
    if (key) normTarget.add(key);
  }

  const matchedValues: string[] = [];
  for (const [key, original] of normGuess.entries()) {
    if (normTarget.has(key)) {
      matchedValues.push(original);
    }
  }

  let status: ClueStatus = 'miss';
  if (
    normGuess.size > 0 &&
    normGuess.size === normTarget.size &&
    matchedValues.length === normTarget.size
  ) {
    status = 'exact';
  } else if (matchedValues.length > 0) {
    status = 'close';
  }

  return {
    values: guessList,
    matchedValues,
    status,
  };
}

export function compareAnimeGuess(
  guess: AnimeEntry,
  target: AnimeEntry
): AniguesserComparisonRow {
  const isWin = guess.id === target.id;
  const guessFormat = guess.format || 'TV';
  const targetFormat = target.format || 'TV';

  return {
    guess,
    isWin,
    year: compareNumericClue(guess.year, target.year, 2),
    episodes: compareNumericClue(guess.episodes, target.episodes, 5),
    averageScore: compareNumericClue(guess.averageScore, target.averageScore, 3),
    studios: compareListClue(guess.studios, target.studios),
    genres: compareListClue(guess.genres, target.genres),
    format: {
      value: guessFormat,
      status: normalizeText(guessFormat) === normalizeText(targetFormat) ? 'exact' : 'miss',
    },
  };
}

export function getTodayDateKey(date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Seleziona deterministicamente l'Anime del Giorno in base alla data YYYY-MM-DD.
 */
export function getDailyAnime(catalog: AnimeEntry[], dateKey = getTodayDateKey()): AnimeEntry {
  if (catalog.length === 0) {
    throw new Error('Catalogo vuoto');
  }

  // FNV-1a 32-bit hash sulla stringa data
  let hash = 2166136261;
  for (let i = 0; i < dateKey.length; i++) {
    hash ^= dateKey.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }

  const index = Math.abs(hash >>> 0) % catalog.length;
  return catalog[index];
}

export function pickRandomAnime(catalog: AnimeEntry[], excludeIds: number[] = []): AnimeEntry {
  const excluded = new Set(excludeIds);
  const pool = catalog.filter((item) => !excluded.has(item.id));
  const source = pool.length > 0 ? pool : catalog;
  return source[Math.floor(Math.random() * source.length)];
}
