import React, { useRef, useState, useEffect } from 'react';
import { 
  Calendar, 
  ChevronLeft, 
  ChevronRight, 
  Music, 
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
import { CountdownBadge } from './CountdownTimer';
import { FramedSongCover } from './FramedSongCover';
import { safeJson } from '../utils/safeJson';
import { UserAvatar } from './UserAvatar';
import { EmojiPickerPopover } from './EmojiPickerPopover';
import { NewsArticle, SongEntry, ElementConfig, RankConfig, hasDifficulty } from '../types';
import { useAuth } from '../context/AuthContext';
import { fetchElementsList, fetchRanksList } from '../services/fandomService';
import { getElementData } from '../constants/elements';
import { auth } from '../lib/firebase';
import { togglePostReactionInFirestore, getFirebaseIdToken } from '../services/firestoreService';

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

export const PostCard: React.FC<PostCardProps> = ({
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
  const [elements, setElements] = useState<ElementConfig[]>([]);
  const [ranks, setRanks] = useState<RankConfig[]>([]);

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
    fetchElementsList().then(setElements).catch(() => {});
    fetchRanksList().then(res => {
      if (Array.isArray(res)) setRanks(res);
    }).catch(() => {});
  }, []);

  const songs: SongEntry[] = post.songs || [];
  const hasSongs = songs.length > 0;

  // Check scroll position to enable/disable arrow buttons
  const updateScrollState = () => {
    if (!scrollContainerRef.current) return;
    const { scrollLeft, scrollWidth, clientWidth } = scrollContainerRef.current;
    setCanScrollLeft(scrollLeft > 6);
    setCanScrollRight(scrollLeft + clientWidth < scrollWidth - 6);
  };

  useEffect(() => {
    updateScrollState();
    const el = scrollContainerRef.current;
    if (!el) return;
    el.addEventListener('scroll', updateScrollState, { passive: true });
    window.addEventListener('resize', updateScrollState);
    return () => {
      el.removeEventListener('scroll', updateScrollState);
      window.removeEventListener('resize', updateScrollState);
    };
  }, [songs.length]);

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


  // Format post publication date
  const formattedDate = new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(new Date(post.publishedAt || Date.now()));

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
              className="text-cyan-400 hover:text-cyan-300 underline underline-offset-2 font-medium hover:underline inline-flex items-center gap-0.5 transition-colors cursor-pointer"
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
              className="text-cyan-400 hover:text-cyan-300 underline underline-offset-2 font-medium hover:underline inline-flex items-center gap-0.5 break-all transition-colors cursor-pointer"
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

  // Dynamic sharp top-rule accent & kicker color based on category
  const isAllView = activeCategory === 'All';

  return (
    <article className="w-full sharp-card-interactive border-t-4 border-t-[#600296] p-4 sm:p-5 animate-post-entrance">
      {/* Unboxed Editorial Category Kicker Bar when in 'All' feed */}
      {isAllView && (
        <div className="mb-3 pb-2.5 border-b border-[#967b02]/55 flex items-center justify-between flex-wrap gap-2 text-xs">
          <div className="flex items-center gap-2.5 flex-wrap">
            <span className="text-[11px] font-bold uppercase tracking-widest font-mono text-pink-300">
              {post.category}
            </span>
            {post.category === 'Daily mission' && (
              <>
                <span aria-hidden="true" className="text-[#967b02]">/</span>
                <CountdownBadge type="daily" compact />
              </>
            )}
            {post.category === 'Weekly mission' && (
              <>
                <span aria-hidden="true" className="text-[#967b02]">/</span>
                <CountdownBadge type="weekly" compact />
              </>
            )}
            {post.category === 'Weekly Leaderboard' && (
              <>
                <span aria-hidden="true" className="text-[#967b02]">/</span>
                <CountdownBadge type="leaderboard" compact />
              </>
            )}
            <span aria-hidden="true" className="text-[#967b02]">/</span>
            <span className="text-zinc-300 text-[11px] font-mono-numbers">
              {formattedDate}
            </span>
          </div>
        </div>
      )}

      {/* Post Top Author & Actions Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#967b02]/55 text-xs">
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
              <span className="absolute -bottom-1 -right-1 p-0.5 bg-[#967b02] text-white z-20">
                <Crown className="w-2.5 h-2.5" />
              </span>
            )}
            {post.author?.role?.toLowerCase() === 'staff' && (
              <span className="absolute -bottom-1 -right-1 p-0.5 bg-[#600296] border border-[#967b02] text-white z-20">
                <Shield className="w-2.5 h-2.5" />
              </span>
            )}
          </div>

          <div>
            <div className="flex items-center gap-1.5 font-semibold text-zinc-100 text-xs leading-none">
              <span className="group-hover/author:text-pink-300 transition-colors">
                {post.author?.name || 'RoBeats!News Staff'}
              </span>
              <span aria-hidden="true" className="text-[#967b02]">·</span>
              <span className={`text-[11px] font-semibold ${
                post.author?.role?.toLowerCase() === 'admin'
                  ? 'text-amber-300'
                  : 'text-pink-300'
              }`}>
                {post.author?.role?.toLowerCase() === 'admin' ? 'Admin' : 'RoBeats!News Staff'}
              </span>
            </div>
            <div className="flex items-center gap-1.5 text-zinc-400 text-[11px] font-mono-numbers mt-1 leading-none">
              <Calendar className="w-3 h-3 text-pink-300/80" />
              <span>{formattedDate}</span>
            </div>
          </div>
        </button>

        {/* Action Controls: Edit Post & Delete Post (Staff & Admin) */}
        {(canEdit || canDelete) && (
          <div className="flex items-center gap-1.5">
            {canEdit && onEdit && (
              <button
                type="button"
                onClick={() => onEdit(post)}
                className="px-2.5 py-1 text-zinc-100 hover:text-white bg-[#150426] hover:bg-[#600296] border border-[#967b02] text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <Edit3 className="w-3.5 h-3.5 text-pink-300" />
                <span>Edit</span>
              </button>
            )}

            {canDelete && onDelete && (
              confirmDelete ? (
                <div className="flex items-center gap-1.5 bg-rose-950/80 border border-[#967b02] px-2.5 py-1 text-xs">
                  <span className="text-rose-200 text-[11px] font-semibold">Delete?</span>
                  <button
                    type="button"
                    onClick={handleExecuteDelete}
                    disabled={isDeleting}
                    className="px-2 py-0.5 bg-rose-600 hover:bg-rose-500 text-white font-bold text-[10px] cursor-pointer disabled:opacity-50"
                  >
                    {isDeleting ? 'Deleting...' : 'Confirm'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    disabled={isDeleting}
                    className="p-0.5 text-zinc-300 hover:text-white cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="p-1.5 border border-[#967b02]/60 hover:border-[#967b02] text-zinc-300 hover:text-rose-300 hover:bg-rose-950/60 cursor-pointer transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )
            )}
          </div>
        )}
      </div>

      {/* Post Title */}
      {post.title && (
        <div className="pt-3.5 pb-1">
          <div className="flex flex-wrap items-baseline gap-2.5">
            <h2 className="text-lg sm:text-xl font-black text-white tracking-tight leading-snug text-balance">
              {post.title}
            </h2>
            {post.category === 'New song' && (
              <span className="text-[11px] font-mono font-semibold text-pink-300">
                / New Song Release
              </span>
            )}
            {post.category === 'Updates' && (
              <span className="text-[11px] font-mono font-semibold text-pink-300">
                / Patch Notes
              </span>
            )}
          </div>
        </div>
      )}

      {/* Post Content / Patch Notes / Announcements with Hyperlink Support */}
      {post.content && (
        <div className="pt-1.5 pb-2">
          {post.category === 'Updates' ? (
            <div className="p-4 bg-[#06030A] border border-[#967b02] text-sm text-zinc-100 leading-relaxed">
              {renderFormattedContent(post.content)}
            </div>
          ) : (
            <div className="text-sm text-zinc-200 leading-relaxed">
              {renderFormattedContent(post.content)}
            </div>
          )}
        </div>
      )}

      {/* Optional Cover Banner for Updates */}
      {post.category === 'Updates' && post.coverImage && (
        <div className="my-3 overflow-hidden max-h-64 border border-[#967b02]">
          <img
            src={post.coverImage}
            alt={post.title}
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
            onError={e => { (e.target as HTMLElement).style.display = 'none'; }}
          />
        </div>
      )}

      {/* Songs Showcase: Shows ONLY song with chosen difficulty */}
      {hasSongs && (
        <div className="mt-3.5">
          {/* Header of Songs Showcase with Arrow Navigation */}
          <div className="flex items-center justify-between mb-2.5">
            <div className="flex items-center gap-2">
              <Music className="w-3.5 h-3.5 text-pink-300" />
              <span className="text-xs font-bold text-pink-100 uppercase tracking-wider font-mono">
                Songs ({songs.length})
              </span>
            </div>

            {/* Sharp Left and Right Arrow Navigation Buttons */}
            <div className="hidden sm:flex items-center gap-1">
              <button
                type="button"
                onClick={() => handleScroll('left')}
                disabled={!canScrollLeft}
                className={`w-7 h-7 border border-[#967b02] cursor-pointer flex items-center justify-center transition-colors ${
                  canScrollLeft
                    ? 'bg-[#150426] hover:bg-[#600296] text-pink-100 hover:text-white'
                    : 'bg-[#120320] text-zinc-600 border-[#967b02]/40 cursor-not-allowed opacity-50'
                }`}
                aria-label="Scroll left"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                onClick={() => handleScroll('right')}
                disabled={!canScrollRight}
                className={`w-7 h-7 border border-[#967b02] cursor-pointer flex items-center justify-center transition-colors ${
                  canScrollRight
                    ? 'bg-[#150426] hover:bg-[#600296] text-pink-100 hover:text-white'
                    : 'bg-[#120320] text-zinc-600 border-[#967b02]/40 cursor-not-allowed opacity-50'
                }`}
                aria-label="Scroll right"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Horizontal Scrollable Carousel Container */}
          <div className="relative">
            <div
              ref={scrollContainerRef}
              className="flex items-stretch gap-2.5 overflow-x-auto scrollbar-none snap-x snap-mandatory py-1 px-0.5 touch-pan-x overscroll-x-contain"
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

                return (
                  <div
                    key={song.uniqueKey || `${post.id || 'p'}_${song.id || 's'}_${index}`}
                    onClick={() => onSongClick && onSongClick(song)}
                    className="snap-start shrink-0 w-[156px] sm:w-[168px] bg-[#06030A] border border-[#967b02] hover:bg-[#270842] p-2 flex flex-col justify-between group/song cursor-pointer transition-all duration-150"
                  >
                    <div>
                      {/* Sharp Square Cover Art with Difficulty Frame */}
                      <FramedSongCover
                        coverArt={song.coverArt || song.coverArtNormal || song.coverArtEasy || song.coverArtHard || ''}
                        difficulty={diffLetter}
                        song={song}
                        hasEasyDifficulty={hasE}
                        className="w-full aspect-square overflow-hidden bg-[#120320] border border-[#967b02] mb-2"
                        imageClassName="w-full h-full object-cover group-hover/song:scale-105 transition-transform duration-200 ease-out"
                        showDifficultyBadge={false}
                      >
                        {/* Top-Left Rank Icon on Cover Art */}
                        {(post.category === 'Daily mission' || post.category === 'Weekly mission') && missionRankName && (
                          <div
                            className="absolute top-1 left-1 p-1 bg-[#06030A]/95 border border-[#967b02] flex items-center justify-center leading-none z-20"
                          >
                            {rankObj?.iconUrl ? (
                              <img
                                src={rankObj.iconUrl}
                                alt={missionRankName}
                                className="w-3.5 h-3.5 object-contain shrink-0"
                                onError={e => { (e.target as HTMLElement).style.display = 'none'; }}
                              />
                            ) : (
                              <Star className="w-3.5 h-3.5 text-amber-400 fill-amber-400" />
                            )}
                          </div>
                        )}

                        {/* Linked Element Badge */}
                        {elData && (
                          <div
                            className={`absolute top-1 right-1 p-1.5 flex items-center justify-center border border-[#967b02] leading-none z-20 ${elData.bg}`}
                          >
                            {elData.imageUrl ? (
                              <img
                                src={elData.imageUrl}
                                alt={elData.name}
                                className="w-[18px] h-[18px] object-contain shrink-0"
                                onError={e => { (e.target as HTMLElement).style.display = 'none'; }}
                              />
                            ) : (
                              <Disc className={`w-[18px] h-[18px] ${elData.text}`} />
                            )}
                          </div>
                        )}

                        {/* 'No misses' Tag */}
                        {Boolean(song.noMisses || song.isNoMisses) && (
                          <div
                            className="absolute bottom-1 left-1 right-1 px-1.5 py-0.5 bg-[#600296] text-white font-black text-[9px] uppercase tracking-wider text-center border border-[#967b02] flex items-center justify-center z-20"
                          >
                            <span className="truncate">No misses</span>
                          </div>
                        )}

                        {/* 'Score required' Tag */}
                        {Boolean(song.requiredScore) && (
                          <div
                            className="absolute bottom-1 left-1 right-1 px-1.5 py-0.5 bg-[#967b02] text-white font-black text-[9px] uppercase tracking-wider text-center border border-amber-300 flex items-center justify-center z-20"
                          >
                            <span className="truncate">Score: {song.requiredScore}</span>
                          </div>
                        )}
                      </FramedSongCover>

                      {/* Song Name & Artist */}
                      <div className="space-y-0.5 mb-2">
                        <h4 className="text-xs font-bold text-white group-hover/song:text-pink-300 truncate leading-tight transition-colors">
                          "{song.title}"
                        </h4>
                        <p className="text-[11px] text-zinc-400 truncate leading-tight">
                          by "{song.artist}"
                        </p>
                      </div>
                    </div>

                    {/* Sharp Bottom Spec Bar */}
                    <div className="pt-2 border-t border-[#967b02]/55 flex items-center justify-between gap-1">
                      <span className="text-[10px] font-mono text-zinc-400 uppercase">
                        Diff
                      </span>
                      <div className="flex items-center gap-1 flex-wrap justify-end">
                        {song.missionRank && (
                          <div
                            className="flex items-center gap-1 px-1.5 py-0.5 bg-[#0B0612] border border-[#967b02] text-[10px] font-bold"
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
                                className="w-1.5 h-1.5 shrink-0"
                                style={{ backgroundColor: rankObj?.color || '#F59E0B' }}
                              />
                            )}
                            <span style={{ color: rankObj?.color || '#f3eafa' }}>
                              {song.missionRank}
                            </span>
                          </div>
                        )}

                        {(song.noMisses || song.isNoMisses) && (
                          <span
                            className="px-1.5 py-0.5 bg-[#600296] border border-[#967b02] text-[10px] font-bold text-pink-100"
                          >
                            No misses
                          </span>
                        )}

                        {Boolean(song.requiredScore) && (
                          <span
                            className="px-1.5 py-0.5 bg-[#967b02]/35 border border-[#967b02] text-[10px] font-bold text-amber-200"
                          >
                            {song.requiredScore}
                          </span>
                        )}

                        <span className={`px-1.5 py-0.5 font-mono-numbers font-bold text-[11px] border border-[#967b02] ${
                          diffLetter === 'E'
                            ? 'bg-emerald-950/80 text-emerald-300'
                            : diffLetter === 'H'
                            ? 'bg-rose-950/80 text-rose-300'
                            : 'bg-[#600296]/70 text-pink-100'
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

      {/* SHARP POST REACTIONS BAR */}
      <div className="mt-4 pt-3 border-t border-[#967b02]/55 flex flex-wrap items-center justify-between gap-2 text-xs">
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
                  className={`flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold border border-[#967b02] transition-colors cursor-pointer ${
                    hasReacted
                      ? 'bg-[#600296] text-white'
                      : count > 0
                      ? 'bg-[#150426] text-zinc-100 hover:bg-[#600296]/60'
                      : 'bg-[#06030A] text-zinc-300 hover:text-white hover:bg-[#600296]/50'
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
            className="flex items-center gap-1.5 px-2.5 py-1 bg-[#150426] hover:bg-[#600296] border border-[#967b02] text-pink-200 hover:text-white text-xs font-semibold cursor-pointer transition-colors"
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
};

