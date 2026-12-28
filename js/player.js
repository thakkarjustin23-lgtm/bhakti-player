import { fmtTime } from './api.js';
import { getDownload } from './downloads.js';

const LS = 'bhakti.state.v1';

export class Player {
  constructor() {
    this.audio = new Audio();
    this.audio.preload = 'metadata';
    this.audio.setAttribute('playsinline', '');
    this.queue = [];
    this.index = -1;
    this.shuffle = false;
    this.repeat = 'off'; // off | all | one
    this.order = [];
    this.blobUrl = null;
    this.sleepTimer = null;
    this.sleepAt = 0;
    this.events = new EventTarget();
    this._bindAudio();
    this._bindMediaSession();
    this._restore();
  }

  on(ev, fn) { const h = e => fn(e ? e.detail : undefined); this.events.addEventListener(ev, h); return () => this.events.removeEventListener(ev, h); }
  _emit(name, detail) { this.events.dispatchEvent(new CustomEvent(name, { detail })); }

  get current() { return this.queue[this.index] || null; }
  get playing() { return !this.audio.paused && !this.audio.ended && this.audio.readyState > 2; }

  _bindAudio() {
    const a = this.audio;
    a.addEventListener('play', () => { this._emit('state'); this._updateMediaSession(); });
    a.addEventListener('pause', () => { this._emit('state'); this._updateMediaSession(); });
    a.addEventListener('ended', () => this._onEnded());
    a.addEventListener('timeupdate', () => { this._emit('time'); this._saveProgress(); });
    a.addEventListener('loadedmetadata', () => { this._emit('time'); this._emit('state'); this._updatePositionState(); });
    a.addEventListener('waiting', () => { this._emit('buffering', true); });
    a.addEventListener('playing', () => { this._emit('buffering', false); });
    a.addEventListener('canplay', () => { this._emit('buffering', false); });
    a.addEventListener('error', () => {
      if (!this.current) return;
      this._emit('buffering', false);
      this._emit('error', 'Could not play this track. Check your connection.');
    });
  }

  _bindMediaSession() {
    const ms = navigator.mediaSession;
    if (!ms) return;
    const set = (action, fn) => { try { ms.setActionHandler(action, fn); } catch (e) {} };
    set('play', () => this.play());
    set('pause', () => this.pause());
    set('stop', () => this.pause());
    set('previoustrack', () => this.prev());
    set('nexttrack', () => this.next(true));
    set('seekbackward', d => this.seekBy(-(d.seekOffset || 15)));
    set('seekforward', d => this.seekBy(d.seekOffset || 30));
    set('seekto', d => { if (typeof d.seekTime === 'number') this.seek(d.seekTime); });
  }

  _updateMediaSession() {
    const ms = navigator.mediaSession;
    const t = this.current;
    if (!ms || !t) return;
    try {
      ms.metadata = new MediaMetadata({
        title: t.title,
        artist: t.album || 'Bhakti Player',
        album: t.album || '',
        artwork: t.art ? [
          { src: t.art, sizes: '512x512', type: 'image/jpeg' },
          { src: t.art, sizes: '256x256', type: 'image/jpeg' }
        ] : []
      });
      ms.playbackState = this.audio.paused ? 'paused' : 'playing';
    } catch (e) {}
    this._updatePositionState();
  }

  _updatePositionState() {
    const ms = navigator.mediaSession;
    if (!ms || !ms.setPositionState) return;
    const d = this.audio.duration;
    if (!isFinite(d) || d <= 0) return;
    try {
      ms.setPositionState({ duration: d, position: Math.min(this.audio.currentTime, d), playbackRate: this.audio.playbackRate || 1 });
    } catch (e) {}
  }

  _makeOrder(n, startIndex) {
    const idx = [...Array(n).keys()];
    if (!this.shuffle) return idx;
    const rest = idx.filter(i => i !== startIndex);
    for (let i = rest.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [rest[i], rest[j]] = [rest[j], rest[i]]; }
    return startIndex >= 0 ? [startIndex, ...rest] : rest;
  }

  async setQueue(tracks, startIndex = 0, opts = {}) {
    this.queue = tracks.slice();
    this.index = Math.max(0, Math.min(startIndex, this.queue.length - 1));
    this.order = this._makeOrder(this.queue.length, this.index);
    this.orderPos = 0;
    this.contextName = opts.context || '';
    if (opts.autoplay !== false) await this._load(true);
    else { await this._load(false); }
    this._emit('queue');
  }

  async _sourceFor(track) {
    if (this.blobUrl) { URL.revokeObjectURL(this.blobUrl); this.blobUrl = null; }
    const dl = await getDownload(track.id).catch(() => null);
    if (dl?.blob) { this.blobUrl = URL.createObjectURL(dl.blob); return this.blobUrl; }
    return track.stream;
  }

  async _load(autoplay) {
    const t = this.current;
    if (!t) return;
    this._emit('buffering', true);
    const src = await this._sourceFor(t);
    this.audio.src = src;
    this.audio.load();
    if (autoplay) {
      try { await this.audio.play(); } catch (e) { this._emit('buffering', false); }
    }
    this._updateMediaSession();
    this._emit('track');
    this._emit('state');
  }

  async play() {
    if (!this.current) return;
    if (!this.audio.src) { await this._load(true); return; }
    try { await this.audio.play(); } catch (e) { this._emit('error', 'Tap play again to start audio.'); }
  }

  pause() { this.audio.pause(); }

  toggle() { if (this.audio.paused) this.play(); else this.pause(); }

  async next(auto = false) {
    if (!this.queue.length) return;
    if (auto && this.repeat === 'one') { this.audio.currentTime = 0; await this.play(); return; }
    const pos = this.order.indexOf(this.index);
    const nextPos = pos + 1;
    if (nextPos >= this.order.length) {
      if (this.repeat === 'all') { this.order = this._makeOrder(this.queue.length, -1); this.index = this.order[0]; }
      else { this.audio.pause(); this.audio.currentTime = 0; this._emit('state'); return; }
    } else { this.index = this.order[nextPos]; }
    await this._load(true);
  }

  async prev() {
    if (!this.queue.length) return;
    if (this.audio.currentTime > 4) { this.audio.currentTime = 0; return; }
    const pos = this.order.indexOf(this.index);
    if (pos > 0) this.index = this.order[pos - 1];
    else this.index = this.order[this.order.length - 1];
    await this._load(true);
  }

  async jumpTo(index) {
    if (index < 0 || index >= this.queue.length) return;
    this.index = index;
    const p = this.order.indexOf(index);
    if (p >= 0) this.orderPos = p;
    await this._load(true);
  }

  seek(sec) {
    const d = this.audio.duration;
    if (!isFinite(d)) return;
    this.audio.currentTime = Math.max(0, Math.min(sec, d - 0.5));
    this._updatePositionState();
    this._emit('time');
  }

  seekBy(delta) { this.seek((this.audio.currentTime || 0) + delta); }

  setShuffle(on) {
    this.shuffle = !!on;
    this.order = this._makeOrder(this.queue.length, this.index);
    this._save();
    this._emit('state');
  }

  cycleRepeat() {
    this.repeat = this.repeat === 'off' ? 'all' : this.repeat === 'all' ? 'one' : 'off';
    this._save();
    this._emit('state');
  }

  removeFromQueue(index) {
    if (index === this.index) return;
    this.queue.splice(index, 1);
    if (index < this.index) this.index--;
    this.order = this._makeOrder(this.queue.length, this.index);
    this._emit('queue');
    this._save();
  }

  enqueueNext(track) {
    const at = this.index + 1;
    this.queue.splice(at, 0, track);
    this.order = this._makeOrder(this.queue.length, this.index);
    this._emit('queue');
    this._save();
  }

  addToQueue(track) {
    this.queue.push(track);
    this.order = this._makeOrder(this.queue.length, this.index);
    this._emit('queue');
    this._save();
  }

  setSleep(minutes) {
    if (this.sleepTimer) clearTimeout(this.sleepTimer);
    this.sleepTimer = null; this.sleepAt = 0;
    if (minutes > 0) {
      this.sleepAt = Date.now() + minutes * 60000;
      this.sleepTimer = setTimeout(() => { this.pause(); this.sleepTimer = null; this.sleepAt = 0; this._emit('sleep'); }, minutes * 60000);
    }
    this._emit('state');
  }

  sleepRemaining() { return this.sleepAt ? Math.max(0, this.sleepAt - Date.now()) : 0; }

  _onEnded() {
    if (this.repeat === 'one') { this.audio.currentTime = 0; this.play(); return; }
    this.next(true);
  }

  _saveProgress() {
    this._saveThrottled();
  }

  _saveThrottled() {
    if (this._saveT) return;
    this._saveT = setTimeout(() => { this._saveT = null; this._save(); }, 4000);
  }

  _save() {
    try {
      const t = this.current;
      localStorage.setItem(LS, JSON.stringify({
        queue: this.queue.slice(0, 200),
        index: this.index,
        position: this.audio.currentTime || 0,
        trackId: t?.id || null,
        shuffle: this.shuffle,
        repeat: this.repeat,
        context: this.contextName || '',
        savedAt: Date.now()
      }));
    } catch (e) {}
  }

  _restore() {
    try {
      const s = JSON.parse(localStorage.getItem(LS) || 'null');
      if (!s || !Array.isArray(s.queue) || !s.queue.length) return;
      this.queue = s.queue;
      this.index = s.index || 0;
      this.shuffle = !!s.shuffle;
      this.repeat = s.repeat || 'off';
      this.contextName = s.context || '';
      this.order = this._makeOrder(this.queue.length, this.index);
      const t = this.current;
      if (t) {
        this.audio.src = t.stream;
        this._restoredPosition = s.position || 0;
        this.audio.addEventListener('loadedmetadata', () => {
          if (this._restoredPosition > 0 && this._restoredPosition < (this.audio.duration || 0) - 5) {
            this.audio.currentTime = this._restoredPosition;
          }
          this._restoredPosition = 0;
        }, { once: true });
        this._updateMediaSession();
      }
    } catch (e) {}
  }
}

export { fmtTime };
