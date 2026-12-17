import React, { useState } from 'react';
import { Check, Copy, Crown, LogOut, Play, Settings2, Users } from 'lucide-react';
import { buildInviteLink } from '../../services/socket';
import type { ClueType, RoomPublicSnapshot, RoomSettings } from '../../types/multiplayer';

interface LobbyRoomProps {
  room: RoomPublicSnapshot;
  mySocketId: string;
  onUpdateSettings: (partial: Partial<RoomSettings>) => void;
  onStartMatch: () => void;
  onLeaveRoom: () => void;
}

const CLUE_OPTIONS: Array<{ value: ClueType; label: string }> = [
  { value: 'mix', label: 'Mix Casuale (Tutti)' },
  { value: 'images', label: 'Immagini (Scena/Poster)' },
  { value: 'characters', label: 'Personaggi' },
  { value: 'opening', label: 'Opening (Audio)' },
  { value: 'ending', label: 'Ending (Audio)' },
];

const TIMER_OPTIONS: Array<RoomSettings['roundTimerSeconds']> = [10, 15, 20, 30, 45];
const ROUND_OPTIONS: Array<RoomSettings['totalRounds']> = [5, 10, 15, 20];

export const LobbyRoom: React.FC<LobbyRoomProps> = ({
  room,
  mySocketId,
  onUpdateSettings,
  onStartMatch,
  onLeaveRoom,
}) => {
  const [copiedType, setCopiedType] = useState<'code' | 'link' | null>(null);
  const me = room.players.find((p) => p.id === mySocketId);
  const isHost = Boolean(me?.isHost);

  const copyText = async (value: string, type: 'code' | 'link') => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedType(type);
      window.setTimeout(() => setCopiedType(null), 1800);
    } catch {
      // Ignora errori clipboard in contesti non HTTPS
    }
  };

  return (
    <div className="agwp-mode-shell">
      <div className="agwp-lobby-header">
        <div>
          <span className="agwp-badge agwp-badge-match">Stanza Multiplayer</span>
          <h3 className="agwp-lobby-code">{room.code}</h3>
          <div className="agwp-inline-actions" style={{ marginTop: 8 }}>
            <button
              type="button"
              className="agwp-btn agwp-btn-ghost"
              onClick={() => void copyText(room.code, 'code')}
            >
              {copiedType === 'code' ? <Check size={14} /> : <Copy size={14} />}
              {copiedType === 'code' ? 'Codice copiato!' : 'Copia Codice'}
            </button>
            <button
              type="button"
              className="agwp-btn agwp-btn-ghost"
              onClick={() => void copyText(buildInviteLink(room.code), 'link')}
            >
              {copiedType === 'link' ? <Check size={14} /> : <Copy size={14} />}
              {copiedType === 'link' ? 'Link invito copiato!' : 'Copia Link Invito'}
            </button>
          </div>
        </div>

        <button type="button" className="agwp-btn agwp-btn-danger-ghost" onClick={onLeaveRoom}>
          <LogOut size={15} />
          Esci dalla Stanza
        </button>
      </div>

      <div className="agwp-lobby-grid">
        {/* Lista giocatori (max 8 slot) */}
        <div className="agwp-lobby-box">
          <div className="agwp-lobby-box-title">
            <Users size={16} color="#38bdf8" />
            <span>
              Giocatori ({room.players.length} / {room.maxPlayers})
            </span>
          </div>

          <div className="agwp-player-slots">
            {Array.from({ length: room.maxPlayers }).map((_, idx) => {
              const player = room.players[idx];
              if (!player) {
                return (
                  <div key={`empty-${idx}`} className="agwp-player-slot is-empty">
                    <span>Slot {idx + 1} — Libero</span>
                  </div>
                );
              }
              return (
                <div
                  key={player.id}
                  className={`agwp-player-slot ${player.id === mySocketId ? 'is-me' : ''}`}
                >
                  <span className="agwp-player-name">
                    {player.name}
                    {player.id === mySocketId ? ' (Tu)' : ''}
                  </span>
                  {player.isHost && (
                    <span className="agwp-badge agwp-badge-host">
                      <Crown size={11} />
                      Host
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Configurazione partita (controllata dall'host) */}
        <div className="agwp-lobby-box">
          <div className="agwp-lobby-box-title">
            <Settings2 size={16} color="#a855f7" />
            <span>Impostazioni Partita {!isHost && '(Solo Host)'}</span>
          </div>

          <div className="agwp-settings-form">
            <label className="agwp-field">
              <span>Tipologia di indizi</span>
              <select
                disabled={!isHost}
                value={room.settings.clueType}
                onChange={(e) =>
                  onUpdateSettings({ clueType: e.target.value as ClueType })
                }
              >
                {CLUE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="agwp-field">
              <span>Timer per round</span>
              <div className="agwp-chips">
                {TIMER_OPTIONS.map((sec) => (
                  <button
                    key={sec}
                    type="button"
                    disabled={!isHost}
                    className={`agwp-chip ${
                      room.settings.roundTimerSeconds === sec ? 'is-selected' : ''
                    }`}
                    onClick={() => onUpdateSettings({ roundTimerSeconds: sec })}
                  >
                    {sec}s
                  </button>
                ))}
              </div>
            </label>

            <label className="agwp-field">
              <span>Numero di round</span>
              <div className="agwp-chips">
                {ROUND_OPTIONS.map((count) => (
                  <button
                    key={count}
                    type="button"
                    disabled={!isHost}
                    className={`agwp-chip ${
                      room.settings.totalRounds === count ? 'is-selected' : ''
                    }`}
                    onClick={() => onUpdateSettings({ totalRounds: count })}
                  >
                    {count} round
                  </button>
                ))}
              </div>
            </label>
          </div>

          <div style={{ marginTop: 18 }}>
            {isHost ? (
              <button
                type="button"
                className="agwp-btn agwp-btn-primary"
                style={{ width: '100%', justifyContent: 'center' }}
                onClick={onStartMatch}
              >
                <Play size={16} />
                Avvia Partita ({room.settings.totalRounds} round · {room.settings.roundTimerSeconds}s)
              </button>
            ) : (
              <p className="agwp-panel-desc" style={{ marginBottom: 0 }}>
                In attesa che l’host avvii la partita...
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
