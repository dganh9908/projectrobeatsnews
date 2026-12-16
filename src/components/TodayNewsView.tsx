import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Edit3,
  Trash2,
  X,
  Star,
  Music,
} from 'lucide-react';
import {
  NewsArticle,
  SongEntry,
  ElementConfig,
  RankConfig,
  DifficultyFramesConfig,
  DEFAULT_DIFFICULTY_FRAMES,
  hasDifficulty,
} from '../types';
import { useAuth } from '../context/AuthContext';
import { LiveCountdownValue } from './CountdownTimer';
import { FramedSongCover } from './FramedSongCover';
import {
  fetchElementsList,
  fetchRanksList,
  fetchDifficultyFrames,
  getCachedElementsList,
  getCachedRanksList,
  getCachedDifficultyFrames,
} from '../services/fandomService';
import { getElementData } from '../constants/elements';

interface TodayNewsViewProps {
  posts: NewsArticle[];
  onDelete?: (id: string) => Promise<void> | void;
  onEdit?: (post: NewsArticle) => void;
  onSongClick?: (song: SongEntry) => void;
  onOpenAccount?: (tab?: 'login' | 'profile') => void;
  onUserClick?: (author: any) => void;
}

const RANK_ORDER = ['Star', 'Pro', 'Amateur', 'Novice', 'Beginner'] as const;

function resolveChosenDifficulty(song: SongEntry): {
  letter: 'E' | 'N' | 'H';
  number: string;
  hasE: boolean;
} {
  const hasE = hasDifficulty(song.difficulty?.easy);
  const hasN = hasDifficulty(song.difficulty?.normal);
  const hasH = hasDifficulty(song.difficulty?.hard);

  const rawChosen = (song.chosenDifficulty || 'N').toUpperCase();
  let letter: 'E' | 'N' | 'H' = rawChosen.startsWith('E')
    ? 'E'
    : rawChosen.startsWith('H')
    ? 'H'
    : 'N';

  if (letter === 'E' && !hasE) {
    letter = hasN ? 'N' : hasH ? 'H' : 'N';
  } else if (letter === 'H' && !hasH) {
    letter = hasN ? 'N' : hasE ? 'E' : 'N';
  }

  const rawVal =
    letter === 'E'
      ? song.difficulty?.easy
      : letter === 'H'
      ? song.difficulty?.hard
      : song.difficulty?.normal;

  return {
    letter,
    number: hasDifficulty(rawVal) ? String(rawVal).trim() : '',
    hasE,
  };
}

export const TodayNewsView: React.FC<TodayNewsViewProps> = React.memo(({
  posts,
  onDelete,
  onEdit,
  onSongClick,
}) => {
  const { user, isAuthenticated } = useAuth();

  const [elements, setElements] = useState<ElementConfig[]>(() => getCachedElementsList() || []);
  const [ranks, setRanks] = useState<RankConfig[]>(() => getCachedRanksList() || []);
  const [frames, setFrames] = useState<DifficultyFramesConfig>(
    () => getCachedDifficultyFrames() || DEFAULT_DIFFICULTY_FRAMES
  );
  const [confirmDeletePostId, setConfirmDeletePostId] = useState<string | null>(null);
  const [deletingPostId, setDeletingPostId] = useState<string | null>(null);

  // Refs for Daily Mission ping-pong auto-scroll
  const dailyScrollRef = useRef<HTMLDivElement | null>(null);
  const isHoveringDailyRef = useRef(false);
  const userPauseUntilRef = useRef(0);

  useEffect(() => {
    let active = true;
    fetchElementsList()
      .then((res) => {
        if (active) setElements(res);
      })
      .catch(() => {});
    fetchRanksList()
      .then((res) => {
        if (active && Array.isArray(res)) setRanks(res);
      })
      .catch(() => {});
    fetchDifficultyFrames()
      .then((res) => {
        if (active) setFrames(res);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const canEdit =
    isAuthenticated &&
    user &&
    (user.role === 'admin' || user.role === 'staff' || user.permissions?.canPublishNews);

  const canDelete =
    isAuthenticated &&
    user &&
    (user.role === 'admin' || user.role === 'staff' || user.permissions?.canDeleteContent);

  const dailyPosts = useMemo(
    () => posts.filter((p) => p.category.toLowerCase() === 'daily mission'),
    [posts]
  );
  const weeklyMissionPost = useMemo(
    () => posts.find((p) => p.category.toLowerCase() === 'weekly mission') || null,
    [posts]
  );
  const weeklyLeaderboardPost = useMemo(
    () => posts.find((p) => p.category.toLowerCase() === 'weekly leaderboard') || null,
    [posts]
  );

  const primaryDailyPost = dailyPosts[0] || null;

  // Group Daily Mission songs by official RoBeats rank order (Star -> Pro -> Amateur -> Novice -> Beginner)
  const groupedDailySongs = useMemo(() => {
    const allDailySongs: Array<{ song: SongEntry; post: NewsArticle; idx: number }> = [];
    dailyPosts.forEach((p) => {
      (p.songs || []).forEach((song, idx) => {
        allDailySongs.push({ song, post: p, idx });
      });
    });

    const buckets = new Map<string, Array<{ song: SongEntry; post: NewsArticle; idx: number }>>();
    for (const rankName of RANK_ORDER) {
      buckets.set(rankName.toLowerCase(), []);
    }
    const unranked: Array<{ song: SongEntry; post: NewsArticle; idx: number }> = [];

    for (const entry of allDailySongs) {
      const rankName = (entry.song.missionRank || entry.post.missionRank || '').trim().toLowerCase();
      if (rankName && buckets.has(rankName)) {
        buckets.get(rankName)!.push(entry);
      } else {
        unranked.push(entry);
      }
    }

    const sections: Array<{
      rankName: string;
      rankObj: RankConfig | null;
      items: Array<{ song: SongEntry; post: NewsArticle; idx: number }>;
    }> = [];

    for (const rankName of RANK_ORDER) {
      const items = buckets.get(rankName.toLowerCase()) || [];
      if (items.length > 0) {
        const rankObj =
          ranks.find((r) => r.name.toLowerCase() === rankName.toLowerCase()) || null;
        sections.push({ rankName, rankObj, items });
      }
    }

    if (unranked.length > 0) {
      sections.push({
        rankName: sections.length > 0 ? 'Other' : 'Missions',
        rankObj: null,
        items: unranked,
      });
    }

    return sections;
  }, [dailyPosts, ranks]);

  // Smooth ping-pong auto-scroll for Daily Mission (zero layout thrashing in rAF):
  // - Desktop (>=1024px): top -> bottom -> pause -> bottom -> top
  // - Mobile (<1024px): left -> right -> pause -> right -> left
  useEffect(() => {
    const el = dailyScrollRef.current;
    if (!el || groupedDailySongs.length === 0) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReducedMotion) return;

    let rafId = 0;
    let isDesktop = typeof window !== 'undefined' && window.innerWidth >= 1024;
    let cachedMaxScroll = isDesktop
      ? Math.max(0, el.scrollHeight - el.clientHeight)
      : Math.max(0, el.scrollWidth - el.clientWidth);
    let isInViewport = true;
    let direction: 1 | -1 = 1; // 1 = down/right, -1 = up/left
    let lastTimestamp = performance.now();
    let edgePauseUntil = lastTimestamp + 1200;
    let virtualPos = isDesktop ? el.scrollTop : el.scrollLeft;
    let lastWrittenPx = Math.round(virtualPos);

    const SPEED_Y = 32;
    const SPEED_X = 36;
    const EDGE_PAUSE_MS = 1400;

    const measureDimensions = () => {
      const nextDesktop = typeof window !== 'undefined' && window.innerWidth >= 1024;
      if (nextDesktop !== isDesktop) {
        isDesktop = nextDesktop;
        direction = 1;
        virtualPos = isDesktop ? el.scrollTop : el.scrollLeft;
        lastWrittenPx = Math.round(virtualPos);
        edgePauseUntil = performance.now() + 900;
      }
      cachedMaxScroll = isDesktop
        ? Math.max(0, el.scrollHeight - el.clientHeight)
        : Math.max(0, el.scrollWidth - el.clientWidth);
    };

    const resizeObserver =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measureDimensions) : null;
    resizeObserver?.observe(el);
    window.addEventListener('resize', measureDimensions, { passive: true });

    const intersectionObserver =
      typeof IntersectionObserver !== 'undefined'
        ? new IntersectionObserver(
            (entries) => {
              isInViewport = entries[0]?.isIntersecting ?? true;
              if (isInViewport) {
                lastTimestamp = performance.now();
              }
            },
            { threshold: 0.05 }
          )
        : null;
    intersectionObserver?.observe(el);

    const handleVisibilityChange = () => {
      if (!document.hidden) {
        lastTimestamp = performance.now();
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    const step = (now: number) => {
      rafId = window.requestAnimationFrame(step);

      if (document.hidden || !isInViewport || cachedMaxScroll <= 2) {
        lastTimestamp = now;
        return;
      }

      const dt = Math.min((now - lastTimestamp) / 1000, 0.08);
      lastTimestamp = now;

      const isPaused =
        isHoveringDailyRef.current ||
        now < userPauseUntilRef.current ||
        now < edgePauseUntil;

      if (isPaused) {
        virtualPos = isDesktop ? el.scrollTop : el.scrollLeft;
        lastWrittenPx = Math.round(virtualPos);
        return;
      }

      const speed = isDesktop ? SPEED_Y : SPEED_X;
      virtualPos += direction * speed * dt;

      if (direction === 1 && virtualPos >= cachedMaxScroll) {
        virtualPos = cachedMaxScroll;
        direction = -1;
        edgePauseUntil = now + EDGE_PAUSE_MS;
      } else if (direction === -1 && virtualPos <= 0) {
        virtualPos = 0;
        direction = 1;
        edgePauseUntil = now + EDGE_PAUSE_MS;
      }

      const targetPx = Math.round(virtualPos);
      if (targetPx !== lastWrittenPx) {
        lastWrittenPx = targetPx;
        if (isDesktop) el.scrollTop = targetPx;
        else el.scrollLeft = targetPx;
      }
    };

    rafId = window.requestAnimationFrame(step);
    return () => {
      window.cancelAnimationFrame(rafId);
      resizeObserver?.disconnect();
      intersectionObserver?.disconnect();
      window.removeEventListener('resize', measureDimensions);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [groupedDailySongs]);

  const pauseAutoScrollForUser = (ms: number = 2500) => {
    userPauseUntilRef.current = performance.now() + ms;
  };

  const weeklyMissionSongs = useMemo(
    () => (weeklyMissionPost?.songs || []).slice(0, 2),
    [weeklyMissionPost]
  );

  const weeklyLeaderboardSongs = useMemo(
    () => (weeklyLeaderboardPost?.songs || []).slice(0, 8),
    [weeklyLeaderboardPost]
  );

  const handleConfirmDelete = async (postId: string) => {
    if (!onDelete || deletingPostId) return;
    setDeletingPostId(postId);
    try {
      await onDelete(postId);
    } finally {
      setDeletingPostId(null);
      setConfirmDeletePostId(null);
    }
  };

  const renderStaffActions = (post: NewsArticle | null) => {
    if (!post || (!canEdit && !canDelete)) return null;
    const isConfirming = confirmDeletePostId === post.id;
    const isDeleting = deletingPostId === post.id;

    return (
      <div className="flex items-center gap-1.5 shrink-0">
        {canEdit && onEdit && (
          <button
            type="button"
            onClick={() => onEdit(post)}
            className="px-3 py-1.5 rounded-full text-white bg-white/15 hover:bg-white/25 border border-white/25 text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <Edit3 className="w-3.5 h-3.5" />
            <span>Edit</span>
          </button>
        )}
        {canDelete && onDelete && (
          isConfirming ? (
            <div className="flex items-center gap-1 bg-rose-950/90 border border-rose-400/50 rounded-full px-2 py-0.5 text-[11px]">
              <button
                type="button"
                onClick={() => handleConfirmDelete(post.id)}
                disabled={isDeleting}
                className="px-2 py-0.5 rounded-full bg-rose-600 hover:bg-rose-500 text-white font-bold text-[10px] cursor-pointer disabled:opacity-50"
              >
                {isDeleting ? '...' : 'Confirm'}
              </button>
              <button
                type="button"
                onClick={() => setConfirmDeletePostId(null)}
                disabled={isDeleting}
                className="p-0.5 rounded-full text-white/80 hover:text-white cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmDeletePostId(post.id)}
              className="p-1.5 rounded-full border border-white/25 bg-white/10 hover:bg-rose-600 text-white/90 hover:text-white cursor-pointer transition-colors"
              aria-label="Delete post"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )
        )}
      </div>
    );
  };

  return (
    <div className="w-full flex-1 min-h-0 flex flex-col">
      {/* Full-Bleed Balanced 2-Column Today News Board (fluidly scales to fit browser viewport) */}
      <div className="w-full flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-2 bg-slate-950 lg:overflow-hidden">
        {/* LEFT HALF: DAILY MISSION (Dark Green Header + Deeper Dark Green Background) */}
        <section className="flex flex-col min-h-0 bg-[#072112] border-b lg:border-b-0 lg:border-r border-emerald-950 overflow-hidden lg:h-full">
          {/* Dark Green Header — synchronized fluid height with Weekly Mission & Weekly Leaderboard */}
          <div className="px-[clamp(0.875rem,2vw,1.75rem)] py-[clamp(0.5rem,1.1vh,0.85rem)] min-h-[clamp(60px,8vh,82px)] bg-[#14532D] border-b border-emerald-900/60 flex items-center justify-between gap-3 shrink-0">
            <div className="min-w-0">
              <h2 className="text-[clamp(1.1rem,1.7vw,1.75rem)] text-white leading-tight font-dela uppercase">
                DAILY MISSION
              </h2>
              <div className="mt-1 flex items-center gap-x-2 text-[clamp(0.6875rem,0.85vw,0.8125rem)] leading-none">
                <span className="text-emerald-100/90 font-medium">Time remaining:</span>
                <LiveCountdownValue
                  type="daily"
                  className="font-mono-numbers font-bold text-emerald-200"
                />
              </div>
            </div>
            {renderStaffActions(primaryDailyPost)}
          </div>

          {/* Mobile: Horizontal Ping-Pong Auto-Scroll | Desktop: Vertical Ping-Pong Auto-Scroll */}
          <div
            ref={dailyScrollRef}
            onMouseEnter={() => {
              isHoveringDailyRef.current = true;
            }}
            onMouseLeave={() => {
              isHoveringDailyRef.current = false;
            }}
            onWheel={() => pauseAutoScrollForUser(2500)}
            onTouchStart={() => {
              isHoveringDailyRef.current = true;
              pauseAutoScrollForUser(3000);
            }}
            onTouchEnd={() => {
              isHoveringDailyRef.current = false;
              pauseAutoScrollForUser(2500);
            }}
            className="flex flex-row flex-nowrap items-start gap-[clamp(0.85rem,3vw,1.25rem)] px-[clamp(0.875rem,2vw,1.75rem)] py-[clamp(0.75rem,1.6vh,1.25rem)] overflow-x-auto overflow-y-hidden lg:block lg:flex-1 lg:min-h-0 lg:overflow-x-hidden lg:overflow-y-auto lg:space-y-[clamp(1rem,2vh,1.5rem)] bg-[#072112]"
          >
            {groupedDailySongs.length === 0 ? (
              <div className="w-full py-6 lg:h-full lg:min-h-[200px] lg:py-8 flex flex-col items-center justify-center text-center space-y-3">
                <div className="w-11 h-11 rounded-2xl bg-emerald-950/90 border border-emerald-800/70 flex items-center justify-center text-emerald-300">
                  <Music className="w-5 h-5" />
                </div>
                <p className="text-sm font-semibold text-emerald-100/80">No Daily Mission posted today yet</p>
              </div>
            ) : (
              groupedDailySongs.map(({ rankName, rankObj, items }) => (
                <div
                  key={rankName}
                  className="shrink-0 flex flex-col gap-2 pr-4 border-r border-emerald-900/60 last:border-r-0 last:pr-1 lg:shrink lg:block lg:pr-0 lg:border-r-0 lg:space-y-[clamp(0.5rem,1vh,0.75rem)]"
                >
                  {/* Rank Heading: Static left-aligned on mobile for smooth GPU scrolling, right-aligned on desktop */}
                  <div className="w-fit flex items-center gap-1.5 pb-1 border-b border-emerald-800/60 lg:w-full lg:justify-end lg:gap-2">
                    {rankObj?.iconUrl ? (
                      <img
                        src={rankObj.iconUrl}
                        alt={rankName}
                        referrerPolicy="no-referrer"
                        decoding="async"
                        loading="lazy"
                        className="w-[clamp(0.9rem,1.2vw,1.25rem)] h-[clamp(0.9rem,1.2vw,1.25rem)] object-contain shrink-0"
                        onError={(e) => {
                          (e.target as HTMLElement).style.display = 'none';
                        }}
                      />
                    ) : (
                      <Star
                        className="w-[clamp(0.9rem,1.2vw,1.15rem)] h-[clamp(0.9rem,1.2vw,1.15rem)] shrink-0"
                        style={{ color: rankObj?.color || '#34D399' }}
                      />
                    )}
                    <h3
                      className="text-[clamp(0.9rem,1.25vw,1.25rem)] font-black tracking-tight font-display whitespace-nowrap"
                      style={{ color: rankObj?.color || '#ECFDF5' }}
                    >
                      {rankName}
                    </h3>
                  </div>

                  {/* Mobile: Fluid Horizontal Row | Desktop: Balanced 5-Across Grid */}
                  <div className="flex flex-row flex-nowrap gap-[clamp(0.6rem,2.2vw,0.85rem)] pt-1 pr-1 lg:grid lg:grid-cols-5 lg:gap-x-[clamp(0.65rem,1.2vw,1.25rem)] lg:gap-y-[clamp(0.75rem,1.5vh,1.25rem)] lg:pr-1.5">
                    {items.map(({ song, post, idx }) => {
                      const { letter, number, hasE } = resolveChosenDifficulty(song);
                      const elData = getElementData(song.element || '', elements);
                      const isNoMisses = Boolean(song.noMisses || song.isNoMisses);

                      return (
                        <button
                          key={song.uniqueKey || `${post.id}_${song.id}_${idx}`}
                          type="button"
                          onClick={() => onSongClick?.(song)}
                          className="shrink-0 w-[clamp(66px,18vw,86px)] lg:w-full lg:max-w-[128px] lg:mx-auto group/item flex flex-col items-center text-center rounded-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 cursor-pointer"
                        >
                          <div className="w-full pt-[8%] pr-[8%] pb-[6%] pl-[2%]">
                            <FramedSongCover
                              coverArt={
                                song.coverArt ||
                                song.coverArtNormal ||
                                song.coverArtEasy ||
                                song.coverArtHard ||
                                ''
                              }
                              difficulty={letter}
                              difficultyValue={number}
                              frames={frames}
                              song={song}
                              isNoMisses={isNoMisses}
                              hasEasyDifficulty={hasE}
                              elementData={elData}
                              showElementBadge={Boolean(elData)}
                              showDifficultyLevel
                              badgeSize="fluid"
                              className="w-full"
                              imageClassName="w-full h-full object-cover group-hover/item:scale-105"
                            />
                          </div>

                          <span className="mt-1 w-full text-[clamp(0.625rem,0.78vw,0.75rem)] font-bold text-emerald-50 group-hover/item:text-emerald-300 truncate leading-tight transition-colors">
                            {song.title}
                          </span>
                          {isNoMisses && (
                            <span className="mt-0.5 text-[clamp(0.5rem,0.62vw,0.625rem)] font-extrabold uppercase tracking-wider bg-gradient-to-r from-red-400 via-orange-400 to-yellow-300 bg-clip-text text-transparent font-mono">
                              No misses
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))
            )}
          </div>
        </section>

        {/* RIGHT HALF: Proportional Vertical Split between WEEKLY MISSION (Top) & WEEKLY LEADERBOARD (Bottom) */}
        <div className="flex flex-col lg:grid lg:grid-rows-[minmax(0,0.92fr)_minmax(0,1.08fr)] min-h-0 bg-[#07222E] lg:h-full overflow-hidden">
          {/* TOP-RIGHT PANEL: WEEKLY MISSION */}
          <section className="flex flex-col min-h-0 border-b border-amber-950 bg-[#241305] overflow-hidden">
            {/* Dark Yellow Header — synchronized fluid height */}
            <div className="px-[clamp(0.875rem,2vw,1.75rem)] py-[clamp(0.5rem,1.1vh,0.85rem)] min-h-[clamp(60px,8vh,82px)] bg-[#713F12] border-b border-amber-900/60 flex items-center justify-between gap-3 shrink-0">
              <div className="min-w-0">
                <h2 className="text-[clamp(1.1rem,1.7vw,1.75rem)] text-white leading-tight font-dela uppercase">
                  WEEKLY MISSION
                </h2>
                <div className="mt-1 flex items-center gap-x-2 text-[clamp(0.6875rem,0.85vw,0.8125rem)] leading-none">
                  <span className="text-amber-100/90 font-medium">Time remaining:</span>
                  <LiveCountdownValue
                    type="weekly"
                    className="font-mono-numbers font-bold text-amber-200"
                  />
                </div>
              </div>
              {renderStaffActions(weeklyMissionPost)}
            </div>

            {/* 2 Weekly Mission Song Rows — proportionally centered and scaled with viewport */}
            <div className="wm-stage flex-1 min-h-0 px-[clamp(0.875rem,2vw,1.75rem)] py-[clamp(0.65rem,1.4vh,1.15rem)] flex flex-col justify-center gap-[clamp(0.5rem,1.2vh,0.95rem)] bg-[#241305]">
              {weeklyMissionSongs.length === 0 ? (
                <div className="py-5 flex flex-col items-center justify-center text-center">
                  <p className="text-sm font-semibold text-amber-100/75">
                    No Weekly Mission posted this week yet
                  </p>
                </div>
              ) : (
                weeklyMissionSongs.map((song, idx) => {
                  const { letter, number, hasE } = resolveChosenDifficulty(song);
                  const elData = getElementData(song.element || '', elements);
                  const rankName = song.missionRank || (idx === 0 ? 'Star' : 'Pro');
                  const rankObj = ranks.find(
                    (r) => r.name.toLowerCase() === rankName.toLowerCase()
                  );

                  return (
                    <button
                      key={song.uniqueKey || `${weeklyMissionPost?.id}_${song.id}_${idx}`}
                      type="button"
                      onClick={() => onSongClick?.(song)}
                      className={`wm-flip-bar ${idx > 0 ? 'wm-flip-bar-delay' : ''} w-full text-left flex items-center gap-[clamp(0.75rem,1.4vw,1.15rem)] p-[clamp(0.5rem,1.1vh,0.85rem)] rounded-2xl bg-[#341B08]/90 hover:bg-[#42230B] border border-amber-800/50 hover:border-amber-500/70 transition-colors cursor-pointer group/wm`}
                    >
                      <div className="shrink-0 w-[clamp(58px,15.5vw,72px)] lg:w-[clamp(58px,8.8vmin,90px)] pt-1.5 pr-2.5 pb-2.5 pl-0.5">
                        <FramedSongCover
                          coverArt={
                            song.coverArt ||
                            song.coverArtNormal ||
                            song.coverArtEasy ||
                            song.coverArtHard ||
                            ''
                          }
                          difficulty={letter}
                          difficultyValue={number}
                          frames={frames}
                          song={song}
                          hasEasyDifficulty={hasE}
                          elementData={elData}
                          showElementBadge={Boolean(elData)}
                          showDifficultyLevel
                          badgeSize="fluid"
                          elementSize="lg"
                          className="w-full"
                          imageClassName="w-full h-full object-cover group-hover/wm:scale-105"
                        />
                      </div>

                      <div className="min-w-0 flex-1 space-y-[clamp(0.125rem,0.35vh,0.3rem)]">
                        <div className="flex items-center gap-1.5 text-[clamp(0.6875rem,0.85vw,0.8125rem)] font-bold">
                          {rankObj?.iconUrl && (
                            <img
                              src={rankObj.iconUrl}
                              alt={rankName}
                              referrerPolicy="no-referrer"
                              decoding="async"
                              loading="lazy"
                              className="w-3.5 h-3.5 object-contain shrink-0"
                              onError={(e) => {
                                (e.target as HTMLElement).style.display = 'none';
                              }}
                            />
                          )}
                          <span style={{ color: rankObj?.color || '#FBBF24' }}>
                            {rankName}
                          </span>
                        </div>

                        <h3 className="text-[clamp(0.9rem,1.25vw,1.25rem)] font-extrabold text-white group-hover/wm:text-amber-200 truncate leading-tight transition-colors">
                          {song.title}
                        </h3>

                        <div className="text-[clamp(0.6875rem,0.85vw,0.85rem)] text-amber-100/80 font-semibold flex flex-wrap items-baseline gap-1.5">
                          <span className="text-amber-200/75">Score Required:</span>
                          <span className="font-mono-numbers font-extrabold text-amber-300">
                            {song.requiredScore ? String(song.requiredScore) : '—'}
                          </span>
                        </div>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </section>

          {/* BOTTOM-RIGHT PANEL: WEEKLY LEADERBOARD */}
          <section className="flex flex-col min-h-0 overflow-hidden bg-[#07222E]">
            {/* Dark Cyan Header — synchronized fluid height */}
            <div className="px-[clamp(0.875rem,2vw,1.75rem)] py-[clamp(0.5rem,1.1vh,0.85rem)] min-h-[clamp(60px,8vh,82px)] bg-[#155E75] border-b border-cyan-900/60 flex items-center justify-between gap-3 shrink-0">
              <div className="min-w-0">
                <h2 className="text-[clamp(1.1rem,1.7vw,1.75rem)] text-white leading-tight font-dela uppercase">
                  WEEKLY LEADERBOARD
                </h2>
                <div className="mt-1 flex items-center gap-x-2 text-[clamp(0.6875rem,0.85vw,0.8125rem)] leading-none">
                  <span className="text-cyan-100/90 font-medium">Time remaining:</span>
                  <LiveCountdownValue
                    type="weekly"
                    className="font-mono-numbers font-bold text-cyan-200"
                  />
                </div>
              </div>
              {renderStaffActions(weeklyLeaderboardPost)}
            </div>

            {/* 4 columns x 2 rows (strictly #1 -> #8) scaling smoothly to both width & height */}
            <div className="flex-1 min-h-0 px-[clamp(0.875rem,2vw,1.75rem)] py-[clamp(0.65rem,1.5vh,1.25rem)] overflow-hidden flex flex-col justify-center bg-[#07222E]">
              {weeklyLeaderboardSongs.length === 0 ? (
                <div className="py-5 lg:py-6 flex flex-col items-center justify-center text-center">
                  <p className="text-sm font-semibold text-cyan-100/75">
                    No Weekly Leaderboard posted this week yet
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-4 gap-x-[clamp(0.55rem,1.6vw,1.35rem)] gap-y-[clamp(0.6rem,1.5vh,1.25rem)] w-full max-w-[clamp(320px,44vw,640px)] mx-auto items-center justify-items-center">
                  {weeklyLeaderboardSongs.map((song, idx) => {
                    const { letter, number, hasE } = resolveChosenDifficulty(song);
                    const elData = getElementData(song.element || '', elements);

                    return (
                      <button
                        key={song.uniqueKey || `${weeklyLeaderboardPost?.id}_${song.id}_${idx}`}
                        type="button"
                        onClick={() => onSongClick?.(song)}
                        title={song.title}
                        aria-label={song.title}
                        className="wl-flip-trigger min-w-0 w-full flex items-center justify-center group/lb rounded-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 cursor-pointer"
                      >
                        <div className="wl-flip-inner w-full max-w-[clamp(70px,21vw,110px)] lg:max-w-[clamp(70px,13vmin,128px)] pt-[8%] pr-[10%] pb-[10%] pl-[2%]">
                          <FramedSongCover
                            coverArt={
                              song.coverArt ||
                              song.coverArtNormal ||
                              song.coverArtEasy ||
                              song.coverArtHard ||
                              ''
                            }
                            difficulty={letter}
                            difficultyValue={number}
                            frames={frames}
                            song={song}
                            hasEasyDifficulty={hasE}
                            elementData={elData}
                            showElementBadge={Boolean(elData)}
                            showDifficultyLevel
                            badgeSize="fluid"
                            elementSize="lg"
                            className="w-full"
                            imageClassName="w-full h-full object-cover"
                          />
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
});

TodayNewsView.displayName = 'TodayNewsView';
