import React, { useState, useEffect } from 'react';
import {
  X,
  Trash2,
  Check,
  Shield,
  Crown,
  AlertCircle,
  Save,
  Edit3,
  GripVertical,
  ArrowUp,
  ArrowDown,
  Star,
  Zap,
  Trophy,
  Send,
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
import {
  fetchSongList,
  fetchElementsList,
  fetchRanksList,
  publishNewsToDiscordWebhook,
} from '../services/fandomService';
import { getElementData } from '../constants/elements';
import { SongDetailsModal } from './SongDetailsModal';
import { FramedSongCover } from './FramedSongCover';
import { SongQuickSearchPicker, DAILY_MISSION_RANKS } from './SongQuickSearchPicker';
import { safeJson } from '../utils/safeJson';
import { auth } from '../lib/firebase';
import { updatePostInFirestore, getFirebaseIdToken } from '../services/firestoreService';
import {
  buildAutoPostTitle,
  extractWeekNumberFromTitle,
  isAutoTitledMissionCategory,
  requiresWeekNumberCategory,
} from '../utils/robeatsTime';

export type PostCategoryType = 'Daily mission' | 'Weekly mission' | 'Weekly Leaderboard';

interface EditPostModalProps {
  post: NewsArticle | null;
  isOpen: boolean;
  onClose: () => void;
  onPostUpdated: (post: NewsArticle) => void;
}

export const EditPostModal: React.FC<EditPostModalProps> = ({
  post,
  isOpen,
  onClose,
  onPostUpdated,
}) => {
  const { user, token } = useAuth();

  const [weekNumber, setWeekNumber] = useState('');
  const [coverImage, setCoverImage] = useState('');
  const [category, setCategory] = useState<PostCategoryType>('Daily mission');
  const [activeDailyRank, setActiveDailyRank] = useState<RoBeatsRank>('Star');
  const [selectedSongs, setSelectedSongs] = useState<SongEntry[]>([]);

  const [elements, setElements] = useState<ElementConfig[]>([]);
  const [ranks, setRanks] = useState<RankConfig[]>([]);

  const [allAvailableSongs, setAllAvailableSongs] = useState<SongEntry[]>([]);
  const [isLoadingSongs, setIsLoadingSongs] = useState(false);
  const [showSongPicker, setShowSongPicker] = useState(false);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [isPublishingWebhook, setIsPublishingWebhook] = useState(false);
  const [webhookFeedback, setWebhookFeedback] = useState<{ success: boolean; message: string } | null>(null);

  const [draggedSongIdx, setDraggedSongIdx] = useState<number | null>(null);
  const [selectedSongDetail, setSelectedSongDetail] = useState<SongEntry | null>(null);

  useEffect(() => {
    if (post && isOpen) {
      setCoverImage(post.coverImage || '');
      const validCategory: PostCategoryType =
        post.category === 'Weekly mission' || post.category === 'Weekly Leaderboard'
          ? post.category
          : 'Daily mission';
      setCategory(validCategory);
      setWeekNumber(extractWeekNumberFromTitle(validCategory, post.title));
      setActiveDailyRank((post.missionRank as RoBeatsRank) || 'Star');
      setSelectedSongs(
        (post.songs || []).map((s, idx) => {
          let rank = s.missionRank;
          if (validCategory === 'Weekly mission') {
            if (idx === 0) rank = 'Star';
            else if (idx === 1) rank = 'Pro';
          }
          return {
            ...s,
            mapper: !s.mapper || s.mapper === 'Official RoBeats' ? 'Unknown' : s.mapper,
            uniqueKey: s.uniqueKey || `${s.id}_${idx}_${Date.now()}`,
            chosenDifficulty: s.chosenDifficulty || 'N',
            missionRank: rank,
            noMisses: Boolean(s.noMisses || s.isNoMisses),
            isNoMisses: Boolean(s.noMisses || s.isNoMisses),
            requiredScore: s.requiredScore || '',
          };
        })
      );
      setErrorMessage(null);
      setWebhookFeedback(null);
      setShowSongPicker(false);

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
        .catch((err) => {
          console.error('Failed to load data for editor', err);
        })
        .finally(() => {
          setIsLoadingSongs(false);
        });
    }
  }, [post, isOpen]);

  const isMaxSongs =
    (category === 'Weekly mission' && selectedSongs.length >= 2) ||
    (category === 'Weekly Leaderboard' && selectedSongs.length >= 8);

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

  const handleRemoveSong = (uniqueKeyOrId: string) => {
    setSelectedSongs((prev) => {
      const filtered = prev.filter((s) => (s.uniqueKey || s.id) !== uniqueKeyOrId);
      if (category === 'Weekly mission') {
        return filtered.map((s, i) => {
          if (i === 0) return { ...s, missionRank: 'Star' };
          if (i === 1) return { ...s, missionRank: 'Pro' };
          return s;
        });
      }
      return filtered;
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
        if (idx === 0) return prev.map((s, i) => (i === 0 ? { ...s, missionRank: 'Star' } : s));
        if (idx === 1) return prev.map((s, i) => (i === 1 ? { ...s, missionRank: 'Pro' } : s));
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
        return list.map((s, i) => {
          if (i === 0) return { ...s, missionRank: 'Star' };
          if (i === 1) return { ...s, missionRank: 'Pro' };
          return s;
        });
      }
      return list;
    });
    setDraggedSongIdx(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!post) return;

    if (requiresWeekNumberCategory(category) && !weekNumber.trim()) {
      setErrorMessage('Please enter the Week Number.');
      return;
    }
    if (selectedSongs.length === 0) {
      setErrorMessage('Please include at least 1 song in the post.');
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
      const finalSongs = selectedSongs.map((s, idx) => ({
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

      const existingTags = post.tags || [category, 'RoBeats'];
      const updatedTags = existingTags.filter(
        (t) => t.toLowerCase() !== 'no misses' && !t.toLowerCase().includes('no miss')
      );

      const finalTitle = isAutoTitledMissionCategory(category)
        ? buildAutoPostTitle(category, post.publishedAt || Date.now(), weekNumber)
        : post.title;

      const payload = {
        title: finalTitle,
        category,
        content: '',
        coverImage: coverImage.trim() || selectedSongs[0]?.coverArt || undefined,
        songs: finalSongs,
        tags: updatedTags,
      };

      let updated: NewsArticle | null = null;

      if (auth.currentUser) {
        await updatePostInFirestore(post.id, payload);
        updated = { ...post, ...payload, updatedAt: new Date().toISOString() };
      } else {
        const fbToken = await getFirebaseIdToken();
        const res = await fetch(`/api/news/${post.id}`, {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
            ...(fbToken ? { 'X-Firebase-Token': fbToken } : {}),
          },
          body: JSON.stringify(payload),
        });

        if (!res.ok) {
          const errData = await safeJson(res, {});
          throw new Error(errData?.error || 'Failed to update post');
        }
        updated = await safeJson(res, null);
      }

      if (updated) {
        onPostUpdated(updated);
      }
      onClose();
    } catch (err: any) {
      setErrorMessage(err.message || 'Error updating post');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleManualWebhookPublish = async () => {
    if (!post?.id) return;
    if (user?.role !== 'admin' && user?.role !== 'staff') {
      setErrorMessage('Only Staff and Admins are allowed to post via Discord webhook.');
      return;
    }
    setIsPublishingWebhook(true);
    setWebhookFeedback(null);
    setErrorMessage(null);

    try {
      const finalSongs = selectedSongs.map((s, idx) => ({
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

      const existingTags = post.tags || [category, 'RoBeats'];
      const updatedTags = existingTags.filter(
        (t) => t.toLowerCase() !== 'no misses' && !t.toLowerCase().includes('no miss')
      );

      const finalTitle = buildAutoPostTitle(category, post.publishedAt || Date.now(), weekNumber);

      const payload = {
        title: finalTitle,
        category,
        content: '',
        coverImage: coverImage.trim() || selectedSongs[0]?.coverArt || undefined,
        songs: finalSongs,
        tags: updatedTags,
        author: post.author || {
          name: user?.displayName || user?.username || 'Staff',
          role: user?.role === 'admin' ? 'Admin' : 'Staff',
          avatar: user?.avatar || '',
        },
        publishedAt: post.publishedAt,
      };

      const res = await publishNewsToDiscordWebhook(post.id, payload);
      setWebhookFeedback({
        success: true,
        message: res.message || `Successfully broadcast to Discord [${category}] webhook!`,
      });
      onPostUpdated({
        ...post,
        ...payload,
      });
    } catch (err: any) {
      setWebhookFeedback({
        success: false,
        message: err.message || 'Failed to publish via Discord webhook',
      });
    } finally {
      setIsPublishingWebhook(false);
    }
  };

  if (!isOpen || !post) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/65 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50/70 dark:bg-slate-900/90">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-blue-600 flex items-center justify-center text-white shadow-xs">
              <Edit3 className="w-5 h-5" />
            </div>
            <div className="flex items-center gap-2">
              <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white font-display">
                Edit Post
              </h3>
              {user?.role === 'admin' ? (
                <span className="flex items-center gap-1 text-[10px] font-bold uppercase px-2.5 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                  <Crown className="w-3 h-3" /> Admin
                </span>
              ) : (
                <span className="flex items-center gap-1 text-[10px] font-bold uppercase px-2.5 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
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

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-5 text-xs">
          {/* Post Category (Locked) */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                Post Category
              </label>
              <span className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">
                Category cannot be changed when editing
              </span>
            </div>
            <div className="p-3 rounded-xl border bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 flex items-center justify-between">
              <span
                className={`px-3 py-1 rounded-full text-xs font-bold text-white ${
                  category === 'Daily mission'
                    ? 'bg-[#14532D]'
                    : category === 'Weekly mission'
                    ? 'bg-[#713F12]'
                    : 'bg-[#155E75]'
                }`}
              >
                {category}
              </span>
              <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400 uppercase px-2.5 py-0.5 rounded-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
                Locked
              </span>
            </div>
          </div>

          {/* Week Number (only for Weekly Mission & Weekly Leaderboard; Post Title Preview removed) */}
          {requiresWeekNumberCategory(category) && (
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1">
                Week Number
              </label>
              <input
                type="text"
                value={weekNumber}
                onChange={(e) => setWeekNumber(e.target.value)}
                maxLength={32}
                placeholder="Enter Week Number (e.g. 12)"
                className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white text-xs placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
              />
            </div>
          )}

          {/* Songs Section */}
          <div className="pt-3 border-t border-slate-200 dark:border-slate-800">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <div>
                <div className="flex items-center gap-2">
                  <label className="block text-xs font-bold text-slate-800 dark:text-slate-100 uppercase tracking-wider">
                    Featured Songs ({selectedSongs.length}
                    {category === 'Weekly mission' ? '/2' : category === 'Weekly Leaderboard' ? '/8' : ''})
                  </label>
                  {isMaxSongs && (
                    <span className="text-[10px] font-bold text-amber-800 dark:text-amber-300 px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 uppercase tracking-wider font-mono">
                      Limit Reached ({category === 'Weekly mission' ? '2/2' : '8/8'})
                    </span>
                  )}
                </div>
              </div>
            </div>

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

            {/* Selected Songs List */}
            {selectedSongs.length === 0 ? (
              <div className="p-6 text-center border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 rounded-xl text-slate-500 dark:text-slate-400 text-xs">
                No songs selected yet
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {selectedSongs.map((song, idx) => {
                  const songKey = song.uniqueKey || `${song.id}_${idx}`;
                  const elData = getElementData(song.element || '', elements);
                  const chosen = song.chosenDifficulty || 'N';
                  const isNoMisses = Boolean(song.noMisses || song.isNoMisses);

                  return (
                    <div
                      key={songKey}
                      draggable
                      onDragStart={(e) => handleSongDragStart(e, idx)}
                      onDragOver={handleSongDragOver}
                      onDrop={(e) => handleSongDrop(e, idx)}
                      className="p-3 bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700/80 rounded-xl space-y-2 hover:border-slate-300 dark:hover:border-slate-600 transition-colors"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <div className="flex items-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-grab active:cursor-grabbing shrink-0">
                            <GripVertical className="w-3.5 h-3.5" />
                          </div>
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
                            className="p-1 rounded-full text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/60 cursor-pointer shrink-0 ml-0.5"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* Difficulty Selector */}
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
                                    : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer'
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

                      {/* Rank Selector */}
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
                                      ? 'bg-slate-900 dark:bg-blue-600 text-white border-slate-900 dark:border-blue-500 shadow-xs'
                                      : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 border-slate-200 dark:border-slate-700'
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

                      {/* Challenge: No misses */}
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
                                : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-300 hover:text-slate-800 dark:hover:text-white'
                            }`}
                          >
                            <span>No misses</span>
                            {isNoMisses && <Check className="w-3 h-3" />}
                          </button>
                        </div>
                      )}

                      {/* Challenge: Score required */}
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
                            className="w-32 sm:w-36 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg px-2 py-0.5 text-xs text-amber-700 dark:text-amber-300 font-mono placeholder-slate-400 focus:outline-none focus:border-amber-500"
                          />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Discord Webhook Feedback Notice */}
          {webhookFeedback && (
            <div
              className={`p-3 rounded-xl border text-xs flex items-center justify-between gap-2 ${
                webhookFeedback.success
                  ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
                  : 'bg-rose-50 dark:bg-rose-950/60 border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-200'
              }`}
            >
              <div className="flex items-center gap-2">
                {webhookFeedback.success ? (
                  <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                ) : (
                  <AlertCircle className="w-4 h-4 text-rose-500 shrink-0" />
                )}
                <span>{webhookFeedback.message}</span>
              </div>
              <button
                type="button"
                onClick={() => setWebhookFeedback(null)}
                className="text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Modal Footer Actions: Browse Songs right next to Cancel */}
          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Editing as <strong className="text-slate-800 dark:text-white">@{user?.username}</strong> ({user?.role})
            </span>

            <div className="flex items-center gap-2 flex-wrap justify-end">
              {(user?.role === 'admin' || user?.role === 'staff') && (
                <button
                  type="button"
                  onClick={handleManualWebhookPublish}
                  disabled={isPublishingWebhook || isSubmitting}
                  className="px-3.5 py-2 rounded-full bg-indigo-50 dark:bg-indigo-950/60 hover:bg-indigo-100 dark:hover:bg-indigo-900/70 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 font-bold text-xs cursor-pointer disabled:opacity-50 flex items-center gap-1.5 transition-all"
                >
                  <Send className={`w-3.5 h-3.5 ${isPublishingWebhook ? 'animate-pulse' : ''}`} />
                  <span>{isPublishingWebhook ? 'Publishing...' : 'Webhook Publish'}</span>
                </button>
              )}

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
                disabled={isSubmitting || isPublishingWebhook}
                className="px-4 py-2 rounded-full bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 cursor-pointer font-semibold text-xs transition-colors"
              >
                Cancel
              </button>

              <button
                type="submit"
                disabled={isSubmitting || isPublishingWebhook || selectedSongs.length === 0}
                className="px-5 py-2 rounded-full bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs shadow-xs cursor-pointer disabled:opacity-50 flex items-center gap-1.5 transition-colors"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{isSubmitting ? 'Saving...' : 'Save Changes'}</span>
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
