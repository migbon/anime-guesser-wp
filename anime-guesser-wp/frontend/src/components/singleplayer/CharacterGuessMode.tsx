import React, { useEffect, useState } from 'react';
import { Loader2, UserSquare2 } from 'lucide-react';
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

interface CharacterGuessModeProps {
  catalog: AnimeEntry[];
  onCatalogExpand: (merged: AnimeEntry[]) => void;
  dataSourceMode: DataSourceMode;
  onScorePoint: (points: number) => void;
  onBackToHub: () => void;
}

const MAX_ATTEMPTS = 5;

function pickPoolWithCharacters(catalog: AnimeEntry[]): AnimeEntry[] {
  const withChars = catalog.filter((a) => (a.characters?.length ?? 0) > 0);
  return withChars.length > 0 ? withChars : catalog;
}

export const CharacterGuessMode: React.FC<CharacterGuessModeProps> = ({
  catalog,
  onCatalogExpand,
  dataSourceMode,
  onScorePoint,
  onBackToHub,
}) => {
  const [target, setTarget] = useState<AnimeEntry>(() =>
    pickRandomAnime(pickPoolWithCharacters(catalog))
  );
  const [enrichedTarget, setEnrichedTarget] = useState<AnimeEntry>(target);
  const [isLoading, setIsLoading] = useState(false);
  const [attempts, setAttempts] = useState<AnimeEntry[]>([]);
  const [status, setStatus] = useState<'playing' | 'won' | 'lost'>('playing');

  useEffect(() => {
    const controller = new AbortController();
    setIsLoading(true);
    enrichAnimeEntry(target, dataSourceMode !== 'local', controller.signal)
      .then((updated) => setEnrichedTarget(updated))
      .finally(() => setIsLoading(false));
    return () => controller.abort();
  }, [target, dataSourceMode]);

  const startNewRound = () => {
    const next = pickRandomAnime(pickPoolWithCharacters(catalog), [target.id]);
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
      id: -2000 - attempts.length,
      titles: { english: 'Indizio personaggio sbloccato', romaji: 'Skip' },
    };
    const nextAttempts = [...attempts, skipEntry];
    setAttempts(nextAttempts);
    if (nextAttempts.length >= MAX_ATTEMPTS) {
      setStatus('lost');
    }
  };

  const characters = enrichedTarget.characters ?? [];
  const mainChar = characters[0];
  const secondChar = characters[1];
  const showFullName = status !== 'playing' || attempts.length >= 2;
  const showSecondChar = (status !== 'playing' || attempts.length >= 1) && Boolean(secondChar);

  return (
    <div className="agwp-mode-shell">
      <div className="agwp-mode-topbar">
        <div>
          <h3 className="agwp-panel-title">Modalità 2 — Indovina dal Personaggio</h3>
          <p className="agwp-panel-desc" style={{ marginBottom: 0 }}>
            Riconosci l’anime dal ritratto e dagli indizi progressivi sul cast.
          </p>
        </div>
        <AttemptProgress attempts={attempts} maxAttempts={MAX_ATTEMPTS} status={status} />
      </div>

      <div className="agwp-character-stage">
        {isLoading ? (
          <div className="agwp-media-placeholder">
            <Loader2 size={26} className="agwp-spin" />
            <span>Caricamento personaggi...</span>
          </div>
        ) : (
          <div className="agwp-character-grid">
            {mainChar ? (
              <div className="agwp-character-card">
                <div className="agwp-character-portrait">
                  {mainChar.image ? (
                    <img src={mainChar.image} alt="Personaggio misterioso" />
                  ) : (
                    <UserSquare2 size={46} color="#38bdf8" />
                  )}
                </div>
                <div className="agwp-character-info">
                  <span className="agwp-badge">{mainChar.role || 'MAIN'}</span>
                  <h4>
                    {showFullName
                      ? mainChar.name
                      : `Iniziali: ${mainChar.name
                          .split(' ')
                          .map((p) => `${p[0]}.`)
                          .join(' ')}`}
                  </h4>
                  {mainChar.nativeName && (attempts.length >= 1 || status !== 'playing') && (
                    <p>{mainChar.nativeName}</p>
                  )}
                </div>
              </div>
            ) : (
              <div className="agwp-media-placeholder">
                <span>Nessun personaggio disponibile per questo titolo.</span>
              </div>
            )}

            {showSecondChar && secondChar && (
              <div className="agwp-character-card">
                <div className="agwp-character-portrait">
                  {secondChar.image ? (
                    <img src={secondChar.image} alt="Secondo personaggio" />
                  ) : (
                    <UserSquare2 size={46} color="#a855f7" />
                  )}
                </div>
                <div className="agwp-character-info">
                  <span className="agwp-badge">{secondChar.role || 'CAST'}</span>
                  <h4>{attempts.length >= 3 || status !== 'playing' ? secondChar.name : 'Secondo Personaggio'}</h4>
                  {secondChar.nativeName && <p>{secondChar.nativeName}</p>}
                </div>
              </div>
            )}
          </div>
        )}

        <div className="agwp-progressive-hints">
          {attempts.length >= 3 && enrichedTarget.studios[0] && (
            <span className="agwp-badge agwp-badge-match">
              Studio: {enrichedTarget.studios[0]}
            </span>
          )}
          {attempts.length >= 4 && enrichedTarget.year && (
            <span className="agwp-badge agwp-badge-match">Anno: {enrichedTarget.year}</span>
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
            placeholder="Di quale anime fa parte questo personaggio?"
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
