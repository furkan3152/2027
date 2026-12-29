import { DurableObject } from 'cloudflare:workers';
import { DEFAULTS, checkConfig, checkGoals, checkPoll, checkSay, clean, publicConfig, reachGoals, sha } from './rules.js';
import { marketCap, openPump, pumpViewers } from './pump.js';
import { readReplies } from './xposts.js';

const KEEP = 5000; // veritabanında tutulan yorum
const TICK = 15_000; // panel açıkken dış kaynakları yoklama aralığı
const PER_IP = 8; // bir adresten aynı anda açık bağlantı

export class Room extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS messages (
        n INTEGER PRIMARY KEY AUTOINCREMENT, id TEXT UNIQUE NOT NULL, source TEXT NOT NULL,
        name TEXT NOT NULL, who TEXT NOT NULL, text TEXT NOT NULL, at INTEGER NOT NULL,
        saved INTEGER NOT NULL DEFAULT 0, host INTEGER NOT NULL DEFAULT 0);
      CREATE INDEX IF NOT EXISTS by_source ON messages (source, n);
      CREATE INDEX IF NOT EXISTS by_who ON messages (who);
      CREATE TABLE IF NOT EXISTS bans (who TEXT PRIMARY KEY, name TEXT NOT NULL, at INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS hits (key TEXT NOT NULL, at INTEGER NOT NULL);
      CREATE INDEX IF NOT EXISTS hit_key ON hits (key, at);
      CREATE TABLE IF NOT EXISTS votes (poll TEXT NOT NULL, who TEXT NOT NULL, choice INTEGER NOT NULL, PRIMARY KEY (poll, who));
      CREATE TABLE IF NOT EXISTS kv (k TEXT PRIMARY KEY, v TEXT NOT NULL);`);
    this.config = { ...DEFAULTS, ...this.get('config', {}) };
    this.salt = this.get('salt', null);
    if (!this.salt) this.set('salt', (this.salt = crypto.randomUUID()));
    this.vote = this.get('poll', null);
    this.goals = this.get('goals', []);
    this.cap = null;
    this.pump = null;
    this.status = { pump: 'off', pumpLive: null, pumpViewers: null, x: 'off', xRead: 0 };
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
  }

  get(k, fallback) {
    const row = this.sql.exec('SELECT v FROM kv WHERE k = ?', k).toArray()[0];
    return row ? JSON.parse(row.v) : fallback;
  }
  set(k, v) {
    this.sql.exec('INSERT INTO kv VALUES (?, ?) ON CONFLICT (k) DO UPDATE SET v = excluded.v', k, JSON.stringify(v));
  }

  // Son `ms` içinde `max` hakkı dolmadıysa bir hak kullanır. Uyku sonrası da sayması için diskte.
  allow(key, max, ms) {
    const now = Date.now();
    this.sql.exec('DELETE FROM hits WHERE at < ?', now - 15 * 60_000);
    const { c } = this.sql.exec('SELECT COUNT(*) AS c FROM hits WHERE key = ? AND at > ?', key, now - ms).one();
    if (c >= max) return false;
    this.sql.exec('INSERT INTO hits VALUES (?, ?)', key, now);
    return true;
  }
  async loginAllowed(ip) {
    return this.allow('login:' + (await this.who(ip)), 8, 15 * 60_000);
  }
  async loginClear(ip) {
    this.sql.exec('DELETE FROM hits WHERE key = ?', 'login:' + (await this.who(ip)));
  }
  // IP adresi saklanmaz, yalnızca tuzlanmış özeti.
  async who(ip) {
    return (await sha(this.salt + ip)).slice(0, 20);
  }

  async fetch(request) {
    const role = request.headers.get('x-role');
    const who = await this.who(request.headers.get('x-ip') || 'local');
    if (role !== 'admin' && this.ctx.getWebSockets('ip:' + who).length >= PER_IP)
      return new Response('too many connections', { status: 429 });
    const [client, server] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(server, [role, 'ip:' + who]);
    server.serializeAttachment({ role, who });
    if (role === 'admin') {
      this.send(server, { t: 'hello', config: this.config, goals: this.goals, cap: this.cap, poll: this.pollView(), messages: this.recent(null, 400), saved: this.savedList(), bans: this.banCount(), online: this.online(), status: this.status, hasX: Boolean(this.env.X_BEARER_TOKEN) });
      this.ctx.waitUntil(this.poll());
    } else {
      this.send(server, { t: 'hello', config: publicConfig(this.config), goals: this.goals, cap: this.cap, poll: this.pollView(who), messages: this.recent('site', 60).map(this.forViewer), online: this.online() });
    }
    await this.wake(2000);
    return new Response(null, { status: 101, webSocket: client });
  }

  send(ws, data) {
    try {
      ws.send(typeof data === 'string' ? data : JSON.stringify(data));
    } catch {}
  }
  to(role, data) {
    const text = JSON.stringify(data);
    for (const ws of this.ctx.getWebSockets(role)) this.send(ws, text);
  }
  online() {
    return this.ctx.getWebSockets('viewer').length;
  }
  banCount() {
    return this.sql.exec('SELECT COUNT(*) AS c FROM bans').one().c;
  }
  recent(source, limit) {
    const rows = source
      ? this.sql.exec('SELECT * FROM messages WHERE source = ? ORDER BY n DESC LIMIT ?', source, limit)
      : this.sql.exec('SELECT * FROM messages ORDER BY n DESC LIMIT ?', limit);
    return rows.toArray().sort((a, b) => a.at - b.at);
  }
  savedList() {
    return this.sql.exec('SELECT * FROM messages WHERE saved = 1 ORDER BY n').toArray();
  }
  forViewer({ id, name, text, at, host }) {
    return { id, name, text, at, host };
  }

  // Oylamanın sayımı; `who` verilirse o kişinin seçimiyle birlikte.
  pollView(who) {
    if (!this.vote) return null;
    const counts = this.vote.options.map(() => 0);
    for (const r of this.sql.exec('SELECT choice, COUNT(*) AS c FROM votes WHERE poll = ? GROUP BY choice', this.vote.id)) counts[r.choice] = r.c;
    const mine = who ? this.sql.exec('SELECT choice FROM votes WHERE poll = ? AND who = ?', this.vote.id, who).toArray()[0]?.choice ?? null : undefined;
    return { ...this.vote, counts, mine };
  }
  setPoll(poll) {
    if (this.vote?.id !== poll?.id) this.sql.exec('DELETE FROM votes');
    this.vote = poll;
    this.set('poll', poll);
    this.sharePoll();
  }
  setGoals(goals) {
    this.goals = goals;
    this.set('goals', goals);
    this.shareGoals();
  }
  shareGoals() {
    for (const role of ['viewer', 'admin']) this.to(role, { t: 'goals', goals: this.goals, cap: this.cap });
  }
  async pollCap() {
    const { contract } = this.config;
    if (!contract || !this.goals.length) return;
    const cap = await marketCap(contract).catch(() => null);
    if (cap === null || contract !== this.config.contract || cap === this.cap) return;
    this.cap = cap;
    const goals = reachGoals(this.goals, cap);
    if (goals.some((g, i) => g.reachedAt !== this.goals[i].reachedAt)) this.setGoals(goals);
    else this.shareGoals();
  }
  sharePoll() {
    for (const role of ['viewer', 'admin']) this.to(role, { t: 'poll', poll: this.pollView() });
  }

  add(list) {
    const fresh = [];
    for (const m of list) {
      const row = this.sql
        .exec(
          'INSERT OR IGNORE INTO messages (id, source, name, who, text, at, host) VALUES (?, ?, ?, ?, ?, ?, ?) RETURNING *',
          m.id, m.source, clean(m.name, 40) || '?', m.who, clean(m.text, 1000), m.at, m.host ? 1 : 0)
        .toArray()[0];
      if (row) fresh.push(row);
    }
    if (!fresh.length) return;
    this.sql.exec('DELETE FROM messages WHERE saved = 0 AND n <= (SELECT MAX(n) FROM messages) - ?', KEEP);
    this.to('admin', { t: 'messages', messages: fresh });
    for (const m of fresh) if (m.source === 'site') this.to('viewer', { t: 'message', message: this.forViewer(m) });
  }

  async webSocketMessage(ws, raw) {
    const { role, who } = ws.deserializeAttachment();
    if (typeof raw !== 'string' || raw.length > 8000) return ws.close(1009, 'too big');
    let d;
    try {
      d = JSON.parse(raw);
    } catch {
      return;
    }
    if (!d || typeof d !== 'object') return;
    if (role === 'admin') return this.command(ws, d);
    if (d.t === 'vote') return this.castVote(ws, who, d);
    if (d.t !== 'say') return;
    const refuse = (error) => this.send(ws, { t: 'refused', error });
    if (this.sql.exec('SELECT 1 FROM bans WHERE who = ?', who).toArray().length) return refuse('You can’t write in this chat.');
    const say = checkSay(d);
    if (say.error) return refuse(say.error);
    if (!this.allow('say3:' + who, 1, 2500) || !this.allow('say60:' + who, 10, 60_000)) return refuse('Slow down a little, then send it again.');
    this.add([{ id: 'site:' + crypto.randomUUID(), source: 'site', who, at: Date.now(), ...say }]);
    this.send(ws, { t: 'sent' });
  }

  async castVote(ws, who, d) {
    const v = this.vote;
    if (!v?.open || d.poll !== v.id || !Number.isInteger(d.choice) || !(d.choice in v.options)) return;
    if (!this.allow('vote:' + who, 20, 60_000)) return;
    this.sql.exec('INSERT INTO votes VALUES (?, ?, ?) ON CONFLICT DO UPDATE SET choice = excluded.choice', v.id, who, d.choice);
    this.send(ws, { t: 'poll', poll: this.pollView(who) });
    // Herkese tek tek değil, saniyede en çok bir kez duyurulur.
    this.votesMoved = true;
    await this.wake(1000);
  }

  command(ws, d) {
    if (d.t === 'poll') {
      const { error, ...poll } = checkPoll(d);
      if (error) return this.send(ws, { t: 'pollError', error });
      this.setPoll({ id: crypto.randomUUID(), ...poll, open: true });
    }
    if (d.t === 'goals') {
      const { goals, errors } = checkGoals(d.goals, this.goals);
      if (errors) return this.send(ws, { t: 'goalErrors', errors });
      this.setGoals(goals);
      this.ctx.waitUntil(this.pollCap().then(() => this.wake(1000)));
    }
    if (d.t === 'pollEnd' && this.vote) this.setPoll({ ...this.vote, open: false });
    if (d.t === 'pollClear') this.setPoll(null);
    if (d.t === 'say') {
      const text = clean(d.text, 400);
      if (text) this.add([{ id: 'site:' + crypto.randomUUID(), source: 'site', who: 'host', name: 'Santa', text, at: Date.now(), host: true }]);
    }
    if (d.t === 'save' && typeof d.id === 'string') {
      this.sql.exec('UPDATE messages SET saved = ? WHERE id = ?', d.on ? 1 : 0, d.id);
      this.to('admin', { t: 'saved', messages: this.savedList() });
    }
    if (d.t === 'delete' && typeof d.id === 'string') this.remove('id', d.id);
    if (d.t === 'ban' && typeof d.id === 'string') {
      const m = this.sql.exec("SELECT who, name FROM messages WHERE id = ? AND source = 'site' AND host = 0", d.id).toArray()[0];
      if (m) {
        this.sql.exec('INSERT OR IGNORE INTO bans VALUES (?, ?, ?)', m.who, m.name, Date.now());
        this.remove('who', m.who);
      }
    }
    if (d.t === 'unban') this.sql.exec('DELETE FROM bans');
    if (d.t === 'ban' || d.t === 'unban') this.to('admin', { t: 'bans', bans: this.banCount() });
    if (d.t === 'config') {
      const { config, errors } = checkConfig({ ...this.config, ...d.config });
      if (errors) return this.send(ws, { t: 'configErrors', errors });
      const before = this.config;
      this.config = config;
      this.set('config', config);
      this.to('admin', { t: 'config', config });
      this.to('viewer', { t: 'config', config: publicConfig(config) });
      if (before.contract !== config.contract) {
        this.closePump();
        this.setStatus({ pumpLive: null, pumpViewers: null });
        this.cap = null;
        this.capAt = 0;
        // Hedefler coine aittir: yeni kontratta sayaçlar baştan başlar.
        this.setGoals(this.goals.map((g) => ({ ...g, reachedAt: 0, done: '' })));
        this.ctx.waitUntil(this.wake(1000));
      }
      if (before.contract !== config.contract || before.xPost !== config.xPost) this.ctx.waitUntil(this.poll());
    }
  }
  remove(column, value) {
    const gone = this.sql.exec(`DELETE FROM messages WHERE ${column === 'who' ? 'who' : 'id'} = ? RETURNING id`, value).toArray().map((r) => r.id);
    if (!gone.length) return;
    this.to('admin', { t: 'gone', ids: gone });
    this.to('viewer', { t: 'gone', ids: gone });
  }

  async webSocketClose(ws, code) {
    try {
      ws.close(code === 1005 || code === 1006 ? 1000 : code);
    } catch {}
    await this.wake(2000);
  }
  async webSocketError() {
    await this.wake(2000);
  }

  // Tek alarm: kısa sürede izleyici sayısını duyurur, panel açıksa dış kaynakları yoklar.
  async wake(ms) {
    const at = await this.ctx.storage.getAlarm();
    if (at === null || at > Date.now() + ms) await this.ctx.storage.setAlarm(Date.now() + ms);
  }
  async alarm() {
    const online = this.online();
    if (online !== this.lastOnline) {
      this.lastOnline = online;
      this.to('viewer', { t: 'online', online });
      this.to('admin', { t: 'online', online });
    }
    if (this.votesMoved) {
      this.votesMoved = false;
      this.sharePoll();
    }
    const admin = this.ctx.getWebSockets('admin').length > 0;
    // Hedefler panel kapalıyken de dakikada bir kontrol edilir.
    const watching = this.config.contract && this.goals.some((g) => !g.reachedAt);
    if (Date.now() - (this.capAt || 0) > 30_000) {
      this.capAt = Date.now();
      await this.pollCap();
    }
    if (admin) await this.poll();
    else this.closePump();
    if (admin || watching) await this.wake(admin ? TICK : 60_000);
  }

  setStatus(change) {
    const next = { ...this.status, ...change };
    if (JSON.stringify(next) === JSON.stringify(this.status)) return;
    this.status = next;
    this.to('admin', { t: 'status', status: next });
  }
  closePump() {
    const old = this.pump;
    this.pump = null;
    try {
      old?.close(1000, 'bye');
    } catch {}
    this.setStatus({ pump: 'off' });
  }

  async poll() {
    if (this.polling && Date.now() - this.polling < 12_000) return;
    this.polling = Date.now();
    try {
      await Promise.all([this.pollPump(), this.pollX()]);
    } finally {
      this.polling = 0;
    }
  }
  async pollPump() {
    const { contract } = this.config;
    if (!contract) return this.setStatus({ pump: 'off' });
    if (!this.pump) {
      this.setStatus({ pump: 'connecting' });
      try {
        let ws = null;
        ws = await openPump(contract, {
          onMessages: (list) => contract === this.config.contract && this.add(list),
          onState: (state) => {
            if (ws && this.pump !== ws) return;
            if (state === 'off') this.pump = null;
            this.setStatus({ pump: state === 'on' ? 'on' : 'error' });
          },
        });
        if (contract === this.config.contract) this.pump = ws;
        else ws.close(1000, 'changed');
      } catch (e) {
        console.warn('pump sohbeti', e.message);
        this.setStatus({ pump: 'error' });
      }
    }
    const v = await pumpViewers(contract).catch(() => null);
    if (contract === this.config.contract) this.setStatus({ pumpLive: v?.live ?? null, pumpViewers: v?.viewers ?? null });
  }
  async pollX() {
    const { xPost, xDaily } = this.config;
    const token = this.env.X_BEARER_TOKEN;
    if (!token || !xPost) return this.setStatus({ x: 'off' });
    const id = xPost.match(/\/status\/(\d+)/)[1];
    const day = new Date().toISOString().slice(0, 10);
    let s = this.get('x', {});
    if (s.id !== id) s = { ...s, id, since: null };
    if (s.day !== day) s = { ...s, day, read: 0 };
    // Bir istek en az 10 gönderi okuyabildiği için sınırı aşacak isteği hiç atma.
    if (xDaily - s.read < 10) return this.setStatus({ x: 'limit', xRead: s.read });
    if (s.last && Date.now() - s.last < 30_000) return;
    this.set('x', (s = { ...s, last: Date.now() }));
    try {
      const { messages, read, newest } = await readReplies(id, s.since, xDaily - s.read, token);
      this.set('x', { ...s, since: newest || s.since, read: s.read + read });
      this.add(messages.reverse());
      this.setStatus({ x: 'on', xRead: s.read + read });
    } catch (e) {
      console.warn('X yanıtları', e.message);
      this.setStatus({ x: 'error' });
    }
  }
}
