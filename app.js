// The engine, from Skolappar's starter: rounds, feedback, sound, recorded speech, reward and progress
// kept on the device. Extended for this app: a board of animals to listen to, three quiz games where an
// animal is tapped or dragged, and a short "today" summary for the adult. The content is in tasks.js.
import { APP, ANIMALS, GAMES, makeBoard, makeRound } from './tasks.js';

const $ = (id) => document.getElementById(id);
const screens = ['start', 'board', 'play', 'done'];
const show = (name) => {
  screens.forEach((s) => { $(s).hidden = s !== name; });
  $('home').hidden = name === 'start';
  $('pips').hidden = name !== 'play' && name !== 'board';
};
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const shuffle = (list) => list.map((v) => [Math.random(), v]).sort((a, b) => a[0] - b[0]).map(([, v]) => v);
const reduced = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const restart = (el, cls) => { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); };

// ---- progress, on this device only (no account, nothing leaves the device) ----
const store = {
  read() {
    try { return JSON.parse(localStorage.getItem(APP.storageKey)) || {}; } catch { return {}; }
  },
  write(patch) {
    try { localStorage.setItem(APP.storageKey, JSON.stringify({ ...this.read(), ...patch })); } catch { /* private mode: play without saving */ }
  },
};
const todayKey = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

// ---- what the maker learns: anonymous counts through skolappar's snippet (kotten.js), if it is loaded ----
const report = (name, value) => window.skolappar?.event(name, value);

// ---- the revision: from skolappar:version and skolappar:updated in <head>, shown on the start screen ----
(() => {
  const meta = (name) => document.querySelector(`meta[name="skolappar:${name}"]`)?.content?.trim();
  const at = $('version');
  if (at && meta('version')) at.textContent = `Version ${meta('version')}${meta('updated') ? ` · uppdaterad ${meta('updated')}` : ''}`;
})();

// ---- sound: small tones made in the browser ----
let soundOn = store.read().sound !== false;
let ctx;
function tone(notes) {
  if (!soundOn) return;
  try {
    ctx ||= new (window.AudioContext || window.webkitAudioContext)();
    let at = ctx.currentTime;
    for (const [hz, seconds] of notes) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.frequency.value = hz;
      gain.gain.setValueAtTime(0.12, at);
      gain.gain.exponentialRampToValueAtTime(0.001, at + seconds);
      osc.connect(gain).connect(ctx.destination);
      osc.start(at);
      osc.stop(at + seconds);
      at += seconds * 0.8;
    }
  } catch { /* no sound on this device: the app works without it */ }
}
const sounds = {
  right: () => tone([[660, 0.12], [880, 0.2]]),
  wrong: () => tone([[260, 0.2]]),
  pop: () => tone([[520, 0.08], [780, 0.1]]),
  done: () => tone([[523, 0.12], [659, 0.12], [784, 0.12], [1047, 0.3]]),
};
function paintSound() {
  $('sound').textContent = soundOn ? '🔊' : '🔇';
  $('sound').setAttribute('aria-pressed', String(soundOn));
  $('sound').setAttribute('aria-label', soundOn ? 'Ljud på' : 'Ljud av');
}

// ---- speech: recorded lines (ljud/<id>.mp3), one audio element reused so a tablet lets it play after
// the first tap. No browser speech: without a file, or with the sound off, nothing is read aloud.
// While a line plays, <body> has the class "talking" (the sound card and the animals move with it). ----
const voice = new Audio();
voice.preload = 'auto';
let voiceDone = null;
function speak(id) {
  if (voiceDone) { voiceDone(); voiceDone = null; }
  voice.pause();
  if (!soundOn || !id) return Promise.resolve();
  return new Promise((resolve) => {
    let finished = false;
    const end = () => {
      if (finished) return;
      finished = true; clearTimeout(guard);
      voice.onended = voice.onerror = null;
      if (voiceDone === end) { voiceDone = null; document.body.classList.remove('talking'); }
      resolve();
    };
    const guard = setTimeout(end, 15000);
    voiceDone = end;
    voice.onended = end;
    voice.onerror = end;
    voice.src = `ljud/${id}.mp3`;
    document.body.classList.add('talking');
    voice.play().catch(end);
  });
}

// ---- Kotten, the coach ----
const coach = (mood) => { $('coach-img').src = `bilder/kotten/${mood}.svg`; };

// ---- a round ----
// level events: lyssna 1, ljud 2–4, bor 5–6, ungar 7–8
const LEVELS = { lyssna: [0, 1], ljud: [1, 3], bor: [4, 2], ungar: [6, 2] }; // [offset, highest level]
let round = null; // { game, level, tasks, index, firstTry, tries, busy, token, seen }

function paintPips(done, total) {
  const el = $('pips');
  el.replaceChildren();
  for (let i = 0; i < total; i++) {
    const pip = document.createElement('span');
    pip.className = i < done ? 'pip full' : i === done ? 'pip now' : 'pip';
    pip.textContent = i < done ? '★' : '';
    el.append(pip);
  }
  el.setAttribute('aria-valuenow', String(done));
  el.setAttribute('aria-valuemax', String(total));
}

function startGame(game) {
  const levels = store.read().levels || {};
  const level = Math.min(levels[game] || 1, LEVELS[game][1]);
  round = { game, level, index: 0, firstTry: 0, tries: 0, busy: false, token: Symbol('round'), seen: [] };
  report('round_start');
  report('level', LEVELS[game][0] + level);
  if (game === 'lyssna') { startBoard(); return; }
  round.tasks = makeRound(game, level);
  round.total = round.tasks.length;
  show('play');
  $('play').dataset.game = game;
  showTask();
}

// ---- game 1: a board of animals; tap each one to hear it ----
function startBoard() {
  const ids = makeBoard();
  round.total = ids.length;
  round.heard = new Set();
  const board = $('animals');
  board.replaceChildren();
  board.className = `board n${ids.length}`;
  ids.forEach((id, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'critter';
    b.dataset.id = id;
    b.style.setProperty('--i', i);
    b.setAttribute('aria-label', `${ANIMALS[id].alt} – tryck och lyssna`);
    b.innerHTML = `<img src="bilder/${id}.svg" alt="" draggable="false"><span class="sign" aria-hidden="true">✓</span>`;
    b.addEventListener('click', () => hear(b, id));
    board.append(b);
  });
  show('board');
  paintPips(0, round.total);
  speak('utforska');
}

async function hear(button, id) {
  if (!round || round.game !== 'lyssna' || round.busy) return;
  const token = round.token;
  for (const c of $('animals').children) c.classList.remove('speaking');
  button.classList.add('speaking');
  restart(button, 'hop');
  sounds.pop();
  if (!round.seen.includes(id)) round.seen.push(id);
  const first = !round.heard.has(id);
  round.heard.add(id);
  button.classList.add('heard');
  paintPips(round.heard.size, round.total);
  if (round.heard.size === round.total && first) {
    // the last new animal: let it finish speaking, then celebrate
    round.busy = true;
    await speak(`e-${id}`);
    if (round?.token !== token) return;
    await wait(soundOn ? 500 : 1400);
    if (round?.token !== token) return;
    round.firstTry = round.total;
    finish();
    return;
  }
  await speak(`e-${id}`);
  if (round?.token === token) button.classList.remove('speaking');
}

// ---- the quiz games ----
function showTask() {
  const task = round.tasks[round.index];
  round.tries = 0;
  round.busy = false;
  coach(task.kind === 'sound' ? 'granskar' : 'vantar');
  $('say').textContent = task.text;
  paintPips(round.index, round.total);
  const stage = $('stage');
  stage.replaceChildren();
  // the card: a sound to listen to, a place, or a baby animal
  const card = document.createElement(task.kind === 'sound' ? 'button' : 'div');
  card.className = `thing ${task.kind}`;
  if (task.kind === 'sound') {
    card.type = 'button';
    card.id = 'listen';
    card.setAttribute('aria-label', 'Hör ljudet igen');
    card.innerHTML = '<span class="waves" aria-hidden="true"><i></i><i></i><i></i></span><span class="big-ear" aria-hidden="true">👂</span><span class="mystery" aria-hidden="true">?</span>';
    card.addEventListener('click', () => { if (!round.busy) speak(task.sound); });
  } else {
    card.innerHTML = `<img src="bilder/${task.picture}.svg" alt="${task.pictureAlt}" class="${task.small ? 'small' : ''}" draggable="false">`;
  }
  const row = document.createElement('div');
  row.className = `options n${task.options.length}`;
  task.options.forEach((option, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'option';
    b.dataset.id = option.id;
    b.style.setProperty('--i', i);
    b.setAttribute('aria-label', option.alt);
    b.innerHTML = `<img src="bilder/${option.img}.svg" alt="" draggable="false"><span class="sign" aria-hidden="true"></span>`;
    dragOrTap(b, card, () => pickOption(b, task));
    row.append(b);
  });
  stage.append(card, row);
  speak(task.sound);
}

// A tap chooses; a drag that ends on the card chooses too. Pointer events: finger, pen and mouse.
function dragOrTap(button, target, choose) {
  let start = null, ghost = null;
  button.addEventListener('pointerdown', (e) => {
    if (button.disabled || round.busy) return;
    start = { x: e.clientX, y: e.clientY, id: e.pointerId };
    try { button.setPointerCapture(e.pointerId); } catch { /* fine */ }
  });
  button.addEventListener('pointermove', (e) => {
    if (!start || e.pointerId !== start.id) return;
    const dx = e.clientX - start.x, dy = e.clientY - start.y;
    if (!ghost && Math.hypot(dx, dy) > 12) {
      const r = button.getBoundingClientRect();
      ghost = button.cloneNode(true);
      ghost.classList.add('ghost');
      ghost.removeAttribute('aria-label');
      Object.assign(ghost.style, { width: `${r.width}px`, height: `${r.height}px`, left: `${r.left}px`, top: `${r.top}px` });
      document.body.append(ghost);
      button.classList.add('lifted');
    }
    if (ghost) {
      ghost.style.transform = `translate(${dx}px, ${dy}px)`;
      const t = target.getBoundingClientRect();
      target.classList.toggle('over', e.clientX > t.left && e.clientX < t.right && e.clientY > t.top && e.clientY < t.bottom);
    }
  });
  const end = (e, cancelled) => {
    if (!start || e.pointerId !== start.id) return;
    const wasDrag = !!ghost;
    ghost?.remove(); ghost = null; start = null;
    button.classList.remove('lifted');
    const over = target.classList.contains('over');
    target.classList.remove('over');
    if (cancelled) return;
    if (!wasDrag || over) choose();
  };
  button.addEventListener('pointerup', (e) => end(e, false));
  button.addEventListener('pointercancel', (e) => end(e, true));
  // the keyboard: Enter or space gives a click with no pointer before it
  button.addEventListener('click', (e) => { if (e.detail === 0 && !button.disabled && !round.busy) choose(); });
}

async function pickOption(button, task) {
  if (round.busy || button.disabled) return;
  if (button.dataset.id === task.answer) {
    button.classList.add('right');
    button.querySelector('.sign').textContent = '✓';
    for (const b of $('stage').querySelectorAll('.option')) { b.disabled = true; if (b !== button) b.classList.add('fade'); }
    const card = $('stage').querySelector('.thing');
    card.classList.add('happy');
    if (task.kind === 'sound') {
      // the mystery is solved: the animal appears on the sound card
      card.innerHTML = `<img src="bilder/${task.answer}.svg" alt="${ANIMALS[task.answer].alt}" class="reveal" draggable="false">`;
    } else if (task.kind === 'baby') {
      // the mother comes to her baby
      const img = document.createElement('img');
      img.src = `bilder/${task.answer}.svg`; img.alt = ANIMALS[task.answer].alt; img.className = 'mother';
      card.prepend(img);
      card.classList.add('family');
    } else {
      const img = document.createElement('img');
      img.src = `bilder/${task.answer}.svg`; img.alt = ANIMALS[task.answer].alt; img.className = 'resident';
      card.append(img);
    }
    if (!round.seen.includes(task.answer)) round.seen.push(task.answer);
    await right(task);
    return;
  }
  button.disabled = true;
  button.classList.add('wrong');
  button.querySelector('.sign').textContent = '✗';
  await wrong(task, () => $('stage').querySelector(`.option[data-id="${task.answer}"]`)?.classList.add('glow'));
}

// ---- right and wrong, for every quiz game ----
async function right(task) {
  round.busy = true;
  const token = round.token;
  if (round.tries === 0) round.firstTry += 1;
  coach(round.tries === 0 ? 'jublar' : 'godkand');
  sounds.right();
  await wait(250);
  await speak(task.praise);
  if (round?.token !== token) return;
  await wait(soundOn ? 600 : 1600);
  if (round?.token !== token) return;
  round.index += 1;
  if (round.index >= round.total) finish();
  else showTask();
}

async function wrong(task, reveal) {
  round.tries += 1;
  report('hint');
  sounds.wrong();
  restart($('stage').querySelector('.thing'), 'wiggle');
  const token = round.token;
  if (round.tries >= 2) {
    // after two tries Kotten shows the answer; the child taps it to go on
    coach('hej');
    reveal();
    await speak('visa');
    return;
  }
  coach('forsok');
  await speak(task.retry);
  // "Vem låter så?": the sound once more after "Lyssna en gång till"
  if (round?.token === token && !round.busy && task.kind === 'sound' && round.tries === 1) await speak(task.sound);
  if (round?.token === token && !round.busy && round.tries === 1) coach(task.kind === 'sound' ? 'granskar' : 'vantar');
}

// ---- the end of a round: a celebration with the round's animals and "en gång till?" ----
function finish() {
  const { game, level, firstTry, total, seen } = round;
  const saved = store.read();
  const levels = { ...(saved.levels || {}) };
  const rounds = { ...(saved.rounds || {}) };
  rounds[game] = (rounds[game] || 0) + 1;
  // the next round is a little harder when this one went well, easier when it was hard
  if (game !== 'lyssna') {
    if (firstTry >= total - 1 && level < LEVELS[game][1]) levels[game] = level + 1;
    else if (firstTry <= 2 && level > 1) levels[game] = level - 1;
  }
  // today, for the adult: rounds per game; and every animal the child has met
  const days = { ...(saved.days || {}) };
  const key = todayKey();
  days[key] = { ...(days[key] || {}), [game]: ((days[key] || {})[game] || 0) + 1 };
  for (const k of Object.keys(days).sort().slice(0, -7)) delete days[k];
  const met = [...new Set([...(saved.met || []), ...seen])];
  store.write({ levels, rounds, days, met });
  report('round_done', Math.round((firstTry / total) * 100));
  round.token = Symbol('done');
  round.index = total;
  paintPips(total, total);
  $('result').textContent = '★'.repeat(Math.min(total, 6));
  $('result').setAttribute('aria-label', `${total} stjärnor`);
  const burst = $('burst');
  burst.replaceChildren();
  ['⭐', '🎉', '✨', '🌟', '🎈', '⭐', '✨', '🎉', '🌟', '🎈'].forEach((symbol, i, all) => {
    const span = document.createElement('span');
    const angle = (i / all.length) * Math.PI * 2;
    span.textContent = symbol;
    span.style.setProperty('--dx', `${Math.cos(angle) * 3.4}em`);
    span.style.setProperty('--dy', `${Math.sin(angle) * 3.4}em`);
    burst.append(span);
  });
  // the animals of the round hop past Kotten
  const parade = $('parade');
  parade.replaceChildren();
  shuffle(seen).slice(0, 5).forEach((id, i) => {
    const img = document.createElement('img');
    img.src = `bilder/${id}.svg`; img.alt = '';
    img.style.setProperty('--i', i);
    parade.append(img);
  });
  show('done');
  sounds.done();
  const doneLine = (rounds[game] % 2) ? 'klar' : 'klar-2';
  setTimeout(() => { if (!$('done').hidden) speak(doneLine); }, 500);
}

// ---- the start screen: stars per game, and "today" for the adult ----
function paintStart() {
  const saved = store.read();
  const rounds = saved.rounds || {};
  for (const el of document.querySelectorAll('[data-stars]')) {
    const n = Math.min(rounds[el.dataset.stars] || 0, 5);
    el.textContent = n ? '⭐'.repeat(n) : '';
  }
  const today = (saved.days || {})[todayKey()] || {};
  const parts = Object.keys(GAMES).filter((g) => today[g]).map((g) => `${GAMES[g]} ${today[g]}`);
  const sum = Object.values(today).reduce((a, b) => a + b, 0);
  const met = (saved.met || []).length;
  const total = Object.keys(rounds).reduce((a, g) => a + rounds[g], 0);
  $('today').innerHTML = `<p><b>I dag på den här enheten:</b> ${sum
    ? `${sum} ${sum === 1 ? 'omgång' : 'omgångar'} (${parts.join(', ')}).`
    : 'inga omgångar än.'} ${met ? `Barnet har mött ${met} av ${Object.keys(ANIMALS).length} djur` : ''}${met && total ? `, ${total} ${total === 1 ? 'omgång' : 'omgångar'} totalt.` : ''}</p>
    <p>Övat: djurens namn och läten, var de bor (bondgården, skogen, dammen) och djurungarnas namn.</p>`;
}

function goHome() {
  round = null;
  speak(null);
  paintStart();
  show('start');
}

// ---- wiring ----
paintSound();
paintStart();
if (reduced()) document.body.classList.add('still');
for (const b of document.querySelectorAll('.game')) b.addEventListener('click', () => startGame(b.dataset.game));
$('hello').addEventListener('click', () => { restart($('hello'), 'hop'); speak('hej'); });
$('repeat').addEventListener('click', () => { if (round && round.tasks && round.index < round.total && !round.busy) speak(round.tasks[round.index].sound); });
$('again').addEventListener('click', () => startGame(round.game));
$('others').addEventListener('click', () => { goHome(); speak('hej'); });
$('home').addEventListener('click', goHome);
$('adult').addEventListener('toggle', paintStart);
$('sound').addEventListener('click', () => {
  soundOn = !soundOn;
  store.write({ sound: soundOn });
  if (!soundOn) { speak(null); report('sound_off'); }
  paintSound();
});
