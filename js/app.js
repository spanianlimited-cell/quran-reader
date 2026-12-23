/* ===========================================================================
   Quran reader - application code
   ---------------------------------------------------------------------------
   There is no framework and no build step. This file runs as-is in the browser.

   Sections, in order:
     1. Configuration      - reciters, constants
     2. Saved preferences  - localStorage, with safe fallbacks
     3. Theme
     4. Surah index        - the browsable list of 114 surahs
     5. Reader             - loading and drawing one surah
     6. Recitation         - the audio player
     7. Settings panel
     8. Event wiring       - clicks, keyboard, routing
     9. Start-up

   Data lives in /data as plain JSON: index.json lists the 114 surahs, and
   1.json ... 114.json each hold one surah's verses. Nothing is fetched from
   another server except the recitation audio in section 6.
   =========================================================================== */

const $ = s => document.querySelector(s);
const el = (t, c) => { const n = document.createElement(t); if (c) n.className = c; return n; };

/* --- 1. Configuration ---------------------------------------------------- */

/* [edition id, display name, bitrate]. Audio is served by the Al Quran Cloud
   CDN; the bitrate must match what that reciter was published at. */
const RECITERS = [
  ['ar.alafasy',            'Mishary Rashid Alafasy',     128],
  ['ar.husary',             'Mahmoud Khalil Al-Husary',   128],
  ['ar.minshawi',           'Mohamed Siddiq al-Minshawi', 128],
  ['ar.minshawimujawwad',   'Al-Minshawi - Mujawwad',      64],
  ['ar.abdulbasit',         'Abdul Basit Abdul Samad',    192],
  ['ar.abdulbasitmujawwad', 'Abdul Basit - Mujawwad',     192],
  ['ar.sudais',             'Abdul Rahman Al-Sudais',     192],
  ['ar.shuraim',            'Saud Al-Shuraim',            128],
  ['ar.ajamy',              'Ahmed ibn Ali al-Ajamy',     128],
  ['ar.hudhaify',           'Ali Al-Hudhaify',            128],
  ['ar.muhammadayoub',      'Muhammad Ayyoub',            128],
  ['ar.muhammadjibreel',    'Muhammad Jibreel',           128],
];

const AUDIO_BASE = 'https://cdn.islamic.network/quran/audio';
const RATES = [0.75, 1, 1.25, 1.5, 2];
const REPEATS = ['off', 'verse', 'surah'];

/* Shown under the search box: the passages people come back to most, so the
   commonest journeys are one tap rather than a search. [label, surah, verse?] */
const QUICK = [
  ['Ya-Sin', 36],
  ['Al-Mulk', 67],
  ['Al-Kahf', 18],
  ['Ar-Rahman', 55],
  ['Ayat al-Kursi', 2, 255],
];

/* "2:255", "2 255" or "2.255" - a verse someone wants to go straight to. */
const VERSE_REF = /^(\d{1,3})\s*[:.\s]\s*(\d{1,3})$/;

const CREDITS =
  'Uthmani text from <a href="https://quranenc.com/en/home" target="_blank" rel="noopener">The Noble Qur\u2019an Encyclopedia</a>; ' +
  'transliteration from <a href="https://tanzil.net/trans/en.transliteration" target="_blank" rel="noopener">Tanzil</a>, ' +
  'via the <a href="https://www.npmjs.com/package/quran-json" target="_blank" rel="noopener">quran-json</a> dataset (CC BY-SA 4.0). ' +
  'Recitations from the <a href="https://alquran.cloud/cdn" target="_blank" rel="noopener">Al Quran Cloud</a> CDN.';

/* --- 2. Saved preferences ------------------------------------------------ */

/* localStorage can be unavailable or throw (private windows, embedded frames),
   so every read and write is guarded and falls back to a default. */
const store = {
  get(k, d) {
    try { const v = localStorage.getItem('mishkat.' + k); return v === null ? d : JSON.parse(v); }
    catch { return d; }
  },
  set(k, v) {
    try { localStorage.setItem('mishkat.' + k, JSON.stringify(v)); } catch {}
  }
};

const prefs = {
  mode:   store.get('mode', 'verse'),     // 'verse' or 'flow'
  asize:  store.get('asize', 32),         // Arabic size in px
  tr:     store.get('tr', true),          // show translation
  tl:     store.get('tl', false),         // show transliteration
  rec:    store.get('rec', 'ar.alafasy'),
  rate:   store.get('rate', 1),           // playback speed
  repeat: store.get('repeat', 'off'),     // 'off' | 'verse' | 'surah'
  follow: store.get('follow', true),      // scroll to the verse being recited
  cont:   store.get('cont', true),        // roll on into the next surah
  theme:  store.get('theme', null),       // null means follow the system
};

let index = [];                        // the 114 surahs, from data/index.json
let sura = null;                       // the surah currently open
let marks = store.get('marks', []);    // bookmarks, as "surah:verse" strings
let audioOK = true;                    // set false if audio cannot be reached
let noted = false;                     // have we explained that already?

function applyPrefs() {
  document.body.classList.toggle('flow', prefs.mode === 'flow');
  document.body.classList.toggle('hide-tr', !prefs.tr);
  document.body.classList.toggle('hide-tl', !prefs.tl);
  document.documentElement.style.setProperty('--asize', prefs.asize + 'px');
  $('#asz').value = prefs.asize;
  $('#asz-out').textContent = prefs.asize;
  for (const b of document.querySelectorAll('#seg-mode button')) b.classList.toggle('on', b.dataset.v === prefs.mode);
  setSwitch($('#sw-tr'), prefs.tr);
  setSwitch($('#sw-tl'), prefs.tl);
  setSwitch($('#sw-follow'), prefs.follow);
  setSwitch($('#sw-cont'), prefs.cont);
  $('#rec').value = prefs.rec;
  drawRate();
  drawRepeat();
}

function setSwitch(n, on) {
  n.classList.toggle('on', on);
  n.setAttribute('aria-checked', String(on));
}

/* --- 3. Theme ------------------------------------------------------------ */

function setTheme(t) {
  document.documentElement.dataset.theme = t;
  $('#theme-ico').innerHTML = t === 'dark'
    ? '<circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2M12 19.5v2M4.2 4.2l1.4 1.4M18.4 18.4l1.4 1.4M2.5 12h2M19.5 12h2M4.2 19.8l1.4-1.4M18.4 5.6l1.4-1.4"/>'
    : '<path d="M21 13A8.5 8.5 0 1 1 11 3a6.6 6.6 0 0 0 10 10Z"/>';
}

setTheme(prefs.theme || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'));

/* --- 4. Surah index ------------------------------------------------------ */

function drawIndex(q = '') {
  const box = $('#list');
  box.textContent = '';
  const t = q.trim().toLowerCase();

  /* A verse reference gets its own row at the top, so "2:255" takes you
     straight to the verse rather than just to the surah. */
  const ref = VERSE_REF.exec(t);
  if (ref) {
    const id = +ref[1], verse = +ref[2];
    const s = index.find(x => x.id === id);
    if (s && verse >= 1 && verse <= s.count) {
      const r = el('button', 'row');
      const n = el('span', 'num'); n.textContent = s.id;
      const m = el('span', 'row-mid');
      const b = el('b'); b.textContent = 'Go to ' + s.latin + ' ' + id + ':' + verse;
      const sub = el('span'); sub.textContent = 'Verse ' + verse + ' of ' + s.count;
      m.append(b, sub);
      const a = el('span', 'row-ar'); a.textContent = s.name; a.setAttribute('translate', 'no');
      r.append(n, m, a);
      r.addEventListener('click', () => go(id, verse));
      box.append(r);
    }
  }

  const hits = index.filter(s =>
    !t || String(s.id) === t ||
    s.latin.toLowerCase().includes(t) ||
    s.meaning.toLowerCase().includes(t) ||
    s.name.includes(t));

  if (!hits.length && !box.children.length) {
    const e = el('p', 'empty');
    e.textContent = 'Nothing matched \u201C' + q + '\u201D \u2014 try a surah name, its meaning, or a number like 18 or 2:255';
    box.append(e);
    return;
  }

  for (const s of hits) {
    const r = el('button', 'row');
    const n = el('span', 'num'); n.textContent = s.id;
    const m = el('span', 'row-mid');
    const b = el('b'); b.textContent = s.latin;
    const sub = el('span');
    sub.textContent = s.meaning + ' \u00B7 ' + s.count + ' verses \u00B7 ' + (s.type === 'meccan' ? 'Meccan' : 'Medinan');
    m.append(b, sub);
    const a = el('span', 'row-ar'); a.textContent = s.name; a.setAttribute('translate', 'no');
    r.append(n, m, a);
    r.addEventListener('click', () => go(s.id));
    box.append(r);
  }
}

function showIndex() {
  $('#reader').classList.remove('on');
  $('#hero').style.display = '';
  $('#list').style.display = '';
  $('#now').textContent = 'The Qur\u2019an';
  drawResume();
  if (location.hash !== '#surahs') history.replaceState(null, '', '#surahs');
}

/* The card that carries a reader back to where they stopped. Redrawn every
   time the index is shown, so it is current after a reading session. */
function drawResume() {
  const box = $('#resume');
  const last = store.get('last', null);
  const s = last && index.find(x => x.id === last.id);
  if (!s) { box.hidden = true; box.textContent = ''; return; }

  box.hidden = false;
  box.textContent = '';
  const b = el('button');
  b.setAttribute('aria-label', 'Continue reading ' + s.latin + ' verse ' + last.verse);

  const mark = el('span', 'r-mark');
  mark.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h12v18l-6-5-6 5z"/></svg>';

  const txt = el('span', 'r-txt');
  const small = el('small'); small.textContent = 'Carry on where you left off';
  const name = el('b'); name.textContent = s.latin + ' \u00B7 verse ' + last.verse;
  txt.append(small, name);

  const ar = el('span', 'r-ar');
  ar.textContent = s.name;
  ar.setAttribute('translate', 'no');

  b.append(mark, txt, ar);
  b.addEventListener('click', () => go(last.id, last.verse));
  box.append(b);
}

/* One-tap routes to the passages people return to most. */
function drawHints() {
  const box = $('#hints');
  box.textContent = '';
  for (const [label, id, verse] of QUICK) {
    const b = el('button');
    b.textContent = label;
    b.addEventListener('click', () => go(id, verse));
    box.append(b);
  }
}

/* --- 5. Reader ----------------------------------------------------------- */

const ORNAMENT = `<svg class="orn" viewBox="0 0 300 26" aria-hidden="true" preserveAspectRatio="xMidYMid meet"><g fill="none" stroke="currentColor" stroke-width="1"><path d="M0 13h108M192 13h108"/><path d="M0 9.5h108M192 9.5h108" opacity=".45"/><path d="M150 3.5 154 11.5 162 13 154 14.5 150 22.5 146 14.5 138 13 146 11.5Z"/><circle cx="150" cy="13" r="4"/><path d="M122 13l5-4v8zM178 13l-5-4v8z"/></g></svg>`;

const toArabicDigits = n => String(n).replace(/\d/g, d => '\u0660\u0661\u0662\u0663\u0664\u0665\u0666\u0667\u0668\u0669'[d]);

async function go(id, verse) {
  const s = index.find(x => x.id === id);
  if (!s) return false;

  let data;
  try {
    const r = await fetch('data/' + id + '.json');
    if (!r.ok) throw new Error(r.status);
    data = await r.json();
  } catch {
    $('#verses').innerHTML = '<p class="empty">That surah could not be loaded. Check your connection and try again.</p>';
    return false;
  }

  sura = data;
  $('#hero').style.display = 'none';
  $('#list').style.display = 'none';
  $('#reader').classList.add('on');
  $('#now').textContent = s.latin;
  store.set('last', { id, verse: verse || 1 });

  /* --- heading --- */
  const h = $('#sura-head');
  h.innerHTML = ORNAMENT;
  const ar = el('p', 'ar'); ar.textContent = s.name; ar.setAttribute('translate', 'no');
  const la = el('p', 'la'); la.textContent = 'Surah ' + s.id + ' \u00B7 ' + s.latin;
  const mn = el('p', 'mn');
  mn.textContent = '\u201C' + s.meaning + '\u201D \u00B7 ' + s.count + ' verses \u00B7 revealed in ' + (s.type === 'meccan' ? 'Mecca' : 'Medina');
  h.append(ar, la, mn);

  if (audioOK) {
    const listen = el('button', 'listen');
    listen.id = 'btn-listen';
    listen.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.5v15l12-7.5z"/></svg><span>Listen to this surah</span>';
    listen.addEventListener('click', () => playFrom(1, true));
    h.append(listen);
  }

  /* --- verses --- */
  const box = $('#verses');
  box.textContent = '';

  /* Surah 1 opens with the basmala as its own first verse, and surah 9 has
     none at all, so the standing line is drawn for every other surah. */
  if (id !== 1 && id !== 9) {
    const b = el('p', 'bism');
    b.textContent = '\u0628\u0650\u0633\u06E1\u0645\u0650 \u0671\u0644\u0644\u0651\u064E\u0647\u0650 \u0671\u0644\u0631\u0651\u064E\u062D\u06E1\u0645\u064E\u0670\u0646\u0650 \u0671\u0644\u0631\u0651\u064E\u062D\u0650\u064A\u0645\u0650';
    b.setAttribute('translate', 'no');
    box.append(b);
  }

  for (const v of data.verses) box.append(verseNode(v, id));
  drawNav(id);

  if (verse) setTimeout(() => focusVerse(verse, false), 60);
  else scrollTo({ top: 0 });
  if (location.hash !== '#s-' + id) history.replaceState(null, '', '#s-' + id);
  return true;
}

function verseNode(v, id) {
  const w = el('div', 'verse');
  w.id = 'v' + v.n;
  w.dataset.n = v.n;

  const a = el('p', 'ayah');
  a.setAttribute('translate', 'no');
  a.append(document.createTextNode(v.a + ' '));
  const mk = el('span', 'mk');
  mk.textContent = toArabicDigits(v.n);
  mk.setAttribute('aria-hidden', 'true');
  a.append(mk);
  w.append(a);

  const tr = el('p', 'tr'); tr.textContent = v.t; w.append(tr);
  const tl = el('p', 'tl'); tl.textContent = v.r; w.append(tl);

  const tools = el('div', 'vtools');

  if (audioOK) {
    const play = el('button', 'v-play');
    play.title = 'Play this verse';
    play.setAttribute('aria-label', 'Play verse ' + v.n);
    play.innerHTML = '<svg viewBox="0 0 24 24"><path d="M7 4.5v15l12-7.5z"/></svg>';
    play.addEventListener('click', () => playFrom(v.n));
    tools.append(play);
  }

  const key = id + ':' + v.n;
  const mark = el('button');
  mark.title = 'Bookmark';
  mark.setAttribute('aria-label', 'Bookmark verse ' + v.n);
  mark.classList.toggle('on', marks.includes(key));
  mark.innerHTML = '<svg viewBox="0 0 24 24"><path d="M6 3h12v18l-6-5-6 5z"/></svg>';
  mark.addEventListener('click', () => {
    const i = marks.indexOf(key);
    if (i < 0) marks.push(key); else marks.splice(i, 1);
    mark.classList.toggle('on', i < 0);
    store.set('marks', marks);
  });

  const copy = el('button');
  copy.title = 'Copy';
  copy.setAttribute('aria-label', 'Copy verse ' + v.n);
  copy.innerHTML = '<svg viewBox="0 0 24 24"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h8"/></svg>';
  copy.addEventListener('click', async () => {
    const text = v.a + '\n\n' + v.t + '\n\n\u2014 Qur\u2019an ' + id + ':' + v.n;
    try {
      await navigator.clipboard.writeText(text);
      copy.classList.add('on');
      setTimeout(() => copy.classList.remove('on'), 1200);
    } catch {}
  });

  const n = el('span', 'vn');
  n.textContent = id + ':' + v.n;
  tools.append(mark, copy, n);
  w.append(tools);
  return w;
}

function drawNav(id) {
  const n = $('#nav');
  n.textContent = '';
  const mk = (to, side) => {
    const b = el('button');
    const s = index.find(x => x.id === to);
    if (!s) { b.disabled = true; return b; }
    b.innerHTML = '<span>' + (side === 'prev' ? '\u2190 Previous' : 'Next \u2192') + '</span>';
    const t = el('b'); t.textContent = s.latin;
    b.append(t);
    b.addEventListener('click', () => go(to));
    return b;
  };
  n.append(mk(id - 1, 'prev'), mk(id + 1, 'next'));
}

function focusVerse(n, smooth = true) {
  const node = document.getElementById('v' + n);
  if (!node) return;
  for (const x of document.querySelectorAll('.verse.lit')) x.classList.remove('lit');
  node.classList.add('lit');
  const y = node.getBoundingClientRect().top + scrollY - (innerHeight * 0.3);
  scrollTo({ top: Math.max(0, y), behavior: smooth ? 'smooth' : 'auto' });
}

function clearLit() {
  for (const x of document.querySelectorAll('.verse.lit')) x.classList.remove('lit');
}

/* --- 6. Recitation ------------------------------------------------------- */

const audio = new Audio();
audio.preload = 'auto';
let cur = 0;                 // verse number being recited, 0 when stopped
let warm = null;             // hidden element that pre-loads the next verse
let bismillahPending = false; // true while the basmala plays before verse 1

const ICON_PAUSE = '<svg viewBox="0 0 24 24"><path d="M9 5v14M15 5v14"/></svg>';
const ICON_PLAY  = '<svg viewBox="0 0 24 24"><path d="M7 4.5v15l12-7.5z"/></svg>';

const reciter = () => RECITERS.find(x => x[0] === prefs.rec) || RECITERS[0];

/* Each verse has a number from 1 to 6236 across the whole Quran. A surah's
   "start" field holds its first such number, so verse n of this surah is
   file start + n - 1. */
function verseUrl(n, s = sura) {
  const r = reciter();
  return AUDIO_BASE + '/' + r[2] + '/' + r[0] + '/' + (s.start + n - 1) + '.mp3';
}

/* Every surah but At-Tawbah opens with the basmala, and reciters say it before
   the first verse. It isn't a numbered verse anywhere except in Al-Fatihah,
   where it IS verse 1 - global ayah 1 - so that recording is the basmala on
   its own, and we play it ahead of verse 1 of the other surahs. */
const needsBismillah = s => s && s.id !== 1 && s.id !== 9;

function bismillahUrl() {
  const r = reciter();
  return AUDIO_BASE + '/' + r[2] + '/' + r[0] + '/1.mp3';
}

/* Fetching the next verse while the current one plays keeps the gap between
   verses short, which matters a great deal when listening to a whole surah. */
function preloadNext(n) {
  if (!sura) { warm = null; return; }
  /* While the basmala plays, the next thing needed is verse 1 itself. */
  const next = bismillahPending ? n : n + 1;
  if (next > sura.count) { warm = null; return; }
  warm = new Audio();
  warm.preload = 'auto';
  warm.src = verseUrl(next);
}

/* withBismillah: true when starting a surah from its beginning, so the basmala
   is recited first. False when the listener picked a single verse, or when a
   repeat is looping one verse. */
function playFrom(n, withBismillah = false) {
  if (!sura || !audioOK) return;
  cur = n;
  bismillahPending = withBismillah && n === 1 && needsBismillah(sura);
  audio.src = bismillahPending ? bismillahUrl() : verseUrl(n);
  audio.playbackRate = prefs.rate;
  audio.play().then(() => {
    openPlayer(true);
    drawNowPlaying();
    $('#p-play').innerHTML = ICON_PAUSE;
    $('#p-play').setAttribute('aria-label', 'Pause');
    if (prefs.follow) focusVerse(n); else highlightOnly(n);
    preloadNext(n);
  }).catch(failAudio);
}

function highlightOnly(n) {
  clearLit();
  const node = document.getElementById('v' + n);
  if (node) node.classList.add('lit');
}

function drawNowPlaying() {
  const where = bismillahPending ? 'Bismillah' : sura.id + ':' + cur;
  $('#p-lbl').textContent = sura.latin + ' ' + where + ' \u00B7 ' + reciter()[1];
  if ('mediaSession' in navigator) {
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: bismillahPending ? 'Bismillah' : 'Verse ' + cur,
        artist: reciter()[1],
        album: 'Surah ' + sura.id + ' \u00B7 ' + sura.latin,
      });
    } catch {}
  }
}

/* What happens when a verse finishes. */
audio.addEventListener('ended', async () => {
  if (!sura) return;
  /* The basmala just finished; go on to verse 1 itself. */
  if (bismillahPending) { playFrom(1); return; }
  if (prefs.repeat === 'verse') { playFrom(cur); return; }
  if (cur < sura.count) { playFrom(cur + 1); return; }
  if (prefs.repeat === 'surah') { playFrom(1, true); return; }
  if (prefs.cont && sura.id < 114) {
    const ok = await go(sura.id + 1);
    if (ok) { playFrom(1, true); return; }
  }
  stopAudio();
});

audio.addEventListener('timeupdate', () => {
  const d = audio.duration;
  if (!d || !isFinite(d)) return;
  const pc = (audio.currentTime / d) * 100;
  $('#p-fill').style.width = pc + '%';
  $('#p-bar').setAttribute('aria-valuenow', Math.round(pc));
});

audio.addEventListener('error', failAudio);

/* Some places this page can run - a sandboxed preview frame, an offline
   machine - cannot reach the audio CDN. Rather than leave dead buttons,
   remove them and explain once. */
function failAudio() {
  if (!audioOK) return;
  audioOK = false;
  openPlayer(false);
  for (const b of document.querySelectorAll('.v-play, #btn-listen')) b.remove();
  if (!noted) {
    noted = true;
    $('#note').innerHTML =
      '<strong>Recitation unavailable here.</strong> This copy cannot reach the audio server, ' +
      'which happens inside a preview frame or with no connection. It works once the site is hosted normally.<br><br>' + CREDITS;
  }
}

function stopAudio() {
  audio.pause();
  audio.removeAttribute('src');
  cur = 0;
  warm = null;
  bismillahPending = false;
  clearLit();
  openPlayer(false);
}

function openPlayer(on) {
  $('#player').classList.toggle('on', on);
  document.body.classList.toggle('playing', on);
}

function drawRate() {
  $('#p-rate').textContent = prefs.rate + '\u00D7';
  audio.playbackRate = prefs.rate;
}

function drawRepeat() {
  const b = $('#p-rep'), badge = $('#p-badge');
  b.classList.toggle('on', prefs.repeat !== 'off');
  badge.hidden = prefs.repeat === 'off';
  badge.textContent = prefs.repeat === 'verse' ? '1' : 'S';
  b.setAttribute('aria-label', 'Repeat: ' + prefs.repeat);
}

/* Lock-screen and headphone controls, where the browser offers them. */
if ('mediaSession' in navigator) {
  const ms = navigator.mediaSession;
  try {
    ms.setActionHandler('play', () => { audio.play(); $('#p-play').innerHTML = ICON_PAUSE; });
    ms.setActionHandler('pause', () => { audio.pause(); $('#p-play').innerHTML = ICON_PLAY; });
    ms.setActionHandler('previoustrack', () => { if (cur > 1) playFrom(cur - 1); });
    ms.setActionHandler('nexttrack', () => { if (sura && cur < sura.count) playFrom(cur + 1); });
  } catch {}
}

/* --- 7. Settings panel --------------------------------------------------- */

function openPanel(on) {
  $('#panel').classList.toggle('on', on);
  $('#panel').setAttribute('aria-hidden', String(!on));
  $('#scrim').classList.toggle('on', on);
}

/* --- 8. Event wiring ----------------------------------------------------- */

$('#btn-index').addEventListener('click', showIndex);
$('#btn-prefs').addEventListener('click', () => openPanel(!$('#panel').classList.contains('on')));
$('#scrim').addEventListener('click', () => openPanel(false));

$('#btn-theme').addEventListener('click', () => {
  const t = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  prefs.theme = t;
  store.set('theme', t);
  setTheme(t);
});

/* While someone is searching, the suggestions and the resume card are noise. */
$('#seek').addEventListener('input', e => {
  const q = e.target.value;
  showIndex();
  drawIndex(q);
  const searching = q.trim().length > 0;
  $('#hints').style.display = searching ? 'none' : '';
  if (searching) $('#resume').hidden = true;
});

$('#seg-mode').addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b) return;
  prefs.mode = b.dataset.v;
  store.set('mode', prefs.mode);
  applyPrefs();
});

$('#asz').addEventListener('input', e => {
  prefs.asize = +e.target.value;
  store.set('asize', prefs.asize);
  applyPrefs();
});

$('#sw-tr').addEventListener('click', () => { prefs.tr = !prefs.tr; store.set('tr', prefs.tr); applyPrefs(); });
$('#sw-tl').addEventListener('click', () => { prefs.tl = !prefs.tl; store.set('tl', prefs.tl); applyPrefs(); });
$('#sw-follow').addEventListener('click', () => { prefs.follow = !prefs.follow; store.set('follow', prefs.follow); applyPrefs(); });
$('#sw-cont').addEventListener('click', () => { prefs.cont = !prefs.cont; store.set('cont', prefs.cont); applyPrefs(); });

/* Changing reciter mid-listen restarts the same verse in the new voice. */
$('#rec').addEventListener('change', e => {
  prefs.rec = e.target.value;
  store.set('rec', prefs.rec);
  if (cur) playFrom(cur);
});

$('#p-play').addEventListener('click', () => {
  if (audio.paused) {
    audio.play().catch(failAudio);
    $('#p-play').innerHTML = ICON_PAUSE;
    $('#p-play').setAttribute('aria-label', 'Pause');
  } else {
    audio.pause();
    $('#p-play').innerHTML = ICON_PLAY;
    $('#p-play').setAttribute('aria-label', 'Play');
  }
});

$('#p-next').addEventListener('click', () => { if (sura && cur < sura.count) playFrom(cur + 1); });
$('#p-prev').addEventListener('click', () => { if (cur > 1) playFrom(cur - 1); });
$('#p-stop').addEventListener('click', stopAudio);

$('#p-rate').addEventListener('click', () => {
  prefs.rate = RATES[(RATES.indexOf(prefs.rate) + 1) % RATES.length];
  store.set('rate', prefs.rate);
  drawRate();
});

$('#p-rep').addEventListener('click', () => {
  prefs.repeat = REPEATS[(REPEATS.indexOf(prefs.repeat) + 1) % REPEATS.length];
  store.set('repeat', prefs.repeat);
  drawRepeat();
});

/* Seeking within the verse, by click or by arrow keys on the bar. */
function seekTo(clientX) {
  const bar = $('#p-bar').getBoundingClientRect();
  const d = audio.duration;
  if (!d || !isFinite(d)) return;
  audio.currentTime = Math.min(1, Math.max(0, (clientX - bar.left) / bar.width)) * d;
}
$('#p-bar').addEventListener('click', e => seekTo(e.clientX));
$('#p-bar').addEventListener('keydown', e => {
  if (e.key === 'ArrowRight') { e.preventDefault(); audio.currentTime += 3; }
  if (e.key === 'ArrowLeft')  { e.preventDefault(); audio.currentTime -= 3; }
});

addEventListener('scroll', () => $('#bar').classList.toggle('scrolled', scrollY > 8), { passive: true });

addEventListener('keydown', e => {
  if (e.key === 'Escape') { openPanel(false); return; }
  if (/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
  if (e.key === '/') { e.preventDefault(); showIndex(); $('#seek').focus(); }
  if (e.key === ' ' && cur) { e.preventDefault(); $('#p-play').click(); return; }
  if (!sura) return;
  if (e.key === 'ArrowRight' || e.key === 'j') { e.preventDefault(); if (sura.id < 114) go(sura.id + 1); }
  if (e.key === 'ArrowLeft'  || e.key === 'k') { e.preventDefault(); if (sura.id > 1) go(sura.id - 1); }
});

addEventListener('hashchange', route);

function route() {
  const h = location.hash.replace('#', '');
  const m = /^s-(\d{1,3})$/.exec(h);
  if (m && +m[1] >= 1 && +m[1] <= 114) go(+m[1]);
  else showIndex();
}

/* --- 9. Start-up --------------------------------------------------------- */

async function start(hot) {
  $('#rec').innerHTML = RECITERS.map(r => '<option value="' + r[0] + '">' + r[1] + '</option>').join('');
  $('#note').innerHTML = CREDITS;
  applyPrefs();

  try {
    const r = await fetch('data/index.json');
    index = await r.json();
  } catch {
    $('#list').innerHTML = '<p class="empty">The surah index could not be loaded.</p>';
    return;
  }

  drawIndex();
  drawHints();
  drawResume();

  if (hot && hot.surah) go(hot.surah, hot.verse);
  else route();
}

/* window.claude.hot exists only inside the Claude artifact viewer, where it
   restores the open surah after the page is republished. Everywhere else the
   page simply starts. */
window.claude?.hot?.snapshot(() => ({ surah: sura?.id, verse: cur || undefined }));
if (window.claude?.hot?.ready) window.claude.hot.ready(start);
else start({});
