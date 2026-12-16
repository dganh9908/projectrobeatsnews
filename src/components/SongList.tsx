import React, { useState, useEffect } from 'react';
import { Song, ElementConfig, SongEntry, DifficultyFramesConfig, DEFAULT_DIFFICULTY_FRAMES, hasDifficulty } from '../types';
import { fetchSongsList, saveSong, deleteSong, fetchElementsList } from '../services/api';
import { fetchDifficultyFrames, adminResetOverrides } from '../services/fandomService';
import { useAuth } from '../context/AuthContext';
import { Music, Plus, Trash2, Edit2, Search, Image as ImageIcon, Eye, Sparkles, FileSpreadsheet, RefreshCw, CheckCircle2, AlertCircle, X } from 'lucide-react';
import { SongDetailsModal } from './SongDetailsModal';
import { FramedSongCover } from './FramedSongCover';
import { DEFAULT_GOOGLE_SHEET_URL } from '../constants/sheetSongs';
import { getElementData, normalizeElementName } from '../constants/elements';
import { fetchSongsFromGoogleSheet, ParsedSheetSong, clearLiveSheetCache } from '../services/googleSheetsService';
import { syncSongsBatchInFirestore } from '../services/firestoreService';
import { auth } from '../lib/firebase';

export const SongList: React.FC<{ onOpenAccount?: (tab?: 'login' | 'profile') => void }> = () => {
  const [songs, setSongs] = useState<Song[]>([]);
  const [elements, setElements] = useState<ElementConfig[]>([]);
  const [frames, setFrames] = useState<DifficultyFramesConfig>(DEFAULT_DIFFICULTY_FRAMES);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [selectedElement, setSelectedElement] = useState<string>('all');
  const [cardDiffView, setCardDiffView] = useState<Record<string, 'easy' | 'normal' | 'hard'>>({});
  
  // Modal for add / edit
  const [editingSong, setEditingSong] = useState<Partial<Song> | null>(null);
  const [showModal, setShowModal] = useState(false);
  const [modalPreviewDiff, setModalPreviewDiff] = useState<'easy' | 'normal' | 'hard'>('normal');

  // Modal for viewing / editing song details and frames
  const [selectedSongDetail, setSelectedSongDetail] = useState<SongEntry | null>(null);

  // Pagination for large song catalog
  const [visibleCount, setVisibleCount] = useState(60);

  // Google Sheets Sync Modal State
  const [showSheetModal, setShowSheetModal] = useState(false);
  const [sheetUrl, setSheetUrl] = useState(DEFAULT_GOOGLE_SHEET_URL);
  const [sheetPreview, setSheetPreview] = useState<ParsedSheetSong[] | null>(null);
  const [isFetchingSheet, setIsFetchingSheet] = useState(false);
  const [isSyncingSheet, setIsSyncingSheet] = useState(false);
  const [syncProgress, setSyncProgress] = useState<{ done: number; total: number } | null>(null);
  const [sheetError, setSheetError] = useState<string | null>(null);
  const [sheetSuccess, setSheetSuccess] = useState<string | null>(null);
  const [strictSheetCoverArt, setStrictSheetCoverArt] = useState<boolean>(true);

  const { isStaff, isAdmin } = useAuth();

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async (forceRefreshSheet: boolean = false) => {
    setLoading(true);
    try {
      const [songsData, elementsData, framesData] = await Promise.all([
        fetchSongsList(forceRefreshSheet).catch(() => []),
        fetchElementsList().catch(() => []),
        fetchDifficultyFrames().catch(() => DEFAULT_DIFFICULTY_FRAMES),
      ]);
      setSongs(songsData);
      setElements(elementsData);
      setFrames(framesData);
    } catch (err) {
      console.error('Error loading songs:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingSong || !editingSong.title) return;

    try {
      const singleCover = (editingSong.coverArt || editingSong.coverArtNormal || editingSong.coverArtEasy || editingSong.coverArtHard || '').trim();

      const payload: Partial<Song> = {
        ...editingSong,
        title: editingSong.title.trim(),
        artist: editingSong.artist?.trim() || 'Unknown Artist',
        mapper: editingSong.mapper?.trim() || 'Unknown',
        element: normalizeElementName(editingSong.element),
        coverArt: singleCover,
        coverArtNormal: singleCover,
        coverArtEasy: singleCover,
        coverArtHard: singleCover,
      };

      await saveSong(payload, editingSong.id);
      setShowModal(false);
      setEditingSong(null);
      loadData();
    } catch (err: any) {
      alert(err.message || 'Failed to save song');
    }
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm('Delete this song chart from database?')) return;
    try {
      await deleteSong(id);
      loadData();
    } catch (err: any) {
      alert(err.message || 'Failed to delete song');
    }
  };

  const handlePreviewSheet = async () => {
    setIsFetchingSheet(true);
    setSheetError(null);
    setSheetSuccess(null);
    try {
      clearLiveSheetCache();
      const parsed = await fetchSongsFromGoogleSheet(sheetUrl);
      setSheetPreview(parsed);
    } catch (err: any) {
      setSheetError(err?.message || 'Failed to read Google Sheet.');
      setSheetPreview(null);
    } finally {
      setIsFetchingSheet(false);
    }
  };

  const handleSyncSheetToFirestore = async () => {
    setIsSyncingSheet(true);
    setSheetError(null);
    setSheetSuccess(null);
    setSyncProgress(null);

    try {
      clearLiveSheetCache();
      const parsed = await fetchSongsFromGoogleSheet(sheetUrl);
      setSheetPreview(parsed);

      if (!auth.currentUser) {
        throw new Error('Please sign in with an Admin Google account to sync songs into Firebase Firestore.');
      }

      const result = await syncSongsBatchInFirestore(parsed, {
        preserveExistingMedia: !strictSheetCoverArt,
        onProgress: (done, total) => setSyncProgress({ done, total }),
      });

      adminResetOverrides();
      const coverCount = parsed.filter((s) => Boolean(s.coverArt)).length;
      setSheetSuccess(
        `Synced ${result.total} songs (${coverCount} cover art links) to Firebase Cloud Firestore (${result.created} new, ${result.updated} updated).`
      );
      await loadData(true);
    } catch (err: any) {
      setSheetError(err?.message || 'Failed to sync Google Sheet to Firestore.');
    } finally {
      setIsSyncingSheet(false);
    }
  };

  const filteredSongs = songs.filter((s) => {
    const matchSearch =
      s.title.toLowerCase().includes(search.toLowerCase()) ||
      s.artist.toLowerCase().includes(search.toLowerCase()) ||
      (s.mapper && s.mapper.toLowerCase().includes(search.toLowerCase()));
    const matchElement =
      selectedElement === 'all' ||
      normalizeElementName(s.element).toLowerCase() === selectedElement.toLowerCase();
    return matchSearch && matchElement;
  });

  useEffect(() => {
    setVisibleCount(60);
  }, [search, selectedElement]);

  const displayedSongs = filteredSongs.slice(0, visibleCount);

  return (
    <div className="space-y-6 max-w-6xl mx-auto px-4 sm:px-6 py-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2 font-display">
            <Music className="w-5 h-5 text-blue-600 dark:text-blue-400" />
            RoBeats Song Database & Difficulty Frames
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Per song 1 cover art, with color-coded difficulty frames (Easy green, Normal blue, Hard red).
          </p>
        </div>

        {isStaff && (
          <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
            {isAdmin && (
              <button
                type="button"
                onClick={() => {
                  setSheetError(null);
                  setSheetSuccess(null);
                  setSyncProgress(null);
                  setShowSheetModal(true);
                }}
                className="px-4 py-2 bg-emerald-50 dark:bg-emerald-950/60 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/60 font-semibold text-xs rounded-full flex items-center gap-1.5 transition cursor-pointer shadow-2xs"
              >
                <FileSpreadsheet className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                <span>Sync Google Sheet</span>
              </button>
            )}
            <button
              onClick={() => {
                setEditingSong({
                  title: '',
                  artist: '',
                  mapper: 'Unknown',
                  element: '',
                  difficulty: { easy: '1', normal: '5', hard: '12' },
                  coverArt: '',
                });
                setModalPreviewDiff('normal');
                setShowModal(true);
              }}
              className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs rounded-full flex items-center gap-1.5 transition cursor-pointer shadow-xs"
            >
              <Plus className="w-4 h-4" />
              Add New Song Chart
            </button>
          </div>
        )}
      </div>

      {/* Filter / Search Bar */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 absolute left-3.5 top-2.5 text-slate-400" />
          <input
            type="text"
            placeholder="Search by title, artist, or mapper..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-3 py-2 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-full text-xs text-slate-900 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15"
          />
        </div>

        {/* Element Filter Pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 max-w-full">
          <button
            onClick={() => setSelectedElement('all')}
            className={`px-3.5 py-1.5 rounded-full text-xs font-semibold border transition shrink-0 cursor-pointer ${
              selectedElement === 'all'
                ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            All Elements
          </button>
          {elements.map((el) => (
            <button
              key={el.name}
              onClick={() => setSelectedElement(el.name)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold border transition shrink-0 flex items-center gap-1.5 cursor-pointer ${
                selectedElement.toLowerCase() === el.name.toLowerCase()
                  ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                  : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              <span
                className="w-2 h-2 rounded-full"
                style={{ backgroundColor: el.hexColor || el.color || '#94A3B8' }}
              />
              {el.name}
            </button>
          ))}
        </div>
      </div>

      {/* Songs Grid */}
      {loading ? (
        <div className="p-12 text-center text-xs text-slate-500 dark:text-slate-400">Loading songs...</div>
      ) : filteredSongs.length === 0 ? (
        <div className="p-12 text-center text-xs text-slate-500 dark:text-slate-400 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800">
          No songs found matching your search.
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>
              Showing <strong className="text-slate-900 dark:text-white font-mono">{displayedSongs.length}</strong> of{' '}
              <strong className="text-slate-900 dark:text-white font-mono">{filteredSongs.length}</strong> songs
            </span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {displayedSongs.map((song) => {
            const diff = typeof song.difficulty === 'object' ? song.difficulty : {};
            const hasEasy = hasDifficulty(diff.easy);
            const hasNormal = hasDifficulty(diff.normal);
            const hasHard = hasDifficulty(diff.hard);

            let curDiff = cardDiffView[song.id] || (hasNormal ? 'normal' : hasHard ? 'hard' : hasEasy ? 'easy' : 'normal');
            if (curDiff === 'easy' && !hasEasy) {
              curDiff = hasNormal ? 'normal' : hasHard ? 'hard' : 'normal';
            }
            if (curDiff === 'hard' && !hasHard) {
              curDiff = hasNormal ? 'normal' : hasEasy ? 'easy' : 'normal';
            }

            const singleCover = song.coverArt || song.coverArtNormal || song.coverArtEasy || song.coverArtHard || '';

            return (
              <div
                key={song.id}
                className="p-4 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 shadow-2xs hover:shadow-md transition space-y-3 relative group"
              >
                <div className="flex items-start gap-3">
                  {/* Framed Cover Art Preview */}
                  <div className="shrink-0 pt-1.5 pr-1.5 pb-1">
                    <FramedSongCover
                      coverArt={singleCover}
                      difficulty={curDiff}
                      frames={frames}
                      song={song}
                      elements={elements}
                      hasEasyDifficulty={hasEasy}
                      showDifficultyLevel
                      showElementBadge
                      badgeSize="sm"
                      className="w-16 h-16 cursor-pointer"
                      onClick={() => setSelectedSongDetail(song)}
                    />
                  </div>

                  <div className="flex-1 min-w-0">
                    <h3 
                      onClick={() => setSelectedSongDetail(song)}
                      className="text-sm font-bold text-slate-900 dark:text-white truncate cursor-pointer hover:text-blue-600 dark:hover:text-blue-400 transition-colors"
                    >
                      {song.title}
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate">{song.artist}</p>
                    {song.mapper && (
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                        <span className="text-slate-400 dark:text-slate-500">Mapper:</span> {song.mapper === 'Official RoBeats' ? 'Unknown' : song.mapper}
                      </p>
                    )}
                  </div>
                </div>

                {/* Difficulty Frame View Switcher Pills */}
                <div className="flex items-center justify-between gap-1 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <div className="flex items-center gap-1">
                    <span className="text-[10px] text-slate-400 dark:text-slate-500 font-semibold mr-0.5">Frame:</span>
                    {hasEasy && (
                      <button
                        type="button"
                        onClick={() => setCardDiffView(prev => ({ ...prev, [song.id]: 'easy' }))}
                        className={`px-2 py-0.5 rounded-full text-[10px] font-mono cursor-pointer transition ${
                          curDiff === 'easy'
                            ? 'bg-emerald-600 text-white font-bold shadow-2xs'
                            : 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 border border-emerald-200 dark:border-emerald-800/60'
                        }`}
                      >
                        EZ {diff.easy}
                      </button>
                    )}
                    {hasNormal && (
                      <button
                        type="button"
                        onClick={() => setCardDiffView(prev => ({ ...prev, [song.id]: 'normal' }))}
                        className={`px-2 py-0.5 rounded-full text-[10px] font-mono cursor-pointer transition ${
                          curDiff === 'normal'
                            ? 'bg-blue-600 text-white font-bold shadow-2xs'
                            : 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-900/60 border border-blue-200 dark:border-blue-800/60'
                        }`}
                      >
                        NM {diff.normal}
                      </button>
                    )}
                    {hasHard && (
                      <button
                        type="button"
                        onClick={() => setCardDiffView(prev => ({ ...prev, [song.id]: 'hard' }))}
                        className={`px-2 py-0.5 rounded-full text-[10px] font-mono cursor-pointer transition ${
                          curDiff === 'hard'
                            ? 'bg-red-600 text-white font-bold shadow-2xs'
                            : 'bg-red-50 dark:bg-red-950/60 text-red-700 dark:text-red-300 hover:bg-red-100 dark:hover:bg-red-900/60 border border-red-200 dark:border-red-800/60'
                        }`}
                      >
                        HD {diff.hard}
                      </button>
                    )}
                    {!hasEasy && (
                      <span className="text-[9px] px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 font-mono">
                        No EZ (-)
                      </span>
                    )}
                  </div>

                  {(() => {
                    const elData = getElementData(song.element || '', elements);
                    if (!elData) return null;
                    return (
                      <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-semibold">
                        {elData.imageUrl && (
                          <img src={elData.imageUrl} alt={elData.name} className="w-3 h-3 object-contain" />
                        )}
                        {elData.name}
                      </span>
                    );
                  })()}
                </div>

                {/* Bottom Controls */}
                <div className="flex items-center justify-between pt-1">
                  <button
                    onClick={() => setSelectedSongDetail(song)}
                    className="text-[11px] text-blue-600 dark:text-blue-400 hover:text-blue-700 dark:hover:text-blue-300 flex items-center gap-1 font-semibold cursor-pointer"
                  >
                    <Eye className="w-3 h-3" />
                    <span>View & Edit Details</span>
                  </button>

                  {/* Admin controls */}
                  {isStaff && (
                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => {
                          setEditingSong({
                            ...song,
                            mapper: (!song.mapper || song.mapper === 'Official RoBeats') ? 'Unknown' : song.mapper,
                          });
                          setModalPreviewDiff('normal');
                          setShowModal(true);
                        }}
                        className="p-1.5 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      {isAdmin && (
                        <button
                          onClick={() => handleDelete(song.id)}
                          className="p-1.5 rounded-full hover:bg-rose-50 dark:hover:bg-rose-950/60 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
          </div>
          {visibleCount < filteredSongs.length && (
            <div className="flex justify-center pt-2">
              <button
                type="button"
                onClick={() => setVisibleCount((prev) => prev + 60)}
                className="px-5 py-2.5 rounded-full bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-blue-700 dark:text-blue-400 border border-slate-200 dark:border-slate-700 hover:border-blue-300 dark:hover:border-blue-600 text-xs font-semibold transition cursor-pointer shadow-2xs"
              >
                Load More Songs ({Math.min(60, filteredSongs.length - visibleCount)} more · {filteredSongs.length - visibleCount} remaining)
              </button>
            </div>
          )}
        </div>
      )}

      {/* Add / Edit Song Modal with Single Cover Art + 3 Difficulty Frame Previews */}
      {showModal && editingSong && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 dark:bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4" onClick={() => setShowModal(false)}>
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-lg p-5 space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2 font-display">
              <Music className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              <span>{editingSong.id ? 'Edit Song Chart & Cover Art' : 'Add New Song Chart'}</span>
            </h3>

            <form onSubmit={handleSave} className="space-y-4 text-xs">
              <div>
                <label className="text-slate-700 dark:text-slate-200 block mb-1 font-semibold">Song Title *</label>
                <input
                  type="text"
                  required
                  value={editingSong.title || ''}
                  onChange={(e) => setEditingSong({ ...editingSong, title: e.target.value })}
                  className="w-full px-3 py-2 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
                  placeholder="e.g. Monday Night Monsters"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-slate-700 dark:text-slate-200 block mb-1 font-semibold">Artist *</label>
                  <input
                    type="text"
                    required
                    value={editingSong.artist || ''}
                    onChange={(e) => setEditingSong({ ...editingSong, artist: e.target.value })}
                    className="w-full px-3 py-2 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
                    placeholder="e.g. FinnMK"
                  />
                </div>
                <div>
                  <label className="text-slate-700 dark:text-slate-200 block mb-1 font-semibold">Mapper</label>
                  <input
                    type="text"
                    value={editingSong.mapper || ''}
                    onChange={(e) => setEditingSong({ ...editingSong, mapper: e.target.value })}
                    className="w-full px-3 py-2 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
                    placeholder="Unknown"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="text-slate-700 dark:text-slate-200 block mb-1 font-semibold">Element</label>
                  <select
                    value={normalizeElementName(editingSong.element)}
                    onChange={(e) => setEditingSong({ ...editingSong, element: e.target.value })}
                    className="w-full px-3 py-2 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
                  >
                    <option value="">No Element</option>
                    {elements.map((el) => (
                      <option key={el.name} value={el.name}>
                        {el.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-slate-700 dark:text-slate-200 block mb-1 font-semibold">BPM</label>
                  <input
                    type="text"
                    value={editingSong.bpm || ''}
                    onChange={(e) => setEditingSong({ ...editingSong, bpm: e.target.value })}
                    className="w-full px-3 py-2 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
                    placeholder="e.g. 175"
                  />
                </div>
                <div>
                  <label className="text-slate-700 dark:text-slate-200 block mb-1 font-semibold">Duration</label>
                  <input
                    type="text"
                    value={editingSong.duration || ''}
                    onChange={(e) => setEditingSong({ ...editingSong, duration: e.target.value })}
                    className="w-full px-3 py-2 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
                    placeholder="e.g. 2:14"
                  />
                </div>
              </div>

              {/* Difficulties */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-slate-700 dark:text-slate-200 font-semibold">Difficulty Ratings</label>
                  <span className="text-[10px] text-slate-500 dark:text-slate-400 font-mono">Mark "-" if song lacks difficulty</span>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <span className="text-[10px] text-emerald-700 dark:text-emerald-400 block mb-1 font-bold">Easy Level ("-" if none)</span>
                    <input
                      type="text"
                      value={(editingSong.difficulty as any)?.easy !== undefined ? (editingSong.difficulty as any)?.easy : ''}
                      onChange={(e) =>
                        setEditingSong({
                          ...editingSong,
                          difficulty: { ...(editingSong.difficulty as any), easy: e.target.value },
                        })
                      }
                      className="w-full px-2 py-1.5 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-center text-slate-900 dark:text-white font-mono placeholder-slate-400 focus:outline-none focus:border-emerald-500"
                      placeholder="1 or -"
                    />
                  </div>
                  <div>
                    <span className="text-[10px] text-blue-700 dark:text-blue-400 block mb-1 font-bold">Normal Level ("-" if none)</span>
                    <input
                      type="text"
                      value={(editingSong.difficulty as any)?.normal !== undefined ? (editingSong.difficulty as any)?.normal : ''}
                      onChange={(e) =>
                        setEditingSong({
                          ...editingSong,
                          difficulty: { ...(editingSong.difficulty as any), normal: e.target.value },
                        })
                      }
                      className="w-full px-2 py-1.5 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-center text-slate-900 dark:text-white font-mono placeholder-slate-400 focus:outline-none focus:border-blue-500"
                      placeholder="8 or -"
                    />
                  </div>
                  <div>
                    <span className="text-[10px] text-red-700 dark:text-red-400 block mb-1 font-bold">Hard Level ("-" if none)</span>
                    <input
                      type="text"
                      value={(editingSong.difficulty as any)?.hard !== undefined ? (editingSong.difficulty as any)?.hard : ''}
                      onChange={(e) =>
                        setEditingSong({
                          ...editingSong,
                          difficulty: { ...(editingSong.difficulty as any), hard: e.target.value },
                        })
                      }
                      className="w-full px-2 py-1.5 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-center text-slate-900 dark:text-white font-mono placeholder-slate-400 focus:outline-none focus:border-red-500"
                      placeholder="16 or -"
                    />
                  </div>
                </div>
                <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-1.5">
                  Any song marked by admin with <code className="text-blue-700 dark:text-blue-300 font-bold bg-blue-50 dark:bg-blue-950/60 px-1 py-0.5 rounded">-</code> does not have that difficulty. Songs without Easy difficulty will omit the Easy frame.
                </p>
              </div>

              {/* SINGLE COVER ART INPUT */}
              <div className="p-3.5 bg-slate-50 dark:bg-slate-800/50 rounded-xl border border-slate-200 dark:border-slate-700/80 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                    <ImageIcon className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                    <span>Song Cover Art (1 Image Link)</span>
                  </span>
                  <span className="text-[10px] text-slate-500 dark:text-slate-400 font-mono">
                    Per song 1 cover art
                  </span>
                </div>

                <div className="space-y-1.5">
                  <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 block">
                    Cover Art Image URL
                  </label>
                  <input
                    type="url"
                    value={editingSong.coverArt || editingSong.coverArtNormal || ''}
                    onChange={(e) => setEditingSong({ 
                      ...editingSong, 
                      coverArt: e.target.value,
                      coverArtNormal: e.target.value,
                      coverArtEasy: e.target.value,
                      coverArtHard: e.target.value,
                    })}
                    className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white placeholder-slate-400 text-xs focus:outline-none focus:border-blue-500"
                    placeholder="https://... direct image link for song cover"
                  />
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Cover art automatically uses green (Easy), blue (Normal), and red (Hard) frames.
                  </p>
                </div>

                {/* Difficulty Frame Previews */}
                {(() => {
                  const editHasEasy = hasDifficulty((editingSong.difficulty as any)?.easy);
                  const editHasNormal = hasDifficulty((editingSong.difficulty as any)?.normal);
                  const editHasHard = hasDifficulty((editingSong.difficulty as any)?.hard);
                  const editCount = (editHasEasy ? 1 : 0) + (editHasNormal ? 1 : 0) + (editHasHard ? 1 : 0);
                  const editGridCols = editCount === 1 ? 'grid-cols-1 max-w-xs mx-auto' : editCount === 2 ? 'grid-cols-2' : 'grid-cols-3';

                  return (
                    <div className="pt-2 border-t border-slate-200 dark:border-slate-700 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] uppercase font-bold text-slate-500 dark:text-slate-400 tracking-wider flex items-center gap-1">
                          <Sparkles className="w-3 h-3 text-blue-600 dark:text-blue-400" />
                          <span>Difficulty Frame Previews</span>
                        </span>
                        <span className="text-[10px] text-slate-500 dark:text-slate-400">
                          Live frame preview
                        </span>
                      </div>

                      <div className={`grid ${editGridCols} gap-2`}>
                        {editHasEasy && (
                          <div 
                            onClick={() => setModalPreviewDiff('easy')}
                            className={`p-2 rounded-xl border flex flex-col items-center gap-1.5 cursor-pointer transition ${
                              modalPreviewDiff === 'easy'
                                ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-400 dark:border-emerald-600'
                                : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600'
                            }`}
                          >
                            <FramedSongCover
                              coverArt={editingSong.coverArt || editingSong.coverArtNormal || ''}
                              difficulty="easy"
                              frames={frames}
                              hasEasyDifficulty={editHasEasy}
                              className="w-14 h-14"
                              showDifficultyBadge
                            />
                            <span className="text-[10px] font-bold text-emerald-700 dark:text-emerald-400">Easy</span>
                          </div>
                        )}

                        {editHasNormal && (
                          <div 
                            onClick={() => setModalPreviewDiff('normal')}
                            className={`p-2 rounded-xl border flex flex-col items-center gap-1.5 cursor-pointer transition ${
                              modalPreviewDiff === 'normal'
                                ? 'bg-blue-50 dark:bg-blue-950/50 border-blue-400 dark:border-blue-600'
                                : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600'
                            }`}
                          >
                            <FramedSongCover
                              coverArt={editingSong.coverArt || editingSong.coverArtNormal || ''}
                              difficulty="normal"
                              frames={frames}
                              className="w-14 h-14"
                              showDifficultyBadge
                            />
                            <span className="text-[10px] font-bold text-blue-700 dark:text-blue-400">Normal</span>
                          </div>
                        )}

                        {editHasHard && (
                          <div 
                            onClick={() => setModalPreviewDiff('hard')}
                            className={`p-2 rounded-xl border flex flex-col items-center gap-1.5 cursor-pointer transition ${
                              modalPreviewDiff === 'hard'
                                ? 'bg-red-50 dark:bg-red-950/50 border-red-400 dark:border-red-600'
                                : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600'
                            }`}
                          >
                            <FramedSongCover
                              coverArt={editingSong.coverArt || editingSong.coverArtNormal || ''}
                              difficulty="hard"
                              frames={frames}
                              className="w-14 h-14"
                              showDifficultyBadge
                            />
                            <span className="text-[10px] font-bold text-red-700 dark:text-red-400">Hard</span>
                          </div>
                        )}
                      </div>

                      {!editHasEasy && (
                        <p className="text-[10px] text-slate-500 dark:text-slate-400 italic text-center">
                          Easy is marked "-" &rarr; Easy difficulty frame is excluded for this song.
                        </p>
                      )}
                    </div>
                  );
                })()}
              </div>

              {/* Form Buttons */}
              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 rounded-full bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-semibold cursor-pointer transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-full shadow-xs cursor-pointer transition-colors"
                >
                  Save Song Chart
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Song Details Modal */}
      {selectedSongDetail && (
        <SongDetailsModal
          song={selectedSongDetail}
          onClose={() => setSelectedSongDetail(null)}
          onSongUpdated={(updated) => {
            setSelectedSongDetail(updated);
            loadData();
          }}
        />
      )}

      {/* Google Sheets Sync Modal */}
      {showSheetModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 dark:bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4" onClick={() => setShowSheetModal(false)}>
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-xl p-5 space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <FileSpreadsheet className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                <div>
                  <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white font-display">
                    Sync Song List from Google Sheets
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Pulls song titles, artists, and Easy/Normal/Hard ratings into Firebase Cloud Firestore.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowSheetModal(false)}
                className="p-1.5 rounded-full text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2 text-xs">
              <label className="block text-slate-700 dark:text-slate-200 font-semibold">
                Google Spreadsheet URL or ID
              </label>
              <input
                type="text"
                value={sheetUrl}
                onChange={(e) => setSheetUrl(e.target.value)}
                placeholder="https://docs.google.com/spreadsheets/d/..."
                className="w-full px-3 py-2 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:border-emerald-500 font-mono text-[11px]"
              />
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Requires the Google Sheet to be shared as &quot;Anyone with the link can view&quot;. Cover art URLs and Elements in the Sheet are automatically synced to the website, News posts, and Firestore.
              </p>
              <label className="flex items-center gap-2 pt-1 text-[11px] text-slate-700 dark:text-slate-300 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={strictSheetCoverArt}
                  onChange={(e) => setStrictSheetCoverArt(e.target.checked)}
                  className="rounded border-slate-300 dark:border-slate-600 text-emerald-600 focus:ring-emerald-500"
                />
                <span>Use Google Sheet Cover Art &amp; Element strictly (empty cell clears old Firestore value)</span>
              </label>
            </div>

            {sheetError && (
              <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800/60 text-xs text-rose-700 dark:text-rose-300 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-rose-500 dark:text-rose-400 shrink-0 mt-0.5" />
                <span>{sheetError}</span>
              </div>
            )}

            {sheetSuccess && (
              <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800/60 text-xs text-emerald-800 dark:text-emerald-300 flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                <span>{sheetSuccess}</span>
              </div>
            )}

            {syncProgress && (
              <div className="space-y-1.5 text-xs">
                <div className="flex justify-between text-slate-600 dark:text-slate-300 font-mono text-[11px]">
                  <span>Syncing to Firebase Firestore...</span>
                  <span>
                    {syncProgress.done} / {syncProgress.total}
                  </span>
                </div>
                <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden border border-slate-200 dark:border-slate-700">
                  <div
                    className="h-full bg-emerald-600 transition-all"
                    style={{ width: `${Math.round((syncProgress.done / Math.max(1, syncProgress.total)) * 100)}%` }}
                  />
                </div>
              </div>
            )}

            {sheetPreview && (
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-800 dark:text-slate-100">
                    Sheet Preview ({sheetPreview.length} songs, {sheetPreview.filter((s) => Boolean(s.coverArt)).length} cover art links)
                  </span>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">Sample rows</span>
                </div>
                <div className="divide-y divide-slate-200 dark:divide-slate-700 text-[11px]">
                  {[
                    ...sheetPreview.filter((s) => Boolean(s.coverArt)).slice(0, 3),
                    ...sheetPreview.filter((s) => !s.coverArt).slice(0, 3),
                  ]
                    .slice(0, 5)
                    .map((item) => (
                      <div key={item.id} className="py-1.5 flex items-center justify-between gap-2.5">
                        <div className="flex items-center gap-2 min-w-0">
                          {item.coverArt ? (
                            <img
                              src={item.coverArt}
                              alt={item.title}
                              className="w-7 h-7 rounded-lg object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                            />
                          ) : (
                            <div className="w-7 h-7 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-[9px] text-slate-400 shrink-0">
                              —
                            </div>
                          )}
                          <div className="min-w-0">
                            <div className="font-semibold text-slate-900 dark:text-white truncate">{item.title}</div>
                            <div className="text-slate-500 dark:text-slate-400 truncate">{item.artist}</div>
                          </div>
                        </div>
                        <div className="font-mono text-slate-600 dark:text-slate-300 shrink-0">
                          {item.difficulty.easy} / {item.difficulty.normal} / {item.difficulty.hard}
                        </div>
                      </div>
                    ))}
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                disabled={isFetchingSheet || isSyncingSheet}
                onClick={handlePreviewSheet}
                className="px-4 py-2 rounded-full bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50 transition-colors"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isFetchingSheet ? 'animate-spin' : ''}`} />
                <span>{isFetchingSheet ? 'Reading Sheet...' : 'Preview Sheet'}</span>
              </button>
              <button
                type="button"
                disabled={isFetchingSheet || isSyncingSheet}
                onClick={handleSyncSheetToFirestore}
                className="px-4 py-2 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50 transition-colors"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>{isSyncingSheet ? 'Syncing to Firestore...' : 'Sync to Firebase Firestore'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
