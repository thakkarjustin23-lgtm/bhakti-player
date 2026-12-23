import { S, h, albumCard, trackRow, playList, go, trackById, albumById, tracksOfAlbum, visibleAlbums, toast, modal, showLyrics, render } from './ui.js';
import { fmtTime, searchCatalogue } from './api.js';
import { playlists, favs, recent, prefs } from './store.js';

function shelf(title, items, moreLabel, onMore) {
  if (!items.length) return null;
  return h('section', { class: 'section' },
    h('div', { class: 'section-head' }, h('h2', { text: title }), moreLabel ? h('button', { text: moreLabel, onclick: onMore }) : null),
    h('div', { class: 'rail' }, items)
  );
}

function trackCard(track, list, index, context) {
  return h('button', { class: 'card', onclick: () => playList(list, index, context) },
    h('div', { class: 'art' },
      track.art ? h('img', { src: track.art, alt: '', loading: 'lazy' }) : null,
      h('span', { class: 'play-dot', html: '<svg viewBox="0 0 24 24"><path d="M8 5.5v13l11-6.5z" fill="currentColor"/></svg>' })
    ),
    h('div', { class: 't', text: track.title }),
    h('div', { class: 's', text: track.album || fmtTime(track.duration) })
  );
}

export function viewHome() {
  const cat = S.cat;
  const frag = document.createDocumentFragment();
  if (!cat) return frag;

  const langs = ['All', ...(cat.languages || [])];
  frag.append(h('div', { class: 'chips' }, langs.map(l =>
    h('button', { class: 'chip' + (S.lang === l ? ' on' : ''), text: l, onclick: () => { S.lang = l; prefs.set({ lang: l }); render(); } })
  )));

  const byId = new Map(cat.tracks.map(t => [t.id, t]));
  const releases = (cat.releases || []).map(id => byId.get(id)).filter(Boolean);
  const popular = (cat.popular || []).map(id => byId.get(id)).filter(Boolean);
  const recentIds = recent.all().map(r => r.id);
  const recentTracks = recentIds.map(id => byId.get(id)).filter(Boolean).slice(0, 12);
  const pads = cat.tracks.filter(t => t.src === 'pad').sort((a, b) => (b.created || '').localeCompare(a.created || '')).slice(0, 20);

  if (recentTracks.length) {
    frag.append(shelf('Jump back in', recentTracks.map((t, i) => trackCard(t, recentTracks, i, 'Recently played'))));
  }
  frag.append(shelf('New releases', releases.map((t, i) => trackCard(t, releases, i, 'New releases')), 'Play all', () => playList(releases, 0, 'New releases')));
  frag.append(shelf('Most popular', popular.map((t, i) => trackCard(t, popular, i, 'Most popular')), 'Play all', () => playList(popular, 0, 'Most popular')));
  frag.append(shelf('Albums', visibleAlbums().slice(0, 24).map(albumCard), 'See all', () => go('albums')));
  frag.append(shelf('Recently added pads', pads.map((t, i) => trackCard(t, pads, i, 'Recently added')), 'Play all', () => playList(pads, 0, 'Recently added')));

  const langs2 = (cat.languages || []).filter(l => l !== 'Gujarati');
  langs2.slice(0, 2).forEach(l => {
    const list = cat.tracks.filter(t => t.src === 'pad' && t.lang === l).slice(0, 20);
    frag.append(shelf(l + ' pads', list.map((t, i) => trackCard(t, list, i, l + ' pads')), 'See all', () => { S.lang = l; go('albums'); }));
  });

  frag.append(h('div', { class: 'about' },
    h('p', { text: 'A personal player for bhakti pads and satsang audio. Audio streams from dadabhagwan.fm; nothing is stored on this device unless you tap download.' }),
    h('p', { style: 'margin-top:10px' }, h('button', { text: 'About this app', style: 'color:var(--accent)', onclick: () => go('about') }))
  ));
  return frag;
}

export function viewAlbums() {
  const albums = visibleAlbums();
  const frag = document.createDocumentFragment();
  frag.append(h('div', { class: 'chips' }, ['All', ...(S.cat?.languages || [])].map(l =>
    h('button', { class: 'chip' + (S.lang === l ? ' on' : ''), text: l, onclick: () => { S.lang = l; render(); } })
  )));
  frag.append(h('div', { class: 'grid' }, albums.map(albumCard)));
  if (!albums.length) frag.append(h('div', { class: 'empty', html: '<b>No albums here</b>Try another language.' }));
  return frag;
}

export function viewAlbum(id) {
  const album = albumById(id);
  const frag = document.createDocumentFragment();
  if (!album) { frag.append(h('div', { class: 'empty', html: '<b>Album not found</b>It may have been removed from the catalogue.' })); return frag; }
  const tracks = tracksOfAlbum(album);
  const total = tracks.reduce((n, t) => n + t.duration, 0);
  frag.append(h('div', { class: 'hero' },
    album.art ? h('img', { src: album.art, alt: '' }) : null,
    h('h2', { text: album.name }),
    h('div', { class: 'meta-line' }, h('span', { text: `${tracks.length} tracks` }), h('span', { class: 'dot' }), h('span', { text: fmtTime(total) }), album.lang ? h('span', { class: 'dot' }) : null, album.lang ? h('span', { text: album.lang }) : null),
    h('div', { class: 'hero-actions' },
      h('button', { class: 'btn', onclick: () => playList(tracks, 0, album.name) }, h('span', { html: '<svg viewBox="0 0 24 24"><path d="M8 5.5v13l11-6.5z" fill="currentColor"/></svg>' }), 'Play'),
      h('button', { class: 'btn ghost', onclick: () => { const t = tracks.slice(); for (let i = t.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [t[i], t[j]] = [t[j], t[i]]; } playList(t, 0, album.name + ' (shuffled)'); } }, 'Shuffle')
    )
  ));
  frag.append(h('div', { class: 'rows' }, tracks.map((t, i) => trackRow(t, { list: tracks, index: i, context: album.name }))));
  return frag;
}

export function viewSearch() {
  const frag = document.createDocumentFragment();
  const input = h('input', { type: 'search', placeholder: 'Songs, albums, artists', value: S.query, autocomplete: 'off' });
  const results = h('div', {});
  input.addEventListener('input', () => { S.query = input.value; paint(); });
  frag.append(h('div', { class: 'searchbar' }, h('span', { html: '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="6.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="m16 16 4 4" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>' }), input));
  frag.append(results);

  function paint() {
    results.innerHTML = '';
    const q = S.query.trim();
    if (!q) {
      results.append(h('section', { class: 'section' }, h('div', { class: 'section-head' }, h('h2', { text: 'Browse albums' }))));
      results.append(h('div', { class: 'grid' }, visibleAlbums().slice(0, 30).map(albumCard)));
      return;
    }
    const { tracks, albums } = searchCatalogue(S.cat, q);
    if (albums.length) results.append(shelf('Albums', albums.map(albumCard)));
    if (tracks.length) {
      results.append(h('section', { class: 'section' }, h('div', { class: 'section-head' }, h('h2', { text: `Tracks (${tracks.length})` }))));
      results.append(h('div', { class: 'rows' }, tracks.map((t, i) => trackRow(t, { list: tracks, index: i, context: 'Search: ' + q }))));
    }
    if (!tracks.length && !albums.length) {
      results.append(h('div', { class: 'empty', html: `<b>Nothing for "${q.replace(/[<>&]/g, '')}"</b>Try a shorter word, or search in Gujarati.` }));
    }
  }
  paint();
  setTimeout(() => input.focus(), 120);
  return frag;
}

export function viewLibrary() {
  const frag = document.createDocumentFragment();
  const pl = playlists.all();
  const dlCount = S.downloadIds.size;
  const favCount = favs.all().length;
  const rows = h('div', { class: 'rows' });
  const item = (title, sub, fn) => h('button', { class: 'row', onclick: fn },
    h('div', { class: 'r-txt' }, h('div', { class: 'r-t', text: title }), h('div', { class: 'r-s', text: sub })));
  rows.append(item('Favourites', favCount + (favCount === 1 ? ' track' : ' tracks'), () => go('favorites')));
  rows.append(item('Downloads', dlCount + (dlCount === 1 ? ' track' : ' tracks') + ' offline', () => go('downloads')));
  rows.append(item('Recently played', recent.all().length + ' tracks', () => go('recent')));
  frag.append(h('section', { class: 'section' }, h('div', { class: 'section-head' }, h('h2', { text: 'Your library' })), rows));

  const plRows = h('div', { class: 'rows' });
  pl.forEach(p => plRows.append(h('button', { class: 'row', onclick: () => go('playlist', { id: p.id }) },
    h('div', { class: 'r-art', style: 'display:grid;place-items:center;color:var(--muted)' }, h('span', { html: '<svg viewBox="0 0 24 24" style="width:22px;height:22px"><path d="M5 4v16M9.5 4v16" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/><path d="M14 4.6v10.2a3 3 0 1 0 2.2 2.9V7.3l3.3-1V4z" fill="currentColor"/></svg>' })),
    h('div', { class: 'r-txt' }, h('div', { class: 'r-t', text: p.name }), h('div', { class: 'r-s', text: p.trackIds.length + ' tracks' }))
  )));
  plRows.append(h('button', {
    class: 'row', onclick: async () => {
      const name = await modal({ title: 'New playlist', input: { placeholder: 'Playlist name' }, okText: 'Create' });
      if (name) { playlists.create(name); render(); }
    }
  }, h('div', { class: 'r-txt' }, h('div', { class: 'r-t', text: '+ New playlist' }), h('div', { class: 'r-s', text: 'Build your own collection' }))));
  frag.append(h('section', { class: 'section' }, h('div', { class: 'section-head' }, h('h2', { text: 'Playlists' })), plRows));
  frag.append(h('div', { class: 'about', style: 'margin-top:24px' }, h('button', { text: 'About & settings', style: 'color:var(--accent)', onclick: () => go('about') })));
  return frag;
}

export function viewPlaylist(id) {
  const p = playlists.get(id);
  const frag = document.createDocumentFragment();
  if (!p) { frag.append(h('div', { class: 'empty', html: '<b>Playlist not found</b>' })); return frag; }
  const tracks = p.trackIds.map(trackById).filter(Boolean);
  frag.append(h('div', { class: 'hero' },
    h('div', { style: 'width:min(62vw,220px);aspect-ratio:1/1;border-radius:14px;background:linear-gradient(135deg,#2a2233,#151520);display:grid;place-items:center' },
      h('span', { html: '<svg viewBox="0 0 24 24" style="width:64px;height:64px;color:var(--accent)"><path d="M5 4v16M9.5 4v16" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><path d="M14 4.6v10.2a3 3 0 1 0 2.2 2.9V7.3l3.3-1V4z" fill="currentColor"/></svg>' })),
    h('h2', { text: p.name }),
    h('div', { class: 'meta-line' }, h('span', { text: tracks.length + ' tracks' }), h('span', { class: 'dot' }), h('span', { text: fmtTime(tracks.reduce((n, t) => n + t.duration, 0)) })),
    h('div', { class: 'hero-actions' },
      h('button', { class: 'btn', onclick: () => playList(tracks, 0, p.name) }, 'Play'),
      h('button', { class: 'btn ghost', onclick: async () => { const n = await modal({ title: 'Rename playlist', input: { value: p.name }, okText: 'Save' }); if (n) { playlists.rename(p.id, n); render(); } } }, 'Rename'),
      h('button', { class: 'btn ghost', onclick: async () => { const ok = await modal({ title: 'Delete playlist?', body: 'The playlist goes away. Downloaded tracks stay on the device.', okText: 'Delete' }); if (ok) { playlists.remove(p.id); go('library'); } } }, 'Delete')
    )
  ));
  if (!tracks.length) frag.append(h('div', { class: 'empty', html: '<b>Empty playlist</b>Open a track menu and choose “Add to playlist”.' }));
  else frag.append(h('div', { class: 'rows' }, tracks.map((t, i) => {
    const row = trackRow(t, { list: tracks, index: i, context: p.name });
    row.append(h('button', { class: 'q-x', html: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>', onclick: e => { e.stopPropagation(); playlists.removeTrack(p.id, t.id); render(); } }));
    return row;
  })));
  return frag;
}

export function viewDownloads() {
  const frag = document.createDocumentFragment();
  const rows = h('div', { class: 'rows' });
  const list = [...S.downloadRecords || []].sort((a, b) => b.savedAt - a.savedAt);
  const total = list.reduce((n, d) => n + (d.size || 0), 0);
  frag.append(h('div', { class: 'section-head' }, h('h2', { text: 'Downloads' }), h('span', { text: (total / 1048576).toFixed(1) + ' MB' })));
  if (!list.length) frag.append(h('div', { class: 'empty', html: '<b>Nothing downloaded yet</b>Tap the download button on a track to keep it on this device. Downloads play without internet.' }));
  list.forEach(d => {
    const t = trackById(d.id) || { id: d.id, title: d.title, album: d.album, art: d.art, duration: d.duration, stream: d.stream };
    const row = trackRow(t, { list: list.map(x => trackById(x.id) || { id: x.id, title: x.title, album: x.album, art: x.art, duration: x.duration, stream: x.stream }), index: list.indexOf(d), context: 'Downloads' });
    row.append(h('button', { class: 'q-x', html: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>', onclick: async e => { e.stopPropagation(); await window.__removeDl?.(d.id); render(); } }));
    rows.append(row);
  });
  frag.append(rows);
  return frag;
}

export function viewFavorites() {
  const frag = document.createDocumentFragment();
  const tracks = favs.all().map(trackById).filter(Boolean);
  frag.append(h('div', { class: 'section-head' }, h('h2', { text: 'Favourites' }), h('span', { text: tracks.length + ' tracks' })));
  if (!tracks.length) frag.append(h('div', { class: 'empty', html: '<b>No favourites yet</b>Tap the heart on the player to save a track.' }));
  else frag.append(h('div', { class: 'rows' }, tracks.map((t, i) => trackRow(t, { list: tracks, index: i, context: 'Favourites' }))));
  return frag;
}

export function viewRecent() {
  const frag = document.createDocumentFragment();
  const tracks = recent.all().map(r => trackById(r.id)).filter(Boolean);
  frag.append(h('div', { class: 'section-head' }, h('h2', { text: 'Recently played' })));
  if (!tracks.length) frag.append(h('div', { class: 'empty', html: '<b>Nothing yet</b>Play something and it shows up here.' }));
  else frag.append(h('div', { class: 'rows' }, tracks.map((t, i) => trackRow(t, { list: tracks, index: i, context: 'Recently played' }))));
  return frag;
}

export function viewAbout() {
  const cat = S.cat;
  const frag = document.createDocumentFragment();
  const when = cat ? new Date(cat.fetchedAt).toLocaleString() : 'never';
  frag.append(h('div', { class: 'section-head' }, h('h2', { text: 'About' })));
  frag.append(h('div', { class: 'about' },
    h('p', { text: 'Bhakti Player is a personal, unofficial player for the bhakti pads and satsang audio published on dadabhagwan.fm. It is not made by or affiliated with the Dada Bhagwan Foundation.' }),
    h('p', { style: 'margin-top:12px', text: 'Audio and artwork stream directly from their servers. Nothing is copied, re-hosted or shared. A track is saved on this device only when you tap download, and only for offline listening.' }),
    h('p', { style: 'margin-top:12px', text: `Catalogue: ${cat ? cat.tracks.length : 0} tracks, ${cat ? cat.albums.length : 0} albums. Last synced ${when}.` }),
    h('div', { style: 'margin-top:16px;display:flex;gap:10px;flex-wrap:wrap' },
      h('button', { class: 'btn ghost', text: 'Sync now', onclick: () => window.__sync?.(true) }),
      h('button', { class: 'btn ghost', text: 'Clear offline audio', onclick: async () => { const ok = await modal({ title: 'Remove all downloads?', body: 'Offline audio is deleted from this device. You can download again any time.', okText: 'Remove' }); if (ok) { await window.__clearDl?.(); render(); } } })
    ),
    h('p', { style: 'margin-top:18px;font-size:11.5px', text: 'Version 1.0 · Personal build' })
  ));
  return frag;
}

export function renderView() {
  const view = document.getElementById('view');
  const old = view.scrollTop;
  view.innerHTML = '';
  let node;
  switch (S.view) {
    case 'home': node = viewHome(); break;
    case 'albums': node = viewAlbums(); break;
    case 'album': node = viewAlbum(S.params.id); break;
    case 'search': node = viewSearch(); break;
    case 'library': node = viewLibrary(); break;
    case 'playlist': node = viewPlaylist(S.params.id); break;
    case 'downloads': node = viewDownloads(); break;
    case 'favorites': node = viewFavorites(); break;
    case 'recent': node = viewRecent(); break;
    case 'about': node = viewAbout(); break;
    default: node = viewHome();
  }
  view.append(node);
  document.getElementById('tbTitle').textContent = {
    home: 'Bhakti Player', albums: 'Albums', album: albumById(S.params.id)?.name || 'Album',
    search: 'Search', library: 'Your library', playlist: playlists.get(S.params.id)?.name || 'Playlist',
    downloads: 'Downloads', favorites: 'Favourites', recent: 'Recently played', about: 'About'
  }[S.view] || 'Bhakti Player';
  document.getElementById('backBtn').hidden = S.view === 'home' || S.view === 'search' || S.view === 'library';
}
