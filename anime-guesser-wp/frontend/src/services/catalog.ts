import fallbackJson from '../../../data/anime-fallback.json';
import type { AnimeEntry, WpPluginConfig } from '../types/anime';

interface FallbackPayload {
  items: AnimeEntry[];
}

/**
 * Restituisce subito il catalogo locale bundlato, utile per avvio istantaneo e modalità offline.
 */
export function getBundledFallbackCatalog(): AnimeEntry[] {
  const data = fallbackJson as unknown as FallbackPayload;
  return (data.items ?? []).map((item) => ({
    ...item,
    source: 'local',
  }));
}

/**
 * Carica il catalogo locale dall'endpoint REST o URL JSON di WordPress (se disponibile),
 * ricadendo sempre sul bundle locale se la richiesta fallisce.
 */
export async function loadFallbackCatalog(config: WpPluginConfig): Promise<AnimeEntry[]> {
  const endpoints = [
    config.restBaseUrl ? `${config.restBaseUrl}/catalog` : null,
    config.fallbackDataUrl ?? null,
  ].filter((url): url is string => Boolean(url));

  for (const url of endpoints) {
    try {
      const response = await fetch(url, {
        headers: config.restNonce ? { 'X-WP-Nonce': config.restNonce } : undefined,
      });
      if (!response.ok) {
        continue;
      }
      const payload = (await response.json()) as FallbackPayload;
      if (Array.isArray(payload.items) && payload.items.length > 0) {
        return payload.items.map((item) => ({
          ...item,
          source: 'local',
        }));
      }
    } catch {
      // Fallback silenzioso verso la sorgente successiva
    }
  }

  return getBundledFallbackCatalog();
}

/**
 * Unisce le voci locali (con sinonimi della community) e quelle live da AniList evitando duplicati.
 */
export function mergeAnimeCatalogs(
  localEntries: AnimeEntry[],
  remoteEntries: AnimeEntry[]
): AnimeEntry[] {
  const merged = new Map<number, AnimeEntry>();

  for (const entry of localEntries) {
    merged.set(entry.id, entry);
  }

  for (const remote of remoteEntries) {
    const existing = merged.get(remote.id);
    if (!existing) {
      merged.set(remote.id, remote);
      continue;
    }

    const combinedSynonyms = Array.from(
      new Set([...(existing.synonyms ?? []), ...(remote.synonyms ?? [])])
    );

    merged.set(remote.id, {
      ...remote,
      synonyms: combinedSynonyms,
      themes: existing.themes ?? remote.themes,
      characters:
        remote.characters && remote.characters.length > 0
          ? remote.characters
          : existing.characters,
    });
  }

  return Array.from(merged.values());
}
