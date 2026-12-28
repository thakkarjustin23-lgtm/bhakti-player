import { S, h, albumCard, trackRow, playList, go, trackById, albumById, tracksOfAlbum, visibleAlbums, toast, modal, showLyrics, render, setBackdrop } from './ui.js';
import { fmtTime, searchCatalogue } from './api.js';
import { playlists, favs, recent, prefs } from './store.js';

const ICON = {
  play: '<svg viewBox="0 0 24 24"><path d="M8 5.5v13l11-6.5z" fill="currentColor"/></svg>',
  shuffle: '<svg viewBox="0 0 24 24"><path d="M4 7h4l8 10h4M4 17h4l2.6-3.2M14 8.4 16 6h4" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/><path d="m17.5 3.5 2.5 2.5-2.5 2.5M17.5 15l2.5 2.5-2.5 2.5" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  chev: '<svg class="chev" viewBox="0 0 8 13"><path d="M1.5 1.5 6.5 6.5 1.5 11.5" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  more: '<svg viewBox="0 0 24 24"><circle cx="12" cy="5" r="1.7" fill="currentColor"/><circle cx="12" cy="12" r="1.7" fill="currentColor"/><circle cx="12" cy="19" r="1.7" fill="currentColor"/></svg>',
  note: '<svg viewBox="0 0 24 24" style="width:24px;height:24px"><path d="M9 18V6.5l9-2V16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/><circle cx="6.6" cy="18" r="2.4" fill="currentColor"/><circle cx="15.6" cy="16" r="2.4" fill="currentColor"/></svg>'
};

function pageHead(title, sub) {
  return h('div', { class: 'page-head' },
    h('h1', { class: 'page-title', text: title }),
    sub ? h('p', { class: 'page-sub', text: sub }) : null
  );
}

function section(title, items, moreLabel, onMore) {
  if (!items || !items.length) return null;
  return h('section', { class: 'section' },
    h('div', { class: 'section-head' }, h('h2', { text: title }), moreLabel ? h('button', { class: 'more', text: moreLabel, onclick: onMore }) : null),
    h('div', { class: 'rail' }, items)
  );
}

function trackTile(track, list, index, context) {
  return h('button', { class: 'tile', onclick: () => playList(list, index, context) },
    h('div', { class: 'tile-art' },
      track.art ? h('img', { src: track.art, alt: '', loading: 'lazy' }) : null,
      h('span', { class: 'play-dot', html: ICON.play })
    ),
    h('div', { class: 't', text: track.title }),
    h('div', { class: 's', text: track.album || fmtTime(track.duration) })
  );
}

function chevRow(title, sub, onclick, art) {
  return h('button', { class: 'row', onclick },
    art ? h('div', { class: 'r-art' }, art) : null,
    h('div', { class: 'r-txt' }, h('div', { class: 'r-t', text: title }), sub ? h('div', { class: 'r-s', text: sub }) : null),
    h('span', { html: ICON.chev })
  );
}

export function viewHome() {
  const cat = S.cat;
  const frag = document.createDocumentFragment();
  const byId = new Map((cat?.tracks || []).map(t => [t.id, t]));

  frag.append(h('div', { class: 'page' }, pageHead('Home', cat ? `${cat.tracks.length} tracks · ${cat.albums.length} albums` : 'Loading your library…')));
  if (!cat) { frag.append(h('div', { class: 'empty', html: '<b>Getting your catalogue</b>This takes a moment the first time.' })); return frag; }

  const releases = (cat.releases || []).map(id => byId.get(id)).filter(Boolean);
  const popular = (cat.popular || []).map(id => byId.get(id)).filter(Boolean);
  const recentTracks = recent.all().map(r => byId.get(r.id)).filter(Boolean).slice(0, 12);
  const pads = cat.tracks.filter(t => t.src === 'pad').sort((a, b) => (b.created || '').localeCompare(a.created || '')).slice(0, 20);
  const albums = [...cat.albums].sort((a, b) => (b.created || '').localeCompare(a.created || '')).slice(0, 24);

  if (recentTracks.length) frag.append(section('Recently Played', recentTracks.map((t, i) => trackTile(t, recentTracks, i, 'Recently Played'))));
  frag.append(section('New Releases', releases.map((t, i) => trackTile(t, releases, i, 'New Releases')), 'Play', () => playList(releases, 0, 'New Releases')));
  frag.append(section('Top Picks', popular.map((t, i) => trackTile(t, popular, i, 'Top Picks')), 'Play', () => playList(popular, 0, 'Top Picks')));
  frag.append(section('New Albums', albums.map(albumCard), 'See All', () => go('browse')));
  frag.append(section('Recently Added', pads.map((t, i) => trackTile(t, pads, i, 'Recently Added')), 'Play', () => playList(pads, 0, 'Recently Added')));

  frag.append(h('div', { class: 'about', style: 'margin-top:24px' },
    h('p', { text: 'A personal player for bhakti pads and satsang audio. Audio and artwork stream from dadabhagwan.fm; nothing is saved on this device unless you tap download.' })
  ));
  return frag;
}

export function viewAlbums() {
  const frag = document.createDocumentFragment();
  const cat = S.cat;
  const langs = ['All', ...(cat?.languages || [])];
  frag.append(h('div', { class: 'page' },
    pageHead('Browse', cat ? `${cat.albums.length} albums across ${(cat.languages || []).length} languages` : ''),
    h('div', { class: 'chips' }, langs.map(l =>
      h('button', { class: 'chip' + (S.lang === l ? ' on' : ''), text: l, onclick: () => { S.lang = l; prefs.set({ lang: l }); render(); } })
    ))
  ));
  const albums = visibleAlbums();
  if (albums.length) frag.append(h('div', { class: 'grid' }, albums.map(albumCard)));
  else frag.append(h('div', { class: 'empty', html: '<b>No albums here</b>Try another language.' }));
  return frag;
}

export function viewAlbum(id) {
  const album = albumById(id);
  const frag = document.createDocumentFragment();
  if (!album) { frag.append(h('div', { class: 'empty', html: '<b>Album not found</b>It may have been removed from the catalogue.' })); return frag; }
  const tracks = tracksOfAlbum(album);
  const total = tracks.reduce((n, t) => n + t.duration, 0);
  setBackdrop(album.art);

  frag.append(h('div', { class: 'hero' },
    h('div', { class: 'hero-art' }, album.art ? h('img', { src: album.art, alt: '' }) : null),
    h('h2', { text: album.name }),
    h('div', { class: 'meta-line' },
      h('span', { text: album.lang || 'Album' }), h('span', { class: 'dot' }),
      h('span', { text: `${tracks.length} tracks` }), h('span', { class: 'dot' }),
      h('span', { text: fmtTime(total) })
    ),
    h('div', { class: 'hero-actions' },
      h('button', { class: 'btn', onclick: () => playList(tracks, 0, album.name) }, h('span', { html: ICON.play }), 'Play'),
      h('button', {
        class: 'btn ghost', onclick: () => {
          const t = tracks.slice();
          for (let i = t.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [t[i], t[j]] = [t[j], t[i]]; }
          playList(t, 0, album.name + ' (shuffled)');
        }
      }, h('span', { html: ICON.shuffle }), 'Shuffle')
    )
  ));
  frag.append(h('div', { class: 'rows', style: 'margin-top:18px' }, tracks.map((t, i) => trackRow(t, { list: tracks, index: i, context: album.name }))));
  return frag;
}

export function viewSearch() {
  const frag = document.createDocumentFragment();
  const input = h('input', { type: 'search', placeholder: 'Songs, albums, languages', value: S.query, autocomplete: 'off' });
  const results = h('div', {});
  input.addEventListener('input', () => { S.query = input.value; paint(); });
  frag.append(h('div', { class: 'page' },
    pageHead('Search'),
    h('div', { class: 'searchbar' }, h('span', { html: '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="6.6" fill="none" stroke="currentColor" stroke-width="2"/><path d="m16 16 4.2 4.2" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>' }), input)
  ));
  frag.append(results);

  function paint() {
    results.innerHTML = '';
    const q = S.query.trim();
    if (!q) {
      const langs = (S.cat?.languages || []);
      if (langs.length) {
        results.append(h('section', { class: 'section' },
          h('div', { class: 'section-head' }, h('h2', { text: 'Browse by language' })),
          h('div', { class: 'chips' }, langs.map(l => h('button', {
            class: 'chip', text: l, onclick: () => { S.lang = l; go('browse'); }
          })))
        ));
      }
      results.append(h('section', { class: 'section' },
        h('div', { class: 'section-head' }, h('h2', { text: 'Albums' })),
        h('div', { class: 'grid' }, visibleAlbums().slice(0, 12).map(albumCard))
      ));
      return;
    }
    const { tracks, albums } = searchCatalogue(S.cat, q);
    if (albums.length) {
      results.append(h('section', { class: 'section' },
        h('div', { class: 'section-head' }, h('h2', { text: 'Albums' })),
        h('div', { class: 'grid' }, albums.map(albumCard))
      ));
    }
    if (tracks.length) {
      results.append(h('section', { class: 'section' },
        h('div', { class: 'section-head' }, h('h2', { text: 'Songs' })),
        h('div', { class: 'rows' }, tracks.map((t, i) => trackRow(t, { list: tracks, index: i, context: 'Search: ' + q })))
      ));
    }
    if (!tracks.length && !albums.length) {
      results.append(h('div', { class: 'empty', html: `<b>No results for "${q.replace(/[<>&]/g, '')}"</b>Try a shorter word, or search in Gujarati.` }));
    }
  }
  paint();
  setTimeout(() => input.focus(), 140);
  return frag;
}

export function viewLibrary() {
  const frag = document.createDocumentFragment();
  const pl = playlists.all();
  const dlCount = S.downloadIds.size;
  const favCount = favs.all().length;
  const recentCount = recent.all().length;

  frag.append(h('div', { class: 'page' }, pageHead('Library')));
  const rows = h('div', { class: 'list group' });
  rows.append(chevRow('Favourites', `${favCount} ${favCount === 1 ? 'song' : 'songs'}`, () => go('favorites')));
  rows.append(chevRow('Downloads', `${dlCount} ${dlCount === 1 ? 'song' : 'songs'} offline`, () => go('downloads')));
  rows.append(chevRow('Recently Played', `${recentCount} ${recentCount === 1 ? 'song' : 'songs'}`, () => go('recent')));
  frag.append(h('section', { class: 'section' }, h('div', { class: 'section-head' }, h('h2', { text: 'Collections' })), rows));

  const plRows = h('div', { class: 'list group' });
  pl.forEach(p => plRows.append(chevRow(p.name, `${p.trackIds.length} songs`, () => go('playlist', { id: p.id }),
    h('span', { html: ICON.note, style: 'color:var(--red)' }))));
  plRows.append(chevRow('New Playlist', 'Build your own collection', async () => {
    const name = await modal({ title: 'New Playlist', input: { placeholder: 'Playlist name' }, okText: 'Create' });
    if (name) { playlists.create(name); render(); }
  }, h('span', { html: '<svg viewBox="0 0 24 24" style="width:24px;height:24px;color:var(--red)"><path d="M12 5v14M5 12h14" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>' })));
  frag.append(h('section', { class: 'section' }, h('div', { class: 'section-head' }, h('h2', { text: 'Playlists' })), plRows));

  const more = h('div', { class: 'list group' });
  more.append(chevRow('About & Settings', 'Sources, storage, appearance', () => go('about')));
  frag.append(h('section', { class: 'section' }, more));
  return frag;
}

export function viewPlaylist(id) {
  const p = playlists.get(id);
  const frag = document.createDocumentFragment();
  if (!p) { frag.append(h('div', { class: 'empty', html: '<b>Playlist not found</b>' })); return frag; }
  const tracks = p.trackIds.map(trackById).filter(Boolean);
  setBackdrop(tracks[0]?.art || '');
  frag.append(h('div', { class: 'hero' },
    h('div', { class: 'hero-art', style: 'display:grid;place-items:center;background:linear-gradient(160deg,#3a2a33,#141416)' },
      h('span', { html: '<svg viewBox="0 0 24 24" style="width:74px;height:74px;color:var(--red)"><path d="M9 18V6.5l9-2V16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/><circle cx="6.6" cy="18" r="2.4" fill="currentColor"/><circle cx="15.6" cy="16" r="2.4" fill="currentColor"/></svg>' })),
    h('h2', { text: p.name }),
    h('div', { class: 'meta-line' }, h('span', { text: 'Playlist' }), h('span', { class: 'dot' }), h('span', { text: `${tracks.length} songs` }), h('span', { class: 'dot' }), h('span', { text: fmtTime(tracks.reduce((n, t) => n + t.duration, 0)) })),
    h('div', { class: 'hero-actions' },
      h('button', { class: 'btn', onclick: () => playList(tracks, 0, p.name) }, h('span', { html: ICON.play }), 'Play'),
      h('button', { class: 'btn ghost', onclick: () => playList(tracks.slice().sort(() => Math.random() - .5), 0, p.name + ' (shuffled)') }, h('span', { html: ICON.shuffle }), 'Shuffle')
    )
  ));
  if (!tracks.length) frag.append(h('div', { class: 'empty', html: '<b>Empty playlist</b>Open a song menu and choose “Add to playlist”.' }));
  else frag.append(h('div', { class: 'rows', style: 'margin-top:18px' }, tracks.map((t, i) => {
    const row = trackRow(t, { list: tracks, index: i, context: p.name });
    row.append(h('button', { class: 'q-x', html: '<svg viewBox="0 0 24 24" style="width:16px;height:16px"><path d="M6 6l12 12M18 6 6 18" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>', onclick: e => { e.stopPropagation(); playlists.removeTrack(p.id, t.id); render(); } }));
    return row;
  })));
  frag.append(h('div', { class: 'list', style: 'margin-top:22px' },
    h('button', { class: 'row', onclick: async () => { const n = await modal({ title: 'Rename Playlist', input: { value: p.name }, okText: 'Save' }); if (n) { playlists.rename(p.id, n); render(); } } },
      h('div', { class: 'r-txt' }, h('div', { class: 'r-t', text: 'Rename playlist' })), h('span', { html: ICON.chev })),
    h('button', { class: 'row', onclick: async () => { const ok = await modal({ title: 'Delete playlist?', body: 'The playlist goes away. Downloaded songs stay on the device.', okText: 'Delete' }); if (ok) { playlists.remove(p.id); go('library'); } } },
      h('div', { class: 'r-txt' }, h('div', { class: 'r-t', text: 'Delete playlist', style: 'color:var(--red)' })), h('span', { html: ICON.chev }))
  ));
  return frag;
}

function trackListPage(title, tracks, emptyHtml, opts = {}) {
  const frag = document.createDocumentFragment();
  frag.append(h('div', { class: 'page' }, pageHead(title, `${tracks.length} ${tracks.length === 1 ? 'song' : 'songs'}`)));
  if (!tracks.length) { frag.append(h('div', { class: 'empty', html: emptyHtml })); return frag; }
  setBackdrop(tracks[0]?.art || '');
  frag.append(h('div', { class: 'rows' }, tracks.map((t, i) => {
    const row = trackRow(t, { list: tracks, index: i, context: title });
    if (opts.onRemove) {
      row.append(h('button', { class: 'q-x', html: '<svg viewBox="0 0 24 24" style="width:16px;height:16px"><path d="M6 6l12 12M18 6 6 18" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>', onclick: async e => { e.stopPropagation(); await opts.onRemove(t); render(); } }));
    }
    return row;
  })));
  return frag;
}

export function viewDownloads() {
  const list = [...(S.downloadRecords || [])].sort((a, b) => b.savedAt - a.savedAt);
  const tracks = list.map(d => trackById(d.id) || { id: d.id, title: d.title, album: d.album, art: d.art, duration: d.duration, stream: d.stream, download: d.download });
  const total = list.reduce((n, d) => n + (d.size || 0), 0);
  const frag = trackListPage('Downloads', tracks,
    '<b>Nothing downloaded yet</b>Tap the download button on a song to keep it on this device. Downloads play without internet.',
    { onRemove: async t => { await window.__removeDl?.(t.id); } });
  if (tracks.length) frag.append(h('div', { class: 'about', text: `${(total / 1048576).toFixed(1)} MB stored on this device.` }));
  return frag;
}

export function viewFavorites() {
  const tracks = favs.all().map(trackById).filter(Boolean);
  return trackListPage('Favourites', tracks, '<b>No favourites yet</b>Tap the heart on the player to save a song.');
}

export function viewRecent() {
  const tracks = recent.all().map(r => trackById(r.id)).filter(Boolean);
  return trackListPage('Recently Played', tracks, '<b>Nothing yet</b>Play something and it shows up here.');
}

export function viewAbout() {
  const cat = S.cat;
  const frag = document.createDocumentFragment();
  const when = cat ? new Date(cat.fetchedAt).toLocaleString() : 'never';
  frag.append(h('div', { class: 'page' }, pageHead('About', 'Version 1.1 · personal build')));

  const theme = document.documentElement.getAttribute('data-theme') || 'dark';
  const seg = h('div', { class: 'seg' },
    h('button', { class: theme === 'dark' ? 'on' : '', text: 'Dark', onclick: () => window.__setTheme?.('dark') }),
    h('button', { class: theme === 'light' ? 'on' : '', text: 'Light', onclick: () => window.__setTheme?.('light') })
  );
  frag.append(h('div', { class: 'section' }, h('div', { class: 'section-head' }, h('h2', { text: 'Appearance' })), seg));

  const rows = h('div', { class: 'list group' });
  rows.append(h('button', { class: 'row', onclick: () => window.__sync?.(true) },
    h('div', { class: 'r-txt' }, h('div', { class: 'r-t', text: 'Refresh catalogue' }), h('div', { class: 'r-s', text: `Last synced ${when}` })),
    h('span', { html: ICON.chev })));
  rows.append(h('button', {
    class: 'row', onclick: async () => {
      const ok = await modal({ title: 'Remove all downloads?', body: 'Offline audio is deleted from this device. You can download again any time.', okText: 'Remove' });
      if (ok) { await window.__clearDl?.(); render(); }
    }
  }, h('div', { class: 'r-txt' }, h('div', { class: 'r-t', text: 'Clear offline audio' }), h('div', { class: 'r-s', text: `${S.downloadIds.size} songs stored` })), h('span', { html: ICON.chev })));
  frag.append(h('div', { class: 'section' }, h('div', { class: 'section-head' }, h('h2', { text: 'Library' })), rows));

  frag.append(h('div', { class: 'about', style: 'margin-top:20px' },
    h('p', { text: 'Bhakti Player is a personal, unofficial player for the bhakti pads and satsang audio published on dadabhagwan.fm. It is not made by or affiliated with the Dada Bhagwan Foundation.' }),
    h('p', { style: 'margin-top:12px', text: 'Audio and artwork stream directly from their servers. Nothing is copied, re-hosted or shared. A song is saved on this device only when you tap download, and only for offline listening.' }),
    h('p', { style: 'margin-top:12px' }, h('b', { text: 'Catalogue: ' }), `${cat ? cat.tracks.length : 0} songs, ${cat ? cat.albums.length : 0} albums.`)
  ));
  return frag;
}

export function renderView() {
  const view = document.getElementById('view');
  view.innerHTML = '';
  let node;
  switch (S.view) {
    case 'home': node = viewHome(); break;
    case 'browse': node = viewAlbums(); break;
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

  const titles = {
    home: 'Home', browse: 'Browse', albums: 'Browse', album: albumById(S.params.id)?.name || 'Album',
    search: 'Search', library: 'Library', playlist: playlists.get(S.params.id)?.name || 'Playlist',
    downloads: 'Downloads', favorites: 'Favourites', recent: 'Recently Played', about: 'About'
  };
  document.getElementById('tbTitle').textContent = titles[S.view] || 'Bhakti Player';
  document.getElementById('backBtn').hidden = ['home', 'browse', 'albums', 'search', 'library'].includes(S.view);

  if (['home', 'browse', 'albums', 'search', 'library', 'about'].includes(S.view)) {
    setBackdrop(S.player?.current?.art || '');
  }

  document.querySelectorAll('#tabbar .tab').forEach(b => {
    const t = b.dataset.tab;
    b.classList.toggle('active', t === S.view || (t === 'browse' && (S.view === 'albums' || S.view === 'album')));
  });

  const head = view.querySelector('.page-title');
  if (head) head.style.display = '';
  requestAnimationFrame(() => { const hd = view.querySelector('.page-title'); if (hd) hd.style.display = ''; });
}
