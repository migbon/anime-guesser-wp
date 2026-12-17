import type { ServerAnimeEntry } from './types.js';

export function normalizeText(input: string): string {
  if (!input) return '';
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/×/g, ' x ')
    .replace(/['’`]/g, '')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function compactText(input: string): string {
  return normalizeText(input).replace(/\s+/g, '');
}

export function isGuessMatchingServerAnime(
  guess: { animeId?: number | null; text?: string },
  target: ServerAnimeEntry
): boolean {
  if (typeof guess.animeId === 'number' && guess.animeId === target.id) {
    return true;
  }

  if (!guess.text) {
    return false;
  }

  const normGuess = normalizeText(guess.text);
  const compGuess = compactText(guess.text);
  if (!normGuess) {
    return false;
  }

  const accepted = [
    target.titles.english,
    target.titles.romaji,
    target.titles.native,
    ...(target.synonyms ?? []),
  ];

  return accepted.some((title) => {
    if (!title) return false;
    return normalizeText(title) === normGuess || compactText(title) === compGuess;
  });
}
