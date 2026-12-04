
import { describeAudioUrl, qualityLabel } from '../flac.js';
import { searchCache, streamCache, probeCache } from '../cache.js';

const PREFIX = 'qb';
const UPSTREAM = process.env.QOBUZ_UPSTREAM_BASE_URL || 'https://soundfean-musics.onrender.com/a';
const SELF_HOSTED = process.env.QOBUZ_REST_API || '';

const UA = { Accept: 'application/json' };

const QUALITY_MAP = {
  LOSSLESS: 'HI_RES',
  HIGH: 'LOSSLESS',
  LOW: 'LOW',
};

function normaliseQuality(raw) {
  const q = String(raw || 'LOSSLESS').toUpperCase();
  if (q === 'HIGH' || q.includes('HIGH')) return 'HIGH';
  if (q === 'LOW' || q.includes('LOW')) return 'LOW';
  return 'LOSSLESS';
}

async function getJson(path, timeoutMs = 12000) {
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), timeoutMs);
  try {
    const res = await fetch(`${UPSTREAM}${path}`, { headers: UA, signal: ac.signal });
    if (!res.ok) return { error: `upstream ${res.status}` };
    return await res.json();
  } catch (err) {
    return { error: String(err?.message || err) };
  } finally {
    clearTimeout(timer);
  }
}

function trackFromUpstream(item) {
  const rawId = String(item?.id || '');
  const title = item?.title;
  if (!rawId || !title) return null;
  if (!/^\d+$/.test(rawId)) return null;

  const hires = /24[\s-]*bit/i.test(String(item?.audioQuality || ''));

  return {
    id: `${PREFIX}:${rawId}`,
    title,
    artist: item.artist || '',
    album: item.album || '',
    duration: Number(item.duration) || undefined,
    artworkURL: item.artworkURL || undefined,
    format: 'flac',
    audioQuality: hires ? 'HI_RES_LOSSLESS' : 'LOSSLESS',
    provider: 'Qobuz',
    _hiRes: hires,
  };
}

export async function search(query, quality) {
  const q = String(query || '').trim();
  if (!q) return { tracks: [], error: null };

  return searchCache.wrap(`qb:${normaliseQuality(quality)}:${q.toLowerCase()}`, async () => {
    const payload = await getJson(`/search?q=${encodeURIComponent(q)}&quality=LOSSLESS`);
    if (payload?.error) {
      return { tracks: [], error: payload.error };
    }

    const items = payload?.tracks || [];
    const tracks = [];
    const seen = new Set();

    for (const item of items) {
      const row = trackFromUpstream(item);
      if (!row) continue;
      const key = `${row.title.toLowerCase()}|${row.artist.toLowerCase()}|${row.duration || ''}`;
      if (seen.has(key)) continue;
      seen.add(key);
      tracks.push(stripInternal(row));
      if (tracks.length >= 25) break;
    }
    return { tracks, error: null };
  });
}

function stripInternal(row) {
  const { _hiRes, provider, ...rest } = row;
  return { ...rest, source: provider };
}

export async function resolve(id, quality) {
  const trackId = String(id).replace(/^qb:/, '');
  if (!/^\d+$/.test(trackId)) return null;

  const tier = normaliseQuality(quality);

  return streamCache.wrap(`qb:${trackId}:${tier}`, async () => {
    if (SELF_HOSTED) {
      return resolveSelfHosted(trackId, tier);
    }

    // LOSSLESS prefers Hi-Res, then falls back to CD-quality FLAC only. HIGH
    // requests CD FLAC. Never trust an upstream label: inspect the actual audio header.
    const requested = tier === 'LOSSLESS' ? ['HI_RES', 'LOSSLESS'] : [QUALITY_MAP[tier] || 'LOSSLESS'];
    for (const upstreamQuality of requested) {
      const payload = await getJson(`/stream/${encodeURIComponent(trackId)}?quality=${upstreamQuality}`);
      const url = payload?.url;
      if (payload?.error || !url || !/^https:\/\//i.test(url) || payload?.encrypted === true) continue;
      const described = await probeCache.wrap(url, () => describeAudioUrl(url));
      if (!described || described.error || described.codec !== 'flac' || !described.sampleRate || !described.bitDepth) continue;
      return {
        url: described.url,
        codec: 'flac',
        container: 'flac',
        manifest: 'none',
        mimeType: 'audio/flac',
        encrypted: false,
        sampleRate: described.sampleRate,
        bitDepth: described.bitDepth,
        ...(described.channels ? { channels: described.channels } : {}),
        ...(described.bitrate ? { bitrate: described.bitrate } : {}),
        format: 'flac',
        quality: qualityLabel(described),
        provider: 'Qobuz',
      };
    }
    return null;
  });
}

async function resolveSelfHosted(trackId, tier) {
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), 10000);
  try {
    const res = await fetch(`${SELF_HOSTED}/track/getStreamUrl?id=${encodeURIComponent(trackId)}&quality=${tier}`, {
      headers: { 'User-Agent': 'bitchord-hires-addon/1.0' },
      signal: ac.signal,
    });
    if (!res.ok) return null;
    const payload = await res.json();
    const url = payload?.url || payload?.data?.url;
    if (!url || !/^https:\/\//i.test(url)) return null;

    const described = await probeCache.wrap(url, () => describeAudioUrl(url));
    if (described.error || described.codec !== 'flac' || !described.sampleRate || !described.bitDepth) return null;
    return {
      url: described.url,
      codec: 'flac',
      container: 'flac',
      manifest: 'none',
      encrypted: false,
      ...(described.sampleRate ? { sampleRate: described.sampleRate } : {}),
      ...(described.bitDepth ? { bitDepth: described.bitDepth } : {}),
      quality: qualityLabel(described),
      provider: 'Qobuz',
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export const qobuz = { id: PREFIX, name: 'Qobuz', search, resolve };
