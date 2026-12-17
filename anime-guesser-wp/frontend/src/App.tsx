import React, { useEffect, useState } from 'react';
import {
  Disc3,
  Gamepad2,
  Image,
  Music,
  Sparkles,
  Type,
  Users,
  UserSquare2,
} from 'lucide-react';
import { AutocompleteInput } from './components/AutocompleteInput';
import { getBundledFallbackCatalog, loadFallbackCatalog } from './services/catalog';
import type {
  AnimeEntry,
  AnimeSearchResult,
  AppSectionMode,
  WpPluginConfig,
} from './types/anime';

interface AppProps {
  config: WpPluginConfig;
}

const SINGLE_PLAYER_MODES = [
  {
    id: 'images',
    title: 'Immagini Progressive',
    desc: 'Indovina da un frame/poster che diventa più nitido ad ogni tentativo.',
    icon: Image,
  },
  {
    id: 'characters',
    title: 'Personaggi',
    desc: 'Riconosci la serie partendo da uno o più personaggi.',
    icon: UserSquare2,
  },
  {
    id: 'ending',
    title: 'Ending Audio',
    desc: 'Ascolta la sigla finale e trova l’anime corrispondente.',
    icon: Disc3,
  },
  {
    id: 'opening',
    title: 'Opening Audio',
    desc: 'Ascolta la sigla iniziale e rispondi più veloce che puoi.',
    icon: Music,
  },
  {
    id: 'aniguesser',
    title: 'Solo Nome (Aniguesser)',
    desc: 'Indizi tabellari Wordle (anno, studio, generi, score, episodi).',
    icon: Type,
  },
];

export const App: React.FC<AppProps> = ({ config }) => {
  const [activeTab, setActiveTab] = useState<AppSectionMode>(config.defaultMode || 'hub');
  const [catalog, setCatalog] = useState<AnimeEntry[]>(() => getBundledFallbackCatalog());
  const [selectedResult, setSelectedResult] = useState<AnimeSearchResult | null>(null);

  useEffect(() => {
    let active = true;
    loadFallbackCatalog(config).then((items) => {
      if (active && items.length > 0) {
        setCatalog(items);
      }
    });
    return () => {
      active = false;
    };
  }, [config]);

  return (
    <div className="agwp-wrapper">
      <header className="agwp-header">
        <div className="agwp-brand">
          <div className="agwp-logo" aria-hidden="true">
            AG
          </div>
          <div>
            <h2 className="agwp-title">ANIME GUESSER WP</h2>
            <p className="agwp-subtitle">
              Fase 1 attiva — Shortcode WordPress + Autocomplete Multi-Titolo &amp; Alias
            </p>
          </div>
        </div>

        <div className="agwp-header-meta">
          <span className="agwp-pill">
            <span className="agwp-pill-dot" />
            Catalogo: {catalog.length} titoli ({config.dataSourceMode})
          </span>
          {config.wpUser && (
            <span className="agwp-pill">WP: {config.wpUser.displayName}</span>
          )}
        </div>
      </header>

      <nav className="agwp-nav" aria-label="Modalità di gioco">
        <button
          type="button"
          className={`agwp-tab ${activeTab === 'hub' ? 'is-active' : ''}`}
          onClick={() => setActiveTab('hub')}
        >
          <Sparkles size={16} />
          Test Autocomplete (Fase 1)
        </button>
        <button
          type="button"
          className={`agwp-tab ${activeTab === 'single' ? 'is-active' : ''}`}
          onClick={() => setActiveTab('single')}
        >
          <Gamepad2 size={16} />
          Single Player (5 Modalità)
        </button>
        <button
          type="button"
          className={`agwp-tab ${activeTab === 'multi' ? 'is-active' : ''}`}
          onClick={() => setActiveTab('multi')}
        >
          <Users size={16} />
          Multiplayer (Max 8)
        </button>
      </nav>

      {activeTab === 'hub' && (
        <section className="agwp-panel">
          <h3 className="agwp-panel-title">Autocomplete Intelligente Multi-Lingua</h3>
          <p className="agwp-panel-desc">
            Prova a cercare per titolo <strong>Inglese</strong>, <strong>Romaji</strong>,{' '}
            <strong>Giapponese</strong> o <strong>abbreviazioni della community</strong> (es.{' '}
            <code>Tensura</code>, <code>SnK</code>, <code>AOT</code>, <code>JJK</code>,{' '}
            <code>FMAB</code>, <code>Frierne</code>).
          </p>

          <AutocompleteInput
            catalog={catalog}
            onCatalogExpand={setCatalog}
            dataSourceMode={config.dataSourceMode}
            onSelect={(res) => setSelectedResult(res)}
          />

          {selectedResult && (
            <div className="agwp-selected-card">
              <div className="agwp-selected-cover">
                {selectedResult.anime.coverImage ? (
                  <img
                    src={selectedResult.anime.coverImage}
                    alt={
                      selectedResult.anime.titles.english ||
                      selectedResult.anime.titles.romaji
                    }
                  />
                ) : (
                  <span className="agwp-thumb-fallback">
                    {(
                      selectedResult.anime.titles.english ||
                      selectedResult.anime.titles.romaji
                    )
                      .slice(0, 2)
                      .toUpperCase()}
                  </span>
                )}
              </div>

              <div>
                <div className="agwp-item-tags" style={{ marginTop: 0, marginBottom: 8 }}>
                  <span className="agwp-badge agwp-badge-match">
                    Match: {selectedResult.matchReason}
                  </span>
                  {selectedResult.anime.year && (
                    <span className="agwp-badge">{selectedResult.anime.year}</span>
                  )}
                  {selectedResult.anime.episodes && (
                    <span className="agwp-badge">{selectedResult.anime.episodes} ep.</span>
                  )}
                  {selectedResult.anime.averageScore && (
                    <span className="agwp-badge">
                      Score {selectedResult.anime.averageScore}%
                    </span>
                  )}
                </div>

                <h4 style={{ margin: '0 0 4px', fontSize: '1.05rem' }}>
                  {selectedResult.anime.titles.english || selectedResult.anime.titles.romaji}
                </h4>
                <p style={{ margin: '0 0 8px', fontSize: '0.85rem', color: '#94a3b8' }}>
                  Romaji: {selectedResult.anime.titles.romaji}
                  {selectedResult.anime.titles.native
                    ? ` · ${selectedResult.anime.titles.native}`
                    : ''}
                </p>

                {selectedResult.anime.synonyms.length > 0 && (
                  <p style={{ margin: '0 0 6px', fontSize: '0.82rem', color: '#cbd5e1' }}>
                    <strong>Sinonimi / Alias:</strong>{' '}
                    {selectedResult.anime.synonyms.join(', ')}
                  </p>
                )}

                <p style={{ margin: 0, fontSize: '0.82rem', color: '#94a3b8' }}>
                  <strong>Studio:</strong>{' '}
                  {selectedResult.anime.studios.join(', ') || 'N/D'} ·{' '}
                  <strong>Generi:</strong>{' '}
                  {selectedResult.anime.genres.join(', ') || 'N/D'}
                </p>
              </div>
            </div>
          )}
        </section>
      )}

      {activeTab === 'single' && (
        <section className="agwp-panel">
          <h3 className="agwp-panel-title">Single Player — Prossima Fase (Fase 2)</h3>
          <p className="agwp-panel-desc">
            Qui verranno attivate le 5 modalità di sfida ispirate ad Aniguesser e Guess the
            Anime, tutte collegate allo stesso componente Autocomplete:
          </p>
          <div className="agwp-grid-modes">
            {SINGLE_PLAYER_MODES.map((mode) => {
              const Icon = mode.icon;
              return (
                <div key={mode.id} className="agwp-mode-card">
                  <Icon size={20} color="#38bdf8" />
                  <h4>{mode.title}</h4>
                  <p>{mode.desc}</p>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {activeTab === 'multi' && (
        <section className="agwp-panel">
          <h3 className="agwp-panel-title">Multiplayer Real-Time — Prossima Fase (Fase 3)</h3>
          <p className="agwp-panel-desc">
            Stanze private con codice (es. <code>ANIME-4F2A</code>), limite rigido di{' '}
            <strong>8 giocatori</strong>, configurazione host (tipo indizi, timer 10s-45s,
            numero round 5-20) e classifica live via Socket.io.
          </p>
          <div className="agwp-pill">
            Server configurato: <code>{config.socketServerUrl || 'http://localhost:4000'}</code>
          </div>
        </section>
      )}
    </div>
  );
};
