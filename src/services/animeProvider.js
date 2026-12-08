import { COMPREHENSIVE_ANIME_CATALOG } from '../data/animeDatabase';
import { getCustomAnimes } from '../lib/firebaseSync';
import { sanitizePosterUrl, sanitizeBannerUrl } from '../lib/api';

/**
 * Unified API Adapter Layer (`services/animeProvider.js`)
 *
 * Standardized Internal Schema:
 * {
 *   id: string,
 *   title: string,
 *   poster: string,
 *   banner?: string,
 *   type: 'movie' | 'series',
 *   network: 'disney-hotstar' | 'crunchyroll' | 'disney-channel' | 'hungama',
 *   language: string,
 *   episodes: [{ number: number, title: string, streamUrl: string, server: string, playbackType?: 'hls' | 'mp4' | 'iframe', language?: string }]
 * }
 */

export const NETWORKS = [
  {
    id: 'disney-hotstar',
    slug: 'disney-hotstar',
    name: 'Disney+ Hotstar',
    shortName: 'Disney+ hotstar',
    tagline: 'Exclusive anime streams, dark thrillers, and blockbuster theatrical films',
    accentColor: '#1f80e0',
    gradientFrom: '#04123b',
    gradientTo: '#09246b',
  },
  {
    id: 'crunchyroll',
    slug: 'crunchyroll',
    name: 'Crunchyroll',
    shortName: 'crunchyroll',
    tagline: 'Simulcasts, shounen hits, seasonal drops, and fan favorites',
    accentColor: '#F47521',
    gradientFrom: '#3d1904',
    gradientTo: '#1c0c04',
  },
  {
    id: 'disney-channel',
    slug: 'disney-channel',
    name: 'Disney Channel',
    shortName: 'Disney CHANNEL',
    tagline: 'Animated classics, family adventures, and Studio Ghibli wonders',
    accentColor: '#00A8E8',
    gradientFrom: '#03324d',
    gradientTo: '#051e30',
  },
  {
    id: 'hungama',
    slug: 'hungama',
    name: 'Hungama',
    shortName: 'hungama',
    tagline: 'Hindi dubbed legends, nostalgic action series, and all-time favorites',
    accentColor: '#FFB800',
    gradientFrom: '#3b2402',
    gradientTo: '#1e1202',
  },
  {
    id: 'netflix',
    slug: 'netflix',
    name: 'Netflix',
    shortName: 'NETFLIX',
    tagline: 'Original anime series, cyberpunk thrillers, and exclusive global premieres',
    accentColor: '#E50914',
    gradientFrom: '#3b0408',
    gradientTo: '#140204',
  },
  {
    id: 'prime-video',
    slug: 'prime-video',
    name: 'Prime Video',
    shortName: 'prime video',
    tagline: 'Acclaimed anime films, action sagas, and cult theatrical gems',
    accentColor: '#00A8E1',
    gradientFrom: '#04273b',
    gradientTo: '#071426',
  },
  {
    id: 'cartoon-network',
    slug: 'cartoon-network',
    name: 'Cartoon Network',
    shortName: 'CN',
    tagline: 'Iconic action cartoons, Dragon Ball battles, and classic TV favorites',
    accentColor: '#ffffff',
    gradientFrom: '#1f1f24',
    gradientTo: '#09090d',
  },
  {
    id: 'sony-yay',
    slug: 'sony-yay',
    name: 'Sony YAY!',
    shortName: 'Sony YAY!',
    tagline: 'Hindi & regional anime hits, Ninja adventures, and weekend marathons',
    accentColor: '#A855F7',
    gradientFrom: '#2d0b4f',
    gradientTo: '#130524',
  },
];

const NETWORK_ALIAS_MAP = {
  'disney-hotstar': 'disney-hotstar',
  'disney+ hotstar': 'disney-hotstar',
  'disney plus hotstar': 'disney-hotstar',
  hotstar: 'disney-hotstar',
  disneyplus: 'disney-hotstar',
  'disney+': 'disney-hotstar',
  crunchyroll: 'crunchyroll',
  cr: 'crunchyroll',
  funimation: 'crunchyroll',
  'disney-channel': 'disney-channel',
  'disney channel': 'disney-channel',
  disneychannel: 'disney-channel',
  'disney xd': 'disney-channel',
  disneyxd: 'disney-channel',
  cartoon: 'cartoon-network',
  cartoons: 'cartoon-network',
  'cartoon-network': 'cartoon-network',
  'cartoon network': 'cartoon-network',
  cartoonnetwork: 'cartoon-network',
  cn: 'cartoon-network',
  toonami: 'cartoon-network',
  hungama: 'hungama',
  'hungama tv': 'hungama',
  hungamatv: 'hungama',
  netflix: 'netflix',
  nf: 'netflix',
  'prime-video': 'prime-video',
  'prime video': 'prime-video',
  primevideo: 'prime-video',
  amazon: 'prime-video',
  'amazon prime': 'prime-video',
  'amazon prime video': 'prime-video',
  'sony-yay': 'sony-yay',
  'sony yay': 'sony-yay',
  'sony yay!': 'sony-yay',
  sonyyay: 'sony-yay',
  animax: 'sony-yay',
};

const NETWORK_KEYWORDS = {
  netflix: [
    'cyberpunk', 'edgerunners', 'castlevania', 'devilman', 'baki', 'kengan ashura',
    'seven deadly sins', 'nanatsu no taizai', 'beastars', 'pluto', 'delicious in dungeon',
    'dungeon meshi', 'sakamoto days', 'ranma', 'violet evergarden', 'great pretender',
    'komi can\'t communicate', 'blue box', 'dorohedoro', 'blue period', 'carole & tuesday',
    'aggregator', 'aggretsuko', 'neon genesis evangelion', 'a silent voice', 'bubble',
    'scott pilgrim', 'arcane', 'record of ragnarok', 'kakegurui', 'spriggan',
  ],
  'prime-video': [
    'chainsaw man', 'vinland saga', 'dororo', 'made in abyss', 'banana fish', 'look back',
    'wotakoi', 'kabaneri', 're:creators', 'psycho-pass', 'ghost in the shell', 'akira',
    'rebuild of evangelion', 'evangelion', 'blade of the immortal', 'inuyashiki',
    'grand blue', 'hello world', 'weathering with you', 'your name', 'suzume',
    'i want to eat your pancreas', 'jujutsu kaisen 0', 'the boy and the heron',
  ],
  'cartoon-network': [
    'dragon ball', 'dragon ball z', 'dragon ball super', 'broly', 'ben 10', 'teen titans',
    'adventure time', 'regular show', 'gumball', 'samurai jack', 'powerpuff girls', 'dexter',
    'johnny bravo', 'courage', 'scooby-doo', 'generator rex', 'transformers',
    'pokemon', 'pokémon', 'beyblade', 'bakugan', 'inazuma eleven', 'yu-gi-oh',
    'naruto', 'one piece', 'we bare bears', 'the loud house',
  ],
  'sony-yay': [
    'naruto', 'shippuden', 'boruto', 'shin-chan', 'shinchan', 'ninja hattori', 'kochikame',
    'perman', 'kiteretsu', 'jujutsu kaisen', 'demon slayer', 'one-punch man', 'one punch man',
    'my hero academia', 'haikyu', 'black clover', 'fairy tail', 'mob psycho', 'dr. stone',
  ],
  hungama: [
    'shin-chan', 'shinchan', 'crayon shin', 'doraemon', 'stand by me',
    'ninja hattori', 'perman', 'kiteretsu', 'kochikame', 'lucky man', 'ultra b',
    'beyblade', 'pokemon', 'pokémon', 'digimon', 'inazuma eleven', 'chhota bheem',
    'motu patlu', 'roll no 21', 'oggy', 'dragon ball z', 'dragon ball super',
    'dragon ball', 'broly', 'naruto', 'shippuden', 'boruto', 'one-punch man',
    'one punch man', 'death note', 'cowboy bebop', 'steins;gate', 'tokyo ghoul',
    'dr. stone', 'dr stone',
  ],
  'disney-channel': [
    'phineas and ferb', 'gravity falls', 'kim possible', 'ducktales', 'owl house',
    'amphibia', 'star vs', 'randy cunningham', 'kick buttowski', 'kid vs kat',
    'avatar: the last airbender', 'avatar the last airbender',
    'legend of korra', 'big hero 6', 'spirited away', 'howl\'s moving castle',
    'howls moving castle', 'princess mononoke', 'my neighbor totoro', 'ponyo',
    'kiki\'s delivery service', 'castle in the sky', 'nausicaa', 'konosuba',
    'your lie in april', 'bocchi the rock', 'horimiya', 'k-on', 'cardcaptor sakura',
    'kaguya-sama',
  ],
  'disney-hotstar': [
    'bleach', 'thousand-year blood war', 'tokyo revengers', 'summer time rendering',
    'heavenly delusion', 'undead unluck', 'sand land', 'go! go! loser ranger',
    'code geass', 'mission: yozakura', 'ishura', 'black rock shooter',
    'star wars visions', 'marvel', 'parasyte', 'erased', 'monster', 'another',
    'overlord', 'your name', 'suzume', 'weathering with you', 'a silent voice',
    'i want to eat your pancreas', '5 centimeters per second', 'the garden of words',
    'the boy and the heron',
  ],
  crunchyroll: [
    'solo leveling', 'jujutsu kaisen', 'demon slayer', 'kimetsu no yaiba',
    'mugen train', 'attack on titan', 'frieren', 'kaiju no. 8', 'kaiju no 8',
    'dandadan', 'dan da dan', 'blue lock', 'bluelock', 'chainsaw man',
    'reze arc', 'one piece', 'spy x family', 'wind breaker', 'black clover',
    'vinland saga', 'hunter x hunter', 'fullmetal alchemist', 'haikyu',
    'my hero academia', 'mob psycho', 'hell\'s paradise', 'hells paradise',
    'oshi no ko', 'apothecary diaries', 'shangri-la frontier', 're:zero',
    'sword art online', 'that time i got reincarnated as a slime', 'mashle',
    'mushoku tensei', 'black torch', 'heaven official', 'kuroko',
    'gantz', 'arifureta', 'thunder 3',
  ],
};

function stableHash(input) {
  const str = String(input || '');
  let h = 0;
  for (let i = 0; i < str.length; i += 1) {
    h = (h * 31 + str.charCodeAt(i)) | 0;
  }
  return Math.abs(h);
}

/**
 * Resolve any network slug/alias into a canonical network ID.
 */
export function resolveNetworkId(rawNetwork) {
  if (!rawNetwork) return null;
  const key = String(rawNetwork).trim().toLowerCase();
  if (NETWORK_ALIAS_MAP[key]) return NETWORK_ALIAS_MAP[key];
  const slug = key.replace(/[^a-z0-9+]+/g, '-').replace(/^-+|-+$/g, '');
  if (NETWORK_ALIAS_MAP[slug]) return NETWORK_ALIAS_MAP[slug];
  if (slug.includes('hotstar')) return 'disney-hotstar';
  if (slug.includes('crunchy')) return 'crunchyroll';
  if (slug.includes('disney') && slug.includes('channel')) return 'disney-channel';
  if (slug.includes('hungama')) return 'hungama';
  if (slug.includes('netflix')) return 'netflix';
  if (slug.includes('prime') || slug.includes('amazon')) return 'prime-video';
  if (slug.includes('cartoon-network') || slug === 'cn') return 'cartoon-network';
  if (slug.includes('sony') || slug.includes('yay')) return 'sony-yay';
  return null;
}

export function getNetworks() {
  return NETWORKS;
}

export function getNetworkById(networkId) {
  const resolved = resolveNetworkId(networkId) || 'crunchyroll';
  return NETWORKS.find((n) => n.id === resolved) || NETWORKS[1];
}

/**
 * Infer normalized media type ('movie' | 'series') from any API response.
 */
export function normalizeMediaType(raw) {
  if (!raw) return 'series';
  const rawType = String(raw.type || raw.format || raw.mediaType || '').trim().toLowerCase();
  if (rawType === 'movie' || rawType === 'film' || rawType === 'theatrical') {
    return 'movie';
  }
  if (raw.categories && (raw.categories.movies === true || raw.categories.movie === true)) {
    return 'movie';
  }
  const genres = Array.isArray(raw.genres)
    ? raw.genres.map((g) => String(g).toLowerCase())
    : typeof raw.genres === 'string'
    ? raw.genres.toLowerCase().split(/[,/|;]+/).map((s) => s.trim())
    : [];
  if (genres.some((g) => g === 'movie' || g === 'film')) {
    return 'movie';
  }
  return 'series';
}

/**
 * Automatic Network-Detection Helper
 * Maps shows to Disney+ Hotstar, Crunchyroll, Disney Channel, or Hungama using
 * explicit metadata, tags, studio/franchise keywords, and graceful deterministic fallback.
 */
export function detectNetwork(rawShow) {
  if (!rawShow || typeof rawShow !== 'object') return 'crunchyroll';

  // 1. Check explicit network / platform / streaming tags
  const explicitCandidates = [
    rawShow.network,
    rawShow.platform,
    rawShow.channel,
    rawShow.streamingOn,
    ...(Array.isArray(rawShow.networks) ? rawShow.networks : []),
    ...(Array.isArray(rawShow.tags) ? rawShow.tags : []),
  ];
  for (const cand of explicitCandidates) {
    const resolved = resolveNetworkId(cand);
    if (resolved) return resolved;
  }

  // 2. Check categories object
  if (rawShow.categories && typeof rawShow.categories === 'object') {
    for (const [k, v] of Object.entries(rawShow.categories)) {
      if (v === true) {
        const resolved = resolveNetworkId(k);
        if (resolved) return resolved;
      }
    }
    if (rawShow.categories.cartoon || rawShow.categories.cartoons || rawShow.categories['just-in-cartoons']) {
      return 'disney-channel';
    }
  }

  // 3. Keyword matching across title, alt titles, studio, genres, description
  const haystack = [
    rawShow.title,
    rawShow.titleEnglish,
    rawShow.titles?.english,
    rawShow.titles?.romaji,
    rawShow.name,
    rawShow.studio,
    Array.isArray(rawShow.studios) ? rawShow.studios.map((s) => s?.name || s).join(' ') : '',
    Array.isArray(rawShow.genres) ? rawShow.genres.join(' ') : rawShow.genres,
    rawShow.isCartoon ? 'cartoon' : '',
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();

  for (const netId of [
    'netflix',
    'prime-video',
    'cartoon-network',
    'sony-yay',
    'hungama',
    'disney-channel',
    'disney-hotstar',
    'crunchyroll',
  ]) {
    const kws = NETWORK_KEYWORDS[netId] || [];
    if (kws.some((kw) => haystack.includes(kw))) {
      return netId;
    }
  }

  // 4. Studio & Genre heuristics
  const mediaType = normalizeMediaType(rawShow);
  const studioStr = String(rawShow.studio || rawShow.studios?.[0]?.name || '').toLowerCase();
  if (studioStr.includes('ghibli') || studioStr.includes('disney') || studioStr.includes('pixar')) {
    return 'disney-channel';
  }
  if (studioStr.includes('trigger') || studioStr.includes('wit') || studioStr.includes('science saru')) {
    return 'netflix';
  }
  if (studioStr.includes('mappa') || studioStr.includes('khara') || studioStr.includes('kinema')) {
    return 'prime-video';
  }
  if (studioStr.includes('comix wave') || studioStr.includes('kyoto animation') || studioStr.includes('lidenfilms')) {
    return 'disney-hotstar';
  }
  if (haystack.includes('kids') || haystack.includes('family') || haystack.includes('western animation') || haystack.includes('cartoon')) {
    return stableHash(rawShow.title || rawShow.id) % 2 === 0 ? 'cartoon-network' : 'disney-channel';
  }
  if (mediaType === 'movie') {
    const bucket = stableHash(rawShow.title || rawShow.id) % 4;
    if (bucket === 0) return 'disney-hotstar';
    if (bucket === 1) return 'prime-video';
    if (bucket === 2) return 'netflix';
    return 'crunchyroll';
  }
  if (rawShow.hindiAvailable === true || String(rawShow.language || '').toLowerCase().includes('hindi')) {
    const bucket = stableHash(rawShow.title || rawShow.id) % 4;
    if (bucket === 0) return 'hungama';
    if (bucket === 1) return 'sony-yay';
    if (bucket === 2) return 'crunchyroll';
    return 'disney-hotstar';
  }

  // 5. Graceful fallback so every unknown show from any future API distributes cleanly across networks
  const genresStr = Array.isArray(rawShow.genres) ? rawShow.genres.join(' ').toLowerCase() : String(rawShow.genres || '').toLowerCase();
  if (genresStr.includes('slice of life') || genresStr.includes('music')) {
    return 'disney-channel';
  }
  if (genresStr.includes('sci-fi') || genresStr.includes('mecha') || genresStr.includes('cyberpunk')) {
    return 'netflix';
  }
  if (genresStr.includes('thriller') || genresStr.includes('mystery') || genresStr.includes('psychological')) {
    return stableHash(rawShow.title || rawShow.id) % 2 === 0 ? 'disney-hotstar' : 'prime-video';
  }
  return 'crunchyroll';
}

/**
 * Determine secondary affiliated networks for richer cross-network discovery while keeping
 * a single strict primary `show.network` string.
 */
function detectAffiliatedNetworks(rawShow, primaryNetwork) {
  const set = new Set([primaryNetwork]);
  const haystack = [
    rawShow?.title,
    rawShow?.titleEnglish,
    rawShow?.titles?.english,
    rawShow?.studio,
    Array.isArray(rawShow?.genres) ? rawShow.genres.join(' ') : rawShow?.genres,
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();

  if (Array.isArray(rawShow?.networks)) {
    for (const n of rawShow.networks) {
      const r = resolveNetworkId(n);
      if (r) set.add(r);
    }
  }

  for (const netId of Object.keys(NETWORK_KEYWORDS)) {
    if (netId !== primaryNetwork && NETWORK_KEYWORDS[netId].some((kw) => haystack.includes(kw))) {
      set.add(netId);
    }
  }

  if (rawShow?.hindiAvailable || String(rawShow?.language || '').toLowerCase().includes('hindi')) {
    const bucket = stableHash(haystack || rawShow?.id) % 3;
    if (bucket === 0) set.add('hungama');
    if (bucket === 1) set.add('sony-yay');
  }
  if (normalizeMediaType(rawShow) === 'movie') {
    if (primaryNetwork === 'disney-hotstar' && (haystack.includes('jujutsu') || haystack.includes('demon slayer') || haystack.includes('one piece'))) {
      set.add('crunchyroll');
    }
    if (primaryNetwork === 'prime-video' && (haystack.includes('your name') || haystack.includes('suzume') || haystack.includes('weathering'))) {
      set.add('netflix');
    }
    if (primaryNetwork === 'disney-channel' && (haystack.includes('ghibli') || haystack.includes('spirited away') || haystack.includes('howl'))) {
      set.add('netflix');
    }
  }
  return Array.from(set);
}

function toSafeHttpUrl(val) {
  if (typeof val !== 'string') return '';
  const trimmed = val.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('/api/')) return trimmed;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
  } catch {}
  return '';
}

function collectDownloadEntries(rawPayload, fallbackLabel = 'Download') {
  const results = [];
  const seen = new Set();
  const pushDl = (label, rawUrl, quality, serverName) => {
    const url = toSafeHttpUrl(rawUrl);
    if (!url || seen.has(url.toLowerCase())) return;
    seen.add(url.toLowerCase());
    results.push({
      label: String(label || fallbackLabel || 'Download').trim() || 'Download',
      url,
      quality: quality ? String(quality) : undefined,
      serverName: serverName ? String(serverName) : undefined,
    });
  };

  const walkDl = (node, keyHint = '', parentName = '', depth = 0) => {
    if (!node || depth > 6) return;
    if (typeof node === 'string') {
      if (keyHint.toLowerCase().includes('download') || keyHint.toLowerCase().includes('link')) {
        pushDl(parentName || fallbackLabel, node, undefined, parentName);
      }
      return;
    }
    if (Array.isArray(node)) {
      for (const item of node) walkDl(item, keyHint, parentName, depth + 1);
      return;
    }
    if (typeof node !== 'object') return;

    const curName = node.serverName || node.name || node.server || parentName;
    if (typeof node.downloadUrl === 'string') pushDl(node.downloadLabel || node.label || curName || fallbackLabel, node.downloadUrl, node.quality, curName);
    if (typeof node.download_url === 'string') pushDl(node.downloadLabel || node.label || curName || fallbackLabel, node.download_url, node.quality, curName);
    if (typeof node.download === 'string') pushDl(node.label || curName || fallbackLabel, node.download, node.quality, curName);
    if (typeof node.url === 'string' && keyHint.toLowerCase().includes('download')) {
      pushDl(node.label || node.quality || curName || fallbackLabel, node.url, node.quality, curName);
    }

    for (const [k, v] of Object.entries(node)) {
      const kLow = k.toLowerCase();
      if (kLow === 'download' || kLow === 'downloads' || kLow === 'downloadlinks' || kLow === 'links') {
        walkDl(v, 'download', curName, depth + 1);
      } else if (v && typeof v === 'object' && depth < 3) {
        walkDl(v, keyHint, curName, depth + 1);
      }
    }
  };

  walkDl(rawPayload);
  return results;
}

const REGIONAL_MULTI_AUDIO_RE = /\b(tamil|tam|telugu|tel|kannada|kan|malayalam|mal|bengali|ben|marathi|mar|multi-audio|multiaudio)\b/i;

/**
 * Recursively collect EVERY server, dub option, embed server, and download link from nested API responses
 * without slicing or dropping valid entries, deduplicating only true exact duplicates.
 */
export function extractNormalizedServers(payload, options = {}) {
  const defaultType = options.type === 'sub' ? 'sub' : 'dub';
  const collected = [];
  const allDownloads = collectDownloadEntries(payload);
  const seenExactKeys = new Set();

  const classifyEntry = (raw, hintCategory) => {
    const rawName = String(raw.name || raw.serverName || raw.server || raw.label || '').trim();
    const rawLang = String(raw.lang || raw.language || '').trim().toLowerCase();
    const rawCat = String(raw.category || hintCategory || '').trim().toLowerCase();
    const rawType = String(raw.type || '').trim().toLowerCase();
    const combined = `${rawName} ${rawLang} ${rawCat} ${rawType}`;

    if (REGIONAL_MULTI_AUDIO_RE.test(combined)) {
      return null;
    }

    const embedUrl = toSafeHttpUrl(raw.embedUrl || raw.embed_url || (rawCat === 'embed' ? raw.url : ''));
    const hlsOrDirect = toSafeHttpUrl(raw.hlsProxyUrl || raw.streamUrl || raw.m3u8 || raw.mp4ProxyUrl || raw.mp4 || raw.url);
    const explicitPlayback = String(raw.playbackType || raw.playbackMode || '').trim().toLowerCase();
    const playbackType =
      rawCat === 'embed' ||
      rawCat === 'embeds' ||
      rawCat === 'iframe' ||
      rawName.toLowerCase().includes('babastream') ||
      explicitPlayback === 'iframe'
        ? 'iframe'
        : explicitPlayback === 'mp4'
        ? 'mp4'
        : explicitPlayback === 'hls'
        ? 'hls'
        : !raw.m3u8 && !raw.hlsProxyUrl && !raw.mp4 && !raw.mp4ProxyUrl && !raw.streamUrl && Boolean(embedUrl)
        ? 'iframe'
        : hlsOrDirect && hlsOrDirect.toLowerCase().includes('.mp4')
        ? 'mp4'
        : 'hls';

    let category = 'englishDub';
    let lang = 'english';
    let type = 'dub';

    if (rawCat === 'embed' || rawCat === 'embeds' || rawCat === 'iframe' || rawName.toLowerCase().includes('babastream')) {
      category = 'embed';
      lang = rawLang.includes('hin') || rawName.toLowerCase().includes('hindi')
        ? 'hindi'
        : /\b(korean|kor|ko)\b/i.test(rawLang) || /\b(korean|kor)\b/i.test(rawName)
        ? 'korean'
        : rawLang.includes('jp') || rawType === 'sub'
        ? 'japanese'
        : 'english';
      type = lang === 'japanese' ? 'sub' : 'dub';
    } else if (
      rawCat === 'hindidub' ||
      rawCat === 'hindi' ||
      rawCat === 'desidub' ||
      /\b(hindi|hin|hi|desidub)\b/i.test(rawLang) ||
      /\bhindi\b/i.test(rawName) ||
      String(raw.provider || raw.railwaySource || '').toLowerCase().includes('desidub')
    ) {
      category = 'hindiDub';
      lang = 'hindi';
      type = 'dub';
    } else if (
      rawCat === 'koreandub' ||
      rawCat === 'korean' ||
      rawCat === 'kor' ||
      /\b(korean|kor|ko)\b/i.test(rawLang) ||
      /\b(korean|kor)\b/i.test(rawName)
    ) {
      category = 'koreanDub';
      lang = 'korean';
      type = 'dub';
    } else if (
      rawCat === 'sub' ||
      /\b(japanese|jpn|ja|jp|sub)\b/i.test(rawLang) ||
      rawType === 'sub'
    ) {
      category = 'sub';
      lang = 'japanese';
      type = 'sub';
    } else if (
      rawCat === 'englishdub' ||
      rawCat === 'engdub' ||
      rawCat === 'dub' ||
      /\b(english|eng|en)\b/i.test(rawLang) ||
      rawType === 'dub'
    ) {
      category = 'englishDub';
      lang = 'english';
      type = 'dub';
    } else if (defaultType === 'sub') {
      category = 'sub';
      lang = 'japanese';
      type = 'sub';
    }

    const dls = collectDownloadEntries(raw, rawName || 'Download');
    const primaryDownload = dls[0]?.url || toSafeHttpUrl(raw.downloadUrl || raw.download_url || raw.download) || null;
    const streamUrl = hlsOrDirect || embedUrl || '';
    const displayName = rawName || (category === 'embed' ? 'Embed Server' : category === 'hindiDub' ? 'Hindi' : category === 'koreanDub' ? 'Korean' : 'Server');
    const provider = String(raw.provider || raw.railwaySource || raw.source || displayName).trim();
    const id = String(raw.id || `${category}-${displayName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${collected.length}`);

    return {
      ...raw,
      id,
      name: displayName,
      category,
      lang,
      type,
      provider,
      playbackType,
      streamUrl,
      embedUrl: embedUrl || (playbackType === 'iframe' ? streamUrl : null),
      downloadUrl: primaryDownload,
      downloads: dls.length > 0 ? dls : primaryDownload ? [{ label: 'Download', url: primaryDownload }] : [],
      status: raw.status || 'ready',
    };
  };

  const pushUnique = (item) => {
    if (!item || !item.name) return;
    const dedupKey = [
      item.category,
      item.playbackType,
      item.name.trim().toLowerCase(),
      item.provider.trim().toLowerCase(),
      String(item.streamUrl || item.embedUrl || '').trim().toLowerCase(),
    ].join('::');

    if (seenExactKeys.has(dedupKey)) return;
    seenExactKeys.add(dedupKey);
    collected.push(item);
  };

  const walk = (node, hintCategory = '', depth = 0) => {
    if (!node || depth > 7) return;
    if (Array.isArray(node)) {
      for (const item of node) {
        if (typeof item === 'string') {
          const safeUrl = toSafeHttpUrl(item);
          if (safeUrl) {
            pushUnique(classifyEntry({ name: hintCategory === 'embed' ? 'Embed Server' : 'Server', url: safeUrl }, hintCategory));
          } else if (item.trim()) {
            pushUnique(classifyEntry({ name: item.trim() }, hintCategory));
          }
        } else {
          walk(item, hintCategory, depth + 1);
        }
      }
      return;
    }
    if (typeof node !== 'object') return;

    const looksLikeServer =
      typeof node.name === 'string' ||
      typeof node.serverName === 'string' ||
      typeof node.server === 'string' ||
      typeof node.sourceId === 'string' ||
      typeof node.streamUrl === 'string' ||
      typeof node.hlsProxyUrl === 'string' ||
      typeof node.m3u8 === 'string' ||
      typeof node.embedUrl === 'string';

    if (looksLikeServer) {
      pushUnique(classifyEntry(node, hintCategory));
    }

    for (const [k, v] of Object.entries(node)) {
      if (!v || typeof v !== 'object') continue;
      const kLow = k.toLowerCase();
      if (/^(sub|japanese|jpn)$/i.test(kLow)) walk(v, 'sub', depth + 1);
      else if (/^(englishdub|engdub|english|dub)$/i.test(kLow)) walk(v, 'englishDub', depth + 1);
      else if (/^(hindidub|hindi|hin|desidub)$/i.test(kLow)) walk(v, 'hindiDub', depth + 1);
      else if (/^(koreandub|korean|kor|ko)$/i.test(kLow)) walk(v, 'koreanDub', depth + 1);
      else if (/^(embed|embeds|iframe|iframes)$/i.test(kLow)) walk(v, 'embed', depth + 1);
      else if (/^(hls|servers|sources|streams|availableservers|links|data|categories|results|mirrors|videosources|backupservers)$/i.test(kLow)) {
        walk(v, hintCategory, depth + 1);
      }
    }
  };

  walk(payload);

  const isHindiCapableEntry = (entry) => {
    const combined = `${entry.name || ''} ${entry.provider || ''} ${entry.tag || ''} ${entry.lang || ''} ${entry.railwaySource || ''}`.toLowerCase();
    if (REGIONAL_MULTI_AUDIO_RE.test(combined)) return false;
    if (entry.category === 'hindiDub' || entry.lang === 'hindi') return true;
    if (/\b(hindi|hin|desidub)\b|\(muse\)|\bbabastream\b/i.test(combined)) {
      if (entry.lang === 'japanese' || entry.lang === 'korean' || entry.type === 'sub') return false;
      return true;
    }
    return false;
  };

  const isKoreanCapableEntry = (entry) => {
    const combined = `${entry.name || ''} ${entry.provider || ''} ${entry.tag || ''} ${entry.lang || ''} ${entry.railwaySource || ''}`.toLowerCase();
    if (REGIONAL_MULTI_AUDIO_RE.test(combined)) return false;
    if (entry.category === 'koreanDub' || entry.lang === 'korean') return true;
    if (/\b(korean|kor)\b/i.test(combined)) {
      if (entry.lang === 'japanese' || entry.lang === 'hindi' || entry.type === 'sub') return false;
      return true;
    }
    return false;
  };

  // Scan ALL collected entries for Hindi-capable and Korean-capable servers without losing embedUrl or downloadUrl
  const sub = collected.filter((s) => s.category === 'sub');
  const englishDub = collected.filter((s) => s.category === 'englishDub');
  const hindiDubBase = collected.filter((s) => s.category === 'hindiDub');
  const hindiDub = [...hindiDubBase];
  const hindiSeen = new Set(
    hindiDub.map((h) => `${h.name.trim().toLowerCase()}::${String(h.provider || '').trim().toLowerCase()}::${String(h.embedUrl || h.streamUrl || '').trim().toLowerCase()}`)
  );

  for (const entry of collected) {
    if (entry.category !== 'hindiDub' && isHindiCapableEntry(entry)) {
      const hk = `${entry.name.trim().toLowerCase()}::${String(entry.provider || '').trim().toLowerCase()}::${String(entry.embedUrl || entry.streamUrl || '').trim().toLowerCase()}`;
      if (!hindiSeen.has(hk)) {
        hindiSeen.add(hk);
        hindiDub.push({
          ...entry,
          category: 'hindiDub',
          lang: 'hindi',
          type: 'dub',
        });
      }
    }
  }

  const koreanDubBase = collected.filter((s) => s.category === 'koreanDub');
  const koreanDub = [...koreanDubBase];
  const koreanSeen = new Set(
    koreanDub.map((k) => `${k.name.trim().toLowerCase()}::${String(k.provider || '').trim().toLowerCase()}::${String(k.embedUrl || k.streamUrl || '').trim().toLowerCase()}`)
  );

  for (const entry of collected) {
    if (entry.category !== 'koreanDub' && isKoreanCapableEntry(entry)) {
      const kk = `${entry.name.trim().toLowerCase()}::${String(entry.provider || '').trim().toLowerCase()}::${String(entry.embedUrl || entry.streamUrl || '').trim().toLowerCase()}`;
      if (!koreanSeen.has(kk)) {
        koreanSeen.add(kk);
        koreanDub.push({
          ...entry,
          category: 'koreanDub',
          lang: 'korean',
          type: 'dub',
        });
      }
    }
  }

  const embedRaw = collected.filter((s) => s.category === 'embed' || s.playbackType === 'iframe' || (Boolean(s.embedUrl) && !s.streamUrl));
  const hls = collected.filter((s) => s.category !== 'embed' && s.playbackType !== 'iframe');

  // Re-deduplicate embed bucket without dropping legitimate distinct servers
  const embedUnique = [];
  const embedKeys = new Set();
  for (const eItem of embedRaw) {
    const ek = `${eItem.name.trim().toLowerCase()}::${String(eItem.embedUrl || eItem.streamUrl || '').trim().toLowerCase()}`;
    if (!embedKeys.has(ek)) {
      embedKeys.add(ek);
      embedUnique.push(eItem);
    }
  }

  const availableDubs = [];
  if (sub.length > 0) availableDubs.push('sub');
  if (englishDub.length > 0) availableDubs.push('english');
  if (hindiDub.length > 0) availableDubs.push('hindi');
  if (koreanDub.length > 0) availableDubs.push('korean');

  return {
    all: collected,
    sub,
    englishDub,
    hindiDub,
    koreanDub,
    hls,
    embed: embedUnique,
    downloads: allDownloads,
    hasSub: sub.length > 0,
    hasEnglishDub: englishDub.length > 0,
    hasHindiDub: hindiDub.length > 0,
    hasKoreanDub: koreanDub.length > 0,
    hasEmbed: embedUnique.length > 0,
    availableDubs,
  };
}

/**
 * Accurate multi-signal Hindi Dub availability detector across metadata, tracks, servers, and episodes.
 */
export function detectHindiAvailability(rawShow, extractedServers = null) {
  if (!rawShow || typeof rawShow !== 'object') return Boolean(extractedServers?.hasHindiDub);
  if (rawShow.hindiAvailable === true || rawShow.hasHindiDub === true || rawShow.categories?.['hindi-dubbed'] === true) {
    return true;
  }
  if (extractedServers?.hasHindiDub) return true;
  if (/\bhindi\b/i.test(String(rawShow.language || ''))) return true;

  const tracks = Array.isArray(rawShow.audioTracks) ? rawShow.audioTracks : Array.isArray(rawShow.availableLanguages) ? rawShow.availableLanguages : [];
  if (tracks.some((t) => /\b(hi|hin|hindi)\b/i.test(String(typeof t === 'string' ? t : t?.lang || t?.code || t?.name || '')))) {
    return true;
  }

  if (Array.isArray(rawShow.episodes)) {
    for (const ep of rawShow.episodes) {
      if (ep?.hindiAvailable === true || ep?.hasHindiDub === true) return true;
      if (ep?.videoSources?.hindi_dub?.url || ep?.videoSources?.hindi?.url) return true;
      const epServers = extractNormalizedServers(ep);
      if (epServers.hasHindiDub) return true;
    }
  }

  const rootServers = extractNormalizedServers(rawShow);
  return rootServers.hasHindiDub;
}

/**
 * Normalize an external episode entry preserving ALL servers, dubs, embeds, and download links.
 */
export function normalizeEpisode(rawEp, index = 0, fallbackServer = 'AniVault') {
  if (!rawEp || typeof rawEp !== 'object') {
    const num = index + 1;
    return {
      number: num,
      title: `Episode ${num}`,
      streamUrl: '',
      server: fallbackServer,
      playbackType: 'hls',
      servers: [],
      downloads: [],
    };
  }
  const num = Number(rawEp.number ?? rawEp.episodeNumber ?? rawEp.ep ?? index + 1) || index + 1;
  const extracted = extractNormalizedServers(rawEp);
  const streamUrl = String(
    rawEp.streamUrl ||
      rawEp.hlsProxyUrl ||
      rawEp.m3u8 ||
      rawEp.mp4ProxyUrl ||
      rawEp.mp4 ||
      rawEp.embedUrl ||
      rawEp.url ||
      rawEp.videoSources?.hindi_dub?.url ||
      rawEp.videoSources?.eng_dub?.url ||
      rawEp.videoSources?.sub?.url ||
      extracted.all[0]?.streamUrl ||
      ''
  ).trim();

  let playbackType = rawEp.playbackType || rawEp.playbackMode || '';
  if (!playbackType && streamUrl) {
    const lower = streamUrl.toLowerCase();
    if (lower.includes('.m3u8') || lower.includes('/proxy/hls')) playbackType = 'hls';
    else if (lower.includes('.mp4') || lower.includes('/proxy/video')) playbackType = 'mp4';
    else playbackType = 'iframe';
  }

  const downloads = extracted.downloads;
  const primaryDownload = downloads[0]?.url || toSafeHttpUrl(rawEp.downloadUrl || rawEp.download) || null;

  return {
    ...rawEp,
    number: num,
    episodeNumber: num,
    title: String(rawEp.title || `Episode ${num}`),
    streamUrl,
    server: String(rawEp.server || rawEp.serverName || rawEp.provider || extracted.all[0]?.name || fallbackServer),
    playbackType: playbackType || 'hls',
    language: rawEp.language ? String(rawEp.language) : undefined,
    subtitles: Array.isArray(rawEp.subtitles) ? rawEp.subtitles : [],
    servers: extracted.all,
    serverCategories: {
      sub: extracted.sub,
      englishDub: extracted.englishDub,
      hindiDub: extracted.hindiDub,
      koreanDub: extracted.koreanDub,
      embed: extracted.embed,
      hls: extracted.hls,
    },
    hindiAvailable: extracted.hasHindiDub || Boolean(rawEp.hindiAvailable || /\bhindi\b/i.test(String(rawEp.language || ''))),
    koreanAvailable: extracted.hasKoreanDub || Boolean(rawEp.koreanAvailable || /\b(korean|kor)\b/i.test(String(rawEp.language || ''))),
    downloadUrl: primaryDownload,
    downloads,
  };
}

function buildLanguageLabel(rawShow) {
  if (rawShow?.language && typeof rawShow.language === 'string' && rawShow.language.trim()) {
    return rawShow.language.trim();
  }
  const parts = [];
  if (rawShow?.subAvailable !== false) parts.push('Sub');
  if (rawShow?.dubAvailable === true) parts.push('English Dub');
  if (detectHindiAvailability(rawShow)) parts.push('Hindi Dub');
  if (rawShow?.koreanAvailable === true) parts.push('Korean Dub');
  return parts.length > 0 ? parts.join(' / ') : 'Sub';
}

/**
 * Standardize any external API show response into the exact internal schema:
 * { id, title, poster, type ('movie' | 'series'), network, language, episodes: [{ number, title, streamUrl, server }] }
 */
export function normalizeShow(rawShow, providerId = 'anivault', providerName = 'AniVault Railway API') {
  if (!rawShow || typeof rawShow !== 'object') return null;

  const id = String(rawShow.id || rawShow.anilistId || rawShow.al_id || rawShow.malId || rawShow.mal_id || '').trim();
  const title = String(
    rawShow.titleEnglish ||
      rawShow.titles?.english ||
      rawShow.title ||
      rawShow.titles?.romaji ||
      rawShow.name ||
      ''
  ).trim();
  if (!id || !title || title === 'Unknown Title' || title.startsWith('Image ')) {
    return null;
  }

  const rawPoster = rawShow.images?.poster || rawShow.poster || rawShow.coverImage?.extraLarge || rawShow.coverImage?.large || rawShow.image || '';
  const rawBanner = rawShow.images?.banner || rawShow.banner || rawShow.bannerImage || rawPoster;
  const poster = sanitizePosterUrl(rawPoster, title, id);
  const banner = sanitizeBannerUrl(rawBanner, poster, title, id);
  const type = normalizeMediaType(rawShow);
  const network = detectNetwork(rawShow);
  const networks = detectAffiliatedNetworks(rawShow, network);
  const language = buildLanguageLabel(rawShow);

  const rawEpisodes = Array.isArray(rawShow.episodes)
    ? rawShow.episodes
    : Array.isArray(rawShow.episodeList)
    ? rawShow.episodeList
    : [];
  const episodes = rawEpisodes.map((ep, idx) => normalizeEpisode(ep, idx, providerName));
  const episodesCount =
    typeof rawShow.episodes === 'number'
      ? rawShow.episodes
      : Number(rawShow.episodesCount || rawShow.episodes_count || episodes.length || (type === 'movie' ? 1 : 12));

  return {
    id,
    title,
    poster,
    banner,
    type,
    format: type === 'movie' ? 'MOVIE' : 'TV',
    network,
    networks,
    language,
    episodes,
    episodesCount,
    rating: rawShow.rating ? String(rawShow.rating) : undefined,
    year: rawShow.year || rawShow.seasonYear || rawShow.season_year,
    season_year: rawShow.season_year || rawShow.seasonYear || rawShow.year,
    genres: Array.isArray(rawShow.genres) ? rawShow.genres : [],
    studio: rawShow.studios?.[0]?.name || rawShow.studio || undefined,
    status: rawShow.status || (type === 'movie' ? 'Completed' : 'Streaming'),
    description: rawShow.description || rawShow.synopsis || '',
    anilistId: rawShow.anilistId || rawShow.al_id,
    al_id: rawShow.al_id || rawShow.anilistId,
    malId: rawShow.malId || rawShow.mal_id,
    mal_id: rawShow.mal_id || rawShow.malId,
    subAvailable: rawShow.subAvailable !== undefined ? Boolean(rawShow.subAvailable) : true,
    dubAvailable: rawShow.dubAvailable !== undefined ? Boolean(rawShow.dubAvailable) : undefined,
    hindiAvailable: detectHindiAvailability({ ...rawShow, episodes }),
    koreanAvailable: Boolean(rawShow.koreanAvailable || /\b(korean|kor)\b/i.test(String(rawShow.language || ''))),
    categories: rawShow.categories || {},
    providerId: rawShow.providerId || providerId,
    providerName: rawShow.providerName || providerName,
    source: rawShow.source || providerId,
  };
}

// =============================================================================
// PLUGGABLE PROVIDER ADAPTERS
// =============================================================================

async function fetchJsonWithTimeout(url, options = {}, timeoutMs = 8000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { ...options, signal: controller.signal });
    if (!res.ok) return null;
    return await res.json().catch(() => null);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Default Active Provider: AniVault Railway API Adapter
 * Combines live AniVault endpoints (/api/anivault/*, /api/emnex/*) with custom Firebase DB & curated metadata.
 */
export const aniVaultProviderAdapter = {
  id: 'anivault',
  name: 'AniVault Railway API',
  baseUrl: 'https://anivault-api-production-00a3056a.up.railway.app',
  priority: 1,

  async fetchCatalog({ query = '', type = 'ALL', network = '', page = 1, perPage = 50 } = {}) {
    const pool = [];
    let hasMore = false;
    let totalCount = 0;

    // 1. Live AniVault / Emnex feeds
    if (query && query.trim().length >= 2) {
      const [dirSearch, avSearch, emSearch] = await Promise.all([
        fetchJsonWithTimeout(`/api/anivault/directory?q=${encodeURIComponent(query.trim())}&page=${page}&perPage=${perPage}`),
        page === 1 ? fetchJsonWithTimeout(`/api/anivault/search?q=${encodeURIComponent(query.trim())}&limit=30`) : Promise.resolve(null),
        page === 1 ? fetchJsonWithTimeout(`/api/emnex/search?q=${encodeURIComponent(query.trim())}`) : Promise.resolve(null),
      ]);
      if (Array.isArray(dirSearch?.data)) {
        pool.push(...dirSearch.data);
        hasMore = Boolean(dirSearch?.pageInfo?.hasNextPage);
        totalCount = Number(dirSearch?.pageInfo?.total || 0);
      }
      if (Array.isArray(avSearch?.data)) pool.push(...avSearch.data);
      if (Array.isArray(emSearch?.data)) pool.push(...emSearch.data);
    } else if (page > 1) {
      const dirParams = new URLSearchParams({
        page: String(page + 4),
        perPage: String(perPage),
        sort: 'popular',
      });
      if (type === 'MOVIES' || type === 'movie') {
        dirParams.set('type', 'MOVIE');
      }
      const dirPage = await fetchJsonWithTimeout(`/api/anivault/directory?${dirParams.toString()}`);
      if (Array.isArray(dirPage?.data)) {
        pool.push(...dirPage.data);
        hasMore = Boolean(dirPage?.pageInfo?.hasNextPage);
        totalCount = Number(dirPage?.pageInfo?.total || 0);
      }
    } else {
      const [avCat, homeJson, movieGenreJson] = await Promise.all([
        fetchJsonWithTimeout('/api/anivault/catalogue'),
        fetchJsonWithTimeout('/api/emnex/home'),
        fetchJsonWithTimeout('/api/emnex/genre/Movie?page=1'),
      ]);

      if (Array.isArray(avCat?.data?.bulk)) {
        pool.push(...avCat.data.bulk);
        hasMore = true;
      }
      if (Array.isArray(avCat?.data?.seasonal)) pool.push(...avCat.data.seasonal);
      if (Array.isArray(avCat?.data?.trending)) pool.push(...avCat.data.trending);
      if (homeJson?.data) {
        const d = homeJson.data;
        pool.push(
          ...(d.trending || []),
          ...(d.mostPopular || []),
          ...(d.newAdded || []),
          ...(d.completedAnimes || []),
          ...(d.mostFavoriteAnimes || []),
          ...(d.movies || [])
        );
      }
      if (Array.isArray(movieGenreJson?.data)) {
        pool.push(...movieGenreJson.data);
      }
    }

    // 2. Custom Firebase DB shows + Curated catalog enrichment (page 1 only)
    if (page === 1) {
      try {
        const customMap = await getCustomAnimes().catch(() => ({}));
        if (customMap && typeof customMap === 'object') {
          for (const item of Object.values(customMap)) {
            if (item && item.visibility !== 'draft') {
              pool.push(item);
            }
          }
        }
      } catch (_) {}

      pool.push(...COMPREHENSIVE_ANIME_CATALOG);
    }

    // Normalize every record into the unified schema
    const normalizedMap = new Map();
    const seenTitleKeys = new Set();
    for (const raw of pool) {
      const norm = normalizeShow(raw, this.id, this.name);
      if (!norm) continue;
      const idKey = norm.id.toLowerCase();
      const titleKey = norm.title.toLowerCase().replace(/[^a-z0-9]/g, '');
      if (normalizedMap.has(idKey) || (titleKey.length >= 4 && seenTitleKeys.has(titleKey))) {
        continue;
      }
      normalizedMap.set(idKey, norm);
      if (titleKey.length >= 4) seenTitleKeys.add(titleKey);
    }

    let items = Array.from(normalizedMap.values());

    if (network) {
      const targetNet = resolveNetworkId(network);
      if (targetNet) {
        items = items.filter((item) => item.network === targetNet || (Array.isArray(item.networks) && item.networks.includes(targetNet)));
      }
    }

    if (type && type !== 'ALL') {
      const targetType = type === 'MOVIES' || type === 'movie' ? 'movie' : 'series';
      items = items.filter((item) => item.type === targetType);
    }

    if (query && query.trim()) {
      const qLower = query.trim().toLowerCase();
      items = items.filter(
        (item) =>
          item.title.toLowerCase().includes(qLower) ||
          (item.genres || []).some((g) => String(g).toLowerCase().includes(qLower))
      );
    }

    const result = items;
    result.hasMore = hasMore || (!query && page < 40);
    result.totalCount = totalCount || result.length;
    return result;
  },

  async fetchAnimeById(id, titleHint = '') {
    const cleanId = String(id || '').trim();
    if (!cleanId) return null;

    const titleParam = titleHint ? `?title=${encodeURIComponent(titleHint)}` : '';
    const [detailRes, epRes] = await Promise.all([
      fetchJsonWithTimeout(`/api/anivault/anime/${encodeURIComponent(cleanId)}${titleParam}`),
      fetchJsonWithTimeout(`/api/anivault/anime/${encodeURIComponent(cleanId)}/episodes${titleParam}`),
    ]);

    const rawDetail =
      detailRes?.data ||
      COMPREHENSIVE_ANIME_CATALOG.find((a) => String(a.id) === cleanId) ||
      (titleHint ? { id: cleanId, title: titleHint } : null);

    if (!rawDetail) return null;

    const merged = {
      ...rawDetail,
      id: cleanId,
      episodes: Array.isArray(epRes?.data) && epRes.data.length > 0 ? epRes.data : rawDetail.episodes,
    };
    return normalizeShow(merged, this.id, this.name);
  },

  async fetchEpisodeServers(showOrId, epNumber = 1, preferredLang = 'dub') {
    const id = typeof showOrId === 'string' ? showOrId : showOrId?.id;
    const title = typeof showOrId === 'object' ? showOrId?.title : '';
    const anilistId = typeof showOrId === 'object' ? (showOrId?.anilistId || showOrId?.al_id) : undefined;
    const malId = typeof showOrId === 'object' ? (showOrId?.malId || showOrId?.mal_id) : undefined;
    const ep = Math.max(1, Number(epNumber) || 1);

    const params = new URLSearchParams();
    if (id) params.set('id', String(id));
    if (anilistId) params.set('anilistId', String(anilistId));
    if (malId) params.set('malId', String(malId));
    if (title) params.set('title', title);
    params.set('ep', String(ep));
    params.set('type', preferredLang === 'sub' ? 'sub' : 'dub');

    const catRes = await fetchJsonWithTimeout(`/api/anivault/categorized-servers?${params.toString()}`, {}, 11000);
    if (!catRes?.success) return null;
    if (catRes.episode !== undefined && Number(catRes.episode) !== ep) return null;

    const extracted = extractNormalizedServers(catRes, { type: preferredLang === 'sub' ? 'sub' : 'dub' });
    const mergeServerLists = (primary = [], secondary = []) => {
      const merged = [];
      const seen = new Set();
      for (const srv of [...(Array.isArray(primary) ? primary : []), ...(Array.isArray(secondary) ? secondary : [])]) {
        if (!srv || !srv.name) continue;
        const key = `${String(srv.provider || '').trim().toLowerCase()}::${String(srv.name || '').trim().toLowerCase()}::${String(srv.playbackType || '').toLowerCase()}::${String(srv.embedUrl || srv.streamUrl || srv.url || '').trim().toLowerCase()}`;
        if (seen.has(key)) continue;
        seen.add(key);
        merged.push(srv);
      }
      return merged;
    };

    const mergedSub = mergeServerLists(catRes.categories?.sub, extracted.sub);
    const mergedEnglishDub = mergeServerLists(catRes.categories?.englishDub, extracted.englishDub);
    const mergedHindiDub = mergeServerLists(catRes.categories?.hindiDub, extracted.hindiDub);
    const mergedKoreanDub = mergeServerLists(catRes.categories?.koreanDub, extracted.koreanDub);
    const mergedEmbed = mergeServerLists(catRes.categories?.embed, extracted.embed);
    const mergedHls = mergeServerLists(catRes.categories?.hls, extracted.hls);
    const mergedDownloads = Array.isArray(catRes.episodeDownloads) && catRes.episodeDownloads.length > 0
      ? catRes.episodeDownloads
      : extracted.downloads;

    const availableDubs = [];
    if (mergedSub.length > 0) availableDubs.push('sub');
    if (mergedEnglishDub.length > 0) availableDubs.push('english');
    if (mergedHindiDub.length > 0) availableDubs.push('hindi');
    if (mergedKoreanDub.length > 0) availableDubs.push('korean');

    return {
      ...catRes,
      categories: {
        sub: mergedSub,
        englishDub: mergedEnglishDub,
        hindiDub: mergedHindiDub,
        koreanDub: mergedKoreanDub,
        embed: mergedEmbed,
        hls: mergedHls,
      },
      episodeDownloads: mergedDownloads,
      hasSub: mergedSub.length > 0,
      hasEnglishDub: mergedEnglishDub.length > 0,
      hasHindiDub: Boolean(catRes.hasHindiDub || extracted.hasHindiDub || mergedHindiDub.length > 0),
      hasKoreanDub: Boolean(catRes.hasKoreanDub || extracted.hasKoreanDub || mergedKoreanDub.length > 0),
      hasEmbed: Boolean(catRes.hasEmbed || extracted.hasEmbed || mergedEmbed.length > 0),
      availableDubs: Array.isArray(catRes.availableDubs) && catRes.availableDubs.length > 0 ? catRes.availableDubs : availableDubs,
    };
  },

  async resolveEpisodeStream(showOrId, epNumber = 1, preferredLang = 'dub') {
    const id = typeof showOrId === 'string' ? showOrId : showOrId?.id;
    const title = typeof showOrId === 'object' ? showOrId?.title : '';
    const anilistId = typeof showOrId === 'object' ? (showOrId?.anilistId || showOrId?.al_id) : undefined;
    const malId = typeof showOrId === 'object' ? (showOrId?.malId || showOrId?.mal_id) : undefined;
    const ep = Math.max(1, Number(epNumber) || 1);

    // 1. If show already carries explicit episode servers or streamUrl, extract ALL servers & downloads first
    if (typeof showOrId === 'object' && Array.isArray(showOrId?.episodes)) {
      const epMatch = showOrId.episodes.find((e) => Number(e.number) === ep);
      if (epMatch?.streamUrl) {
        const extracted = extractNormalizedServers(epMatch, { type: preferredLang === 'sub' ? 'sub' : 'dub' });
        return {
          streamUrl: epMatch.streamUrl,
          embedUrl: epMatch.embedUrl || null,
          downloadUrl: epMatch.downloadUrl || extracted.downloads[0]?.url || null,
          downloads: extracted.downloads,
          playbackMode: epMatch.playbackType || 'hls',
          server: epMatch.server || showOrId.providerName || 'External API',
          language: epMatch.language || showOrId.language || 'Dub',
          subtitles: epMatch.subtitles || [],
          categories: {
            sub: extracted.sub,
            englishDub: extracted.englishDub,
            hindiDub: extracted.hindiDub,
            koreanDub: extracted.koreanDub,
            embed: extracted.embed,
            hls: extracted.hls,
          },
        };
      }
    }

    // 2. Otherwise query live AniVault categorized servers & resolve stream strictly within the requested language
    const catRes = await this.fetchEpisodeServers(showOrId, ep, preferredLang);
    if (!catRes?.categories) return null;

    const cats = catRes.categories;
    const prefLower = String(preferredLang || '').toLowerCase();
    const candidates =
      prefLower === 'hindi'
        ? [...(cats.hindiDub || []), ...(cats.embed || []).filter((s) => s.lang === 'hindi')]
        : prefLower === 'korean' || prefLower === 'kor' || prefLower === 'ko'
        ? [...(cats.koreanDub || []), ...(cats.embed || []).filter((s) => s.lang === 'korean')]
        : prefLower === 'sub' || prefLower === 'japanese'
        ? [...(cats.sub || []), ...(cats.embed || []).filter((s) => s.type === 'sub' || s.lang === 'japanese')]
        : [...(cats.englishDub || []), ...(cats.embed || []).filter((s) => s.type === 'dub' && s.lang === 'english')];

    for (const srv of candidates) {
      const res = await fetchJsonWithTimeout(
        '/api/anivault/resolve-server',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            id,
            anilistId,
            malId,
            serverId: srv.id,
            provider: srv.provider,
            category: srv.category,
            lang: srv.lang,
            title,
            ep,
            type: srv.type === 'sub' ? 'sub' : 'dub',
            embedUrl: srv.embedUrl,
            downloadUrl: srv.downloadUrl,
          }),
        },
        11000
      );
      if (res?.success && res?.data?.streamUrl) {
        if (res.data.episode !== undefined && Number(res.data.episode) !== ep) continue;
        if (anilistId && res.data.anilistId && Number(res.data.anilistId) !== Number(anilistId)) continue;
        return {
          streamUrl: res.data.streamUrl,
          embedUrl: res.data.embedUrl || srv.embedUrl || null,
          downloadUrl: res.data.downloadUrl || srv.downloadUrl || catRes.episodeDownloads?.[0]?.url || null,
          downloads: res.data.downloads || srv.downloads || catRes.episodeDownloads || [],
          playbackMode: res.data.playbackMode || srv.playbackType || 'hls',
          server: res.data.serverName || srv.name,
          language: res.data.detectedLanguage || srv.lang,
          subtitles: res.data.subtitles || [],
          categories: cats,
          episodeDownloads: catRes.episodeDownloads || [],
        };
      }
    }

    return null;
  },
};

/**
 * Factory helper to wrap ANY future REST JSON API into a compatible provider adapter.
 * Expected JSON shapes supported automatically: array, { data: [...] }, { items: [...] }, { results: [...] }, { animes: [...] }.
 */
export function createRestJsonProviderAdapter({
  id,
  name,
  baseUrl,
  catalogPath = '/anime',
  searchPath = '/search?q={query}',
  detailPath = '/anime/{id}',
  headers = {},
  priority = 10,
}) {
  const cleanBase = String(baseUrl || '').replace(/\/+$/, '');
  return {
    id,
    name,
    baseUrl: cleanBase,
    priority,

    async fetchCatalog({ query = '', type = 'ALL', network = '' } = {}) {
      const endpoint = query
        ? `${cleanBase}${searchPath.replace('{query}', encodeURIComponent(query))}`
        : `${cleanBase}${catalogPath}`;
      const json = await fetchJsonWithTimeout(endpoint, { headers }, 7000);
      if (!json) return [];
      const rawList = Array.isArray(json)
        ? json
        : Array.isArray(json.data)
        ? json.data
        : Array.isArray(json.items)
        ? json.items
        : Array.isArray(json.results)
        ? json.results
        : Array.isArray(json.animes)
        ? json.animes
        : [];

      let normalized = rawList.map((item) => normalizeShow(item, id, name)).filter(Boolean);

      if (network) {
        const targetNet = resolveNetworkId(network);
        if (targetNet) {
          normalized = normalized.filter((s) => s.network === targetNet || s.networks?.includes(targetNet));
        }
      }
      if (type && type !== 'ALL') {
        const targetType = type === 'MOVIES' || type === 'movie' ? 'movie' : 'series';
        normalized = normalized.filter((s) => s.type === targetType);
      }
      return normalized;
    },

    async fetchAnimeById(showId) {
      const endpoint = `${cleanBase}${detailPath.replace('{id}', encodeURIComponent(String(showId)))}`;
      const json = await fetchJsonWithTimeout(endpoint, { headers }, 7000);
      const raw = json?.data || json?.anime || json;
      return normalizeShow(raw, id, name);
    },

    async resolveEpisodeStream(showOrId, epNumber = 1) {
      if (typeof showOrId === 'object' && Array.isArray(showOrId?.episodes)) {
        const epMatch = showOrId.episodes.find((e) => Number(e.number) === Number(epNumber));
        if (epMatch?.streamUrl) {
          return {
            streamUrl: epMatch.streamUrl,
            playbackMode: epMatch.playbackType || 'hls',
            server: epMatch.server || name,
            language: epMatch.language || showOrId.language || 'Dub',
            subtitles: epMatch.subtitles || [],
          };
        }
      }
      const detail = await this.fetchAnimeById(typeof showOrId === 'string' ? showOrId : showOrId?.id);
      const epMatch = detail?.episodes?.find((e) => Number(e.number) === Number(epNumber));
      if (epMatch?.streamUrl) {
        return {
          streamUrl: epMatch.streamUrl,
          playbackMode: epMatch.playbackType || 'hls',
          server: epMatch.server || name,
          language: epMatch.language || detail.language || 'Dub',
          subtitles: epMatch.subtitles || [],
        };
      }
      return null;
    },
  };
}

// =============================================================================
// UNIFIED PROVIDER MANAGER & CACHE
// =============================================================================

const providersMap = new Map([[aniVaultProviderAdapter.id, aniVaultProviderAdapter]]);
let activeProviderId = aniVaultProviderAdapter.id;

const catalogCache = new Map();
const CATALOG_CACHE_TTL_MS = 120 * 1000;

export function registerAnimeProvider(adapter) {
  if (!adapter || !adapter.id || typeof adapter.fetchCatalog !== 'function') {
    throw new Error('Provider adapter must define an id and fetchCatalog() method.');
  }
  providersMap.set(adapter.id, adapter);
  catalogCache.clear();
  return adapter;
}

export function unregisterAnimeProvider(providerId) {
  if (providerId === 'anivault') return false;
  const removed = providersMap.delete(providerId);
  if (activeProviderId === providerId) {
    activeProviderId = 'anivault';
  }
  catalogCache.clear();
  return removed;
}

export function getRegisteredProviders() {
  return Array.from(providersMap.values()).sort((a, b) => Number(a.priority || 10) - Number(b.priority || 10));
}

export function setActiveProvider(providerId) {
  if (!providersMap.has(providerId)) {
    throw new Error(`Provider "${providerId}" is not registered.`);
  }
  activeProviderId = providerId;
  catalogCache.clear();
}

export function getActiveProviderId() {
  return activeProviderId;
}

export function getActiveProvider() {
  return providersMap.get(activeProviderId) || aniVaultProviderAdapter;
}

/**
 * Sync any external stream APIs registered dynamically via /api/anivault/external-apis.
 */
export async function syncExternalApiProviders() {
  const json = await fetchJsonWithTimeout('/api/anivault/external-apis', {}, 4500);
  if (json?.success && Array.isArray(json.data)) {
    for (const ext of json.data) {
      if (ext?.enabled && ext?.id && ext?.baseUrl && !providersMap.has(`ext-catalog:${ext.id}`)) {
        registerAnimeProvider(
          createRestJsonProviderAdapter({
            id: `ext-catalog:${ext.id}`,
            name: ext.name || ext.id,
            baseUrl: ext.baseUrl,
            priority: Number(ext.priority || 15),
          })
        );
      }
    }
  }
  return getRegisteredProviders();
}

/**
 * Fetch normalized catalog items from active provider (with automatic fallback across registered providers).
 */
export async function fetchCatalog({ network = '', type = 'ALL', query = '', page = 1, perPage = 50 } = {}) {
  const cacheKey = `${activeProviderId}::${network}::${type}::${query}::${page}`;
  const cached = catalogCache.get(cacheKey);
  if (cached && Date.now() < cached.expiresAt) {
    return cached.payload;
  }

  const orderedProviders = [
    getActiveProvider(),
    ...getRegisteredProviders().filter((p) => p.id !== activeProviderId),
  ];

  const mergedByKey = new Map();
  let usedProvider = getActiveProvider();
  let hasMore = false;
  let totalCount = 0;

  for (const provider of orderedProviders) {
    try {
      const items = await provider.fetchCatalog({ network, type, query, page, perPage });
      if (Array.isArray(items) && items.length > 0) {
        if (mergedByKey.size === 0) usedProvider = provider;
        if (items.hasMore) hasMore = true;
        if (items.totalCount) totalCount = Math.max(totalCount, items.totalCount);
        for (const item of items) {
          const key = `${item.id.toLowerCase()}::${item.title.toLowerCase().replace(/[^a-z0-9]/g, '')}`;
          if (!mergedByKey.has(key)) {
            mergedByKey.set(key, item);
          }
        }
        // When active primary provider already delivered results and no secondary query aggregation is needed, stop fast
        if (provider.id === activeProviderId && mergedByKey.size > 0) {
          break;
        }
      }
    } catch (_) {}
  }

  const finalItems = Array.from(mergedByKey.values());
  const payload = {
    items: finalItems,
    providerId: usedProvider.id,
    providerName: usedProvider.name,
    hasMore,
    page,
    total: totalCount || finalItems.length,
  };
  catalogCache.set(cacheKey, { payload, expiresAt: Date.now() + CATALOG_CACHE_TTL_MS });
  return payload;
}

/**
 * Fetch and filter shows for a dedicated Network page (`ALL`, `MOVIES`, `SERIES`).
 */
export async function fetchByNetwork(networkId, filterType = 'ALL', page = 1) {
  const canonicalNetwork = resolveNetworkId(networkId) || 'crunchyroll';
  const { items, providerId, providerName, hasMore, total } = await fetchCatalog({
    network: canonicalNetwork,
    type: filterType,
    page,
  });

  return {
    network: getNetworkById(canonicalNetwork),
    items,
    providerId,
    providerName,
    hasMore: Boolean(hasMore),
    page,
    total,
  };
}

/**
 * Fetch a single normalized anime show from the active provider (or fallback providers).
 */
export async function fetchAnimeById(id, titleHint = '') {
  const orderedProviders = [
    getActiveProvider(),
    ...getRegisteredProviders().filter((p) => p.id !== activeProviderId),
  ];
  for (const provider of orderedProviders) {
    if (typeof provider.fetchAnimeById === 'function') {
      try {
        const show = await provider.fetchAnimeById(id, titleHint);
        if (show) return show;
      } catch (_) {}
    }
  }
  return null;
}

/**
 * Universal episode stream resolution across active & fallback providers.
 */
export async function resolveEpisodeStream(showOrId, epNumber = 1, preferredLang = 'dub') {
  const providerId = typeof showOrId === 'object' ? showOrId?.providerId : activeProviderId;
  const preferredProvider = providersMap.get(providerId) || getActiveProvider();

  if (typeof preferredProvider.resolveEpisodeStream === 'function') {
    const res = await preferredProvider.resolveEpisodeStream(showOrId, epNumber, preferredLang);
    if (res?.streamUrl) return res;
  }

  for (const provider of getRegisteredProviders()) {
    if (provider.id === preferredProvider.id || typeof provider.resolveEpisodeStream !== 'function') continue;
    try {
      const res = await provider.resolveEpisodeStream(showOrId, epNumber, preferredLang);
      if (res?.streamUrl) return res;
    } catch (_) {}
  }

  return null;
}

export async function fetchEpisodeServers(showOrId, epNumber = 1, preferredLang = 'dub') {
  const active = getActiveProvider();
  if (typeof active.fetchEpisodeServers === 'function') {
    const res = await active.fetchEpisodeServers(showOrId, epNumber, preferredLang);
    if (res) return res;
  }
  return aniVaultProviderAdapter.fetchEpisodeServers(showOrId, epNumber, preferredLang);
}

const animeProvider = {
  NETWORKS,
  getNetworks,
  getNetworkById,
  resolveNetworkId,
  detectNetwork,
  detectHindiAvailability,
  extractNormalizedServers,
  normalizeMediaType,
  normalizeEpisode,
  normalizeShow,
  registerAnimeProvider,
  unregisterAnimeProvider,
  getRegisteredProviders,
  setActiveProvider,
  getActiveProviderId,
  getActiveProvider,
  createRestJsonProviderAdapter,
  syncExternalApiProviders,
  fetchCatalog,
  fetchByNetwork,
  fetchAnimeById,
  fetchEpisodeServers,
  resolveEpisodeStream,
};

export default animeProvider;
