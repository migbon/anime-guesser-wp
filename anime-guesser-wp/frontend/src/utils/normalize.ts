/**
 * Normalizza una stringa per la ricerca intelligente di titoli anime:
 * - Decomposizione Unicode NFD + rimozione accenti/diacritici (es. ō -> o, é -> e)
 * - Gestione simboli comuni nei titoli anime (es. × -> x, ★/☆/・/【】 rimossi)
 * - Rimozione punteggiatura e caratteri speciali
 * - Case-insensitive e collasso degli spazi
 */
export function normalizeText(input: string): string {
  if (!input) {
    return '';
  }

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

/**
 * Versione compatta senza spazi per matchare titoli attaccati (es. "rezero", "steinsgate").
 */
export function compactText(normalizedOrRaw: string): string {
  return normalizeText(normalizedOrRaw).replace(/\s+/g, '');
}

/**
 * Tokenizza una stringa già normalizzata o grezza in parole.
 */
export function tokenizeText(input: string): string[] {
  const normalized = normalizeText(input);
  return normalized ? normalized.split(' ') : [];
}

/**
 * Estrae l'acronimo dalle iniziali delle parole (es. "Shingeki no Kyojin" -> "snk").
 */
export function buildAcronym(input: string): string {
  const tokens = tokenizeText(input);
  if (tokens.length < 2) {
    return '';
  }
  return tokens.map((token) => token[0]).join('');
}

/**
 * Distanza di Levenshtein limitata per tollerare piccoli errori di battitura.
 */
export function levenshteinDistance(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;

  const prev = new Array<number>(b.length + 1);
  const curr = new Array<number>(b.length + 1);

  for (let j = 0; j <= b.length; j++) {
    prev[j] = j;
  }

  for (let i = 1; i <= a.length; i++) {
    curr[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(
        prev[j] + 1,
        curr[j - 1] + 1,
        prev[j - 1] + cost
      );
    }
    for (let j = 0; j <= b.length; j++) {
      prev[j] = curr[j];
    }
  }

  return prev[b.length];
}
