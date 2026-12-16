import React, { useState, useEffect } from 'react';
import { Timer, Clock } from 'lucide-react';

export interface RoBeatsCountdowns {
  daily: {
    hours: number;
    minutes: number;
    seconds: number;
    formatted: string;
  };
  weekly: {
    days: number;
    hours: number;
    minutes: number;
    seconds: number;
    formatted: string;
  };
  timeGmt8: string;
}

const pad = (n: number) => String(n).padStart(2, '0');

export function calculateCountdowns(): RoBeatsCountdowns {
  // GMT-8 fixed time offset: UTC - 8 hours
  const nowMs = Date.now();
  const gmt8Ms = nowMs - 8 * 3600 * 1000;
  const gmt8Date = new Date(gmt8Ms);

  const hoursPassed = gmt8Date.getUTCHours();
  const minutesPassed = gmt8Date.getUTCMinutes();
  const secondsPassed = gmt8Date.getUTCSeconds();

  // Current RoBeats! Time (GMT-8) clock string
  const clockString = `${pad(hoursPassed)}:${pad(minutesPassed)}:${pad(secondsPassed)}`;

  // 1. Daily countdown: remaining time until tomorrow 00:00:00 GMT-8
  const secondsPassedToday = hoursPassed * 3600 + minutesPassed * 60 + secondsPassed;
  let dailySecondsRemaining = 86400 - secondsPassedToday;
  if (dailySecondsRemaining <= 0) dailySecondsRemaining = 86400;

  const dailyH = Math.floor(dailySecondsRemaining / 3600);
  const dailyM = Math.floor((dailySecondsRemaining % 3600) / 60);
  const dailyS = dailySecondsRemaining % 60;
  const dailyFormatted = `${pad(dailyH)}:${pad(dailyM)}:${pad(dailyS)}`;

  // 2. Weekly countdown: remaining time until next Monday 00:00:00 GMT-8
  const dayOfWeek = gmt8Date.getUTCDay(); // 0 is Sunday, 1 is Monday...
  let daysUntilMonday = (8 - dayOfWeek) % 7;
  if (daysUntilMonday === 0) daysUntilMonday = 7;

  const totalWeeklySeconds = (daysUntilMonday - 1) * 86400 + dailySecondsRemaining;
  const weeklyDays = Math.floor(totalWeeklySeconds / 86400);
  const weeklyHours = Math.floor((totalWeeklySeconds % 86400) / 3600);
  const weeklyMinutes = Math.floor((totalWeeklySeconds % 3600) / 60);
  const weeklySeconds = totalWeeklySeconds % 60;
  const weeklyFormatted = `${weeklyDays}d ${pad(weeklyHours)}h ${pad(weeklyMinutes)}m ${pad(weeklySeconds)}s`;

  return {
    daily: {
      hours: dailyH,
      minutes: dailyM,
      seconds: dailyS,
      formatted: dailyFormatted,
    },
    weekly: {
      days: weeklyDays,
      hours: weeklyHours,
      minutes: weeklyMinutes,
      seconds: weeklySeconds,
      formatted: weeklyFormatted,
    },
    timeGmt8: clockString,
  };
}

let sharedCountdowns: RoBeatsCountdowns = calculateCountdowns();
const countdownSubscribers = new Set<() => void>();
let sharedIntervalId: ReturnType<typeof setInterval> | null = null;
let visibilityListenerAttached = false;

function notifyCountdownSubscribers() {
  sharedCountdowns = calculateCountdowns();
  countdownSubscribers.forEach((cb) => cb());
}

function handleVisibilityChange() {
  if (typeof document !== 'undefined' && !document.hidden && countdownSubscribers.size > 0) {
    notifyCountdownSubscribers();
  }
}

function subscribeToCountdowns(callback: () => void): () => void {
  countdownSubscribers.add(callback);

  if (sharedIntervalId === null) {
    sharedCountdowns = calculateCountdowns();
    sharedIntervalId = setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      notifyCountdownSubscribers();
    }, 1000);
  }

  if (!visibilityListenerAttached && typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', handleVisibilityChange);
    visibilityListenerAttached = true;
  }

  return () => {
    countdownSubscribers.delete(callback);
    if (countdownSubscribers.size === 0 && sharedIntervalId !== null) {
      clearInterval(sharedIntervalId);
      sharedIntervalId = null;
      if (visibilityListenerAttached && typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', handleVisibilityChange);
        visibilityListenerAttached = false;
      }
    }
  };
}

export function useRoBeatsCountdowns(): RoBeatsCountdowns {
  const [countdowns, setCountdowns] = useState<RoBeatsCountdowns>(() => sharedCountdowns);

  useEffect(() => {
    setCountdowns(calculateCountdowns());
    return subscribeToCountdowns(() => {
      setCountdowns(sharedCountdowns);
    });
  }, []);

  return countdowns;
}

export const LiveCountdownValue: React.FC<{
  type: 'daily' | 'weekly';
  className?: string;
}> = React.memo(({ type, className = '' }) => {
  const countdowns = useRoBeatsCountdowns();
  return (
    <span className={className}>
      {type === 'daily' ? countdowns.daily.formatted : countdowns.weekly.formatted}
    </span>
  );
});

LiveCountdownValue.displayName = 'LiveCountdownValue';

interface CountdownBadgeProps {
  type: 'daily' | 'weekly' | 'leaderboard';
  compact?: boolean;
  className?: string;
}

export const CountdownBadge: React.FC<CountdownBadgeProps> = React.memo(({
  type,
  compact = false,
  className = '',
}) => {
  const countdowns = useRoBeatsCountdowns();

  if (type === 'daily') {
    return (
      <div
        className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/70 border border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200 text-[11px] font-mono-numbers ${className}`}
      >
        <Timer className="w-3 h-3 text-emerald-700 dark:text-emerald-400 shrink-0" />
        <span className="font-bold tracking-tight">{countdowns.daily.formatted}</span>
        {!compact && (
          <span className="text-[10px] text-emerald-700 dark:text-emerald-400 font-sans font-medium uppercase tracking-wider">
            left
          </span>
        )}
      </div>
    );
  }

  if (type === 'weekly') {
    return (
      <div
        className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-50 dark:bg-amber-950/70 border border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200 text-[11px] font-mono-numbers ${className}`}
      >
        <Timer className="w-3 h-3 text-amber-700 dark:text-amber-400 shrink-0" />
        <span className="font-bold tracking-tight">{countdowns.weekly.formatted}</span>
        {!compact && (
          <span className="text-[10px] text-amber-700 dark:text-amber-400 font-sans font-medium uppercase tracking-wider">
            left
          </span>
        )}
      </div>
    );
  }

  return (
    <div
      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-cyan-50 dark:bg-cyan-950/70 border border-cyan-200 dark:border-cyan-800 text-cyan-900 dark:text-cyan-200 text-[11px] font-mono-numbers ${className}`}
    >
      <Timer className="w-3 h-3 text-cyan-700 dark:text-cyan-400 shrink-0" />
      <span className="font-bold tracking-tight">{countdowns.weekly.formatted}</span>
      {!compact && (
        <span className="text-[10px] text-cyan-700 dark:text-cyan-400 font-sans font-medium uppercase tracking-wider">
          left
        </span>
      )}
    </div>
  );
});

CountdownBadge.displayName = 'CountdownBadge';
