import React, { useEffect, useState } from 'react';
import { Eye, Loader2, Sparkles } from 'lucide-react';
import { enrichAnimeEntry } from '../../services/anilist';
import type { AnimeEntry, AnimeSearchResult, DataSourceMode } from '../../types/anime';
import { pickRandomAnime } from '../../utils/aniguesserCompare';
import { AutocompleteInput } from '../AutocompleteInput';
import {
  AttemptProgress,
  RoundOutcomeCard,
  SkipControls,
  WrongAttemptsList,
} from './GuessStatusParts';

interface ImageGuessModeProps {
  catalog: AnimeEntry[];
  onCatalogExpand: (merged: AnimeEntry[]) => void;
  dataSourceMode: DataSourceMode;
  onScorePoint: (points: number) => void;
  onBackToHub: () => void;
}

const MAX_ATTEMPTS = 5;

// Progressione nitidezza/zoom ad ogni tentativo sbagliato
const REVEAL_STAGES = [
  { blur: 24, scale: 1.65, label: 'Sfocatura Massima (1/5)' },
  { blur: 15, scale: 1.42, label: 'Sfocatura Alta (2/5)' },
  { blur: 8, scale: 1.24, label: 'Sfocatura Media (3/5)' },
  { blur: 3, scale: 1.1, label: 'Quasi Nitido (4/5)' },
  { blur: 0, scale: 1, label: 'Immagine Chiara (5/5)' },
];

export const ImageGuessMode: React.FC<ImageGuessModeProps> = ({
  catalog,
  onCatalogExpand,
  dataSourceMode,
  onScorePoint,
  onBackToHub,
}) => {
  const [target, setTarget] = useState<AnimeEntry>(() => pickRandomAnime(catalog));
  const [enrichedTarget, setEnrichedTarget] = useState<AnimeEntry>(target);
  const [isLoadingMedia, setIsLoadingMedia] = useState(false);
  const [attempts, setAttempts] = useState<AnimeEntry[]>([]);
  const [status, setStatus] = useState<'playing' | 'won' | 'lost'>('playing');

  useEffect(() => {
    const controller = new AbortController();
    setIsLoadingMedia(true);
    enrichAnimeEntry(target, dataSourceMode !== 'local', controller.signal)
      .then((updated) => {
        setEnrichedTarget(updated);
      })
      .finally(() => {
        setIsLoadingMedia(false);
      });
    return () => controller.abort();
  }, [target, dataSourceMode]);

  const startNewRound = () => {
    const next = pickRandomAnime(catalog, [target.id]);
    setTarget(next);
    setEnrichedTarget(next);
    setAttempts([]);
    setStatus('playing');
  };

  const handleGuess = (result: AnimeSearchResult) => {
    if (status !== 'playing') return;
    const guessed = result.anime;
    const nextAttempts = [...attempts, guessed];
    setAttempts(nextAttempts);

    if (guessed.id === target.id) {
      setStatus('won');
      const points = Math.max(200, (MAX_ATTEMPTS - attempts.length) * 200);
      onScorePoint(points);
      return;
    }

    if (nextAttempts.length >= MAX_ATTEMPTS) {
      setStatus('lost');
    }
  };

  const handleSkipHint = () => {
    if (status !== 'playing') return;
    const placeholderSkip: AnimeEntry = {
      ...target,
      id: -1000 - attempts.length,
      titles: { english: 'Indizio sbloccato (Skip)', romaji: 'Skip' },
    };
    const nextAttempts = [...attempts, placeholderSkip];
    setAttempts(nextAttempts);
    if (nextAttempts.length >= MAX_ATTEMPTS) {
      setStatus('lost');
    }
  };

  const stageIndex =
    status === 'playing'
      ? Math.min(attempts.length, REVEAL_STAGES.length - 1)
      : REVEAL_STAGES.length - 1;
  const stage = REVEAL_STAGES[stageIndex];
  const imageUrl = enrichedTarget.bannerImage || enrichedTarget.coverImage;

  return (
    <div className="agwp-mode-shell">
      <div className="agwp-mode-topbar">
        <div>
          <h3 className="agwp-panel-title">Modalità 1 — Immagini Progressive</h3>
          <p className="agwp-panel-desc" style={{ marginBottom: 0 }}>
            Ogni tentativo sbagliato riduce lo zoom e la sfocatura dell’immagine.
          </p>
        </div>
        <AttemptProgress attempts={attempts} maxAttempts={MAX_ATTEMPTS} status={status} />
      </div>

      <div className="agwp-media-stage">
        {isLoadingMedia ? (
          <div className="agwp-media-placeholder">
            <Loader2 size={28} className="agwp-spin" />
            <span>Caricamento immagine da AniList...</span>
          </div>
        ) : imageUrl ? (
          <div className="agwp-image-frame">
            <img
              src={imageUrl}
              alt="Indizio visivo anime"
              style={{
                filter: `blur(${stage.blur}px)`,
                transform: `scale(${stage.scale})`,
                transition: 'filter 0.4s ease, transform 0.4s ease',
              }}
            />
            <span className="agwp-stage-pill">
              <Eye size={13} />
              {status === 'playing' ? stage.label : 'Rivelato'}
            </span>
          </div>
        ) : (
          <div className="agwp-media-placeholder">
            <Sparkles size={24} />
            <span>
              Immagine non disponibile in modalità offline: usa gli indizi testuali qui sotto!
            </span>
          </div>
        )}

        {/* Indizi testuali progressivi sbloccati dopo il 1°/2°/3° errore */}
        <div className="agwp-progressive-hints">
          {attempts.length >= 1 && enrichedTarget.year && (
            <span className="agwp-badge agwp-badge-match">Anno: {enrichedTarget.year}</span>
          )}
          {attempts.length >= 2 && enrichedTarget.studios[0] && (
            <span className="agwp-badge agwp-badge-match">
              Studio: {enrichedTarget.studios[0]}
            </span>
          )}
          {attempts.length >= 3 && enrichedTarget.genres.length > 0 && (
            <span className="agwp-badge agwp-badge-match">
              Generi: {enrichedTarget.genres.slice(0, 3).join(', ')}
            </span>
          )}
        </div>
      </div>

      {status === 'playing' && (
        <>
          <AutocompleteInput
            catalog={catalog}
            onCatalogExpand={onCatalogExpand}
            dataSourceMode={dataSourceMode}
            excludedIds={attempts.map((a) => a.id).filter((id) => id > 0)}
            placeholder="Scrivi il nome dell'anime..."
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
          onNextRound={startNewRound}
          onBackToHub={onBackToHub}
        />
      )}
    </div>
  );
};
