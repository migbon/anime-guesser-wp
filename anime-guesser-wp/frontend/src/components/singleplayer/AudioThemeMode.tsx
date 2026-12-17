import React, { useEffect, useRef, useState } from 'react';
import { Disc3, Loader2, Music, Pause, Play, Volume2 } from 'lucide-react';
import { enrichAnimeEntry } from '../../services/anilist';
import { resolveAnimeThemes } from '../../services/animethemes';
import type {
  AnimeEntry,
  AnimeSearchResult,
  AnimeThemeTrack,
  DataSourceMode,
} from '../../types/anime';
import { pickRandomAnime } from '../../utils/aniguesserCompare';
import { AutocompleteInput } from '../AutocompleteInput';
import {
  AttemptProgress,
  RoundOutcomeCard,
  SkipControls,
  WrongAttemptsList,
} from './GuessStatusParts';

interface AudioThemeModeProps {
  themeType: 'OP' | 'ED';
  catalog: AnimeEntry[];
  onCatalogExpand: (merged: AnimeEntry[]) => void;
  dataSourceMode: DataSourceMode;
  onScorePoint: (points: number) => void;
  onBackToHub: () => void;
}

const MAX_ATTEMPTS = 5;
const CLIP_SECONDS = [6, 12, 20, 35, 90];

function pickPoolWithThemes(catalog: AnimeEntry[], themeType: 'OP' | 'ED'): AnimeEntry[] {
  const filtered = catalog.filter((a) =>
    themeType === 'OP'
      ? (a.themes?.openings?.length ?? 0) > 0
      : (a.themes?.endings?.length ?? 0) > 0
  );
  return filtered.length > 0 ? filtered : catalog;
}

export const AudioThemeMode: React.FC<AudioThemeModeProps> = ({
  themeType,
  catalog,
  onCatalogExpand,
  dataSourceMode,
  onScorePoint,
  onBackToHub,
}) => {
  const [target, setTarget] = useState<AnimeEntry>(() =>
    pickRandomAnime(pickPoolWithThemes(catalog, themeType))
  );
  const [enrichedTarget, setEnrichedTarget] = useState<AnimeEntry>(target);
  const [track, setTrack] = useState<AnimeThemeTrack | null>(null);
  const [trackSource, setTrackSource] = useState<'animethemes' | 'local'>('local');
  const [isLoading, setIsLoading] = useState(false);
  const [attempts, setAttempts] = useState<AnimeEntry[]>([]);
  const [status, setStatus] = useState<'playing' | 'won' | 'lost'>('playing');

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [volume, setVolume] = useState(0.7);
  const [audioError, setAudioError] = useState<string | null>(null);

  const maxDuration =
    status === 'playing'
      ? CLIP_SECONDS[Math.min(attempts.length, CLIP_SECONDS.length - 1)]
      : 120;

  // Reset round quando cambia modalità (OP <-> ED) o target
  useEffect(() => {
    setTarget(pickRandomAnime(pickPoolWithThemes(catalog, themeType)));
    setAttempts([]);
    setStatus('playing');
  }, [themeType]);

  useEffect(() => {
    const controller = new AbortController();
    setIsLoading(true);
    setAudioError(null);
    setIsPlaying(false);
    setCurrentTime(0);

    Promise.all([
      enrichAnimeEntry(target, dataSourceMode !== 'local', controller.signal),
      resolveAnimeThemes(target, themeType, dataSourceMode !== 'local', controller.signal),
    ])
      .then(([updatedAnime, resolved]) => {
        setEnrichedTarget(updatedAnime);
        setTrack(resolved.tracks[0] ?? null);
        setTrackSource(resolved.source);
      })
      .catch((err) => {
        if ((err as Error).name !== 'AbortError') {
          setAudioError('Impossibile caricare la traccia audio.');
        }
      })
      .finally(() => {
        setIsLoading(false);
      });

    return () => controller.abort();
  }, [target, themeType, dataSourceMode]);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.volume = volume;
    }
  }, [volume]);

  const togglePlay = async () => {
    const el = audioRef.current;
    if (!el || !track?.audioUrl) return;

    if (isPlaying) {
      el.pause();
      setIsPlaying(false);
      return;
    }

    try {
      if (el.currentTime >= maxDuration) {
        el.currentTime = 0;
      }
      await el.play();
      setIsPlaying(true);
      setAudioError(null);
    } catch {
      setAudioError('Riproduzione bloccata dal browser o flusso audio non disponibile.');
      setIsPlaying(false);
    }
  };

  const handleTimeUpdate = () => {
    const el = audioRef.current;
    if (!el) return;
    setCurrentTime(el.currentTime);
    if (status === 'playing' && el.currentTime >= maxDuration) {
      el.pause();
      el.currentTime = 0;
      setIsPlaying(false);
      setCurrentTime(0);
    }
  };

  const startNewRound = () => {
    if (audioRef.current) {
      audioRef.current.pause();
    }
    const next = pickRandomAnime(pickPoolWithThemes(catalog, themeType), [target.id]);
    setTarget(next);
    setEnrichedTarget(next);
    setAttempts([]);
    setStatus('playing');
    setIsPlaying(false);
    setCurrentTime(0);
  };

  const handleGuess = (result: AnimeSearchResult) => {
    if (status !== 'playing') return;
    const guessed = result.anime;
    const nextAttempts = [...attempts, guessed];
    setAttempts(nextAttempts);

    if (guessed.id === target.id) {
      setStatus('won');
      onScorePoint(Math.max(200, (MAX_ATTEMPTS - attempts.length) * 200));
      return;
    }

    if (nextAttempts.length >= MAX_ATTEMPTS) {
      setStatus('lost');
    }
  };

  const handleSkipHint = () => {
    if (status !== 'playing') return;
    const skipEntry: AnimeEntry = {
      ...target,
      id: (themeType === 'OP' ? -3000 : -4000) - attempts.length,
      titles: { english: 'Sblocco secondi extra + indizio', romaji: 'Skip' },
    };
    const nextAttempts = [...attempts, skipEntry];
    setAttempts(nextAttempts);
    if (nextAttempts.length >= MAX_ATTEMPTS) {
      setStatus('lost');
    }
  };

  const modeTitle =
    themeType === 'OP'
      ? 'Modalità 4 — Opening Audio'
      : 'Modalità 3 — Ending Audio';

  const ModeIcon = themeType === 'OP' ? Music : Disc3;
  const progressPct = Math.min(100, (currentTime / maxDuration) * 100);

  return (
    <div className="agwp-mode-shell">
      <div className="agwp-mode-topbar">
        <div>
          <h3 className="agwp-panel-title">{modeTitle}</h3>
          <p className="agwp-panel-desc" style={{ marginBottom: 0 }}>
            Ascolta lo snippet ({maxDuration}s disponibili): ogni errore sblocca più secondi e
            nuovi dettagli sulla sigla.
          </p>
        </div>
        <AttemptProgress attempts={attempts} maxAttempts={MAX_ATTEMPTS} status={status} />
      </div>

      <div className="agwp-audio-stage">
        {isLoading ? (
          <div className="agwp-media-placeholder">
            <Loader2 size={26} className="agwp-spin" />
            <span>Ricerca traccia su AnimeThemes...</span>
          </div>
        ) : (
          <div className="agwp-audio-card">
            <div className="agwp-audio-top">
              <div className="agwp-audio-disc">
                <ModeIcon size={28} className={isPlaying ? 'agwp-spin' : ''} />
              </div>

              <div className="agwp-audio-controls">
                {track?.audioUrl ? (
                  <>
                    <audio
                      ref={audioRef}
                      src={track.audioUrl}
                      preload="metadata"
                      onTimeUpdate={handleTimeUpdate}
                      onEnded={() => setIsPlaying(false)}
                      onError={() =>
                        setAudioError(
                          'Stream AnimeThemes non disponibile al momento: usa gli indizi testuali.'
                        )
                      }
                    />
                    <div className="agwp-player-row">
                      <button
                        type="button"
                        className="agwp-play-btn"
                        onClick={togglePlay}
                        aria-label={isPlaying ? 'Metti in pausa' : 'Riproduci sigla'}
                      >
                        {isPlaying ? <Pause size={18} /> : <Play size={18} />}
                      </button>

                      <div className="agwp-progress-track">
                        <div
                          className="agwp-progress-fill"
                          style={{ width: `${progressPct}%` }}
                        />
                      </div>

                      <span className="agwp-time-label">
                        {Math.floor(currentTime)}s / {maxDuration}s
                      </span>
                    </div>

                    <div className="agwp-volume-row">
                      <Volume2 size={15} />
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.05}
                        value={volume}
                        onChange={(e) => setVolume(Number(e.target.value))}
                        aria-label="Volume audio"
                      />
                      <span className="agwp-badge">
                        {trackSource === 'animethemes' ? 'AnimeThemes Live' : 'Fallback'} ·{' '}
                        {track.slug}
                      </span>
                    </div>
                  </>
                ) : (
                  <div className="agwp-audio-offline">
                    <strong>Stream audio non disponibile ({track?.slug || themeType})</strong>
                    <span>
                      {dataSourceMode === 'local'
                        ? 'Modalità solo locale attiva: abilita "hybrid" in WordPress per lo streaming AnimeThemes.'
                        : 'Traccia non trovata su AnimeThemes API per questo titolo.'}
                    </span>
                  </div>
                )}

                {audioError && <p className="agwp-audio-error">{audioError}</p>}
              </div>
            </div>

            {/* Indizi progressivi sulla sigla */}
            <div className="agwp-progressive-hints">
              {track && (
                <span className="agwp-badge">Sigla: {track.slug}</span>
              )}
              {(attempts.length >= 1 || status !== 'playing') && track?.artist && (
                <span className="agwp-badge agwp-badge-match">Artista: {track.artist}</span>
              )}
              {(attempts.length >= 2 || status !== 'playing') && track?.title && (
                <span className="agwp-badge agwp-badge-match">Brano: {track.title}</span>
              )}
              {(attempts.length >= 3 || status !== 'playing') && enrichedTarget.year && (
                <span className="agwp-badge agwp-badge-match">Anno: {enrichedTarget.year}</span>
              )}
              {(attempts.length >= 4 || status !== 'playing') &&
                enrichedTarget.studios[0] && (
                  <span className="agwp-badge agwp-badge-match">
                    Studio: {enrichedTarget.studios[0]}
                  </span>
                )}
            </div>
          </div>
        )}
      </div>

      {status === 'playing' && (
        <>
          <AutocompleteInput
            catalog={catalog}
            onCatalogExpand={onCatalogExpand}
            dataSourceMode={dataSourceMode}
            excludedIds={attempts.map((a) => a.id).filter((id) => id > 0)}
            placeholder={`Indovina l'anime dalla ${themeType === 'OP' ? 'Opening' : 'Ending'}...`}
            onSelect={handleGuess}
          />
          <SkipControls
            onSkipHint={handleSkipHint}
            onGiveUp={() => setStatus('lost')}
            canSkipHint={attempts.length < MAX_ATTEMPTS - 1}
          />
        </>
      )}

      <WrongAttemptsList attempts={attempts} targetId={target.id} />

      {status !== 'playing' && (
        <RoundOutcomeCard
          target={enrichedTarget}
          status={status}
          attemptsUsed={attempts.length}
          extraNote={track ? `${track.slug}: ${track.title} — ${track.artist}` : undefined}
          onNextRound={startNewRound}
          onBackToHub={onBackToHub}
        />
      )}
    </div>
  );
};
