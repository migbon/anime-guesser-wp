import crypto from 'node:crypto';
import { isGuessMatchingServerAnime } from './normalize.js';
import type {
  ClueType,
  PlayerPublicState,
  ResolvedClueKind,
  RoomPhase,
  RoomPublicSnapshot,
  RoomSettings,
  RoundCluePublicPayload,
  RoundSummaryPayload,
  ServerAnimeEntry,
} from './types.js';

export const HARD_MAX_PLAYERS = 8;
const ALLOWED_TIMERS = new Set([10, 15, 20, 30, 45]);
const ALLOWED_ROUNDS = new Set([5, 10, 15, 20]);
const ALLOWED_CLUES = new Set<ClueType>(['images', 'characters', 'opening', 'ending', 'mix']);
const CODE_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

export interface InternalPlayer extends PlayerPublicState {}

export interface InternalRoom {
  code: string;
  maxPlayers: number;
  phase: RoomPhase;
  settings: RoomSettings;
  players: Map<string, InternalPlayer>;
  currentRound: number;
  roundPool: ServerAnimeEntry[];
  currentTarget: ServerAnimeEntry | null;
  roundStartedAt: number;
  roundEndsAt: number;
  clue: RoundCluePublicPayload | null;
  lastSummary: RoundSummaryPayload | null;
}

export function calculateSpeedScore(remainingMs: number, totalMs: number): number {
  if (totalMs <= 0) return 500;
  const ratio = Math.max(0, Math.min(1, remainingMs / totalMs));
  return 500 + Math.round(500 * ratio);
}

function maskCharacterName(name: string): string {
  return name
    .split(' ')
    .filter(Boolean)
    .map((part) => `${part[0]}.`)
    .join(' ');
}

export function resolveClueKindForRound(clueType: ClueType): ResolvedClueKind {
  if (clueType !== 'mix') {
    return clueType;
  }
  const pool: ResolvedClueKind[] = ['images', 'characters', 'opening', 'ending'];
  return pool[Math.floor(Math.random() * pool.length)];
}

export function buildPublicClue(
  entry: ServerAnimeEntry,
  roundNumber: number,
  totalRounds: number,
  clueKind: ResolvedClueKind,
  endsAt: number,
  durationSeconds: number
): RoundCluePublicPayload {
  const firstChar = entry.characters?.[0] ?? null;
  const firstOp = entry.themes?.openings?.[0] ?? null;
  const firstEd = entry.themes?.endings?.[0] ?? null;

  return {
    roundNumber,
    totalRounds,
    clueKind,
    endsAt,
    durationSeconds,
    imageUrl: clueKind === 'images' ? entry.bannerImage || entry.coverImage || null : null,
    character:
      clueKind === 'characters' && firstChar
        ? {
            nameMasked: maskCharacterName(firstChar.name),
            role: firstChar.role || 'MAIN',
            imageUrl: firstChar.image || null,
          }
        : null,
    audio:
      clueKind === 'opening' && firstOp
        ? {
            audioUrl: firstOp.audioUrl ?? null,
            slug: firstOp.slug,
            artistHint: firstOp.artist,
          }
        : clueKind === 'ending' && firstEd
          ? {
              audioUrl: firstEd.audioUrl ?? null,
              slug: firstEd.slug,
              artistHint: firstEd.artist,
            }
          : null,
    fallbackHints: {
      year: entry.year,
      studios: entry.studios.slice(0, 2),
      genres: entry.genres.slice(0, 3),
    },
  };
}

export class RoomManager {
  private rooms = new Map<string, InternalRoom>();
  private readonly maxPlayers: number;

  constructor(configuredMaxPlayers = HARD_MAX_PLAYERS) {
    this.maxPlayers = Math.min(HARD_MAX_PLAYERS, Math.max(2, configuredMaxPlayers));
  }

  private generateCode(): string {
    for (let attempt = 0; attempt < 20; attempt++) {
      let suffix = '';
      for (let i = 0; i < 4; i++) {
        const idx = crypto.randomInt(0, CODE_ALPHABET.length);
        suffix += CODE_ALPHABET[idx];
      }
      const code = `ANIME-${suffix}`;
      if (!this.rooms.has(code)) {
        return code;
      }
    }
    throw new Error('Impossibile generare un codice stanza univoco.');
  }

  createRoom(socketId: string, playerName: string): RoomPublicSnapshot {
    const code = this.generateCode();
    const cleanName = playerName.trim().slice(0, 24) || 'Host';

    const room: InternalRoom = {
      code,
      maxPlayers: this.maxPlayers,
      phase: 'lobby',
      settings: {
        clueType: 'mix',
        roundTimerSeconds: 20,
        totalRounds: 10,
      },
      players: new Map([
        [
          socketId,
          {
            id: socketId,
            name: cleanName,
            score: 0,
            isHost: true,
            connected: true,
            guessedCurrentRound: false,
            lastRoundPoints: 0,
          },
        ],
      ]),
      currentRound: 0,
      roundPool: [],
      currentTarget: null,
      roundStartedAt: 0,
      roundEndsAt: 0,
      clue: null,
      lastSummary: null,
    };

    this.rooms.set(code, room);
    return this.toSnapshot(room);
  }

  joinRoom(
    rawCode: string,
    socketId: string,
    playerName: string
  ): { ok: true; snapshot: RoomPublicSnapshot } | { ok: false; error: string } {
    const code = rawCode.trim().toUpperCase();
    const room = this.rooms.get(code);
    if (!room) {
      return { ok: false, error: `Stanza ${code} non trovata.` };
    }

    if (room.players.has(socketId)) {
      return { ok: true, snapshot: this.toSnapshot(room) };
    }

    if (room.players.size >= room.maxPlayers) {
      return {
        ok: false,
        error: `La stanza è piena (limite massimo ${room.maxPlayers} giocatori).`,
      };
    }

    const cleanName = playerName.trim().slice(0, 24) || `Player ${room.players.size + 1}`;
    room.players.set(socketId, {
      id: socketId,
      name: cleanName,
      score: 0,
      isHost: false,
      connected: true,
      guessedCurrentRound: false,
      lastRoundPoints: 0,
    });

    return { ok: true, snapshot: this.toSnapshot(room) };
  }

  leaveRoom(socketId: string): { code: string; snapshot: RoomPublicSnapshot | null } | null {
    for (const room of this.rooms.values()) {
      const leaving = room.players.get(socketId);
      if (!leaving) continue;

      room.players.delete(socketId);

      if (room.players.size === 0) {
        this.rooms.delete(room.code);
        return { code: room.code, snapshot: null };
      }

      if (leaving.isHost) {
        const nextHost = room.players.values().next().value;
        if (nextHost) {
          nextHost.isHost = true;
        }
      }

      return { code: room.code, snapshot: this.toSnapshot(room) };
    }

    return null;
  }

  updateSettings(
    rawCode: string,
    socketId: string,
    partial: Partial<RoomSettings>
  ): { ok: true; snapshot: RoomPublicSnapshot } | { ok: false; error: string } {
    const room = this.rooms.get(rawCode.trim().toUpperCase());
    if (!room) {
      return { ok: false, error: 'Stanza non trovata.' };
    }
    const player = room.players.get(socketId);
    if (!player?.isHost) {
      return { ok: false, error: 'Solo l’host può modificare le impostazioni.' };
    }
    if (room.phase !== 'lobby') {
      return { ok: false, error: 'Impossibile cambiare impostazioni a partita avviata.' };
    }

    if (partial.clueType && ALLOWED_CLUES.has(partial.clueType)) {
      room.settings.clueType = partial.clueType;
    }
    if (partial.roundTimerSeconds && ALLOWED_TIMERS.has(partial.roundTimerSeconds)) {
      room.settings.roundTimerSeconds = partial.roundTimerSeconds;
    }
    if (partial.totalRounds && ALLOWED_ROUNDS.has(partial.totalRounds)) {
      room.settings.totalRounds = partial.totalRounds;
    }

    return { ok: true, snapshot: this.toSnapshot(room) };
  }

  prepareMatch(
    rawCode: string,
    socketId: string,
    pool: ServerAnimeEntry[]
  ): { ok: true; room: InternalRoom } | { ok: false; error: string } {
    const room = this.rooms.get(rawCode.trim().toUpperCase());
    if (!room) return { ok: false, error: 'Stanza non trovata.' };
    if (!room.players.get(socketId)?.isHost) {
      return { ok: false, error: 'Solo l’host può avviare la partita.' };
    }
    if (room.phase !== 'lobby' && room.phase !== 'finished') {
      return { ok: false, error: 'Partita già in corso.' };
    }

    room.currentRound = 0;
    room.roundPool = pool.slice(0, room.settings.totalRounds);
    room.lastSummary = null;
    for (const player of room.players.values()) {
      player.score = 0;
      player.guessedCurrentRound = false;
      player.lastRoundPoints = 0;
    }

    return { ok: true, room };
  }

  beginRound(
    code: string,
    enrichedTarget: ServerAnimeEntry,
    nowMs = Date.now()
  ): RoomPublicSnapshot | null {
    const room = this.rooms.get(code);
    if (!room) return null;

    room.currentRound += 1;
    room.phase = 'playing';
    room.currentTarget = enrichedTarget;
    room.roundStartedAt = nowMs;
    room.roundEndsAt = nowMs + room.settings.roundTimerSeconds * 1000;

    for (const player of room.players.values()) {
      player.guessedCurrentRound = false;
      player.lastRoundPoints = 0;
    }

    const resolvedKind = resolveClueKindForRound(room.settings.clueType);
    room.clue = buildPublicClue(
      enrichedTarget,
      room.currentRound,
      room.settings.totalRounds,
      resolvedKind,
      room.roundEndsAt,
      room.settings.roundTimerSeconds
    );

    return this.toSnapshot(room);
  }

  submitGuess(
    rawCode: string,
    socketId: string,
    guess: { animeId?: number | null; text?: string },
    nowMs = Date.now()
  ):
    | {
        ok: true;
        correct: boolean;
        pointsAwarded: number;
        allGuessed: boolean;
        snapshot: RoomPublicSnapshot;
      }
    | { ok: false; error: string } {
    const room = this.rooms.get(rawCode.trim().toUpperCase());
    if (!room || room.phase !== 'playing' || !room.currentTarget) {
      return { ok: false, error: 'Nessun round attivo in questa stanza.' };
    }

    const player = room.players.get(socketId);
    if (!player) {
      return { ok: false, error: 'Giocatore non presente nella stanza.' };
    }

    if (player.guessedCurrentRound) {
      return { ok: false, error: 'Hai già indovinato questo round.' };
    }

    const correct = isGuessMatchingServerAnime(guess, room.currentTarget);
    let pointsAwarded = 0;

    if (correct) {
      const totalMs = room.settings.roundTimerSeconds * 1000;
      const remainingMs = Math.max(0, room.roundEndsAt - nowMs);
      pointsAwarded = calculateSpeedScore(remainingMs, totalMs);
      player.score += pointsAwarded;
      player.lastRoundPoints = pointsAwarded;
      player.guessedCurrentRound = true;
    }

    const allGuessed = Array.from(room.players.values()).every((p) => p.guessedCurrentRound);

    return {
      ok: true,
      correct,
      pointsAwarded,
      allGuessed,
      snapshot: this.toSnapshot(room),
    };
  }

  finishRound(code: string, summaryDelayMs = 6000, nowMs = Date.now()): RoomPublicSnapshot | null {
    const room = this.rooms.get(code);
    if (!room || !room.currentTarget) return null;

    const isLastRound = room.currentRound >= room.settings.totalRounds;
    room.phase = isLastRound ? 'finished' : 'round_summary';

    const leaderboard = this.getSortedPlayers(room);
    room.lastSummary = {
      roundNumber: room.currentRound,
      totalRounds: room.settings.totalRounds,
      answer: {
        id: room.currentTarget.id,
        titleEnglish: room.currentTarget.titles.english,
        titleRomaji: room.currentTarget.titles.romaji,
        coverImage: room.currentTarget.coverImage ?? null,
        year: room.currentTarget.year,
        studios: room.currentTarget.studios,
      },
      leaderboard,
      nextRoundStartsAt: isLastRound ? null : nowMs + summaryDelayMs,
    };
    room.clue = null;

    return this.toSnapshot(room);
  }

  returnToLobby(rawCode: string, socketId: string): RoomPublicSnapshot | null {
    const room = this.rooms.get(rawCode.trim().toUpperCase());
    if (!room) return null;
    if (!room.players.get(socketId)?.isHost) return null;

    room.phase = 'lobby';
    room.currentRound = 0;
    room.currentTarget = null;
    room.clue = null;
    room.lastSummary = null;
    for (const player of room.players.values()) {
      player.score = 0;
      player.guessedCurrentRound = false;
      player.lastRoundPoints = 0;
    }
    return this.toSnapshot(room);
  }

  getRoom(code: string): InternalRoom | undefined {
    return this.rooms.get(code.trim().toUpperCase());
  }

  private getSortedPlayers(room: InternalRoom): PlayerPublicState[] {
    return Array.from(room.players.values())
      .map((p) => ({ ...p }))
      .sort((a, b) => {
        if (b.score !== a.score) return b.score - a.score;
        if (a.isHost !== b.isHost) return a.isHost ? -1 : 1;
        return a.name.localeCompare(b.name);
      });
  }

  toSnapshot(room: InternalRoom): RoomPublicSnapshot {
    return {
      code: room.code,
      maxPlayers: room.maxPlayers,
      phase: room.phase,
      settings: { ...room.settings },
      players: this.getSortedPlayers(room),
      currentRound: room.currentRound,
      clue: room.clue,
      lastSummary: room.lastSummary,
    };
  }
}
