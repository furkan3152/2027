# Site, pump.fun ve X'te aynı anda yayın

```
kamera + mikrofon → OBS → Cloudflare Stream ─┬→ site
                     │                       ├→ pump.fun
                     │                       └→ X canlı yayın
                     └→ sanal ses kablosu ────→ X Space (yalnızca ses)
```

OBS tek yayın gönderir, Cloudflare çoğaltır. İnternetini üç kat yormaz.

## Bir kez yapılacaklar

1. **Cloudflare Stream:** Panelde Stream > Live inputs > Create. Verilen RTMPS adresini ve anahtarı OBS'te Ayarlar > Yayın > Özel kısmına gir.
2. **pump.fun:** Coinin sayfasında Start livestream > RTMP. Verilen adresi ve anahtarı Cloudflare'de aynı live input'un Outputs kısmına ekle.
3. **X canlı yayın:** x.com/i/live-studio > New livestream > RTMP. Adresi ve anahtarı ikinci Output olarak ekle. X Premium gerekir.
4. **X Space sesi:** Space, OBS'ten yayın kabul etmez; mikrofon ister. VB-Cable (Mac'te BlackHole) kur.
   - OBS > Ayarlar > Ses > İzleme aygıtı: CABLE Input
   - Ses karıştırıcı > mikrofon > Gelişmiş ses özellikleri: "İzle ve çıkışa ver"
   - Space'i açtığın tarayıcıda mikrofon: CABLE Output
   - Space'i bilgisayardan açamazsan telefondan aç, telefonu yanına koy. Telefonun hoparlörünü kapat, yoksa ses yankılanır.
5. **Panel:** Cloudflare Stream oynatıcı bağlantısını, kontratı, Space ve X bağlantılarını Ayarlar'a gir.

Yayın anahtarları şifre gibidir. Panele, sohbete ya da ekrana koyma.

## Her yayında

1. OBS'te yayını başlat, Cloudflare'de "Connected" yazdığını gör.
2. pump.fun ve X'te yayını başlat, Space'i aç.
3. Panelde "Yayın kapalı" düğmesine bas; sitede "Watch the stream" çıkar.
4. Bitince aynı düğmeyle kapat.

OBS: 1280x720, 30 fps, 3000-4500 kbps, keyframe 2 saniye, x264 ya da NVENC.

## Yorumlar

| Kaynak | Panelde | Not |
| --- | --- | --- |
| Site | Var | Silme, yasaklama, Santa olarak cevap |
| pump.fun | Var | Yalnızca okunur. Cevabı pump.fun'da yaz |
| X gönderisinin yanıtları | X_BEARER_TOKEN girilince | Ücretli: gönderi başına 0,005 $, yazan kişi için ayrıca 0,010 $ olabilir. Günlük sınır panelde |
| X canlı yayın ve Space sohbeti | Yok | X bunun için açık bir API vermiyor. X penceresini yanda açık tut |

## Maliyet

Cloudflare Stream: izlenen her 1.000 dakika 1 $, ayrıca kayıt için 1.000 dakika başına ayda 5 $ ön ödeme. Sitede 100 kişi 3 saat izlerse yaklaşık 18 $. Oynatıcı ancak izleyici basınca açılır.
Ücretsiz seçenek: OBS'e çoklu RTMP eklentisi kur, siteye YouTube canlı yayın bağlantısı gir.

## Prova

İlk yayından önce hepsini 10 dakikalık bir denemeyle aç. Özellikle şunlara bak: Cloudflare'den pump.fun'a aktarım, aynı X hesabında Space ile canlı yayının birlikte açık kalması, seste yankı.
