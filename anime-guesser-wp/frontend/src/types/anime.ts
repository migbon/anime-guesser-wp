export type DataSourceMode = 'hybrid' | 'anilist' | 'local';
export type AppSectionMode = 'hub' | 'single' | 'multi';

export interface AnimeTitles {
  english: string | null;
  romaji: string;
  native?: string | null;
}

export interface AnimeCharacter {
  name: string;
  nativeName?: string | null;
  role?: 'MAIN' | 'SUPPORTING' | 'BACKGROUND' | string;
  image?: string | null;
}

export interface AnimeThemeTrack {
  slug: string;
  title: string;
  artist: string;
  audioUrl?: string | null;
}

export interface AnimeThemes {
  openings: AnimeThemeTrack[];
  endings: AnimeThemeTrack[];
}

export interface AnimeEntry {
  id: number;
  malId?: number | null;
  titles: AnimeTitles;
  synonyms: string[];
  year: number | null;
  season?: string | null;
  episodes: number | null;
  format?: string | null;
  studios: string[];
  genres: string[];
  averageScore: number | null;
  coverImage?: string | null;
  bannerImage?: string | null;
  characters?: AnimeCharacter[];
  themes?: AnimeThemes;
  source?: 'local' | 'anilist';
}

export type MatchFieldKind = 'english' | 'romaji' | 'native' | 'synonym';

export interface AnimeSearchResult {
  anime: AnimeEntry;
  score: number;
  matchedValue: string;
  matchedField: MatchFieldKind;
  matchReason: string;
}

export interface WpUserInfo {
  id: number;
  displayName: string;
}

export interface WpPluginConfig {
  version: string;
  defaultMode: AppSectionMode;
  socketServerUrl: string;
  dataSourceMode: DataSourceMode;
  restBaseUrl?: string;
  restNonce?: string;
  fallbackDataUrl?: string;
  pluginUrl?: string;
  wpUser: WpUserInfo | null;
}
