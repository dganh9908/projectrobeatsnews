import React, { useState, useEffect } from 'react';
import {
  X,
  Sparkles,
  Trash2,
  Check,
  Shield,
  Crown,
  AlertCircle,
  GripVertical,
  ArrowUp,
  ArrowDown,
  Star,
  Zap,
  Trophy,
  ListMusic,
} from 'lucide-react';
import {
  NewsArticle,
  SongEntry,
  ElementConfig,
  RankConfig,
  RoBeatsRank,
  hasDifficulty,
} from '../types';
import { useAuth } from '../context/AuthContext';
import { fetchSongList, fetchElementsList, fetchRanksList } from '../services/fandomService';
import { getElementData } from '../constants/elements';
import { SongDetailsModal } from './SongDetailsModal';
import { FramedSongCover } from './FramedSongCover';
import { SongQuickSearchPicker, DAILY_MISSION_RANKS } from './SongQuickSearchPicker';
import { safeJson } from '../utils/safeJson';
import { auth } from '../lib/firebase';
import { createPostInFirestore, getFirebaseIdToken } from '../services/firestoreService';
import {
  buildAutoPostTitle,
  requiresWeekNumberCategory,
} from '../utils/robeatsTime';

export type PostCategoryType = 'Daily mission' | 'Weekly mission' | 'Weekly Leaderboard';

interface CreatePostModalProps {
  isOpen: boolean;
  onClose: () => void;
  onPostCreated: (post: NewsArticle) => void;
}

export const CreatePostModal: React.FC<CreatePostModalProps> = ({
  isOpen,
  onClose,
  onPostCreated,
}) => {
  const { user, token } = useAuth();

  const [category, setCategory] = useState<PostCategoryType>('Daily mission');
  const [activeDailyRank, setActiveDailyRank] = useState<RoBeatsRank>('Star');
  const [weekNumber, setWeekNumber] = useState('');
  const [selectedSongs, setSelectedSongs] = useState<SongEntry[]>([]);

  const [elements, setElements] = useState<ElementConfig[]>([]);
  const [ranks, setRanks] = useState<RankConfig[]>([]);

  const [draggedSongIdx, setDraggedSongIdx] = useState<number | null>(null);

  const [allAvailableSongs, setAllAvailableSongs] = useState<SongEntry[]>([]);
  const [isLoadingSongs, setIsLoadingSongs] = useState(false);
  const [showSongPicker, setShowSongPicker] = useState(false);
  const [selectedSongDetail, setSelectedSongDetail] = useState<SongEntry | null>(null);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleSelectCategory = (newCat: PostCategoryType) => {
    setCategory(newCat);
    setErrorMessage(null);
    if (newCat === 'Weekly mission') {
      setSelectedSongs((prev) => {
        const sliced = prev.slice(0, 2);
        return sliced.map((s, i) => ({
          ...s,
          missionRank: i === 0 ? ('Star' as RoBeatsRank) : ('Pro' as RoBeatsRank),
        }));
      });
    } else if (newCat === 'Weekly Leaderboard') {
      setSelectedSongs((prev) => prev.slice(0, 8));
    }
  };

  const needsWeekNumber = requiresWeekNumberCategory(category);
  const isMaxSongs =
    (category === 'Weekly mission' && selectedSongs.length >= 2) ||
    (category === 'Weekly Leaderboard' && selectedSongs.length >= 8);

  useEffect(() => {
    if (isOpen) {
      setIsLoadingSongs(true);
      Promise.all([
        fetchSongList(),
        fetchElementsList(),
        fetchRanksList().catch(() => []),
      ])
        .then(([songs, elList, rankList]) => {
          setAllAvailableSongs(songs);
          setElements(elList);
          if (Array.isArray(rankList) && rankList.length > 0) {
            setRanks(rankList);
          }
        })
        .catch((err: any) => {
          console.error('Failed to load data for post creator', err);
        })
        .finally(() => {
          setIsLoadingSongs(false);
        });
    }
  }, [isOpen]);

  const handleAddSong = (
    song: SongEntry,
    difficulty: 'E' | 'N' | 'H' = 'N',
    dailyRank?: RoBeatsRank
  ) => {
    if (category === 'Weekly mission' && selectedSongs.length >= 2) {
      setErrorMessage('Weekly Missions can add only 2 songs.');
      return;
    }
    if (category === 'Weekly Leaderboard' && selectedSongs.length >= 8) {
      setErrorMessage('Weekly Leaderboard can add only 8 songs.');
      return;
    }
    setErrorMessage(null);
    const instanceKey = `${song.id}_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;

    setSelectedSongs((prev) => {
      const newIdx = prev.length;
      let initialRank: RoBeatsRank | undefined = undefined;
      if (category === 'Weekly mission') {
        initialRank = newIdx === 0 ? 'Star' : 'Pro';
      } else if (category === 'Daily mission') {
        initialRank = dailyRank || activeDailyRank;
      }

      return [
        ...prev,
        {
          ...song,
          uniqueKey: instanceKey,
          chosenDifficulty: difficulty,
          missionRank: initialRank,
        },
      ];
    });
  };

  const handleSetSongDifficulty = (uniqueKeyOrId: string, diff: 'E' | 'N' | 'H') => {
    setSelectedSongs((prev) =>
      prev.map((s) => {
        if ((s.uniqueKey || s.id) !== uniqueKeyOrId) return s;
        if (diff === 'E' && !hasDifficulty(s.difficulty?.easy)) return s;
        if (diff === 'H' && !hasDifficulty(s.difficulty?.hard)) return s;
        if (diff === 'N' && !hasDifficulty(s.difficulty?.normal)) return s;
        return { ...s, chosenDifficulty: diff };
      })
    );
  };

  const handleSetSongRank = (uniqueKeyOrId: string, rank?: RoBeatsRank) => {
    setSelectedSongs((prev) => {
      const idx = prev.findIndex((s) => (s.uniqueKey || s.id) === uniqueKeyOrId);
      if (category === 'Weekly mission') {
        if (idx === 0) return prev.map((s, i) => (i === 0 ? { ...s, missionRank: 'Star' as RoBeatsRank } : s));
        if (idx === 1) return prev.map((s, i) => (i === 1 ? { ...s, missionRank: 'Pro' as RoBeatsRank } : s));
      }
      return prev.map((s, i) => {
        if (i !== idx) return s;
        return {
          ...s,
          missionRank: rank,
        };
      });
    });
  };

  const handleToggleSongNoMisses = (uniqueKeyOrId: string) => {
    setSelectedSongs((prev) =>
      prev.map((s) => {
        if ((s.uniqueKey || s.id) !== uniqueKeyOrId) return s;
        const current = Boolean(s.noMisses || s.isNoMisses);
        return {
          ...s,
          noMisses: !current,
          isNoMisses: !current,
        };
      })
    );
  };

  const handleSetSongRequiredScore = (uniqueKeyOrId: string, score: string) => {
    setSelectedSongs((prev) =>
      prev.map((s) => ((s.uniqueKey || s.id) === uniqueKeyOrId ? { ...s, requiredScore: score } : s))
    );
  };

  const handleRemoveSong = (uniqueKeyOrId: string) => {
    setSelectedSongs((prev) => {
      const filtered = prev.filter((s) => (s.uniqueKey || s.id) !== uniqueKeyOrId);
      if (category === 'Weekly mission') {
        return filtered.map((s, i) => {
          if (i === 0) return { ...s, missionRank: 'Star' as RoBeatsRank };
          if (i === 1) return { ...s, missionRank: 'Pro' as RoBeatsRank };
          return s;
        });
      }
      return filtered;
    });
  };

  const handleMoveSong = (index: number, direction: 'up' | 'down') => {
    setSelectedSongs((prev) => {
      const targetIndex = direction === 'up' ? index - 1 : index + 1;
      if (targetIndex < 0 || targetIndex >= prev.length) return prev;
      const copy = [...prev];
      const item = copy[index];
      copy[index] = copy[targetIndex];
      copy[targetIndex] = item;
      if (category === 'Weekly mission') {
        return copy.map((s, i) => ({
          ...s,
          missionRank: i === 0 ? ('Star' as RoBeatsRank) : ('Pro' as RoBeatsRank),
        }));
      }
      return copy;
    });
  };

  const handleSongDragStart = (e: React.DragEvent, index: number) => {
    setDraggedSongIdx(index);
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleSongDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
  };

  const handleSongDrop = (e: React.DragEvent, targetIndex: number) => {
    e.preventDefault();
    if (draggedSongIdx === null || draggedSongIdx === targetIndex) return;
    setSelectedSongs((prev) => {
      const list = [...prev];
      const [moved] = list.splice(draggedSongIdx, 1);
      list.splice(targetIndex, 0, moved);
      if (category === 'Weekly mission') {
        return list.map((s, i) => ({
          ...s,
          missionRank: i === 0 ? ('Star' as RoBeatsRank) : ('Pro' as RoBeatsRank),
        }));
      }
      return list;
    });
    setDraggedSongIdx(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (requiresWeekNumberCategory(category) && !weekNumber.trim()) {
      setErrorMessage('Please enter the Week Number.');
      return;
    }
    if (selectedSongs.length === 0) {
      setErrorMessage('Please select at least 1 song for the post.');
      return;
    }
    if (category === 'Weekly mission' && selectedSongs.length > 2) {
      setErrorMessage('Weekly Mission post can add only 2 songs.');
      return;
    }
    if (category === 'Weekly Leaderboard' && selectedSongs.length > 8) {
      setErrorMessage('Weekly Leaderboard post can add only 8 songs.');
      return;
    }

    setIsSubmitting(true);
    setErrorMessage(null);

    try {
      const finalSongs: SongEntry[] = selectedSongs.map((s, idx) => ({
        ...s,
        missionRank:
          category === 'Weekly mission'
            ? idx === 0
              ? ('Star' as RoBeatsRank)
              : ('Pro' as RoBeatsRank)
            : category === 'Daily mission'
            ? s.missionRank || activeDailyRank
            : undefined,
        noMisses: category === 'Daily mission' ? Boolean(s.noMisses || s.isNoMisses) || undefined : undefined,
        isNoMisses: category === 'Daily mission' ? Boolean(s.noMisses || s.isNoMisses) || undefined : undefined,
        requiredScore: category === 'Weekly mission' ? String(s.requiredScore ?? '').trim() || undefined : undefined,
      }));
      const finalCover = selectedSongs[0]?.coverArt || undefined;

      const nowIso = new Date().toISOString();
      const finalTitle = buildAutoPostTitle(category, nowIso, weekNumber);

      const postId = `post_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
      const payload = {
        id: postId,
        title: finalTitle,
        category,
        content: '',
        songs: finalSongs,
        tags: [
          category,
          'RoBeats',
          category === 'Weekly Leaderboard' ? 'Leaderboard' : 'Missions',
        ],
        coverImage: finalCover || undefined,
        publishedAt: nowIso,
      };

      let createdPost: NewsArticle | null = null;

      if (auth.currentUser) {
        const baseArticle: NewsArticle = {
          ...payload,
          id: postId,
          author: {
            name: user?.displayName || user?.username || 'Staff Member',
            role: user?.role === 'admin' ? 'Admin' : 'Staff',
            avatar: user?.avatar || '',
          },
          publishedAt: nowIso,
          updatedAt: nowIso,
          status: 'published',
          views: 1,
          reactions: {},
        };
        createdPost = await createPostInFirestore(baseArticle);
      } else {
        const fbToken = await getFirebaseIdToken();
        const res = await fetch('/api/news', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
            ...(fbToken ? { 'X-Firebase-Token': fbToken } : {}),
          },
          body: JSON.stringify(payload),
        });

        if (!res.ok) {
          const errorData = await safeJson(res, {});
          throw new Error(errorData?.error || 'Failed to create post');
        }
        createdPost = await safeJson(res, null);
      }

      if (createdPost) {
        onPostCreated(createdPost);
      }
      setWeekNumber('');
      setSelectedSongs([]);
      setShowSongPicker(false);
      onClose();
    } catch (err: any) {
      setErrorMessage(err.message || 'Error creating post');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/65 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50/80 dark:bg-slate-900/90">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-full bg-blue-50 dark:bg-blue-950/70 border border-blue-200 dark:border-blue-800 flex items-center justify-center text-blue-600 dark:text-blue-400">
              <Sparkles className="w-4 h-4" />
            </div>
            <div className="flex items-center gap-2">
              <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white font-display">
                Create New Post
              </h3>
              {user?.role === 'admin' ? (
                <span className="flex items-center gap-1 text-[10px] font-bold uppercase px-2.5 py-0.5 rounded-full bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                  <Crown className="w-3 h-3" /> Admin
                </span>
              ) : (
                <span className="flex items-center gap-1 text-[10px] font-bold uppercase px-2.5 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                  <Shield className="w-3 h-3" /> Staff
                </span>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-full text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Error Notice */}
        {errorMessage && (
          <div className="px-6 py-2.5 bg-rose-50 dark:bg-rose-950/60 border-b border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-500" />
            <span>{errorMessage}</span>
          </div>
        )}

        {/* Scrollable Form Content */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-5">
          {/* Category Selector */}
          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-2">
              SELECT POST TYPE
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <button
                type="button"
                onClick={() => handleSelectCategory('Daily mission')}
                className={`p-3 rounded-xl border text-left cursor-pointer flex items-center justify-between transition-all ${
                  category === 'Daily mission'
                    ? 'bg-[#14532D] border-emerald-500 text-white shadow-sm'
                    : 'bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 hover:border-emerald-400 text-slate-700 dark:text-slate-200 hover:bg-emerald-50/50 dark:hover:bg-emerald-950/30'
                }`}
              >
                <span className="text-xs font-bold block">Daily Mission</span>
                {category === 'Daily mission' && (
                  <span className="w-2 h-2 rounded-full bg-emerald-300 shrink-0" />
                )}
              </button>

              <button
                type="button"
                onClick={() => handleSelectCategory('Weekly mission')}
                className={`p-3 rounded-xl border text-left cursor-pointer flex items-center justify-between transition-all ${
                  category === 'Weekly mission'
                    ? 'bg-[#713F12] border-amber-500 text-white shadow-sm'
                    : 'bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 hover:border-amber-400 text-slate-700 dark:text-slate-200 hover:bg-amber-50/50 dark:hover:bg-amber-950/30'
                }`}
              >
                <span className="text-xs font-bold block">Weekly Mission</span>
                {category === 'Weekly mission' && (
                  <span className="w-2 h-2 rounded-full bg-amber-300 shrink-0" />
                )}
              </button>

              <button
                type="button"
                onClick={() => handleSelectCategory('Weekly Leaderboard')}
                className={`p-3 rounded-xl border text-left cursor-pointer flex items-center justify-between transition-all ${
                  category === 'Weekly Leaderboard'
                    ? 'bg-[#155E75] border-cyan-500 text-white shadow-sm'
                    : 'bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 hover:border-cyan-400 text-slate-700 dark:text-slate-200 hover:bg-cyan-50/50 dark:hover:bg-cyan-950/30'
                }`}
              >
                <span className="text-xs font-bold block">Weekly Leaderboard</span>
                {category === 'Weekly Leaderboard' && (
                  <span className="w-2 h-2 rounded-full bg-cyan-300 shrink-0" />
                )}
              </button>
            </div>
          </div>

          {/* Week Number (only for Weekly Mission & Weekly Leaderboard; Post Title Preview removed) */}
          {needsWeekNumber && (
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5">
                Week Number
              </label>
              <input
                type="text"
                value={weekNumber}
                onChange={(e) => setWeekNumber(e.target.value)}
                maxLength={32}
                placeholder="Enter Week Number (e.g. 12)"
                className="w-full px-3.5 py-2.5 text-xs bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
              />
            </div>
          )}

          {/* Song Search & Selected Songs Section */}
          <div className="pt-3 border-t border-slate-200 dark:border-slate-800">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <div>
                <div className="flex items-center gap-2">
                  <label className="block text-xs font-bold text-slate-800 dark:text-slate-100 uppercase tracking-wider">
                    Add Songs ({selectedSongs.length}
                    {category === 'Weekly mission' ? '/2' : category === 'Weekly Leaderboard' ? '/8' : ''})
                  </label>
                  {isMaxSongs && (
                    <span className="text-[10px] font-bold text-amber-800 dark:text-amber-300 px-2.5 py-0.5 rounded-full bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 uppercase tracking-wider font-mono">
                      Limit Reached ({category === 'Weekly mission' ? '2/2' : '8/8'})
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Type-to-Search Song Picker with Keyboard Navigation & Daily Mission 5-Rank Bar */}
            <SongQuickSearchPicker
              category={category}
              allSongs={allAvailableSongs}
              selectedSongs={selectedSongs}
              elements={elements}
              ranks={ranks}
              activeDailyRank={activeDailyRank}
              onChangeDailyRank={setActiveDailyRank}
              onAddSong={handleAddSong}
              isMax={isMaxSongs}
              isLoadingSongs={isLoadingSongs}
              showBrowsePanel={showSongPicker}
              onCloseBrowsePanel={() => setShowSongPicker(false)}
            />

            {/* Selected Songs Preview List */}
            {selectedSongs.length === 0 ? (
              <div className="p-6 text-center border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 rounded-2xl text-slate-500 dark:text-slate-400 text-xs">
                No songs selected yet
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {selectedSongs.map((song, idx) => {
                  const elData = getElementData(song.element || '', elements);
                  const chosen = song.chosenDifficulty || 'N';
                  const songKey = song.uniqueKey || `${song.id}-${idx}`;
                  const isNoMisses = Boolean(song.noMisses || song.isNoMisses);

                  return (
                    <div
                      key={songKey}
                      draggable
                      onDragStart={(e) => handleSongDragStart(e, idx)}
                      onDragOver={handleSongDragOver}
                      onDrop={(e) => handleSongDrop(e, idx)}
                      className="p-3 bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700/80 rounded-2xl space-y-2 hover:border-slate-300 dark:hover:border-slate-600 transition-colors"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="cursor-grab active:cursor-grabbing text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-0.5 shrink-0">
                            <GripVertical className="w-3.5 h-3.5" />
                          </span>
                          <div className="pt-1 pr-1 shrink-0">
                            <FramedSongCover
                              coverArt={
                                song.coverArt ||
                                song.coverArtNormal ||
                                song.coverArtEasy ||
                                song.coverArtHard ||
                                ''
                              }
                              difficulty={chosen}
                              song={song}
                              isNoMisses={isNoMisses}
                              showDifficultyLevel
                              showElementBadge={false}
                              badgeSize="xs"
                              className="w-10 h-10"
                              onClick={() => setSelectedSongDetail(song)}
                            >
                              <span
                                className={`absolute top-0.5 left-0.5 px-1 py-0.5 rounded-md font-mono-numbers font-black text-[9px] leading-none z-20 ${
                                  category === 'Weekly Leaderboard'
                                    ? 'bg-cyan-600 text-white'
                                    : 'bg-slate-950/85 text-white'
                                }`}
                              >
                                #{idx + 1}
                              </span>
                            </FramedSongCover>
                          </div>
                          <div
                            onClick={() => setSelectedSongDetail(song)}
                            className="min-w-0 cursor-pointer"
                          >
                            <h5 className="text-xs font-bold text-slate-900 dark:text-white truncate hover:text-blue-600 dark:hover:text-blue-400 transition-colors">
                              {song.title}
                            </h5>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                              {song.artist}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-0.5 shrink-0">
                          {idx > 0 && (
                            <button
                              type="button"
                              onClick={() => handleMoveSong(idx, 'up')}
                              className="p-1 rounded-full text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
                            >
                              <ArrowUp className="w-3 h-3" />
                            </button>
                          )}
                          {idx < selectedSongs.length - 1 && (
                            <button
                              type="button"
                              onClick={() => handleMoveSong(idx, 'down')}
                              className="p-1 rounded-full text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
                            >
                              <ArrowDown className="w-3 h-3" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleRemoveSong(songKey)}
                            className="p-1 rounded-full text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/60 cursor-pointer ml-0.5"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* Chosen Difficulty Level Selector (Green Easy / Blue Normal / Red Hard) */}
                      <div className="pt-2 border-t border-slate-200 dark:border-slate-700/80 flex items-center justify-between gap-1">
                        <div className="flex items-center gap-1 flex-wrap">
                          {(['E', 'N', 'H'] as const).map((diff) => {
                            const isChosen = chosen === diff;
                            const hasThisDiff =
                              diff === 'E'
                                ? hasDifficulty(song.difficulty?.easy)
                                : diff === 'N'
                                ? hasDifficulty(song.difficulty?.normal)
                                : hasDifficulty(song.difficulty?.hard);
                            const diffVal =
                              diff === 'E'
                                ? song.difficulty?.easy
                                : diff === 'N'
                                ? song.difficulty?.normal
                                : song.difficulty?.hard;
                            const diffName = diff === 'E' ? 'Easy' : diff === 'N' ? 'Normal' : 'Hard';

                            return (
                              <button
                                key={diff}
                                type="button"
                                disabled={!hasThisDiff}
                                onClick={() => handleSetSongDifficulty(songKey, diff)}
                                className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold transition-colors ${
                                  !hasThisDiff
                                    ? 'bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-600 border border-slate-200 dark:border-slate-800 cursor-not-allowed opacity-50'
                                    : isChosen
                                    ? diff === 'E'
                                      ? 'bg-emerald-500 text-white cursor-pointer'
                                      : diff === 'N'
                                      ? 'bg-blue-500 text-white cursor-pointer'
                                      : 'bg-red-500 text-white cursor-pointer'
                                    : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white border border-slate-200 dark:border-slate-700 cursor-pointer'
                                }`}
                              >
                                {diffName} {diffVal || '-'}
                              </button>
                            );
                          })}
                        </div>

                        {elData && (
                          <div className="px-2 py-0.5 rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[9px] font-bold text-slate-700 dark:text-slate-300 shrink-0">
                            {elData.name}
                          </div>
                        )}
                      </div>

                      {/* Rank Display / Override per song (Daily & Weekly missions) */}
                      {(category === 'Daily mission' || category === 'Weekly mission') && (
                        <div className="pt-2 border-t border-slate-200 dark:border-slate-700/80 flex items-center justify-between flex-wrap gap-1.5">
                          {category === 'Daily mission' && (
                            <span className="text-[10px] text-slate-500 dark:text-slate-400 font-semibold flex items-center gap-1">
                              <Star className="w-3 h-3 text-amber-500" />
                              <span>Rank:</span>
                            </span>
                          )}
                          <div className="flex items-center gap-1 flex-wrap">
                            {(category === 'Weekly mission'
                              ? idx === 0
                                ? ['Star']
                                : ['Pro']
                              : DAILY_MISSION_RANKS
                            ).map((rName) => {
                              const rankConfig = ranks.find(
                                (r) => r.name.toLowerCase() === rName.toLowerCase()
                              );
                              const isRankSelected = song.missionRank === rName;
                              return (
                                <button
                                  key={rName}
                                  type="button"
                                  onClick={() => handleSetSongRank(songKey, rName as RoBeatsRank)}
                                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold cursor-pointer transition-all flex items-center gap-1 border ${
                                    isRankSelected
                                      ? 'bg-slate-900 dark:bg-blue-600 text-white border-slate-900 dark:border-blue-500'
                                      : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white border-slate-200 dark:border-slate-700'
                                  }`}
                                >
                                  {rankConfig?.iconUrl ? (
                                    <img
                                      src={rankConfig.iconUrl}
                                      alt={rName}
                                      className="w-2.5 h-2.5 object-contain"
                                    />
                                  ) : (
                                    <span
                                      className="w-2 h-2 rounded-full"
                                      style={{ backgroundColor: rankConfig?.color || '#F59E0B' }}
                                    />
                                  )}
                                  <span>{rName}</span>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {/* Challenge: No misses (Daily Mission) */}
                      {category === 'Daily mission' && (
                        <div className="pt-2 border-t border-slate-200 dark:border-slate-700/80 flex items-center justify-between">
                          <span className="text-[10px] text-slate-500 dark:text-slate-400 font-semibold flex items-center gap-1">
                            <Zap className="w-3 h-3 text-orange-500" />
                            <span>Challenge:</span>
                          </span>

                          <button
                            type="button"
                            onClick={() => handleToggleSongNoMisses(songKey)}
                            className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold cursor-pointer transition-all flex items-center gap-1.5 border ${
                              isNoMisses
                                ? 'bg-gradient-to-r from-red-500 via-orange-500 to-yellow-500 text-white border-orange-400 shadow-xs'
                                : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-300 hover:text-slate-700 dark:hover:text-white'
                            }`}
                          >
                            <span>No misses</span>
                            {isNoMisses && <Check className="w-3 h-3" />}
                          </button>
                        </div>
                      )}

                      {/* Challenge: Score required (Weekly Mission) */}
                      {category === 'Weekly mission' && (
                        <div className="pt-2 border-t border-slate-200 dark:border-slate-700/80 flex items-center justify-between gap-2">
                          <span className="text-[10px] text-slate-500 dark:text-slate-400 font-semibold flex items-center gap-1 shrink-0">
                            <Trophy className="w-3 h-3 text-amber-500" />
                            <span>Score required:</span>
                          </span>

                          <input
                            type="text"
                            value={song.requiredScore || ''}
                            onChange={(e) => handleSetSongRequiredScore(songKey, e.target.value)}
                            placeholder="e.g. 500,000"
                            className="w-32 sm:w-36 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg px-2 py-0.5 text-xs text-amber-700 dark:text-amber-300 font-mono placeholder:text-slate-400 focus:outline-none focus:border-amber-500"
                          />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Modal Footer Actions: Browse Songs positioned right next to Cancel */}
          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Posting as <strong className="text-slate-900 dark:text-white">@{user?.username}</strong> ({user?.role})
            </span>

            <div className="flex items-center gap-2 flex-wrap justify-end">
              <button
                type="button"
                onClick={() => setShowSongPicker((prev) => !prev)}
                className={`px-3.5 py-2 rounded-full border text-xs font-semibold cursor-pointer flex items-center gap-1.5 transition-colors ${
                  showSongPicker
                    ? 'bg-blue-600 text-white border-blue-600'
                    : 'bg-blue-50 dark:bg-blue-950/60 hover:bg-blue-100 dark:hover:bg-blue-900/70 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800'
                }`}
              >
                <ListMusic className="w-3.5 h-3.5" />
                <span>{showSongPicker ? 'Hide Songs' : 'Browse Songs'}</span>
              </button>

              <button
                type="button"
                onClick={onClose}
                disabled={isSubmitting}
                className="px-4 py-2 rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer text-xs font-semibold transition-colors"
              >
                Cancel
              </button>

              <button
                type="submit"
                disabled={isSubmitting || selectedSongs.length === 0}
                className="px-6 py-2 rounded-full bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs shadow-sm cursor-pointer disabled:opacity-50 transition-colors"
              >
                {isSubmitting ? 'Posting...' : 'Post'}
              </button>
            </div>
          </div>
        </form>
      </div>

      {selectedSongDetail && (
        <SongDetailsModal
          song={selectedSongDetail}
          onClose={() => setSelectedSongDetail(null)}
          onSongUpdated={(updated) => {
            setSelectedSongDetail(updated);
            setSelectedSongs((prev) =>
              prev.map((s) =>
                s.id === updated.id
                  ? {
                      ...updated,
                      uniqueKey: s.uniqueKey,
                      chosenDifficulty: s.chosenDifficulty,
                      missionRank: s.missionRank,
                      noMisses: s.noMisses,
                      isNoMisses: s.isNoMisses,
                      requiredScore: s.requiredScore,
                    }
                  : s
              )
            );
          }}
        />
      )}
    </div>
  );
};
