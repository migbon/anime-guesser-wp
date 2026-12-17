import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Loader2, Search, Sparkles, X } from 'lucide-react';
import type { AnimeEntry, AnimeSearchResult, DataSourceMode } from '../types/anime';
import { searchAniListAnime } from '../services/anilist';
import { mergeAnimeCatalogs } from '../services/catalog';
import { normalizeText } from '../utils/normalize';
import { buildAnimeIndex, searchAnimeIndex } from '../utils/searchAnime';

export interface AutocompleteInputProps {
  catalog: AnimeEntry[];
  onCatalogExpand?: (merged: AnimeEntry[]) => void;
  onSelect: (result: AnimeSearchResult) => void;
  dataSourceMode?: DataSourceMode;
  excludedIds?: number[];
  placeholder?: string;
  disabled?: boolean;
  maxResults?: number;
}

export const AutocompleteInput: React.FC<AutocompleteInputProps> = ({
  catalog,
  onCatalogExpand,
  onSelect,
  dataSourceMode = 'hybrid',
  excludedIds = [],
  placeholder = 'Cerca anime (es. Tensura, SnK, JJK, FMAB, Frieren)...',
  disabled = false,
  maxResults = 8,
}) => {
  const [query, setQuery] = useState('');
  const [isOpen, setIsOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [isSearchingRemote, setIsSearchingRemote] = useState(false);
  const [remoteError, setRemoteError] = useState<string | null>(null);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const remoteCacheRef = useRef<Map<string, AnimeEntry[]>>(new Map());

  const listboxId = useId();
  const excludedSet = useMemo(() => new Set(excludedIds), [excludedIds]);

  const index = useMemo(() => buildAnimeIndex(catalog), [catalog]);

  const results = useMemo(() => {
    if (!query.trim()) {
      return [];
    }
    const raw = searchAnimeIndex(index, query, maxResults + excludedSet.size);
    return raw.filter((item) => !excludedSet.has(item.anime.id)).slice(0, maxResults);
  }, [index, query, maxResults, excludedSet]);

  useEffect(() => {
    setActiveIndex(0);
  }, [results.length, query]);

  // Chiude il dropdown cliccando fuori
  useEffect(() => {
    const handlePointerDown = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    return () => document.removeEventListener('mousedown', handlePointerDown);
  }, []);

  // Ricerca live su AniList con debounce quando dataSourceMode != 'local'
  useEffect(() => {
    if (dataSourceMode === 'local') {
      setIsSearchingRemote(false);
      setRemoteError(null);
      return;
    }

    const normalized = normalizeText(query);
    if (normalized.length < 2) {
      setIsSearchingRemote(false);
      setRemoteError(null);
      return;
    }

    if (remoteCacheRef.current.has(normalized)) {
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setIsSearchingRemote(true);
      setRemoteError(null);
      try {
        const remoteItems = await searchAniListAnime(query, 10, controller.signal);
        remoteCacheRef.current.set(normalized, remoteItems);
        if (remoteItems.length > 0 && onCatalogExpand) {
          onCatalogExpand(mergeAnimeCatalogs(catalog, remoteItems));
        }
      } catch (err) {
        if ((err as Error).name !== 'AbortError') {
          setRemoteError('AniList non raggiungibile: uso il catalogo locale');
        }
      } finally {
        setIsSearchingRemote(false);
      }
    }, 260);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query, dataSourceMode, catalog, onCatalogExpand]);

  const handleSelectItem = (item: AnimeSearchResult) => {
    onSelect(item);
    setQuery('');
    setIsOpen(false);
    setActiveIndex(0);
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (!isOpen && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
      setIsOpen(true);
      return;
    }

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActiveIndex((prev) => (results.length > 0 ? (prev + 1) % results.length : 0));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActiveIndex((prev) =>
        results.length > 0 ? (prev - 1 + results.length) % results.length : 0
      );
    } else if (event.key === 'Enter') {
      if (isOpen && results[activeIndex]) {
        event.preventDefault();
        handleSelectItem(results[activeIndex]);
      }
    } else if (event.key === 'Escape') {
      setIsOpen(false);
    }
  };

  const showDropdown = isOpen && query.trim().length > 0;

  return (
    <div className="agwp-autocomplete" ref={containerRef}>
      <div className={`agwp-input-shell ${isOpen ? 'is-focused' : ''}`}>
        <Search className="agwp-input-icon" size={18} aria-hidden="true" />
        <input
          ref={inputRef}
          type="text"
          className="agwp-input"
          value={query}
          disabled={disabled}
          placeholder={placeholder}
          role="combobox"
          aria-expanded={showDropdown}
          aria-controls={listboxId}
          aria-autocomplete="list"
          aria-activedescendant={
            showDropdown && results[activeIndex]
              ? `${listboxId}-opt-${results[activeIndex].anime.id}`
              : undefined
          }
          onFocus={() => setIsOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value);
            setIsOpen(true);
          }}
          onKeyDown={handleKeyDown}
        />

        {isSearchingRemote && (
          <span className="agwp-input-spinner" title="Ricerca AniList in corso...">
            <Loader2 size={16} className="agwp-spin" />
          </span>
        )}

        {query.length > 0 && !disabled && (
          <button
            type="button"
            className="agwp-clear-btn"
            aria-label="Svuota ricerca"
            onClick={() => {
              setQuery('');
              setRemoteError(null);
              inputRef.current?.focus();
            }}
          >
            <X size={15} />
          </button>
        )}
      </div>

      {showDropdown && (
        <div className="agwp-dropdown" id={listboxId} role="listbox">
          {results.length === 0 ? (
            <div className="agwp-dropdown-empty">
              {isSearchingRemote ? (
                <span>Ricerca su AniList in corso...</span>
              ) : (
                <span>Nessun anime trovato per "{query}"</span>
              )}
            </div>
          ) : (
            results.map((item, idx) => {
              const primaryTitle = item.anime.titles.english || item.anime.titles.romaji;
              const secondaryTitle =
                item.anime.titles.english &&
                item.anime.titles.english !== item.anime.titles.romaji
                  ? item.anime.titles.romaji
                  : item.anime.titles.native || null;
              const isSelected = idx === activeIndex;

              return (
                <button
                  key={item.anime.id}
                  id={`${listboxId}-opt-${item.anime.id}`}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  className={`agwp-dropdown-item ${isSelected ? 'is-active' : ''}`}
                  onMouseEnter={() => setActiveIndex(idx)}
                  onMouseDown={(e) => {
                    // Previene blur prima del click
                    e.preventDefault();
                    handleSelectItem(item);
                  }}
                >
                  <div className="agwp-thumb">
                    {item.anime.coverImage ? (
                      <img
                        src={item.anime.coverImage}
                        alt={primaryTitle}
                        loading="lazy"
                      />
                    ) : (
                      <span className="agwp-thumb-fallback">
                        {primaryTitle.slice(0, 2).toUpperCase()}
                      </span>
                    )}
                  </div>

                  <div className="agwp-item-meta">
                    <div className="agwp-item-title">{primaryTitle}</div>
                    {secondaryTitle && (
                      <div className="agwp-item-subtitle">{secondaryTitle}</div>
                    )}
                    <div className="agwp-item-tags">
                      <span className="agwp-badge agwp-badge-match">
                        <Sparkles size={11} />
                        {item.matchReason}
                      </span>
                      {item.anime.year && (
                        <span className="agwp-badge">{item.anime.year}</span>
                      )}
                      {item.anime.studios[0] && (
                        <span className="agwp-badge">{item.anime.studios[0]}</span>
                      )}
                    </div>
                  </div>
                </button>
              );
            })
          )}

          {remoteError && (
            <div className="agwp-dropdown-footer">{remoteError}</div>
          )}
        </div>
      )}
    </div>
  );
};
