import React, { useState } from 'react';
import {
  ArrowLeft,
  Disc3,
  Image,
  Music,
  Trophy,
  Type,
  UserSquare2,
} from 'lucide-react';
import type { AnimeEntry, DataSourceMode } from '../../types/anime';
import { AniguesserTextMode } from './AniguesserTextMode';
import { AudioThemeMode } from './AudioThemeMode';
import { CharacterGuessMode } from './CharacterGuessMode';
import { ImageGuessMode } from './ImageGuessMode';

export type SinglePlayerModeId =
  | 'images'
  | 'characters'
  | 'ending'
  | 'opening'
  | 'aniguesser';

interface SinglePlayerHubProps {
  catalog: AnimeEntry[];
  onCatalogExpand: (merged: AnimeEntry[]) => void;
  dataSourceMode: DataSourceMode;
}

const MODE_CARDS: Array<{
  id: SinglePlayerModeId;
  badge: string;
  title: string;
  desc: string;
  icon: React.ComponentType<{ size?: number; color?: string }>;
}> = [
  {
    id: 'images',
    badge: 'Modalità 1',
    title: 'Immagini Progressive',
    desc: 'Indovina da un frame/poster che diventa più nitido ad ogni errore.',
    icon: Image,
  },
  {
    id: 'characters',
    badge: 'Modalità 2',
    title: 'Personaggi',
    desc: 'Riconosci l’anime dal ritratto e dagli indizi sul cast.',
    icon: UserSquare2,
  },
  {
    id: 'ending',
    badge: 'Modalità 3',
    title: 'Ending Audio',
    desc: 'Ascolta la sigla finale (AnimeThemes) con durata sbloccabile.',
    icon: Disc3,
  },
  {
    id: 'opening',
    badge: 'Modalità 4',
    title: 'Opening Audio',
    desc: 'Ascolta la sigla iniziale e indovina più velocemente possibile.',
    icon: Music,
  },
  {
    id: 'aniguesser',
    badge: 'Modalità 5',
    title: 'Solo Nome (Aniguesser)',
    desc: 'Daily o Casuale in stile Wordle con anno, studio, generi, score ed episodi.',
    icon: Type,
  },
];

export const SinglePlayerHub: React.FC<SinglePlayerHubProps> = ({
  catalog,
  onCatalogExpand,
  dataSourceMode,
}) => {
  const [selectedMode, setSelectedMode] = useState<SinglePlayerModeId | null>(null);
  const [sessionScore, setSessionScore] = useState(0);
  const [roundsWon, setRoundsWon] = useState(0);

  const handleScorePoint = (points: number) => {
    setSessionScore((prev) => prev + points);
    setRoundsWon((prev) => prev + 1);
  };

  if (!selectedMode) {
    return (
      <section className="agwp-panel">
        <div className="agwp-mode-topbar" style={{ marginBottom: 14 }}>
          <div>
            <h3 className="agwp-panel-title">Single Player — Scegli la Sfida</h3>
            <p className="agwp-panel-desc" style={{ marginBottom: 0 }}>
              5 modalità indipendenti ispirate a <strong>Guess the Anime</strong> e{' '}
              <strong>Aniguesser</strong>.
            </p>
          </div>
          <span className="agwp-pill">
            <Trophy size={14} color="#f59e0b" />
            Punteggio Sessione: {sessionScore} pt ({roundsWon} vinte)
          </span>
        </div>

        <div className="agwp-grid-modes">
          {MODE_CARDS.map((card) => {
            const Icon = card.icon;
            return (
              <button
                key={card.id}
                type="button"
                className="agwp-mode-card agwp-mode-card-btn"
                onClick={() => setSelectedMode(card.id)}
              >
                <div className="agwp-mode-card-head">
                  <Icon size={20} color="#38bdf8" />
                  <span className="agwp-badge">{card.badge}</span>
                </div>
                <h4>{card.title}</h4>
                <p>{card.desc}</p>
              </button>
            );
          })}
        </div>
      </section>
    );
  }

  return (
    <section className="agwp-panel">
      <div className="agwp-single-subnav">
        <button
          type="button"
          className="agwp-btn agwp-btn-ghost"
          onClick={() => setSelectedMode(null)}
        >
          <ArrowLeft size={15} />
          Tutte le Modalità
        </button>

        <div className="agwp-single-pills">
          {MODE_CARDS.map((card) => (
            <button
              key={card.id}
              type="button"
              className={`agwp-chip ${selectedMode === card.id ? 'is-selected' : ''}`}
              onClick={() => setSelectedMode(card.id)}
            >
              {card.title}
            </button>
          ))}
        </div>

        <span className="agwp-pill">
          <Trophy size={14} color="#f59e0b" />
          {sessionScore} pt
        </span>
      </div>

      {selectedMode === 'images' && (
        <ImageGuessMode
          catalog={catalog}
          onCatalogExpand={onCatalogExpand}
          dataSourceMode={dataSourceMode}
          onScorePoint={handleScorePoint}
          onBackToHub={() => setSelectedMode(null)}
        />
      )}

      {selectedMode === 'characters' && (
        <CharacterGuessMode
          catalog={catalog}
          onCatalogExpand={onCatalogExpand}
          dataSourceMode={dataSourceMode}
          onScorePoint={handleScorePoint}
          onBackToHub={() => setSelectedMode(null)}
        />
      )}

      {selectedMode === 'ending' && (
        <AudioThemeMode
          themeType="ED"
          catalog={catalog}
          onCatalogExpand={onCatalogExpand}
          dataSourceMode={dataSourceMode}
          onScorePoint={handleScorePoint}
          onBackToHub={() => setSelectedMode(null)}
        />
      )}

      {selectedMode === 'opening' && (
        <AudioThemeMode
          themeType="OP"
          catalog={catalog}
          onCatalogExpand={onCatalogExpand}
          dataSourceMode={dataSourceMode}
          onScorePoint={handleScorePoint}
          onBackToHub={() => setSelectedMode(null)}
        />
      )}

      {selectedMode === 'aniguesser' && (
        <AniguesserTextMode
          catalog={catalog}
          onCatalogExpand={onCatalogExpand}
          dataSourceMode={dataSourceMode}
          onScorePoint={handleScorePoint}
          onBackToHub={() => setSelectedMode(null)}
        />
      )}
    </section>
  );
};
