import React, { useState, useMemo, useEffect, useRef } from 'react';
import { Search, Star, CornerDownLeft, X } from 'lucide-react';
import {
  SongEntry,
  ElementConfig,
  RankConfig,
  RoBeatsRank,
  hasDifficulty,
} from '../types';
import { getElementData } from '../constants/elements';
import { FramedSongCover } from './FramedSongCover';

export const DAILY_MISSION_RANKS: RoBeatsRank[] = [
  'Star',
  'Pro',
  'Amateur',
  'Novice',
  'Beginner',
];

interface SongQuickSearchPickerProps {
  category: string;
  allSongs: SongEntry[];
  selectedSongs: SongEntry[];
  elements: ElementConfig[];
  ranks: RankConfig[];
  activeDailyRank: RoBeatsRank;
  onChangeDailyRank: (rank: RoBeatsRank) => void;
  onAddSong: (song: SongEntry, difficulty: 'E' | 'N' | 'H', dailyRank?: RoBeatsRank) => void;
  isMax: boolean;
  isLoadingSongs?: boolean;
  showBrowsePanel: boolean;
  onCloseBrowsePanel: () => void;
}

function getAvailableDifficulties(song: SongEntry): Array<'E' | 'N' | 'H'> {
  const list: Array<'E' | 'N' | 'H'> = [];
  if (hasDifficulty(song.difficulty?.easy)) list.push('E');
  if (hasDifficulty(song.difficulty?.normal)) list.push('N');
  if (hasDifficulty(song.difficulty?.hard)) list.push('H');
  return list.length > 0 ? list : ['N'];
}

function getDefaultDifficultyForSong(song: SongEntry): 'E' | 'N' | 'H' {
  const avail = getAvailableDifficulties(song);
  if (avail.includes('N')) return 'N';
  return avail[0];
}

export const SongQuickSearchPicker: React.FC<SongQuickSearchPickerProps> = ({
  category,
  allSongs,
  selectedSongs,
  elements,
  ranks,
  activeDailyRank,
  onChangeDailyRank,
  onAddSong,
  isMax,
  isLoadingSongs = false,
  showBrowsePanel,
  onCloseBrowsePanel,
}) => {
  const [query, setQuery] = useState('');
  const [browseQuery, setBrowseQuery] = useState('');
  const [highlightedIndex, setHighlightedIndex] = useState(0);
  const [selectedDiff, setSelectedDiff] = useState<'E' | 'N' | 'H'>('N');
  const [isFocused, setIsFocused] = useState(false);

  const inputRef = useRef<HTMLInputElement | null>(null);
  const listContainerRef = useRef<HTMLDivElement | null>(null);

  // Live search results sorted with exact/prefix matches first
  const searchResults = useMemo(() => {
    const trimmed = query.trim().toLowerCase();
    if (!trimmed) return [];

    const scored: Array<{ song: SongEntry; score: number }> = [];
    for (const song of allSongs) {
      const titleLower = (song.title || '').toLowerCase();
      const artistLower = (song.artist || '').toLowerCase();
      const mapperLower = (song.mapper || '').toLowerCase();
      const elementLower = (song.element || '').toLowerCase();

      if (titleLower === trimmed) {
        scored.push({ song, score: 0 });
      } else if (titleLower.startsWith(trimmed)) {
        scored.push({ song, score: 1 });
      } else if (titleLower.includes(trimmed)) {
        scored.push({ song, score: 2 });
      } else if (artistLower.includes(trimmed)) {
        scored.push({ song, score: 3 });
      } else if (mapperLower.includes(trimmed) || elementLower.includes(trimmed)) {
        scored.push({ song, score: 4 });
      }
    }

    scored.sort((a, b) => a.score - b.score || a.song.title.localeCompare(b.song.title));
    return scored.slice(0, 25).map((item) => item.song);
  }, [allSongs, query]);

  // Browse drawer songs
  const browseResults = useMemo(() => {
    const trimmed = browseQuery.trim().toLowerCase();
    if (!trimmed) return allSongs.slice(0, 60);
    return allSongs
      .filter(
        (s) =>
          s.title.toLowerCase().includes(trimmed) ||
          s.artist.toLowerCase().includes(trimmed) ||
          (s.element && s.element.toLowerCase().includes(trimmed))
      )
      .slice(0, 60);
  }, [allSongs, browseQuery]);

  // Reset highlighted index & ensure valid default difficulty when results change
  useEffect(() => {
    setHighlightedIndex(0);
    if (searchResults.length > 0) {
      setSelectedDiff(getDefaultDifficultyForSong(searchResults[0]));
    }
  }, [searchResults]);

  // Sync valid difficulty whenever highlighted row changes
  useEffect(() => {
    const activeSong = searchResults[highlightedIndex];
    if (!activeSong) return;
    const avail = getAvailableDifficulties(activeSong);
    if (!avail.includes(selectedDiff)) {
      setSelectedDiff(getDefaultDifficultyForSong(activeSong));
    }
  }, [highlightedIndex, searchResults]);

  // Scroll highlighted row into view smoothly
  useEffect(() => {
    const container = listContainerRef.current;
    if (!container) return;
    const activeEl = container.querySelector<HTMLElement>(`[data-result-index="${highlightedIndex}"]`);
    if (activeEl) {
      activeEl.scrollIntoView({ block: 'nearest' });
    }
  }, [highlightedIndex]);

  const commitAdd = (song: SongEntry, diff: 'E' | 'N' | 'H', clearSearch: boolean) => {
    if (isMax) return;
    const avail = getAvailableDifficulties(song);
    const safeDiff = avail.includes(diff) ? diff : getDefaultDifficultyForSong(song);
    onAddSong(song, safeDiff, category === 'Daily mission' ? activeDailyRank : undefined);
    if (clearSearch) {
      setQuery('');
      setHighlightedIndex(0);
      inputRef.current?.focus();
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      setQuery('');
      return;
    }

    if (searchResults.length === 0) {
      if (e.key === 'Enter') {
        e.preventDefault();
      }
      return;
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlightedIndex((prev) => (prev + 1) % searchResults.length);
      return;
    }

    if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightedIndex((prev) => (prev - 1 + searchResults.length) % searchResults.length);
      return;
    }

    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      const activeSong = searchResults[highlightedIndex];
      if (!activeSong) return;
      const avail = getAvailableDifficulties(activeSong);
      if (avail.length > 1) {
        e.preventDefault();
        const curIdx = avail.indexOf(selectedDiff);
        const safeCur = curIdx === -1 ? 0 : curIdx;
        const delta = e.key === 'ArrowRight' ? 1 : -1;
        setSelectedDiff(avail[(safeCur + delta + avail.length) % avail.length]);
      }
      return;
    }

    if (e.key === 'Enter') {
      e.preventDefault();
      const activeSong = searchResults[highlightedIndex];
      if (activeSong && !isMax) {
        commitAdd(activeSong, selectedDiff, true);
      }
    }
  };

  const renderDifficultyButtons = (
    song: SongEntry,
    isHighlightedRow: boolean,
    clearOnAdd: boolean
  ) => {
    const diffs: Array<{ key: 'E' | 'N' | 'H'; label: string; val?: string | number | null }> = [
      { key: 'E', label: 'Easy', val: song.difficulty?.easy },
      { key: 'N', label: 'Normal', val: song.difficulty?.normal },
      { key: 'H', label: 'Hard', val: song.difficulty?.hard },
    ];

    return (
      <div className="flex items-center gap-1 shrink-0">
        {diffs.map(({ key, label, val }) => {
          const available = hasDifficulty(val);
          const isKeyboardSelected = isHighlightedRow && selectedDiff === key && available;

          const activeBtnStyle =
            key === 'E'
              ? isKeyboardSelected
                ? 'bg-emerald-500 text-white border-emerald-300 ring-2 ring-emerald-400/70 shadow-sm'
                : 'bg-emerald-50 dark:bg-emerald-950/60 hover:bg-emerald-500 text-emerald-700 dark:text-emerald-300 hover:text-white border-emerald-300 dark:border-emerald-700'
              : key === 'N'
              ? isKeyboardSelected
                ? 'bg-blue-500 text-white border-blue-300 ring-2 ring-blue-400/70 shadow-sm'
                : 'bg-blue-50 dark:bg-blue-950/60 hover:bg-blue-500 text-blue-700 dark:text-blue-300 hover:text-white border-blue-300 dark:border-blue-700'
              : isKeyboardSelected
              ? 'bg-red-500 text-white border-red-300 ring-2 ring-red-400/70 shadow-sm'
              : 'bg-red-50 dark:bg-red-950/60 hover:bg-red-500 text-red-700 dark:text-red-300 hover:text-white border-red-300 dark:border-red-700';

          return (
            <button
              key={key}
              type="button"
              disabled={!available || isMax}
              onMouseEnter={() => {
                if (isHighlightedRow && available) setSelectedDiff(key);
              }}
              onClick={(e) => {
                e.stopPropagation();
                if (available && !isMax) {
                  commitAdd(song, key, clearOnAdd);
                }
              }}
              className={`px-2 py-1 rounded-full text-[10px] font-bold border transition-all whitespace-nowrap ${
                !available || isMax
                  ? 'bg-slate-100 dark:bg-slate-800/60 text-slate-400 dark:text-slate-600 border-slate-200 dark:border-slate-800 cursor-not-allowed opacity-50'
                  : `cursor-pointer ${activeBtnStyle}`
              }`}
              title={available ? `Add ${song.title} (${label} ${val})` : `${label} not available`}
            >
              <span>{label}</span>
              {available && (
                <span className="ml-1 font-mono-numbers opacity-90">{String(val)}</span>
              )}
            </button>
          );
        })}
      </div>
    );
  };

  return (
    <div className="space-y-3 mb-4">
      {/* Daily Mission: 5 Rank Selector Buttons (auto-assigns chosen rank to searched/added songs) */}
      {category === 'Daily mission' && (
        <div className="p-2.5 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700/80 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold text-slate-700 dark:text-slate-200 uppercase tracking-wider flex items-center gap-1.5">
              <Star className="w-3.5 h-3.5 text-amber-500" />
              <span>Mission Per Rank</span>
            </span>
          </div>

          <div className="grid grid-cols-5 gap-1.5">
            {DAILY_MISSION_RANKS.map((rankName) => {
              const rankConfig = ranks.find(
                (r) => r.name.toLowerCase() === rankName.toLowerCase()
              );
              const isSelected = activeDailyRank === rankName;

              return (
                <button
                  key={rankName}
                  type="button"
                  onClick={() => {
                    onChangeDailyRank(rankName);
                    inputRef.current?.focus();
                  }}
                  className={`px-2 py-2 rounded-xl text-[11px] font-bold border transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                    isSelected
                      ? 'bg-[#14532D] text-white border-emerald-400 shadow-sm ring-2 ring-emerald-500/30'
                      : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-emerald-400 dark:hover:border-emerald-500'
                  }`}
                >
                  {rankConfig?.iconUrl ? (
                    <img
                      src={rankConfig.iconUrl}
                      alt={rankName}
                      className="w-3.5 h-3.5 object-contain shrink-0"
                    />
                  ) : (
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: rankConfig?.color || '#F59E0B' }}
                    />
                  )}
                  <span className="truncate">{rankName}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Primary Type-to-Search Song Input (applies to ALL Post Types) */}
      <div className="relative">
        <div className="relative">
          <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500 pointer-events-none" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            disabled={isMax}
            onFocus={() => setIsFocused(true)}
            onBlur={() => {
              setTimeout(() => setIsFocused(false), 180);
            }}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={isLoadingSongs ? 'Loading songs...' : 'Search a song...'}
            className="w-full pl-10 pr-24 py-2.5 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 disabled:opacity-60 disabled:cursor-not-allowed"
          />

          <div className="absolute right-2.5 top-1/2 -translate-y-1/2 flex items-center gap-1.5">
            {query && (
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  inputRef.current?.focus();
                }}
                className="p-1 rounded-full text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                aria-label="Clear search"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
            <span className="hidden sm:inline-flex items-center gap-1 text-[10px] font-mono text-slate-400 dark:text-slate-500 px-1.5 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
              <span>↑↓</span>
              <span>←→</span>
              <CornerDownLeft className="w-2.5 h-2.5" />
            </span>
          </div>
        </div>

        {/* Live Search Results Dropdown */}
        {query.trim().length > 0 && (isFocused || searchResults.length >= 0) && (
          <div
            ref={listContainerRef}
            className="mt-1.5 max-h-64 overflow-y-auto rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-lg divide-y divide-slate-100 dark:divide-slate-800"
          >
            {searchResults.length === 0 ? (
              <div className="p-4 text-center text-xs text-slate-500 dark:text-slate-400">
                No songs matching "{query.trim()}"
              </div>
            ) : (
              searchResults.map((song, idx) => {
                const isHighlighted = idx === highlightedIndex;
                const elData = getElementData(song.element || '', elements);
                const addedCount = selectedSongs.filter((s) => s.id === song.id).length;
                const previewDiff = isHighlighted
                  ? selectedDiff
                  : getDefaultDifficultyForSong(song);

                return (
                  <div
                    key={song.id}
                    data-result-index={idx}
                    onMouseEnter={() => setHighlightedIndex(idx)}
                    onMouseDown={(e) => {
                      e.preventDefault();
                    }}
                    onClick={() => {
                      if (!isMax) {
                        commitAdd(song, isHighlighted ? selectedDiff : getDefaultDifficultyForSong(song), true);
                      }
                    }}
                    className={`flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-2.5 transition-colors cursor-pointer ${
                      isHighlighted
                        ? 'bg-blue-50/90 dark:bg-blue-950/50'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/60'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <FramedSongCover
                        coverArt={
                          song.coverArt ||
                          song.coverArtNormal ||
                          song.coverArtEasy ||
                          song.coverArtHard ||
                          ''
                        }
                        difficulty={previewDiff}
                        song={song}
                        showDifficultyLevel={false}
                        showElementBadge={false}
                        badgeSize="xs"
                        className="w-9 h-9 shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                            {song.title}
                          </span>
                          {addedCount > 0 && (
                            <span className="text-[9px] px-1.5 py-0.5 rounded-full bg-blue-100 dark:bg-blue-900/70 text-blue-700 dark:text-blue-300 font-bold shrink-0">
                              x{addedCount}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 text-[10px] text-slate-500 dark:text-slate-400 truncate">
                          <span className="truncate">{song.artist}</span>
                          {elData && (
                            <>
                              <span>·</span>
                              <span className="font-semibold">{elData.name}</span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    {renderDifficultyButtons(song, isHighlighted, true)}
                  </div>
                );
              })
            )}
          </div>
        )}
      </div>

      {/* Optional Browse Songs Drawer (toggled by footer Browse Songs button next to Cancel) */}
      {showBrowsePanel && (
        <div className="p-3 bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-2xl space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
              Browse Full Song List
            </span>
            <button
              type="button"
              onClick={onCloseBrowsePanel}
              className="p-1 rounded-full text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-slate-700 cursor-pointer"
              aria-label="Close Browse Songs"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={browseQuery}
              onChange={(e) => setBrowseQuery(e.target.value)}
              placeholder="Filter song list by title, artist, or element..."
              className="w-full pl-8 pr-3 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-blue-500"
            />
          </div>

          <div className="max-h-52 overflow-y-auto space-y-1 pr-1">
            {browseResults.map((song) => {
              const addedCount = selectedSongs.filter((s) => s.id === song.id).length;
              const elData = getElementData(song.element || '', elements);

              return (
                <div
                  key={song.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-2 rounded-xl hover:bg-white dark:hover:bg-slate-900 border border-transparent hover:border-slate-200 dark:hover:border-slate-700 transition-colors"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <FramedSongCover
                      coverArt={
                        song.coverArt ||
                        song.coverArtNormal ||
                        song.coverArtEasy ||
                        song.coverArtHard ||
                        ''
                      }
                      difficulty={getDefaultDifficultyForSong(song)}
                      song={song}
                      showDifficultyLevel={false}
                      showElementBadge={false}
                      badgeSize="xs"
                      className="w-8 h-8 shrink-0"
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                          {song.title}
                        </span>
                        {addedCount > 0 && (
                          <span className="text-[9px] px-1.5 py-0.5 rounded-full bg-blue-100 dark:bg-blue-900/70 text-blue-700 dark:text-blue-300 font-bold">
                            x{addedCount}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 text-[10px] text-slate-500 dark:text-slate-400 truncate">
                        <span className="truncate">{song.artist}</span>
                        {elData && (
                          <>
                            <span>·</span>
                            <span>{elData.name}</span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  {renderDifficultyButtons(song, false, false)}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
