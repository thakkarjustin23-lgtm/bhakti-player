import { Player } from './player.js';
import { fmtTime, fetchCatalogue, loadCachedCatalogue } from './api.js';
import { S, h, toast, modal, trackById, render as rerender, setBackdrop } from './ui.js';
import { renderView } from './views.js';
import { favs, recent, prefs } from './store.js';
import { downloadTrack, removeDownload, listDownloads, isDownloaded, onDownloads } from './downloads.js';

const $ = id => document.getElementById(id);
let dragging = false;

function applyTheme(t) {
  document.documentElement.setAttribute('data-theme', t === 'light' ? 'light' : 'dark');
  const m = document.querySelector('meta[name=theme-color]');
  if (m) m.setAttribute('content', t === 'light' ? '#ffffff' : '#000000');
}

async function boot() {
  S.player = new Player();
  S.lang = prefs.get().lang || 'All';
  applyTheme(prefs.get().theme || 'dark');
  wireChrome();
  wirePlayer();

  const cached = await loadCachedCatalogue().catch(() => null);
  if (cached?.tracks?.length) {
    S.cat = cached;
    await refreshDownloads();
    paint();
    sync(false);
  } else {
    paint();
    await sync(true);
  }
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refreshDownloads(); });
}

async function sync(announce) {
  try {
    const cat = await fetchCatalogue();
    S.cat = cat;
    await refreshDownloads();
    paint();
    if (announce) toast(`Catalogue updated · ${cat.tracks.length} tracks`);
  } catch (e) {
    if (!S.cat) toast('Could not load the catalogue. Check your connection.', true);
    else if (announce) toast('Sync failed. Showing the saved catalogue.', true);
  }
}

async function refreshDownloads() {
  const all = await listDownloads();
  S.downloadRecords = all;
  S.downloadIds = new Set(all.map(d => d.id));
}

function paint() {
  renderView();
  updateMini();
  updateNowPlaying();
}

window.__render = paint;
window.__sync = sync;
window.__dlToggle = async track => {
  try {
    if (S.downloadIds.has(track.id)) {
      await removeDownload(track.id);
      toast('Download removed');
    } else {
      toast('Downloading…');
      await downloadTrack(track);
      toast('Saved for offline');
    }
  } catch (e) { toast('Download failed. Try again on Wi-Fi.', true); }
  await refreshDownloads();
  paint();
};
window.__removeDl = async id => { await removeDownload(id); await refreshDownloads(); toast('Removed'); };
window.__clearDl = async () => {
  const all = await listDownloads();
  for (const d of all) await removeDownload(d.id);
  await refreshDownloads(); toast('Offline audio cleared');
};
onDownloads(() => { refreshDownloads().then(() => { if (S.view === 'downloads' || S.view === 'library') paint(); }); });

function wireChrome() {
  $('backBtn').onclick = () => { if (history.length > 1) history.back(); else go('home'); };
  $('syncBtn').onclick = () => { toast('Syncing…'); sync(true); };
  document.querySelectorAll('#tabbar .tab').forEach(b => {
    b.onclick = () => go(b.dataset.tab);
  });
  const onScroll = () => {
    const tb = document.getElementById('topbar');
    if (tb) tb.classList.toggle('compact', window.scrollY > 34);
  };
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();
  window.__setTheme = t => { prefs.set({ theme: t }); applyTheme(t); rerender(); };
  window.addEventListener('popstate', e => {
    const st = e.state;
    if (st?.view) { S.view = st.view; S.params = st.params || {}; paint(); }
    else { S.view = 'home'; S.params = {}; paint(); }
  });
}

function go(view, params = {}) {
  S.view = view; S.params = params || {};
  const hash = '#/' + view + (params?.id ? '/' + encodeURIComponent(params.id) : '');
  if (location.hash !== hash) history.pushState({ view, params }, '', hash);
  paint();
  window.scrollTo(0, 0);
  $('view').scrollTop = 0;
}

function wirePlayer() {
  const p = S.player;
  $('miniPlay').onclick = () => p.toggle();
  $('miniNext').onclick = () => p.next();
  $('miniOpen').onclick = () => openPlayer();
  $('playBtn').onclick = () => p.toggle();
  $('prevBtn').onclick = () => p.prev();
  $('nextBtn').onclick = () => p.next();
  $('shuffleBtn').onclick = () => { p.setShuffle(!p.shuffle); updateNowPlaying(); };
  $('repeatBtn').onclick = () => { p.cycleRepeat(); updateNowPlaying(); };
  $('closePlayer').onclick = () => closePlayer();
  $('queueBtn').onclick = () => { paintQueue(); $('queueSheet').classList.add('open'); };
  $('closeQueue').onclick = () => $('queueSheet').classList.remove('open');
  $('npFav').onclick = () => {
    const t = p.current; if (!t) return;
    const on = favs.toggle(t.id);
    toast(on ? 'Added to favourites' : 'Removed from favourites');
    updateNowPlaying();
  };
  $('npDownload').onclick = () => { const t = p.current; if (t) window.__dlToggle(t); };
  $('npLyrics').onclick = () => { const t = p.current; if (t?.lyrics) showLyricsInline(t); };
  $('npAdd').onclick = async () => { const t = p.current; if (!t) return; const { addToPlaylist } = await import('./ui.js'); addToPlaylist(t); };
  $('npSleep').onclick = () => sleepMenu();

  const seek = $('seek');
  seek.addEventListener('pointerdown', () => { dragging = true; });
  seek.addEventListener('input', () => {
    const pct = (seek.value / 1000) * 100;
    seek.style.setProperty('--pct', pct + '%');
    const d = p.audio.duration || p.current?.duration || 0;
    $('curTime').textContent = fmtTime((seek.value / 1000) * d);
  });
  seek.addEventListener('change', () => {
    const d = p.audio.duration || 0;
    if (d) p.seek((seek.value / 1000) * d);
    dragging = false;
  });

  p.on('state', () => { updateMini(); updateNowPlaying(); });
  p.on('track', () => {
    const t = p.current;
    if (t) recent.push(t);
    if (t && t.art) {
      setBackdrop(t.art);
      const bd = document.getElementById('npBackdrop');
      if (bd) bd.style.backgroundImage = `url("${t.art}")`;
    }
    updateMini(); updateNowPlaying(); paintQueue();
  });
  p.on('time', () => { updateTimes(); });
  p.on('queue', () => { paintQueue(); });
  p.on('buffering', on => { $('playBtn').querySelector('.spinner').hidden = !on; });
  p.on('error', msg => toast(msg, true));
  p.on('sleep', () => toast('Sleep timer ended'));

  // swipe down to close the player
  const sheet = $('player');
  let startY = null;
  sheet.addEventListener('touchstart', e => {
    if (e.target.closest('input')) return;
    if ($('np-meta') || e.target.closest('.np-meta') || e.target.closest('.queue-list')) return;
    startY = e.touches[0].clientY;
  }, { passive: true });
  sheet.addEventListener('touchmove', e => {
    if (startY === null) return;
    const dy = e.touches[0].clientY - startY;
    if (dy > 0) sheet.style.transform = `translateY(${dy}px)`;
  }, { passive: true });
  sheet.addEventListener('touchend', e => {
    if (startY === null) return;
    const dy = (e.changedTouches[0].clientY - startY);
    sheet.style.transform = '';
    if (dy > 110) closePlayer();
    startY = null;
  });
}

function openPlayer() { $('player').classList.add('open'); updateNowPlaying(); }
function closePlayer() { $('player').classList.remove('open'); }

async function showLyricsInline(track) {
  const list = $('queueList');
  list.innerHTML = '';
  list.append(h('div', { class: 'lyrics', text: 'Loading lyrics…' }));
  $('queueSheet').classList.add('open');
  try {
    const { fetchLyrics } = await import('./api.js');
    const txt = await fetchLyrics(track.lyrics);
    list.innerHTML = '';
    list.append(h('div', { class: 'lyrics', text: txt || 'No lyrics for this track.' }));
  } catch (e) {
    list.innerHTML = '';
    list.append(h('div', { class: 'lyrics', text: 'Lyrics need an internet connection.' }));
  }
}

async function sleepMenu() {
  const p = S.player;
  const left = p.sleepRemaining();
  const body = h('div', {});
  const mk = (label, mins) => h('button', {
    class: 'row', onclick: () => { $('modal').hidden = true; p.setSleep(mins); toast(mins ? `Sleep in ${mins} min` : 'Sleep timer off'); }
  }, h('div', { class: 'r-txt' }, h('div', { class: 'r-t', text: label })));
  body.append(mk('Off', 0), mk('15 minutes', 15), mk('30 minutes', 30), mk('45 minutes', 45), mk('60 minutes', 60));
  $('modalTitle').textContent = left ? `Sleep timer · ${Math.ceil(left / 60000)} min left` : 'Sleep timer';
  const bodyEl = $('modalBody'); bodyEl.innerHTML = ''; bodyEl.append(body);
  $('modalOk').hidden = true;
  $('modalCancel').textContent = 'Close';
  $('modalCancel').onclick = () => { $('modal').hidden = true; $('modalOk').hidden = false; };
  $('modal').hidden = false;
}

function updateMini() {
  const p = S.player, t = p.current;
  const mini = $('mini');
  if (!t) { mini.hidden = true; return; }
  mini.hidden = false;
  const art = $('miniArt');
  if (art.getAttribute('src') !== (t.art || '')) { art.src = t.art || ''; }
  $('miniTitle').textContent = t.title;
  $('miniSub').textContent = t.album || '';
  const playing = !p.audio.paused;
  $('miniPlay').classList.toggle('is-playing', playing);
  updateTimes();
}

function updateTimes() {
  const p = S.player;
  const d = p.audio.duration || p.current?.duration || 0;
  const c = p.audio.currentTime || 0;
  const pct = d ? (c / d) * 100 : 0;
  $('miniBar').style.width = pct + '%';
  if (!dragging) {
    $('seek').value = Math.round(pct * 10);
    $('seek').style.setProperty('--pct', pct + '%');
    $('curTime').textContent = fmtTime(c);
    $('durTime').textContent = fmtTime(d);
  }
}

function updateNowPlaying() {
  const p = S.player, t = p.current;
  const playing = !p.audio.paused;
  $('playBtn').classList.toggle('is-playing', playing);
  $('shuffleBtn').classList.toggle('on', p.shuffle);
  $('repeatBtn').classList.toggle('on', p.repeat !== 'off');
  $('repeatBadge').hidden = p.repeat !== 'one';
  if (!t) {
    $('npTitle').textContent = 'Nothing playing';
    $('npSub').textContent = 'Pick a track to start';
    return;
  }
  $('npTitle').textContent = t.title;
  $('npSub').textContent = [t.album, t.lang].filter(Boolean).join(' · ');
  const npArt = $('npArt');
  if (npArt.getAttribute('src') !== (t.art || '')) npArt.src = t.art || '';
  $('npFav').classList.toggle('on', favs.has(t.id));
  $('npLyrics').hidden = !t.lyrics;
  const dl = S.downloadIds.has(t.id);
  $('npDownload').classList.toggle('on', dl);
  $('npDownloadLabel').textContent = dl ? 'Downloaded' : 'Download';
  updateTimes();
}

function paintQueue() {
  const list = $('queueList');
  const p = S.player;
  list.innerHTML = '';
  if (!p.queue.length) { list.append(h('div', { class: 'empty', text: 'Queue is empty.' })); return; }
  p.queue.forEach((t, i) => {
    list.append(h('button', { class: 'queue-item' + (i === p.index ? ' now' : ''), onclick: () => p.jumpTo(i) },
      h('span', { class: 'q-i', text: i === p.index ? '▶' : String(i + 1) }),
      h('span', { style: 'min-width:0;flex:1' },
        h('div', { class: 'q-t', text: t.title }),
        h('div', { class: 'q-s', text: t.album || '' })
      ),
      h('span', { class: 'r-d', text: fmtTime(t.duration) })
    ));
  });
}

boot();
