import { ElementConfig } from '../types';

export const ELEMENT_BASE_COLORS: Record<string, { color: string; hex: string; bg: string; border: string; text: string }> = {
  Rush: { color: 'Red', hex: '#EF4444', bg: 'bg-red-500/15', border: 'border-red-500/30', text: 'text-red-400' },
  Flow: { color: 'Purple', hex: '#A855F7', bg: 'bg-purple-500/15', border: 'border-purple-500/30', text: 'text-purple-400' },
  Beat: { color: 'Orange', hex: '#F97316', bg: 'bg-orange-500/15', border: 'border-orange-500/30', text: 'text-orange-400' },
  Vibe: { color: 'Green', hex: '#22C55E', bg: 'bg-emerald-500/15', border: 'border-emerald-500/30', text: 'text-emerald-400' },
  Chill: { color: 'Blue', hex: '#3B82F6', bg: 'bg-blue-500/15', border: 'border-blue-500/30', text: 'text-blue-400' },
};

const PRIMARY_ELEMENTS = ['Rush', 'Flow', 'Beat', 'Vibe', 'Chill'] as const;

export function sanitizeElementImageUrl(url?: string): string {
  if (!url) return '';
  const trimmed = String(url).trim();
  if (!trimmed) return '';
  if (trimmed.toLowerCase().startsWith('data:image/svg+xml')) {
    return '';
  }
  return trimmed;
}

export const ALL_ELEMENT_NAMES: string[] = [
  // Primary (5)
  'Rush',
  'Flow',
  'Beat',
  'Vibe',
  'Chill',
  // Rush combos (4)
  'Rush/Flow',
  'Rush/Vibe',
  'Rush/Chill',
  'Rush/Beat',
  // Flow combos (4)
  'Flow/Rush',
  'Flow/Vibe',
  'Flow/Chill',
  'Flow/Beat',
  // Vibe combos (4)
  'Vibe/Rush',
  'Vibe/Flow',
  'Vibe/Chill',
  'Vibe/Beat',
  // Chill combos (4)
  'Chill/Flow',
  'Chill/Vibe',
  'Chill/Beat',
  'Chill/Rush',
  // Beat combos (4)
  'Beat/Vibe',
  'Beat/Rush',
  'Beat/Chill',
  'Beat/Flow',
];

export function buildDefaultElements(): ElementConfig[] {
  return ALL_ELEMENT_NAMES.map(name => {
    const parts = name.split('/');
    const primary = parts[0];
    const secondary = parts[1];

    const primInfo = ELEMENT_BASE_COLORS[primary] || ELEMENT_BASE_COLORS.Flow;
    const secInfo = secondary ? ELEMENT_BASE_COLORS[secondary] : undefined;

    const colorDesc = secondary 
      ? `${primInfo.color} / ${secInfo?.color || ''}` 
      : primInfo.color;

    return {
      name,
      color: colorDesc,
      hexColor: primInfo.hex,
      secondaryHexColor: secInfo?.hex,
      imageUrl: '',
    };
  });
}

export const DISCORD_ELEMENT_EMOJIS: Record<string, string> = {
  Beat: '<:Beat:1176283551113687051>',
  'Beat/Chill': '<:Beat_Chill:1177564235090370561>',
  'Beat/Flow': '<:Beat_Flow:1177564238588428330>',
  'Beat/Rush': '<:Beat_Rush:1177564241767702589>',
  'Beat/Vibe': '<:Beat_Vibe:1177564233651720253>',
  Rush: '<:Rush:1176283545673666620>',
  'Rush/Chill': '<:Rush_Chill:1177564262898614403>',
  'Rush/Flow': '<:Rush_Flow:1177564264697974815>',
  'Rush/Beat': '<:Rush_Beat:1177564253633380392>',
  'Rush/Vibe': '<:Rush_Vibe:1177564267663343636>',
  Vibe: '<:Vibe:1176283542343397407>',
  'Vibe/Beat': '<:Vibe_Beat:1177564291025616916>',
  'Vibe/Chill': '<:Vibe_Chill:1177564285308764242>',
  'Vibe/Rush': '<:Vibe_Rush:1177564287233957958>',
  'Vibe/Flow': '<:Vibe_Flow:1177564282188206140>',
  Chill: '<:Chill:1176283540476924004>',
  'Chill/Flow': '<:Chill_Flow:1177564272990109696>',
  'Chill/Beat': '<:Chill_Beat:1177564280204312627>',
  'Chill/Rush': '<:Chill_Rush:1177564271064911882>',
  'Chill/Vibe': '<:Chill_Vibe:1177564276748197989>',
  Flow: '<:Flow:1176283549331116133>',
  'Flow/Beat': '<:Flow_Beat:1177564246658265158>',
  'Flow/Chill': '<:Flow_Chill:1177564248239509585>',
  'Flow/Rush': '<:Flow_Rush:1177564243487367199>',
  'Flow/Vibe': '<:Flow_Vibe:1177564251402031115>',
};

function normalizePrimaryToken(token: string): string {
  const clean = token.trim();
  const matched = PRIMARY_ELEMENTS.find(p => p.toLowerCase() === clean.toLowerCase());
  return matched || clean;
}

export function normalizeElementName(elementName?: string): string {
  if (!elementName) return '';
  const trimmed = String(elementName).trim();
  const lower = trimmed.toLowerCase();
  if (!trimmed || lower === 'standard' || lower === 'none' || lower === 'null' || lower === 'undefined' || lower === '-') {
    return '';
  }

  if (/[\/_\-\s]/.test(trimmed)) {
    const parts = trimmed
      .split(/[\/_\-\s]+/)
      .map(normalizePrimaryToken)
      .filter(Boolean);
    if (parts.length === 2 && PRIMARY_ELEMENTS.includes(parts[0] as any) && PRIMARY_ELEMENTS.includes(parts[1] as any)) {
      return `${parts[0]}/${parts[1]}`;
    }
    if (trimmed.includes('/')) {
      return parts.join('/');
    }
  }
  
  // Check if it's two primary element names concatenated without slash, e.g. BeatChill -> Beat/Chill, RushFlow -> Rush/Flow
  for (const p1 of PRIMARY_ELEMENTS) {
    for (const p2 of PRIMARY_ELEMENTS) {
      if (p1 !== p2 && lower === `${p1}${p2}`.toLowerCase()) {
        return `${p1}/${p2}`;
      }
    }
  }
  return normalizePrimaryToken(trimmed);
}

export function getDiscordElementEmoji(elementName?: string): string {
  if (!elementName) return '';
  const trimmed = String(elementName).trim();
  if (!trimmed) return '';
  if (/^<a?:[a-zA-Z0-9_]+:\d+>$/.test(trimmed)) return trimmed;

  const normalized = normalizeElementName(trimmed);
  if (!normalized) return '';
  return DISCORD_ELEMENT_EMOJIS[normalized] || normalized;
}

export function getElementStyles(elementName: string) {
  const normName = normalizeElementName(elementName);
  const parts = (normName || 'Flow').split('/');
  const primary = parts[0].trim();
  const secondary = parts[1]?.trim();

  const primInfo = ELEMENT_BASE_COLORS[primary] || ELEMENT_BASE_COLORS.Flow;
  const secInfo = secondary ? ELEMENT_BASE_COLORS[secondary] : undefined;

  return {
    primary,
    secondary,
    color: primInfo.color,
    hexColor: primInfo.hex,
    secondaryHexColor: secInfo?.hex,
    bg: primInfo.bg,
    border: primInfo.border,
    text: primInfo.text,
  };
}

export function getElementData(elementName: string, customElements?: ElementConfig[]) {
  const cleanName = normalizeElementName(elementName);
  if (!cleanName) return null;

  const custom = customElements?.find(e => 
    e.name.toLowerCase() === cleanName.toLowerCase() ||
    e.name.replace(/[^a-zA-Z]/g, '').toLowerCase() === cleanName.replace(/[^a-zA-Z]/g, '').toLowerCase()
  );
  
  const styles = getElementStyles(cleanName);
  const resolvedImageUrl = sanitizeElementImageUrl(custom?.imageUrl);
  
  return {
    name: cleanName,
    color: custom?.color || (styles.secondary ? `${styles.color} / ${styles.secondary}` : styles.color),
    hexColor: custom?.hexColor || styles.hexColor,
    secondaryHexColor: custom?.secondaryHexColor || styles.secondaryHexColor,
    imageUrl: resolvedImageUrl,
    bg: styles.bg,
    border: styles.border,
    text: styles.text,
  };
}
