# Mühendis Gelişim Portalı

Kişisel bir akademik gelişim ve bilgi yönetimi platformu — bir mühendislik
öğrencisinin (Mekatronik Mühendisliği, Marmara Üniversitesi) ders notlarını,
öğrendiklerini, günlüğünü, proje fikirlerini, araştırdığı konuları ve
programını/takvimini tek bir yerde tutması, üstüne yerel bir yapay zeka
modeliyle (Ollama) bu içeriği otomatik özetlemesi ve ilgili fırsatları
(TÜBİTAK, Teknofest, hackathon, staj ilanları) otomatik taraması için
yapıldı.

Tek kullanıcılı bir araç — çoklu hesap sistemi yok, tek bir paylaşılan
parola ile korunuyor (bkz. [Güvenlik](#güvenlik)). Canlı: **zdemir.tech**.

Bu proje, Claude Design'da hazırlanan bir prototipten
(`m-hendis-ki-isel-geli-im-platformu/` klasöründeki tasarım dosyası) Vite +
React + TypeScript ile gerçek bir uygulamaya, sonra da (bu README'nin asıl
amacı budur) tam donanımlı, güvenlik katmanlı, yayında bir servise
dönüştürüldü. Geliştirme sürecinin tam kaydı ve ileride eklenmesi
düşünülenler için **[PLAN.md](./PLAN.md)**'ye bakın — bu dosya projenin
"neden"lerini, teknik kısıtlamaları ve aşama aşama alınan kararları
belgeler.

## Görsel önizleme

Canlı siteden (zdemir.tech, giriş yapıldıktan sonra), gerçek veriyle.

| Ana Sayfa | Akademik Gelişim |
|---|---|
| ![Ana Sayfa](docs/ana-sayfa.jpg) | ![Akademik Gelişim](docs/akademik-gelisim.jpg) |

| Takvim | Program Keşfi |
|---|---|
| ![Takvim](docs/takvim.jpg) | ![Program Keşfi](docs/program-kesfi.jpg) |

## Özellikler

### Akademik Gelişim
Aylara göre gruplanmış ders/proje notları — her ay için bir özet kartı
(o ayın etiketleri, not sayısı, kısa bir anlatı) ve altında tarih damgalı
tam not listesi. "Bir Şey Öğrendim" girişlerinden yerel AI ile üretilen
özetler de otomatik olarak buraya, ilgili ayın altına bir not olarak
ekleniyor.

### Bir Şey Öğrendim
Serbest metin günlük türü öğrenme girişleri (başlık + gövde metni) —
kalın/italik/liste biçimlendirmesi ve gömülü resim (Cloudinary'de
saklanır) destekli basit bir zengin metin editörüyle yazılır.
Kaydedilince arka planda Ollama'ya gönderiliyor, tek cümlelik bir özet
üretiliyor ve bu özet hem girişin kendi sayfasında hem Akademik Gelişim'de
gösteriliyor. Ollama o an erişilemezse giriş "özetlenmedi" durumunda kalır
ve bir dahaki sefere otomatik olarak tekrar denenir (bkz.
[Yerel AI kısıtlaması](#mimari-karar-1-yerel-ai-ollama)).

### Günlük
Kişisel, şifreli bir günlük. Site parolasından bağımsız, ikinci bir günlük
parolasıyla açılıyor; girişler tarayıcıda (Web Crypto API ile) gerçekten
şifreleniyor — ne parola ne de düz metin hiçbir yerde saklanmıyor. Ekrandan
çıkılınca veya geri tuşuna basılınca otomatik kilitleniyor.

### Linkler
Kategorilere (GitHub, ders notu, makale, araç, okunmadı vb.) ayrılmış bir
yer imi/kaynak arşivi. Her linke not ve etiket eklenebilir, tıklanınca
"linke git" veya "detayları gör" seçeneği sunan bir menü açılır.

### Yapılacak Projeler
Proje fikirlerinin durumla (fikir/planlandı/devam ediyor/tamamlandı)
takip edildiği bir pano. Her proje kendi detay sayfasına açılır: not,
fotoğraf (Cloudinary'de saklanır), ve alt görevlerden oluşan bir checklist.

### Program Takvimi
TÜBİTAK başvuruları, Teknofest son tarihleri gibi yaklaşan programların
listesi — her birine not, link ve dosya (ör. şartname PDF'i) eklenebilir,
kalan gün sayısı otomatik hesaplanır ve renkle (yakınsa kırmızı) vurgulanır.
Ana Sayfa'dan eklenen ("eklediğim") programlar için başlık/tarih de
buradan düzenlenebilir ve programın kendisi silinebilir; tüm düzenlemeler
bir taslakta tutulup görünür bir **"Kaydet"** butonuyla onaylanıyor (basınca
kısa süreliğine "✓ Kaydedildi" gösteriliyor) — sessiz, belirsiz bir
otomatik kayıt yok. Baştan gelen örnek (seed) programlar da "Programı sil"
ile görünümden kaldırılabilir (kod içindeki listeden silinmiyor, sadece
senin görünümünden gizleniyor). Eklediğin bir program, Ana Sayfa'daki
gün/hafta/ay takviminde de aynı tarihte otomatik görünür — ayrı bir kopya
değil, canlı bağlı: programı düzenleyince/silince takvimdeki görünüm de
anında değişir; takvimden ayrıca düzenlenemez/silinemez (kaynağı hep
Program Takvimi'dir).

### Şiir
Yazılan şiirlerin listelendiği sade bir arşiv — ekleme/düzenleme/silme
tam destekli.

### Araştırılacak Konular
Bir checklist: not alma tarihi ve tamamlanma tarihiyle takip edilen açık
sorular/merak konuları. Her konuya birden fazla ilgili link eklenebilir;
tamamlananlar isteğe bağlı olarak bir "Bir Şey Öğrendim" girişine
bağlanabilir.

### Program Keşfi
Önceden tanımlanmış anahtar kelimelerle (TÜBİTAK, Teknofest, hackathon,
staj ilanları — bkz. `server.js` → `DISCOVER_KEYWORDS`) haftalık olarak
SerpApi üzerinden otomatik web taraması yapılır, sonuçlar Upstash Redis'te
saklanır ve daha önce görülenler tekrar gösterilmez. Profil filtresi
(kullanıcının mühendislik disiplinine alakasız sonuçları — ör. maden,
inşaat — eleme), aynı zamanda son başvuru tarihi ve kısa bir açıklama
çıkarımı, tarama anında değil, **uygulama Ollama'nın erişilebilir olduğu
bir cihazda açıldığında** yerel modelle yapılır. Süresi geçmiş sonuçlar
otomatik olarak elenir — açık bir son başvuru tarihi varsa ona bakılır;
yoksa (Ollama küçük bir modelle her zaman tarih çıkaramadığı için, bkz.
PLAN.md Aşama 23) metinde geçen en yeni yıl bugünün yılından eskiyse
sonuç yine de geçmiş kabul edilip gösterilmez. Ayrıca bir sonuç listeye
girdikten (alakalı bulunup gösterilmeye başladıktan) **1 hafta** sonra
otomatik olarak gözden kaybolur (bkz. PLAN.md Aşama 30) — eskiler hiç
silinmeden birikip yeni/iyi sonuçların gözden kaçmasına yol açmasın diye.
Sol menüdeki kendi sayfasında kategoriye
(hackathon/TÜBİTAK/Teknofest/staj) göre gruplanmış olarak gösterilir,
Akademik Gelişim'deki filtre pilleriyle aynı görünümde bir filtre
çubuğuyla tek bir kategoriye daraltılabilir ("Tümü" ile tekrar hepsi
gösterilir); Ana Sayfa'da ise tarihe göre sıralı, dörderli bir carousel
olarak gösterilir. Her sonucun yanında bir "Takip et" aksiyonu var —
tıklanınca o sonuç, elle tarih/not girmeden, Program Takvimi'ne gerçek
bir kayıt olarak eklenir. Yeni + alakalı bulunan sonuçlar tek bir toplu
Telegram mesajıyla da bildirilir.

### Takvim (Ana Sayfa)
Haftalık (saat bazlı, ders/etkinlik blokları) ve aylık (gün başına
gösterge noktaları) iki görünümlü bir takvim — başlığın yanındaki ‹ ›
oklarıyla önceki/sonraki haftaya ya da aya gidilebilir. Varsayılan görünüm
gerçek "bugün"ün haftası/ayı (bkz. PLAN.md Aşama 25 madde 8 — eskiden
sabit bir demo tarihine kilitliydi, artık sayfa her açıldığında tarayıcının
gerçek anlık tarihine göre açılıyor). Google Calendar'daki gerçek
etkinlikler salt-okunur olarak senkronize edilir ve yerel notlardan
görsel olarak ayrılır (bkz.
[Google Calendar salt-okunur kararı](#mimari-karar-2-google-calendar-salt-okunur)).
**Birden fazla Google Calendar takvimi desteklenir** (bkz. PLAN.md Aşama
31) — ör. ana takvim + ayrı bir "Dersler" takvimi aynı anda birleştirilip
gösterilir; her takvimin etkinlikleri, Haftalık/Aylık program başlığındaki
küçük bir renkli nokta + etiket çiftiyle ("● Takvim", "● Dersler") hangi
takvimden geldiği ayırt edilebilecek şekilde farklı bir renkte çizilir
(bkz. [Birden fazla takvim ekleme](#birden-fazla-google-calendar-takvimi-ekleme)).
Bir güne tıklanınca not/ders eklenebilen, mevcut kayıtları düzenlenebilen
(kalem ikonu) ve silinebilen (çöp kutusu ikonu) bir detay paneli açılır.

### Profil
Sol menünün altındaki profil kartından ad/soyad ve bir profil fotoğrafı
(Cloudinary'de saklanır, aynı yükleme akışı diğer fotoğraflarla ortak)
düzenlenebilir. Aynı yerden **çıkış yap** — oturum çerezini temizler,
tekrar site parolası sorar.

## Teknik mimari

**Yığın:**
- **Frontend:** React 19 + TypeScript, Vite ile derleniyor. Ekran
  geçişleri URL hash'iyle senkronize (`#growth`, `#learn/0` gibi) — ayrı
  bir router kütüphanesi yok.
- **Backend:** `server.js` — Express 5. Derlenmiş `dist/`'i sunar, site
  geneli oturum korumasını uygular, ve tarayıcının doğrudan
  erişemeyeceği dış servislere (Google Calendar, Cloudinary, SerpApi,
  Telegram, Upstash) vekil (proxy) olarak görev yapar.
- **Kalıcı veri — hangi veri nerede duruyor** (bkz. PLAN.md Aşama 20):
  | Veri | Nerede | Neden |
  |---|---|---|
  | Akademik Gelişim, Bir Şey Öğrendim, Günlük (şifreli), Linkler, Proje Fikirleri, Araştırılacak Konular, Şiir, profil adı, "Takip et" ile eklenen program kayıtları | **Upstash Redis** (sunucu tarafı, `app:state` anahtarı — tek bir JSON blob) | Cihazlar arası senkronizasyon gerekiyordu — `localStorage` tarayıcıya özel olduğu için bunu sağlayamıyordu |
  | Program Keşfi'nin taradığı/bulduğu sonuçlar | **Upstash Redis** (ayrı anahtarlar: `discover:items`/`discover:seen`) | Tarayıcı hiç açık değilken (GitHub Actions taraması) yazılabilmesi/okunabilmesi gerekiyor |
  | Fotoğraflar (proje/konu/profil) | **Cloudinary** | Redis'e/`localStorage`'a sığmayacak kadar büyük olabiliyorlar (bkz. Aşama 15/16); durum kaydında sadece dönen URL duruyor |

  **Önemli — Günlük şifrelemesi hâlâ tamamen istemcide (tarayıcıda):**
  `/api/state` gönderilen/dönen veriyi hiç yorumlamıyor, opak bir blob
  olarak saklıyor. Günlük metinleri sunucuya ulaşmadan ÖNCE, tarayıcıda
  Web Crypto API (AES-GCM) ile şifreleniyor — Redis'e hiçbir zaman düz
  metin günlük içeriği gitmiyor, sadece şifreli hali. Anahtar türetimi
  için gereken `salt` da (gizli bir sır değil, sadece bir parametre)
  aynı blob'un parçası olarak Redis'e taşınıyor — böylece aynı parola,
  farklı bir cihazdan girildiğinde de aynı günlüğü açabiliyor.

  **Eski mimari not (artık geçerli değil):** Aşama 20 öncesinde bu veri
  `localStorage`'da tutuluyordu ve cihazlar arası görünmüyordu; bu artık
  düzeltildi. Kalan tek pratik sınırlama: iki cihazdan TAM EŞ ZAMANLI
  değişiklik yapılırsa "son yazan kazanır" — bir cihazın değişikliği
  diğerini ezebilir (tek kullanıcılı bir araç için kabul edilen bir
  basitleştirme, gerçek bir merge/CRDT mekanizması yok).
- **Barındırma:** **Render** (Web Service/Node) — bkz.
  [Deployment](#deployment).
- **Yerel AI:** **Ollama** (`llama3.1:8b`) — bkz. aşağıdaki mimari karar.
- **Görsel dekorasyon:** Sol menüde, boş alanda, bir fotoğraf havuzundan
  rastgele seçilip zaman zaman (veya tıklanınca) değişen bir fotoğraf —
  sade tasarımı bozmayacak şekilde. Havuz (`PersistedState.backgroundImages`,
  diğer kişisel içerik gibi Upstash Redis'te, bkz. Aşama 20) sitenin
  kendisinden **doğrudan yönetiliyor** (bkz. Aşama 21): görselin altındaki
  "+ fotoğraf ekle"/"sil" ile telefon dahil herhangi bir cihazdan fotoğraf
  eklenip çıkarılabiliyor (mevcut profil fotoğrafı yükleme akışıyla aynı
  altyapı — Cloudinary). Kod/dosya değişikliği veya deploy GEREKMİYOR; son
  kalan tek fotoğraf silinemez (rotasyon boş kalmasın diye).

### Mimari Karar 1: Yerel AI (Ollama)
Özetleme ve profil filtresi için bir bulut API'si (OpenAI, Anthropic vb.)
değil, kullanıcının kendi bilgisayarında çalışan **Ollama** kullanılıyor.
Sebep: bu içerik (kişisel gelişim notları, günlük benzeri metinler) mahrem
— hiçbir yere, hiçbir üçüncü tarafa gönderilmesin istendi. Bunun getirdiği
gerçek bir kısıtlama var: **AI özellikleri SADECE Ollama'nın çalıştığı
bilgisayardan kullanılabilir** — production sunucusunun (Render) Ollama'ya
hiçbir şekilde erişimi yok ve olamaz. Bu yüzden "gecikmeli kuyruk" deseni
kullanılıyor: bir cihazdan (ör. telefon, ya da Ollama kapalıyken masaüstü)
eklenen içerik ham/işlenmemiş durumda kalır ("özetlenmedi" / "filtrelenmedi");
uygulama daha sonra Ollama'nın erişilebilir olduğu bilgisayardan açıldığında,
bekleyen tüm içerik arka planda otomatik olarak işlenir. Kullanıcıya hiçbir
hata gösterilmez — bu davranış tamamen sessiz ve beklenen bir durumdur.

**Ollama'ya production'dan (zdemir.tech) doğrudan erişim — CORS + Private
Network Access (bkz. PLAN.md Aşama 25 madde 5, Aşama 26):** tarayıcı,
gerçek siteyi kullanırken bile Ollama'ya Render üzerinden değil DOĞRUDAN
bağlanıyor — Render'ın Ollama'yı hiç görememesi yapısal bir gerçek olduğu
için tek çalışabilir yol bu. Bunun için İKİ ayrı koruma katmanı aşılmalı:

1. **CORS** — Ollama'nın kendi `OLLAMA_ORIGINS` ayarı `https://zdemir.tech`
   origin'ine izin vermeli. Elle başlatılıyorsa: `OLLAMA_ORIGINS=https://
   zdemir.tech ollama serve`; systemd servisiyse: `sudo systemctl edit
   ollama` ile `Environment="OLLAMA_ORIGINS=https://zdemir.tech"` ekleyip
   `sudo systemctl restart ollama`.
2. **Private Network Access (Chrome/Brave)** — genel/HTTPS bir origin'den
   (zdemir.tech) özel bir adrese (localhost) giden isteklerde tarayıcı
   AYRICA hedefin `Access-Control-Allow-Private-Network: true` header'ıyla
   cevap vermesini şart koşuyor. **`OLLAMA_ORIGINS` bunu çözmüyor** — bu
   tamamen ayrı bir katman, Ollama'nın kendisi bu header'ı hiç
   göndermiyor (bilinen, henüz çözülmemiş bir Ollama eksiği —
   [ollama/ollama#7000](https://github.com/ollama/ollama/issues/7000)).
   Bu yüzden proje köküne bağımsız, deploy EDİLMEYEN bir yerel röle
   eklendi: **`ollama-relay.js`** — tarayıcı ile Ollama arasına girip
   gerekli header'ları ekliyor (sadece `https://zdemir.tech` origin'ine
   izin veriyor, sadece `127.0.0.1`'e bağlanıyor). `ollama.ts`'teki
   production `BASE`'i artık Ollama'nın kendisine değil, bu röleye
   (`localhost:11435`) gidiyor.

   Ollama'yla BİRLİKTE sürekli çalışması gerekiyor. Elle: `node
   ollama-relay.js`. Otomatik başlatmak için (Ollama'nın kendi
   `ollama.service`'iyle aynı desende) bir kullanıcı systemd servisi
   kurulu: `~/.config/systemd/user/ollama-relay.service` — kurulum:
   ```
   systemctl --user daemon-reload
   systemctl --user enable --now ollama-relay.service
   ```
   **Önemli:** bu hesapta systemd "linger" kapalı olabilir
   (`loginctl show-user $USER --property=Linger` ile kontrol edilir) —
   kapalıysa `--user` servisleri (röle dahil) sadece aktif bir oturum
   varken çalışır, oturum kapanınca durur. Sunucuya SSH ile bağlanıp
   çıkılan bir kullanım deseni varsa `sudo loginctl enable-linger
   $USER` ile bu servislerin oturumdan bağımsız sürekli çalışması
   sağlanabilir.

### Mimari Karar 2: Google Calendar salt-okunur
Google Calendar entegrasyonu OAuth ile iki yönlü bir senkronizasyon değil,
**gizli bir iCal linkiyle salt-okunur** bir senkronizasyon. Sebep: OAuth
için Google Cloud Console'da bir proje kaydı ve (bu kullanım kapsamı için)
ödeme bilgisi istenmesi — kişisel/ücretsiz bir proje için orantısız bir
gereksinim. iCal linki ise Google Calendar ayarlarından ücretsiz ve anında
alınabiliyor. Bunun doğal sonucu: uygulamadan Google Calendar'a **geri
yazma yok** — sadece okuma. Uygulama içinde eklenen not/dersler kendi
durum kaydında (Upstash Redis) kalır, Google Calendar'a hiç gönderilmez.

#### Birden fazla Google Calendar takvimi ekleme
Tek bir `GCAL_ICS_URL` yerine (veya onunla birlikte) birden fazla takvim
birleştirilip gösterilebilir — mantık `gcal-sources.js`'te tek bir yerde
toplanmış, hem `vite.config.ts` (geliştirme) hem `server.js` (production)
bunu aynı şekilde kullanıyor:

- `GCAL_ICS_URL` her zaman **1. takvim** (zaten kurulu olan, değişiklik
  gerektirmez). İsteğe bağlı bir `GCAL_ICS_URL_1_LABEL` ile etiketi
  değiştirilebilir (yoksa sade "Takvim" etiketi kullanılır).
- 2. ve sonraki her takvim için sıradaki numarayla **iki** değişken
  eklenir: `GCAL_ICS_URL_2` (gizli iCal linki) ve `GCAL_ICS_URL_2_LABEL`
  (arayüzde görünecek kısa etiket, ör. "Dersler"). 3. bir takvim için
  `GCAL_ICS_URL_3`/`GCAL_ICS_URL_3_LABEL`, vb. — sınır yok, kodda hiçbir
  değişiklik gerekmiyor.
- Her takvim hem `.env.local`'e (yerel geliştirme) hem Render'ın
  production ortam değişkenlerine eklenmelidir — ikisi birbirinden
  bağımsız.
- Arayüzde her takvimin etkinlikleri farklı bir renkte çizilir (1. takvim
  gri/"steel", 2. takvim taupe, sonrası ikisi arasında döner) ve Haftalık/
  Aylık program başlığında küçük bir "● etiket" listesiyle (2+ takvim
  varken) hangi rengin hangi takvime ait olduğu gösterilir.

### Mimari Karar 3: Tek kullanıcı, merkezi deploy
Bu proje "her kullanıcı kendi bilgisayarında kendi kopyasını çalıştırır"
felsefesiyle DEĞİL, **tek kullanıcı + merkezi (Render'da barındırılan) bir
deploy** olarak tasarlandı — zdemir.tech üzerinden her yerden erişilebilir,
ama tek bir kişi (paylaşılan bir parolayla, bkz. Güvenlik) kullanır. Bunun
mimariye bir yansıması var: site herkese açık olduğu için (Ollama gibi
tek-bilgisayara-bağlı özellikler dışında) gerçek bir erişim koruması
(site geneli parola) şart oldu. Kullanıcının kendi verisi artık sunucu
tarafında (Upstash Redis, bkz. yukarıdaki "hangi veri nerede duruyor")
merkezi olarak tutuluyor — Telegram bildirimi şu an yine de sadece
statik/genel hatırlatmaları raporluyor (bkz. Aşama 20, "gelecek fikri"
olarak not edildi), ama bunun sebebi artık erişim değil, kapsam dışı
bırakılmış olması.

## Kurulum

### Gereksinimler
- **Node.js** (18+ önerilir)
- **Ollama** — yerel AI özetleme/profil filtresi için (opsiyonel; kurulu
  değilse bu özellikler sessizce devre dışı kalır, uygulamanın geri kalanı
  normal çalışır). [ollama.com](https://ollama.com)'dan kurup
  `ollama pull llama3.1:8b` çalıştırın.

### Adımlar

```bash
git clone <repo-url>
cd personal_dashboard
npm install
```

`.env.example`'ı `.env.local` olarak kopyalayın ve doldurun:

```bash
cp .env.example .env.local
```

| Değişken | Nereden alınır | Zorunlu mu |
|---|---|---|
| `SITE_PASSWORD` | Kendiniz belirleyin — güçlü bir parola | **Evet** |
| `SESSION_SECRET` | `node -e "console.log(require('crypto').randomBytes(24).toString('hex'))"` ile üretin | **Evet** |
| `GCAL_ICS_URL` | Google Calendar → Ayarlar → (takvim) → "Takvimi entegre et" → "iCal formatındaki gizli adres" | Hayır — yoksa takvim senkronizasyonu pasif kalır |
| `GCAL_ICS_URL_2`, `GCAL_ICS_URL_2_LABEL`, ... | İkinci (ve sonraki) bir takvim eklemek için — bkz. [Birden fazla Google Calendar takvimi ekleme](#birden-fazla-google-calendar-takvimi-ekleme) | Hayır — sadece tek takvim kullanılıyorsa gerekmez |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | [cloudinary.com](https://cloudinary.com) → Dashboard (ücretsiz katman) | Hayır — yoksa fotoğraf yükleme çalışmaz |
| `TELEGRAM_BOT_TOKEN` | Telegram'da @BotFather ile `/newbot` | Hayır — yoksa Telegram bildirimleri kapalı |
| `TELEGRAM_CHAT_ID` | @userinfobot veya `https://api.telegram.org/bot<TOKEN>/getUpdates` | Hayır |
| `CRON_SECRET` | `node -e "console.log(require('crypto').randomBytes(24).toString('hex'))"` ile üretin | Hayır — yoksa GitHub Actions tetikleyicileri (günlük bildirim, haftalık tarama) çalışmaz |
| `SERPAPI_KEY` | [serpapi.com](https://serpapi.com) (ücretsiz katman, ayda 250 sorgu) | Hayır — yoksa Program Keşfi taraması çalışmaz |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | [upstash.com](https://upstash.com) → Redis veritabanı oluştur → Dashboard → "REST API" (ücretsiz katman) | Hayır — yoksa Program Keşfi'nin sonuçları kalıcı olmaz |

`SITE_PASSWORD`/`SESSION_SECRET` **zorunlu** — production'da eksik
bırakılırsa site tamamen korumasız kalır (bkz. [Güvenlik](#güvenlik)).
Diğerleri opsiyonel: eksik olan her entegrasyon kendi özelliğini sessizce
devre dışı bırakır, uygulamanın geri kalanını etkilemez.

```bash
npm run dev      # geliştirme sunucusu (http://localhost:5173)
npm run build    # production derlemesi (dist/)
npm start        # production sunucusu (node server.js — build sonrası)
```

`npm run dev` sırasında Ollama, Google Calendar ve Cloudinary Vite'ın
kendi dev-proxy'leri üzerinden çalışır (bkz. `vite.config.ts`); site
geneli parola koruması ve Telegram/SerpApi/Program Keşfi uç noktaları
sadece `npm start` (`server.js`) ile çalışır.

## Deployment

Uygulama **Render**'da (Web Service, Node ortamı) barındırılıyor —
salt statik barındırma (ör. GitHub Pages) yeterli değil, çünkü `server.js`
hem site geneli oturum korumasını uyguluyor hem Google Calendar/Cloudinary/
Telegram/SerpApi için sunucu tarafı vekil (proxy) görevi görüyor.

- **Build command:** `npm install && npm run build`
- **Start command:** `npm start`
- Yukarıdaki tüm ortam değişkenleri Render'ın "Environment" panelinden
  eklenir (kod içinde asla sabit yazılmaz).
- Özel alan adı (custom domain, `zdemir.tech`) Render'ın "Custom Domains"
  ayarından eklenip, alan adı sağlayıcısında (ör. bir DNS panelinde)
  belirtilen CNAME/A kaydı girilerek bağlandı — DNS doğrulaması birkaç
  saat sürebiliyor.
- İki **GitHub Actions** workflow'u (`.github/workflows/`) production
  sunucusundaki zamanlanmış görevleri tetikliyor: günlük Telegram
  bildirimi ve haftalık Program Keşfi taraması. Çalışmaları için GitHub
  repo secrets'a `CRON_SECRET` ve `APP_URL` eklenmesi gerekiyor.

## Sınırlamalar / Bilinen Kısıtlar

- **Ollama sadece Ollama'nın kurulu olduğu bilgisayardan çalışır** —
  production sunucusu (Render) Ollama'yı hiçbir şekilde göremez, ama
  (bkz. PLAN.md Aşama 25/26) tarayıcı artık `zdemir.tech`'i o
  bilgisayardan açtığında Ollama'ya DOĞRUDAN bağlanıyor (Render'ı
  atlayarak) — bunun için hem Ollama'nın `OLLAMA_ORIGINS` ayarının
  `https://zdemir.tech`'e izin vermesi HEM de yerel `ollama-relay.js`
  röle script'inin Ollama'yla birlikte çalışıyor olması şart (bkz.
  yukarıdaki "Ollama'ya production'dan doğrudan erişim"). Bu ikisinden
  biri eksikse (ya da başka bir cihazdan açıldıysa) içerik "işlenmemiş"
  kalır, ikisinin de çalıştığı bilgisayardan bir sonraki açılışta
  otomatik işlenir.
- **Render'ın ücretsiz planı boşta kalınca uyur** — bir süre trafik
  almayan servis "uykuya" geçer ve uyanırken kendi markalı bir ekran
  gösterir. Bunu önlemek için harici bir zamanlayıcı (cron-job.org) her
  10 dakikada bir sitenin köküne hafif bir GET isteği atıyor. Eskiden bu
  iş `keep-alive.yml` adlı bir GitHub Actions workflow'u ile yapılıyordu,
  ama GitHub sık zamanlanmış işleri saatlerce geciktirdiği için site yine
  uyuyordu; workflow bu yüzden kaldırıldı. Harici zamanlayıcı çalışmazsa
  site yine uyuyabilir — Telegram ve Program Keşfi workflow'ları bu
  yüzden yüksek timeout + retry ile yazıldı.
- **Google Calendar entegrasyonu tek yönlü (salt-okunur)** — uygulamadan
  Google Calendar'a not/ders eklenemez, sadece Google Calendar'daki
  etkinlikler uygulamada görüntülenir.
- **Eşzamanlı çoklu cihaz düzenlemesinde "son yazan kazanır"** (bkz.
  PLAN.md Aşama 20) — kişisel içerik artık merkezi olarak Upstash
  Redis'te tutuluyor ve cihazlar arası görünüyor, ANCAK iki cihazdan TAM
  EŞ ZAMANLI değişiklik yapılırsa biri diğerini ezebilir; gerçek bir
  merge/CRDT mekanizması yok (tek kullanıcılı bir araç için kabul edilen
  bir basitleştirme).
- **Telegram bildirimleri sınırlı bilgiyle çalışır** — kullanıcının
  kişisel verisi artık sunucu tarafında (Upstash) erişilebilir olsa da,
  günlük bildirim şu an hâlâ sadece statik/genel program listesini
  raporluyor; kullanıcının kendi eklediği kayıtları da raporlamak kapsam
  dışı bırakıldı, PLAN.md'de bir gelecek fikri olarak not edildi.
- **Program Keşfi ayda 250 sorguluk ücretsiz SerpApi kotasıyla sınırlı** —
  haftalık taramalar bunun çok altında kalıyor ama aşırı sık manuel
  tetiklemeler kotayı tüketebilir.
- **Site geneli oturum stateless** — 30 gün sonra kendiliğinden düşer
  (veya profil menüsünden manuel "çıkış yap" ile hemen).

## Güvenlik

- **Site geneli giriş:** Tek paylaşılan parola + imzalı, stateless bir
  oturum çerezi (30 gün). Oturum sunucuda saklanmıyor — Render sık sık
  yeniden başladığı için bellekte tutulan bir oturum listesi işe yaramaz.
  `SESSION_SECRET`'ı değiştirmek tüm oturumları aynı anda geçersiz kılar
  (şüpheli bir erişimden sonra "herkesi çıkışa zorlamak" için
  kullanılabilir). **Parola artık sabit değil** (bkz. PLAN.md Aşama 28):
  `SITE_PASSWORD` env değişkeni sadece ilk değer/yedek — profil
  menüsündeki "Parola değiştir" ile (mevcut parola doğrulanarak) Redis'e
  yeni bir parola yazılabiliyor, `/api/login` ondan sonra hep Redis'teki
  değeri esas alıyor.
- IP başına 5 başarısız giriş denemesinden sonra 60 saniyelik kilit
  (bellek içi, Render yeniden başlayınca sıfırlanır — tam bir çözüm değil
  ama otomatik parola denemesini pratik olmaktan çıkarır).
- **Şifremi unuttum (bkz. PLAN.md Aşama 27):** giriş sayfasındaki
  "Şifremi unuttum" butonu, mevcut site parolasını Telegram botu
  üzerinden (bkz. aşağıdaki "Günlük Telegram Bildirimi") SADECE
  `TELEGRAM_CHAT_ID` ile yapılandırılmış sohbete gönderir — HTTP
  yanıtında parola hiçbir zaman dönmez, IP başına 5 dakikalık bir
  soğuma süresi var. Telegram yapılandırılı değilse buton hiç görünmez.
- `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy` başlıkları
  her yanıtta gönderiliyor.
- Günlük (Diary) girişleri gerçekten şifreleniyor: AES-GCM, tarayıcıda
  (Web Crypto API), günlük parolasından PBKDF2 (250.000 iterasyon) ile
  türetilen bir anahtarla. Günlük parolası (site parolasından ayrı, ikinci
  bir katman) hiçbir yerde saklanmıyor — sadece kilit açıkken bellekte.
  Şifreli veri, sunucu tarafındaki durum kaydında (Upstash Redis) da
  düz metin değil, base64 bir blob olarak duruyor — şifreleme/çözme
  sunucuya hiç uğramıyor (bkz. Aşama 20).
- Ortam değişkenlerinin hiçbiri istemciye (tarayıcıya gönderilen koda)
  sızmıyor — hepsi sadece `server.js`/`vite.config.ts` (Node tarafı) içinde
  okunuyor, build çıktısında aranıp doğrulandı.
- Parola/sır karşılaştırmaları (`SITE_PASSWORD`, `CRON_SECRET`, oturum
  imzası) sabit zamanlı (timing-safe) — `===` yerine
  `crypto.timingSafeEqual` kullanılıyor.

## Yol haritası

Geliştirme sürecinin tam kaydı, alınan her teknik kararın gerekçesi ve
ileride eklenmesi düşünülen özellikler (ör. anahtar kelimelerin kullanıcı
içeriğinden otomatik çıkarılması) için **[PLAN.md](./PLAN.md)**'ye bakın.
