import 'dotenv/config';
import http from 'node:http';
import cors from 'cors';
import express from 'express';
import { Server } from 'socket.io';
import { AnimeProvider } from './animeProvider.js';
import { HARD_MAX_PLAYERS, RoomManager } from './roomManager.js';
import type { RoomPublicSnapshot, RoomSettings } from './types.js';

const PORT = Number(process.env.PORT || 4000);
const MAX_PLAYERS = Number(process.env.MAX_PLAYERS_PER_ROOM || HARD_MAX_PLAYERS);
const SUMMARY_DURATION_MS = 6000;

function parseCorsOrigins(raw?: string): string[] | '*' {
  if (!raw || !raw.trim()) {
    return '*';
  }
  const list = raw
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
  return list.length > 0 ? list : '*';
}

const corsOrigin = parseCorsOrigins(process.env.CORS_ORIGIN);

const app = express();
app.use(cors({ origin: corsOrigin }));
app.use(express.json());

const animeProvider = new AnimeProvider();
const roomManager = new RoomManager(MAX_PLAYERS);
const roomTimers = new Map<string, NodeJS.Timeout>();

app.get('/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'anime-guesser-realtime',
    maxPlayersPerRoom: HARD_MAX_PLAYERS,
    catalogSize: animeProvider.getCatalog().length,
  });
});

const httpServer = http.createServer(app);
const io = new Server(httpServer, {
  cors: {
    origin: corsOrigin,
    methods: ['GET', 'POST'],
  },
});

function clearRoomTimer(code: string): void {
  const existing = roomTimers.get(code);
  if (existing) {
    clearTimeout(existing);
    roomTimers.delete(code);
  }
}

function broadcastRoomState(snapshot: RoomPublicSnapshot): void {
  io.to(snapshot.code).emit('room:state', snapshot);
}

async function startNextRound(code: string): Promise<void> {
  clearRoomTimer(code);
  const room = roomManager.getRoom(code);
  if (!room) return;

  const targetIndex = room.currentRound;
  const baseEntry = room.roundPool[targetIndex];
  if (!baseEntry) {
    return;
  }

  const enriched = await animeProvider.getEnrichedAnime(baseEntry);
  // Verifica che la stanza esista ancora dopo la chiamata asincrona
  if (!roomManager.getRoom(code)) return;

  const snapshot = roomManager.beginRound(code, enriched, Date.now());
  if (!snapshot) return;

  broadcastRoomState(snapshot);

  const roundMs = snapshot.settings.roundTimerSeconds * 1000;
  const timer = setTimeout(() => {
    concludeRound(code);
  }, roundMs);
  roomTimers.set(code, timer);
}

function concludeRound(code: string): void {
  clearRoomTimer(code);
  const summarySnapshot = roomManager.finishRound(code, SUMMARY_DURATION_MS, Date.now());
  if (!summarySnapshot) return;

  broadcastRoomState(summarySnapshot);

  if (summarySnapshot.phase === 'round_summary') {
    const timer = setTimeout(() => {
      void startNextRound(code);
    }, SUMMARY_DURATION_MS);
    roomTimers.set(code, timer);
  }
}

io.on('connection', (socket) => {
  socket.on(
    'room:create',
    (
      payload: { playerName?: string },
      ack?: (res: { ok: boolean; snapshot?: RoomPublicSnapshot; error?: string }) => void
    ) => {
      // Lascia eventuali stanze precedenti
      const previous = roomManager.leaveRoom(socket.id);
      if (previous) {
        socket.leave(previous.code);
        if (previous.snapshot) {
          broadcastRoomState(previous.snapshot);
        } else {
          clearRoomTimer(previous.code);
        }
      }

      const snapshot = roomManager.createRoom(socket.id, payload?.playerName || 'Host');
      socket.join(snapshot.code);
      broadcastRoomState(snapshot);
      ack?.({ ok: true, snapshot });
    }
  );

  socket.on(
    'room:join',
    (
      payload: { code: string; playerName?: string },
      ack?: (res: { ok: boolean; snapshot?: RoomPublicSnapshot; error?: string }) => void
    ) => {
      const result = roomManager.joinRoom(
        payload?.code || '',
        socket.id,
        payload?.playerName || 'Player'
      );

      if (!result.ok) {
        ack?.({ ok: false, error: result.error });
        return;
      }

      socket.join(result.snapshot.code);
      broadcastRoomState(result.snapshot);
      ack?.({ ok: true, snapshot: result.snapshot });
    }
  );

  socket.on('room:leave', () => {
    const left = roomManager.leaveRoom(socket.id);
    if (!left) return;
    socket.leave(left.code);
    if (left.snapshot) {
      broadcastRoomState(left.snapshot);
    } else {
      clearRoomTimer(left.code);
    }
  });

  socket.on(
    'room:update_settings',
    (
      payload: { code: string; settings: Partial<RoomSettings> },
      ack?: (res: { ok: boolean; error?: string }) => void
    ) => {
      const result = roomManager.updateSettings(
        payload?.code || '',
        socket.id,
        payload?.settings || {}
      );
      if (!result.ok) {
        ack?.({ ok: false, error: result.error });
        return;
      }
      broadcastRoomState(result.snapshot);
      ack?.({ ok: true });
    }
  );

  socket.on(
    'match:start',
    async (
      payload: { code: string },
      ack?: (res: { ok: boolean; error?: string }) => void
    ) => {
      const room = roomManager.getRoom(payload?.code || '');
      if (!room) {
        ack?.({ ok: false, error: 'Stanza non trovata.' });
        return;
      }

      const pool = animeProvider.pickRoundPool(room.settings.totalRounds);
      const prepared = roomManager.prepareMatch(room.code, socket.id, pool);
      if (!prepared.ok) {
        ack?.({ ok: false, error: prepared.error });
        return;
      }

      ack?.({ ok: true });
      await startNextRound(room.code);
    }
  );

  socket.on(
    'match:guess',
    (
      payload: { code: string; animeId?: number | null; text?: string },
      ack?: (res: {
        ok: boolean;
        correct?: boolean;
        pointsAwarded?: number;
        error?: string;
      }) => void
    ) => {
      const result = roomManager.submitGuess(
        payload?.code || '',
        socket.id,
        { animeId: payload?.animeId, text: payload?.text },
        Date.now()
      );

      if (!result.ok) {
        ack?.({ ok: false, error: result.error });
        return;
      }

      ack?.({
        ok: true,
        correct: result.correct,
        pointsAwarded: result.pointsAwarded,
      });

      if (result.correct) {
        broadcastRoomState(result.snapshot);
        if (result.allGuessed) {
          concludeRound(result.snapshot.code);
        }
      }
    }
  );

  socket.on('match:return_lobby', (payload: { code: string }) => {
    const code = (payload?.code || '').trim().toUpperCase();
    clearRoomTimer(code);
    const snapshot = roomManager.returnToLobby(code, socket.id);
    if (snapshot) {
      broadcastRoomState(snapshot);
    }
  });

  socket.on('disconnect', () => {
    const left = roomManager.leaveRoom(socket.id);
    if (!left) return;
    if (left.snapshot) {
      broadcastRoomState(left.snapshot);
    } else {
      clearRoomTimer(left.code);
    }
  });
});

httpServer.listen(PORT, () => {
  console.log(`[anime-guesser-realtime] Server Socket.io attivo su http://localhost:${PORT}`);
});
