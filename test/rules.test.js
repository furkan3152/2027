import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULTS, checkConfig, checkGoals, checkPoll, checkSay, checkSession, makeSession, playerUrl, publicConfig, reachGoals } from '../src/rules.js';
import { bestCap, readFrame, toMessage } from '../src/pump.js';
import { fromSearch } from '../src/xposts.js';

const CA = '8LfGm2V7n27JRxdNuJsWoWJxHCwtDGZUxU3SU1wpump';

test('sohbet: normal yorum geçer, boşluk ve görünmez karakter temizlenir', () => {
  assert.deepEqual(checkSay({ name: ' Ayşe  K ', text: 'ho\u202e ho\n\nho 🎅' }), { name: 'Ayşe K', text: 'ho ho ho 🎅' });
});
test('sohbet: bağlantı, adres, Santa taklidi ve boş yorum reddedilir', () => {
  for (const text of ['go to https://a.b', 'join scam.fun now', 'www.x', 'buy ' + CA, '', '   ', null]) assert.ok(checkSay({ name: 'bob', text }).error, String(text));
  for (const name of ['Santa', 's.a.n.t.a', 'Real_Santa99', 'ＳＡＮＴＡ', 'a', 'free.xyz', undefined]) assert.ok(checkSay({ name, text: 'hi' }).error, String(name));
});
test('sohbet: 240 karakterde kesilir', () => assert.equal(checkSay({ name: 'bob', text: 'a b '.repeat(200) }).text.length, 240));

test('ayar: varsayılan ve dolu ayar kabul edilir', () => {
  assert.ok(checkConfig(DEFAULTS).config);
  const { config } = checkConfig({ ...DEFAULTS, live: true, ticker: '$SANTA', contract: CA, xSpace: 'https://twitter.com/i/spaces/1VNdJyeqLnPoWL?s=20', xProfile: 'https://x.com/santa/' });
  assert.equal(config.ticker, 'SANTA');
  assert.equal(config.xSpace, 'https://x.com/i/spaces/1VNdJyeqLnPoWL');
  assert.equal(config.xProfile, 'https://x.com/santa');
});
test('ayar: hatalı alanlar tek tek bildirilir', () => {
  const { errors } = checkConfig({ ...DEFAULTS, contract: '0x12', player: 'javascript:alert(1)', xSpace: 'https://evil.com/i/spaces/1', xDaily: 1e9 });
  assert.deepEqual(Object.keys(errors).sort(), ['contract', 'player', 'xDaily', 'xSpace']);
});
test('ayar: iç ayarlar ziyaretçiye gitmez', () => {
  const p = publicConfig(DEFAULTS);
  assert.ok(!('xPost' in p) && !('xDaily' in p) && 'live' in p);
});
test('oynatıcı: yalnızca Cloudflare Stream ve YouTube', () => {
  assert.equal(playerUrl('https://customer-ab12.cloudflarestream.com/0123abc/watch'), 'https://customer-ab12.cloudflarestream.com/0123abc/iframe');
  for (const u of ['https://youtu.be/dQw4w9WgXcQ', 'https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=1', 'https://youtube.com/live/dQw4w9WgXcQ'])
    assert.equal(playerUrl(u), 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ');
  for (const u of ['http://youtu.be/dQw4w9WgXcQ', 'https://youtube.com.evil.io/watch?v=dQw4w9WgXcQ', 'https://evil.com/#customer-a.cloudflarestream.com', 'x']) assert.equal(playerUrl(u), null, u);
});

test('oturum: doğru imza geçer; bozuk, süresi dolmuş ve başka şifreli geçmez', async () => {
  const t = await makeSession('uzun-bir-sifre');
  assert.equal(await checkSession(t, 'uzun-bir-sifre'), true);
  assert.equal(await checkSession(t, 'baska-bir-sifre'), false);
  assert.equal(await checkSession(t.replace(/^\d/, '9'), 'uzun-bir-sifre'), false);
  assert.equal(await checkSession(t, 'uzun-bir-sifre', Date.now() + 15 * 864e5), false);
  assert.equal(await checkSession(undefined, 'uzun-bir-sifre'), false);
});

test('pump: gerçek çerçeve biçimleri okunur', () => {
  assert.equal(readFrame('0{"sid":"a"}').type, 'open');
  assert.equal(readFrame('40{"sid":"a"}').type, 'ready');
  assert.equal(readFrame('2').type, 'ping');
  assert.equal(readFrame('430[{"authenticated":false}]').type, 'joined');
  assert.equal(readFrame('42["pinnedMessage",{}]'), null);
  assert.equal(readFrame('42[bozuk'), null);
  const f = readFrame('42["newMessage",{"id":"1","username":"","userAddress":"BAEEbf4P6","message":"gm","timestamp":"2026-12-29T19:18:10.691Z"}]');
  assert.deepEqual(toMessage(f.list[0]), { id: 'pump:1', source: 'pump', name: 'BAEEbf', who: 'BAEEbf4P6', text: 'gm', at: 1798571890691 });
});
test('X: yanıtlar kullanıcı adıyla eşleşir, boş sonuç sorun çıkarmaz', () => {
  const r = fromSearch({ data: [{ id: '9', author_id: '1', text: '@santa @bob merry', created_at: '2026-12-29T00:00:00Z' }], includes: { users: [{ id: '1', username: 'ann' }] }, meta: { newest_id: '9' } });
  assert.equal(r.messages[0].name, '@ann');
  assert.equal(r.messages[0].text, 'merry');
  assert.deepEqual(fromSearch({ meta: { result_count: 0 } }), { read: 0, newest: null, messages: [] });
});
test('oylama: 2-4 farklı seçenek ister', () => {
  assert.deepEqual(checkPoll({ question: 'What next?', options: ['a', 'a', ' b ', '', 'c', 'd', 'e'] }), { question: 'What next?', options: ['a', 'b', 'c', 'd'] });
  assert.ok(checkPoll({ question: 'x', options: ['a', 'a'] }).error);
  assert.ok(checkPoll({ question: '', options: ['a', 'b'] }).error);
  assert.ok(checkPoll({ question: 'x' }).error);
});

const WALLET = 'https://solscan.io/account/uatQWmjrJaix7x1fbuPXyYGeFKCrypG96HvXJb5xApY';
test('hedef: para sözü cüzdansız kabul edilmez, gösteri sözü edilir', () => {
  for (const text of ['10 SOL buyback', 'We donate $500 to kids', 'Dev buy']) {
    assert.ok(checkGoals([{ cap: 50000, text }]).errors, text);
    assert.ok(checkGoals([{ cap: 50000, text, wallet: WALLET }]).goals, text);
  }
  assert.equal(checkGoals([{ cap: 100000, text: 'Ice bath in the suit' }, { cap: 50000, text: 'Sing' }]).goals[0].cap, 50000);
  assert.ok(checkGoals([{ cap: 5, text: 'x' }]).errors);
});
test('hedef: ulaşılan hedef silinemez ve değiştirilemez, kanıt eklenir', () => {
  const a = checkGoals([{ cap: 50000, text: 'Sing' }, { cap: 90000, text: 'Dance' }]).goals;
  const reached = reachGoals(a, 60000, 123);
  assert.deepEqual(reached.map((g) => g.reachedAt), [123, 0]);
  assert.equal(reachGoals(reached, 60000, 999)[0].reachedAt, 123);
  const after = checkGoals([], reached).goals;
  assert.deepEqual(after.map((g) => g.text), ['Sing']);
  const edited = checkGoals([{ id: reached[0].id, cap: 1, text: 'nothing', done: 'https://x.com/a/status/1' }], reached).goals;
  assert.equal(edited[0].text, 'Sing');
  assert.equal(edited[0].done, 'https://x.com/a/status/1');
});
test('market cap: en likit çift, yalnızca bu coin', () => {
  const pair = (address, marketCap, usd) => ({ baseToken: { address }, marketCap, liquidity: { usd } });
  assert.equal(bestCap({ pairs: [pair(CA, 9e9, 1), pair(CA, 60000.4, 5000), pair('baska', 1e6, 9e6)] }, CA), 60000);
  assert.equal(bestCap({ pairs: null }, CA), null);
});
