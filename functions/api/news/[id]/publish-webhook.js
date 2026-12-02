import {
  CORS_HEADERS,
  jsonResponse,
  sanitizeId,
  resolveFirestoreAuth,
  getFirestoreDocument,
} from '../../../../cloudflare/firestoreRest.js';

const BOOTSTRAP_ADMIN_EMAILS = ['chautuan9461@gmail.com', 'anh6052018@gmail.com'];

const DISCORD_ELEMENT_EMOJIS = {
  'Beat': '<:Beat:1176283551113687051>',
  'Beat/Chill': '<:Beat_Chill:1177564235090370561>',
  'Beat/Flow': '<:Beat_Flow:1177564238588428330>',
  'Beat/Rush': '<:Beat_Rush:1177564241767702589>',
  'Beat/Vibe': '<:Beat_Vibe:1177564233651720253>',
  'Rush': '<:Rush:1176283545673666620>',
  'Rush/Chill': '<:Rush_Chill:1177564262898614403>',
  'Rush/Flow': '<:Rush_Flow:1177564264697974815>',
  'Rush/Beat': '<:Rush_Beat:1177564253633380392>',
  'Rush/Vibe': '<:Rush_Vibe:1177564267663343636>',
  'Vibe': '<:Vibe:1176283542343397407>',
  'Vibe/Beat': '<:Vibe_Beat:1177564291025616916>',
  'Vibe/Chill': '<:Vibe_Chill:1177564285308764242>',
  'Vibe/Rush': '<:Vibe_Rush:1177564287233957958>',
  'Vibe/Flow': '<:Vibe_Flow:1177564282188206140>',
  'Chill': '<:Chill:1176283540476924004>',
  'Chill/Flow': '<:Chill_Flow:1177564272990109696>',
  'Chill/Beat': '<:Chill_Beat:1177564280204312627>',
  'Chill/Rush': '<:Chill_Rush:1177564271064911882>',
  'Chill/Vibe': '<:Chill_Vibe:1177564276748197989>',
  'Flow': '<:Flow:1176283549331116133>',
  'Flow/Beat': '<:Flow_Beat:1177564246658265158>',
  'Flow/Chill': '<:Flow_Chill:1177564248239509585>',
  'Flow/Rush': '<:Flow_Rush:1177564243487367199>',
  'Flow/Vibe': '<:Flow_Vibe:1177564251402031115>',
};

const PRIMARY_ELEMENT_TOKENS = ['Rush', 'Flow', 'Beat', 'Vibe', 'Chill'];

function getDiscordElementEmoji(elementName) {
  if (!elementName) return '';
  const trimmed = String(elementName).trim();
  const lower = trimmed.toLowerCase();
  if (!trimmed || lower === 'standard' || lower === 'none' || lower === 'null' || lower === 'undefined' || lower === '-') {
    return '';
  }
  if (/^<a?:[a-zA-Z0-9_]+:\d+>$/.test(trimmed)) {
    return trimmed;
  }

  const normalizeToken = (t) => {
    const c = t.trim();
    const matched = PRIMARY_ELEMENT_TOKENS.find((p) => p.toLowerCase() === c.toLowerCase());
    return matched || c;
  };

  let normalized = '';
  if (/[\/_\-\s]/.test(trimmed)) {
    normalized = trimmed
      .split(/[\/_\-\s]+/)
      .map(normalizeToken)
      .filter(Boolean)
      .join('/');
  } else {
    for (const p1 of PRIMARY_ELEMENT_TOKENS) {
      for (const p2 of PRIMARY_ELEMENT_TOKENS) {
        if (p1 !== p2 && lower === `${p1}${p2}`.toLowerCase()) {
          normalized = `${p1}/${p2}`;
          break;
        }
      }
      if (normalized) break;
    }
    if (!normalized) {
      normalized = normalizeToken(trimmed);
    }
  }

  return DISCORD_ELEMENT_EMOJIS[normalized] || normalized;
}

function isValidDiscordWebhookUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
    const host = parsed.hostname.toLowerCase();
    const allowedHosts = new Set([
      'discord.com',
      'www.discord.com',
      'discordapp.com',
      'www.discordapp.com',
      'ptb.discord.com',
      'canary.discord.com',
    ]);
    return allowedHosts.has(host) && parsed.pathname.startsWith('/api/webhooks/');
  } catch {
    return false;
  }
}

function splitTextIntoDiscordChunks(text, maxChunkLength = 3900) {
  const safeText = String(text || '');
  if (safeText.length <= maxChunkLength) return [safeText];

  const lines = safeText.split('\n');
  const chunks = [];
  let current = '';

  for (const line of lines) {
    if (line.length > maxChunkLength) {
      if (current) {
        chunks.push(current);
        current = '';
      }
      for (let i = 0; i < line.length; i += maxChunkLength) {
        chunks.push(line.slice(i, i + maxChunkLength));
      }
      continue;
    }

    const candidate = current ? `${current}\n${line}` : line;
    if (candidate.length > maxChunkLength) {
      if (current) chunks.push(current);
      current = line;
    } else {
      current = candidate;
    }
  }

  if (current) chunks.push(current);
  return chunks.length > 0 ? chunks : [''];
}

export async function onRequestOptions() {
  return new Response(null, { status: 204, headers: CORS_HEADERS });
}

function buildDailyMissionEmbedData(post) {
  const buckets = {
    Star: [],
    Pro: [],
    Amateur: [],
    Novice: [],
    Beginner: [],
  };
  const noMissBuckets = {
    Star: [],
    Pro: [],
    Amateur: [],
    Novice: [],
    Beginner: [],
  };
  const allNoMissItems = [];

  for (const song of post.songs || []) {
    const rawChosen = String(song.chosenDifficulty || 'N').toUpperCase();
    const diffLetter = rawChosen.startsWith('E') ? 'E' : rawChosen.startsWith('H') ? 'H' : 'N';
    const diffVal =
      diffLetter === 'E'
        ? song.difficulty?.easy || '-'
        : diffLetter === 'H'
        ? song.difficulty?.hard || '-'
        : song.difficulty?.normal || '-';
    const difficultyText = diffLetter === 'E' ? 'Easy' : diffLetter === 'H' ? 'Hard' : 'Normal';
    const isNoMisses = Boolean(song.noMisses || song.isNoMisses);

    let rank = song.missionRank;
    if (!rank) {
      const numLevel = parseInt(diffVal, 10);
      if (!isNaN(numLevel) && numLevel > 0) {
        if (numLevel >= 25) rank = 'Star';
        else if (numLevel >= 20) rank = 'Pro';
        else if (numLevel >= 15) rank = 'Amateur';
        else if (numLevel >= 8) rank = 'Novice';
        else rank = 'Beginner';
      } else {
        rank = post.missionRank || 'Beginner';
      }
    }

    const rawEl = String(song.element || '').trim();
    const cleanEl = rawEl.toLowerCase() === 'standard' ? '' : rawEl;
    const resolvedRank = rank && buckets[rank] ? rank : 'Beginner';
    const item = {
      level: diffVal !== '-' ? diffVal : '1',
      title: song.title || 'Unknown Song',
      artist: song.artist || 'Unknown Artist',
      element: cleanEl,
      isNoMisses,
      difficultyText,
    };

    if (isNoMisses) {
      allNoMissItems.push(item);
      noMissBuckets[resolvedRank].push(item);
    } else {
      buckets[resolvedRank].push(item);
    }
  }

  const formatRegularLines = (items) =>
    items
      .map((s) => {
        const elementEmoji = getDiscordElementEmoji(s.element);
        const elementPrefix = elementEmoji ? `${elementEmoji} ` : '';
        return `- \`${s.level}\` ${elementPrefix}${s.title} (${s.difficultyText})`;
      })
      .join('\n');

  const formatNoMissLines = (items) =>
    items
      .map((s) => {
        const elementEmoji = getDiscordElementEmoji(s.element);
        const elementPrefix = elementEmoji ? `${elementEmoji} ` : '';
        return `- \`${s.level}\` ${elementPrefix}${s.title} (${s.difficultyText}) <:star:1310519474058956861>`;
      })
      .join('\n');

  const formatSection = (rank) => {
    const parts = [
      formatRegularLines(buckets[rank]),
      formatNoMissLines(noMissBuckets[rank]),
    ].filter(Boolean);
    return parts.length > 0 ? parts.join('\n') : '- "No missions" - None';
  };

  const starSongsRaw = formatRegularLines(buckets.Star);
  const proSongsRaw = formatRegularLines(buckets.Pro);
  const amateurSongsRaw = formatRegularLines(buckets.Amateur);
  const noviceSongsRaw = formatRegularLines(buckets.Novice);
  const beginnerSongsRaw = formatRegularLines(buckets.Beginner);

  const starSongs = starSongsRaw || '- "No missions" - None';
  const proSongs = proSongsRaw || '- "No missions" - None';
  const amateurSongs = amateurSongsRaw || '- "No missions" - None';
  const noviceSongs = noviceSongsRaw || '- "No missions" - None';
  const beginnerSongs = beginnerSongsRaw || '- "No missions" - None';

  const nomissStar = formatNoMissLines(noMissBuckets.Star);
  const nomissPro = formatNoMissLines(noMissBuckets.Pro);
  const nomissAmateur = formatNoMissLines(noMissBuckets.Amateur);
  const nomissSongs = formatNoMissLines(allNoMissItems) || '- "No missions" - None';

  const sections = [
    `## <:star:1295611495383695451> - Star missions`,
    formatSection('Star'),
    ``,
    `## <:pro:1295611421866070016> - Pro missions`,
    formatSection('Pro'),
    ``,
    `## <:amateur:1295611203325792287> - Amateur missions`,
    formatSection('Amateur'),
    ``,
    `## <:novice:1284381928044367944> - Novice missions`,
    formatSection('Novice'),
    ``,
    `## <:beginner:1284381903578861578> \n - Beginner missions`,
    formatSection('Beginner'),
  ];

  return {
    starSongs,
    proSongs,
    amateurSongs,
    noviceSongs,
    beginnerSongs,
    starSongsRaw,
    proSongsRaw,
    amateurSongsRaw,
    nomissStar,
    nomissPro,
    nomissAmateur,
    nomissSongs,
    hasNoMissSongs: allNoMissItems.length > 0,
    description: sections.join('\n'),
  };
}

function interpolateDailyMissionBodyTemplate(bodyTemplate, dailyData) {
  const hasStarNoMissVar = bodyTemplate.includes('{nomiss_star}');
  const hasProNoMissVar = bodyTemplate.includes('{nomiss_pro}');
  const hasAmateurNoMissVar = bodyTemplate.includes('{nomiss_amateur}');

  const starValue = dailyData
    ? (hasStarNoMissVar && !dailyData.starSongsRaw && dailyData.nomissStar ? '' : dailyData.starSongs)
    : '';
  const proValue = dailyData
    ? (hasProNoMissVar && !dailyData.proSongsRaw && dailyData.nomissPro ? '' : dailyData.proSongs)
    : '';
  const amateurValue = dailyData
    ? (hasAmateurNoMissVar && !dailyData.amateurSongsRaw && dailyData.nomissAmateur ? '' : dailyData.amateurSongs)
    : '';

  const tokenValues = {
    '{star_songs}': starValue,
    '{pro_songs}': proValue,
    '{amateur_songs}': amateurValue,
    '{novice_songs}': dailyData?.noviceSongs || '',
    '{beginner_songs}': dailyData?.beginnerSongs || '',
    '{nomiss_star}': dailyData?.nomissStar || '',
    '{nomiss_pro}': dailyData?.nomissPro || '',
    '{nomiss_amateur}': dailyData?.nomissAmateur || '',
    '{nomiss_song}': dailyData?.nomissSongs || '- "No missions" - None',
  };

  return bodyTemplate
    .split('\n')
    .reduce((acc, line) => {
      const trimmed = line.trim();
      if (Object.prototype.hasOwnProperty.call(tokenValues, trimmed)) {
        const val = tokenValues[trimmed];
        if (val) acc.push(val);
        return acc;
      }
      let next = line;
      for (const [token, val] of Object.entries(tokenValues)) {
        if (next.includes(token)) {
          next = next.split(token).join(val);
        }
      }
      acc.push(next);
      return acc;
    }, [])
    .join('\n');
}

export async function onRequestPost(context) {
  try {
    const { params, request, env } = context;
    const postId = sanitizeId(params.id);
    const authCtx = await resolveFirestoreAuth(request, env);

    if (!authCtx.bearerToken || !authCtx.uid) {
      return jsonResponse(
        { success: false, error: 'Google sign-in required to broadcast to Discord webhook.' },
        401
      );
    }

    // Verify staff or admin privileges
    let isAuthorized =
      authCtx.emailVerified &&
      authCtx.email &&
      BOOTSTRAP_ADMIN_EMAILS.includes(authCtx.email.toLowerCase());

    if (!isAuthorized) {
      const adminDoc = await getFirestoreDocument(
        env,
        `admins/${sanitizeId(authCtx.uid)}`,
        authCtx.bearerToken
      ).catch(() => null);
      if (adminDoc && (adminDoc.role === 'admin' || adminDoc.role === 'staff')) {
        isAuthorized = true;
      }
    }

    if (!isAuthorized) {
      return jsonResponse({ success: false, error: 'Staff or Admin role required.' }, 403);
    }

    let body = {};
    try {
      body = await request.json();
    } catch {
      body = {};
    }

    const storedPost = await getFirestoreDocument(env, `posts/${postId}`, authCtx.bearerToken).catch(() => null);
    const post = {
      ...(storedPost || {}),
      ...body,
      id: postId,
    };

    if (!post.category) {
      return jsonResponse({ success: false, error: 'Post not found or missing category.' }, 404);
    }

    let webhookUrl = typeof body.webhookUrl === 'string' ? body.webhookUrl.trim() : '';
    let customTemplate = body.webhookTemplate && typeof body.webhookTemplate === 'object' ? body.webhookTemplate : null;
    if (!webhookUrl || !customTemplate) {
      const hooksDoc = await getFirestoreDocument(env, 'webhooks/discord', authCtx.bearerToken).catch(() => null);
      if (hooksDoc) {
        if (!webhookUrl) {
          const map = {
            'Daily mission': hooksDoc.dailyMission,
            'Weekly mission': hooksDoc.weeklyMission,
            'New song': hooksDoc.newSong,
            'Updates': hooksDoc.updates,
          };
          webhookUrl = String(map[post.category] || '').trim();
        }
        if (!customTemplate && hooksDoc.templates && typeof hooksDoc.templates === 'object') {
          const tpl = hooksDoc.templates[post.category];
          if (tpl && typeof tpl === 'object') {
            customTemplate = tpl;
          }
        }
      }
    }

    if (!webhookUrl || !webhookUrl.startsWith('http')) {
      return jsonResponse(
        {
          success: false,
          error: `No Discord Webhook URL configured for "${post.category}". Please configure it in Admin Panel first.`,
        },
        400
      );
    }

    if (!isValidDiscordWebhookUrl(webhookUrl)) {
      return jsonResponse(
        {
          success: false,
          error: 'Invalid Discord Webhook URL. Please configure a valid https://discord.com/api/webhooks/... URL.',
        },
        400
      );
    }

    let color = 0x06b6d4;
    if (post.category === 'Weekly mission') color = 0xf97316;
    else if (post.category === 'Weekly Leaderboard') color = 0xf59e0b;
    else if (post.category === 'New song') color = 0x2563eb;
    else if (post.category === 'Updates') color = 0x71717a;

    const authorName = post.author?.name || authCtx.email?.split('@')[0] || 'Staff';
    const authorRole = post.author?.role || 'Staff';
    const postDateFormatted = post.publishedAt
      ? new Date(post.publishedAt).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })
      : new Date().toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });

    const isDailyMission = post.category === 'Daily mission';
    const dailyData = isDailyMission ? buildDailyMissionEmbedData(post) : null;
    const baseDescription = post.content || post.subtitle || `New ${post.category} update on RoBeats News!`;

    const fields = [
      { name: '📂 Category', value: post.category, inline: true },
      { name: '👤 Author', value: `${authorName} (${authorRole})`, inline: true },
    ];

    let formattedSongsBlock = '';
    if (!isDailyMission && Array.isArray(post.songs) && post.songs.length > 0) {
      const songLines = post.songs
        .map((s, idx) => {
          const rawChosen = String(s.chosenDifficulty || 'N').toUpperCase();
          const diffLetter = rawChosen.startsWith('E') ? 'E' : rawChosen.startsWith('H') ? 'H' : 'N';
          const diffNum =
            diffLetter === 'E'
              ? s.difficulty?.easy || '-'
              : diffLetter === 'H'
              ? s.difficulty?.hard || '-'
              : s.difficulty?.normal || '-';
          const scoreText = s.requiredScore ? ` (Score: ${s.requiredScore})` : '';
          const elEmoji = getDiscordElementEmoji(s.element);
          const elPrefix = elEmoji ? `${elEmoji} ` : '';
          return `**${idx + 1}.** ${elPrefix}**${s.title}** by ${s.artist} [**${diffLetter} ${diffNum}**]${scoreText}`;
        })
        .join('\n');
      formattedSongsBlock = songLines;
      fields.push({
        name: `🎵 Featured Songs (${post.songs.length})`,
        value: songLines.slice(0, 1024),
        inline: false,
      });
    }

    let embedTitle = isDailyMission ? `Header: " ${post.title || 'Today daily missions'}"` : `🎶 ${post.title || 'RoBeats News'}`;
    let embedDescription = isDailyMission && dailyData ? dailyData.description : baseDescription;
    let embedFooterText = isDailyMission
      ? `Poster: "${authorName}" | Post date: "${postDateFormatted}"`
      : `RoBeats News Network • Posted by ${authorName}`;
    let usedSongsPlaceholder = false;

    if (customTemplate) {
      if (typeof customTemplate.titleTemplate === 'string' && customTemplate.titleTemplate.trim()) {
        embedTitle = customTemplate.titleTemplate
          .replace(/\{title\}/g, post.title || 'RoBeats News')
          .replace(/\{author\}/g, authorName)
          .replace(/\{poster\}/g, authorName)
          .replace(/\{date\}/g, postDateFormatted)
          .replace(/\{category\}/g, post.category);
      }
      if (typeof customTemplate.bodyTemplate === 'string' && customTemplate.bodyTemplate.trim()) {
        if (customTemplate.bodyTemplate.includes('{songs}')) {
          usedSongsPlaceholder = true;
        }
        embedDescription = interpolateDailyMissionBodyTemplate(customTemplate.bodyTemplate, dailyData)
          .replace(/\{songs\}/g, formattedSongsBlock || 'None')
          .replace(/\{content\}/g, baseDescription)
          .replace(/\{title\}/g, post.title || 'RoBeats News')
          .replace(/\{author\}/g, authorName)
          .replace(/\{poster\}/g, authorName)
          .replace(/\{date\}/g, postDateFormatted)
          .replace(/\{category\}/g, post.category);
      }
      if (typeof customTemplate.footerTemplate === 'string' && customTemplate.footerTemplate.trim()) {
        embedFooterText = customTemplate.footerTemplate
          .replace(/\{author\}/g, authorName)
          .replace(/\{poster\}/g, authorName)
          .replace(/\{date\}/g, postDateFormatted)
          .replace(/\{category\}/g, post.category)
          .replace(/\{title\}/g, post.title || 'RoBeats News');
      }
    }

    const finalFields = usedSongsPlaceholder
      ? fields.filter((f) => !f.name.startsWith('🎵'))
      : fields;

    const chunks = splitTextIntoDiscordChunks(embedDescription, 3900);
    const nowIso = new Date().toISOString();

    for (let i = 0; i < chunks.length; i++) {
      const isFirst = i === 0;
      const isLast = i === chunks.length - 1;
      const embedObj = {
        description: chunks[i],
        color,
      };
      if (isFirst) {
        embedObj.title = embedTitle.slice(0, 256);
        if (!isDailyMission && finalFields.length > 0) {
          embedObj.fields = finalFields;
        }
      }
      if (isLast) {
        embedObj.footer = { text: embedFooterText.slice(0, 2048) };
        embedObj.timestamp = nowIso;
      }

      const discordRes = await fetch(webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: 'RoBeats News',
          embeds: [embedObj],
        }),
      });

      if (!discordRes.ok) {
        const errText = await discordRes.text().catch(() => '');
        return jsonResponse(
          { success: false, error: `Discord webhook rejected request (${discordRes.status}): ${errText.slice(0, 200)}` },
          502
        );
      }
    }

    return jsonResponse(
      {
        success: true,
        message: `Successfully broadcast "${post.title || postId}" to Discord [${post.category}] webhook!`,
      },
      200
    );
  } catch (err) {
    return jsonResponse({ success: false, error: err?.message || 'Failed to publish webhook' }, 500);
  }
}

export async function onRequest(context) {
  if (context.request.method === 'POST') return onRequestPost(context);
  if (context.request.method === 'OPTIONS') return onRequestOptions();
  return jsonResponse({ success: false, error: 'Method Not Allowed' }, 405);
}
