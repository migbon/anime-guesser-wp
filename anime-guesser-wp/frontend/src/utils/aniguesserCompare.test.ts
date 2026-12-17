import { describe, expect, it } from 'vitest';
import { getBundledFallbackCatalog } from '../services/catalog';
import {
  compareAnimeGuess,
  compareListClue,
  compareNumericClue,
  getDailyAnime,
} from './aniguesserCompare';

describe('aniguesserCompare', () => {
  it('valuta indizi numerici con verde/giallo/rosso e direzione', () => {
    expect(compareNumericClue(2020, 2020, 2)).toEqual({
      value: 2020,
      status: 'exact',
      direction: 'equal',
    });

    expect(compareNumericClue(2018, 2020, 2)).toEqual({
      value: 2018,
      status: 'close',
      direction: 'up',
    });

    expect(compareNumericClue(2024, 2015, 2)).toEqual({
      value: 2024,
      status: 'miss',
      direction: 'down',
    });
  });

  it('valuta liste di generi/studi con exact, close e miss', () => {
    expect(compareListClue(['MAPPA'], ['MAPPA']).status).toBe('exact');
    expect(compareListClue(['Action', 'Comedy'], ['Action', 'Drama']).status).toBe('close');
    expect(compareListClue(['Sports'], ['Horror', 'Sci-Fi']).status).toBe('miss');
  });

  it('confronta due anime completi correttamente', () => {
    const catalog = getBundledFallbackCatalog();
    const jjk = catalog.find((a) => a.id === 113415)!;
    const csm = catalog.find((a) => a.id === 127230)!;

    const row = compareAnimeGuess(jjk, csm);
    expect(row.isWin).toBe(false);
    expect(row.studios.status).toBe('exact'); // Entrambi MAPPA
    expect(row.year.status).toBe('close'); // 2020 vs 2022
    expect(row.year.direction).toBe('up');
    expect(row.genres.status).toBe('close'); // Action, Drama, Supernatural in comune
  });

  it('seleziona lo stesso anime del giorno per la stessa data', () => {
    const catalog = getBundledFallbackCatalog();
    const first = getDailyAnime(catalog, '2026-12-17');
    const second = getDailyAnime(catalog, '2026-12-17');
    expect(first.id).toBe(second.id);
  });
});
