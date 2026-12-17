import type { AnimeEntry, AnimeThemeTrack } from '../types/anime';

const ANIMETHEMES_API = 'https://api.animethemes.moe';

interface AnimeThemesApiResponse {
  anime?: Array<{
    name?: string;
    animethemes?: Array<{
      type?: 'OP' | 'ED' | string;
      slug?: string;
      song?: {
        title?: string;
        artists?: Array<{ name?: string }>;
      };
      animethemeentries?: Array<{
        videos?: Array<{
          audio?: {
            link?: string;
          };
        }>;
      }>;
    }>;
  }>;
}

export interface ResolvedThemesResult {
  tracks: AnimeThemeTrack[];
  source: 'animethemes' | 'local';
}

const themesCache = new Map<string, AnimeThemeTrack[]>();

/**
 * Cerca le sigle Opening (OP) o Ending (ED) tramite AnimeThemes API
 * con fallback automatico sui metadati locali dell'anime.
 */
export async function resolveAnimeThemes(
  anime: AnimeEntry,
  themeType: 'OP' | 'ED',
  allowRemote: boolean,
  signal?: AbortSignal
): Promise<ResolvedThemesResult> {
  const localTracks =
    themeType === 'OP'
      ? anime.themes?.openings ?? []
      : anime.themes?.endings ?? [];

  const cacheKey = `${anime.id}:${themeType}`;
  const cached = themesCache.get(cacheKey);
  if (cached && cached.length > 0) {
    return { tracks: cached, source: 'animethemes' };
  }

  if (!allowRemote) {
    return { tracks: localTracks, source: 'local' };
  }

  const searchTerms = [anime.titles.romaji, anime.titles.english].filter(
    (t): t is string => Boolean(t)
  );

  for (const term of searchTerms) {
    try {
      const url = new URL(`${ANIMETHEMES_API}/anime`);
      url.searchParams.set('filter[name]', term);
      url.searchParams.set(
        'include',
        'animethemes.song.artists,animethemes.animethemeentries.videos.audio'
      );
      url.searchParams.set('page[size]', '3');

      const response = await fetch(url.toString(), {
        headers: { Accept: 'application/json' },
        signal,
      });

      if (!response.ok) {
        continue;
      }

      const data = (await response.json()) as AnimeThemesApiResponse;
      const firstMatch = data.anime?.[0];
      if (!firstMatch?.animethemes) {
        continue;
      }

      const tracks: AnimeThemeTrack[] = firstMatch.animethemes
        .filter((theme) => theme.type === themeType)
        .map((theme) => {
          const audioLink =
            theme.animethemeentries?.[0]?.videos?.[0]?.audio?.link ?? null;
          const artistNames = (theme.song?.artists ?? [])
            .map((a) => a.name)
            .filter(Boolean)
            .join(', ');

          return {
            slug: theme.slug || themeType,
            title: theme.song?.title || 'Titolo sconosciuto',
            artist: artistNames || 'Artista sconosciuto',
            audioUrl: audioLink,
          };
        })
        .filter((track) => Boolean(track.audioUrl) || Boolean(track.title));

      if (tracks.length > 0) {
        themesCache.set(cacheKey, tracks);
        return { tracks, source: 'animethemes' };
      }
    } catch (err) {
      if ((err as Error).name === 'AbortError') {
        throw err;
      }
    }
  }

  return { tracks: localTracks, source: 'local' };
}
