import { idbGet, idbSet } from './db.js';

export const API = 'https://dbapi.dadabhagwan.org/api/';
const TIMEOUT = 20000;

async function post(path, body) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), TIMEOUT);
  try {
    const r = await fetch(API + path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body || {}),
      signal: ctl.signal,
      cache: 'no-store'
    });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return await r.json();
  } finally {
    clearTimeout(t);
  }
}

export function parseDuration(d) {
  if (!d) return 0;
  const p = String(d).split(':').map(Number);
  if (p.some(isNaN)) return 0;
  return p.length === 3 ? p[0] * 3600 + p[1] * 60 + p[2] : p[0] * 60 + p[1];
}

export function fmtTime(sec) {
  sec = Math.max(0, Math.floor(sec || 0));
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`;
}

export function artUrl(u) {
  if (!u) return '';
  try { return encodeURI(u).replace(/#/g, '%23').replace(/\(/g, '%28').replace(/\)/g, '%29'); }
  catch { return u; }
}

function padTrack(p) {
  return {
    id: 'pad-' + p.Pad_Album_Id + '-' + p.Pad_Id,
    num: p.Pad_Id,
    src: 'pad',
    title: p.Pad_Name || p.Pad_Alias_Name || 'Untitled',
    latin: p.Pad_Alias_Name || '',
    albumId: p.Pad_Album_Id,
    album: p.Pad_Album_Name || '',
    art: artUrl(p.Pad_Album_Thumb_Path),
    stream: p.Pad_UrlPath,
    duration: parseDuration(p.Duration),
    lang: p.LANGUAGE_NAME || '',
    langId: p.Lang_Id || 0,
    lyrics: p.Lyrics || '',
    created: p.Created_Date || '',
    playcount: p.Playcount || 0,
    tags: p.pad_tags || ''
  };
}

function fmTrack(v) {
  return {
    id: 'fm-' + v.VIDEO_ID,
    src: 'fm',
    title: v.VIDEO_NAME || v.VIDEO_SHORT_NAME || 'Untitled',
    latin: v.VIDEO_NAME || '',
    albumId: 'fm-' + (v.ALBUM_NAME || 'misc'),
    album: v.ALBUM_NAME || '',
    art: artUrl(v.THUMBAIL_PATH),
    stream: v.Audio_TrackPath,
    duration: parseDuration(v.DURATION),
    lang: v.LANGUAGE_NAME || '',
    langId: 0,
    lyrics: '',
    created: v.CREATED_DATE || '',
    playcount: v.AUDIOPLAYCOUNT || v.PLAYCOUNT || 0,
    tags: ''
  };
}

export function buildCatalogue(padsRaw, releasesRaw, popularRaw) {
  const tracks = [];
  const seen = new Set();
  const push = t => { if (t.stream && !seen.has(t.id)) { seen.add(t.id); tracks.push(t); } };
  (padsRaw || []).forEach(p => push(padTrack(p)));
  const releases = [];
  (releasesRaw || []).forEach(v => { const t = fmTrack(v); push(t); releases.push(t.id); });
  const popular = [];
  (popularRaw || []).forEach(v => { const t = fmTrack(v); push(t); popular.push(t.id); });

  const byAlbum = new Map();
  tracks.filter(t => t.src === 'pad').forEach(t => {
    const k = t.albumId;
    if (!byAlbum.has(k)) byAlbum.set(k, { id: k, name: t.album || 'Unknown album', art: t.art, lang: t.lang, langId: t.langId, trackIds: [], playcount: 0, created: t.created });
    const a = byAlbum.get(k);
    a.trackIds.push(t.id);
    a.playcount += t.playcount;
    if (t.created > a.created) a.created = t.created;
    if (!a.art && t.art) a.art = t.art;
  });
  const albums = [...byAlbum.values()].map(a => {
    a.trackIds.sort((x, y) => {
      const tx = tracks.find(t => t.id === x), ty = tracks.find(t => t.id === y);
      return (tx?.title || '').localeCompare(ty?.title || '', undefined, { numeric: true });
    });
    a.count = a.trackIds.length;
    return a;
  }).sort((a, b) => a.name.localeCompare(b.name));

  const languages = [...new Set(tracks.map(t => t.lang).filter(Boolean))];

  return { v: 2, fetchedAt: Date.now(), tracks, albums, releases, popular, languages };
}

export async function fetchCatalogue() {
  const [pado, rel, pop] = await Promise.all([
    post('audios/pado', {}),
    post('fm/newreleases', {}).catch(() => ({ result: {} })),
    post('fm/mostpopular', {}).catch(() => ({ result: {} }))
  ]);
  const pads = pado?.result?.pado;
  if (!Array.isArray(pads) || !pads.length) throw new Error('Catalogue came back empty');
  const cat = buildCatalogue(pads, rel?.result?.newreleases, pop?.result?.mostpopular);
  await idbSet('meta', 'catalogue', cat);
  return cat;
}

export async function loadCachedCatalogue() {
  return await idbGet('meta', 'catalogue');
}

export async function fetchLyrics(url) {
  if (!url) return '';
  const r = await fetch(artUrl(url), { mode: 'cors' });
  if (!r.ok) throw new Error('lyrics ' + r.status);
  return await r.text();
}

export function searchCatalogue(cat, q) {
  const term = q.trim().toLowerCase();
  if (!term) return { tracks: [], albums: [] };
  const words = term.split(/\s+/).filter(Boolean);
  const byId = new Map(cat.tracks.map(t => [t.id, t]));
  const score = t => {
    const hay = (t.title + ' ' + t.latin + ' ' + t.album + ' ' + t.tags).toLowerCase();
    if (!words.every(w => hay.includes(w))) return 0;
    let s = 1;
    if (t.title.toLowerCase().includes(term)) s += 3;
    if (t.album.toLowerCase().includes(term)) s += 1;
    return s;
  };
  const tracks = cat.tracks.map(t => [score(t), t]).filter(([s]) => s > 0)
    .sort((a, b) => b[0] - a[0]).slice(0, 60).map(([, t]) => t);
  const albums = cat.albums.filter(a => words.every(w => (a.name + ' ' + a.trackIds.map(id => byId.get(id)?.title || '').join(' ')).toLowerCase().includes(w))).slice(0, 12);
  return { tracks, albums };
}
