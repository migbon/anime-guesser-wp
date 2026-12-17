import { describe, expect, it } from 'vitest';
import { getBundledFallbackCatalog } from '../services/catalog';
import { buildAcronym, compactText, normalizeText } from './normalize';
import { buildAnimeIndex, isGuessMatchingAnime, searchAnimeIndex } from './searchAnime';

describe('normalizeText & buildAcronym', () => {
  it('rimuove accenti, maiuscole e caratteri speciali', () => {
    expect(normalizeText('Sōsō no Frieren')).toBe('soso no frieren');
    expect(normalizeText('SPY×FAMILY')).toBe('spy x family');
    expect(normalizeText('Steins;Gate!')).toBe('steins gate');
    expect(compactText('Re:ZERO')).toBe('rezero');
  });

  it('genera acronimi dai titoli multi-parola', () => {
    expect(buildAcronym('Shingeki no Kyojin')).toBe('snk');
    expect(buildAcronym('Attack on Titan')).toBe('aot');
  });
});

describe('searchAnimeIndex', () => {
  const catalog = getBundledFallbackCatalog();
  const index = buildAnimeIndex(catalog);

  it('trova Tensura / Tensei shitara / Reincarnated as a Slime', () => {
    expect(searchAnimeIndex(index, 'Tensura')[0]?.anime.id).toBe(101280);
    expect(searchAnimeIndex(index, 'Tensei shitara Slime')[0]?.anime.id).toBe(101280);
    expect(searchAnimeIndex(index, 'Reborn as a Slime')[0]?.anime.id).toBe(101280);
  });

  it('trova abbreviazioni popolari SnK, AOT, JJK, FMAB', () => {
    expect(searchAnimeIndex(index, 'SnK')[0]?.anime.id).toBe(16498);
    expect(searchAnimeIndex(index, 'aot')[0]?.anime.id).toBe(16498);
    expect(searchAnimeIndex(index, 'JJK')[0]?.anime.id).toBe(113415);
    expect(searchAnimeIndex(index, 'FMAB')[0]?.anime.id).toBe(5114);
  });

  it('tollera piccoli errori di battitura', () => {
    expect(searchAnimeIndex(index, 'Frierne')[0]?.anime.id).toBe(154587);
  });

  it('riconosce il match esatto su qualsiasi titolo o sinonimo', () => {
    const slime = catalog.find((item) => item.id === 101280)!;
    expect(isGuessMatchingAnime('tensura', slime)).toBe(true);
    expect(isGuessMatchingAnime('Tensei Shitara Slime Datta Ken', slime)).toBe(true);
    expect(isGuessMatchingAnime('Naruto', slime)).toBe(false);
  });
});
