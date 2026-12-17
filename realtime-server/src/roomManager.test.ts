import { describe, expect, it } from 'vitest';
import { calculateSpeedScore, HARD_MAX_PLAYERS, RoomManager } from './roomManager.js';
import type { ServerAnimeEntry } from './types.js';

const MOCK_ANIME: ServerAnimeEntry = {
  id: 101280,
  titles: {
    english: 'That Time I Got Reincarnated as a Slime',
    romaji: 'Tensei shitara Slime Datta Ken',
    native: '転生したらスライムだった件',
  },
  synonyms: ['Tensura'],
  year: 2018,
  studios: ['8bit'],
  genres: ['Fantasy'],
};

describe('RoomManager', () => {
  it('genera codici ANIME-XXXX e impone il limite rigido di 8 giocatori', () => {
    const manager = new RoomManager(8);
    const created = manager.createRoom('host-1', 'Miguel');

    expect(created.code).toMatch(/^ANIME-[A-Z0-9]{4}$/);
    expect(created.maxPlayers).toBe(HARD_MAX_PLAYERS);

    for (let i = 2; i <= 8; i++) {
      const joined = manager.joinRoom(created.code, `sock-${i}`, `Player ${i}`);
      expect(joined.ok).toBe(true);
    }

    const overflow = manager.joinRoom(created.code, 'sock-9', 'Player 9');
    expect(overflow.ok).toBe(false);
  });

  it('permette solo all’host di aggiornare le impostazioni della lobby', () => {
    const manager = new RoomManager(8);
    const created = manager.createRoom('host-1', 'Host');
    manager.joinRoom(created.code, 'guest-1', 'Guest');

    const denied = manager.updateSettings(created.code, 'guest-1', {
      roundTimerSeconds: 45,
    });
    expect(denied.ok).toBe(false);

    const allowed = manager.updateSettings(created.code, 'host-1', {
      clueType: 'opening',
      roundTimerSeconds: 30,
      totalRounds: 15,
    });
    expect(allowed.ok).toBe(true);
    if (allowed.ok) {
      expect(allowed.snapshot.settings).toEqual({
        clueType: 'opening',
        roundTimerSeconds: 30,
        totalRounds: 15,
      });
    }
  });

  it('calcola il punteggio in base alla velocità di risposta e valida i sinonimi', () => {
    const manager = new RoomManager(8);
    const created = manager.createRoom('host-1', 'Host');
    manager.joinRoom(created.code, 'guest-1', 'Guest');

    const prep = manager.prepareMatch(created.code, 'host-1', [MOCK_ANIME]);
    expect(prep.ok).toBe(true);

    const startMs = 1_000_000;
    manager.beginRound(created.code, MOCK_ANIME, startMs);

    // Host risponde subito dopo 2s su 20s
    const hostGuess = manager.submitGuess(
      created.code,
      'host-1',
      { text: 'Tensura' },
      startMs + 2000
    );
    // Guest risponde dopo 15s su 20s
    const guestGuess = manager.submitGuess(
      created.code,
      'guest-1',
      { animeId: 101280 },
      startMs + 15000
    );

    expect(hostGuess.ok && hostGuess.correct).toBe(true);
    expect(guestGuess.ok && guestGuess.correct).toBe(true);
    if (hostGuess.ok && guestGuess.ok) {
      expect(hostGuess.pointsAwarded).toBeGreaterThan(guestGuess.pointsAwarded);
      expect(guestGuess.allGuessed).toBe(true);
    }

    expect(calculateSpeedScore(20000, 20000)).toBe(1000);
    expect(calculateSpeedScore(0, 20000)).toBe(500);
  });
});
