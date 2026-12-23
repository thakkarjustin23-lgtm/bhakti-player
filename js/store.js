const K = {
  fav: 'bhakti.favs.v1',
  pl: 'bhakti.playlists.v1',
  recent: 'bhakti.recent.v1',
  prefs: 'bhakti.prefs.v1'
};

function read(key, fallback) {
  try { const v = JSON.parse(localStorage.getItem(key) || 'null'); return v ?? fallback; }
  catch { return fallback; }
}
function write(key, val) { try { localStorage.setItem(key, JSON.stringify(val)); } catch (e) {} }

export const favs = {
  all: () => read(K.fav, []),
  has: id => read(K.fav, []).includes(id),
  toggle(id) {
    const list = read(K.fav, []);
    const i = list.indexOf(id);
    if (i >= 0) list.splice(i, 1); else list.unshift(id);
    write(K.fav, list);
    return i < 0;
  }
};

export const playlists = {
  all: () => read(K.pl, []),
  get: id => read(K.pl, []).find(p => p.id === id) || null,
  create(name) {
    const list = read(K.pl, []);
    const p = { id: 'pl-' + Date.now().toString(36), name: name.trim() || 'New playlist', trackIds: [], createdAt: Date.now() };
    list.push(p); write(K.pl, list); return p;
  },
  rename(id, name) {
    const list = read(K.pl, []);
    const p = list.find(x => x.id === id); if (!p) return;
    p.name = name.trim() || p.name; write(K.pl, list);
  },
  remove(id) { write(K.pl, read(K.pl, []).filter(p => p.id !== id)); },
  addTrack(id, trackId) {
    const list = read(K.pl, []);
    const p = list.find(x => x.id === id); if (!p) return false;
    if (p.trackIds.includes(trackId)) return false;
    p.trackIds.push(trackId); write(K.pl, list); return true;
  },
  removeTrack(id, trackId) {
    const list = read(K.pl, []);
    const p = list.find(x => x.id === id); if (!p) return;
    p.trackIds = p.trackIds.filter(t => t !== trackId); write(K.pl, list);
  }
};

export const recent = {
  all: () => read(K.recent, []),
  push(track) {
    if (!track) return;
    const list = read(K.recent, []).filter(t => t.id !== track.id);
    list.unshift({ id: track.id, at: Date.now() });
    write(K.recent, list.slice(0, 60));
  }
};

export const prefs = {
  get: () => Object.assign({ lang: 'All' }, read(K.prefs, {})),
  set(patch) { write(K.prefs, Object.assign(prefs.get(), patch)); }
};
