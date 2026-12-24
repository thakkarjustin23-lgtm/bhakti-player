import { idbGet, idbPut, idbDel, idbAll } from './db.js';

const listeners = new Set();
export function onDownloads(fn) { listeners.add(fn); return () => listeners.delete(fn); }
function emit() { listeners.forEach(f => { try { f(); } catch (e) {} }); }

const progress = new Map(); // id -> 0..1
export function downloadProgress(id) { return progress.get(id); }

export async function getDownload(id) { return await idbGet('downloads', id); }

export async function isDownloaded(id) { return !!(await idbGet('downloads', id)); }

export async function listDownloads() { return await idbAll('downloads'); }

export async function totalSize() {
  const all = await idbAll('downloads');
  return all.reduce((n, d) => n + (d.size || d.blob?.size || 0), 0);
}

export async function removeDownload(id) {
  await idbDel('downloads', id);
  progress.delete(id);
  emit();
}

export async function downloadTrack(track) {
  const src = track?.download || track?.stream;
  if (!src) throw new Error('No audio source');
  if (await isDownloaded(track.id)) return await getDownload(track.id);
  const res = await fetch(src, { mode: 'cors' });
  if (!res.ok) throw new Error('Download failed (' + res.status + ')');
  const total = Number(res.headers.get('content-length') || 0);
  let blob;
  if (res.body && res.body.getReader) {
    const reader = res.body.getReader();
    const chunks = [];
    let got = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      got += value.length;
      if (total) {
        const p = Math.min(0.99, got / total);
        const prev = progress.get(track.id) || 0;
        if (p - prev > 0.05) { progress.set(track.id, p); emit(); }
      }
    }
    blob = new Blob(chunks, { type: 'audio/mpeg' });
  } else {
    blob = await res.blob();
  }
  if (!blob.size) throw new Error('Empty download');
  const rec = {
    id: track.id,
    title: track.title,
    album: track.album,
    art: track.art,
    duration: track.duration,
    stream: track.stream,
    download: track.download || '',
    size: blob.size,
    savedAt: Date.now(),
    blob
  };
  await idbPut('downloads', rec);
  progress.delete(track.id);
  emit();
  return rec;
}

export async function downloadMany(tracks, onEach) {
  const done = [];
  for (const t of tracks) {
    try { done.push(await downloadTrack(t)); onEach?.(t, null); }
    catch (e) { onEach?.(t, e); }
  }
  return done;
}
