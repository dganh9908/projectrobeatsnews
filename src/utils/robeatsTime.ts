const ROBEATS_OFFSET_MS = 8 * 3600 * 1000;
const SHORT_MONTHS = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

function toRoBeatsGmt8Date(input: number | string | Date = Date.now()): Date | null {
  const ms = typeof input === 'number' ? input : new Date(input).getTime();
  if (isNaN(ms)) return null;
  // RoBeats! Time is fixed GMT-8 (UTC - 8 hours)
  return new Date(ms - ROBEATS_OFFSET_MS);
}

/**
 * Returns YYYY-MM-DD in RoBeats! Time (GMT-8).
 * Daily reset occurs at 00:00:00 GMT-8.
 */
export function getRoBeatsDayKey(input: number | string | Date = Date.now()): string {
  const gmt8 = toRoBeatsGmt8Date(input);
  if (!gmt8) return '';
  const y = gmt8.getUTCFullYear();
  const m = String(gmt8.getUTCMonth() + 1).padStart(2, '0');
  const d = String(gmt8.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Returns the Monday YYYY-MM-DD key for the RoBeats! Time (GMT-8) week.
 * Weekly reset occurs every Monday at 00:00:00 GMT-8 (matching CountdownTimer).
 */
export function getRoBeatsWeekKey(input: number | string | Date = Date.now()): string {
  const gmt8 = toRoBeatsGmt8Date(input);
  if (!gmt8) return '';
  const dayOfWeek = gmt8.getUTCDay(); // 0 = Sun, 1 = Mon, ..., 6 = Sat
  const daysSinceMonday = (dayOfWeek + 6) % 7;
  const monday = new Date(
    Date.UTC(gmt8.getUTCFullYear(), gmt8.getUTCMonth(), gmt8.getUTCDate() - daysSinceMonday)
  );
  const y = monday.getUTCFullYear();
  const m = String(monday.getUTCMonth() + 1).padStart(2, '0');
  const d = String(monday.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Formats a date in RoBeats! Time (GMT-8), e.g. "Dec 16, 2026".
 */
export function formatRoBeatsDate(input: number | string | Date = Date.now()): string {
  const gmt8 = toRoBeatsGmt8Date(input);
  if (!gmt8) return '';
  const month = SHORT_MONTHS[gmt8.getUTCMonth()];
  const day = gmt8.getUTCDate();
  const year = gmt8.getUTCFullYear();
  return `${month} ${day}, ${year}`;
}

export function isAutoTitledMissionCategory(category: string): boolean {
  return (
    category === 'Daily mission' ||
    category === 'Weekly mission' ||
    category === 'Weekly Leaderboard'
  );
}

export function requiresWeekNumberCategory(category: string): boolean {
  return category === 'Weekly mission' || category === 'Weekly Leaderboard';
}

/**
 * Builds the standardized main title for Daily Mission, Weekly Mission, and Weekly Leaderboard posts.
 * Examples (for Dec 15, 2026):
 * - Daily mission:      "Daily Mission - Dec 15, 2026"
 * - Weekly mission:     "[#12] Weekly Mission - Dec 15, 2026"
 * - Weekly Leaderboard: "[#12] Weekly Leaderboard Songs - Dec 15, 2026"
 */
export function buildAutoPostTitle(
  category: string,
  publishedAt: number | string | Date = Date.now(),
  weekNumber?: string
): string {
  const dateLabel = formatRoBeatsDate(publishedAt) || formatRoBeatsDate(Date.now());
  const rawWeek = String(weekNumber || '').trim();
  const normalizedWeek = rawWeek.replace(/^\[?#?\s*/, '').replace(/\s*\]$/, '').trim();

  if (category === 'Daily mission') {
    return `Daily Mission - ${dateLabel}`;
  }
  if (category === 'Weekly mission') {
    return normalizedWeek
      ? `[#${normalizedWeek}] Weekly Mission - ${dateLabel}`
      : `Weekly Mission - ${dateLabel}`;
  }
  if (category === 'Weekly Leaderboard') {
    return normalizedWeek
      ? `[#${normalizedWeek}] Weekly Leaderboard Songs - ${dateLabel}`
      : `Weekly Leaderboard Songs - ${dateLabel}`;
  }
  return '';
}

/**
 * Extracts an existing week number from a Weekly Mission or Weekly Leaderboard title
 * when editing a previously published post. Supports "[#12] ...", "[12] ...", or "12 ...".
 */
export function extractWeekNumberFromTitle(category: string, title?: string): string {
  const raw = String(title || '').trim();
  if (!raw) return '';

  const stripBrackets = (val: string) =>
    val.trim().replace(/^\[?#?\s*/, '').replace(/\s*\]$/, '').trim();

  if (category === 'Weekly mission') {
    const match = raw.match(/^(.*?)\s+Weekly Mission\s*-\s*.+$/i);
    return match ? stripBrackets(match[1]) : '';
  }
  if (category === 'Weekly Leaderboard') {
    const match = raw.match(/^(.*?)\s+Week(?:ly)? Leaderboar?d Songs\s*-\s*.+$/i);
    return match ? stripBrackets(match[1]) : '';
  }
  return '';
}
