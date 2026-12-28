import { fmtTime, artUrl, searchCatalogue } from './api.js';
import { playlists, favs, prefs } from './store.js';

export const S = {
  cat: null,
  player: null,
  view: 'home',
  params: {},
  query: '',
  lang: 'All',
  scrollY: 0,
  downloadIds: new Set()
};

const ICON = {
  play: '<svg viewBox="0 0 24 24"><path d="M8 5.5v13l11-6.5z" fill="currentColor"/></svg>',
  more: '<svg viewBox="0 0 24 24"><circle cx="12" cy="5" r="1.7" fill="currentColor"/><circle cx="12" cy="12" r="1.7" fill="currentColor"/><circle cx="12" cy="19" r="1.7" fill="currentColor"/></svg>',
  search: '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="6.6" fill="none" stroke="currentColor" stroke-width="2"/><path d="m16 16 4.2 4.2" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
  dl: '<svg viewBox="0 0 24 24"><path d="M12 4v10m0 0 4-4m-4 4-4-4" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/><path d="M5 18.5h14" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/></svg>'
};

export function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'html') el.innerHTML = v;
    else if (k === 'text') el.textContent = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === 'dataset') Object.assign(el.dataset, v);
    else el.setAttribute(k, v);
  }
  kids.flat().forEach(k => { if (k === null || k === undefined || k === false) return; el.append(k.nodeType ? k : document.createTextNode(String(k))); });
  return el;
}

/* crossfading blurred artwork backdrop */
let _bgUrl = '';
let _bgLayer = 0;
export function setBackdrop(url) {
  const a = document.getElementById('bgArtA');
  const b = document.getElementById('bgArtB');
  if (!a || !b) return;
  if ((url || '') === _bgUrl) return;
  _bgUrl = url || '';
  const layers = [a, b];
  const cur = layers[_bgLayer];
  const next = layers[1 - _bgLayer];
  if (!url) {
    cur.classList.remove('on');
    next.classList.remove('on');
    return;
  }
  next.style.backgroundImage = `url("${url}")`;
  next.classList.add('on');
  cur.classList.remove('on');
  _bgLayer = 1 - _bgLayer;
}

export function toast(msg, isErr) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.className = 'show' + (isErr ? ' error' : '');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => { t.className = ''; }, 2600);
}

export function modal({ title, body, okText = 'OK', cancelText = 'Cancel', onOk, input }) {
  const m = document.getElementById('modal');
  document.getElementById('modalTitle').textContent = title || '';
  const bodyEl = document.getElementById('modalBody');
  bodyEl.innerHTML = '';
  if (body) bodyEl.append(typeof body === 'string' ? document.createTextNode(body) : body);
  let inputEl = null;
  if (input) {
    inputEl = h('input', { type: 'text', placeholder: input.placeholder || '', value: input.value || '' });
    bodyEl.append(inputEl);
  }
  const ok = document.getElementById('modalOk');
  const cancel = document.getElementById('modalCancel');
  ok.textContent = okText;
  cancel.textContent = cancelText;
  cancel.hidden = !cancelText;
  m.hidden = false;
  if (inputEl) setTimeout(() => { inputEl.focus(); inputEl.select(); }, 60);
  return new Promise(resolve => {
    const close = val => { m.hidden = true; ok.onclick = null; cancel.onclick = null; resolve(val); };
    ok.onclick = () => close(inputEl ? inputEl.value : true);
    cancel.onclick = () => close(null);
    m.onclick = e => { if (e.target === m) close(null); };
    if (inputEl) inputEl.onkeydown = e => { if (e.key === 'Enter') ok.click(); };
  });
}

let _idx = null, _idxFor = null;
function index() {
  if (!S.cat) return null;
  if (_idxFor !== S.cat) {
    _idx = new Map(S.cat.tracks.map(t => [t.id, t]));
    _idxFor = S.cat;
  }
  return _idx;
}
export function trackById(id) {
  const m = index();
  return m ? (m.get(id) || null) : null;
}

export function albumById(id) {
  if (!S.cat) return null;
  return S.cat.albums.find(a => String(a.id) === String(id)) || null;
}

export function tracksOfAlbum(album) {
  return (album?.trackIds || []).map(trackById).filter(Boolean);
}

export function visibleAlbums() {
  if (!S.cat) return [];
  return S.lang === 'All' ? S.cat.albums : S.cat.albums.filter(a => a.lang === S.lang);
}

export function albumCard(album) {
  return h('button', { class: 'tile', onclick: () => go('album', { id: album.id }) },
    h('div', { class: 'tile-art' },
      album.art ? h('img', { src: album.art, alt: '', loading: 'lazy' }) : null,
      h('span', { class: 'play-dot', html: ICON.play })
    ),
    h('div', { class: 't', text: album.name }),
    h('div', { class: 's', text: `${album.count} ${album.count === 1 ? 'song' : 'songs'}${album.lang ? ' · ' + album.lang : ''}` })
  );
}

export function trackRow(track, opts = {}) {
  const isDl = S.downloadIds.has(track.id);
  const isCur = S.player?.current?.id === track.id;
  const num = typeof opts.index === 'number' ? opts.index + 1 : null;
  const start = () => playList(opts.list || [track], opts.list ? opts.index : 0, opts.context);
  return h('div', { class: 'trow' + (isCur ? ' playing' : '') },
    num !== null ? h('button', { class: 'n', text: isCur ? '♪' : String(num), onclick: start }) : null,
    track.art ? h('button', { class: 'r-art', onclick: start }, h('img', { src: track.art, alt: '', loading: 'lazy' })) : null,
    h('button', { class: 'r-txt', onclick: start },
      h('div', { class: 't' }, track.title, isDl ? h('span', { class: 'dl-badge', text: 'OFFLINE' }) : null),
      h('div', { class: 's', text: (opts.context && track.album === opts.context) ? (track.lang || '') : (track.album || track.lang || '') })
    ),
    h('div', { class: 'r-d', text: fmtTime(track.duration) }),
    h('button', { class: 'r-more', html: ICON.more, onclick: e => { e.stopPropagation(); trackMenu(track); } })
  );
}

export async function trackMenu(track) {
  const dl = S.downloadIds.has(track.id);
  const body = h('div', {});
  const mk = (label, fn) => h('button', { class: 'row', onclick: () => { document.getElementById('modal').hidden = true; fn(); } },
    h('div', { class: 'r-txt' }, h('div', { class: 'r-t', text: label })));
  body.append(
    mk('Play Next', () => { S.player.enqueueNext(track); toast('Playing next'); }),
    mk('Play Last', () => { S.player.addToQueue(track); toast('Added to queue'); }),
    mk('Add to Playlist', () => addToPlaylist(track)),
    mk(dl ? 'Remove Download' : 'Download', () => window.__dlToggle?.(track)),
    track.albumId && track.src !== 'fm' ? mk('Go to Album', () => go('album', { id: track.albumId })) : null,
    track.lyrics ? mk('Show Lyrics', () => showLyrics(track)) : null
  );
  const m = document.getElementById('modal');
  document.getElementById('modalTitle').textContent = track.title;
  const bodyEl = document.getElementById('modalBody');
  bodyEl.innerHTML = ''; bodyEl.append(body);
  document.getElementById('modalOk').hidden = true;
  document.getElementById('modalCancel').textContent = 'Close';
  m.hidden = false;
  document.getElementById('modalCancel').onclick = () => { m.hidden = true; document.getElementById('modalOk').hidden = false; };
  m.onclick = e => { if (e.target === m) { m.hidden = true; document.getElementById('modalOk').hidden = false; } };
}

export async function addToPlaylist(track) {
  const list = playlists.all();
  const body = h('div', {});
  const done = id => { playlists.addTrack(id, track.id); toast('Added to playlist'); };
  if (list.length) {
    list.forEach(p => body.append(h('button', { class: 'row', onclick: () => { document.getElementById('modal').hidden = true; done(p.id); } },
      h('div', { class: 'r-txt' }, h('div', { class: 'r-t', text: p.name }), h('div', { class: 'r-s', text: p.trackIds.length + ' songs' })))));
  }
  body.append(h('button', {
    class: 'row', onclick: async () => {
      document.getElementById('modal').hidden = true;
      const name = await modal({ title: 'New Playlist', input: { placeholder: 'Playlist name' }, okText: 'Create' });
      if (name) { const p = playlists.create(name); done(p.id); render(); }
    }
  }, h('div', { class: 'r-txt' }, h('div', { class: 'r-t', text: '+ New Playlist' }))));
  const m = document.getElementById('modal');
  document.getElementById('modalTitle').textContent = 'Add to Playlist';
  const bodyEl = document.getElementById('modalBody');
  bodyEl.innerHTML = ''; bodyEl.append(body);
  document.getElementById('modalOk').hidden = true;
  document.getElementById('modalCancel').textContent = 'Close';
  m.hidden = false;
  document.getElementById('modalCancel').onclick = () => { m.hidden = true; document.getElementById('modalOk').hidden = false; };
  m.onclick = e => { if (e.target === m) { m.hidden = true; document.getElementById('modalOk').hidden = false; } };
}

export async function showLyrics(track) {
  const sheet = document.getElementById('queueSheet');
  document.getElementById('queueList').innerHTML = '';
  document.getElementById('queueList').append(h('div', { class: 'lyrics', text: 'Loading lyrics…' }));
  sheet.classList.add('open');
  try {
    const { fetchLyrics } = await import('./api.js');
    const txt = await fetchLyrics(track.lyrics);
    document.getElementById('queueList').innerHTML = '';
    document.getElementById('queueList').append(h('div', { class: 'lyrics', text: txt || 'No lyrics available.' }));
  } catch (e) {
    document.getElementById('queueList').innerHTML = '';
    document.getElementById('queueList').append(h('div', { class: 'lyrics', text: 'Lyrics could not be loaded. They are only available online.' }));
  }
}

export function playList(tracks, startIndex = 0, context) {
  if (!tracks.length) return;
  S.player.setQueue(tracks, startIndex, { context });
  S.player.play();
}

export function go(view, params = {}) {
  S.view = view; S.params = params;
  const hash = '#/' + view + (params.id ? '/' + encodeURIComponent(params.id) : '');
  if (location.hash !== hash) history.pushState({ view, params }, '', hash);
  render();
  document.getElementById('view').scrollTop = 0;
  window.scrollTo(0, 0);
}

export function render() { window.__render?.(); }
