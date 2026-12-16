import React, { useState, useEffect } from 'react';
import { Music, Disc } from 'lucide-react';
import {
  DifficultyFramesConfig,
  ElementConfig,
  hasDifficulty,
  Song,
  SongEntry,
} from '../types';
import { getElementData } from '../constants/elements';
import {
  fetchDifficultyFrames,
  FRAMES_UPDATED_EVENT,
  getCachedDifficultyFrames,
} from '../services/fandomService';

export interface CoverElementDisplay {
  name: string;
  imageUrl?: string;
  bg?: string;
  text?: string;
}

interface FramedSongCoverProps {
  coverArt?: string;
  difficulty?: 'easy' | 'normal' | 'hard' | 'E' | 'N' | 'H' | string;
  difficultyValue?: string | number | null;
  frames?: DifficultyFramesConfig | null;
  className?: string;
  imageClassName?: string;
  alt?: string;
  fallbackIconSize?: number;
  showDifficultyBadge?: boolean;
  showDifficultyLevel?: boolean;
  showElementBadge?: boolean;
  elementData?: CoverElementDisplay | null;
  elements?: ElementConfig[];
  badgeSize?: 'xs' | 'sm' | 'md' | 'lg' | 'compact' | 'fluid';
  elementSize?: 'default' | 'lg';
  onClick?: () => void;
  title?: string;
  children?: React.ReactNode;
  hasEasyDifficulty?: boolean;
  isNoMisses?: boolean;
  song?: Song | SongEntry | null;
  songDifficulty?: any;
}

export const FramedSongCover: React.FC<FramedSongCoverProps> = React.memo(({
  coverArt,
  difficulty = 'normal',
  difficultyValue,
  frames,
  className = 'w-16 h-16',
  imageClassName = 'w-full h-full object-cover',
  alt = 'Song Cover',
  fallbackIconSize = 20,
  showDifficultyBadge = false,
  showDifficultyLevel,
  showElementBadge = true,
  elementData: providedElementData,
  elements,
  badgeSize = 'md',
  elementSize = 'default',
  onClick,
  children,
  hasEasyDifficulty,
  isNoMisses,
  song,
  songDifficulty,
}) => {
  const [imgError, setImgError] = useState(false);
  const [frameImgError, setFrameImgError] = useState(false);
  const [elementImgError, setElementImgError] = useState(false);
  const [autoFrames, setAutoFrames] = useState<DifficultyFramesConfig | null>(() =>
    getCachedDifficultyFrames()
  );

  // Auto-load global Easy/Normal/Hard frame overlays whenever frames prop is not explicitly passed
  useEffect(() => {
    if (frames !== undefined && frames !== null) return;
    let active = true;

    const cached = getCachedDifficultyFrames();
    if (cached) {
      setAutoFrames(cached);
    } else {
      fetchDifficultyFrames()
        .then((loaded) => {
          if (active) setAutoFrames(loaded);
        })
        .catch(() => {});
    }

    const handleFramesUpdated = (event: Event) => {
      const detail = (event as CustomEvent<DifficultyFramesConfig>).detail;
      if (active && detail) {
        setAutoFrames(detail);
      }
    };

    window.addEventListener(FRAMES_UPDATED_EVENT, handleFramesUpdated);
    return () => {
      active = false;
      window.removeEventListener(FRAMES_UPDATED_EVENT, handleFramesUpdated);
    };
  }, [frames]);

  // Check if easy / hard difficulty are actually available for this song
  const easyAvailable = (() => {
    if (hasEasyDifficulty !== undefined) return hasEasyDifficulty;
    if (song?.difficulty) return hasDifficulty(song.difficulty.easy);
    if (songDifficulty) return hasDifficulty(songDifficulty.easy);
    return true;
  })();

  const hardAvailable = (() => {
    if (song?.difficulty) return hasDifficulty(song.difficulty.hard);
    if (songDifficulty) return hasDifficulty(songDifficulty.hard);
    return true;
  })();

  // Normalize difficulty tier
  const normalizedDiff = (() => {
    if (!difficulty) return 'normal';
    const d = difficulty.toLowerCase().trim();
    if (d === 'e' || d.startsWith('easy')) {
      return easyAvailable ? 'easy' : 'normal';
    }
    if (d === 'h' || d.startsWith('hard')) {
      return hardAvailable ? 'hard' : 'normal';
    }
    return 'normal';
  })();

  const hasNoMissesTag =
    isNoMisses !== undefined
      ? isNoMisses
      : Boolean((song as SongEntry | null)?.noMisses || (song as SongEntry | null)?.isNoMisses);

  // Resolve numeric difficulty label for the top-right circular badge
  const resolvedDiffNumber = (() => {
    if (difficultyValue !== undefined && difficultyValue !== null && hasDifficulty(difficultyValue)) {
      return String(difficultyValue).trim();
    }
    const diffObj = song?.difficulty || songDifficulty;
    if (diffObj && typeof diffObj === 'object') {
      const val =
        normalizedDiff === 'easy'
          ? diffObj.easy
          : normalizedDiff === 'hard'
          ? diffObj.hard
          : diffObj.normal;
      if (hasDifficulty(val)) return String(val).trim();
    }
    return '';
  })();

  const shouldShowTopRightDiff =
    showDifficultyLevel !== undefined
      ? showDifficultyLevel && Boolean(resolvedDiffNumber || showDifficultyBadge)
      : Boolean(resolvedDiffNumber || showDifficultyBadge);

  const topRightDiffText =
    resolvedDiffNumber ||
    (normalizedDiff === 'easy' && easyAvailable
      ? 'EZ'
      : normalizedDiff === 'hard' && hardAvailable
      ? 'HD'
      : 'NM');

  // Resolve element icon for bottom-right corner
  const resolvedElement: CoverElementDisplay | null = (() => {
    if (!showElementBadge) return null;
    if (providedElementData !== undefined) return providedElementData;
    if (song?.element) {
      return getElementData(song.element, elements || []);
    }
    return null;
  })();

  const effectiveFrames = frames ?? autoFrames;

  const activeFrameUrl = (() => {
    if (!effectiveFrames) return '';
    if (normalizedDiff === 'easy' && easyAvailable) return (effectiveFrames.easy || '').trim();
    if (normalizedDiff === 'hard' && hardAvailable) return (effectiveFrames.hard || '').trim();
    if (normalizedDiff === 'normal') return (effectiveFrames.normal || '').trim();
    return '';
  })();

  const cleanCover = (coverArt || '').trim();

  useEffect(() => {
    setImgError(false);
  }, [cleanCover]);

  useEffect(() => {
    setFrameImgError(false);
  }, [activeFrameUrl]);

  useEffect(() => {
    setElementImgError(false);
  }, [resolvedElement?.imageUrl]);

  // Frame color system:
  // - No Misses tag: Red -> Orange -> Yellow gradient frame
  // - Easy: Green frame
  // - Normal: Blue frame
  // - Hard: Red frame
  const frameBgClass = hasNoMissesTag
    ? 'bg-gradient-to-br from-red-500 via-orange-500 to-yellow-400 shadow-xs sm:shadow-[0_0_12px_rgba(249,115,22,0.45)]'
    : normalizedDiff === 'easy' && easyAvailable
    ? 'bg-emerald-500 shadow-xs sm:shadow-[0_2px_10px_rgba(34,197,94,0.3)]'
    : normalizedDiff === 'hard' && hardAvailable
    ? 'bg-red-500 shadow-xs sm:shadow-[0_2px_10px_rgba(239,68,68,0.35)]'
    : 'bg-blue-500 shadow-xs sm:shadow-[0_2px_10px_rgba(59,130,246,0.32)]';

  // Top-right circular difficulty badge colors matching Easy (green), Normal (blue), Hard (red)
  const diffCircleStyle =
    normalizedDiff === 'easy' && easyAvailable
      ? 'bg-emerald-500 text-white border-emerald-200'
      : normalizedDiff === 'hard' && hardAvailable
      ? 'bg-red-500 text-white border-red-200'
      : 'bg-blue-500 text-white border-blue-200';

  const sizeConfig = {
    xs: {
      diff: 'w-5 h-5 text-[9px] -top-1.5 -right-1.5 border',
      element: 'w-4 h-4 -bottom-1 -right-1',
      framePad: 'p-[2.5px]',
    },
    sm: {
      diff: 'w-6 h-6 text-[10px] -top-1.5 -right-1.5 border',
      element: 'w-5 h-5 -bottom-1 -right-1',
      framePad: 'p-[3px]',
    },
    md: {
      diff: 'w-7 h-7 text-[11px] -top-2 -right-2 border-[1.5px]',
      element: 'w-7 h-7 -bottom-1.5 -right-1.5',
      framePad: 'p-[3.5px]',
    },
    compact: {
      diff: 'w-5 h-5 lg:w-6 lg:h-6 text-[9px] lg:text-[10px] -top-1.5 -right-1.5 border',
      element: 'w-4 h-4 lg:w-5 lg:h-5 -bottom-1 -right-1',
      framePad: 'p-[2.5px] lg:p-[3px]',
    },
    fluid: {
      diff: 'w-[28%] h-[28%] min-w-[20px] min-h-[20px] max-w-[30px] max-h-[30px] text-[clamp(9px,0.72vw,12px)] -top-[8%] -right-[8%] border-[1.5px]',
      element: 'w-[26%] h-[26%] min-w-[18px] min-h-[18px] max-w-[28px] max-h-[28px] -bottom-[6%] -right-[6%]',
      framePad: 'p-[4.2%]',
    },
    lg: {
      diff: 'w-9 h-9 text-xs sm:text-sm -top-2.5 -right-2.5 border-2',
      element: 'w-8 h-8 sm:w-9 sm:h-9 -bottom-2 -right-2',
      framePad: 'p-[4px]',
    },
  }[badgeSize];

  const elementBadgeClass =
    elementSize === 'lg'
      ? badgeSize === 'fluid'
        ? 'w-[42%] h-[42%] min-w-[28px] min-h-[28px] max-w-[46px] max-h-[46px] -bottom-[10%] -right-[10%]'
        : badgeSize === 'md'
        ? 'w-10 h-10 -bottom-2 -right-2'
        : 'w-9 h-9 -bottom-2 -right-2'
      : sizeConfig.element;

  // Strip square-forcing classes from passed className so rounded cover art always shines cleanly
  const sanitizedOuterClass = className
    .replace(/\boverflow-hidden\b/g, '')
    .replace(/\bborder(?:-[^\s]+)?\b/g, '')
    .replace(/\bbg-[^\s]+\b/g, '')
    .trim();

  return (
    <div
      onClick={onClick}
      className={`relative isolate aspect-square select-none overflow-visible ${sanitizedOuterClass} ${
        onClick ? 'cursor-pointer' : ''
      }`}
    >
      {/* Rounded Outer Color/Gradient Frame */}
      <div
        className={`relative w-full h-full cover-art-frame ${sizeConfig.framePad} ${frameBgClass}`}
      >
        {/* Inner Rounded Cover Art Surface */}
        <div className="relative w-full h-full cover-art-inner overflow-hidden bg-slate-100 dark:bg-slate-900 flex items-center justify-center">
          {/* 1. Base Song Cover Art */}
          {cleanCover && !imgError ? (
            <img
              src={cleanCover}
              alt={alt}
              referrerPolicy="no-referrer"
              decoding="async"
              className={`${imageClassName} sm:transition-transform sm:duration-200`}
              onError={() => setImgError(true)}
              loading="lazy"
            />
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center text-slate-400 dark:text-slate-500 bg-slate-100 dark:bg-slate-900 p-1 text-center">
              <Music style={{ width: fallbackIconSize, height: fallbackIconSize }} className="opacity-60" />
              <span className="text-[9px] font-mono mt-0.5">No Art</span>
            </div>
          )}

          {/* 2. Easy / Hard (and optional Normal) Frame Image Overlay inside the difficulty-colored outer stroke */}
          {activeFrameUrl && !frameImgError && (
            <img
              src={activeFrameUrl}
              alt={`${normalizedDiff} difficulty frame`}
              referrerPolicy="no-referrer"
              decoding="async"
              loading="lazy"
              className="absolute inset-0 w-full h-full object-fill pointer-events-none select-none z-10"
              onError={() => setFrameImgError(true)}
            />
          )}

          {/* 3. Custom inner overlays (e.g. rank icon, no misses tag) */}
          {children}
        </div>
      </div>

      {/* 3. Top-Right Circular Difficulty Number Badge (applied across ALL categories) */}
      {shouldShowTopRightDiff && (
        <span
          className={`absolute ${sizeConfig.diff} z-30 cover-art-circle flex items-center justify-center font-black font-mono-numbers leading-none shadow-sm pointer-events-none ${diffCircleStyle}`}
        >
          {topRightDiffText}
        </span>
      )}

      {/* 4. Bottom-Right Element Icon Badge */}
      {resolvedElement && (
        <div
          className={`absolute ${elementBadgeClass} z-30 flex items-center justify-center pointer-events-none`}
        >
          {resolvedElement.imageUrl && !elementImgError ? (
            <img
              src={resolvedElement.imageUrl}
              alt={resolvedElement.name}
              referrerPolicy="no-referrer"
              decoding="async"
              loading="lazy"
              className="w-full h-full object-contain sm:drop-shadow-[0_2px_4px_rgba(15,23,42,0.55)]"
              onError={() => setElementImgError(true)}
            />
          ) : (
            <div
              className={`w-full h-full cover-art-circle flex items-center justify-center border border-slate-200 dark:border-slate-700 shadow-xs ${
                resolvedElement.bg || 'bg-white dark:bg-slate-800'
              }`}
            >
              <Disc className={`w-3/5 h-3/5 ${resolvedElement.text || 'text-blue-600'}`} />
            </div>
          )}
        </div>
      )}
    </div>
  );
});

FramedSongCover.displayName = 'FramedSongCover';
