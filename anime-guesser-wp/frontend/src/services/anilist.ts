import type { AnimeEntry } from '../types/anime';

const ANILIST_ENDPOINT = 'https://graphql.anilist.co';

const SEARCH_ANIME_QUERY = `
query SearchAnime($search: String, $perPage: Int) {
  Page(page: 1, perPage: $perPage) {
    media(search: $search, type: ANIME, sort: POPULARITY_DESC, isAdult: false) {
      id
      idMal
      title {
        english
        romaji
        native
      }
      synonyms
      season
      seasonYear
      episodes
      format
      genres
      averageScore
      coverImage {
        large
        medium
      }
      bannerImage
      studios(isMain: true) {
        nodes {
          name
        }
      }
      characters(sort: ROLE, perPage: 4) {
        edges {
          role
          node {
            name {
              full
              native
            }
            image {
              large
            }
          }
        }
      }
    }
  }
}
`;

interface AniListMediaNode {
  id: number;
  idMal: number | null;
  title: {
    english: string | null;
    romaji: string;
    native: string | null;
  };
  synonyms?: string[];
  season?: string | null;
  seasonYear?: number | null;
  episodes?: number | null;
  format?: string | null;
  genres?: string[];
  averageScore?: number | null;
  coverImage?: {
    large?: string | null;
    medium?: string | null;
  };
  bannerImage?: string | null;
  studios?: {
    nodes?: Array<{ name: string }>;
  };
  characters?: {
    edges?: Array<{
      role?: string;
      node?: {
        name?: { full?: string; native?: string | null };
        image?: { large?: string | null };
      };
    }>;
  };
}

function mapAniListMedia(media: AniListMediaNode): AnimeEntry {
  return {
    id: media.id,
    malId: media.idMal ?? null,
    titles: {
      english: media.title.english ?? null,
      romaji: media.title.romaji,
      native: media.title.native ?? null,
    },
    synonyms: (media.synonyms ?? []).filter(Boolean),
    year: media.seasonYear ?? null,
    season: media.season ?? null,
    episodes: media.episodes ?? null,
    format: media.format ?? null,
    studios: (media.studios?.nodes ?? []).map((s) => s.name).filter(Boolean),
    genres: media.genres ?? [],
    averageScore: media.averageScore ?? null,
    coverImage: media.coverImage?.large ?? media.coverImage?.medium ?? null,
    bannerImage: media.bannerImage ?? null,
    characters: (media.characters?.edges ?? [])
      .map((edge) => ({
        name: edge.node?.name?.full ?? '',
        nativeName: edge.node?.name?.native ?? null,
        role: edge.role ?? 'SUPPORTING',
        image: edge.node?.image?.large ?? null,
      }))
      .filter((c) => Boolean(c.name)),
    source: 'anilist',
  };
}

/**
 * Interroga AniList GraphQL per arricchire l'autocomplete oltre il catalogo locale.
 */
export async function searchAniListAnime(
  query: string,
  perPage = 10,
  signal?: AbortSignal
): Promise<AnimeEntry[]> {
  const trimmed = query.trim();
  if (trimmed.length < 2) {
    return [];
  }

  const response = await fetch(ANILIST_ENDPOINT, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({
      query: SEARCH_ANIME_QUERY,
      variables: {
        search: trimmed,
        perPage,
      },
    }),
    signal,
  });

  if (!response.ok) {
    throw new Error(`AniList HTTP ${response.status}`);
  }

  const payload = (await response.json()) as {
    data?: { Page?: { media?: AniListMediaNode[] } };
  };

  const mediaList = payload.data?.Page?.media ?? [];
  return mediaList.map(mapAniListMedia);
}

const ANIME_BY_ID_QUERY = `
query GetAnimeById($id: Int) {
  Media(id: $id, type: ANIME) {
    id
    idMal
    title {
      english
      romaji
      native
    }
    synonyms
    season
    seasonYear
    episodes
    format
    genres
    averageScore
    coverImage {
      large
      medium
    }
    bannerImage
    studios(isMain: true) {
      nodes {
        name
      }
    }
    characters(sort: [ROLE, FAVOURITES_DESC], perPage: 6) {
      edges {
        role
        node {
          name {
            full
            native
          }
          image {
            large
          }
        }
      }
    }
  }
}
`;

const detailsCache = new Map<number, AnimeEntry>();

/**
 * Recupera immagini, banner e ritratti dei personaggi da AniList dato l'ID.
 */
export async function fetchAniListAnimeById(
  id: number,
  signal?: AbortSignal
): Promise<AnimeEntry | null> {
  const cached = detailsCache.get(id);
  if (cached) {
    return cached;
  }

  const response = await fetch(ANILIST_ENDPOINT, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({
      query: ANIME_BY_ID_QUERY,
      variables: { id },
    }),
    signal,
  });

  if (!response.ok) {
    throw new Error(`AniList HTTP ${response.status}`);
  }

  const payload = (await response.json()) as {
    data?: { Media?: AniListMediaNode | null };
  };

  if (!payload.data?.Media) {
    return null;
  }

  const mapped = mapAniListMedia(payload.data.Media);
  detailsCache.set(id, mapped);
  return mapped;
}

/**
 * Arricchisce un AnimeEntry locale con cover/banner/personaggi live da AniList preservando i sinonimi locali.
 */
export async function enrichAnimeEntry(
  entry: AnimeEntry,
  allowRemote: boolean,
  signal?: AbortSignal
): Promise<AnimeEntry> {
  if (!allowRemote) {
    return entry;
  }
  if (entry.coverImage && entry.characters?.some((c) => Boolean(c.image))) {
    return entry;
  }

  try {
    const remote = await fetchAniListAnimeById(entry.id, signal);
    if (!remote) {
      return entry;
    }

    return {
      ...remote,
      synonyms: Array.from(new Set([...(entry.synonyms ?? []), ...(remote.synonyms ?? [])])),
      themes: entry.themes ?? remote.themes,
      characters:
        remote.characters && remote.characters.length > 0
          ? remote.characters
          : entry.characters,
    };
  } catch {
    return entry;
  }
}
