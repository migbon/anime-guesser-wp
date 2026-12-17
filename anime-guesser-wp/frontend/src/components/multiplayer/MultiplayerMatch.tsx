import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Crown,
  Disc3,
  Music,
  Pause,
  Play,
  RotateCcw,
  Trophy,
  UserSquare2,
} from 'lucide-react';
import type { AnimeEntry, AnimeSearchResult, DataSourceMode } from '../../types/anime';
import type { RoomPublicSnapshot } from '../../types/multiplayer';
import { AutocompleteInput } from '../AutocompleteInput';

interface MultiplayerMatchProps {
  room: RoomPublicSnapshot;
  mySocketId: string;
  catalog: AnimeEntry[];
  onCatalogExpand: (merged: AnimeEntry[]) => void;
  dataSourceMode: DataSourceMode;
  onSubmitGuess: (
    result: AnimeSearchResult
  ) => Promise<{ ok: boolean; correct?: boolean; pointsAwarded?: number; error?: string }>;
  onReturnToLobby: () => void;
  onPlayAgain: () => void;
}

export const MultiplayerMatch: React.FC<MultiplayerMatchProps> = ({
  room,
  mySocketId,
  catalog,
  onCatalogExpand,
  dataSourceMode,
  onSubmitGuess,
  onReturnToLobby,
  onPlayAgain,
}) => {
  const [remainingMs, setRemainingMs] = useState(0);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [isAudioPlaying, setIsAudioPlaying] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const me = room.players.find((p) => p.id === mySocketId);
  const isHost = Boolean(me?.isHost);
  const clue = room.clue;
  const summary = room.lastSummary;

  // Countdown sincronizzato con endsAt del server
  useEffect(() => {
    if (!clue) {
      setRemainingMs(0);
      return;
    }

    const update = () => {
      setRemainingMs(Math.max(0, clue.endsAt - Date.now()));
    };
    update();

    const timer = window.setInterval(update, 100);
    return () => window.clearInterval(timer);
  }, [clue?.roundNumber, clue?.endsAt]);

  // Reset feedback e prova autoplay morbido al cambio round
  useEffect(() => {
    setFeedback(null);
    setIsAudioPlaying(false);
    if (clue?.audio?.audioUrl && audioRef.current) {
      audioRef.current.currentTime = 0;
      audioRef.current
        .play()
        .then(() => setIsAudioPlaying(true))
        .catch(() => setIsAudioPlaying(false));
    }
  }, [clue?.roundNumber, clue?.audio?.audioUrl]);

  const handleGuess = async (result: AnimeSearchResult) => {
    if (room.phase !== 'playing' || me?.guessedCurrentRound) return;
    const response = await onSubmitGuess(result);
    if (!response.ok) {
      setFeedback({ type: 'err', text: response.error || 'Errore invio risposta' });
      return;
    }
    if (response.correct) {
      setFeedback({
        type: 'ok',
        text: `Risposta esatta! +${response.pointsAwarded ?? 0} pt`,
      });
    } else {
      const label = result.anime.titles.english || result.anime.titles.romaji;
      setFeedback({ type: 'err', text: `"${label}" non è corretto, riprova!` });
    }
  };

  const toggleAudio = async () => {
    const el = audioRef.current;
    if (!el) return;
    if (isAudioPlaying) {
      el.pause();
      setIsAudioPlaying(false);
    } else {
      try {
        await el.play();
        setIsAudioPlaying(true);
      } catch {
        setIsAudioPlaying(false);
      }
    }
  };

  const totalMs = (clue?.durationSeconds || 20) * 1000;
  const timePct = clue ? Math.max(0, Math.min(100, (remainingMs / totalMs) * 100)) : 0;
  const remainingSeconds = Math.ceil(remainingMs / 1000);
  const dynamicImageBlur = clue ? Math.round((remainingMs / totalMs) * 12) : 0;

  return (
    <div className="agwp-multi-layout">
      <div className="agwp-multi-main">
        {room.phase === 'playing' && clue && (
          <div className="agwp-mode-shell">
            <div className="agwp-mode-topbar">
              <div>
                <span className="agwp-badge agwp-badge-match">
                  Round {clue.roundNumber} / {clue.totalRounds} · {clue.clueKind.toUpperCase()}
                </span>
              </div>
              <div className="agwp-timer-pill">
                <Clock size={15} />
                <span>{remainingSeconds}s</span>
              </div>
            </div>

            <div className="agwp-progress-track">
              <div className="agwp-progress-fill" style={{ width: `${timePct}%` }} />
            </div>

            {/* Area Indizio */}
            <div className="agwp-media-stage">
              {clue.clueKind === 'images' && (
                <>
                  {clue.imageUrl ? (
                    <div className="agwp-image-frame">
                      <img
                        src={clue.imageUrl}
                        alt="Indizio multiplayer"
                        style={{
                          filter: `blur(${dynamicImageBlur}px)`,
                          transition: 'filter 0.2s linear',
                        }}
                      />
                    </div>
                  ) : (
                    <div className="agwp-media-placeholder">
                      <span>Immagine non disponibile: usa gli indizi qui sotto!</span>
                    </div>
                  )}
                </>
              )}

              {clue.clueKind === 'characters' && clue.character && (
                <div className="agwp-character-card">
                  <div className="agwp-character-portrait">
                    {clue.character.imageUrl ? (
                      <img src={clue.character.imageUrl} alt="Personaggio" />
                    ) : (
                      <UserSquare2 size={44} color="#38bdf8" />
                    )}
                  </div>
                  <div className="agwp-character-info">
                    <span className="agwp-badge">{clue.character.role}</span>
                    <h4>Iniziali: {clue.character.nameMasked}</h4>
                  </div>
                </div>
              )}

              {(clue.clueKind === 'opening' || clue.clueKind === 'ending') && (
                <div className="agwp-audio-card">
                  <div className="agwp-audio-top">
                    <div className="agwp-audio-disc">
                      {clue.clueKind === 'opening' ? (
                        <Music size={26} className={isAudioPlaying ? 'agwp-spin' : ''} />
                      ) : (
                        <Disc3 size={26} className={isAudioPlaying ? 'agwp-spin' : ''} />
                      )}
                    </div>
                    <div className="agwp-audio-controls">
                      {clue.audio?.audioUrl ? (
                        <>
                          <audio
                            ref={audioRef}
                            src={clue.audio.audioUrl}
                            onEnded={() => setIsAudioPlaying(false)}
                          />
                          <div className="agwp-player-row">
                            <button
                              type="button"
                              className="agwp-play-btn"
                              onClick={() => void toggleAudio()}
                            >
                              {isAudioPlaying ? <Pause size={18} /> : <Play size={18} />}
                            </button>
                            <span style={{ fontSize: '0.86rem', color: '#cbd5e1' }}>
                              {isAudioPlaying
                                ? `In riproduzione (${clue.audio.slug})`
                                : `Premi Play per ascoltare (${clue.audio.slug})`}
                            </span>
                          </div>
                        </>
                      ) : (
                        <span style={{ fontSize: '0.86rem', color: '#94a3b8' }}>
                          Audio non disponibile per questo round ({clue.audio?.slug || clue.clueKind}).
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              )}

              <div className="agwp-progressive-hints">
                {clue.fallbackHints.year && (
                  <span className="agwp-badge">Anno: {clue.fallbackHints.year}</span>
                )}
                {clue.fallbackHints.studios[0] && (
                  <span className="agwp-badge">Studio: {clue.fallbackHints.studios[0]}</span>
                )}
                {clue.fallbackHints.genres.length > 0 && (
                  <span className="agwp-badge">
                    {clue.fallbackHints.genres.join(', ')}
                  </span>
                )}
              </div>
            </div>

            {me?.guessedCurrentRound ? (
              <div className="agwp-history-pill is-win" style={{ padding: '12px 14px' }}>
                <CheckCircle2 size={18} />
                <span>
                  Hai già indovinato (+{me.lastRoundPoints} pt)! Attendi gli altri giocatori...
                </span>
              </div>
            ) : (
              <AutocompleteInput
                catalog={catalog}
                onCatalogExpand={onCatalogExpand}
                dataSourceMode={dataSourceMode}
                placeholder="Rispondi velocemente per fare più punti..."
                onSelect={(res) => void handleGuess(res)}
              />
            )}

            {feedback && (
              <div
                className={`agwp-history-pill ${
                  feedback.type === 'ok' ? 'is-win' : 'is-miss'
                }`}
              >
                <span>{feedback.text}</span>
              </div>
            )}
          </div>
        )}

        {(room.phase === 'round_summary' || room.phase === 'finished') && summary && (
          <div className="agwp-mode-shell">
            <div className="agwp-outcome-card is-win">
              <div className="agwp-outcome-header">
                <div className="agwp-outcome-badge">
                  <Trophy size={18} />
                  <span>
                    {room.phase === 'finished'
                      ? 'Partita Terminata — Podio Finale!'
                      : `Fine Round ${summary.roundNumber} / ${summary.totalRounds}`}
                  </span>
                </div>
                {room.phase === 'round_summary' && (
                  <span className="agwp-badge">Prossimo round tra pochi secondi...</span>
                )}
              </div>

              <div
                className="agwp-selected-card"
                style={{ marginTop: 12, borderColor: 'transparent' }}
              >
                <div className="agwp-selected-cover">
                  {summary.answer.coverImage ? (
                    <img
                      src={summary.answer.coverImage}
                      alt={summary.answer.titleEnglish || summary.answer.titleRomaji}
                    />
                  ) : (
                    <span className="agwp-thumb-fallback">
                      {(summary.answer.titleEnglish || summary.answer.titleRomaji)
                        .slice(0, 2)
                        .toUpperCase()}
                    </span>
                  )}
                </div>
                <div>
                  <h4 style={{ margin: '0 0 4px', fontSize: '1.08rem' }}>
                    {summary.answer.titleEnglish || summary.answer.titleRomaji}
                  </h4>
                  <p style={{ margin: '0 0 8px', fontSize: '0.84rem', color: '#94a3b8' }}>
                    {summary.answer.titleRomaji}
                  </p>
                  <div className="agwp-item-tags" style={{ marginTop: 0 }}>
                    {summary.answer.year && (
                      <span className="agwp-badge">{summary.answer.year}</span>
                    )}
                    {summary.answer.studios[0] && (
                      <span className="agwp-badge">{summary.answer.studios[0]}</span>
                    )}
                  </div>
                </div>
              </div>

              {room.phase === 'finished' && isHost && (
                <div className="agwp-outcome-actions">
                  <button
                    type="button"
                    className="agwp-btn agwp-btn-primary"
                    onClick={onPlayAgain}
                  >
                    <RotateCcw size={15} />
                    Nuova Partita
                  </button>
                  <button
                    type="button"
                    className="agwp-btn agwp-btn-ghost"
                    onClick={onReturnToLobby}
                  >
                    Torna in Lobby
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Classifica Live */}
      <aside className="agwp-lobby-box agwp-leaderboard">
        <div className="agwp-lobby-box-title">
          <Trophy size={16} color="#f59e0b" />
          <span>Classifica Live</span>
        </div>

        <div className="agwp-leaderboard-list">
          {room.players.map((player, idx) => (
            <div
              key={player.id}
              className={`agwp-leader-row ${player.id === mySocketId ? 'is-me' : ''} ${
                player.guessedCurrentRound ? 'is-guessed' : ''
              }`}
            >
              <span className="agwp-leader-rank">#{idx + 1}</span>
              <span className="agwp-leader-name">
                {player.name}
                {player.isHost && <Crown size={12} color="#f59e0b" />}
              </span>
              <span className="agwp-leader-score">{player.score} pt</span>
            </div>
          ))}
        </div>
      </aside>
    </div>
  );
};
