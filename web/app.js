'use strict';
/* Glass Player: a personal Spotify client. */

const REDIRECT = location.origin + '/callback';
const SCOPES = 'streaming user-read-email user-read-private user-read-playback-state ' +
  'user-modify-playback-state user-read-currently-playing user-read-recently-played user-top-read ' +
  'user-library-read user-library-modify playlist-read-private playlist-read-collaborative ' +
  'playlist-modify-private playlist-modify-public';
const DEVICE_NAME = 'Glass Player';
const desktop = window.chrome?.webview;   // set when running inside the Windows app

/* ---------- small helpers ---------- */
const $ = (s, el = document) => el.querySelector(s);
const store = {
  get(k) { try { return JSON.parse(localStorage.getItem('gp.' + k)); } catch { return null; } },
  set(k, v) { localStorage.setItem('gp.' + k, JSON.stringify(v)); },
  del(k) { localStorage.removeItem('gp.' + k); },
};
function h(tag, props, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...kids.flat(3).filter(k => k != null && k !== false));
  return el;
}
const ICONS = {
  home: 'M12 3l9 8v10h-6v-6H9v6H3V11z',
  search: 'M10 3a7 7 0 1 0 4.2 12.6l5.1 5.1 1.4-1.4-5.1-5.1A7 7 0 0 0 10 3zm0 2a5 5 0 1 1 0 10 5 5 0 0 1 0-10z',
  heart: 'M12 21l-1.5-1.3C5.4 15 2 12 2 8.3A5.2 5.2 0 0 1 7.300 3c1.800 0 3.600.9 4.700 2.200A6.300 6.300 0 0 1 16.700 3 5.200 5.200 0 0 1 22 8.300c0 3.700-3.400 6.700-8.500 11.400z',
  queue: 'M3 5h18v2H3zm0 6h18v2H3zm0 6h11v2H3z',
  options: 'M4 6h9v2H4zm13 0h3v2h-3zM14 4h2v6h-2zM4 16h3v2H4zm7 0h9v2h-9zM8 14h2v6H8zM4 11h16v2H4z',
  stats: 'M4 12h4v8H4zm6-8h4v16h-4zm6 5h4v11h-4z',
  pin: 'M8 3h8v2l-1 1v5l3 3v2h-5v5l-1 1-1-1v-5H6v-2l3-3V6L8 5z',
  play: 'M7 4l13 8-13 8z', pause: 'M6 4h4v16H6zm8 0h4v16h-4z',
  next: 'M5 5l10 7-10 7zm11 0h3v14h-3z', prev: 'M19 5v14L9 12zM5 5h3v14H5z',
  shuffle: 'M16 4l5 4-5 4V9h-1.500L7 18H3v-2h3l7.500-9H16zM3 6h4l2.400 3-1.300 1.500L6 8H3zm13 6l5 4-5 4v-3h-2.500l-2.400-2.900 1.300-1.600L14.500 15H16z',
  repeat: 'M7 6h10V3l5 4-5 4V8H7v4H5V8a2 2 0 0 1 2-2zm10 12H7v3l-5-4 5-4v3h10v-4h2v4a2 2 0 0 1-2 2z',
  device: 'M3 5h13v2H5v8h7v2H3zm12 4h6v11h-6zm3 6a1.500 1.500 0 1 0 0 3 1.500 1.500 0 0 0 0-3z',
  volume: 'M4 9h4l5-5v16l-5-5H4zm12-1.500a5 5 0 0 1 0 9z',
  expand: 'M4 4h7v2H6v5H4zm9 14h5v-5h2v7h-7z', mini: 'M3 4h18v7h-2V6H5v12h5v2H3zm9 9h9v7h-9z', full: 'M3 4h18v16H3zm2 2v12h14V6z', close: 'M6 4.600L12 10.600l6-6L19.400 6l-6 6 6 6-1.400 1.400-6-6-6 6L4.600 18l6-6-6-6z',
  list: 'M3 5h13v2H3zm0 5h13v2H3zm0 5h8v2H3zm13-1h2v3h3v2h-3v3h-2v-3h-3v-2h3z', edit: 'M4 16.500V20h3.500L18 9.500 14.500 6zM16 4.500L19.500 8l1.200-1.200a1.200 1.200 0 0 0 0-1.700l-1.800-1.800a1.200 1.200 0 0 0-1.700 0z', bin: 'M9 3h6l1 2h4v2H4V5h4zM6 9h12l-1 12H7z',
  share: 'M14 4l7 6-7 6v-4c-5 0-8 1.500-11 6 .5-6 4-10 11-10.500z',
  plus: 'M11 5h2v6h6v2h-6v6h-2v-6H5v-2h6z', out: 'M4 4h8v2H6v12h6v2H4zm11 4l5 4-5 4v-3H9v-2h6z',
};
function icon(name) {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS(s.namespaceURI, 'path'); p.setAttribute('d', ICONS[name]);
  s.append(p); return s;
}
const button = (name, label, onclick, cls = '') =>
  h('button', { class: 'ic ' + cls, title: label, 'aria-label': label, onclick }, icon(name));
const time = ms => { const s = Math.max(0, Math.floor((ms || 0) / 1000)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
const idOf = x => x.id || (x.uri || '').split(':').pop();
let toastTimer;
function toast(msg, undo) {
  const t = $('#toast'); t.replaceChildren(msg); t.className = 'on';
  if (undo) t.append(h('button', { onclick: () => { t.className = ''; undo(); } }, 'Undo'));
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.className = '', undo ? 8000 : 4500);
}
const attempt = fn => async (...a) => { try { await fn(...a); } catch (e) { toast(e.message); } };

/* ---------- sign-in (Authorization Code with PKCE, no client secret) ---------- */
const b64 = bytes => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
async function login(clientId) {
  const verifier = b64(crypto.getRandomValues(new Uint8Array(48)));
  const state = b64(crypto.getRandomValues(new Uint8Array(16)));
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
  store.set('client', clientId); store.set('pkce', { verifier, state });
  location.href = 'https://accounts.spotify.com/authorize?' + new URLSearchParams({
    client_id: clientId, response_type: 'code', redirect_uri: REDIRECT, scope: SCOPES, state,
    code_challenge_method: 'S256', code_challenge: b64(new Uint8Array(hash)),
  });
  if (desktop) toast('Finish signing in in your web browser. This window will update by itself.');
}
async function tokenRequest(params) {
  const r = await fetch('https://accounts.spotify.com/api/token', {
    method: 'POST', body: new URLSearchParams({ client_id: store.get('client'), ...params }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error(j.error_description || 'Spotify sign-in failed.'); e.code = j.error; throw e; }
  const old = store.get('token') || {};
  store.set('token', { access: j.access_token, refresh: j.refresh_token || old.refresh, until: Date.now() + j.expires_in * 1000, scope: j.scope || old.scope || '' });
}
async function finishLogin() {
  const q = new URLSearchParams(location.search), saved = store.get('pkce');
  history.replaceState(null, '', '/'); store.del('pkce');
  if (q.get('error')) throw new Error(q.get('error') === 'access_denied' ? 'Sign-in was cancelled.' : 'Spotify said: ' + q.get('error'));
  if (!saved || q.get('state') !== saved.state) throw new Error('That sign-in link was out of date. Please connect again.');
  await tokenRequest({ grant_type: 'authorization_code', code: q.get('code'), redirect_uri: REDIRECT, code_verifier: saved.verifier });
}
let refreshing;
async function accessToken(force) {
  const t = store.get('token');
  if (!t) throw new Error('Not signed in.');
  if (!force && t.until - Date.now() > 60000) return t.access;
  refreshing ||= tokenRequest({ grant_type: 'refresh_token', refresh_token: t.refresh })
    .catch(e => { if (e.code === 'invalid_grant') logout('Your sign-in expired. Please connect again.'); throw e; })
    .finally(() => refreshing = null);
  await refreshing;
  return store.get('token').access;
}
function logout(msg) {
  store.del('token'); store.del('last'); Object.assign(now, { track: null, playing: false, pos: 0, dur: 0, device: null, resume: null }); clearInterval(pollTimer); clearInterval(tickTimer);
  sdk?.disconnect(); sdk = null; localId = null; showSetup(msg);
}

/* ---------- Web API ---------- */
let blockedUntil = 0;
async function api(path, { method = 'GET', body, retried } = {}) {
  if (Date.now() < blockedUntil) throw new Error(`Spotify asked us to slow down. Try again in ${Math.ceil((blockedUntil - Date.now()) / 1000)}s.`);
  const r = await fetch(path.startsWith('http') ? path : 'https://api.spotify.com/v1' + path, {
    method, body: body && JSON.stringify(body),
    headers: { Authorization: 'Bearer ' + await accessToken(), ...(body && { 'Content-Type': 'application/json' }) },
  });
  if (r.status === 401 && !retried) { await accessToken(true); return api(path, { method, body, retried: true }); }
  if (r.status === 429) {
    blockedUntil = Date.now() + (Number(r.headers.get('Retry-After')) || 5) * 1000;
    throw new Error('Spotify asked us to slow down for a moment.');
  }
  const text = await r.text();
  let j = null; try { j = JSON.parse(text); } catch { /* some player calls return no JSON */ }
  if (!r.ok) { const e = new Error(j?.error?.message || `Spotify error ${r.status}`); e.status = r.status; throw e; }
  return j;
}

/* ---------- playback ---------- */
let sdk, localId, pollTimer, tickTimer, opening = null;
const now = { track: null, playing: false, pos: 0, at: 0, dur: 0, shuffle: false, repeat: 'off', device: null, volume: 60, liked: null,
  context: null, upcoming: [], resume: null };   // resume: what was playing when the app was last closed, until something plays
const isLocal = () => localId && now.device === localId;
const position = () => Math.min(now.dur, now.pos + (now.playing ? Date.now() - now.at : 0));

function startSdk() {
  window.onSpotifyWebPlaybackSDKReady = () => {
    now.volume = store.get('volume') ?? 60;
    const p = sdk = new Spotify.Player({
      name: DEVICE_NAME, volume: now.volume / 100, enableMediaSession: true,
      getOAuthToken: cb => accessToken().then(cb, () => {}),
    });
    p.addListener('ready', async ({ device_id }) => {
      localId = device_id;
      if (!opening) return;
      const checked = opening; opening = null; await checked;   // know first whether music is already playing on another device
      if (look.open === 'play' && now.resume) attempt(resume)();
    });
    p.addListener('not_ready', () => { localId = null; });
    p.addListener('player_state_changed', s => {
      if (!s) { if (isLocal()) now.device = null; return; }
      setNow({
        track: s.track_window.current_track, playing: !s.paused, pos: s.position, dur: s.duration,
        shuffle: s.shuffle, repeat: ['off', 'context', 'track'][s.repeat_mode], device: localId,
        context: s.context?.uri || null, upcoming: (s.track_window.next_tracks || []).map(t => t.uri), resume: null,
      });
    });
    p.addListener('account_error', () => toast('Playing music here needs Spotify Premium.'));
    p.addListener('authentication_error', () => toast('Spotify rejected the sign-in. Sign out, then connect again.'));
    p.addListener('initialization_error', () => toast(desktop ? 'Sound could not start in this window. Go to Options and choose “Open in Edge”.' : 'This browser cannot play Spotify audio. Try Edge or Chrome.'));
    p.addListener('playback_error', () => toast('Spotify could not play that track.'));
    p.connect();
  };
  if (window.Spotify) return window.onSpotifyWebPlaybackSDKReady();
  if (!$('#sdk')) document.head.append(h('script', { id: 'sdk', src: 'https://sdk.scdn.co/spotify-player.js', onerror: () => toast('Could not load the Spotify player. Check your connection or ad blocker.') }));
}
async function poll(force) {
  if (!force && (document.hidden || (isLocal() && now.playing))) return;
  try {
    const s = await api('/me/player');
    if (!s?.item || (now.resume && !s.is_playing)) return;   // something paused elsewhere doesn't replace your last song
    setNow({
      track: s.item, playing: s.is_playing, pos: s.progress_ms, dur: s.item.duration_ms, shuffle: s.shuffle_state,
      repeat: s.repeat_state, device: s.device?.id, volume: s.device?.volume_percent ?? now.volume,
      context: s.context?.uri || null, upcoming: [], resume: null,
    });
  } catch { /* the next poll tries again */ }
}
function setNow(patch) {
  const before = now.track?.uri;
  Object.assign(now, patch, { at: Date.now() });
  if (now.track?.uri !== before) { now.liked = null; checkLiked(); paintArt(); markRows(); refreshQueue(600); }
  drawBar(); remember(); notePlaylist();
}

/* Keeps the current song, position and list, so reopening the app can carry on from there. */
let playedList = [], rememberedAt = 0;
function remember() {
  const t = now.track; rememberedAt = Date.now();
  if (!canAdd(t) || !store.get('token')) return;
  const pick = ({ id, uri, name }) => ({ id, uri, name }), known = [t.uri, t.linked_from?.uri].find(u => playedList.includes(u));
  const from = now.resume || { context: now.context, uri: known || t.uri, uris: known ? playedList : [t.uri, ...now.upcoming] };
  try {
    store.set('last', { ...from, pos: position(), dur: now.dur, shuffle: now.shuffle, repeat: now.repeat, track: { ...pick(t), duration_ms: now.dur, artists: (t.artists || []).map(pick),
      ...(t.album && { album: { ...pick(t.album), images: t.album.images } }), ...(t.show && { show: { name: t.show.name } }), ...(t.images && { images: t.images }) } });
  } catch { /* storage is full: the song just won't be remembered */ }
}
function restoreLast() {
  const l = store.get('last'); if (!l?.track?.uri || now.track) return;
  const { context, uri, uris } = l;
  setNow({ track: l.track, playing: false, pos: l.dur - l.pos < 3000 ? 0 : l.pos, dur: l.dur, shuffle: !!l.shuffle, repeat: l.repeat || 'off', resume: { context, uri, uris } });
}
async function resume() {
  const r = now.resume, position_ms = Math.round(now.pos), { shuffle, repeat } = now;
  const list = { uris: r.uris, offset: { uri: r.uri }, position_ms };
  if (/^spotify:(playlist|album|show):/.test(r.context)) {
    try { await play({ context_uri: r.context, offset: { uri: r.uri }, position_ms }); }
    catch (e) { if (!(e.status >= 400 && e.status < 500)) throw e; await play(list); }   // the song or playlist is gone: play what we have
  } else await play(list);
  setNow({ playing: true, pos: position_ms });
  try { await setMode('shuffle?state=' + shuffle); await setMode('repeat?state=' + repeat); setNow({ shuffle, repeat, pos: position() }); } catch { /* playing matters more */ }
}
addEventListener('pagehide', () => remember());
async function checkLiked() {
  const uri = now.track?.uri; if (!uri) return;
  try {
    const r = await api('/me/library/contains?uris=' + encodeURIComponent(uri));
    if (now.track.uri === uri) { now.liked = !!r[0]; drawBar(); }
  } catch { /* leave the heart neutral */ }
}
const target = () => now.device || localId;
async function play(body) {
  sdk?.activateElement?.();
  if (!target()) throw new Error('The player is still connecting. Try again in a moment.');
  const send = id => api('/me/player/play?device_id=' + id, { method: 'PUT', body });
  if (body) playedList = body.uris || [];
  try { await send(target()); }
  catch (e) {
    if (e.status !== 404 || !localId) throw e;      // that device went away: play here
    now.device = null;
    await new Promise(r => setTimeout(r, 800)); await send(localId);
  }
  now.resume = null;
  setTimeout(() => poll(), 700);
}
/* Plays a whole playlist or album in order or shuffled, whatever the shuffle setting was before. */
async function playAll(uri, shuffle, total) {
  if (total === 0) throw new Error('There are no songs here yet.');
  // Without a random start, Spotify would open a shuffled playlist with its first song every time.
  const start = shuffle && total ? Math.floor(Math.random() * total) : 0;
  await playAs({ context_uri: uri, offset: { position: start } }, shuffle);
}
/* Spotify can't play Liked Songs as one list, so this sends up to 100 of them: the newest, or a random mix. */
async function playLiked(shuffle, total) {
  if (!total) throw new Error('You haven’t liked any songs yet.');
  sdk?.activateElement?.();                         // must happen right after the click, before loading anything
  const mix = list => { for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; } return list; };
  let starts = Array.from({ length: Math.ceil(total / 50) }, (_, i) => i * 50);
  starts = shuffle ? mix(starts).slice(0, 6) : starts.slice(0, 2);
  const parts = await Promise.all(starts.map(o => api(`/me/tracks?limit=50&offset=${o}`)));
  const uris = parts.flatMap(p => unwrap(p.items)).map(t => t.uri).filter(u => !u.startsWith('spotify:local'));
  if (!uris.length) throw new Error('None of these songs can be played here.');
  await playAs({ uris: (shuffle ? mix(uris) : uris).slice(0, 100), offset: { position: 0 } }, shuffle);
}
async function playAs(body, shuffle) {
  await play(body);
  await setMode('shuffle?state=' + shuffle);
  setNow({ shuffle, pos: position() }); refreshQueue(600);
}
async function setMode(path) {
  try { await command(path); }
  catch (e) {                                       // the player can need a moment to wake up after its first play
    if (e.status !== 404 && !(e.status >= 500)) throw e;
    await new Promise(r => setTimeout(r, 900)); await command(path);
  }
}
const command = (path, method = 'PUT') => {
  if (!target()) throw new Error('Nothing is playing yet.');
  return api(`/me/player/${path}${path.includes('?') ? '&' : '?'}device_id=${target()}`, { method });
};
const act = {
  toggle: attempt(async () => {
    if (!now.track) throw new Error('Pick a song to start playing.');
    if (now.resume) return resume();
    if (isLocal()) { sdk.activateElement?.(); return sdk.togglePlay(); }
    if (now.playing) { await command('pause'); setNow({ playing: false, pos: position() }); }
    else { const pos = position(); await play(); setNow({ playing: true, pos }); }
  }),
  next: attempt(async () => { if (now.resume) await resume(); if (isLocal()) return sdk.nextTrack(); await command('next', 'POST'); setTimeout(poll, 500); }),
  prev: attempt(async () => {
    if (now.resume) { now.pos = 0; return resume(); }
    if (position() > 4000) return act.seek(0);
    if (isLocal()) return sdk.previousTrack(); await command('previous', 'POST'); setTimeout(poll, 500);
  }),
  seek: attempt(async ms => { ms = Math.round(ms); if (now.resume) return setNow({ pos: ms }); if (isLocal()) await sdk.seek(ms); else await command('seek?position_ms=' + ms); setNow({ pos: ms }); }),
  shuffle: attempt(async () => { const v = !now.shuffle; if (!now.resume) await command('shuffle?state=' + v); setNow({ shuffle: v, pos: position() }); refreshQueue(600); }),
  repeat: attempt(async () => {
    const v = { off: 'context', context: 'track', track: 'off' }[now.repeat];
    if (!now.resume) await command('repeat?state=' + v); setNow({ repeat: v, pos: position() });
  }),
  volume: attempt(async v => {
    now.volume = v; store.set('volume', v);
    if (isLocal() || !now.device) await sdk?.setVolume(v / 100); else await command('volume?volume_percent=' + v);
  }),
  like: attempt(async fromShortcut => {
    if (!now.track) return;
    const uri = now.track.uri, on = !now.liked;
    await api('/me/library?uris=' + encodeURIComponent(uri), { method: on ? 'PUT' : 'DELETE' });
    if (now.track.uri === uri) { now.liked = on; drawBar(); }
    const done = on ? 'Added to Liked Songs' : 'Removed from Liked Songs';
    toast(done);
    if (fromShortcut === true) desktop?.postMessage(`notify:${done}: ${now.track.name}`);
  }),
  queue: attempt(async t => { await command('queue?uri=' + encodeURIComponent(t.uri), 'POST'); toast(`Added “${t.name}” to the queue`); refreshQueue(500); }),
};

/* ---------- album art background and accent color ---------- */
function paintArt() {
  const url = pic(now.track, 300); if (!url) return;
  const img = new Image(); img.crossOrigin = 'anonymous';
  img.onload = () => {
    if (pic(now.track, 300) !== url) return;
    const [a, b] = document.querySelectorAll('#bg .art'), next = a.classList.contains('on') ? b : a;
    next.style.backgroundImage = `url("${url}")`; a.classList.toggle('on', next === a); b.classList.toggle('on', next === b);
    try { artHue = accentFrom(img); applyLook(); } catch { /* keep the old color */ }
  };
  img.src = url;
}
function accentFrom(img) {
  const c = h('canvas', { width: 24, height: 24 }).getContext('2d', { willReadFrequently: true });
  c.drawImage(img, 0, 0, 24, 24);
  const d = c.getImageData(0, 0, 24, 24).data, bins = Array.from({ length: 12 }, () => ({ w: 0, x: 0, y: 0, s: 0 }));
  for (let i = 0; i < d.length; i += 4) {
    const r = d[i] / 255, g = d[i + 1] / 255, b = d[i + 2] / 255, mx = Math.max(r, g, b), df = mx - Math.min(r, g, b);
    if (df < .08) continue;
    const hue = 60 * (mx === r ? ((g - b) / df + 6) % 6 : mx === g ? (b - r) / df + 2 : (r - g) / df + 4);
    const o = bins[Math.floor(hue / 30) % 12], w = df * mx, a = hue * Math.PI / 180;
    o.w += w; o.x += Math.cos(a) * w; o.y += Math.sin(a) * w; o.s += (df / mx) * w;
  }
  const top = bins.reduce((m, o) => o.w > m.w ? o : m);
  if (!top.w) return [200, 12];
  return [Math.round(Math.atan2(top.y, top.x) * 180 / Math.PI + 360) % 360, Math.round(Math.min(80, 35 + 45 * top.s / top.w))];
}

/* ---------- shared pieces ---------- */
function pic(x, size) {
  const list = x?.images?.length ? x.images : x?.album?.images || x?.show?.images || [];
  return [...list].sort((a, b) => (a.width || 999) - (b.width || 999)).find(i => (i.width || 999) >= size)?.url || list[0]?.url;
}
const art = (x, size) => { const u = pic(x, size); return u ? h('img', { src: u, alt: '', loading: 'lazy' }) : h('div', { class: 'ph' }); };
const artists = t => t.artists?.length
  ? t.artists.map((a, i) => [i ? ', ' : '', idOf(a) ? h('a', { href: '#/artist/' + idOf(a) }, a.name) : a.name]) : t.show?.name || '';
const unwrap = list => (list || []).map(i => i?.item || i?.track || i).filter(t => t?.uri);

/* context: {context_uri} plays inside a playlist or album; otherwise the visible list plays on from the clicked song */
function rows(tracks, context, all = tracks) {
  return tracks.map(t => {
    const start = attempt(() => {
      if (context) return play({ context_uri: context, offset: { uri: t.uri } });
      const uris = all.map(x => x.uri).filter(u => !u.startsWith('spotify:local'));
      return play({ uris: uris.slice(Math.max(0, uris.indexOf(t.uri))).slice(0, 100) });
    });
    return h('div', { class: 'row' + (t.uri === now.track?.uri ? ' now' : ''), 'data-uri': t.uri, ondblclick: start },
      h('button', { class: 'play', 'aria-label': 'Play ' + t.name, onclick: start }, art(t, 64), icon('play')),
      h('div', { class: 'cut' }, h('div', { class: 'title cut' }, t.name), h('div', { class: 'muted cut' }, artists(t))),
      h('div', { class: 'album muted cut' }, t.album?.id ? h('a', { href: '#/album/' + t.album.id }, t.album.name) : ''),
      h('div', { class: 'acts' }, button('plus', 'Add to queue', () => act.queue(t), 'add'), canAdd(t) && [button('list', 'Add to playlist', () => addToPlaylist(t), 'add'), button('share', 'Share', () => share(t), 'add share')]),
      h('div', { class: 'time' }, time(t.duration_ms)));
  });
}
const markRows = () => document.querySelectorAll('.row').forEach(r => r.classList.toggle('now', r.dataset.uri === now.track?.uri));
const card = (x, kind, sub) => h('a', { class: 'card' + (kind === 'artist' ? ' round' : ''), href: `#/${kind}/${x.id}` },
  art(x, 160), h('b', { class: 'cut' }, x.name), h('span', { class: 'muted cut' }, sub));
const section = (title, body) => body.length ? [h('h2', {}, title), body] : [];
const grid = kids => kids.length ? [h('div', { class: 'grid' }, kids)] : [];

/* A list that grows with a "Show more" button. */
function pagedRows(page, context) {
  const all = unwrap(page.items), box = h('div', {}, rows(all, context, all));
  const more = h('button', { class: 'pill quiet more', onclick: attempt(async () => {
    page = await api(page.next); const add = unwrap(page.items); all.push(...add);
    box.append(...rows(add, context, all)); more.hidden = !page.next;
  }) }, 'Show more');
  more.hidden = !page.next;
  return [box, more];
}
function header(x, sub, uri, total) {          // total: a function giving the number of songs, for things that can be shuffled
  const go = shuffle => attempt(() => total ? playAll(uri, shuffle, total()) : play({ context_uri: uri }));
  return h('div', { class: 'head' }, art(x, 300), h('div', {}, h('h1', {}, x.name), h('p', { class: 'muted' }, sub),
    uri && h('button', { class: 'pill', onclick: go(false) }, icon('play'), 'Play'),
    uri && total && h('button', { class: 'pill quiet', onclick: go(true) }, icon('shuffle'), 'Shuffle'), uri && h('span', { class: 'tools' }, playlists.some(p => p.id === playlistId(uri)) && pinButton(x), button('share', 'Share', () => share({ ...x, uri })))));
}

/* ---------- editing playlists ---------- */
let me = null, playlists = [];
const whoAmI = async () => me ||= await api('/me');
const canEdit = p => !!me && (p.owner?.id === me.id || p.collaborative === true);
const canAdd = t => !!t?.uri && !t.uri.startsWith('spotify:local');
const count = n => n === 1 ? '1 song' : `${n} songs`;

/* A small window with a title, some content and buttons. Resolves to true, or false if cancelled. */
function dialog(title, body, ok, danger, cancel = 'Cancel') {
  return new Promise(done => {
    const d = h('dialog', { class: 'glass', 'aria-label': title, onclose: () => { d.remove(); done(d.returnValue === 'ok'); }, onclick: e => { if (e.target === d) d.close(); } },
      h('form', { method: 'dialog' }, h('h2', {}, title), body, h('div', { class: 'buttons' },
        h('button', { class: 'pill quiet', type: 'button', onclick: () => d.close() }, cancel), ok && h('button', { class: 'pill' + (danger ? ' danger' : ''), value: 'ok' }, ok))));
    document.body.append(d); d.showModal(); d.querySelector('input')?.select();
  });
}
async function askName(title, ok, value = '', hint = 'Playlist name') {
  const input = h('input', { class: 'field', value, maxlength: 100, required: true, pattern: '.*\\S.*', placeholder: hint, 'aria-label': title, autocomplete: 'off' });
  return await dialog(title, input, ok) ? input.value.trim() : null;
}
/* People who signed in before playlist editing existed have to approve it once. */
async function mayEdit() {
  if (/playlist-modify-private/.test(store.get('token')?.scope)) return true;
  if (await dialog('Allow playlist editing', h('p', { class: 'note' }, 'Spotify needs your permission before this app can change your playlists. You’ll sign in once more, and the music will stop for a moment.'), 'Continue')) await login(store.get('client'));
  return false;
}
/* Sidebar order: pinned first, then most recently played, then the rest as Spotify lists them. */
let pins = store.get('pins') || [], played = store.get('played') || {}, noted = null, historyAt = 0, sortWaiting = false;
const playlistId = uri => /(?:^|:)playlist:(\w+)$/.exec(uri || '')?.[1] || null;
function sortedPlaylists() {
  const rank = p => pins.includes(p.id) ? pins.indexOf(p.id) : Infinity;
  return [...playlists].sort((a, b) => { const x = rank(a), y = rank(b); return x !== y ? (x < y ? -1 : 1) : x !== Infinity ? 0 : (played[b.id] || 0) - (played[a.id] || 0); });
}
function markPlayed(times) {
  let changed = false;
  for (const [id, at] of times) if (at > (played[id] || 0)) { played[id] = at; changed = true; }
  if (!changed) return;
  try { store.set('played', played); } catch { /* storage is full: the order still works until the app closes */ }
  const box = $('.lists');
  if (box?.matches(':hover')) sortWaiting = true; else drawPlaylists();   // don't move things from under the pointer
}
function notePlaylist() {
  if (!now.playing) return;
  const id = playlistId(now.context);
  if (id !== noted) { noted = id; if (id) markPlayed([[id, Date.now()]]); }
}
async function loadHistory() {                         // also covers what was played on other devices
  historyAt = Date.now();
  try {
    const r = await api('/me/player/recently-played?limit=50');
    markPlayed(r.items.map(i => [playlistId(i.context?.uri), Date.parse(i.played_at)]).filter(([id, at]) => id && at));
  } catch { /* the saved order is used */ }
}
document.addEventListener('visibilitychange', () => { if (!document.hidden && bar && Date.now() - historyAt > 300000) loadHistory(); });
function togglePin(p) {
  const list = pins.includes(p.id) ? pins.filter(x => x !== p.id) : [...pins, p.id];
  store.set('pins', list); pins = list; drawPlaylists();
  document.querySelectorAll(`[data-pin="${p.id}"]`).forEach(b => paintPin(b, p));
}
function paintPin(b, p) {
  const on = pins.includes(p.id), label = `${on ? 'Unpin' : 'Pin'} ${p.name}`;
  b.classList.toggle('on', on); b.title = label; b.setAttribute('aria-label', label); return b;
}
function pinButton(p) {
  const b = button('pin', 'Pin', attempt(async () => togglePin(p)), 'pin'); b.dataset.pin = p.id; return paintPin(b, p);
}
function drawPlaylists() {
  const box = $('.lists'); if (!box) return;
  sortWaiting = false;
  const top = box.scrollTop, focus = box.contains(document.activeElement) && document.activeElement, key = focus && (focus.dataset.pin ? `[data-pin="${focus.dataset.pin}"]` : `[href="${focus.getAttribute('href')}"]`);
  box.replaceChildren(h('button', { class: 'nav', title: 'New playlist', onclick: attempt(() => createPlaylist()) }, h('span', { class: 'ph new' }, icon('plus')), h('span', {}, 'New playlist')),
    ...sortedPlaylists().map(p => h('div', { class: 'pl' + (pins.includes(p.id) ? ' pinned' : '') },
      h('a', { class: 'nav', href: '#/playlist/' + p.id, title: p.name }, art(p, 60), h('span', { class: 'cut' }, p.name)), pinButton(p))));
  markNav(); box.scrollTop = top; if (key) box.querySelector(key)?.focus({ preventScroll: true });
}
async function createPlaylist(track) {
  if (!await mayEdit()) return;
  const name = await askName('New playlist', 'Create'); if (!name) return;
  const p = await api('/me/playlists', { method: 'POST', body: { name, public: false } });
  playlists.unshift(p); drawPlaylists(); markPlayed([[p.id, Date.now()]]);   // a new playlist starts at the top
  if (track) await putIn(p, track); else location.hash = '#/playlist/' + p.id;
}
async function putIn(p, track) {
  await api(`/playlists/${p.id}/items`, { method: 'POST', body: { uris: [track.uri] } });
  toast(`Added “${track.name}” to ${p.name}`);
  if (location.hash === '#/playlist/' + p.id) route();
}
const addToPlaylist = attempt(async track => {
  if (!canAdd(track)) throw new Error('Pick a song first.');
  if (!await mayEdit()) return;
  await whoAmI();
  let chosen = null;
  const pick = p => () => { chosen = p; $('dialog').close(); };
  const mine = playlists.filter(canEdit);
  const items = mine.map(p => h('button', { type: 'button', class: 'q', onclick: pick(p) }, art(p, 60), h('span', { class: 'cut' }, p.name)));
  await dialog(`Add “${track.name}” to`, [
    mine.length > 8 && h('input', { class: 'field', placeholder: 'Find a playlist', 'aria-label': 'Find a playlist', onkeydown: e => { if (e.key === 'Enter') e.preventDefault(); },
      oninput: e => mine.forEach((p, i) => items[i].hidden = !p.name.toLowerCase().includes(e.target.value.trim().toLowerCase())) }),
    h('div', { class: 'picks' }, h('button', { type: 'button', class: 'q', onclick: pick('new') }, h('span', { class: 'ph new' }, icon('plus')), h('span', {}, 'New playlist')), items)]);
  if (chosen === 'new') await createPlaylist(track); else if (chosen) await putIn(chosen, track);
});

function editablePlaylist(p, page) {
  // Every slot counts towards Spotify's positions, including songs that are no longer available.
  const url = `/playlists/${p.id}/items`, box = h('div', { class: 'editable' }), slots = [];
  let total = page.total, snapshot = p.snapshot_id, work = Promise.resolve(), dragged = null;
  const info = h('span', {}), owner = p.owner?.id === me.id;
  const describe = () => info.textContent = [p.owner?.display_name, count(total)].filter(Boolean).join(' · ');
  // Changes are sent one at a time, in order. If one fails, reload to show what Spotify really has.
  const send = (method, body) => work = work.then(async () => {
    const r = await api(url, { method, body: method === 'POST' ? body : { ...body, snapshot_id: snapshot } });
    snapshot = r?.snapshot_id || snapshot;
  });
  const change = fn => async (...a) => { try { if (await mayEdit()) await fn(...a); } catch (e) { toast('That change didn’t save. ' + e.message); if (box.isConnected) route(); } };

  const move = change(async (slot, before) => {          // before: the slot to land in front of, or null for the end
    const from = slots.indexOf(slot), to = before ? slots.indexOf(before) : slots.length;
    if (from < 0 || to < 0 || to === from || to === from + 1) return;
    slots.splice(from, 1); slots.splice(to > from ? to - 1 : to, 0, slot);
    const focused = slot.row.contains(document.activeElement) && document.activeElement;
    const next = slots.slice(slots.indexOf(slot) + 1).find(s => s.row);
    box.insertBefore(slot.row, next?.row || null); if (focused) focused.focus();
    await send('PUT', { range_start: from, insert_before: to, range_length: 1 });
  });
  const remove = change(async slot => {                  // Spotify removes every copy of a song at once
    const gone = slots.map((s, i) => [s, i]).filter(([s]) => s.track?.uri === slot.track.uri);
    for (const [s] of gone) { slots.splice(slots.indexOf(s), 1); s.row.remove(); }
    total -= gone.length; describe();
    await send('DELETE', { items: [{ uri: slot.track.uri }] });
    toast(gone.length > 1 ? `Removed all ${gone.length} copies of “${slot.track.name}”` : `Removed “${slot.track.name}”`, change(async () => {
      for (const [, position] of gone) await send('POST', { uris: [slot.track.uri], position });
      if (box.isConnected) route();
    }));
  });
  const addSlots = items => {
    for (const i of items) {
      const track = unwrap([i])[0], slot = { track }; slots.push(slot);
      if (!track) continue;
      const row = slot.row = rows([track], p.uri)[0];
      row.draggable = true;
      if (canAdd(track)) row.querySelector('.acts').append(button('close', 'Remove from this playlist', () => remove(slot), 'add'));
      row.addEventListener('dragstart', e => { dragged = slot; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', track.name); row.classList.add('dragging'); });
      row.addEventListener('dragend', () => { dragged = null; row.classList.remove('dragging'); mark(null); });
      row.addEventListener('keydown', e => {
        if (!e.altKey || e.ctrlKey || !['ArrowUp', 'ArrowDown'].includes(e.key)) return;
        e.preventDefault(); e.stopPropagation();
        const shown = slots.filter(s => s.row), at = shown.indexOf(slot);
        if (e.key === 'ArrowUp' ? at > 0 : at < shown.length - 1) move(slot, e.key === 'ArrowUp' ? shown[at - 1] : shown[at + 2] || null);
      });
      box.append(row);
    }
  };
  const spot = e => {                                    // which row the pointer is over, and which half of it
    const row = e.target.closest?.('.row'), slot = slots.find(s => s.row && s.row === row); if (!slot) return null;
    const r = row.getBoundingClientRect(); return { slot, after: e.clientY > r.top + r.height / 2 };
  };
  const mark = s => { box.querySelectorAll('.above, .below').forEach(r => r.classList.remove('above', 'below')); s?.slot.row.classList.add(s.after ? 'below' : 'above'); };
  box.addEventListener('dragover', e => { if (!dragged) return; e.preventDefault(); e.dataTransfer.dropEffect = 'move'; const s = spot(e); if (s) mark(s); });
  box.addEventListener('drop', e => {
    if (!dragged) return; e.preventDefault(); const s = spot(e), slot = dragged; mark(null); if (!s) return;
    move(slot, s.after ? slots[slots.indexOf(s.slot) + 1] || null : s.slot);
  });

  addSlots(page.items); describe();
  const more = h('button', { class: 'pill quiet more', onclick: attempt(async () => {
    await work.catch(() => {});
    const add = await api(`${url}?limit=50&offset=${slots.length}`); addSlots(add.items); more.hidden = !add.next || !add.items.length;
  }) }, 'Show more');
  more.hidden = !page.next;

  const top = header(p, info, p.uri, () => total), tools = h('span', { class: 'tools' },
    owner && button('edit', 'Rename playlist', change(async () => {
      const name = await askName('Rename playlist', 'Save', p.name); if (!name || name === p.name) return;
      await api('/playlists/' + p.id, { method: 'PUT', body: { name } });
      p.name = name; top.querySelector('h1').textContent = name;
      const listed = playlists.find(x => x.id === p.id); if (listed) { listed.name = name; drawPlaylists(); }
    })),
    owner && button('bin', 'Delete playlist', change(async () => {
      if (!await dialog(`Delete “${p.name}”?`, h('p', { class: 'note' }, 'This removes it from your Spotify on every device. The songs themselves stay on Spotify.'), 'Delete', true)) return;
      await api('/me/library?uris=' + encodeURIComponent('spotify:playlist:' + p.id), { method: 'DELETE' });
      playlists = playlists.filter(x => x.id !== p.id); if (pins.includes(p.id)) togglePin(p); else drawPlaylists(); toast(`Deleted “${p.name}”`);
      if (box.isConnected) location.hash = '#/home';
    })));
  top.querySelector('.tools').before(tools);
  return [top, total ? null : h('p', { class: 'note' }, 'This playlist is empty. Find a song and use its “Add to playlist” button.'), box, more];
}

/* ---------- sharing ---------- */
const KINDS = { track: 'song', album: 'album', artist: 'artist', playlist: 'playlist', episode: 'episode' };
const linkTo = uri => { const [, kind, id] = uri.split(':'); return `https://open.spotify.com/${kind}/${id}`; };
/* Understands links like open.spotify.com/intl-de/track/ID?si=… and spotify:track:ID */
function readLink(text) {
  const m = /(?:open\.spotify\.com\/(?:intl-[\w-]+\/)?(?:embed\/)?|^\s*spotify:)([a-z]+)[/:]([A-Za-z0-9]{22})(?![A-Za-z0-9])/.exec(text);
  return m && { kind: m[1], id: m[2] };
}
const loadImage = url => new Promise(done => {
  if (!url) return done(null);
  const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => done(i); i.onerror = () => done(null); i.src = url;
});
/* Draws a picture of the song in the player's current look. */
async function drawCard(canvas, item, line2) {
  const cover = await loadImage(pic(item, 640)), css = getComputedStyle(document.documentElement), v = k => css.getPropertyValue(k).trim();
  const W = canvas.width = 1000, H = canvas.height = 400, c = canvas.getContext('2d'), font = v('--font');
  const [hue, sat] = cover ? accentFrom(cover) : [193, 47], light = v('--on-ink') === '#f3f7f8';
  c.beginPath(); c.roundRect(0, 0, W, H, 44); c.clip();
  c.fillStyle = `hsl(${hue} ${Math.round(sat * .6)}% ${light ? 80 : 26}%)`; c.fillRect(0, 0, W, H);
  if (cover) { c.filter = `blur(46px) saturate(1.35) brightness(${light ? 1.1 : .72})`; c.drawImage(cover, -100, -400, W + 200, W + 200); c.filter = 'none'; }
  c.fillStyle = `rgba(${v('--tint')}, ${light ? .55 : .4})`; c.beginPath(); c.roundRect(24, 24, W - 48, H - 48, 30); c.fill();
  c.strokeStyle = `rgba(${v('--ink')}, .2)`; c.lineWidth = 2; c.stroke();
  c.save(); c.beginPath(); c.roundRect(56, 56, 288, 288, 22); c.clip();
  if (cover) c.drawImage(cover, 56, 56, 288, 288); else { c.fillStyle = `rgba(${v('--ink')}, .12)`; c.fillRect(56, 56, 288, 288); }
  c.restore();
  const fit = (text, max) => { if (c.measureText(text).width <= max) return text; let t = [...text]; while (t.length && c.measureText(t.join('') + '…').width > max) t.pop(); return t.join('').trimEnd() + '…'; };
  const x = 384, max = W - x - 56, words = item.name.split(/\s+/);
  c.font = `650 50px ${font}`; c.fillStyle = v('--text');
  let first = ''; while (words.length && c.measureText((first + ' ' + words[0]).trim()).width <= max) first = (first + ' ' + words.shift()).trim();
  const lines = first ? [first, words.join(' ')].filter(Boolean).map(l => fit(l, max)) : [fit(item.name, max)];
  let y = lines.length > 1 ? 142 : 176; for (const l of lines) { c.fillText(l, x, y); y += 60; }
  c.font = `400 32px ${font}`; c.fillStyle = v('--muted'); c.fillText(fit(line2, max), x, y);
  c.font = `600 24px ${font}`; c.fillStyle = `hsl(${hue} ${sat}% ${light ? 28 : 78}%)`; c.fillText('Listen on Spotify', x, 334);
}
const share = attempt(async item => {
  if (!canAdd(item)) throw new Error('Pick a song first.');
  const kind = item.uri.split(':')[1], link = linkTo(item.uri);
  const by = item.artists?.map(a => a.name).join(', ') || item.show?.name || item.owner?.display_name || (KINDS[kind] || '').replace(/^./, l => l.toUpperCase());
  const canvas = h('canvas', { class: 'sharecard', role: 'img', 'aria-label': `Picture of ${item.name}, ${by}` });
  const copy = (what, write) => async () => {
    try { await write(); $('dialog')?.close(); toast(what + ' copied. Paste it anywhere with Ctrl+V.'); }
    catch { $('dialog')?.close(); toast(`The ${what.toLowerCase()} couldn’t be copied. Try again.`); }
  };
  const picture = h('button', { type: 'button', class: 'pill quiet', disabled: true, onclick: copy('Picture', async () => {
    const png = await new Promise(r => canvas.toBlob(r, 'image/png')); await navigator.clipboard.write([new ClipboardItem({ 'image/png': png })]);
  }) }, 'Copy picture');
  drawCard(canvas, item, by).then(() => picture.disabled = false, () => canvas.remove());
  await whoAmI().catch(() => {});
  await dialog(`Share this ${KINDS[kind] || 'link'}`, [canvas, h('div', { class: 'looks' },
    h('button', { type: 'button', class: 'pill', autofocus: true, onclick: copy('Link', () => navigator.clipboard.writeText(link)) }, 'Copy link'), picture,
    kind === 'playlist' && me && item.owner?.id === me.id && h('button', { type: 'button', class: 'pill quiet', onclick: () => window.open(link, '_blank', 'noopener') }, 'Invite friends')),
    kind === 'playlist' && me && item.owner?.id === me.id && h('p', { class: 'note' }, 'Invite friends opens the playlist in Spotify. Use its ⋯ menu there to add people who can edit it with you.')], null, false, 'Close');
});

/* ---------- pages ---------- */
const pages = {
  async home() {
    const get = p => api(p).catch(() => ({ items: [] }));
    const [recent, top, arts] = await Promise.all([
      get('/me/player/recently-played?limit=30'), get('/me/top/tracks?time_range=short_term&limit=10'), get('/me/top/artists?time_range=short_term&limit=10')]);
    const seen = new Set(), last = unwrap(recent.items).filter(t => !seen.has(t.uri) && seen.add(t.uri)).slice(0, 8), best = unwrap(top.items);
    const out = [section('Recently played', rows(last)), section('Your top artists this month', grid(arts.items.map(a => card(a, 'artist', 'Artist')))), section('Your top songs this month', rows(best))].flat();
    return [h('h1', {}, 'Home'), out.length ? out : h('p', { class: 'note' }, 'Play a few songs and your recent and top music will show up here.')];
  },
  async search(q = '') {
    const box = h('div'); let timer, run = 0;
    const go = async v => {
      const mine = ++run, link = readLink(v);
      if (link && ['album', 'artist', 'playlist'].includes(link.kind)) { location.hash = `#/${link.kind}/${link.id}`; return; }
      if (link || /spotify\.link\//.test(v)) {
        let out;
        if (link?.kind === 'track') out = await api('/tracks/' + link.id).then(t => section('From your link', rows([t])), e => [h('p', { class: 'note' }, 'That song didn’t load: ' + e.message)]);
        else out = [h('p', { class: 'note' }, link ? 'This player can open links to songs, albums, artists and playlists.' : 'Short spotify.link addresses can’t be opened here. Open it in your browser, then copy the full address.')];
        if (mine === run) box.replaceChildren(...out.flat());
        return;
      }
      history.replaceState(null, '', '#/search/' + encodeURIComponent(v));
      if (!v.trim()) return box.replaceChildren();
      try {
        const r = await api('/search?' + new URLSearchParams({ q: v, type: 'track,artist,album,playlist', limit: 10 }));
        if (mine !== run) return;
        const ok = x => (x?.items || []).filter(Boolean);
        const out = [section('Songs', rows(ok(r.tracks))), section('Artists', grid(ok(r.artists).map(a => card(a, 'artist', 'Artist')))),
          section('Albums', grid(ok(r.albums).map(a => card(a, 'album', a.artists.map(z => z.name).join(', '))))),
          section('Playlists', grid(ok(r.playlists).map(p => card(p, 'playlist', p.owner?.display_name || 'Playlist'))))].flat();
        box.replaceChildren(...(out.length ? out.flat() : [h('p', { class: 'note' }, `Nothing found for “${v}”.`)]));
      } catch (e) { if (mine === run) box.replaceChildren(h('p', { class: 'note' }, e.message)); }
    };
    const input = h('input', { class: 'field', type: 'search', placeholder: 'Search, or paste a Spotify link', 'aria-label': 'Search', value: q,
      oninput: e => { clearTimeout(timer); timer = setTimeout(() => location.hash.startsWith('#/search') && go(e.target.value), 350); } });
    if (q) go(q);
    setTimeout(() => input.focus());
    return [input, box];
  },
  async liked() {
    const page = await api('/me/tracks?limit=50');
    return [h('h1', {}, 'Liked Songs'), h('p', { class: 'note' }, count(page.total)),
      h('div', { class: 'looks', style: 'margin:16px 0 20px' }, h('button', { class: 'pill', onclick: attempt(() => playLiked(false, page.total)) }, icon('play'), 'Play'),
        h('button', { class: 'pill quiet', onclick: attempt(() => playLiked(true, page.total)) }, icon('shuffle'), 'Shuffle')), pagedRows(page)];
  },
  async playlist(id) {
    const p = await api('/playlists/' + id);
    let page = p.items?.items ? p.items : p.tracks?.items ? p.tracks : null;
    if (!page) page = await api(`/playlists/${id}/items?limit=50`).catch(() => null);
    const n = page?.total;
    await whoAmI().catch(() => {});
    if (page && canEdit(p)) return editablePlaylist(p, page);
    return [header(p, [p.owner?.display_name, n != null && `${n} songs`].filter(Boolean).join(' · '), p.uri, () => n ?? p.items?.total ?? p.tracks?.total),
      page ? pagedRows(page, p.uri) : h('p', { class: 'note' }, 'Spotify only lets personal apps list the songs in playlists you own or collaborate on. You can still press Play.')];
  },
  async album(id) {
    const a = await api('/albums/' + id);
    const withArt = pg => ({ ...pg, items: pg.items.map(t => ({ ...t, images: a.images })) });
    return [header(a, `${a.artists.map(x => x.name).join(', ')} · ${(a.release_date || '').slice(0, 4)}`, a.uri, () => a.total_tracks ?? a.tracks.total), pagedRows(withArt(a.tracks), a.uri)];
  },
  async artist(id) {
    const [a, albums] = await Promise.all([api('/artists/' + id), api(`/artists/${id}/albums?include_groups=album,single&limit=10`).catch(() => ({ items: [] }))]);
    return [header(a, 'Artist', a.uri), section('Releases', grid(albums.items.map(x => card(x, 'album', (x.release_date || '').slice(0, 4)))))];
  },
  options: () => optionsPage(),
  async stats() {
    const RANGES = { short_term: 'Last month', medium_term: 'Last 6 months', long_term: 'Last year' };
    const box = h('div'), tabs = h('div', { class: 'seg', role: 'group', 'aria-label': 'Time period' }); let run = 0;
    const show = async range => {
      const mine = ++run; statsRange = range;
      tabs.replaceChildren(...Object.entries(RANGES).map(([k, name]) => h('button', { 'aria-pressed': String(k === range), onclick: () => show(k) }, name)));
      box.replaceChildren(h('p', { class: 'note' }, 'Loading…'));
      let out;
      try {
        const [a, t] = await Promise.all(['artists?limit=20', 'tracks?limit=50'].map(p => api(`/me/top/${p}&time_range=${range}`)));
        const songs = unwrap(t.items), uris = songs.map(x => x.uri), start = shuffle => attempt(() => playAs({ uris, offset: { position: shuffle ? Math.floor(Math.random() * uris.length) : 0 } }, shuffle));
        out = !songs.length && !a.items.length ? [h('p', { class: 'note' }, 'Spotify doesn’t have enough listening from this period yet.')] : [
          a.items.length && [h('h2', {}, 'Top artists'), h('div', { class: 'grid ranked' }, a.items.map(x => card(x, 'artist', 'Artist')))],
          songs.length && [h('h2', {}, 'Top songs'), h('div', { class: 'looks', style: 'margin-bottom:14px' }, h('button', { class: 'pill', onclick: start(false) }, icon('play'), 'Play'),
            h('button', { class: 'pill quiet', onclick: start(true) }, icon('shuffle'), 'Shuffle')), h('div', { class: 'ranked' }, rows(songs))]];
      } catch (e) { out = [h('p', { class: 'note' }, 'Your stats didn’t load: ' + e.message)]; }
      if (mine === run) box.replaceChildren(...out.flat(4).filter(Boolean));
    };
    show(statsRange);
    return [h('h1', {}, 'Your stats'), h('p', { class: 'note' }, 'Ranked by Spotify from what you play. It doesn’t share play counts or minutes.'), h('div', { class: 'range' }, tabs), box];
  },
};
let visit = 0, statsRange = 'short_term';
function markNav() {
  const here = location.hash || '#/home';
  document.querySelectorAll('.nav[href]').forEach(n => {
    const at = n.getAttribute('href');
    here === at || here.startsWith(at + '/') ? n.setAttribute('aria-current', 'page') : n.removeAttribute('aria-current');
  });
}
async function route() {
  const main = $('.main'); if (!main) return;
  const mine = ++visit, [, name = 'home', arg] = location.hash.split('/'), page = Object.hasOwn(pages, name) ? name : 'home';
  markNav();
  main.replaceChildren(h('p', { class: 'muted' }, 'Loading…'));
  let out;
  try { out = await pages[page](arg && decodeURIComponent(arg)); }
  catch (e) { out = [h('h1', {}, 'That didn’t load'), h('p', { class: 'note' }, e.message), h('button', { class: 'pill quiet more', onclick: route }, 'Try again')]; }
  if (mine !== visit) return;
  main.replaceChildren(...out.flat(4).filter(Boolean)); main.scrollTop = 0;
}

/* ---------- queue panel ---------- */
let queueTimer, queueRun = 0;
function refreshQueue(delay = 0) {
  clearTimeout(queueTimer);
  if ($('.queue')) queueTimer = setTimeout(loadQueue, delay);
}
async function loadQueue() {
  const body = $('.queue-body'), mine = ++queueRun; if (!body) return;
  let out;
  try {
    const q = await api('/me/player/queue'), current = q?.currently_playing;
    let list = unwrap(q?.queue);
    if (current && list.every(t => t.uri === current.uri)) list = [];   // Spotify pads an empty queue with the current song
    const item = (t, start) => h('button', { class: 'q', title: start && 'Play from here', disabled: !start, onclick: start }, art(t, 64),
      h('span', { class: 'cut' }, h('span', { class: 'title cut' }, t.name), h('span', { class: 'muted cut' }, t.artists?.map(a => a.name).join(', ') || t.show?.name)));
    out = [current && [h('h2', {}, 'Now playing'), item(current)],
      list.length ? [h('h2', {}, 'Next up'), list.map((t, i) => item(t, attempt(() => play({ uris: list.slice(i).map(x => x.uri) }))))]
        : h('p', { class: 'note' }, 'Nothing is queued. Use the + next to any song to add it.')];
  } catch (e) { out = [h('p', { class: 'note' }, 'The queue didn’t load: ' + e.message)]; }
  if (mine === queueRun && body.isConnected) body.replaceChildren(...out.flat(4).filter(Boolean));
}
function toggleQueue() {
  const open = $('.queue'), app = $('.app');
  if (open) open.remove();
  else app.append(h('aside', { class: 'queue glass', 'aria-label': 'Queue' },
    h('div', { class: 'queue-top' }, h('h1', {}, 'Queue'), button('close', 'Close queue', toggleQueue)),
    h('div', { class: 'queue-body' }, h('p', { class: 'muted' }, 'Loading…'))));
  app.classList.toggle('with-queue', !open);
  bar.queue.classList.toggle('on', !open); bar.queue.setAttribute('aria-expanded', !open);
  if (!open) loadQueue();
}

/* ---------- mini player (Windows app only: the app shrinks its own window) ---------- */
let mini = false;
function setMini(on) {
  mini = on && !!desktop;
  if (mini) { $('.menu')?.remove(); $('.full')?.remove(); }
  $('.app')?.classList.toggle('mini', mini);
  if (bar) {
    const label = mini ? 'Back to full player' : 'Mini player';
    bar.mini.replaceChildren(icon(mini ? 'full' : 'mini')); bar.mini.title = label; bar.mini.setAttribute('aria-label', label); bar.mini.blur();
  }
  desktop?.postMessage(mini ? 'mini:on' : 'mini:off');
  applyLook();
}

/* ---------- updates (Windows app only) ---------- */
let askedForUpdate = false;
function checkForUpdate(asked) { askedForUpdate = asked; desktop?.postMessage('update:check'); }
desktop?.addEventListener?.('message', e => {
  const [topic, what, detail] = String(e.data).split('|');
  if (topic === 'act') return remote(what, detail === 'global');
  if (topic === 'keys') { takenKeys = new Set(what.split(',')); return drawKeys(); }
  if (topic !== 'update') return;
  if (what === 'available') showUpdate(detail);
  else if (what === 'none') { if (askedForUpdate) toast('You have the latest version.'); }
  else if (askedForUpdate || $('#update')) { $('#update')?.remove(); toast(detail); }
  askedForUpdate = false;
});
function showUpdate(version) {
  $('#update')?.remove();
  const go = h('button', { class: 'pill', onclick: () => { go.disabled = true; go.textContent = 'Updating…'; desktop.postMessage('update:install'); } }, 'Update');
  document.body.append(h('div', { id: 'update', class: 'glass', role: 'status' },
    h('div', {}, h('b', {}, `Version ${version} is ready`), h('div', { class: 'muted' }, 'The app will close and reopen.')), go, button('close', 'Later', () => $('#update').remove())));
}

/* ---------- tray and global shortcuts (Windows app only) ---------- */
const ACTIONS = { toggle: 'Play or pause', next: 'Next song', prev: 'Previous song', louder: 'Volume up', quieter: 'Volume down', like: 'Like or unlike', mini: 'Mini player' };
const ALT = 1, CTRL = 2, SHIFT = 4;                      // each shortcut is [modifiers, Windows key code] or null
const DEFAULT_KEYS = { toggle: [3, 32], next: [3, 39], prev: [3, 37], louder: [3, 38], quieter: [3, 40], like: [3, 76], mini: [3, 77] };
let keys = { ...DEFAULT_KEYS, ...store.get('keys') }, takenKeys = new Set(), recording = null, traySong;
const KEY_NAMES = { 8: 'Backspace', 9: 'Tab', 13: 'Enter', 19: 'Pause', 32: 'Space', 33: 'Page Up', 34: 'Page Down', 35: 'End', 36: 'Home', 37: 'Left', 38: 'Up', 39: 'Right', 40: 'Down', 45: 'Insert', 46: 'Delete',
  106: 'Num *', 107: 'Num +', 109: 'Num -', 110: 'Num .', 111: 'Num /', 186: ';', 187: '=', 188: ',', 189: '-', 190: '.', 191: '/', 192: '`', 219: '[', 220: '\\', 221: ']', 222: "'" };
const keyName = k => KEY_NAMES[k] || (k >= 112 && k <= 135 ? 'F' + (k - 111) : k >= 96 && k <= 105 ? 'Num ' + (k - 96) : k >= 48 && k <= 90 ? String.fromCharCode(k) : 'Key ' + k);
const keyLabel = v => v ? [v[0] & CTRL && 'Ctrl', v[0] & ALT && 'Alt', v[0] & SHIFT && 'Shift', keyName(v[1])].filter(Boolean).join(' + ') : 'Not set';
function syncDesktop() {
  if (!desktop) return;
  desktop.postMessage('close:' + (look.close === 'exit' ? 'exit' : 'tray'));
  const on = look.hotkeys === 'on' && !recording;        // paused while a new shortcut is being pressed
  desktop.postMessage('keys:' + (on ? Object.keys(ACTIONS).filter(a => keys[a]).map(a => `${a}=${keys[a]}`).join(';') : ''));
}
function remote(what, fromShortcut) {
  if (!bar) return;
  if (what === 'louder' || what === 'quieter') { act.volume(Math.max(0, Math.min(100, now.volume + (what === 'louder' ? 5 : -5)))); drawBar(); }
  else if (what === 'mini-on' || what === 'mini-off') { if (mini !== (what === 'mini-on')) setMini(!mini); }
  else if (what === 'mini') setMini(!mini);
  else if (what === 'like') act.like(fromShortcut);
  else if (['toggle', 'next', 'prev'].includes(what)) act[what]();
}
function tellTray() {
  const t = now.track, info = (now.playing ? '1' : '0') + '\n' + (t ? `${t.name} · ${t.artists?.map(a => a.name).join(', ') || t.show?.name || ''}` : '');
  if (desktop && info !== traySong) { traySong = info; desktop.postMessage('now:' + info); }
}
function drawKeys() {
  document.querySelectorAll('[data-key]').forEach(b => {
    const a = b.dataset.key, off = keys[a] && takenKeys.has(a);
    b.textContent = recording === a ? 'Press the keys…' : keyLabel(keys[a]);
    b.classList.toggle('recording', recording === a);
    b.parentElement.querySelector('.taken').textContent = off && recording !== a ? 'Used by another app' : '';
  });
}
function record(action) {
  recording = action; syncDesktop(); drawKeys();
}
addEventListener('keydown', e => {
  if (!recording) return;
  e.preventDefault(); e.stopImmediatePropagation();
  const k = e.keyCode, mods = (e.altKey && ALT) | (e.ctrlKey && CTRL) | (e.shiftKey && SHIFT);
  if ([16, 17, 18, 91, 92, 229].includes(k)) return;     // still holding modifiers
  if (k === 27) return record(null);
  if (!mods && (k === 8 || k === 46)) keys[recording] = null;
  else if (!(mods & (ALT | CTRL)) && !(k >= 112 && k <= 135)) return toast('Include Ctrl or Alt, so it doesn’t get in the way of typing.');
  else {
    for (const a of Object.keys(keys)) if (a !== recording && String(keys[a]) === String([mods, k])) keys[a] = null;
    keys[recording] = [mods, k];
  }
  store.set('keys', keys); record(null);
}, true);
const keyRows = () => Object.entries(ACTIONS).map(([a, name]) => h('div', { class: 'opt keys' }, h('span', {}, name),
  h('button', { class: 'field', 'data-key': a, 'aria-label': 'Change shortcut: ' + name, onclick: () => record(a), onblur: () => { if (recording === a) record(null); } }, keyLabel(keys[a])),
  h('span', { class: 'taken muted' }, keys[a] && takenKeys.has(a) ? 'Used by another app' : '')));

/* ---------- options ---------- */
const DEFAULTS = { clear: 54, blur: 34, tint: '#10181d', accentMode: 'art', accent: '#a9d3e0', bg: 'art', bgColor: '#35525c', bgLight: 72, photo: 'photo', radius: 20, size: 100, font: 'segoe', updates: 'on', hotkeys: 'on', close: 'tray', open: 'paused' };
const PRESETS = {
  Frosted: {}, Clear: { clear: 82, blur: 14, bgLight: 60 },
  Smoke: { clear: 22, blur: 50, tint: '#0b0c0e', bgLight: 55 }, Light: { clear: 40, blur: 40, tint: '#f1f5f6', bgLight: 100 },
};
const FONTS = {
  segoe: ['Segoe UI', '"Segoe UI Variable Text", "Segoe UI", system-ui, sans-serif'], bahn: ['Bahnschrift', 'Bahnschrift, "Segoe UI", sans-serif'],
  georgia: ['Georgia', 'Georgia, serif'], consolas: ['Consolas', 'Consolas, monospace'],
};
let look = { ...DEFAULTS, ...store.get('look') }, artHue = null;
const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
const luminance = c => { const [r, g, b] = c.map(v => (v /= 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return .2126 * r + .7152 * g + .0722 * b; };
function applyLook() {
  const root = document.documentElement, set = (k, v) => root.style.setProperty(k, v);
  const tint = rgb(look.tint), light = luminance(tint) > .3;
  set('--tint', tint.join(', ')); set('--glass', 1 - look.clear / 100); set('--blur', look.blur + 'px'); set('--radius', look.radius + 'px');
  set('--ink', light ? '12, 20, 24' : '255, 255, 255'); set('--text', light ? '#10181d' : '#f3f7f8'); set('--muted', light ? '#38474e' : '#bccacf');
  set('--on-ink', light ? '#f3f7f8' : '#10181d'); set('--veil', light ? .5 : 0); root.style.colorScheme = light ? 'light' : 'dark';
  if (look.accentMode === 'art') { const [hue, sat] = artHue || [193, 47]; set('--accent', `hsl(${hue} ${sat}% ${light ? 28 : 78}%)`); set('--on-accent', light ? '#fff' : '#10181d'); }
  else { set('--accent', look.accent); set('--on-accent', luminance(rgb(look.accent)) > .3 ? '#10181d' : '#fff'); }
  set('--bg-light', look.bgLight / 100); set('--font', FONTS[look.font]?.[1] || FONTS.segoe[1]);
  const zoom = mini ? 1 : look.size / 100;             // the mini player has a fixed size
  root.style.zoom = zoom; set('--vh', 100 / zoom + 'vh');
  const bg = $('#bg'), photo = look.bg === 'photo' && store.get(look.photo);
  bg.className = look.bg; bg.style.backgroundColor = look.bg === 'color' ? look.bgColor : '';
  $('#bg .photo').style.backgroundImage = photo ? `url("${photo}")` : '';
  desktop?.postMessage('titlebar:' + look.tint);
}
function change(patch) {
  look = { ...look, ...patch };
  try { store.set('look', look); } catch { toast('That could not be saved.'); }
  applyLook();
  if ('hotkeys' in patch || 'close' in patch) syncDesktop();
}
async function pickPhoto(file) {
  let img;
  try { img = await createImageBitmap(file); } catch { throw new Error('That file isn’t a picture this app can open.'); }
  const k = Math.min(1, 1920 / Math.max(img.width, img.height)), c = h('canvas', { width: Math.round(img.width * k), height: Math.round(img.height * k) });
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  tidyPhotos();
  const key = 'photo-' + Date.now();                 // its own name, so saved looks keep the picture they were saved with
  try { store.set(key, c.toDataURL('image/jpeg', .82)); } catch { throw new Error('There’s no room for that picture. Delete a saved look that has one, or try a smaller picture.'); }
  change({ bg: 'photo', photo: key });
}
/* Saved looks: everything about the appearance, but not updates, shortcuts or closing. */
const LOOK_KEYS = ['clear', 'blur', 'tint', 'accentMode', 'accent', 'bg', 'bgColor', 'bgLight', 'photo', 'radius', 'size', 'font'];
let looks = store.get('looks') || [];
const appearance = l => Object.fromEntries(LOOK_KEYS.map(k => [k, l[k] ?? DEFAULTS[k]]));
const sameLook = (a, b) => LOOK_KEYS.every(k => a[k] === b[k] || (k === 'photo' && a.bg !== 'photo') || (k === 'bgColor' && a.bg !== 'color') || (k === 'accent' && a.accentMode === 'art'));
function tidyPhotos() {                              // pictures no look uses any more
  const used = new Set([look, ...looks.map(l => l.look)].map(l => 'gp.' + l.photo));
  Object.keys(localStorage).filter(k => k.startsWith('gp.photo') && !used.has(k)).forEach(k => localStorage.removeItem(k));
}
function setLooks(list) { store.set('looks', list); looks = list; }
async function saveLook() {
  const name = await askName('Save this look', 'Save', '', 'Name, such as Night'); if (!name) return false;
  const at = looks.findIndex(l => l.name.toLowerCase() === name.toLowerCase()), entry = { name, look: appearance(look) };
  if (at >= 0 && !await dialog(`Replace “${looks[at].name}”?`, h('p', { class: 'note' }, 'You already have a look with that name.'), 'Replace')) return false;
  setLooks(at >= 0 ? looks.map((l, i) => i === at ? entry : l) : [...looks, entry]);
  toast(`Saved “${name}”`); return true;
}
function optionsPage() {
  const redraw = () => $('.main').replaceChildren(...optionsPage().flat(4).filter(Boolean));
  const field = (label, control, value) => h('label', { class: 'opt' }, h('span', {}, label), control, h('span', { class: 'time' }, value));
  const slider = (label, key, min, max, unit) => {
    const out = h('span', { class: 'time' }, look[key] + unit);
    const el = h('input', { type: 'range', min, max, value: look[key], oninput: () => { fillRange(el); out.textContent = el.value + unit; if (key !== 'size') change({ [key]: +el.value }); }, onchange: () => change({ [key]: +el.value }) });
    fillRange(el); return h('label', { class: 'opt' }, h('span', {}, label), el, out);
  };
  const color = (label, key) => field(label, h('input', { type: 'color', value: look[key], oninput: e => change({ [key]: e.target.value }) }), '');
  const choice = (label, key, options) => h('div', { class: 'opt', role: 'group', 'aria-label': label }, h('span', {}, label), h('div', { class: 'seg' },
    Object.entries(options).map(([v, name]) => h('button', { 'aria-pressed': String(look[key] === v), onclick: () => {
      if (v === 'photo' && !store.get(look.photo)) return photo.click();
      change({ [key]: v }); redraw();
    } }, name))));
  const photo = h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: attempt(async e => { if (e.target.files[0]) { await pickPhoto(e.target.files[0]); redraw(); } }) });
  return [h('h1', {}, 'Options'), h('p', { class: 'note' }, 'Changes show right away and are saved on this PC.'),
    h('h2', {}, 'Quick looks'), h('div', { class: 'looks' }, Object.entries(PRESETS).map(([name, p]) =>
      h('button', { class: 'pill quiet', onclick: () => { const { clear, blur, tint, bgLight } = { ...DEFAULTS, ...p }; change({ clear, blur, tint, bgLight }); redraw(); } }, name))),
    h('h2', {}, 'My looks'), h('div', { class: 'looks' }, looks.map(l => h('span', { class: 'saved' + (sameLook(l.look, appearance(look)) ? ' on' : '') },
      h('button', { 'aria-pressed': String(sameLook(l.look, appearance(look))), onclick: () => { change(l.look); redraw(); } }, h('i', { style: `background:linear-gradient(135deg, ${l.look.accentMode === 'custom' ? l.look.accent : '#a9d3e0'} 50%, ${l.look.tint} 50%)` }), l.name),
      button('close', `Delete ${l.name}`, () => { const old = looks; setLooks(looks.filter(x => x !== l)); redraw(); toast(`Deleted “${l.name}”`, () => { setLooks(old); if (location.hash === '#/options') redraw(); }); }))),
      h('button', { class: 'pill quiet', onclick: attempt(async () => { if (await saveLook()) redraw(); }) }, icon('plus'), 'Save this look')),
    h('h2', {}, 'Glass'), slider('Transparency', 'clear', 0, 100, '%'), slider('Blur', 'blur', 0, 80, 'px'), color('Panel color', 'tint'), slider('Rounded corners', 'radius', 0, 36, 'px'),
    h('h2', {}, 'Highlight color'), choice('Color from', 'accentMode', { art: 'Album art', custom: 'My color' }), look.accentMode === 'custom' && color('My color', 'accent'),
    h('h2', {}, 'Background'), choice('Show', 'bg', { art: 'Album art', color: 'Color', photo: 'My picture' }), photo,
    look.bg === 'color' && color('Background color', 'bgColor'),
    look.bg === 'photo' && h('div', { class: 'opt' }, h('span', {}, 'Picture'), h('div', {}, h('button', { class: 'pill quiet', onclick: () => photo.click() }, 'Choose another'))),
    look.bg !== 'color' && slider('Brightness', 'bgLight', 20, 120, '%'),
    h('h2', {}, 'Text'), slider('Size', 'size', 80, 140, '%'),
    field('Font', h('select', { class: 'field', onchange: e => change({ font: e.target.value }) }, Object.entries(FONTS).map(([k, [name]]) => h('option', { value: k, selected: look.font === k }, name))), ''),
    h('button', { class: 'pill quiet more', onclick: () => { change({ ...DEFAULTS, updates: look.updates, hotkeys: look.hotkeys, close: look.close, open: look.open }); redraw(); } }, 'Reset to default'),
    desktop && [h('h2', {}, 'Global shortcuts'), h('p', { class: 'note' }, 'These work while you’re in a game or another app. Click one, then press the new keys. Backspace clears it, Esc cancels.'),
      choice('Shortcuts', 'hotkeys', { on: 'On', off: 'Off' }), look.hotkeys === 'on' && [keyRows(),
        h('button', { class: 'pill quiet more', onclick: () => { keys = { ...DEFAULT_KEYS }; store.set('keys', keys); syncDesktop(); drawKeys(); } }, 'Reset shortcuts')]],
    h('h2', {}, 'When the app opens'), choice('Your last song', 'open', { paused: 'Waits for you', play: 'Starts playing' }),
    desktop && [h('h2', {}, 'Closing the window'), choice('Clicking X', 'close', { tray: 'Keeps playing', exit: 'Exits the app' }),
      h('p', { class: 'note' }, 'When it keeps playing, you’ll find Glass Player in the tray next to the clock.')],
    desktop && [h('h2', {}, 'Updates'), h('p', { class: 'note' }, `You have version ${window.glassVersion}.`), choice('Check by itself', 'updates', { on: 'On', off: 'Off' }),
      h('button', { class: 'pill quiet more', onclick: () => checkForUpdate(true) }, 'Check now')],
    desktop && [h('h2', {}, 'No sound?'), h('p', { class: 'note' }, 'If songs won’t play in this window, you can run the player in Microsoft Edge instead. You’ll need to connect your account there once.'),
      h('button', { class: 'pill quiet more', onclick: () => desktop.postMessage('edge') }, 'Open in Edge')]];
}

/* ---------- player bar ---------- */
let bar, dragging = false;
const fillRange = el => el.style.setProperty('--p', ((el.value - el.min) / (el.max - el.min) * 100 || 0) + '%');
function buildBar() {
  const b = bar = {
    track: h('div', { class: 'track' }),
    shuffle: button('shuffle', 'Shuffle', act.shuffle), repeat: button('repeat', 'Repeat', act.repeat),
    play: button('play', 'Play', act.toggle, 'big'), like: button('heart', 'Add to Liked Songs', act.like), queue: button('queue', 'Queue', toggleQueue),
    mini: button('mini', 'Mini player', () => setMini(!mini)),
    seek: h('input', { type: 'range', min: 0, max: 1, value: 0, 'aria-label': 'Position in song',
      oninput: () => { dragging = true; b.pos.textContent = time(+b.seek.value); fillRange(b.seek); },
      onchange: () => { dragging = false; if (now.track) act.seek(+b.seek.value); } }),
    vol: h('input', { type: 'range', min: 0, max: 100, value: now.volume, 'aria-label': 'Volume', oninput: () => fillRange(b.vol), onchange: () => act.volume(+b.vol.value) }),
    pos: h('span', { class: 'time' }, '0:00'), dur: h('span', { class: 'time' }, '0:00'),
  };
  return h('footer', { class: 'bar glass' }, b.track,
    h('div', { class: 'mid' }, h('div', { class: 'ctl' }, b.shuffle, button('prev', 'Previous', act.prev), b.play, button('next', 'Next', act.next), b.repeat),
      h('div', { class: 'seek' }, b.pos, b.seek, b.dur)),
    h('div', { class: 'right' }, button('share', 'Share', () => share(now.track)), button('list', 'Add to playlist', () => addToPlaylist(now.track)), b.like, b.queue, button('device', 'Choose a device', devices), button('expand', 'Full screen view', toggleFull), desktop && b.mini, icon('volume'), b.vol));
}
let shown;
function drawBar() {
  tellTray();
  if (!bar) return;
  const t = now.track;
  if (t && shown !== t.uri) {
    shown = t.uri;
    const albumId = t.album && idOf(t.album);
    bar.track.replaceChildren(art(t, 160), h('div', { class: 'meta' },
      h('div', { class: 'title cut' }, albumId ? h('a', { href: '#/album/' + albumId }, t.name) : t.name), h('div', { class: 'muted cut' }, artists(t))));
    document.title = `${t.name} · ${DEVICE_NAME}`;
    if ($('.full')) { toggleFull(); toggleFull(); }
  }
  const label = now.playing ? 'Pause' : 'Play';
  if (bar.play.title !== label || !t) { bar.play.replaceChildren(icon(now.playing ? 'pause' : 'play')); bar.play.title = label; bar.play.setAttribute('aria-label', label); }
  bar.shuffle.classList.toggle('on', now.shuffle); bar.shuffle.setAttribute('aria-pressed', now.shuffle);
  bar.repeat.classList.toggle('on', now.repeat !== 'off'); bar.repeat.classList.toggle('one', now.repeat === 'track');
  bar.repeat.title = { off: 'Repeat', context: 'Repeat: all', track: 'Repeat: one song' }[now.repeat];
  bar.like.classList.toggle('on', !!now.liked); bar.like.title = now.liked ? 'Remove from Liked Songs' : 'Add to Liked Songs';
  if (document.activeElement !== bar.vol) bar.vol.value = now.volume;
  fillRange(bar.vol); tick();
}
function tick() {
  if (now.playing && Date.now() - rememberedAt > 5000) remember();
  if (!bar || dragging) return;
  bar.seek.max = now.dur || 1; bar.seek.value = position(); fillRange(bar.seek);
  bar.pos.textContent = time(position()); bar.dur.textContent = time(now.dur);
}
const devices = attempt(async () => {
  if ($('.menu')) return $('.menu').remove();
  const { devices: list } = await api('/me/player/devices');
  $('.menu')?.remove();
  const menu = h('div', { class: 'menu glass' }, list.length ? list.filter(d => d.id && !d.is_restricted).map(d =>
    h('button', { class: d.is_active ? 'on' : '', onclick: attempt(async () => {
      menu.remove(); await api('/me/player', { method: 'PUT', body: { device_ids: [d.id], play: now.playing } });
      now.device = d.id; toast('Playing on ' + d.name); setTimeout(() => poll(), 900);
    }) }, d.id === localId ? `${d.name} (this window)` : d.name)) : h('p', { class: 'muted' }, 'No devices found. Open Spotify on another device to see it here.'));
  $('.right').append(menu);
});
function toggleFull() {
  if ($('.full')) return $('.full').remove();
  if (!now.track) return toast('Pick a song to start playing.');
  $('.app').append(h('div', { class: 'full glass' }, art(now.track, 640),
    h('div', {}, h('h1', {}, now.track.name), h('p', { class: 'muted' }, now.track.artists?.map(a => a.name).join(', ') || now.track.show?.name)), button('close', 'Close', toggleFull)));
}

/* ---------- start ---------- */
const nav = (href, name, label) => h('a', { class: 'nav', href, title: label }, icon(name), h('span', {}, label));
async function showApp() {
  shown = null; me = null; playlists = [];
  const lists = h('nav', { class: 'lists', 'aria-label': 'Playlists', onmouseleave: () => { if (sortWaiting) drawPlaylists(); } });
  $('#root').replaceChildren(h('div', { class: 'app' },
    h('aside', { class: 'side glass' }, h('nav', {}, nav('#/home', 'home', 'Home'), nav('#/search', 'search', 'Search'), nav('#/liked', 'heart', 'Liked Songs'), nav('#/stats', 'stats', 'Stats'), nav('#/options', 'options', 'Options')),
      lists, h('button', { class: 'nav', title: 'Sign out', onclick: () => logout() }, icon('out'), h('span', {}, 'Sign out'))),
    h('main', { class: 'main glass' }), buildBar()));
  setMini(false); restoreLast(); drawBar(); opening = poll(true); startSdk(); route();
  clearInterval(pollTimer); clearInterval(tickTimer);
  loadHistory(); noted = null;
  pollTimer = setInterval(poll, 5000); tickTimer = setInterval(tick, 250);
  try {
    let page = await api('/me/playlists?limit=50');
    for (;;) {
      playlists.push(...page.items.filter(Boolean)); drawPlaylists();
      if (!page.next) break;
      page = await api(page.next);
    }
  } catch (e) { lists.append(h('p', { class: 'muted' }, 'Playlists didn’t load: ' + e.message)); }
}
function showSetup(msg) {
  bar = null; setMini(false); const saved = store.get('client') || '';
  const input = h('input', { class: 'field', id: 'cid', value: saved, placeholder: '32 letters and numbers', autocomplete: 'off', spellcheck: 'false' });
  $('#root').replaceChildren(h('div', { class: 'setup' }, h('section', { class: 'glass' }, h('h1', {}, 'Connect your Spotify'),
    h('p', { class: 'note' }, 'Spotify needs you to register your own free app before this player can use your account. You need Premium.'),
    h('ol', {},
      h('li', {}, 'Open the ', h('a', { href: 'https://developer.spotify.com/dashboard', target: '_blank', rel: 'noopener' }, 'Spotify developer dashboard'), ' and create an app. Any name works.'),
      h('li', {}, 'For the redirect URI, paste ', h('code', {}, REDIRECT)),
      h('li', {}, 'Tick “Web API” and “Web Playback SDK”, then save.'),
      h('li', {}, 'Copy the Client ID into the box below. You don’t need the client secret.')),
    h('form', { onsubmit: e => {
      e.preventDefault(); const id = input.value.trim();
      if (!/^[0-9a-f]{32}$/i.test(id)) return toast('A Client ID is 32 letters and numbers. Check that you copied all of it.');
      attempt(login)(id);
    } }, h('label', { for: 'cid' }, 'Client ID'), input, h('button', { class: 'pill' }, 'Connect')))));
  if (msg) toast(msg);
}
addEventListener('hashchange', () => { $('.full')?.remove(); route(); });
addEventListener('click', e => { if (!e.target.closest('.right')) $('.menu')?.remove(); });
addEventListener('keydown', e => {
  if ($('dialog')) return;
  if (!bar || e.ctrlKey || e.altKey || e.metaKey) return;
  if (e.key === 'Escape') { if (mini) setMini(false); else if ($('.menu')) $('.menu').remove(); else if ($('.full')) toggleFull(); else if ($('.queue')) toggleQueue(); return; }
  if (e.target.closest('input, select, button, a')) return;
  const keys = { ' ': act.toggle, ArrowRight: () => now.track && act.seek(Math.min(now.dur, position() + 10000)), ArrowLeft: () => now.track && act.seek(Math.max(0, position() - 10000)), n: act.next, p: act.prev, l: act.like, f: toggleFull, q: toggleQueue, s: () => share(now.track), '/': () => location.hash = '#/search', m: () => desktop && setMini(!mini) };
  if (mini && ['f', 'q', 's', '/'].includes(e.key)) return;
  if (keys[e.key]) { e.preventDefault(); keys[e.key](); }
});
applyLook(); syncDesktop(); tidyPhotos();
const autoCheck = () => look.updates === 'on' && !$('#update') && checkForUpdate(false);
setTimeout(autoCheck, 4000); setInterval(autoCheck, 6 * 3600 * 1000);
(async () => {
  try { if (location.pathname === '/callback') await finishLogin(); }
  catch (e) { return showSetup(e.message); }
  store.get('token') ? showApp() : showSetup();
})();
