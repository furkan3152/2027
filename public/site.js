import { Knit, fabric, still, ROW } from './knit.js';
import { countRows, countdown, santa, scarf, stocking, yoke, yokeRows } from './scene.js';

const $ = (s) => document.querySelector(s);
const root = document.documentElement;

/* ---- kazak ---- */
const kYoke = new Knit($('#yoke'), { tug: true });
const kDays = new Knit($('#days'), { base: 'pine', tug: true });
const kSanta = new Knit($('#santa'), { base: 'sky' });
let stitch = 7;
let width = 0;

function layout(first) {
  const w = root.clientWidth;
  if (w === width) return;
  width = w;
  stitch = w < 600 ? 6 : w < 900 ? 6.5 : Math.min(9, Math.max(6, w / 205));
  const cols = Math.ceil(w / stitch);
  const f = fabric('red', stitch);
  root.style.setProperty('--fabric', `url(${f.url})`);
  root.style.setProperty('--fw', f.w + 'px');
  root.style.setProperty('--fh', f.h + 'px');
  const rows = yokeRows(cols);
  kYoke.size(cols, rows, stitch);
  yoke(kYoke);
  root.style.setProperty('--yoke', rows * stitch * ROW + 'px');
  root.style.setProperty('--lap', stitch * ROW * (w < 900 ? 8 : 16) + 'px');
  first ? kYoke.knitIn() : kYoke.draw();
  kDays.size(cols, countRows(cols), stitch);
  last = '';
  tick();
  const box = $('#idle').getBoundingClientRect();
  if (box.width) {
    const s = Math.max(box.width / 96, box.height / (58 * ROW));
    kSanta.size(Math.ceil(box.width / s) + 1, 63, s);
    santa(kSanta);
    kSanta.draw();
  }
  drawPoll();
}

/* ---- izin sayacı: ziyaretçinin kendi saatine göre bir sonraki Noel ---- */
let last = '';
function tick() {
  const now = new Date();
  let target = new Date(now.getFullYear(), 11, 25);
  const today = now.getMonth() === 11 && now.getDate() === 25;
  if (now >= target) target = new Date(now.getFullYear() + 1, 11, 25);
  const left = today ? 0 : Math.max(0, Math.floor((target - now) / 1000));
  const p = (n) => String(n).padStart(2, '0');
  const days = String(Math.floor(left / 86400));
  const clock = `${p(Math.floor(left / 3600) % 24)}:${p(Math.floor(left / 60) % 60)}:${p(left % 60)}`;
  const key = days + clock;
  if (key === last || !kDays.cells) return;
  last = key;
  countdown(kDays, days, clock);
  if (seen && !kDays.pull) kDays.draw();
  const text = today ? 'Santa is working today.' : `${days} days off left until Santa works again on December 25.`;
  if ($('#countText').textContent !== text) $('#countText').textContent = text;
}
let seen = false;
new IntersectionObserver(([e]) => {
  seen = e.isIntersecting;
  if (seen) kDays.draw();
}, { rootMargin: '100px' }).observe($('#days'));
setInterval(() => !document.hidden && tick(), 1000);

/* ---- ayarlar ---- */
let config = {};
function applyConfig(c) {
  config = c;
  const ready = c.live && c.player;
  $('#watch').hidden = !ready;
  $('#idleText').hidden = ready;
  $('#idleText').textContent = c.live ? 'Santa is live right now. Pick a place below to watch.' : "Santa is out. The stream starts here when he's back.";
  if (!ready || $('#player iframe')?.dataset.src !== c.player) {
    $('#player').replaceChildren();
    $('#idle').hidden = false;
  }
  const links = [
    [c.contract && c.live && `https://pump.fun/coin/${c.contract}`, 'Watch on pump.fun'],
    [c.xSpace, 'Listen on X Spaces'],
    [c.xLive, 'Watch on X'],
    [c.xProfile, 'Follow on X'],
  ].filter(([href]) => href);
  $('#elsewhere').replaceChildren(...links.map(([href, text]) => Object.assign(document.createElement('a'), { href, textContent: text, target: '_blank', rel: 'noopener' })));
  $('#coin').hidden = !c.contract;
  $('#contract').textContent = c.contract;
  $('#coinName').textContent = [c.coinName, c.ticker && `$${c.ticker}`].filter(Boolean).join(' ') || 'The coin';
}
// İzleyici isteyince yüklenir: boş açık duran sekme yayın dakikası harcamaz.
$('#watch').onclick = () => {
  const f = document.createElement('iframe');
  f.dataset.src = config.player;
  f.src = config.player + '?autoplay=1' + (config.player.includes('youtube') ? '&playsinline=1' : '');
  f.title = 'Santa’s live stream';
  f.allow = 'autoplay; fullscreen; picture-in-picture; encrypted-media';
  f.allowFullscreen = true;
  $('#player').replaceChildren(f);
  $('#idle').hidden = true;
  f.focus();
};
$('#copy').onclick = async (e) => {
  const b = e.currentTarget;
  try {
    await navigator.clipboard.writeText(config.contract);
    b.textContent = 'Contract copied';
  } catch {
    getSelection().selectAllChildren($('#contract'));
    b.textContent = 'Selected, now copy it';
  }
  setTimeout(() => (b.textContent = 'Copy contract'), 2000);
};

/* ---- sohbet ---- */
const box = $('#messages');
function line(m) {
  const li = document.createElement('li');
  li.dataset.id = m.id;
  if (m.host) li.className = 'host';
  const b = document.createElement('b');
  b.textContent = m.name;
  li.append(b, m.text);
  return li;
}
const atEnd = () => box.scrollHeight - box.scrollTop - box.clientHeight < 60;
function emptyNote() {
  if (!box.children.length) box.append(Object.assign(document.createElement('li'), { className: 'empty', textContent: 'Nobody has said anything yet. He reads these out loud.' }));
}
function showAll(list) {
  box.replaceChildren(...list.map(line));
  emptyNote();
  box.scrollTop = box.scrollHeight;
}
function showOne(m) {
  if ([...box.children].some((li) => li.dataset.id === m.id)) return;
  const stick = atEnd();
  box.querySelector('.empty')?.remove();
  box.append(line(m));
  while (box.children.length > 150) box.firstChild.remove();
  if (stick) box.scrollTop = box.scrollHeight;
}
const showOnline = (n) => ($('#online').textContent = n > 1 ? `${n} here now` : '');

let store = {};
try {
  store = localStorage;
} catch {}
$('#name').value = store.santaName || '';
$('#say').onsubmit = (e) => {
  e.preventDefault();
  const name = $('#name').value;
  const text = $('#text').value;
  $('#sayError').textContent = '';
  if (ws?.readyState !== 1) return ($('#sayError').textContent = 'The chat is reconnecting. Try again in a moment.');
  store.santaName = name;
  ws.send(JSON.stringify({ t: 'say', name, text }));
};

/* ---- görev oylaması ---- */
let poll = null;
let mine = null;
const scarves = [];
function setPoll(p) {
  if (p?.mine !== undefined) mine = p.mine;
  if (p?.id !== poll?.id) {
    if (p?.mine === undefined) mine = null;
    $('#scarves').replaceChildren();
    scarves.length = 0;
  }
  poll = p;
  $('#dares').hidden = !p;
  if (!p) return;
  if (!scarves.length)
    p.options.forEach((option, i) => {
      const b = document.createElement('button');
      b.className = 'scarf';
      const label = Object.assign(document.createElement('span'), { className: 'label' });
      const count = document.createElement('span');
      label.append(option, count);
      const rail = Object.assign(document.createElement('span'), { className: 'rail' });
      const canvas = document.createElement('canvas');
      canvas.setAttribute('aria-hidden', 'true');
      rail.append(canvas);
      b.append(label, rail);
      b.onclick = () => ws?.readyState === 1 && ws.send(JSON.stringify({ t: 'vote', poll: poll.id, choice: i }));
      $('#scarves').append(b);
      scarves.push({ b, count, rail, knit: new Knit(canvas), at: 2 });
    });
  const top = Math.max(...p.counts);
  const winners = p.options.filter((_, i) => p.counts[i] === top && top);
  $('#dareTitle').textContent = p.question;
  $('#dareNote').textContent = p.open
    ? 'Every vote knits a bit more scarf. The longest one wins, and Santa does it on stream. Voting is free, and you can change your mind.'
    : winners.length === 1 ? `Voting is closed. Chat picked: ${winners[0]}` : winners.length ? 'Voting is closed. It’s a tie, so Santa chooses.' : 'Voting is closed. Nobody voted.';
  scarves.forEach((s, i) => {
    s.b.disabled = !p.open;
    s.b.setAttribute('aria-pressed', mine === i);
    s.count.textContent = `${p.counts[i]} ${p.counts[i] === 1 ? 'vote' : 'votes'}`;
  });
  drawPoll();
}
let growing = 0;
function drawPoll() {
  if (!poll || growing) return;
  const step = () => {
    let moving = false;
    // En uzun atkı en az 20 oya göre ölçülür; ilk oy bütün rayı doldurmaz.
    const scale = Math.max(20, ...poll.counts);
    scarves.forEach((s, i) => {
      const cols = Math.floor((s.rail.clientWidth - 10) / stitch);
      if (cols < 5) return;
      const want = Math.round(5 + (poll.counts[i] / scale) * (cols - 5));
      s.at = still.matches || Math.abs(want - s.at) < 1 ? want : s.at + Math.sign(want - s.at) * Math.ceil(Math.abs(want - s.at) / 10);
      if (s.drawn !== s.at + ':' + stitch) {
        s.drawn = s.at + ':' + stitch;
        s.knit.size(s.at, 7, stitch);
        scarf(s.knit, i, s.at);
        s.knit.draw();
      }
      if (s.at !== want) moving = true;
    });
    growing = moving ? requestAnimationFrame(step) : 0;
  };
  step();
}

/* ---- hedef çorapları ---- */
const DEADLINE = 48 * 3600e3;
const money = (n) => (n >= 1e6 ? +(n / 1e6).toFixed(1) + 'M' : Math.round(n / 1e3) + 'K');
let goals = [];
const stateOf = (g) => (g.done ? 'kept' : !g.reachedAt ? 'open' : Date.now() - g.reachedAt > DEADLINE ? 'naughty' : 'owed');
function showGoals(list, cap) {
  goals = list;
  $('#goals').hidden = !list.length;
  $('#capNow').textContent = cap ? `Market cap now: $${money(cap)}` : '';
  $('#line').replaceChildren(...list.map((g, i) => {
    const state = stateOf(g);
    const li = document.createElement('li');
    li.className = state;
    const canvas = document.createElement('canvas');
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', `$${money(g.cap)} stocking`);
    const k = new Knit(canvas, { base: 'skin', clear: true }).size(34, 42, 5);
    stocking(k, i, money(g.cap), state);
    k.draw();
    const text = Object.assign(document.createElement('p'), { textContent: g.text });
    const note = Object.assign(document.createElement('p'), { className: 'state' });
    const link = (href, textContent) => Object.assign(document.createElement('a'), { href, textContent, target: '_blank', rel: 'noopener' });
    if (state === 'kept') note.append('Kept. ', link(g.done, 'See the proof'));
    if (state === 'owed') note.textContent = `Reached. Santa has ${Math.max(1, Math.ceil((g.reachedAt + DEADLINE - Date.now()) / 3600e3))} hours left to do it.`;
    if (state === 'naughty') note.textContent = 'Naughty. Reached, but no proof yet.';
    if (state === 'open' && g.wallet) note.append(link(g.wallet, 'See the money set aside'));
    li.append(canvas, text);
    if (note.childNodes.length) li.append(note);
    return li;
  }));
}

/* ---- bağlantı ---- */
let ws;
let wait = 1000;
function connect() {
  ws = new WebSocket(location.origin.replace(/^http/, 'ws') + '/ws');
  ws.onopen = () => (wait = 1000);
  ws.onmessage = ({ data }) => {
    if (data === 'pong') return;
    const d = JSON.parse(data);
    if (d.config) applyConfig(d.config);
    if (d.online !== undefined) showOnline(d.online);
    if (d.t === 'hello') showAll(d.messages);
    if (d.t === 'hello' || d.t === 'poll') setPoll(d.poll);
    if (d.goals) showGoals(d.goals, d.cap);
    if (d.t === 'message') showOne(d.message);
    if (d.t === 'gone') {
      for (const li of [...box.children]) if (d.ids.includes(li.dataset.id)) li.remove();
      emptyNote();
    }
    if (d.t === 'sent') {
      $('#text').value = '';
      box.scrollTop = box.scrollHeight;
    }
    if (d.t === 'refused') $('#sayError').textContent = d.error;
  };
  ws.onclose = () => {
    setTimeout(connect, wait + Math.random() * 1000);
    wait = Math.min(30000, wait * 2);
  };
}
setInterval(() => ws?.readyState === 1 && ws.send('ping'), 30000);

layout(true);
emptyNote();
connect();
addEventListener('resize', () => layout());
