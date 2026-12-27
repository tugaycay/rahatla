# RAHATLA: Mimari ve Yol Haritası

Tarih: 27 Aralık 2026
Durum: İlk oynanabilir sürüm bilgisayarda çalışıyor. Gerçek telefonda ve gerçek fotoğrafla henüz denenmedi, yayınlanmadı.

## 1. Oyun ve öncelikler

Oyuncu kadın veya erkek bir 3D karakter seçer, bir fotoğraftaki yüzü ona aktarır ve karakterle mizahi etkileşimlere girer.

Bir karar çelişki yaratırsa şu sıra geçerlidir:

1. Gerçekçi yüz aktarımı
2. Zayıf telefonlarda bile akıcı oyun
3. Sunucusuz ve düşük maliyetli yapı

**Değişmez kural: yalnızca ücretsiz araçlar.** Ücretli yazılım, model, ses veya abonelik kullanılmaz. Tek istisna mağaza hesaplarıdır. Onlar da oyun Android'de ücretsiz test edilip hazır olduktan sonra, en sonda alınır.

## 2. Teknoloji kararları

Oyunun linkten açılması istendiği için Unity yerine web teknolojisi seçildi.

| Konu | Seçim | Neden |
|---|---|---|
| Dil | TypeScript | Tek kod: tarayıcı, sonra Android ve iOS |
| 3D | Three.js | Hafif, linkten hızlı açılır |
| Yüz algılama | MediaPipe Face Landmarker | 478 nokta, cihaz içinde ve çevrimdışı |
| Görüntü işleme | Kendi kodumuz | OpenCV'ye gerek kalmadı |
| 3D karakter | Blender + MPFB | Ücretsiz, varlıkları CC0 |
| Animasyon | Koddan üretilen yaylı hareket | İndirilecek dosya yok |
| Ses | Koddan üretilen efektler, telefonun kendi Türkçe sesi | İndirilecek dosya yok |
| Derleme ve test | Vite, Vitest | Hızlı ve ücretsiz |
| Yayın | GitHub Pages | Ücretsiz link |
| Mağaza uygulaması (sonra) | Capacitor | Aynı kodu Android ve iOS'a paketler |
| Reklam ve satın alma (sonra) | AdMob ve mağaza satın alma eklentileri | Yalnızca mağaza sürümünde |

**Kullanılmayacaklar:** sunucu, veritabanı, kullanıcı hesabı, bulut yapay zekâsı.

## 3. Ekranlar

```
Açılış → İlk kullanım onayı → Ana ekran → Karakter seçimi → Fotoğraf → Yüz önizleme → Oyun
                                  └→ Ayarlar
```

| Ekran | İçerik |
|---|---|
| İlk kullanım onayı | 18+ beyanı, fotoğraf izni kuralı, gizlilik özeti. Bir kez gösterilir |
| Ana ekran | Logo, son karakter, Oyna, Yeni karakter, Ayarlar |
| Karakter seçimi | Yan yana kadın ve erkek 3D karakter |
| Fotoğraf | Oyun içinde açılan canlı kamera, galeri veya hazır yüz. İyi fotoğraf için kısa ipuçları |
| Yüz önizleme | Dönen kafa. Konum, boyut ve ten rengi ince ayarı |
| Oyun | Ortada karakter, üstte konuşma balonu ve sakinlik göstergesi, altta kaydırılan etkileşim butonları |
| Ayarlar | Ses, titreşim, grafik kalitesi, fotoğraflarımı sil, satın almaları geri yükle |

Tüm ekranlar dikeydir. Ana butonlar başparmağın ulaştığı alt bölgede durur, dokunma alanı en az 48 dp olur ve çentikli ekranlarda güvenli alan kullanılır.

## 4. Yazılım mimarisi

```
OYUN/
├── PLAN.md
├── .github/workflows/yayin.yml   GitHub Pages yayını
├── blender/build_character.py    iki karakteri baştan üretir
└── web/
    ├── src/core/      etkileşim, duygu, replik (ekrandan bağımsız, testli)
    ├── src/face/      algılama, fotoğraf kontrolü, yüz aktarımı, hazır yüzler
    ├── src/stage/     3D sahne, karakter, tepki hareketleri
    ├── src/main.ts    ekranlar ve oyun akışı
    ├── src/effects.ts uçan el, yazı, kalp ve yıldızlar
    ├── src/audio.ts   ses efektleri
    ├── src/storage.ts cihazdaki kayıt
    ├── tests/         otomatik testler
    ├── tools/         geliştirme araçları, internetsiz çalışma
    └── public/        karakterler ve yüz algılama dosyaları
```

**Kurallar**

- Oyun kuralları 3D sahneden ve ekrandan bağımsızdır.
- Yeni replik eklemek için `web/src/core/lines.ts` dosyasına satır eklemek yeterlidir.
- Karakter modeli değişirse geliştirme sunucusunda `/tools/heads.html` bir kez açılır. Bu sayfa kafadaki yüz noktalarını yeniden ölçer.

**Komutlar** (`web` klasöründe): `npm run dev` geliştirme, `npm test` testler, `npm run build` yayın sürümü.

## 5. Yüz aktarımı

| Adım | İşlem | Durum |
|---|---|---|
| 1 | Fotoğrafı doğru yöne çevir, uzun kenarı 1600 px'e küçült | Yapıldı |
| 2 | 478 yüz noktasını bul, birden fazla yüz varsa oyuncuya sor | Yapıldı |
| 3 | Küçük, yandan veya ağzı açık yüzü nedenini söyleyerek reddet | Yapıldı |
| 4 | Yüzü 3D kafanın aynı noktalarına üçgen üçgen esnet | Yapıldı |
| 5 | Işık farkını azalt, ten rengini vücuda uygula | Yapıldı |
| 6 | Kenarları cilde yumuşakça karıştır | Yapıldı |
| 7 | 768×768 tek doku olarak kaydet, özgün fotoğrafı saklama | Yapıldı |
| 8 | Çene, yüz genişliği, göz, burun ve ağız yerini kişiye uydur (3D kafa da değişir) | Yapıldı |
| 9 | Bulanık fotoğrafı uyar | Sonra |

**Nasıl hizalanıyor:** Aynı yüz algılayıcı önce 3D kafanın kendi görüntüsünde çalıştırıldı. Böylece göz, burun, ağız ve çenenin kafadaki tam yeri biliniyor.

**Denendi:** Gerçek kişiye ait olmayan, eğik ve yandan ışıklı çizim yüzlerle. **Henüz denenmedi:** gerçek fotoğraflar.

**Bilinen sınırlar:** gözlük, yoğun sakal, açık ağız, yan profil, sert gölge. Kulaklar, saç ve başın arkası modelden gelir.

## 6. Etkileşimler

| Etkileşim | Karakter tepkisi | Yüz ifadesi | Efekt |
|---|---|---|---|
| Tokat | Kafa abartılı döner | Şaşkın | Kızaran yanak, yıldızlar |
| Yumruk | Geriye yaylanır | Sersem | Çizgi film patlaması, mor leke |
| Tekme | Zıplayıp döner | Şaşkın, kızgın | Toz bulutu |
| Kırbaç | Sıçrar, dans eder gibi kaçar | Korkmuş | Şaklama çizgileri |
| Gıdıklama | Kıvranır | Kahkaha | Gülme yazıları |
| Boyun gıdıklama | Omuzlarını kaldırır | Kıkırdama | Titreşim çizgileri |
| Öpme (yanaktan) | Utanır | Mahcup | Kalpler, pembe yanak |
| Sarılma | Sarılıp rahatlar | Mutlu | Sıcak ışık |

### İçerik sınırları

- Darbeler çizgi film gibidir. Kan, açık yara, acı çığlığı ve ölüm yoktur.
- Morarma kısa sürede kaybolan, abartılı bir renk lekesidir.
- Karakter her zaman ayağa kalkar ve espri yapar.
- Cinsel içerik ve çıplaklık yoktur.
- Replikler dış görünüş, köken, din, cinsiyet veya engellilikle alay etmez.

## 7. Duygu ve replik sistemi

Karakterin üç değeri vardır (0-100): **öfke**, **pişmanlık**, **neşe**. Her etkileşim bunları değiştirir, zamanla normale dönerler. En yüksek değer ifadeyi ve replik grubunu belirler.

```json
{
  "id": "tokat_alay_01",
  "etkilesim": "tokat",
  "ruhHali": "alayci",
  "metin": "Bence biraz abartıyorsun!",
  "ses": "tokat_alay_01",
  "agirlik": 1
}
```

**Tekrarı önleme**

- Son 8 replik yeniden seçilmez.
- Uygun replik kalmazsa genel repliklere geçilir.
- Karakter her dokunuşta konuşmaz, aralarda yalnızca ses çıkarır.
- Hızlı dokunuşta konuşmalar üst üste binmez.

İlk sürüm hedefi: etkileşim başına 8, genel 40, toplam yaklaşık 100 replik.

## 8. Ses

- Etkileşim sesleri ve karakterin inleme, gülme sesleri kodla üretilir, her çalışta tonu biraz değişir.
- Karakter sesli konuşmaz; replikler yalnızca balonda yazı olarak çıkar.
- Gerçek kişilerin sesi taklit edilmez.
- İstenirse sonra kendi kayıtlarımız veya CC0 sesler eklenir.

## 9. Performans

| Ölçüt | Hedef | Ölçülen |
|---|---|---|
| Kare hızı | Zayıf telefonda 30, diğerlerinde 60 FPS | Mac'te 60 FPS, telefonda ölçülmedi |
| İlk açılışta inen | 15 MB altı | Yaklaşık 9,6 MB (sıkıştırılmış hesap) |
| Fotoğraftan karaktere | 3 saniye altı | Mac'te yaklaşık 0,13 sn (algılayıcı yüklüyken) |
| RAM | 400 MB altı | Ölçülmedi |
| Karakter (ekranda görünen) | 35 bin üçgen altı | Yaklaşık 30 bin |

Oyun yavaş kaldığını fark ederse çözünürlüğü, sonra gölgeyi kendiliğinden düşürür.

## 10. Gizlilik

- Fotoğraf ve yüz noktaları telefondan çıkmaz.
- Özgün fotoğrafın kopyası saklanmaz, yalnızca üretilen yüz dokusu kalır.
- Yayın sürümünde tarayıcı, oyunun kendi adresi dışına bağlanmasını engeller.
- Ayarlar'daki tek düğme tüm yüzleri siler.
- Reklam eklentisine fotoğraf veya yüz verisi verilmez.
- Oyunda paylaşma ve video kaydı düğmesi bulunmaz.
- Oyuncu, fotoğraftaki kişinin yetişkin olduğunu ve izin verdiğini onaylar.
- Mağaza için gizlilik politikası sayfası gerekir. GitHub Pages'te ücretsiz tutulabilir.

## 11. Gelir modeli

| Yöntem | Kural |
|---|---|
| Ödüllü reklam | Oyuncu isterse izler, bir ekstra açılır |
| Geçiş reklamı | Yalnızca ekran geçişinde, etkileşim sırasında asla |
| Reklamları kaldır | Tek seferlik satın alma |
| Ekstra paketler | Kıyafet, sahne, replik paketi |

İnternet yoksa reklam alanı gizlenir ve oyun devam eder. Satın alma cihazda doğrulanır. Bu, sunucu doğrulamasından daha az güvenlidir, sunucusuz yapının bilinçli bir bedelidir.

## 12. Yol haritası

| Aşama | İçerik | Durum |
|---|---|---|
| 1. İlk oynanabilir sürüm | İki karakter, fotoğraftan yüz, dokunulan yere vurma, 10 alet, giydirme, boy ve kilo, yüzde biriken izler, bayılma, tel tel saç, sesler, internetsiz oynama | Bilgisayarda çalışıyor |
| 2. Link | GitHub Pages'te yayın | Hazır, onay bekliyor |
| 3. Telefon denemesi | Android ve iPhone'da hız, kamera, ses. Gerçek ve izinli fotoğraflarla yüz kalitesi | Sırada |
| 4. İyileştirme | Gerçek kayıt sesler, daha çok replik | Sonra |
| 5. Mağaza sürümü | Capacitor, reklam, satın alma, gizlilik politikası | En son |

**Aşama 3 "bitti" koşulu:** 10 farklı fotoğraftan en az 8'inde göz, burun ve ağız doğru yerde ve kenar izi belirgin değil.

## 13. Riskler

| Risk | Etki | Önlem |
|---|---|---|
| Mağaza reddi (gerçek kişiye şiddet veya zorbalık algısı) | Çok yüksek | Bölüm 6 ve 10'daki sınırlar, hazır yüzler, mizah vurgusu. Onay garanti değildir |
| Gerçek fotoğrafta yüz yapıştırılmış gibi durur | Yüksek | Aşama 3'te sınanır |
| Zayıf telefonda takılma | Orta | Kendiliğinden kalite düşürme, Aşama 3'te ölçüm |
| iPhone'da tarayıcının kayıtlı yüzü silmesi | Düşük | Oyuncu yüzü yeniden ekler, mağaza sürümünde kalıcı kayıt |

## 14. Maliyet

| Kalem | Tutar |
|---|---|
| Sunucu | 0 |
| Bütün geliştirme araçları | 0 |
| GitHub Pages | 0 (ücretsiz hesapta depo herkese açık olmalı) |
| Google Play geliştirici hesabı | Bir kez 25 $ (yayından önce doğrulanacak) |
| Apple geliştirici hesabı | Yılda 99 $, yalnızca App Store istenirse (yayından önce doğrulanacak) |
| Seslendirme ve ses efektleri | 0 (kendi kaydımız, CC0 sesler) |

## 15. Senden gerekenler

| Ne zaman | Ne |
|---|---|
| Aşama 2 | GitHub hesabı ve herkese açık depo için onay |
| Aşama 3 | Telefonunla deneme, izinli birkaç fotoğraf |
| Aşama 5 | Google ve istenirse Apple geliştirici hesabı. iOS için macOS 15.6 veya üstü |

## 16. GitHub

- `main` dalına her yüklemede testler çalışır, geçerse link kendiliğinden güncellenir.
- Depo herkese açık olacağı için kodu herkes görebilir. Oyuncuların fotoğrafları oraya gitmez.
- Deneme fotoğrafları ve mağaza imza anahtarları asla yüklenmez.
