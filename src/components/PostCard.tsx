import React, { useRef, useState, useEffect } from 'react';
import { 
  Calendar, 
  ChevronLeft, 
  ChevronRight, 
  Trash2, 
  Edit3,
  Shield, 
  Crown, 
  X,
  Disc,
  CornerDownRight,
  ExternalLink,
  Star,
  Copy,
  Check,
  Smile
} from 'lucide-react';
import { FramedSongCover } from './FramedSongCover';
import { safeJson } from '../utils/safeJson';
import { UserAvatar } from './UserAvatar';
import { EmojiPickerPopover } from './EmojiPickerPopover';
import { NewsArticle, SongEntry, ElementConfig, RankConfig, hasDifficulty } from '../types';
import { useAuth } from '../context/AuthContext';
import {
  fetchElementsList,
  fetchRanksList,
  getCachedElementsList,
  getCachedRanksList,
} from '../services/fandomService';
import { getElementData } from '../constants/elements';
import { auth } from '../lib/firebase';
import { togglePostReactionInFirestore, getFirebaseIdToken } from '../services/firestoreService';
import { formatRoBeatsDate } from '../utils/robeatsTime';

const DEFAULT_REACTION_EMOJI = '👍';

interface PostCardProps {
  post: NewsArticle;
  activeCategory?: string;
  onDelete?: (id: string) => Promise<void> | void;
  onEdit?: (post: NewsArticle) => void;
  onSongClick?: (song: SongEntry) => void;
  onOpenAccount?: (tab?: 'login' | 'profile') => void;
  onUserClick?: (author: any) => void;
}

export const PostCard: React.FC<PostCardProps> = React.memo(({
  post,
  activeCategory = 'All',
  onDelete,
  onEdit,
  onSongClick,
  onOpenAccount,
  onUserClick,
}) => {
  const { user, isAuthenticated } = useAuth();
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [elements, setElements] = useState<ElementConfig[]>(() => getCachedElementsList() || []);
  const [ranks, setRanks] = useState<RankConfig[]>(() => getCachedRanksList() || []);

  // Post Reactions State
  const [reactions, setReactions] = useState<Record<string, number>>(post.reactions || {});
  const [userReactions, setUserReactions] = useState<string[]>(() => {
    try {
      const stored = localStorage.getItem(`robeats_post_reactions_${post.id}`);
      return stored ? JSON.parse(stored) : [];
    } catch {
      return [];
    }
  });
  const [showReactionPicker, setShowReactionPicker] = useState(false);

  // Sync post reactions prop
  useEffect(() => {
    if (post.reactions) {
      setReactions(post.reactions);
    }
  }, [post.reactions]);

  const handleToggleReaction = async (emoji: string) => {
    const hasReacted = userReactions.includes(emoji);
    const nextUserReactions = hasReacted
      ? userReactions.filter(e => e !== emoji)
      : [...userReactions, emoji];

    // Optimistic count update
    const currentCount = reactions[emoji] || 0;
    const nextReactions = {
      ...reactions,
      [emoji]: Math.max(0, currentCount + (hasReacted ? -1 : 1))
    };
    if (nextReactions[emoji] === 0) delete nextReactions[emoji];

    setUserReactions(nextUserReactions);
    setReactions(nextReactions);
    try {
      localStorage.setItem(`robeats_post_reactions_${post.id}`, JSON.stringify(nextUserReactions));
    } catch {}

    try {
      if (auth.currentUser) {
        await togglePostReactionInFirestore(post.id, nextReactions);
      } else {
        const fbToken = await getFirebaseIdToken();
        const res = await fetch(`/api/news/${post.id}/reactions`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(fbToken ? { 'X-Firebase-Token': fbToken } : {}),
          },
          body: JSON.stringify({ emoji }),
        });
        if (res.ok) {
          const data = await safeJson(res, null);
          if (data && data.reactions) setReactions(data.reactions);
        }
      }
    } catch (err) {
      console.error('Failed to update reaction', err);
    }
  };

  useEffect(() => {
    let active = true;
    if (elements.length === 0) {
      fetchElementsList()
        .then((res) => {
          if (active) setElements(res);
        })
        .catch(() => {});
    }
    if (ranks.length === 0) {
      fetchRanksList()
        .then((res) => {
          if (active && Array.isArray(res)) setRanks(res);
        })
        .catch(() => {});
    }
    return () => {
      active = false;
    };
  }, []);

  const songs: SongEntry[] = post.songs || [];
  const hasSongs = songs.length > 0;

  // Check scroll position to enable/disable desktop arrow buttons (throttled & skipped on mobile)
  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el || !hasSongs) return;

    let rafId = 0;
    const measureScroll = () => {
      rafId = 0;
      if (typeof window !== 'undefined' && window.innerWidth < 640) return;
      const { scrollLeft, scrollWidth, clientWidth } = el;
      const nextLeft = scrollLeft > 6;
      const nextRight = scrollLeft + clientWidth < scrollWidth - 6;
      setCanScrollLeft((prev) => (prev === nextLeft ? prev : nextLeft));
      setCanScrollRight((prev) => (prev === nextRight ? prev : nextRight));
    };

    const scheduleMeasure = () => {
      if (rafId) return;
      rafId = window.requestAnimationFrame(measureScroll);
    };

    measureScroll();
    el.addEventListener('scroll', scheduleMeasure, { passive: true });
    window.addEventListener('resize', scheduleMeasure, { passive: true });
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      el.removeEventListener('scroll', scheduleMeasure);
      window.removeEventListener('resize', scheduleMeasure);
    };
  }, [hasSongs, songs.length]);

  const handleScroll = (direction: 'left' | 'right') => {
    if (!scrollContainerRef.current) return;
    const amount = 220;
    scrollContainerRef.current.scrollBy({
      left: direction === 'left' ? -amount : amount,
      behavior: 'auto',
    });
  };

  const handleExecuteDelete = async () => {
    if (!onDelete || isDeleting) return;
    setIsDeleting(true);
    try {
      await onDelete(post.id);
    } finally {
      setIsDeleting(false);
      setConfirmDelete(false);
    }
  };


  // Format post publication date in RoBeats! Time (GMT-8)
  const formattedDate = formatRoBeatsDate(post.publishedAt || Date.now());

  // Check if current user is Staff or Admin to edit post
  const canEdit = isAuthenticated && user && (
    user.role === 'admin' || 
    user.role === 'staff' || 
    user.permissions?.canPublishNews
  );

  const canDelete = isAuthenticated && user && (
    user.role === 'admin' || 
    user.role === 'staff' || 
    user.permissions?.canDeleteContent
  );

  // Hyperlink and formatting renderer for patch notes / updates / descriptions
  const renderFormattedContent = (text: string) => {
    if (!text) return null;
    const lines = text.split('\n');

    return lines.map((line, lineIdx) => {
      // Matches [anchor](https://...) OR raw https://... / http://...
      const combinedRegex = /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)|(https?:\/\/[^\s<]+)/g;
      const elements: React.ReactNode[] = [];
      let lastIndex = 0;
      let match: RegExpExecArray | null;

      while ((match = combinedRegex.exec(line)) !== null) {
        if (match.index > lastIndex) {
          elements.push(line.substring(lastIndex, match.index));
        }

        if (match[1] && match[2]) {
          const linkText = match[1];
          const linkUrl = match[2];
          elements.push(
            <a
              key={`link-${lineIdx}-${match.index}`}
              href={linkUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={e => e.stopPropagation()}
              className="text-blue-600 hover:text-blue-700 underline underline-offset-2 font-medium inline-flex items-center gap-0.5 transition-colors cursor-pointer"
            >
              <span>{linkText}</span>
              <ExternalLink className="w-2.5 h-2.5 inline-block shrink-0" />
            </a>
          );
        } else if (match[3]) {
          const rawUrl = match[3];
          elements.push(
            <a
              key={`url-${lineIdx}-${match.index}`}
              href={rawUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={e => e.stopPropagation()}
              className="text-blue-600 hover:text-blue-700 underline underline-offset-2 font-medium inline-flex items-center gap-0.5 break-all transition-colors cursor-pointer"
            >
              <span>{rawUrl}</span>
              <ExternalLink className="w-2.5 h-2.5 inline-block shrink-0" />
            </a>
          );
        }

        lastIndex = combinedRegex.lastIndex;
      }

      if (lastIndex < line.length) {
        elements.push(line.substring(lastIndex));
      }

      return (
        <React.Fragment key={`line-${lineIdx}`}>
          {elements.length > 0 ? elements : (line || '\u00A0')}
          {lineIdx < lines.length - 1 && <br />}
        </React.Fragment>
      );
    });
  };

  const catLower = post.category.toLowerCase();
  const topAccentClass =
    catLower === 'daily mission'
      ? 'border-t-[#14532D]'
      : catLower === 'weekly mission'
      ? 'border-t-[#713F12]'
      : catLower === 'weekly leaderboard'
      ? 'border-t-[#155E75]'
      : 'border-t-blue-600';

  return (
    <article className={`post-card-cv w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 border-t-4 ${topAccentClass} rounded-2xl shadow-xs sm:hover:shadow-md dark:shadow-black/25 transition-colors p-4 sm:p-5`}>
      {/* Post Top Author & Actions Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800 text-xs">
        <button
          type="button"
          onClick={() => onUserClick?.(post.author)}
          className="flex items-center gap-2.5 text-left group/author transition-opacity cursor-pointer"
        >
          <div className="relative">
            <UserAvatar
              src={post.author?.avatar}
              alt={post.author?.name || 'Author'}
              size="sm"
            />
            {post.author?.role?.toLowerCase() === 'admin' && (
              <span className="absolute -bottom-1 -right-1 p-0.5 rounded-full bg-amber-500 text-white z-20 shadow-xs">
                <Crown className="w-2.5 h-2.5" />
              </span>
            )}
            {post.author?.role?.toLowerCase() === 'staff' && (
              <span className="absolute -bottom-1 -right-1 p-0.5 rounded-full bg-blue-600 text-white z-20 shadow-xs">
                <Shield className="w-2.5 h-2.5" />
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs leading-none">
            <span className="font-semibold text-slate-900 dark:text-white group-hover/author:text-blue-600 dark:group-hover/author:text-blue-400 transition-colors">
              {post.author?.name || 'RoBeats!News Staff'}
            </span>
            <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
            <span className={`text-[11px] font-semibold ${
              post.author?.role?.toLowerCase() === 'admin'
                ? 'text-amber-600 dark:text-amber-400'
                : 'text-blue-600 dark:text-blue-400'
            }`}>
              {post.author?.role?.toLowerCase() === 'admin' ? 'Admin' : 'RoBeats!News Staff'}
            </span>
            <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
            <span className="inline-flex items-center gap-1 text-slate-500 dark:text-slate-400 text-[11px] font-mono-numbers leading-none">
              <Calendar className="w-3 h-3 text-slate-400 dark:text-slate-500" />
              <span>{formattedDate}</span>
            </span>
          </div>
        </button>

        {/* Action Controls: Edit Post & Delete Post (Staff & Admin) */}
        {(canEdit || canDelete) && (
          <div className="flex items-center gap-1.5">
            {canEdit && onEdit && (
              <button
                type="button"
                onClick={() => onEdit(post)}
                className="px-3 py-1.5 rounded-full text-slate-700 dark:text-slate-200 hover:text-blue-700 dark:hover:text-blue-300 bg-slate-50 dark:bg-slate-800 hover:bg-blue-50 dark:hover:bg-blue-950/60 border border-slate-200 dark:border-slate-700 hover:border-blue-200 dark:hover:border-blue-800 text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <Edit3 className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                <span>Edit</span>
              </button>
            )}

            {canDelete && onDelete && (
              confirmDelete ? (
                <div className="flex items-center gap-1.5 rounded-full bg-rose-50 dark:bg-rose-950/70 border border-rose-200 dark:border-rose-800 px-2.5 py-1 text-xs">
                  <span className="text-rose-700 dark:text-rose-300 text-[11px] font-semibold">Delete?</span>
                  <button
                    type="button"
                    onClick={handleExecuteDelete}
                    disabled={isDeleting}
                    className="px-2.5 py-0.5 rounded-full bg-rose-600 hover:bg-rose-700 text-white font-bold text-[10px] cursor-pointer disabled:opacity-50"
                  >
                    {isDeleting ? 'Deleting...' : 'Confirm'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    disabled={isDeleting}
                    className="p-0.5 rounded-full text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="p-1.5 rounded-full border border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/60 hover:border-rose-200 dark:hover:border-rose-800 cursor-pointer transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )
            )}
          </div>
        )}
      </div>

      {/* Post Title + Carousel Arrow Controls */}
      {(post.title || hasSongs) && (
        <div className="pt-3.5 pb-1 flex items-center justify-between gap-3">
          {post.title && (
            <h2 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white tracking-tight leading-snug text-balance min-w-0">
              {post.title}
            </h2>
          )}

          {hasSongs && (
            <div className="hidden sm:flex items-center gap-1.5 shrink-0 ml-auto">
              <button
                type="button"
                onClick={() => handleScroll('left')}
                disabled={!canScrollLeft}
                className={`w-7 h-7 rounded-full border cursor-pointer flex items-center justify-center transition-colors ${
                  canScrollLeft
                    ? 'bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
                    : 'bg-slate-50 dark:bg-slate-900 text-slate-300 dark:text-slate-700 border-slate-100 dark:border-slate-800 cursor-not-allowed'
                }`}
                aria-label="Scroll left"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                onClick={() => handleScroll('right')}
                disabled={!canScrollRight}
                className={`w-7 h-7 rounded-full border cursor-pointer flex items-center justify-center transition-colors ${
                  canScrollRight
                    ? 'bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
                    : 'bg-slate-50 dark:bg-slate-900 text-slate-300 dark:text-slate-700 border-slate-100 dark:border-slate-800 cursor-not-allowed'
                }`}
                aria-label="Scroll right"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      )}

      {/* Post Content */}
      {post.content && (
        <div className="pt-1.5 pb-2">
          <div className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
            {renderFormattedContent(post.content)}
          </div>
        </div>
      )}

      {/* Songs Showcase: Shows ONLY song with chosen difficulty */}
      {hasSongs && (
        <div className="mt-2.5">

          {/* Horizontal Scrollable Carousel Container */}
          <div className="relative">
            <div
              ref={scrollContainerRef}
              className="flex items-stretch gap-3 overflow-x-auto scrollbar-none snap-x snap-mandatory py-1 px-0.5 touch-pan-x overscroll-x-contain"
              style={{ scrollbarWidth: 'none', msOverflowStyle: 'none', WebkitOverflowScrolling: 'touch' }}
            >
              {songs.map((song, index) => {
                const elData = getElementData(song.element || '', elements);
                const missionRankName = song.missionRank || post.missionRank;
                const rankObj = missionRankName ? ranks.find(r => r.name.toLowerCase() === missionRankName.toLowerCase()) : null;

                const hasE = hasDifficulty(song.difficulty?.easy);
                const hasN = hasDifficulty(song.difficulty?.normal);
                const hasH = hasDifficulty(song.difficulty?.hard);

                const rawChosen = (song.chosenDifficulty || 'N').toUpperCase();
                let diffLetter = rawChosen.startsWith('E') ? 'E' : rawChosen.startsWith('H') ? 'H' : 'N';
                if (diffLetter === 'E' && !hasE) {
                  diffLetter = hasN ? 'N' : hasH ? 'H' : 'N';
                } else if (diffLetter === 'H' && !hasH) {
                  diffLetter = hasN ? 'N' : hasE ? 'E' : 'N';
                }

                const diffNumber =
                  diffLetter === 'E'
                    ? (song.difficulty?.easy || '-')
                    : diffLetter === 'H'
                    ? (song.difficulty?.hard || '-')
                    : (song.difficulty?.normal || '-');

                const diffFullText = diffLetter === 'E' ? 'Easy' : diffLetter === 'H' ? 'Hard' : 'Normal';
                const isNoMisses = Boolean(song.noMisses || song.isNoMisses);

                return (
                  <div
                    key={song.uniqueKey || `${post.id || 'p'}_${song.id || 's'}_${index}`}
                    onClick={() => onSongClick && onSongClick(song)}
                    className="snap-start shrink-0 w-[156px] sm:w-[168px] rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700/80 hover:border-blue-300 dark:hover:border-blue-500/70 hover:bg-blue-50/40 dark:hover:bg-slate-800 p-2.5 flex flex-col justify-between group/song cursor-pointer transition-all duration-150"
                  >
                    <div>
                      {/* Rounded Cover Art with Difficulty / No Misses Frame, Top-Right Difficulty Circle & Bottom-Right Element Icon */}
                      <div className="pt-2 pr-2 pb-1.5 mb-1.5">
                        <FramedSongCover
                          coverArt={song.coverArt || song.coverArtNormal || song.coverArtEasy || song.coverArtHard || ''}
                          difficulty={diffLetter}
                          difficultyValue={diffNumber}
                          song={song}
                          isNoMisses={isNoMisses}
                          hasEasyDifficulty={hasE}
                          elementData={elData}
                          showElementBadge={Boolean(elData)}
                          showDifficultyLevel
                          badgeSize="md"
                          elementSize={
                            post.category === 'Weekly mission' || post.category === 'Weekly Leaderboard'
                              ? 'lg'
                              : 'default'
                          }
                          className="w-full"
                          imageClassName="w-full h-full object-cover group-hover/song:scale-105 transition-transform duration-200 ease-out"
                        >
                          {/* Top-Left Order Badge for Weekly Leaderboard */}
                          {post.category === 'Weekly Leaderboard' && (
                            <div className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded-md bg-slate-950/85 text-cyan-300 font-mono-numbers font-black text-[10px] leading-none z-20 border border-cyan-500/40">
                              #{index + 1}
                            </div>
                          )}

                          {/* Top-Left Rank Icon on Cover Art */}
                          {(post.category === 'Daily mission' || post.category === 'Weekly mission') && missionRankName && (
                            <div
                              className="absolute top-1.5 left-1.5 p-1 bg-white/95 dark:bg-slate-900/95 border border-slate-200 dark:border-slate-700 shadow-xs cover-art-circle flex items-center justify-center leading-none z-20"
                            >
                              {rankObj?.iconUrl ? (
                                <img
                                  src={rankObj.iconUrl}
                                  alt={missionRankName}
                                  className="w-3.5 h-3.5 object-contain shrink-0"
                                  onError={e => { (e.target as HTMLElement).style.display = 'none'; }}
                                />
                              ) : (
                                <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500" />
                              )}
                            </div>
                          )}

                          {/* 'No misses' Tag */}
                          {isNoMisses && (
                            <div
                              className="absolute bottom-1.5 left-1.5 max-w-[70%] px-1.5 py-0.5 rounded-md bg-gradient-to-r from-red-600 via-orange-500 to-amber-500 text-white font-bold text-[8px] uppercase tracking-wider flex items-center justify-center z-20 shadow-xs"
                            >
                              <span className="truncate">No misses</span>
                            </div>
                          )}

                          {/* 'Score required' Tag */}
                          {Boolean(song.requiredScore) && (
                            <div
                              className="absolute bottom-1.5 left-1.5 max-w-[72%] px-1.5 py-0.5 rounded-md bg-amber-600/95 text-white font-bold text-[8px] uppercase tracking-wider flex items-center justify-center z-20 shadow-xs"
                            >
                              <span className="truncate">Score: {song.requiredScore}</span>
                            </div>
                          )}
                        </FramedSongCover>
                      </div>

                      {/* Song Name & Artist */}
                      <div className="space-y-0.5 mb-2">
                        <h4 className="text-xs font-bold text-slate-900 dark:text-white group-hover/song:text-blue-700 dark:group-hover/song:text-blue-400 truncate leading-tight transition-colors">
                          "{song.title}"
                        </h4>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate leading-tight">
                          by "{song.artist}"
                        </p>
                      </div>
                    </div>

                    {/* Clean Bottom Spec Bar */}
                    <div className="pt-2 border-t border-slate-200/80 dark:border-slate-700/80 flex items-center justify-between gap-1">
                      <span className="text-[10px] font-mono text-slate-400 dark:text-slate-500 uppercase">
                        Diff
                      </span>
                      <div className="flex items-center gap-1 flex-wrap justify-end">
                        {song.missionRank && (
                          <div
                            className="flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[10px] font-bold"
                          >
                            {rankObj?.iconUrl ? (
                              <img
                                src={rankObj.iconUrl}
                                alt={song.missionRank}
                                className="w-3 h-3 object-contain shrink-0"
                                onError={e => { (e.target as HTMLElement).style.display = 'none'; }}
                              />
                            ) : (
                              <span
                                className="w-1.5 h-1.5 rounded-full shrink-0"
                                style={{ backgroundColor: rankObj?.color || '#D97706' }}
                              />
                            )}
                            <span style={{ color: rankObj?.color || '#94A3B8' }}>
                              {song.missionRank}
                            </span>
                          </div>
                        )}

                        {isNoMisses && (
                          <span
                            className="px-1.5 py-0.5 rounded-md bg-gradient-to-r from-red-500/15 via-orange-500/15 to-yellow-500/15 border border-orange-400/50 text-[10px] font-bold text-orange-600 dark:text-orange-300"
                          >
                            No misses
                          </span>
                        )}

                        {Boolean(song.requiredScore) && (
                          <span
                            className="px-1.5 py-0.5 rounded-md bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 text-[10px] font-bold text-amber-800 dark:text-amber-300"
                          >
                            {song.requiredScore}
                          </span>
                        )}

                        <span className={`px-1.5 py-0.5 rounded-md font-mono-numbers font-bold text-[11px] border ${
                          diffLetter === 'E'
                            ? 'bg-emerald-50 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                            : diffLetter === 'H'
                            ? 'bg-red-50 dark:bg-red-950/70 text-red-700 dark:text-red-300 border-red-200 dark:border-red-800'
                            : 'bg-blue-50 dark:bg-blue-950/70 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800'
                        }`}>
                          {diffFullText} {diffNumber}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* POST REACTIONS BAR */}
      <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-1.5">
          {(() => {
            const extraEmojis = Object.keys(reactions).filter(
              emoji => emoji !== DEFAULT_REACTION_EMOJI && ((reactions[emoji] || 0) > 0 || userReactions.includes(emoji))
            );
            const displayedEmojis = [DEFAULT_REACTION_EMOJI, ...extraEmojis];

            return displayedEmojis.map(emoji => {
              const count = reactions[emoji] || 0;
              const hasReacted = userReactions.includes(emoji);

              return (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => handleToggleReaction(emoji)}
                  className={`flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold border transition-colors cursor-pointer ${
                    hasReacted
                      ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                      : count > 0
                      ? 'bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-100 border-slate-200 dark:border-slate-700 hover:bg-blue-50 dark:hover:bg-slate-700 hover:border-blue-200 dark:hover:border-blue-700'
                      : 'bg-white dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:text-slate-900 dark:hover:text-white hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  <span className="text-sm leading-none">{emoji}</span>
                  {count > 0 && <span className="font-mono-numbers text-[11px] font-bold">{count}</span>}
                </button>
              );
            });
          })()}
        </div>

        {/* Custom Emoji Reaction Picker Button */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setShowReactionPicker(prev => !prev)}
            className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white text-xs font-semibold cursor-pointer transition-colors"
          >
            <Smile className="w-3.5 h-3.5" />
            <span>React</span>
          </button>

          {showReactionPicker && (
            <EmojiPickerPopover
              onSelectEmoji={(emoji) => handleToggleReaction(emoji)}
              onClose={() => setShowReactionPicker(false)}
            />
          )}
        </div>
      </div>
    </article>
  );
});

PostCard.displayName = 'PostCard';

