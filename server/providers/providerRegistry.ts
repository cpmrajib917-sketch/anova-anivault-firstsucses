import fs from 'fs';
import path from 'path';

export type ServerCategory = 'sub' | 'englishDub' | 'hindiDub' | 'koreanDub' | 'embed';

export interface ServerDownloadLink {
  label: string;
  url: string;
  quality?: string;
}

export interface ExternalStreamApiConfig {
  id: string;
  name: string;
  baseUrl: string;
  categories: ServerCategory[];
  enabled: boolean;
  priority?: number;
  sources?: string[]; // e.g., ['desidub', 'anikoto', 'megaplay', 'zokoanime'] for AniVault-compatible APIs
  headers?: Record<string, string>;
  createdAt?: number;
}

export interface NormalizedProviderServer {
  id: string;
  name: string;
  category: ServerCategory;
  provider: string;
  sourceApiId: string;
  sourceApiName: string;
  type: 'sub' | 'dub';
  lang: 'japanese' | 'english' | 'hindi' | 'korean';
  playbackType: 'hls' | 'iframe' | 'mp4';
  isAv?: boolean;
  status: 'active' | 'ready' | 'loading' | 'error';
  tag?: string;
  directStreamUrl?: string;
  directReferer?: string;
  embedUrl?: string | null;
  downloadUrl?: string | null;
  downloads?: ServerDownloadLink[];
  rawServerId?: string;
  rawProvider?: string;
}

export interface ProviderLookupContext {
  id?: string;
  anilistId?: number | null;
  malId?: number | null;
  title?: string;
  titles?: string[];
  ep: number;
  isMovie?: boolean;
}

export interface ResolvedProviderStream {
  streamUrl: string;
  m3u8?: string | null;
  mp4?: string | null;
  embedUrl?: string | null;
  downloadUrl?: string | null;
  downloads?: ServerDownloadLink[];
  playbackMode: 'hls' | 'iframe' | 'mp4';
  serverName: string;
  provider: string;
  subtitles: Array<{ url: string; lang: string; label?: string }>;
  intro?: { start: number; end: number } | null;
  outro?: { start: number; end: number } | null;
  detectedLanguage: 'japanese' | 'english' | 'hindi' | 'korean';
  episode?: number;
  anilistId?: number | null;
  malId?: number | null;
}

const REGISTRY_FILE = path.resolve(process.cwd(), '.anova-external-apis.json');

interface DiscoveredCacheEntry {
  servers: NormalizedProviderServer[];
  expiresAt: number;
}

const discoveredServerCache = new Map<string, DiscoveredCacheEntry>();

function isValidHttpUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function normalizeStrictCategory(rawLang?: string, rawCategory?: string, rawName?: string): {
  category: ServerCategory;
  lang: 'japanese' | 'english' | 'hindi' | 'korean';
  type: 'sub' | 'dub';
} | null {
  const cat = String(rawCategory || '').trim().toLowerCase();
  const lang = String(rawLang || '').trim().toLowerCase();
  const name = String(rawName || '').trim().toLowerCase();
  const combined = `${cat} ${lang} ${name}`;

  // Reject any multi-audio / non-supported Indian regional languages strictly
  if (
    cat === 'multidub' ||
    cat === 'multi-dub' ||
    /\b(tamil|tam|telugu|tel|kannada|kan|malayalam|mal|bengali|ben|marathi|mar|multi-audio|multiaudio)\b/i.test(combined)
  ) {
    return null;
  }

  if (
    cat === 'hindidub' ||
    cat === 'hindi' ||
    /\b(hindi|hin|hi|desidub)\b/i.test(lang) ||
    /\bhindi\b/i.test(name)
  ) {
    return { category: 'hindiDub', lang: 'hindi', type: 'dub' };
  }

  if (
    cat === 'koreandub' ||
    cat === 'korean' ||
    /\b(korean|kor|ko)\b/i.test(lang) ||
    /\bkorean\b/i.test(name)
  ) {
    return { category: 'koreanDub', lang: 'korean', type: 'dub' };
  }

  if (
    cat === 'englishdub' ||
    cat === 'engdub' ||
    cat === 'dub' ||
    /\b(english|eng|en)\b/i.test(lang) ||
    /\benglish\b/i.test(name)
  ) {
    return { category: 'englishDub', lang: 'english', type: 'dub' };
  }

  if (
    cat === 'embed' ||
    cat === 'embeds' ||
    cat === 'iframe' ||
    name.includes('babastream')
  ) {
    const inferredLang: 'japanese' | 'english' | 'hindi' | 'korean' =
      /\bhindi\b/i.test(lang) || /\bhindi\b/i.test(name)
        ? 'hindi'
        : /\b(kor|ko|korean)\b/i.test(lang) || /\bkorean\b/i.test(name)
        ? 'korean'
        : /\b(jp|jpn|japanese|sub)\b/i.test(lang)
        ? 'japanese'
        : 'english';
    return {
      category: 'embed',
      lang: inferredLang,
      type: inferredLang === 'japanese' ? 'sub' : 'dub',
    };
  }

  if (
    cat === 'sub' ||
    cat === 'hls' ||
    /\b(japanese|jpn|ja|jp|sub)\b/i.test(lang)
  ) {
    return { category: 'sub', lang: 'japanese', type: 'sub' };
  }

  return null;
}

function externalPayloadMatchesContext(
  payload: any,
  expected: { anilistId?: number | null; malId?: number | null; ep: number }
): boolean {
  if (!payload || typeof payload !== 'object') return true;
  const pEp = payload.episode ?? payload.ep;
  if (pEp !== undefined && pEp !== null && pEp !== '') {
    const numEp = Number(pEp);
    if (Number.isFinite(numEp) && numEp > 0 && numEp !== expected.ep) {
      return false;
    }
  }
  const pAl = payload.anilistId !== undefined && payload.anilistId !== null ? Number(payload.anilistId) : null;
  if (expected.anilistId && pAl && Number.isFinite(pAl) && pAl !== expected.anilistId) {
    return false;
  }
  const pMal = payload.malId !== undefined && payload.malId !== null ? Number(payload.malId) : null;
  if (expected.malId && pMal && Number.isFinite(pMal) && pMal !== expected.malId) {
    return false;
  }
  return true;
}

function parseEnvExternalApis(): ExternalStreamApiConfig[] {
  const rawJson = (process.env.EXTERNAL_STREAM_APIS || '').trim();
  const rawUrls = (process.env.EXTRA_DUB_API_URLS || '').trim();
  const result: ExternalStreamApiConfig[] = [];

  if (rawJson) {
    try {
      const parsed = JSON.parse(rawJson);
      if (Array.isArray(parsed)) {
        for (const item of parsed) {
          if (item && typeof item.baseUrl === 'string' && isValidHttpUrl(item.baseUrl)) {
            result.push({
              id: String(item.id || `ext-${result.length + 1}`).replace(/[^a-zA-Z0-9_-]/g, '-'),
              name: String(item.name || `External API ${result.length + 1}`),
              baseUrl: item.baseUrl.replace(/\/+$/, ''),
              categories: Array.isArray(item.categories) && item.categories.length > 0
                ? item.categories
                : ['sub', 'englishDub', 'hindiDub'],
              enabled: item.enabled !== false,
              priority: Number(item.priority || 10),
              sources: Array.isArray(item.sources) ? item.sources : undefined,
              headers: item.headers && typeof item.headers === 'object' ? item.headers : undefined,
            });
          }
        }
      }
    } catch {
      // Fallback: treat EXTERNAL_STREAM_APIS as comma-separated URLs
      for (const u of rawJson.split(',').map((s) => s.trim()).filter(Boolean)) {
        if (isValidHttpUrl(u)) {
          result.push({
            id: `ext-${result.length + 1}`,
            name: new URL(u).hostname,
            baseUrl: u.replace(/\/+$/, ''),
            categories: ['sub', 'englishDub', 'hindiDub'],
            enabled: true,
            priority: 10,
          });
        }
      }
    }
  }

  if (rawUrls) {
    for (const u of rawUrls.split(',').map((s) => s.trim()).filter(Boolean)) {
      if (isValidHttpUrl(u)) {
        const cleanBase = u.replace(/\/+$/, '');
        if (!result.some((r) => r.baseUrl === cleanBase)) {
          result.push({
            id: `ext-${result.length + 1}`,
            name: new URL(cleanBase).hostname,
            baseUrl: cleanBase,
            categories: ['sub', 'englishDub', 'hindiDub'],
            enabled: true,
            priority: 10,
          });
        }
      }
    }
  }

  return result;
}

function readStoredExternalApis(): ExternalStreamApiConfig[] {
  try {
    if (!fs.existsSync(REGISTRY_FILE)) return [];
    const text = fs.readFileSync(REGISTRY_FILE, 'utf8');
    const parsed = JSON.parse(text);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (x: any) => x && typeof x.id === 'string' && typeof x.baseUrl === 'string' && isValidHttpUrl(x.baseUrl)
    );
  } catch {
    return [];
  }
}

function writeStoredExternalApis(list: ExternalStreamApiConfig[]): void {
  fs.writeFileSync(REGISTRY_FILE, JSON.stringify(list, null, 2), 'utf8');
}

export function listExternalStreamApis(): ExternalStreamApiConfig[] {
  const fromEnv = parseEnvExternalApis();
  const fromFile = readStoredExternalApis();
  const merged = new Map<string, ExternalStreamApiConfig>();

  for (const cfg of [...fromEnv, ...fromFile]) {
    merged.set(cfg.id, {
      ...cfg,
      baseUrl: cfg.baseUrl.replace(/\/+$/, ''),
      categories: Array.isArray(cfg.categories) && cfg.categories.length > 0
        ? cfg.categories
        : ['sub', 'englishDub', 'hindiDub'],
      enabled: cfg.enabled !== false,
    });
  }

  return Array.from(merged.values()).sort((a, b) => Number(a.priority || 10) - Number(b.priority || 10));
}

export function registerExternalStreamApi(input: {
  id?: string;
  name: string;
  baseUrl: string;
  categories?: ServerCategory[];
  sources?: string[];
  headers?: Record<string, string>;
  enabled?: boolean;
  priority?: number;
}): ExternalStreamApiConfig {
  const baseUrl = String(input.baseUrl || '').trim().replace(/\/+$/, '');
  if (!isValidHttpUrl(baseUrl)) {
    throw new Error('baseUrl must be a valid http(s) URL');
  }
  const cleanId = String(input.id || input.name || new URL(baseUrl).hostname)
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '') || `api-${Date.now()}`;

  const allowedCats: ServerCategory[] = ['sub', 'englishDub', 'hindiDub', 'koreanDub', 'embed'];
  const cats = Array.isArray(input.categories)
    ? input.categories.filter((c): c is ServerCategory => allowedCats.includes(c))
    : allowedCats;

  const entry: ExternalStreamApiConfig = {
    id: cleanId,
    name: String(input.name || cleanId).trim().slice(0, 60),
    baseUrl,
    categories: cats.length > 0 ? cats : allowedCats,
    sources: Array.isArray(input.sources) ? input.sources.map((s) => String(s).trim()).filter(Boolean) : undefined,
    headers: input.headers && typeof input.headers === 'object' ? input.headers : undefined,
    enabled: input.enabled !== false,
    priority: Number.isFinite(input.priority) ? Number(input.priority) : 5,
    createdAt: Date.now(),
  };

  const existing = readStoredExternalApis().filter((item) => item.id !== entry.id);
  existing.push(entry);
  writeStoredExternalApis(existing);
  return entry;
}

export function removeExternalStreamApi(id: string): boolean {
  const cleanId = String(id || '').trim();
  const existing = readStoredExternalApis();
  const next = existing.filter((item) => item.id !== cleanId);
  if (next.length === existing.length) return false;
  writeStoredExternalApis(next);
  return true;
}

function buildHlsProxyPath(rawUrl: string, referer?: string, preferLang?: string): string {
  const params = new URLSearchParams({ url: rawUrl });
  if (referer) params.set('ref', referer);
  if (preferLang) params.set('preferLang', preferLang);
  return `/api/anivault/proxy/hls?${params.toString()}`;
}

async function fetchJsonSafe(
  url: string,
  headers?: Record<string, string>,
  timeoutMs: number = 6500
): Promise<{ ok: boolean; status: number; data: any }> {
  try {
    const res = await fetch(url, {
      headers: {
        Accept: 'application/json',
        'User-Agent': 'AnOvA-Provider-Bridge/1.0',
        ...(headers || {}),
      },
      signal: AbortSignal.timeout(timeoutMs),
    });
    const data = await res.json().catch(() => null);
    return { ok: res.ok, status: res.status, data };
  } catch {
    return { ok: false, status: 0, data: null };
  }
}

function collectDownloadsFromPayload(raw: any, baseUrl: string = ''): ServerDownloadLink[] {
  const results: ServerDownloadLink[] = [];
  const seen = new Set<string>();
  const addLink = (label: string, rawUrl: any, quality?: string) => {
    if (typeof rawUrl !== 'string') return;
    let url = rawUrl.trim();
    if (!url) return;
    if (url.startsWith('/') && baseUrl) url = `${baseUrl}${url}`;
    if (!isValidHttpUrl(url) || seen.has(url.toLowerCase())) return;
    seen.add(url.toLowerCase());
    results.push({ label: label || 'Download', url, quality });
  };

  const walk = (node: any, keyHint: string = '', depth: number = 0) => {
    if (!node || depth > 5) return;
    if (typeof node === 'string') {
      if (keyHint.toLowerCase().includes('download')) addLink('Download', node);
      return;
    }
    if (Array.isArray(node)) {
      for (const item of node) walk(item, keyHint, depth + 1);
      return;
    }
    if (typeof node === 'object') {
      if (typeof node.downloadUrl === 'string') addLink(node.label || node.name || 'Download', node.downloadUrl, node.quality);
      if (typeof node.download_url === 'string') addLink(node.label || node.name || 'Download', node.download_url, node.quality);
      if (typeof node.download === 'string') addLink(node.label || node.name || 'Download', node.download, node.quality);
      if (typeof node.url === 'string' && keyHint.toLowerCase().includes('download')) {
        addLink(node.label || node.name || node.quality || 'Download', node.url, node.quality);
      }
      for (const [k, v] of Object.entries(node)) {
        const kLow = k.toLowerCase();
        if (kLow === 'download' || kLow === 'downloads' || kLow === 'downloadlinks' || kLow === 'links') {
          walk(v, 'download', depth + 1);
        }
      }
    }
  };
  walk(raw);
  return results;
}

function pushNormalizedServer(
  bucket: NormalizedProviderServer[],
  api: ExternalStreamApiConfig,
  raw: any,
  forcedCategory?: ServerCategory
) {
  if (!raw || typeof raw !== 'object') return;
  const rawName = String(raw.name || raw.serverName || raw.label || raw.server || '').trim();
  if (!rawName) return;

  const isExplicitEmbed =
    forcedCategory === 'embed' ||
    String(raw.category || '').toLowerCase() === 'embed' ||
    rawName.toLowerCase().includes('babastream') ||
    (raw.playbackType === 'iframe' && !String(raw.category || '').toLowerCase().includes('hindi'));

  const norm = forcedCategory
    ? {
        category: forcedCategory,
        lang: (forcedCategory === 'hindiDub'
          ? 'hindi'
          : forcedCategory === 'koreanDub'
          ? 'korean'
          : forcedCategory === 'englishDub'
          ? 'english'
          : forcedCategory === 'sub'
          ? 'japanese'
          : (String(raw.lang || '').toLowerCase().includes('hindi')
              ? 'hindi'
              : /\b(kor|ko|korean)\b/i.test(String(raw.lang || ''))
              ? 'korean'
              : String(raw.type || '').toLowerCase() === 'sub'
              ? 'japanese'
              : 'english')) as 'japanese' | 'english' | 'hindi' | 'korean',
        type: (forcedCategory === 'sub' ? 'sub' : String(raw.type || '').toLowerCase() === 'sub' ? 'sub' : 'dub') as 'sub' | 'dub',
      }
    : isExplicitEmbed
    ? {
        category: 'embed' as ServerCategory,
        lang: (String(raw.lang || '').toLowerCase().includes('hindi')
          ? 'hindi'
          : /\b(kor|ko|korean)\b/i.test(String(raw.lang || ''))
          ? 'korean'
          : String(raw.type || '').toLowerCase() === 'sub'
          ? 'japanese'
          : 'english') as 'japanese' | 'english' | 'hindi' | 'korean',
        type: (String(raw.type || '').toLowerCase() === 'sub' ? 'sub' : 'dub') as 'sub' | 'dub',
      }
    : normalizeStrictCategory(raw.lang || raw.language, raw.category || raw.type, rawName);

  if (!norm) return;
  if (norm.category !== 'embed' && norm.category !== 'koreanDub' && !api.categories.includes(norm.category)) return;

  // For Hindi Dub entries discovered from generic lists, ensure regional non-Hindi languages never slip in
  if (norm.category === 'hindiDub' && /\b(tamil|telugu|kannada|malayalam|bengali|marathi)\b/i.test(rawName)) {
    return;
  }

  const rawSrvId = String(raw.id || raw.serverId || rawName).trim();
  const slug = rawSrvId.toLowerCase().replace(/[^a-z0-9_-]+/g, '-');
  const directUrl = raw.hlsProxyUrl || raw.streamUrl || raw.m3u8 || raw.embedUrl || raw.mp4ProxyUrl || raw.url || '';
  const playbackType: 'hls' | 'iframe' | 'mp4' =
    norm.category === 'embed' || raw.playbackType === 'iframe' || raw.playbackMode === 'iframe' || (!raw.m3u8 && !raw.hlsProxyUrl && Boolean(raw.embedUrl))
      ? 'iframe'
      : (raw.playbackType === 'mp4' || raw.playbackMode === 'mp4' ? 'mp4' : 'hls');

  const downloads = collectDownloadsFromPayload(raw, api.baseUrl);
  const primaryDownload = downloads[0]?.url || (typeof raw.downloadUrl === 'string' ? raw.downloadUrl : null);

  const item: NormalizedProviderServer = {
    id: `ext-${api.id}-${norm.category}-${slug}`,
    name: rawName,
    category: norm.category,
    provider: `ext:${api.id}:${String(raw.provider || raw.source || rawSrvId)}`,
    sourceApiId: api.id,
    sourceApiName: api.name,
    type: norm.type,
    lang: norm.lang,
    playbackType,
    isAv: true,
    status: 'ready',
    tag: raw.tag || (norm.category === 'embed' ? 'Embed' : api.name),
    directStreamUrl: typeof directUrl === 'string' && directUrl ? directUrl : undefined,
    directReferer: typeof raw.referer === 'string' ? raw.referer : (typeof raw.embedUrl === 'string' ? raw.embedUrl : undefined),
    embedUrl: typeof raw.embedUrl === 'string' ? raw.embedUrl : (playbackType === 'iframe' && typeof directUrl === 'string' ? directUrl : null),
    downloadUrl: primaryDownload,
    downloads: downloads.length > 0 ? downloads : undefined,
    rawServerId: rawSrvId,
    rawProvider: String(raw.provider || raw.source || ''),
  };

  // Deduplicate only true exact duplicates (same category, playbackType, id/name, and direct URL)
  const isExactDup = bucket.some(
    (b) =>
      b.category === item.category &&
      b.playbackType === item.playbackType &&
      b.name.toLowerCase() === item.name.toLowerCase() &&
      String(b.directStreamUrl || '').toLowerCase() === String(item.directStreamUrl || '').toLowerCase()
  );
  if (!isExactDup) {
    bucket.push(item);
  }
}

function collectServersRecursively(
  node: any,
  api: ExternalStreamApiConfig,
  bucket: NormalizedProviderServer[],
  hintCategory?: ServerCategory,
  depth: number = 0
): void {
  if (!node || depth > 6) return;
  if (Array.isArray(node)) {
    for (const item of node) {
      collectServersRecursively(item, api, bucket, hintCategory, depth + 1);
    }
    return;
  }
  if (typeof node !== 'object') return;

  // Check if object itself represents a playable server entry
  if (
    typeof node.name === 'string' ||
    typeof node.serverName === 'string' ||
    typeof node.server === 'string' ||
    typeof node.streamUrl === 'string' ||
    typeof node.embedUrl === 'string' ||
    typeof node.m3u8 === 'string' ||
    typeof node.hlsProxyUrl === 'string'
  ) {
    const inferred = {
      ...node,
      name: node.name || node.serverName || node.server || node.label || (hintCategory === 'embed' ? 'Embed Server' : undefined),
    };
    if (inferred.name) {
      pushNormalizedServer(bucket, api, inferred, hintCategory);
    }
  }

  const keyCategoryMap: Array<[RegExp, ServerCategory | undefined]> = [
    [/^(sub|japanese|jpn)$/i, 'sub'],
    [/^(englishdub|engdub|english|dub)$/i, 'englishDub'],
    [/^(hindidub|hindi|hin|desidub)$/i, 'hindiDub'],
    [/^(koreandub|korean|kor|ko)$/i, 'koreanDub'],
    [/^(embed|embeds|iframe|iframes)$/i, 'embed'],
    [/^(hls|servers|sources|streams|availableservers|links|data|categories|results|mirrors)$/i, hintCategory],
  ];

  for (const [k, v] of Object.entries(node)) {
    if (!v || typeof v !== 'object') continue;
    for (const [re, nextCat] of keyCategoryMap) {
      if (re.test(k)) {
        collectServersRecursively(v, api, bucket, nextCat, depth + 1);
        break;
      }
    }
  }
}

export async function discoverExternalApiServers(ctx: ProviderLookupContext): Promise<{
  sub: NormalizedProviderServer[];
  englishDub: NormalizedProviderServer[];
  hindiDub: NormalizedProviderServer[];
  koreanDub: NormalizedProviderServer[];
  embed: NormalizedProviderServer[];
}> {
  const apis = listExternalStreamApis().filter((a) => a.enabled);
  const sub: NormalizedProviderServer[] = [];
  const englishDub: NormalizedProviderServer[] = [];
  const hindiDub: NormalizedProviderServer[] = [];
  const koreanDub: NormalizedProviderServer[] = [];
  const embed: NormalizedProviderServer[] = [];

  if (apis.length === 0) {
    return { sub, englishDub, hindiDub, koreanDub, embed };
  }

  const ep = Math.max(1, Number(ctx.ep) || 1);
  const queryParams = new URLSearchParams();
  if (ctx.id) queryParams.set('id', String(ctx.id));
  if (ctx.anilistId) queryParams.set('anilistId', String(ctx.anilistId));
  if (ctx.malId) queryParams.set('malId', String(ctx.malId));
  if (ctx.title) queryParams.set('title', ctx.title);
  queryParams.set('ep', String(ep));

  await Promise.all(
    apis.map(async (api) => {
      const apiServers: NormalizedProviderServer[] = [];

      // Strategy A: AnOvA / AniVault-categorized endpoint (/api/categorized-servers or /api/anivault/categorized-servers)
      const catUrls = [
        `${api.baseUrl}/api/categorized-servers?${queryParams.toString()}`,
        `${api.baseUrl}/api/anivault/categorized-servers?${queryParams.toString()}`,
      ];

      let matchedCategorized = false;
      for (const url of catUrls) {
        const res = await fetchJsonSafe(url, api.headers, 7500);
        const cats = res.data?.categories || res.data?.data?.categories;
        if (
          res.ok &&
          cats &&
          typeof cats === 'object' &&
          externalPayloadMatchesContext(res.data, { anilistId: ctx.anilistId, malId: ctx.malId, ep })
        ) {
          matchedCategorized = true;
          collectServersRecursively(cats, api, apiServers);
          break;
        }
      }

      // Strategy B: Railway AniVault /api/servers endpoint across specified or default dub/sub sources
      if (!matchedCategorized && (ctx.anilistId || ctx.malId)) {
        const idQuery = ctx.anilistId ? `anilistId=${ctx.anilistId}` : `malId=${ctx.malId}`;
        const sourcesToProbe = api.sources && api.sources.length > 0 ? api.sources : ['desidub', 'anikoto', 'megaplay', 'animeheaven'];

        await Promise.all(
          sourcesToProbe.map(async (src) => {
            const isHindiSrc = src.toLowerCase().includes('desi') || src.toLowerCase().includes('hindi');
            const typesToFetch: Array<{ qType: 'sub' | 'dub'; cat: ServerCategory }> = isHindiSrc
              ? [{ qType: 'dub', cat: 'hindiDub' }]
              : [
                  ...(api.categories.includes('sub') ? [{ qType: 'sub' as const, cat: 'sub' as const }] : []),
                  ...(api.categories.includes('englishDub') ? [{ qType: 'dub' as const, cat: 'englishDub' as const }] : []),
                ];

            await Promise.all(
              typesToFetch.map(async ({ qType, cat }) => {
                const sUrl = `${api.baseUrl}/api/servers?${idQuery}&ep=${ep}&type=${qType}&source=${encodeURIComponent(src)}`;
                const sRes = await fetchJsonSafe(sUrl, api.headers, 7500);
                if (
                  sRes.ok &&
                  sRes.data &&
                  externalPayloadMatchesContext(sRes.data, { anilistId: ctx.anilistId, malId: ctx.malId, ep })
                ) {
                  collectServersRecursively(sRes.data, api, apiServers, cat);
                }
              })
            );
          })
        );
      }

      // Strategy C: Generic /servers endpoint (custom JSON APIs returning unified or nested server shapes)
      if (!matchedCategorized && apiServers.length === 0) {
        const genericRes = await fetchJsonSafe(`${api.baseUrl}/servers?${queryParams.toString()}`, api.headers, 7500);
        if (
          genericRes.ok &&
          genericRes.data &&
          externalPayloadMatchesContext(genericRes.data, { anilistId: ctx.anilistId, malId: ctx.malId, ep })
        ) {
          collectServersRecursively(genericRes.data, api, apiServers);
        }
      }

      if (apiServers.length > 0) {
        const cacheKey = `${api.id}:${ctx.anilistId || ctx.malId || ctx.title || ctx.id}:${ep}`;
        discoveredServerCache.set(cacheKey, {
          servers: apiServers,
          expiresAt: Date.now() + 180 * 1000,
        });
      }

      for (const s of apiServers) {
        if (s.category === 'sub') sub.push(s);
        else if (s.category === 'englishDub') englishDub.push(s);
        else if (s.category === 'hindiDub') hindiDub.push(s);
        else if (s.category === 'koreanDub') koreanDub.push(s);
        else if (s.category === 'embed') embed.push(s);
      }
    })
  );

  return { sub, englishDub, hindiDub, koreanDub, embed };
}

export async function resolveExternalApiServer(params: {
  provider: string;
  serverId?: string;
  category: string;
  lang?: string;
  anilistId?: number | null;
  malId?: number | null;
  title?: string;
  ep: number;
}): Promise<ResolvedProviderStream | { unavailable: true; error: string } | null> {
  // Provider format: ext:{apiId}:{innerProviderOrSource}
  if (!params.provider.startsWith('ext:')) return null;
  const parts = params.provider.split(':');
  const apiId = parts[1];
  const innerProv = parts.slice(2).join(':');

  const api = listExternalStreamApis().find((a) => a.id === apiId && a.enabled);
  if (!api) {
    return { unavailable: true, error: `External provider "${apiId}" is not configured or disabled.` };
  }

  const ep = Math.max(1, Number(params.ep) || 1);
  const norm = normalizeStrictCategory(params.lang, params.category);
  const preferLang = norm?.lang || (
    params.category === 'hindiDub'
      ? 'hindi'
      : params.category === 'koreanDub'
      ? 'korean'
      : params.category === 'englishDub'
      ? 'english'
      : 'japanese'
  );
  const typeMode = norm?.type || (params.category === 'sub' ? 'sub' : 'dub');

  // Check cached discovery entry in case external API already supplied a direct stream URL
  const cacheKey = `${api.id}:${params.anilistId || params.malId || params.title || ''}:${ep}`;
  const cachedDisc = discoveredServerCache.get(cacheKey);
  const cachedSrv = cachedDisc && Date.now() < cachedDisc.expiresAt
    ? cachedDisc.servers.find((s) => s.id === params.serverId || s.provider === params.provider)
    : undefined;

  if (cachedSrv?.directStreamUrl) {
    const rawUrl = cachedSrv.directStreamUrl.startsWith('/')
      ? `${api.baseUrl}${cachedSrv.directStreamUrl}`
      : cachedSrv.directStreamUrl;
    const isHls = cachedSrv.playbackType === 'hls' || rawUrl.includes('.m3u8');
    return {
      streamUrl: isHls && !rawUrl.includes('/api/anivault/proxy/hls')
        ? buildHlsProxyPath(rawUrl, cachedSrv.directReferer, preferLang)
        : rawUrl,
      m3u8: isHls ? rawUrl : null,
      embedUrl: cachedSrv.playbackType === 'iframe' ? rawUrl : (cachedSrv.embedUrl || null),
      downloadUrl: cachedSrv.downloadUrl || null,
      downloads: cachedSrv.downloads || undefined,
      playbackMode: cachedSrv.playbackType,
      serverName: cachedSrv.name,
      provider: params.provider,
      subtitles: [],
      detectedLanguage: preferLang,
      episode: ep,
      anilistId: params.anilistId ?? null,
      malId: params.malId ?? null,
    };
  }

  // 1. Try POST /api/resolve-server or /api/anivault/resolve-server if external API supports AniVault/AnOvA protocol
  for (const resolvePath of ['/api/resolve-server', '/api/anivault/resolve-server']) {
    try {
      const r = await fetch(`${api.baseUrl}${resolvePath}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          ...(api.headers || {}),
        },
        body: JSON.stringify({
          serverId: cachedSrv?.rawServerId || params.serverId,
          provider: cachedSrv?.rawProvider || innerProv,
          category: params.category,
          lang: preferLang,
          title: params.title,
          malId: params.malId,
          anilistId: params.anilistId,
          ep,
          type: typeMode,
        }),
        signal: AbortSignal.timeout(9000),
      });
      if (r.ok) {
        const json: any = await r.json().catch(() => null);
        const d = json?.data || json;
        if (
          d &&
          externalPayloadMatchesContext(d, { anilistId: params.anilistId, malId: params.malId, ep }) &&
          (d.streamUrl || d.hlsProxyUrl || d.m3u8 || d.embedUrl || d.mp4ProxyUrl)
        ) {
          let url = d.streamUrl || d.hlsProxyUrl || d.m3u8 || d.mp4ProxyUrl || d.embedUrl;
          if (typeof url === 'string' && url.startsWith('/')) {
            url = `${api.baseUrl}${url}`;
          }
          const mode: 'hls' | 'iframe' | 'mp4' =
            d.playbackMode === 'iframe' ? 'iframe' : d.playbackMode === 'mp4' ? 'mp4' : 'hls';
          const finalUrl = mode === 'hls' && typeof url === 'string' && !url.includes('/api/anivault/proxy/hls')
            ? buildHlsProxyPath(url, d.embedUrl || undefined, preferLang)
            : url;
          const downloads = collectDownloadsFromPayload(d, api.baseUrl);
          return {
            streamUrl: finalUrl,
            m3u8: d.m3u8 || null,
            embedUrl: d.embedUrl || null,
            downloadUrl: downloads[0]?.url || d.downloadUrl || cachedSrv?.downloadUrl || null,
            downloads: downloads.length > 0 ? downloads : cachedSrv?.downloads,
            playbackMode: mode,
            serverName: d.serverName || cachedSrv?.name || innerProv,
            provider: params.provider,
            subtitles: Array.isArray(d.subtitles) ? d.subtitles : [],
            intro: d.intro || null,
            outro: d.outro || null,
            detectedLanguage: preferLang,
            episode: ep,
            anilistId: params.anilistId ?? null,
            malId: params.malId ?? null,
          };
        }
      }
    } catch {
      // Fall through to /api/watch
    }
  }

  // 2. Try Railway-style /api/watch
  if (params.anilistId || params.malId) {
    const idParam = params.anilistId ? `anilistId=${params.anilistId}` : `malId=${params.malId}`;
    const sourceName = cachedSrv?.rawProvider || innerProv.split(':')[0] || 'desidub';
    const srvName = cachedSrv?.name || '';
    const watchUrl = `${api.baseUrl}/api/watch?${idParam}&ep=${ep}&type=${typeMode}&source=${encodeURIComponent(sourceName)}${srvName ? `&server=${encodeURIComponent(srvName)}` : ''}`;
    const res = await fetchJsonSafe(watchUrl, api.headers, 9000);
    if (res.ok && res.data && externalPayloadMatchesContext(res.data, { anilistId: params.anilistId, malId: params.malId, ep })) {
      const d = res.data;
      const rawCandidate = d.hlsProxyUrl || d.mp4ProxyUrl || d.streamUrl || d.m3u8 || d.embedUrl;
      if (rawCandidate) {
        let absUrl = String(rawCandidate);
        if (absUrl.startsWith('/')) absUrl = `${api.baseUrl}${absUrl}`;
        const mode: 'hls' | 'iframe' | 'mp4' =
          d.playbackMode || (d.hlsProxyUrl || d.m3u8 ? 'hls' : d.mp4ProxyUrl ? 'mp4' : 'iframe');
        const finalUrl = mode === 'hls'
          ? buildHlsProxyPath(absUrl, d.embedUrl || undefined, preferLang)
          : absUrl;
        const downloads = collectDownloadsFromPayload(d, api.baseUrl);
        return {
          streamUrl: finalUrl,
          m3u8: d.m3u8 || null,
          mp4: d.mp4ProxyUrl || d.mp4 || null,
          embedUrl: d.embedUrl || null,
          downloadUrl: downloads[0]?.url || d.downloadUrl || cachedSrv?.downloadUrl || null,
          downloads: downloads.length > 0 ? downloads : cachedSrv?.downloads,
          playbackMode: mode,
          serverName: d.server || srvName || api.name,
          provider: params.provider,
          subtitles: Array.isArray(d.subtitles) ? d.subtitles : [],
          intro: d.intro || null,
          outro: d.outro || null,
          detectedLanguage: preferLang,
          episode: ep,
          anilistId: params.anilistId ?? null,
          malId: params.malId ?? null,
        };
      }
    }
  }

  return {
    unavailable: true,
    error: `${cachedSrv?.name || api.name} could not resolve a playable ${preferLang} stream for Episode ${ep}.`,
  };
}
