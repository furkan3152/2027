// Boş bir yerel veriyle uçtan uca deneme (canlı sitede çalıştırma, veri yazar):
//   npx wrangler dev --port 8799 --persist-to /tmp/bos-klasor
//   node test/e2e.cjs http://localhost:8799 [ekran görüntüsü klasörü]
const { chromium, devices } = require('playwright');
const assert = require('node:assert/strict');
const BASE = process.argv[2] || 'http://localhost:8787';
const OUT = process.argv[3];
const PASSWORD = process.env.ADMIN_PASSWORD || 'deneme-sifresi-123';
const CA = '8LfGm2V7n27JRxdNuJsWoWJxHCwtDGZUxU3SU1wpump'; // canlı bir pump.fun sohbeti; yalnızca okunur
const step = (t) => console.log('✓', t);
(async () => {
  const browser = await chromium.launch();
  const problems = [];
  const page = async (o) => {
    const p = await (await browser.newContext(o)).newPage();
    p.setDefaultTimeout(12000);
    p.on('pageerror', (e) => problems.push(e.message));
    p.on('console', (m) => m.type() === 'error' && !/401/.test(m.text()) && problems.push(m.text()));
    return p;
  };
  const shot = (p, name, o) => OUT && p.screenshot({ path: `${OUT}/${name}.png`, ...o });
  try {
    const site = await page({ viewport: { width: 1440, height: 900 } });
    await site.goto(BASE);
    await site.waitForTimeout(1800);
    await shot(site, 'site-kapali');

    const opens = (path) => new Promise((r) => {
      const w = new WebSocket(BASE.replace('http', 'ws') + path);
      w.onopen = () => (w.close(), r(true));
      w.onerror = () => r(false);
    });
    assert.deepEqual([await opens('/ws'), await opens('/ws/panel')], [true, false]);
    assert.equal((await fetch(BASE + '/api/login', { method: 'POST', headers: { origin: 'https://evil.example' }, body: '{}' })).status, 403);
    step('panel kanalı şifresiz ve yabancı siteden kapalı');

    const panel = await page({ viewport: { width: 1440, height: 900 } });
    await panel.goto(BASE + '/panel');
    await panel.fill('#password', 'yanlis');
    await panel.click('#login button');
    await panel.getByText('Şifre yanlış.').waitFor();
    await panel.fill('#password', PASSWORD);
    await panel.click('#login button');
    await panel.locator('#app').waitFor();
    step('giriş');

    await panel.getByText('Yayın ve coin bilgileri').click();
    await panel.fill('[name=contract]', 'yanlis');
    await panel.click('#configForm button');
    await panel.getByText('32-44 karakter').waitFor();
    for (const [k, v] of Object.entries({ coinName: 'Santa’s off work', ticker: 'OFF', contract: CA, player: 'https://youtu.be/dQw4w9WgXcQ', xSpace: 'https://x.com/i/spaces/1VNdJyeqLnPoWL', xProfile: 'https://x.com/santa' })) await panel.fill(`[name=${k}]`, v);
    await panel.click('#configForm button');
    await panel.click('#live');
    await panel.getByText('Yayındasın').waitFor();
    await site.locator('#watch').waitFor();
    assert.equal(await site.locator('#contract').textContent(), CA);
    step('ayarlar siteye anında geçti');

    await site.fill('#name', 'Ayşe');
    await site.fill('#text', 'What are you having for dinner Santa?');
    await site.click('#say button');
    await panel.locator('#list').getByText('having for dinner').waitFor();
    await site.waitForFunction(() => document.querySelector('#text').value === '');
    await site.fill('#text', 'join www.scam.com');
    await site.click('#say button');
    await site.getByText('Links are off').waitFor();
    await panel.fill('#text', 'Kebab. Always kebab.');
    await panel.click('#say button');
    await site.locator('#messages .host').first().waitFor();
    step('site sohbeti iki yönlü, bağlantı engelli');

    if (await panel.locator('#list [data-source=pump]').first().waitFor({ timeout: 15000 }).then(() => 1, () => 0)) step('pump.fun yorumları panelde: ' + (await panel.locator('#list [data-source=pump]').count()));
    else problems.push('pump.fun yorumu gelmedi');

    await panel.locator('#list li', { hasText: 'having for dinner' }).last().getByText('Ayır').click();
    await panel.locator('#savedList').getByText('having for dinner').first().waitFor();
    step('yorum ayırma');

    if (await panel.getByText('Siteden kaldır').count()) await panel.getByText('Siteden kaldır').click();
    await panel.fill('[name=options]', 'Eat a raw onion like an apple\nPrank call the North Pole\nSing Jingle Bells in Turkish');
    await panel.getByText('Oylamayı başlat').click();
    await site.locator('.scarf').nth(1).click();
    await site.locator('.scarf[aria-pressed=true]').getByText('1 vote').waitFor();
    await panel.locator('#pollNow').getByText('1 oy').waitFor();
    await site.locator('.scarf').nth(2).click();
    await site.waitForFunction(() => [...document.querySelectorAll('.scarf .label span')].map((e) => e.textContent).join() === '0 votes,0 votes,1 vote');
    step('görev oylaması, oy değiştirme');

    await panel.getByText('Market cap hedefleri').click();
    await panel.click('#goalAdd');
    await panel.locator('.goal').last().locator('[name=cap]').fill('50000');
    await panel.locator('.goal').last().locator('[name=text]').fill('10 SOL buyback');
    await panel.getByText('Hedefleri yayınla').click();
    await panel.getByText('Solscan bağlantısı gerekli').waitFor();
    await panel.locator('.goal').last().getByText('Hedefi çıkar').click();
    if (!(await panel.locator('.goal').count())) await panel.click('#goalDraft');
    await panel.getByText('Hedefleri yayınla').click();
    await site.locator('#line li').nth(5).waitFor();
    await site.getByText('hours left to do it').first().waitFor();
    await panel.locator('.goal [name=done]').first().fill('https://x.com/santa/status/1');
    await panel.getByText('Hedefleri yayınla').click();
    await site.getByText('See the proof').waitFor();
    step('hedefler: gerçek market cap ile ulaşıldı, kilitlendi, kanıt eklendi');

    await panel.waitForTimeout(600);
    await shot(panel, 'panel');
    await site.waitForTimeout(800);
    await shot(site, 'site-tam', { fullPage: true });
    const phone = await page(devices['iPhone 13']);
    await phone.goto(BASE);
    await phone.waitForTimeout(2000);
    assert.ok(await phone.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'telefonda yana taşma');
    await phone.locator('#days').scrollIntoViewIfNeeded();
    await phone.waitForTimeout(400);
    await phone.evaluate(() => scrollTo(0, 0));
    await shot(phone, 'telefon', { fullPage: true });
    const pp = await page({ ...devices['iPhone 13'], storageState: await panel.context().storageState() });
    await pp.goto(BASE + '/panel');
    await pp.locator('#list li').first().waitFor();
    assert.ok(await pp.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'panel telefonda taşıyor');
    await shot(pp, 'panel-telefon');
    step('telefon görünümü taşmıyor');

    panel.on('dialog', (d) => d.accept());
    await panel.locator('#list li', { hasText: 'having for dinner' }).last().getByText('Yasakla').click();
    await site.waitForFunction(() => !document.querySelector('#messages').textContent.includes('having for dinner'));
    await site.fill('#text', 'hello again');
    await site.click('#say button');
    await site.getByText('You can’t write').waitFor();
    await panel.getByText('Yasaklılar').click();
    await panel.click('#unban');
    await panel.getByText('Yasaklı kimse yok').waitFor();
    step('yasaklama ve kaldırma');
  } catch (e) {
    problems.push(e.message);
  }
  await browser.close();
  console.log(problems.length ? 'SORUN:\n' + problems.join('\n') : 'Hepsi geçti');
  process.exit(problems.length ? 1 : 0);
})();
