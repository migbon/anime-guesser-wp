export type ClueType = 'images' | 'characters' | 'opening' | 'ending' | 'mix';
export type ResolvedClueKind = 'images' | 'characters' | 'opening' | 'ending';
export type RoomPhase = 'lobby' | 'playing' | 'round_summary' | 'finished';

export interface RoomSettings {
  clueType: ClueType;
  roundTimerSeconds: 10 | 15 | 20 | 30 | 45;
  totalRounds: 5 | 10 | 15 | 20;
}

export interface PlayerPublicState {
  id: string;
  name: string;
  score: number;
  isHost: boolean;
  connected: boolean;
  guessedCurrentRound: boolean;
  lastRoundPoints: number;
}

export interface RoundCluePublicPayload {
  roundNumber: number;
  totalRounds: number;
  clueKind: ResolvedClueKind;
  endsAt: number;
  durationSeconds: number;
  imageUrl?: string | null;
  character?: {
    nameMasked: string;
    role: string;
    imageUrl?: string | null;
  } | null;
  audio?: {
    audioUrl?: string | null;
    slug: string;
    artistHint?: string;
  } | null;
  fallbackHints: {
    year: number | null;
    studios: string[];
    genres: string[];
  };
}

export interface RevealedAnswerPayload {
  id: number;
  titleEnglish: string | null;
  titleRomaji: string;
  coverImage: string | null;
  year: number | null;
  studios: string[];
}

export interface RoundSummaryPayload {
  roundNumber: number;
  totalRounds: number;
  answer: RevealedAnswerPayload;
  leaderboard: PlayerPublicState[];
  nextRoundStartsAt: number | null;
}

export interface RoomPublicSnapshot {
  code: string;
  maxPlayers: number;
  phase: RoomPhase;
  settings: RoomSettings;
  players: PlayerPublicState[];
  currentRound: number;
  clue: RoundCluePublicPayload | null;
  lastSummary: RoundSummaryPayload | null;
}
