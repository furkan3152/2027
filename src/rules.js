// Dışarıdan gelen her şeyin geçtiği saf kurallar. Yan etkisi yok, testleri test/rules.test.js içinde.

export const DEFAULTS = {
  live: false,
  coinName: '',
  ticker: '',
  contract: '',
  player: '',
  xSpace: '',
  xLive: '',
  xProfile: '',
  xPost: '',
  xDaily: 200,
};

// Kontrol karakterleri, yön değiştiriciler ve görünmez boşluklar.
const JUNK = /[\u0000-\u001f\u007f-\u009f\u200b\u200e\u200f\u2028-\u202e\u2060-\u206f\ufeff]/g;
export const clean = (value, max) =>
  [...String(value ?? '').replace(JUNK, ' ').replace(/\s+/g, ' ').trim()].slice(0, max).join('');

const LINK = /https?:|www\.|\b[a-z0-9-]+\s?\.\s?(com|net|org|io|fun|lol|xyz|me|gg|app|co|ru|top|site|link|info|vip|live|dev|cc|to|ly)\b/i;
const ADDRESS = /[1-9A-HJ-NP-Za-km-z]{32,}|0x[0-9a-f]{40}/i;

export function checkSay({ name, text }) {
  const n = clean(name, 24);
  const t = clean(text, 240);
  if (n.length < 2) return { error: 'Pick a name with at least 2 characters.' };
  if (/santa|noel|admin|moderator|official/i.test(n.normalize('NFKD').replace(/[^\p{L}]/gu, '')))
    return { error: 'That name is taken by the man himself. Pick another.' };
  if (!t) return { error: 'Write something first.' };
  if (LINK.test(t) || LINK.test(n)) return { error: 'Links are off in this chat.' };
  if (ADDRESS.test(t) || ADDRESS.test(n)) return { error: 'Wallet and contract addresses are off in this chat.' };
  return { name: n, text: t };
}

// Görev oylaması: bir soru, 2-4 seçenek. Oy bedava, coin ya da cüzdan istemez.
export function checkPoll({ question, options }) {
  const q = clean(question, 80);
  const list = [...new Set((Array.isArray(options) ? options : []).map((o) => clean(o, 60)).filter(Boolean))].slice(0, 4);
  if (!q) return { error: 'Bir soru yaz.' };
  if (list.length < 2) return { error: 'En az iki farklı görev yaz.' };
  return { question: q, options: list };
}

const parse = (value) => {
  try {
    const u = new URL(value);
    return u.protocol === 'https:' && !u.username && !u.port ? u : null;
  } catch {
    return null;
  }
};

// Market cap hedefleri. Para sözü (buyback, bağış), paranın ayrıldığı açık cüzdan olmadan kabul edilmez.
// Ulaşılmış hedef verilmiş sözdür: silinemez ve değiştirilemez, yalnızca kanıtı eklenir.
const MONEY = /buy\s?-?back|dev\s?buy|burn|donat|charit|giveaway|airdrop|\bsol\b|\busdc\b|\$\s?\d|bağış|çekiliş/i;
export function checkGoals(input, current = []) {
  const kept = current.filter((g) => g.reachedAt);
  const errors = [];
  const proofs = new Map();
  const fresh = [];
  (Array.isArray(input) ? input : []).slice(0, 12).forEach((raw, i) => {
    const fail = (m) => errors.push(`${i + 1}. hedef: ${m}`);
    const link = (v, hosts) => {
      const u = parse(clean(v, 300));
      return u && hosts.includes(u.hostname.replace(/^www\./, '')) ? u.href : null;
    };
    const done = clean(raw?.done, 300) ? link(raw.done, ['x.com', 'youtube.com', 'youtu.be', 'pump.fun', 'solscan.io']) : '';
    if (done === null) return fail('kanıt bağlantısı X, YouTube, pump.fun ya da Solscan olmalı.');
    if (kept.some((g) => g.id === raw?.id)) return proofs.set(raw.id, done);
    const cap = Number(raw?.cap);
    const text = clean(raw?.text, 140);
    if (!Number.isInteger(cap) || cap < 1000 || cap > 1e9) return fail('market cap 1.000 ile 1.000.000.000 arasında olmalı.');
    if (!text) return fail('ne yapacağını yaz.');
    const wallet = clean(raw?.wallet, 300) ? link(raw.wallet, ['solscan.io']) : '';
    if (wallet === null) return fail('cüzdan bağlantısı solscan.io olmalı.');
    if (MONEY.test(text) && !/\/account\/[1-9A-HJ-NP-Za-km-z]{32,44}/.test(wallet)) return fail('para sözü için paranın durduğu cüzdanın Solscan bağlantısı gerekli.');
    fresh.push({ id: crypto.randomUUID(), cap, text, wallet, reachedAt: 0, done: '' });
  });
  if (errors.length) return { errors };
  const goals = [...kept.map((g) => ({ ...g, done: proofs.get(g.id) || g.done })), ...fresh].sort((a, b) => a.cap - b.cap);
  return { goals };
}
export const reachGoals = (goals, cap, now = Date.now()) => goals.map((g) => (!g.reachedAt && cap >= g.cap ? { ...g, reachedAt: now } : g));

const xLink = (value, pattern) => {
  const u = parse(value);
  if (!u || !/^(www\.|mobile\.)?(x|twitter)\.com$/.test(u.hostname) || !pattern.test(u.pathname)) return null;
  return 'https://x.com' + u.pathname.replace(/\/$/, '');
};

// Yayın adresini, sayfaya gömülebilecek adrese çevirir.
export function playerUrl(value) {
  const u = parse(value);
  if (!u) return null;
  const h = u.hostname.replace(/^(www|m)\./, '');
  if (/^customer-[a-z0-9]+\.cloudflarestream\.com$/.test(h)) {
    const id = u.pathname.match(/^\/([a-zA-Z0-9]+)(\/|$)/)?.[1];
    return id ? `https://${h}/${id}/iframe` : null;
  }
  let id;
  if (h === 'youtu.be') id = u.pathname.slice(1);
  if (h === 'youtube.com' || h === 'youtube-nocookie.com')
    id = u.searchParams.get('v') || u.pathname.match(/^\/(live|embed)\/([^/]+)/)?.[2];
  return /^[\w-]{11}$/.test(id || '') ? `https://www.youtube-nocookie.com/embed/${id}` : null;
}

export function checkConfig(input) {
  const errors = {};
  const out = {
    live: input.live === true,
    coinName: clean(input.coinName, 32),
    ticker: clean(input.ticker, 12).replace(/^\$/, ''),
  };
  const field = (key, convert, message) => {
    const raw = clean(input[key], 400);
    const value = raw ? convert(raw) : '';
    if (value === null) errors[key] = message;
    out[key] = value ?? '';
  };
  field('contract', (v) => (/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(v) ? v : null), 'Solana kontrat adresi 32-44 karakter olmalı.');
  field('player', playerUrl, 'Cloudflare Stream ya da YouTube yayın bağlantısı gir.');
  field('xSpace', (v) => xLink(v, /^\/i\/spaces\/\w+/), 'https://x.com/i/spaces/... biçiminde olmalı.');
  field('xLive', (v) => xLink(v, /^\/i\/broadcasts\/\w+|^\/\w+\/status\/\d+/), 'X yayınının ya da gönderisinin bağlantısı olmalı.');
  field('xProfile', (v) => xLink(v, /^\/\w{1,15}\/?$/), 'https://x.com/kullaniciadi biçiminde olmalı.');
  field('xPost', (v) => xLink(v, /^\/\w+\/status\/\d+/), 'https://x.com/ad/status/... biçiminde olmalı.');
  const daily = Number(input.xDaily);
  out.xDaily = Number.isInteger(daily) && daily >= 10 && daily <= 5000 ? daily : null;
  if (out.xDaily === null) errors.xDaily = '10 ile 5000 arasında bir sayı olmalı.';
  return Object.keys(errors).length ? { errors } : { config: out };
}

// Ziyaretçiye giden ayarlar: panelin iç ayarları (xPost, xDaily) çıkmaz.
export const publicConfig = ({ xPost, xDaily, ...rest }) => rest;

const enc = new TextEncoder();
const hex = (buffer) => [...new Uint8Array(buffer)].map((b) => b.toString(16).padStart(2, '0')).join('');
export const sha = async (text) => hex(await crypto.subtle.digest('SHA-256', enc.encode(text)));
export async function sign(text, secret) {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', key, enc.encode(text)));
}
export async function same(a, b) {
  const [x, y] = await Promise.all([sha(String(a)), sha(String(b))]);
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x.charCodeAt(i) ^ y.charCodeAt(i);
  return diff === 0;
}
export async function makeSession(secret, now = Date.now()) {
  const until = String(now + 14 * 864e5);
  return `${until}.${await sign('panel:' + until, secret)}`;
}
export async function checkSession(token, secret, now = Date.now()) {
  const [until, mac] = String(token || '').split('.');
  if (!/^\d+$/.test(until || '') || !mac || Number(until) < now) return false;
  return same(mac, await sign('panel:' + until, secret));
}
