import React, { useEffect, useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, Calendar, Shuffle } from 'lucide-react';
import type { AnimeEntry, AnimeSearchResult, DataSourceMode } from '../../types/anime';
import {
  compareAnimeGuess,
  getDailyAnime,
  getTodayDateKey,
  pickRandomAnime,
  type AniguesserComparisonRow,
  type ClueDirection,
  type ClueStatus,
} from '../../utils/aniguesserCompare';
import { AutocompleteInput } from '../AutocompleteInput';
import { AttemptProgress, RoundOutcomeCard } from './GuessStatusParts';

interface AniguesserTextModeProps {
  catalog: AnimeEntry[];
  onCatalogExpand: (merged: AnimeEntry[]) => void;
  dataSourceMode: DataSourceMode;
  onScorePoint: (points: number) => void;
  onBackToHub: () => void;
}

type ChallengeKind = 'daily' | 'random';

const MAX_ATTEMPTS = 8;

interface PersistedDailyState {
  dateKey: string;
  targetId: number;
  guessIds: number[];
  status: 'playing' | 'won' | 'lost';
}

function readDailyState(dateKey: string): PersistedDailyState | null {
  try {
    const raw = window.localStorage.getItem(`agwp_daily_${dateKey}`);
    if (!raw) return null;
    return JSON.parse(raw) as PersistedDailyState;
  } catch {
    return null;
  }
}

function saveDailyState(state: PersistedDailyState): void {
  try {
    window.localStorage.setItem(`agwp_daily_${state.dateKey}`, JSON.stringify(state));
  } catch {
    // Ignora errori quota localStorage
  }
}

const DirectionArrow: React.FC<{ direction: ClueDirection }> = ({ direction }) => {
  if (direction === 'up') return <ArrowUp size={13} aria-label="Più alto" />;
  if (direction === 'down') return <ArrowDown size={13} aria-label="Più basso" />;
  return null;
};

function statusClass(status: ClueStatus): string {
  if (status === 'exact') return 'is-exact';
  if (status === 'close') return 'is-close';
  return 'is-miss';
}

export const AniguesserTextMode: React.FC<AniguesserTextModeProps> = ({
  catalog,
  onCatalogExpand,
  dataSourceMode,
  onScorePoint,
  onBackToHub,
}) => {
  const dateKey = useMemo(() => getTodayDateKey(), []);
  const [challengeKind, setChallengeKind] = useState<ChallengeKind>('daily');

  const dailyTarget = useMemo(() => getDailyAnime(catalog, dateKey), [catalog, dateKey]);
  const [randomTarget, setRandomTarget] = useState<AnimeEntry>(() =>
    pickRandomAnime(catalog, [dailyTarget.id])
  );

  const [dailyGuesses, setDailyGuesses] = useState<AnimeEntry[]>(() => {
    const saved = readDailyState(dateKey);
    if (!saved || saved.targetId !== dailyTarget.id) {
      return [];
    }
    return saved.guessIds
      .map((id) => catalog.find((item) => item.id === id))
      .filter((item): item is AnimeEntry => Boolean(item));
  });

  const [randomGuesses, setRandomGuesses] = useState<AnimeEntry[]>([]);

  const target = challengeKind === 'daily' ? dailyTarget : randomTarget;
  const guesses = challengeKind === 'daily' ? dailyGuesses : randomGuesses;

  const rows: AniguesserComparisonRow[] = useMemo(
    () => guesses.map((guess) => compareAnimeGuess(guess, target)),
    [guesses, target]
  );

  const hasWon = rows.some((r) => r.isWin);
  const status: 'playing' | 'won' | 'lost' = hasWon
    ? 'won'
    : guesses.length >= MAX_ATTEMPTS
      ? 'lost'
      : 'playing';

  useEffect(() => {
    if (challengeKind !== 'daily') return;
    saveDailyState({
      dateKey,
      targetId: dailyTarget.id,
      guessIds: dailyGuesses.map((g) => g.id),
      status,
    });
  }, [challengeKind, dateKey, dailyTarget.id, dailyGuesses, status]);

  const handleGuess = (result: AnimeSearchResult) => {
    if (status !== 'playing') return;
    const guessed = result.anime;
    if (guesses.some((g) => g.id === guessed.id)) {
      return;
    }

    if (challengeKind === 'daily') {
      setDailyGuesses((prev) => [...prev, guessed]);
    } else {
      setRandomGuesses((prev) => [...prev, guessed]);
    }

    if (guessed.id === target.id) {
      onScorePoint(Math.max(150, (MAX_ATTEMPTS - guesses.length) * 150));
    }
  };

  const handleNextChallenge = () => {
    if (challengeKind === 'daily') {
      setChallengeKind('random');
    }
    setRandomTarget(pickRandomAnime(catalog, [target.id]));
    setRandomGuesses([]);
  };

  const displayedRows = [...rows].reverse();

  return (
    <div className="agwp-mode-shell">
      <div className="agwp-mode-topbar">
        <div>
          <h3 className="agwp-panel-title">Modalità 5 — Solo Nome (Aniguesser)</h3>
          <p className="agwp-panel-desc" style={{ marginBottom: 0 }}>
            Confronta anno, studio, generi, punteggio ed episodi. Verde = esatto, Giallo =
            vicino/parziale, Rosso = diverso.
          </p>
        </div>
        <AttemptProgress attempts={guesses} maxAttempts={MAX_ATTEMPTS} status={status} />
      </div>

      <div className="agwp-submode-bar">
        <div className="agwp-submode-switch">
          <button
            type="button"
            className={`agwp-chip ${challengeKind === 'daily' ? 'is-selected' : ''}`}
            onClick={() => setChallengeKind('daily')}
          >
            <Calendar size={13} />
            Anime del Giorno ({dateKey})
          </button>
          <button
            type="button"
            className={`agwp-chip ${challengeKind === 'random' ? 'is-selected' : ''}`}
            onClick={() => setChallengeKind('random')}
          >
            <Shuffle size={13} />
            Modalità Casuale
          </button>
        </div>

        <div className="agwp-legend">
          <span className="agwp-legend-dot is-exact">Esatto</span>
          <span className="agwp-legend-dot is-close">Vicino / Parziale</span>
          <span className="agwp-legend-dot is-miss">Diverso</span>
        </div>
      </div>

      {status === 'playing' && (
        <div className="agwp-aniguesser-controls">
          <AutocompleteInput
            catalog={catalog}
            onCatalogExpand={onCatalogExpand}
            dataSourceMode={dataSourceMode}
            excludedIds={guesses.map((g) => g.id)}
            placeholder="Inserisci un anime per ottenere indizi tabellari..."
            onSelect={handleGuess}
          />
          {challengeKind === 'random' && guesses.length > 0 && (
            <button
              type="button"
              className="agwp-btn agwp-btn-danger-ghost"
              onClick={() => {
                // Riempi fino a perdere? Meglio passare direttamente al reveal tramite bottone dedicato
                handleNextChallenge();
              }}
            >
              Salta Anime
            </button>
          )}
        </div>
      )}

      {displayedRows.length > 0 && (
        <div className="agwp-table-wrap">
          <table className="agwp-wordle-table">
            <thead>
              <tr>
                <th>Anime</th>
                <th>Anno</th>
                <th>Studio</th>
                <th>Generi</th>
                <th>Score</th>
                <th>Episodi</th>
                <th>Formato</th>
              </tr>
            </thead>
            <tbody>
              {displayedRows.map((row) => {
                const title = row.guess.titles.english || row.guess.titles.romaji;
                return (
                  <tr key={row.guess.id}>
                    <td className="agwp-cell-title">
                      <span title={title}>{title}</span>
                    </td>
                    <td>
                      <div className={`agwp-cell-box ${statusClass(row.year.status)}`}>
                        <span>{row.year.value ?? '?'}</span>
                        <DirectionArrow direction={row.year.direction} />
                      </div>
                    </td>
                    <td>
                      <div className={`agwp-cell-box ${statusClass(row.studios.status)}`}>
                        <span>{row.studios.values.slice(0, 2).join(', ') || 'N/D'}</span>
                      </div>
                    </td>
                    <td>
                      <div className={`agwp-cell-box ${statusClass(row.genres.status)}`}>
                        <span>{row.genres.values.slice(0, 3).join(', ') || 'N/D'}</span>
                      </div>
                    </td>
                    <td>
                      <div
                        className={`agwp-cell-box ${statusClass(row.averageScore.status)}`}
                      >
                        <span>
                          {row.averageScore.value !== null ? `${row.averageScore.value}%` : '?'}
                        </span>
                        <DirectionArrow direction={row.averageScore.direction} />
                      </div>
                    </td>
                    <td>
                      <div className={`agwp-cell-box ${statusClass(row.episodes.status)}`}>
                        <span>{row.episodes.value ?? '?'}</span>
                        <DirectionArrow direction={row.episodes.direction} />
                      </div>
                    </td>
                    <td>
                      <div className={`agwp-cell-box ${statusClass(row.format.status)}`}>
                        <span>{row.format.value}</span>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {status !== 'playing' && (
        <RoundOutcomeCard
          target={target}
          status={status}
          attemptsUsed={guesses.length}
          extraNote={challengeKind === 'daily' ? `Sfida del Giorno ${dateKey}` : 'Casuale'}
          onNextRound={handleNextChallenge}
          onBackToHub={onBackToHub}
        />
      )}
    </div>
  );
};
