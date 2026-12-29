const $ = (s, el = document) => el.querySelector(s);
const make = (tag, props = {}, ...kids) => {
  const el = Object.assign(document.createElement(tag), props);
  el.append(...kids);
  return el;
};
const post = (url, body) => fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body || {}) });
const SOURCE = { site: 'Site', pump: 'pump.fun', x: 'X' };
const MAX = 1500;

let ws, config, status = {}, online = 0, wait = 1000, hasX = false;
let messages = [];
let saved = [];
const ids = new Set();

let toastTimer;
function toast(text) {
  $('#toast').textContent = text;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => ($('#toast').textContent = ''), 2600);
}
function send(data) {
  if (ws?.readyState !== 1) return toast('Bağlantı koptu, yeniden bağlanıyor'), false;
  ws.send(JSON.stringify(data));
  return true;
}

/* giriş */
async function start() {
  const r = await fetch('/api/session').catch(() => null);
  if (!r) return setTimeout(start, 3000);
  const d = await r.json();
  if (d.ok) return open();
  $('#login').hidden = false;
  if (d.error === 'setup') $('#loginError').textContent = 'Panel şifresi henüz ayarlanmamış. ADMIN_PASSWORD değerini en az 12 karakter olarak ekle.';
}
$('#login').onsubmit = async (e) => {
  e.preventDefault();
  const r = await post('/api/login', { password: $('#password').value }).catch(() => null);
  if (r?.ok) return ($('#password').value = ''), open();
  $('#loginError').textContent = !r ? 'Sunucuya ulaşılamadı.' : r.status === 429 ? 'Çok fazla deneme yapıldı. 15 dakika sonra tekrar dene.' : r.status === 503 ? 'Panel şifresi henüz ayarlanmamış.' : 'Şifre yanlış.';
};
$('#logout').onclick = async () => {
  await post('/api/logout');
  location.reload();
};
function open() {
  $('#login').hidden = true;
  $('#app').hidden = false;
  connect();
}

function connect() {
  let opened = false;
  ws = new WebSocket(location.origin.replace(/^http/, 'ws') + '/ws/panel');
  ws.onopen = () => {
    opened = true;
    wait = 1000;
  };
  ws.onmessage = ({ data }) => data !== 'pong' && receive(JSON.parse(data));
  ws.onclose = async () => {
    stats();
    if (!opened) {
      const r = await fetch('/api/session').then((x) => x.json()).catch(() => null);
      if (r && !r.ok) return location.reload();
    }
    setTimeout(connect, wait);
    wait = Math.min(15000, wait * 2);
  };
}
setInterval(() => ws?.readyState === 1 && ws.send('ping'), 30000);

function receive(d) {
  if (d.online !== undefined) online = d.online;
  if (d.status) status = d.status;
  if (d.hasX !== undefined) hasX = d.hasX;
  if (d.t === 'hello') {
    messages = [];
    ids.clear();
    keep(d.messages);
    draw();
  }
  if (d.t === 'messages') arrive(keep(d.messages));
  if (d.t === 'gone') {
    messages = messages.filter((m) => !d.ids.includes(m.id));
    saved = saved.filter((m) => !d.ids.includes(m.id));
    for (const li of document.querySelectorAll('#list li')) if (d.ids.includes(li.dataset.id)) li.remove();
    drawSaved();
  }
  if (d.saved || d.t === 'saved') {
    saved = d.saved || d.messages;
    drawSaved();
  }
  if (d.config) {
    const first = !config;
    config = d.config;
    if (first || d.t === 'config') drawConfig();
    if (!first && d.t === 'config') toast('Ayarlar kaydedildi');
  }
  if (d.t === 'configErrors') configErrors(d.errors);
  if (d.t === 'hello' || d.t === 'poll') drawPoll(d.poll);
  if (d.t === 'pollError') $('#pollForm .error').textContent = d.error;
  if (d.goals) receiveGoals(d.goals, d.t === 'hello');
  if (d.t === 'goalErrors') $('#goalForm .error').textContent = d.errors.join('\n');
  if (d.bans !== undefined) $('#bans').textContent = d.bans ? `Site sohbetinde ${d.bans} kişi yasaklı.` : 'Yasaklı kimse yok.';
  stats();
}

/* üst çubuk */
function stats() {
  const up = ws?.readyState === 1;
  const pump = { on: 'yorumlar geliyor', connecting: 'bağlanıyor', error: 'bağlanamadı, tekrar deniyor', off: config?.contract ? 'kapalı' : 'kontrat girilmedi' }[status.pump];
  const x = { on: `yorumlar geliyor (bugün ${status.xRead})`, limit: 'günlük sınır doldu', error: 'hata, tekrar deniyor', off: hasX ? 'gönderi girilmedi' : 'anahtar yok' }[status.x];
  const rows = [
    ['Site', up ? `${online} kişi` : 'bağlantı koptu', !up],
    ['pump.fun', (status.pumpViewers !== null && status.pumpLive ? `${status.pumpViewers} izleyici, ` : '') + pump, status.pump === 'error'],
    ['X', x, status.x === 'error'],
  ];
  $('#stats').replaceChildren(...rows.map(([k, v, bad]) => make('div', { className: bad ? 'bad' : '' }, make('dt', { textContent: k }), make('dd', { textContent: v }))));
  $('#live').textContent = config?.live ? 'Yayındasın' : 'Yayın kapalı';
  $('#live').setAttribute('aria-pressed', Boolean(config?.live));
}
$('#live').onclick = () => send({ t: 'config', config: { live: !config.live } });

/* yorumlar */
const list = $('#list');
let source = '';
let onlyQuestions = false;
let missed = 0;
const time = (at) => new Date(at).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
function keep(added) {
  const fresh = added.filter((m) => !ids.has(m.id));
  for (const m of fresh) ids.add(m.id);
  messages.push(...fresh);
  if (messages.length > MAX) for (const m of messages.splice(0, messages.length - MAX)) ids.delete(m.id);
  // Bağlanınca gelen eski yorumlar saatine göre araya girer.
  messages.sort((a, b) => a.at - b.at);
  return fresh;
}
const passes = (m) => {
  const q = $('#search').value.trim().toLocaleLowerCase('tr');
  return (!source || m.source === source) && (!onlyQuestions || m.text.includes('?')) && (!q || (m.name + ' ' + m.text).toLocaleLowerCase('tr').includes(q));
};
const button = (textContent, onclick) => make('button', { textContent, onclick, type: 'button' });
function row(m, inSaved) {
  const li = make('li', {}, make('div', { className: 'who' }, make('b', { textContent: m.name }), `  ${SOURCE[m.source]}, ${time(m.at)}`), make('div', { className: 'msg', textContent: m.text }));
  li.dataset.id = m.id;
  li.dataset.source = m.source;
  if (m.host) li.className = 'host';
  const acts = make('div', { className: 'acts' });
  if (inSaved) acts.append(button('Cevapladım', () => send({ t: 'save', id: m.id, on: false })));
  else {
    if (!m.host) acts.append(button('Ayır', () => send({ t: 'save', id: m.id, on: true }) && toast('Ayrıldı')));
    if (m.source === 'site') {
      acts.append(button('Sil', () => send({ t: 'delete', id: m.id })));
      if (!m.host) acts.append(button('Yasakla', () => confirm(`${m.name} yasaklansın ve bütün yorumları silinsin mi?`) && send({ t: 'ban', id: m.id })));
    }
  }
  li.append(acts);
  return li;
}
const atEnd = () => list.scrollHeight - list.scrollTop - list.clientHeight < 80;
function toEnd() {
  list.scrollTop = list.scrollHeight;
  missed = 0;
  $('#newest').hidden = true;
}
function draw() {
  const show = messages.filter(passes);
  list.replaceChildren(...show.map((m) => row(m)));
  if (!show.length) list.append(make('li', { className: 'none', textContent: messages.length ? 'Bu filtreye uyan yorum yok.' : 'Henüz yorum yok. Site, pump.fun ve X yorumları burada akacak.' }));
  toEnd();
}
function arrive(fresh) {
  const show = fresh.filter(passes);
  if (!show.length) return;
  const stick = atEnd();
  if (stick && show[0].at < (messages.filter(passes).at(-1 - show.length)?.at || 0)) return draw();
  $('.none', list)?.remove();
  list.append(...show.map((m) => row(m)));
  // Yukarıda okurken satırlar kaymasın diye eskiler yalnızca en alttayken atılır.
  if (stick) {
    while (list.children.length > MAX) list.firstChild.remove();
    return toEnd();
  }
  missed += show.length;
  $('#newest').hidden = false;
  $('#newest').textContent = `${missed} yeni yorum`;
}
list.onscroll = () => missed && atEnd() && toEnd();
$('#newest').onclick = toEnd;
$('#sources').onclick = (e) => {
  if (e.target.dataset.source === undefined) return;
  source = e.target.dataset.source;
  for (const b of $('#sources').children) b.setAttribute('aria-pressed', b === e.target);
  draw();
};
$('#questions').onclick = (e) => {
  onlyQuestions = !onlyQuestions;
  e.currentTarget.setAttribute('aria-pressed', onlyQuestions);
  draw();
};
$('#search').oninput = draw;
let size = Number(localStorage.panelSize) || 21;
const resize = (by) => {
  size = Math.max(15, Math.min(40, size + by));
  localStorage.panelSize = size;
  document.documentElement.style.setProperty('--size', size + 'px');
};
resize(0);
$('#smaller').onclick = () => resize(-2);
$('#bigger').onclick = () => resize(2);
$('#say').onsubmit = (e) => {
  e.preventDefault();
  if (send({ t: 'say', text: $('#text').value })) $('#text').value = '';
};
function drawSaved() {
  $('#savedList').replaceChildren(...saved.map((m) => row(m, true)));
  if (!saved.length) $('#savedList').append(make('li', { className: 'none', textContent: 'Yorumdaki “Ayır” düğmesine basınca burada birikir.' }));
  $('[data-tab=saved]').textContent = saved.length ? `Ayrılanlar (${saved.length})` : 'Ayrılanlar';
}
$('#tabs').onclick = (e) => {
  if (!e.target.dataset.tab) return;
  $('main').dataset.tab = e.target.dataset.tab;
  for (const b of $('#tabs').children) b.setAttribute('aria-pressed', b === e.target);
};

/* görev oylaması */
const IDEAS = ['Eat a whole raw onion like an apple', 'Prank call the North Pole', 'Sing Jingle Bells in Turkish', 'Read the worst wish list out loud, very seriously', 'Do 50 push-ups in the full suit', 'Rate your Christmas presents', 'Order a kebab in character', 'Wrap yourself in gift paper', 'Teach chat a Turkish wedding dance', 'Write chat a breakup letter from Rudolph', 'Milk and cookies, but the milk has chili in it', 'Ask a stranger what they want for next Christmas'];
$('#ideas').onclick = () => ($('#pollForm').options.value = [...IDEAS].sort(() => Math.random() - 0.5).slice(0, 4).join('\n'));
$('#pollForm').onsubmit = (e) => {
  e.preventDefault();
  $('#pollForm .error').textContent = '';
  const f = e.currentTarget;
  const options = f.elements.options.value.split('\n').map((s) => s.trim()).filter(Boolean);
  if (options.length > 4) return ($('#pollForm .error').textContent = 'En çok dört görev yazabilirsin.');
  send({ t: 'poll', question: f.elements.question.value, options });
};
function drawPoll(p) {
  $('#pollForm').hidden = Boolean(p);
  if (!p) return $('#pollNow').replaceChildren();
  const act = make('div', { className: 'row' });
  if (p.open) act.append(button('Oylamayı bitir', () => send({ t: 'pollEnd' })));
  act.append(button('Siteden kaldır', () => send({ t: 'pollClear' })));
  $('#pollNow').replaceChildren(make('p', { textContent: p.open ? p.question : p.question + ' (bitti)' }), ...p.options.map((o, i) => make('div', { className: 'pollRow' }, make('span', { textContent: o }), make('b', { textContent: p.counts[i] + ' oy' }))), act);
}

/* hedefler */
const DRAFT = [
  [25000, 'Santa reads your wish lists out loud for a full hour, in character'],
  [50000, 'Ice bath in the full suit, beard included'],
  [100000, 'Santa works a real shift at a kebab shop, live'],
  [250000, 'A sleigh ride through Istanbul traffic, on wheels'],
  [500000, 'Santa hands out 500 toys to kids’ hospitals and films the receipts'],
  [1000000, 'A professional dance crew comes over, and Santa performs the whole routine with them'],
];
function goalRow(g = {}) {
  const locked = Boolean(g.reachedAt);
  const box = make('div', { className: 'goal' });
  box.dataset.id = g.id || '';
  const input = (name, label, value, more = {}) => make('label', {}, label, make('input', { name, value: value || '', ...more }));
  box.append(
    input('cap', 'Market cap (dolar)', g.cap, { inputMode: 'numeric', disabled: locked }),
    input('text', 'Ne yapacaksın (İngilizce)', g.text, { maxLength: 140, disabled: locked }),
    input('wallet', 'Para sözüyse, paranın durduğu cüzdan (solscan.io)', g.wallet, { disabled: locked }));
  if (locked) box.append(input('done', 'Hedefe ulaşıldı. Yaptığının kanıt bağlantısı', g.done));
  else box.append(button('Hedefi çıkar', () => box.remove()));
  return box;
}
let goalsText = '';
function receiveGoals(goals, first) {
  // Market cap güncellemesi, yazmakta olduğun formu silmesin.
  const text = JSON.stringify(goals);
  if (text === goalsText) return;
  goalsText = text;
  $('#goalRows').replaceChildren(...goals.map(goalRow));
  $('#goalForm .error').textContent = '';
  if (!first) toast('Hedefler güncellendi');
}
$('#goalAdd').onclick = () => $('#goalRows').append(goalRow());
$('#goalDraft').onclick = () => $('#goalRows').append(...DRAFT.map(([cap, text]) => goalRow({ cap, text })));
$('#goalForm').onsubmit = (e) => {
  e.preventDefault();
  $('#goalForm .error').textContent = '';
  const goals = [...document.querySelectorAll('.goal')].map((b) => {
    const v = (n) => $(`[name=${n}]`, b)?.value || '';
    return { id: b.dataset.id, cap: Number(v('cap').replace(/[.,\s$]/g, '')), text: v('text'), wallet: v('wallet'), done: v('done') };
  });
  send({ t: 'goals', goals });
};

/* ayarlar */
const FIELDS = [
  ['coinName', 'Coin adı'], ['ticker', 'Kısaltması (ticker)'], ['contract', 'Kontrat adresi'],
  ['player', 'Sitedeki yayın (Cloudflare Stream ya da YouTube bağlantısı)'], ['xSpace', 'X Space bağlantısı'], ['xLive', 'X canlı yayın bağlantısı'],
  ['xProfile', 'X profilin'], ['xPost', 'Yanıtları okunacak X gönderisi'], ['xDaily', 'X’ten günde en çok kaç yanıt okunsun (ücretli)'],
];
let saving = false;
function drawConfig() {
  const f = $('#configForm');
  if (!f.children.length)
    f.append(...FIELDS.map(([name, label]) => make('label', {}, label, make('input', { name }), make('span', { className: 'error' }))), make('button', { className: 'main', textContent: 'Ayarları kaydet' }));
  for (const [name] of FIELDS) {
    const el = f.elements[name];
    // Kaydedilmemiş yazılar, başka bir ayar değişince silinmesin.
    const value = String(config[name] ?? '');
    if (el.dataset.saved === undefined || el.value === el.dataset.saved || saving) el.value = value;
    el.dataset.saved = value;
  }
  saving = false;
  configErrors({});
}
function configErrors(errors) {
  for (const [name] of FIELDS) $('.error', $('#configForm').elements[name].parentElement).textContent = errors[name] || '';
  if (Object.keys(errors).length) saving = false;
  if (Object.keys(errors).length) toast('Kaydedilmedi, işaretli alanları düzelt');
}
$('#configForm').onsubmit = (e) => {
  e.preventDefault();
  const data = Object.fromEntries(FIELDS.map(([n]) => [n, e.currentTarget.elements[n].value.trim()]));
  saving = send({ t: 'config', config: { ...data, xDaily: Number(data.xDaily) } });
};
$('#unban').onclick = () => send({ t: 'unban' });
start();
