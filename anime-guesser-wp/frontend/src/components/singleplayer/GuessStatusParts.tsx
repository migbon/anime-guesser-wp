import React from 'react';
import { ArrowRight, CheckCircle2, RotateCcw, SkipForward, XCircle } from 'lucide-react';
import type { AnimeEntry } from '../../types/anime';

interface AttemptProgressProps {
  attempts: AnimeEntry[];
  maxAttempts: number;
  status: 'playing' | 'won' | 'lost';
}

export const AttemptProgress: React.FC<AttemptProgressProps> = ({
  attempts,
  maxAttempts,
  status,
}) => {
  return (
    <div className="agwp-attempt-bar" aria-label={`Tentativi ${attempts.length} su ${maxAttempts}`}>
      <div className="agwp-attempt-dots">
        {Array.from({ length: maxAttempts }).map((_, idx) => {
          const guess = attempts[idx];
          let cls = 'agwp-dot';
          if (guess) {
            cls += status === 'won' && idx === attempts.length - 1 ? ' is-win' : ' is-miss';
          } else if (status === 'playing' && idx === attempts.length) {
            cls += ' is-current';
          }
          return <span key={idx} className={cls} />;
        })}
      </div>
      <span className="agwp-attempt-label">
        Tentativo {Math.min(attempts.length + (status === 'playing' ? 1 : 0), maxAttempts)} /{' '}
        {maxAttempts}
      </span>
    </div>
  );
};

interface WrongAttemptsListProps {
  attempts: AnimeEntry[];
  targetId: number;
}

export const WrongAttemptsList: React.FC<WrongAttemptsListProps> = ({
  attempts,
  targetId,
}) => {
  if (attempts.length === 0) {
    return null;
  }

  return (
    <div className="agwp-history-list">
      {attempts.map((item, idx) => {
        const isCorrect = item.id === targetId;
        const label = item.titles.english || item.titles.romaji;
        return (
          <div
            key={`${item.id}-${idx}`}
            className={`agwp-history-pill ${isCorrect ? 'is-win' : 'is-miss'}`}
          >
            {isCorrect ? <CheckCircle2 size={14} /> : <XCircle size={14} />}
            <span>{label}</span>
          </div>
        );
      })}
    </div>
  );
};

interface SkipControlsProps {
  onSkipHint: () => void;
  onGiveUp: () => void;
  canSkipHint: boolean;
}

export const SkipControls: React.FC<SkipControlsProps> = ({
  onSkipHint,
  onGiveUp,
  canSkipHint,
}) => (
  <div className="agwp-inline-actions">
    {canSkipHint && (
      <button type="button" className="agwp-btn agwp-btn-ghost" onClick={onSkipHint}>
        <SkipForward size={15} />
        Salta &amp; Sblocca Indizio
      </button>
    )}
    <button type="button" className="agwp-btn agwp-btn-danger-ghost" onClick={onGiveUp}>
      Arrenditi
    </button>
  </div>
);

interface RoundOutcomeCardProps {
  target: AnimeEntry;
  status: 'won' | 'lost';
  attemptsUsed: number;
  onNextRound: () => void;
  onBackToHub?: () => void;
  extraNote?: string;
}

export const RoundOutcomeCard: React.FC<RoundOutcomeCardProps> = ({
  target,
  status,
  attemptsUsed,
  onNextRound,
  onBackToHub,
  extraNote,
}) => {
  const primaryTitle = target.titles.english || target.titles.romaji;

  return (
    <div className={`agwp-outcome-card ${status === 'won' ? 'is-win' : 'is-lost'}`}>
      <div className="agwp-outcome-header">
        <div className="agwp-outcome-badge">
          {status === 'won' ? (
            <>
              <CheckCircle2 size={18} />
              <span>Indovinato in {attemptsUsed} tentativ{attemptsUsed === 1 ? 'o' : 'i'}!</span>
            </>
          ) : (
            <>
              <XCircle size={18} />
              <span>Peccato! La risposta era:</span>
            </>
          )}
        </div>
        {extraNote && <span className="agwp-badge">{extraNote}</span>}
      </div>

      <div className="agwp-selected-card" style={{ marginTop: 12, borderColor: 'transparent' }}>
        <div className="agwp-selected-cover">
          {target.coverImage ? (
            <img src={target.coverImage} alt={primaryTitle} />
          ) : (
            <span className="agwp-thumb-fallback">{primaryTitle.slice(0, 2).toUpperCase()}</span>
          )}
        </div>
        <div>
          <h4 style={{ margin: '0 0 4px', fontSize: '1.08rem' }}>{primaryTitle}</h4>
          <p style={{ margin: '0 0 8px', fontSize: '0.84rem', color: '#94a3b8' }}>
            {target.titles.romaji}
            {target.titles.native ? ` · ${target.titles.native}` : ''}
          </p>
          <div className="agwp-item-tags" style={{ marginTop: 0 }}>
            {target.year && <span className="agwp-badge">{target.year}</span>}
            {target.studios[0] && <span className="agwp-badge">{target.studios[0]}</span>}
            {target.episodes && <span className="agwp-badge">{target.episodes} ep.</span>}
            {target.averageScore && (
              <span className="agwp-badge">Score {target.averageScore}%</span>
            )}
          </div>
          {target.genres.length > 0 && (
            <p style={{ margin: '8px 0 0', fontSize: '0.8rem', color: '#cbd5e1' }}>
              Generi: {target.genres.join(', ')}
            </p>
          )}
        </div>
      </div>

      <div className="agwp-outcome-actions">
        <button type="button" className="agwp-btn agwp-btn-primary" onClick={onNextRound}>
          <RotateCcw size={15} />
          Prossima Sfida
        </button>
        {onBackToHub && (
          <button type="button" className="agwp-btn agwp-btn-ghost" onClick={onBackToHub}>
            Torna alle Modalità
            <ArrowRight size={15} />
          </button>
        )}
      </div>
    </div>
  );
};
