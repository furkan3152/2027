import { checkSession, makeSession, same } from './rules.js';
export { Room } from './room.js';

const json = (data, status = 200, headers = {}) =>
  Response.json(data, { status, headers: { 'cache-control': 'no-store', ...headers } });
const cookie = (request, name) =>
  (request.headers.get('cookie') || '').split(/;\s*/).find((c) => c.startsWith(name + '='))?.slice(name.length + 1);

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const room = env.ROOM.get(env.ROOM.idFromName('main'));
    const ip = request.headers.get('cf-connecting-ip') || 'local';
    const password = env.ADMIN_PASSWORD || '';
    const ready = password.length >= 12;
    // Başka bir site, giriş yapmış yöneticinin tarayıcısını kullanamasın.
    const origin = request.headers.get('origin');
    if (origin && URL.parse(origin)?.host !== url.host) return json({ error: 'origin' }, 403);

    if (url.pathname === '/ws' || url.pathname === '/ws/panel') {
      if (request.headers.get('upgrade') !== 'websocket') return json({ error: 'upgrade' }, 426);
      const admin = url.pathname === '/ws/panel';
      if (admin && !(ready && (await checkSession(cookie(request, 'panel'), password)))) return json({ error: 'auth' }, 401);
      const headers = new Headers(request.headers);
      headers.delete('cookie');
      headers.set('x-role', admin ? 'admin' : 'viewer');
      headers.set('x-ip', ip);
      return room.fetch(new Request(request, { headers }));
    }

    if (url.pathname === '/api/session') {
      if (!ready) return json({ error: 'setup' }, 503);
      return json({ ok: await checkSession(cookie(request, 'panel'), password) });
    }

    if (url.pathname === '/api/login' && request.method === 'POST') {
      if (!ready) return json({ error: 'setup' }, 503);
      if (!(await room.loginAllowed(ip))) return json({ error: 'wait' }, 429);
      const body = await request.json().catch(() => ({}));
      if (!(await same(body?.password ?? '', password))) return json({ error: 'password' }, 401);
      await room.loginClear(ip);
      const flags = `Path=/; HttpOnly; SameSite=Strict; Max-Age=${14 * 86400}${url.protocol === 'https:' ? '; Secure' : ''}`;
      return json({ ok: true }, 200, { 'set-cookie': `panel=${await makeSession(password)}; ${flags}` });
    }

    if (url.pathname === '/api/logout' && request.method === 'POST')
      return json({ ok: true }, 200, { 'set-cookie': 'panel=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0' });

    return env.ASSETS ? env.ASSETS.fetch(request) : json({ error: 'not found' }, 404);
  },
};
