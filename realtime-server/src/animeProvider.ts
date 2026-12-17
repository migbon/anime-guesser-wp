import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { ServerAnimeEntry } from './types.js';

const ANILIST_ENDPOINT = 'https://graphql.anilist.co';
const ANIMETHEMES_API = 'https://api.animethemes.moe';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ANIME_BY_ID_QUERY = `
query GetAnimeById($id: Int) {
  Media(id: $id, type: ANIME) {
    id
    coverImage { large medium }
    bannerImage
    characters(sort: [ROLE, FAVOURITES_DESC], perPage: 4) {
      edges {
        role
        node {
          name { full native }
          image { large }
        }
      }
    }
  }
}
`;

export class AnimeProvider {
  private catalog: ServerAnimeEntry[] = [];
  private enrichedCache = new Map<number, ServerAnimeEntry>();

  constructor(customCatalog?: ServerAnimeEntry[]) {
    if (customCatalog && customCatalog.length > 0) {
      this.catalog = customCatalog;
      return;
    }
    this.catalog = this.loadFallbackCatalog();
  }

  private loadFallbackCatalog(): ServerAnimeEntry[] {
    const candidates = [
      path.resolve(__dirname, '../../anime-guesser-wp/data/anime-fallback.json'),
      path.resolve(__dirname, '../../../anime-guesser-wp/data/anime-fallback.json'),
      path.resolve(process.cwd(), '../anime-guesser-wp/data/anime-fallback.json'),
    ];

    for (const candidate of candidates) {
      if (fs.existsSync(candidate)) {
        const raw = fs.readFileSync(candidate, 'utf-8');
        const parsed = JSON.parse(raw) as { items?: ServerAnimeEntry[] };
        if (Array.isArray(parsed.items) && parsed.items.length > 0) {
          return parsed.items;
        }
      }
    }

    throw new Error('Impossibile trovare anime-fallback.json per il realtime server.');
  }

  getCatalog(): ServerAnimeEntry[] {
    return this.catalog;
  }

  pickRoundPool(count: number): ServerAnimeEntry[] {
    const shuffled = [...this.catalog].sort(() => Math.random() - 0.5);
    const pool: ServerAnimeEntry[] = [];
    while (pool.length < count) {
      for (const item of shuffled) {
        pool.push(item);
        if (pool.length >= count) break;
      }
    }
    return pool;
  }

  async getEnrichedAnime(entry: ServerAnimeEntry): Promise<ServerAnimeEntry> {
    const cached = this.enrichedCache.get(entry.id);
    if (cached) {
      return cached;
    }

    let enriched: ServerAnimeEntry = { ...entry };

    try {
      const response = await fetch(ANILIST_ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ query: ANIME_BY_ID_QUERY, variables: { id: entry.id } }),
      });

      if (response.ok) {
        const json = (await response.json()) as {
          data?: {
            Media?: {
              coverImage?: { large?: string | null; medium?: string | null };
              bannerImage?: string | null;
              characters?: {
                edges?: Array<{
                  role?: string;
                  node?: {
                    name?: { full?: string; native?: string | null };
                    image?: { large?: string | null };
                  };
                }>;
              };
            };
          };
        };

        const media = json.data?.Media;
        if (media) {
          enriched = {
            ...enriched,
            coverImage: media.coverImage?.large ?? media.coverImage?.medium ?? enriched.coverImage,
            bannerImage: media.bannerImage ?? enriched.bannerImage,
            characters:
              media.characters?.edges
                ?.map((edge) => ({
                  name: edge.node?.name?.full ?? '',
                  nativeName: edge.node?.name?.native ?? null,
                  role: edge.role ?? 'SUPPORTING',
                  image: edge.node?.image?.large ?? null,
                }))
                .filter((c) => Boolean(c.name)) ?? enriched.characters,
          };
        }
      }
    } catch {
      // Fallback silenzioso sul catalogo locale
    }

    enriched = await this.enrichAudioThemes(enriched);
    this.enrichedCache.set(entry.id, enriched);
    return enriched;
  }

  private async enrichAudioThemes(entry: ServerAnimeEntry): Promise<ServerAnimeEntry> {
    const term = entry.titles.romaji || entry.titles.english;
    if (!term) return entry;

    try {
      const url = new URL(`${ANIMETHEMES_API}/anime`);
      url.searchParams.set('filter[name]', term);
      url.searchParams.set(
        'include',
        'animethemes.song.artists,animethemes.animethemeentries.videos.audio'
      );
      url.searchParams.set('page[size]', '2');

      const response = await fetch(url.toString(), {
        headers: { Accept: 'application/json' },
      });
      if (!response.ok) return entry;

      const payload = (await response.json()) as {
        anime?: Array<{
          animethemes?: Array<{
            type?: string;
            slug?: string;
            song?: { title?: string; artists?: Array<{ name?: string }> };
            animethemeentries?: Array<{
              videos?: Array<{ audio?: { link?: string } }>;
            }>;
          }>;
        }>;
      };

      const rawThemes = payload.anime?.[0]?.animethemes;
      if (!rawThemes || rawThemes.length === 0) {
        return entry;
      }

      const mapTheme = (type: 'OP' | 'ED') =>
        rawThemes
          .filter((t) => t.type === type)
          .map((t) => ({
            slug: t.slug || type,
            title: t.song?.title || 'Titolo sconosciuto',
            artist:
              (t.song?.artists ?? [])
                .map((a) => a.name)
                .filter(Boolean)
                .join(', ') || 'Artista sconosciuto',
            audioUrl: t.animethemeentries?.[0]?.videos?.[0]?.audio?.link ?? null,
          }));

      const openings = mapTheme('OP');
      const endings = mapTheme('ED');

      return {
        ...entry,
        themes: {
          openings: openings.length > 0 ? openings : entry.themes?.openings ?? [],
          endings: endings.length > 0 ? endings : entry.themes?.endings ?? [],
        },
      };
    } catch {
      return entry;
    }
  }
}
