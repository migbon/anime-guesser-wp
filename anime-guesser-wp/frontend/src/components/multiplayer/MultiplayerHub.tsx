import React, { useEffect, useRef, useState } from 'react';
import { LogIn, PlusCircle, Wifi, WifiOff } from 'lucide-react';
import type { Socket } from 'socket.io-client';
import { createMultiplayerSocket, getInviteRoomCodeFromUrl } from '../../services/socket';
import type { AnimeEntry, AnimeSearchResult, DataSourceMode, WpUserInfo } from '../../types/anime';
import type { RoomPublicSnapshot, RoomSettings } from '../../types/multiplayer';
import { LobbyRoom } from './LobbyRoom';
import { MultiplayerMatch } from './MultiplayerMatch';

interface MultiplayerHubProps {
  socketServerUrl: string;
  wpUser: WpUserInfo | null;
  catalog: AnimeEntry[];
  onCatalogExpand: (merged: AnimeEntry[]) => void;
  dataSourceMode: DataSourceMode;
}

export const MultiplayerHub: React.FC<MultiplayerHubProps> = ({
  socketServerUrl,
  wpUser,
  catalog,
  onCatalogExpand,
  dataSourceMode,
}) => {
  const socketRef = useRef<Socket | null>(null);
  const [socketId, setSocketId] = useState('');
  const [isConnected, setIsConnected] = useState(false);
  const [nickname, setNickname] = useState(() => wpUser?.displayName || 'OtakuPlayer');
  const [joinCode, setJoinCode] = useState(() => getInviteRoomCodeFromUrl());
  const [room, setRoom] = useState<RoomPublicSnapshot | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);

  useEffect(() => {
    const socket = createMultiplayerSocket(socketServerUrl);
    socketRef.current = socket;

    socket.on('connect', () => {
      setIsConnected(true);
      setSocketId(socket.id || '');
      setErrorMsg(null);
    });

    socket.on('disconnect', () => {
      setIsConnected(false);
    });

    socket.on('connect_error', () => {
      setIsConnected(false);
      setErrorMsg(
        `Impossibile connettersi al server realtime (${socketServerUrl}). Avvia realtime-server o verifica l'URL nelle impostazioni WP.`
      );
    });

    socket.on('room:state', (snapshot: RoomPublicSnapshot) => {
      setRoom(snapshot);
    });

    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, [socketServerUrl]);

  const handleCreateRoom = () => {
    const socket = socketRef.current;
    if (!socket || !isConnected) return;
    setIsBusy(true);
    setErrorMsg(null);

    socket.emit(
      'room:create',
      { playerName: nickname },
      (res: { ok: boolean; snapshot?: RoomPublicSnapshot; error?: string }) => {
        setIsBusy(false);
        if (!res.ok) {
          setErrorMsg(res.error || 'Errore creazione stanza');
          return;
        }
        if (res.snapshot) setRoom(res.snapshot);
      }
    );
  };

  const handleJoinRoom = (e: React.FormEvent) => {
    e.preventDefault();
    const socket = socketRef.current;
    if (!socket || !isConnected || !joinCode.trim()) return;
    setIsBusy(true);
    setErrorMsg(null);

    socket.emit(
      'room:join',
      { code: joinCode.trim().toUpperCase(), playerName: nickname },
      (res: { ok: boolean; snapshot?: RoomPublicSnapshot; error?: string }) => {
        setIsBusy(false);
        if (!res.ok) {
          setErrorMsg(res.error || 'Impossibile entrare nella stanza');
          return;
        }
        if (res.snapshot) setRoom(res.snapshot);
      }
    );
  };

  const handleLeaveRoom = () => {
    socketRef.current?.emit('room:leave');
    setRoom(null);
  };

  const handleUpdateSettings = (partial: Partial<RoomSettings>) => {
    if (!room) return;
    socketRef.current?.emit(
      'room:update_settings',
      { code: room.code, settings: partial },
      (res: { ok: boolean; error?: string }) => {
        if (!res.ok && res.error) setErrorMsg(res.error);
      }
    );
  };

  const handleStartMatch = () => {
    if (!room) return;
    socketRef.current?.emit(
      'match:start',
      { code: room.code },
      (res: { ok: boolean; error?: string }) => {
        if (!res.ok && res.error) setErrorMsg(res.error);
      }
    );
  };

  const handleSubmitGuess = (result: AnimeSearchResult) => {
    return new Promise<{
      ok: boolean;
      correct?: boolean;
      pointsAwarded?: number;
      error?: string;
    }>((resolve) => {
      if (!room || !socketRef.current) {
        resolve({ ok: false, error: 'Connessione assente' });
        return;
      }
      socketRef.current.emit(
        'match:guess',
        {
          code: room.code,
          animeId: result.anime.id,
          text: result.anime.titles.english || result.anime.titles.romaji,
        },
        resolve
      );
    });
  };

  const handleReturnToLobby = () => {
    if (!room) return;
    socketRef.current?.emit('match:return_lobby', { code: room.code });
  };

  return (
    <section className="agwp-panel">
      <div className="agwp-mode-topbar" style={{ marginBottom: 14 }}>
        <div>
          <h3 className="agwp-panel-title">Multiplayer Real-Time (Max 8 Giocatori)</h3>
          <p className="agwp-panel-desc" style={{ marginBottom: 0 }}>
            Crea una stanza privata o unisciti con codice/link di invito e sfida gli amici a
            colpi di velocità.
          </p>
        </div>

        <span className={`agwp-pill ${isConnected ? '' : 'is-offline'}`}>
          {isConnected ? (
            <>
              <Wifi size={14} color="#10b981" />
              Server Connesso
            </>
          ) : (
            <>
              <WifiOff size={14} color="#f59e0b" />
              Offline ({socketServerUrl})
            </>
          )}
        </span>
      </div>

      {errorMsg && (
        <div className="agwp-history-pill is-miss" style={{ marginBottom: 14 }}>
          <span>{errorMsg}</span>
        </div>
      )}

      {!room ? (
        <div className="agwp-lobby-grid">
          <div className="agwp-lobby-box">
            <h4 style={{ margin: '0 0 12px' }}>Il tuo Profilo &amp; Nuova Stanza</h4>
            <label className="agwp-field">
              <span>Nickname in partita</span>
              <input
                type="text"
                maxLength={24}
                value={nickname}
                onChange={(e) => setNickname(e.target.value)}
                placeholder="Inserisci il tuo nickname..."
              />
            </label>

            <button
              type="button"
              disabled={!isConnected || isBusy}
              className="agwp-btn agwp-btn-primary"
              style={{ marginTop: 14, width: '100%', justifyContent: 'center' }}
              onClick={handleCreateRoom}
            >
              <PlusCircle size={16} />
              Crea Nuova Stanza (Max 8)
            </button>
          </div>

          <form className="agwp-lobby-box" onSubmit={handleJoinRoom}>
            <h4 style={{ margin: '0 0 12px' }}>Unisciti a una Stanza</h4>
            <label className="agwp-field">
              <span>Codice Stanza (es. ANIME-4F2A)</span>
              <input
                type="text"
                maxLength={12}
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                placeholder="ANIME-XXXX"
              />
            </label>

            <button
              type="submit"
              disabled={!isConnected || isBusy || !joinCode.trim()}
              className="agwp-btn agwp-btn-ghost"
              style={{ marginTop: 14, width: '100%', justifyContent: 'center' }}
            >
              <LogIn size={16} />
              Entra nella Stanza
            </button>
          </form>
        </div>
      ) : room.phase === 'lobby' ? (
        <LobbyRoom
          room={room}
          mySocketId={socketId}
          onUpdateSettings={handleUpdateSettings}
          onStartMatch={handleStartMatch}
          onLeaveRoom={handleLeaveRoom}
        />
      ) : (
        <MultiplayerMatch
          room={room}
          mySocketId={socketId}
          catalog={catalog}
          onCatalogExpand={onCatalogExpand}
          dataSourceMode={dataSourceMode}
          onSubmitGuess={handleSubmitGuess}
          onReturnToLobby={handleReturnToLobby}
          onPlayAgain={handleStartMatch}
        />
      )}
    </section>
  );
};
