# Santa's off work

Noel Baba'nın canlı yayın sitesi ve yayın paneli. Cloudflare Worker, tek bir Durable Object ve derleme adımı olmayan düz HTML/JS.

- `/` örgü kazak görünümlü site: yayın, sohbet, görev oylaması, izin sayacı, hedef çorapları
- `/panel` yayın paneli: site, pump.fun ve X yorumları tek akışta
- Aynı anda yayın açma adımları: [docs/YAYIN.md](docs/YAYIN.md)

## Çalıştırma

```
npm install
echo 'ADMIN_PASSWORD=en-az-12-karakter' > .dev.vars
npm run dev
npm test
```

## Yayına alma

```
npx wrangler deploy
npx wrangler secret put ADMIN_PASSWORD     # panel şifresi, en az 12 karakter
npx wrangler secret put X_BEARER_TOKEN     # isteğe bağlı, X yanıtları için
```

Alan adı belli olunca `public/index.html` içindeki `og:image` adresini tam adrese çevir (`https://alanadi/og.png`), yoksa X bağlantı görselini göstermez.

## Bilinmesi gerekenler

- pump.fun yorumları resmî olmayan ama herkese açık bir bağlantıdan salt okunur gelir. Bozulursa yalnızca `src/pump.js` değişir.
- Ulaşılmış hedef sunucuda kilitlenir. 48 saat içinde kanıt eklenmezse sitede "Naughty" görünür. Kontrat değişirse hedefler sıfırlanır.
- Para içeren hedef (buyback, bağış, çekiliş) paranın durduğu cüzdan olmadan yayınlanmaz.
